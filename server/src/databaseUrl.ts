export interface DatabaseEnv {
  DATABASE_URL?: string | undefined;
  DB_HOST?: string | undefined;
  DB_PORT?: string | undefined;
  DB_NAME?: string | undefined;
  DB_USER?: string | undefined;
  DB_PASSWORD?: string | undefined;
  /** PostgreSQL schema to use; the test suite creates a throw-away schema per run. */
  DB_SCHEMA?: string | undefined;
}

/**
 * Builds the PostgreSQL connection string from the `DB_*` variables (credentials are
 * percent-encoded) unless `DATABASE_URL` is set explicitly.
 */
export function buildDatabaseUrl(env: DatabaseEnv = process.env): string {
  let url: URL;
  if (env.DATABASE_URL) {
    url = new URL(env.DATABASE_URL);
  } else {
    url = new URL('postgresql://localhost');
    url.hostname = env.DB_HOST || 'localhost';
    url.port = env.DB_PORT || '5432';
    url.pathname = `/${encodeURIComponent(env.DB_NAME || 'familytree')}`;
    url.username = env.DB_USER || 'familytree_user';
    if (env.DB_PASSWORD) url.password = env.DB_PASSWORD;
  }
  if (env.DB_SCHEMA) url.searchParams.set('schema', env.DB_SCHEMA);
  return url.toString();
}
