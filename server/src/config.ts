import path from 'node:path';
import { z } from 'zod';
import pkg from '../package.json' with { type: 'json' };
import { buildDatabaseUrl } from './databaseUrl';
import { DEFAULT_ALLOWED_HOSTS } from './http/hostGuard';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  ALLOWED_HOSTS: z.string().default(''),
  CLIENT_DIST_DIR: z.string().min(1).optional(),
});

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  host: string;
  port: number;
  logLevel: (typeof LOG_LEVELS)[number];
  databaseUrl: string;
  allowedHosts: string[];
  clientDistDir: string;
  version: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  // Docker Compose passes unset optional variables as empty strings.
  const present = Object.fromEntries(
    Object.entries(env).filter(([, value]) => value !== undefined && value !== ''),
  );

  const parsed = envSchema.safeParse(present);
  if (!parsed.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
  }
  const values = parsed.data;

  if (values.NODE_ENV === 'production' && !present.DATABASE_URL && !present.DB_PASSWORD) {
    throw new Error('DB_PASSWORD (or DATABASE_URL) must be set; see .env.example');
  }

  const extraHosts = values.ALLOWED_HOSTS.split(',')
    .map((host) => host.trim())
    .filter(Boolean);

  return {
    nodeEnv: values.NODE_ENV,
    host: values.HOST,
    port: values.PORT,
    logLevel: values.LOG_LEVEL,
    databaseUrl: buildDatabaseUrl(present),
    allowedHosts: [...DEFAULT_ALLOWED_HOSTS, ...extraHosts],
    clientDistDir: values.CLIENT_DIST_DIR ?? path.resolve(import.meta.dirname, '../../client/dist'),
    version: pkg.version,
  };
}
