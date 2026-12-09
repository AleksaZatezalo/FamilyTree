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
 * Strict RFC 3986 percent-encoding. The setters of the WHATWG URL class leave "%" (and a few
 * other characters) untouched, which corrupts credentials that contain them.
 */
const encode = (value: string) =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/**
 * Builds the PostgreSQL connection string from the `DB_*` variables (credentials are
 * percent-encoded) unless `DATABASE_URL` is set explicitly.
 */
export function buildDatabaseUrl(env: DatabaseEnv = process.env): string {
  let url: URL;
  try {
    if (env.DATABASE_URL) {
      url = new URL(env.DATABASE_URL);
    } else {
      const host = env.DB_HOST || 'localhost';
      const port = env.DB_PORT || '5432';
      if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
        throw new Error(`DB_PORT must be a port number, got "${port}"`);
      }
      const user = encode(env.DB_USER || 'familytree_user');
      const credentials = env.DB_PASSWORD ? `${user}:${encode(env.DB_PASSWORD)}` : user;
      const hostname = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
      url = new URL(
        `postgresql://${credentials}@${hostname}:${port}/${encode(env.DB_NAME || 'familytree')}`,
      );
    }
  } catch (error) {
    throw new Error(
      `Invalid database settings (DATABASE_URL or DB_HOST/DB_PORT/DB_NAME/DB_USER): ${
        error instanceof Error ? error.message : String(error)
      }`,
      { cause: error },
    );
  }
  if (env.DB_SCHEMA) url.searchParams.set('schema', env.DB_SCHEMA);
  return url.toString();
}
