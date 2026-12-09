import { Router } from 'express';
import type { HealthStatus } from '@familytree/shared';
import type { Db } from '../db';

const DATABASE_TIMEOUT_MS = 3000;

async function databaseIsUp(db: Db): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Database check timed out')), DATABASE_TIMEOUT_MS);
  });
  try {
    await Promise.race([db.$queryRaw`SELECT 1`, timeout]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function healthRouter(db: Db): Router {
  const router = Router();

  router.get('/health', async (_req, res) => {
    const up = await databaseIsUp(db);
    const body: HealthStatus = {
      status: up ? 'ok' : 'degraded',
      database: up ? 'up' : 'down',
      uptimeSeconds: Math.round(process.uptime()),
    };
    res.status(up ? 200 : 503).json(body);
  });

  return router;
}
