import { ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { OAuthService } from './oauth/oauth.service';
import { DatabaseService } from '../database/database.service';

describe('AuthService — registro público', () => {
  const originalEnv = process.env.ALLOW_PUBLIC_REGISTRATION;

  const buildService = (dbOverrides: Record<string, any> = {}) => {
    const database = {
      organization: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
      },
      oAuthAccount: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
      },
      refreshToken: {
        create: jest.fn().mockResolvedValue({}),
      },
      ...dbOverrides,
    };
    const jwtService = {
      signAsync: jest.fn().mockResolvedValue('access-token'),
    };
    const oauthService = {
      verify: jest.fn(),
    };
    const service = new AuthService(
      database as unknown as DatabaseService,
      jwtService as unknown as JwtService,
      oauthService as unknown as OAuthService,
    );
    return { service, database, jwtService, oauthService };
  };

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.ALLOW_PUBLIC_REGISTRATION;
    } else {
      process.env.ALLOW_PUBLIC_REGISTRATION = originalEnv;
    }
    jest.restoreAllMocks();
  });

  it('rechaza register por defecto sin crear organización ni usuario', async () => {
    delete process.env.ALLOW_PUBLIC_REGISTRATION;
    const { service, database } = buildService();

    await expect(
      service.register({
        email: 'nuevo@example.cl',
        password: 'password123',
        orgName: 'Nueva Org',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(database.organization.create).not.toHaveBeenCalled();
  });

  it('cuando se habilita, register crea únicamente rol MEMBER', async () => {
    process.env.ALLOW_PUBLIC_REGISTRATION = 'true';
    const { service, database } = buildService();
    database.organization.create.mockImplementation(async ({ data }: any) => ({
      id: 'org-new',
      name: data.name,
      slug: data.slug,
      plan: data.plan,
      users: [
        {
          id: 'user-new',
          email: data.users.create.email,
          role: data.users.create.role,
        },
      ],
    }));

    const result = await service.register({
      email: 'nuevo@example.cl',
      password: 'password123',
      orgName: 'Nueva Org',
    });

    const createArg = database.organization.create.mock.calls[0][0];
    expect(createArg.data.users.create.role).toBe('MEMBER');
    expect(result.user.role).toBe('MEMBER');
  });

  it('rechaza registerWithOAuth por defecto antes de verificar el provider', async () => {
    delete process.env.ALLOW_PUBLIC_REGISTRATION;
    const { service, oauthService } = buildService();

    await expect(
      service.registerWithOAuth({
        provider: 'google',
        idToken: 'token',
        orgName: 'Nueva Org',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(oauthService.verify).not.toHaveBeenCalled();
  });

  it('cuando se habilita, registerWithOAuth crea únicamente rol MEMBER', async () => {
    process.env.ALLOW_PUBLIC_REGISTRATION = 'true';
    const { service, database, oauthService } = buildService();
    oauthService.verify.mockResolvedValue({
      provider: 'google',
      providerUserId: 'google-1',
      email: 'oauth@example.cl',
      emailVerified: true,
    });
    database.organization.create.mockImplementation(async ({ data }: any) => ({
      id: 'org-oauth',
      name: data.name,
      slug: data.slug,
      plan: data.plan,
      users: [
        {
          id: 'user-oauth',
          email: data.users.create.email,
          role: data.users.create.role,
        },
      ],
    }));
    database.user.findUnique.mockResolvedValue({
      id: 'user-oauth',
      email: 'oauth@example.cl',
      organizationId: 'org-oauth',
      role: 'MEMBER',
      organization: {
        id: 'org-oauth',
        name: 'Nueva Org OAuth',
        slug: 'nueva-org-oauth',
        plan: 'FREE',
      },
    });

    const result = await service.registerWithOAuth({
      provider: 'google',
      idToken: 'token',
      orgName: 'Nueva Org OAuth',
    });

    const createArg = database.organization.create.mock.calls[0][0];
    expect(createArg.data.users.create.role).toBe('MEMBER');
    expect(result.user.role).toBe('MEMBER');
  });
});
