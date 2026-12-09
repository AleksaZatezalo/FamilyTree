import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { buildDatabaseUrl } from './databaseUrl';

/** What node-postgres makes of a connection string. */
const parsed = (connectionString: string) => {
  const client = new pg.Client({ connectionString });
  return {
    host: client.host,
    port: client.port,
    database: client.database,
    user: client.user,
    password: client.password,
  };
};

describe('buildDatabaseUrl', () => {
  it('builds a URL from the DB_* variables', () => {
    const url = buildDatabaseUrl({
      DB_HOST: 'postgres',
      DB_PORT: '5433',
      DB_NAME: 'familytree',
      DB_USER: 'familytree_user',
      DB_PASSWORD: 'secret',
    });
    expect(url).toBe('postgresql://familytree_user:secret@postgres:5433/familytree');
  });

  it('falls back to local defaults', () => {
    expect(parsed(buildDatabaseUrl({}))).toMatchObject({
      host: 'localhost',
      port: 5432,
      database: 'familytree',
      user: 'familytree_user',
    });
  });

  it.each(['p@ss/w:rd#?&=%', 'with space', 'ünïcode-パスワード', 'quote\'"s', '100%', '::@@//'])(
    'survives a password such as %j',
    (password) => {
      const url = buildDatabaseUrl({
        DB_HOST: 'db',
        DB_USER: 'us:er@x',
        DB_NAME: 'my db',
        DB_PASSWORD: password,
      });
      expect(parsed(url)).toMatchObject({
        host: 'db',
        user: 'us:er@x',
        database: 'my db',
        password,
      });
    },
  );

  it('brackets IPv6 hosts', () => {
    expect(parsed(buildDatabaseUrl({ DB_HOST: '::1', DB_PASSWORD: 'x' })).host).toBe('::1');
  });

  it.each([
    [{ DB_PORT: 'abc' }, /DB_PORT/],
    [{ DB_PORT: '0' }, /DB_PORT/],
    [{ DB_PORT: '99999' }, /DB_PORT/],
    [{ DB_HOST: 'bad host/name' }, /Invalid database settings/],
    [{ DATABASE_URL: 'not a url' }, /Invalid database settings/],
  ])('explains invalid settings %j', (env, message) => {
    expect(() => buildDatabaseUrl(env)).toThrow(message);
  });

  it('prefers DATABASE_URL over the individual variables', () => {
    const url = buildDatabaseUrl({
      DATABASE_URL: 'postgresql://u:p@example.com:6543/other',
      DB_HOST: 'ignored',
    });
    expect(parsed(url)).toMatchObject({
      host: 'example.com',
      port: 6543,
      database: 'other',
      user: 'u',
    });
  });

  it('adds the schema to either kind of URL', () => {
    expect(
      new URL(buildDatabaseUrl({ DB_PASSWORD: 'x', DB_SCHEMA: 'test_1' })).searchParams.get(
        'schema',
      ),
    ).toBe('test_1');
    expect(
      new URL(
        buildDatabaseUrl({ DATABASE_URL: 'postgresql://u:p@h/db?sslmode=disable', DB_SCHEMA: 's' }),
      ).search,
    ).toBe('?sslmode=disable&schema=s');
  });
});
