import { createApp } from './app';
import { loadConfig } from './config';
import { createPrismaClient } from './db';
import { createLogger } from './logger';

const config = loadConfig();
const logger = createLogger(config);
const db = createPrismaClient(config.databaseUrl);
const app = createApp({ db, config, logger });

const server = app.listen(config.port, config.host, () => {
  logger.info(
    { host: config.host, port: config.port, env: config.nodeEnv },
    `FamilyTree ${config.version} is listening`,
  );
});

function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down');
  const forceExit = setTimeout(() => process.exit(1), 10_000);
  forceExit.unref();
  server.close(() => {
    void db.$disconnect().finally(() => process.exit(0));
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
