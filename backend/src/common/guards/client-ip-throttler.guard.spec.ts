import { ClientIpThrottlerGuard } from './client-ip-throttler.guard';

describe('ClientIpThrottlerGuard', () => {
  it('usa la IP normalizada de req.ip como tracker', async () => {
    const guard = new ClientIpThrottlerGuard({} as any, {} as any, {} as any);
    const tracker = await (guard as any).getTracker({
      ip: '::ffff:203.0.113.7',
    });
    expect(tracker).toBe('203.0.113.7');
  });

  it('no confía en X-Forwarded-For cuando no hay req.ip', async () => {
    const guard = new ClientIpThrottlerGuard({} as any, {} as any, {} as any);
    const tracker = await (guard as any).getTracker({
      headers: { 'x-forwarded-for': '198.51.100.99' },
      socket: { remoteAddress: '127.0.0.1' },
    });
    expect(tracker).toBe('127.0.0.1');
  });
});
