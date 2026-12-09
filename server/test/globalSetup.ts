import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import pg from 'pg';
import { buildDatabaseUrl } from '../src/databaseUrl';

const serverDir = path.resolve(import.meta.dirname, '..');
const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');

/**
 * Every run gets its own PostgreSQL schema in the configured database; the real migrations are
 * applied to it and it is dropped afterwards, so the development data is never touched.
 */
export default async function setup() {
  for (const file of ['../.env', '.env']) {
    try {
      process.loadEnvFile(path.resolve(serverDir, file));
    } catch {
      // optional
    }
  }

  const schema = `test_${randomBytes(6).toString('hex')}`;
  const adminUrl = buildDatabaseUrl({ ...process.env, DB_SCHEMA: undefined });

  const admin = new pg.Client({ connectionString: adminUrl });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error(
      `The integration tests need a PostgreSQL database (set DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD or DATABASE_URL): ${
        error instanceof Error ? error.message : String(error)
      }`,
      { cause: error },
    );
  }
  await admin.query(`CREATE SCHEMA "${schema}"`);
  await admin.end();

  process.env.DB_SCHEMA = schema;
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: serverDir,
    env: process.env,
    stdio: 'pipe',
  });

  return async () => {
    const cleanup = new pg.Client({ connectionString: adminUrl });
    await cleanup.connect();
    await cleanup.query(`DROP SCHEMA "${schema}" CASCADE`);
    await cleanup.end();
  };
}
