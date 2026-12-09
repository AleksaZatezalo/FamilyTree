import express, { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import type { JsonObject } from 'swagger-ui-express';
import type { Db } from '../db';
import { notFoundHandler } from '../http/errorHandler';
import { buildOpenApiDocument } from '../openapi/document';
import type { Services } from '../services';
import { familiesRouter } from './families';
import { healthRouter } from './health';

export interface ApiDeps {
  db: Db;
  services: Services;
  version: string;
}

export function createApiRouter({ db, services, version }: ApiDeps): Router {
  const router = Router();
  const openApiDocument = buildOpenApiDocument(version);

  router.use(express.json({ limit: '256kb' }));

  router.use(healthRouter(db));
  router.get('/openapi.json', (_req, res) => {
    res.json(openApiDocument);
  });
  router.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument as JsonObject, { customSiteTitle: 'FamilyTree API' }),
  );
  router.use('/families', familiesRouter(services));

  router.use(notFoundHandler);
  return router;
}
