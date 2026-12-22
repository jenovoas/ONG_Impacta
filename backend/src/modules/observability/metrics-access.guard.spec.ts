import {
  ExecutionContext,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { MetricsAccessGuard } from './metrics-access.guard';
import { isMetricsTokenValid } from './metrics-access';

describe('MetricsAccessGuard', () => {
  const originalToken = process.env.METRICS_TOKEN;
  const originalIps = process.env.METRICS_ALLOWED_IPS;
  let guard: MetricsAccessGuard;

  const makeContext = (
    headers: Record<string, string | undefined> = {},
    ip = '127.0.0.1',
  ): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          headers,
          ip,
          socket: { remoteAddress: ip },
        }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    guard = new MetricsAccessGuard();
    delete process.env.METRICS_TOKEN;
    delete process.env.METRICS_ALLOWED_IPS;
  });

  afterAll(() => {
    if (originalToken === undefined) delete process.env.METRICS_TOKEN;
    else process.env.METRICS_TOKEN = originalToken;
    if (originalIps === undefined) delete process.env.METRICS_ALLOWED_IPS;
    else process.env.METRICS_ALLOWED_IPS = originalIps;
  });

  it('sin configuración responde 404', () => {
    expect(() => guard.canActivate(makeContext())).toThrow(NotFoundException);
  });

  it('valida Bearer token en tiempo constante y rechaza token inválido', () => {
    process.env.METRICS_TOKEN = 'metrics-secret-value';
    expect(() => guard.canActivate(makeContext())).toThrow(ForbiddenException);
    expect(() =>
      guard.canActivate(makeContext({ authorization: 'Bearer otro-token' })),
    ).toThrow(ForbiddenException);
    expect(
      guard.canActivate(
        makeContext({ authorization: 'Bearer metrics-secret-value' }),
      ),
    ).toBe(true);
    expect(isMetricsTokenValid(undefined, 'metrics-secret-value')).toBe(false);
    expect(isMetricsTokenValid('Basic abc', 'metrics-secret-value')).toBe(
      false,
    );
  });

  it('permite IP dentro de METRICS_ALLOWED_IPS y deniega fuera', () => {
    process.env.METRICS_ALLOWED_IPS = '10.0.0.0/8, ::1/128';
    expect(guard.canActivate(makeContext({}, '::ffff:10.1.2.3'))).toBe(true);
    expect(() => guard.canActivate(makeContext({}, '198.51.100.20'))).toThrow(
      ForbiddenException,
    );
  });

  it('con token e IP configurados acepta cualquiera de los dos', () => {
    process.env.METRICS_TOKEN = 'metrics-secret-value';
    process.env.METRICS_ALLOWED_IPS = '127.0.0.0/8';
    expect(
      guard.canActivate(
        makeContext(
          { authorization: 'Bearer metrics-secret-value' },
          '198.51.100.1',
        ),
      ),
    ).toBe(true);
    expect(guard.canActivate(makeContext({}, '127.0.0.5'))).toBe(true);
    expect(() => guard.canActivate(makeContext({}, '198.51.100.1'))).toThrow(
      ForbiddenException,
    );
  });
});
