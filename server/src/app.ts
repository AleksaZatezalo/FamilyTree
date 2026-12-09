import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { AppConfig } from './config';
import type { Db } from './db';
import { createErrorHandler, notFoundHandler } from './http/errorHandler';
import { hostGuard } from './http/hostGuard';
import { createApiRouter } from './routes/api';
import { createServices } from './services';

export interface AppDeps {
  db: Db;
  config: Pick<AppConfig, 'allowedHosts' | 'clientDistDir' | 'version'>;
  logger: Logger;
}

/** Serves the built React app, falling back to index.html for client-side routes. */
function serveClient(app: Express, clientDistDir: string) {
  const indexFile = path.resolve(clientDistDir, 'index.html');
  if (!fs.existsSync(indexFile)) return;

  app.use(
    express.static(path.resolve(clientDistDir), {
      index: false,
      setHeaders: (res, filePath) => {
        // Vite fingerprints everything in /assets, so it can be cached forever.
        if (filePath.split(path.sep).includes('assets')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    }),
  );
  app.get('/{*splat}', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexFile);
  });
}

export function createApp({ db, config, logger }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(hostGuard(config.allowedHosts));
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === '/api/health' },
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
      customLogLevel: (_req, res, error) =>
        error || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
    }),
  );
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // The app is served over plain HTTP on localhost; upgrading sub-requests would break it.
          'upgrade-insecure-requests': null,
        },
      },
    }),
  );

  const services = createServices(db, config.version);
  app.use('/api', createApiRouter({ db, services, version: config.version }));
  serveClient(app, config.clientDistDir);

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
