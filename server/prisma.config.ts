import { defineConfig } from 'prisma/config';
import { buildDatabaseUrl } from './src/databaseUrl';

// Runs outside Docker pick up the repo-level .env; variables that are already set always win.
for (const file of ['../.env', '.env']) {
  try {
    process.loadEnvFile(file);
  } catch {
    // The file is optional.
  }
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: buildDatabaseUrl(),
  },
});
