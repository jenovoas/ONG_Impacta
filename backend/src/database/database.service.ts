import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { multiTenantExtension } from './prisma-multi-tenant.extension';

@Injectable()
export class DatabaseService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly extendedClient: ReturnType<
    DatabaseService['createExtendedClient']
  >;

  constructor() {
    super();
    this.extendedClient = this.createExtendedClient();

    return new Proxy(this, {
      get: (target, prop, receiver) => {
        if (prop in target) {
          const value = Reflect.get(target, prop, target);
          if (typeof value === 'function') {
            return value.bind(target);
          }
          // Delegate Prisma model properties (e.g. user, member, donation) to extended client
          if (prop in target.extendedClient) {
            return Reflect.get(
              target.extendedClient,
              prop,
              target.extendedClient,
            );
          }
          return value;
        }
        return Reflect.get(target.extendedClient, prop, receiver);
      },
    });
  }

  private createExtendedClient() {
    return this.$extends(multiTenantExtension);
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
