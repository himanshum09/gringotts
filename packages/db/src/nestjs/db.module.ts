import type {
  DynamicModule,
  InjectionToken,
  ModuleMetadata,
  OnModuleDestroy,
  OptionalFactoryDependency,
} from '@nestjs/common';
import { Global, Inject, Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { createDb } from '../client';
import { DB, DB_POOL } from './tokens';

const DB_CLIENT = Symbol('DB_CLIENT');

export interface DbModuleConfig {
  /** PostgreSQL connection string, e.g. `postgresql://user:pass@host/db` */
  databaseUrl: string;
}

export interface DbModuleAsyncOptions extends Pick<ModuleMetadata, 'imports'> {
  inject?: (InjectionToken | OptionalFactoryDependency)[];
  useFactory: (...args: any[]) => DbModuleConfig | Promise<DbModuleConfig>;
}

/**
 * Global NestJS module that creates a single Drizzle DB client and pg Pool.
 * Register once in `AppModule` via `DbModule.forRoot(...)` or `DbModule.forRootAsync(...)`.
 *
 * Exports the `DB` token — inject in services with `@Inject(DB) private readonly db: Db`.
 *
 * Gracefully closes the pg.Pool on app shutdown via `onModuleDestroy`.
 *
 * @example
 * ```typescript
 * // app.module.ts
 * DbModule.forRootAsync({
 *   inject: [ConfigService],
 *   useFactory: (config: ConfigService) => ({
 *     databaseUrl: config.getOrThrow<string>('database.url'),
 *   }),
 * })
 *
 * // any.service.ts
 * constructor(@Inject(DB) private readonly db: Db) {}
 * ```
 */
@Global()
@Module({})
export class DbModule implements OnModuleDestroy {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  static forRoot(config: DbModuleConfig): DynamicModule {
    const { db, pool } = createDb(config.databaseUrl);

    return {
      module: DbModule,
      providers: [
        { provide: DB, useValue: db },
        { provide: DB_POOL, useValue: pool },
      ],
      exports: [DB],
    };
  }

  static forRootAsync(options: DbModuleAsyncOptions): DynamicModule {
    return {
      module: DbModule,
      imports: options.imports ?? [],
      providers: [
        {
          provide: DB_CLIENT,
          inject: options.inject ?? [],
          useFactory: async (...args: unknown[]) => {
            const config = await options.useFactory(...args);
            return createDb(config.databaseUrl);
          },
        },
        {
          provide: DB,
          inject: [DB_CLIENT],
          useFactory: (client: ReturnType<typeof createDb>) => client.db,
        },
        {
          provide: DB_POOL,
          inject: [DB_CLIENT],
          useFactory: (client: ReturnType<typeof createDb>) => client.pool,
        },
      ],
      exports: [DB],
    };
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
