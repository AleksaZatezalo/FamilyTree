import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import { createLogger } from '../src/logger';
import { apiErrorSchema, healthSchema } from '../src/openapi/responseSchemas';
import { api, createFamily, parseWith, testContext } from './helpers';

describe('health', () => {
  it('reports that the service and database are up', async () => {
    const response = await api().get('/api/health').expect(200);
    expect(parseWith(healthSchema, response.body)).toMatchObject({ status: 'ok', database: 'up' });
  });
});

describe('error handling', () => {
  it('answers unknown API routes with a JSON 404', async () => {
    const response = await api().get('/api/nope').expect(404);
    expect(parseWith(apiErrorSchema, response.body).error.code).toBe('NOT_FOUND');
    expect(response.headers['content-type']).toMatch(/application\/json/);
  });

  it('rejects malformed JSON', async () => {
    const response = await api()
      .post('/api/families')
      .set('Content-Type', 'application/json')
      .send('{"name": ')
      .expect(400);
    expect(parseWith(apiErrorSchema, response.body).error.code).toBe('INVALID_JSON');
  });

  it('rejects oversized bodies', async () => {
    const response = await api()
      .post('/api/families')
      .send({ name: 'X', foundingMember: { firstName: 'A', notes: 'n'.repeat(300_000) } })
      .expect(413);
    expect(parseWith(apiErrorSchema, response.body).error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('rejects bodies that are not JSON objects', async () => {
    await api().post('/api/families').send('just text').type('text/plain').expect(400);
    await api().post('/api/families').send([1, 2, 3]).expect(400);
  });

  it('does not leak internals when something unexpected happens', async () => {
    const { db } = testContext();
    const original = db.family.findMany;
    db.family.findMany = (() => {
      throw new Error('secret connection string postgres://user:pw@host');
    }) as typeof db.family.findMany;
    try {
      const response = await api().get('/api/families').expect(500);
      expect(JSON.stringify(response.body)).not.toContain('secret');
      expect(parseWith(apiErrorSchema, response.body).error.code).toBe('INTERNAL_ERROR');
    } finally {
      db.family.findMany = original;
    }
  });

  it('treats SQL-looking search text as plain text', async () => {
    const family = await createFamily();
    const response = await api()
      .get(`/api/families/${family.id}/members`)
      .query({ q: "'; DROP TABLE members; --" })
      .expect(200);
    expect(response.body).toEqual([]);
    expect((await api().get(`/api/families/${family.id}`).expect(200)).body.memberCount).toBe(1);
  });
});

describe('request guards and headers', () => {
  it('rejects unknown Host headers (DNS rebinding)', async () => {
    const response = await api().get('/api/families').set('Host', 'evil.example').expect(421);
    expect(parseWith(apiErrorSchema, response.body).error.code).toBe('HOST_NOT_ALLOWED');
  });

  it('rejects cross-site Origin headers, including null', async () => {
    await api().get('/api/families').set('Origin', 'https://evil.example').expect(403);
    await api().post('/api/families').set('Origin', 'null').send({}).expect(403);
  });

  it('accepts localhost origins, such as the Vite dev server', async () => {
    await api().get('/api/families').set('Origin', 'http://localhost:5173').expect(200);
    await api().get('/api/families').set('Host', 'localhost:3000').expect(200);
    await api().get('/api/families').set('Host', '[::1]:3000').expect(200);
  });

  it('honours ALLOWED_HOSTS', async () => {
    const config = loadConfig({
      ...process.env,
      ALLOWED_HOSTS: 'family.lan, tree.example',
      LOG_LEVEL: 'silent',
    });
    const app = createApp({ db: testContext().db, config, logger: createLogger(config) });
    await request(app).get('/api/health').set('Host', 'family.lan:8080').expect(200);
    await request(app).get('/api/health').set('Host', 'other.lan').expect(421);
  });

  it('sets security headers and hides the framework', async () => {
    const response = await api().get('/api/health').expect(200);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBeDefined();
    expect(response.headers['x-powered-by']).toBeUndefined();
    const csp = response.headers['content-security-policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).not.toContain('upgrade-insecure-requests');
  });
});

describe('API documentation', () => {
  it('serves an OpenAPI document that covers every route', async () => {
    const response = await api().get('/api/openapi.json').expect(200);
    const document = response.body as {
      openapi: string;
      paths: Record<string, Record<string, unknown>>;
      components: { schemas: Record<string, unknown> };
    };
    expect(document.openapi).toBe('3.1.0');
    expect(Object.keys(document.paths).sort()).toEqual([
      '/families',
      '/families/{id}',
      '/families/{id}/export',
      '/families/{id}/members',
      '/families/{id}/members/{memberId}',
      '/families/{id}/relationships',
      '/families/{id}/relationships/{relationshipId}',
      '/health',
    ]);
    expect(Object.keys(document.components.schemas)).toEqual(
      expect.arrayContaining([
        'Member',
        'FamilyMember',
        'Relationship',
        'FamilyDetail',
        'MemberProfile',
        'CreateFamily',
        'CreateMember',
        'CreateRelationship',
        'ApiError',
      ]),
    );
    expect(JSON.stringify(document)).not.toContain('"$schema"');
    const unresolved = [...JSON.stringify(document).matchAll(/#\/components\/schemas\/(\w+)/g)]
      .map((match) => match[1]!)
      .filter((name) => !(name in document.components.schemas));
    expect(unresolved).toEqual([]);
  });

  it('serves Swagger UI', async () => {
    const response = await api().get('/api/docs/').expect(200);
    expect(response.text).toContain('swagger-ui');
  });
});

describe('serving the built client', () => {
  let clientDir: string;

  beforeAll(() => {
    clientDir = fs.mkdtempSync(path.join(os.tmpdir(), 'familytree-client-'));
    fs.mkdirSync(path.join(clientDir, 'assets'));
    fs.writeFileSync(
      path.join(clientDir, 'index.html'),
      '<!doctype html><title>FamilyTree</title>',
    );
    fs.writeFileSync(path.join(clientDir, 'assets', 'app-abc123.js'), 'console.log(1)');
  });
  afterAll(() => fs.rmSync(clientDir, { recursive: true, force: true }));

  const clientApp = () => {
    const config = loadConfig({ ...process.env, CLIENT_DIST_DIR: clientDir, LOG_LEVEL: 'silent' });
    return createApp({ db: testContext().db, config, logger: createLogger(config) });
  };

  it('serves index.html at the root and for client-side routes', async () => {
    const app = clientApp();
    for (const route of ['/', '/families/abc', '/families/abc/members/def']) {
      const response = await request(app).get(route).expect(200);
      expect(response.text).toContain('<title>FamilyTree</title>');
      expect(response.headers['cache-control']).toBe('no-cache');
    }
  });

  it('caches fingerprinted assets for a year', async () => {
    const response = await request(clientApp()).get('/assets/app-abc123.js').expect(200);
    expect(response.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('keeps unknown API routes as JSON 404s instead of serving index.html', async () => {
    const response = await request(clientApp()).get('/api/nope').expect(404);
    expect(response.headers['content-type']).toMatch(/application\/json/);
  });

  it('does not serve files outside the client directory', async () => {
    const response = await request(clientApp()).get('/assets/..%2f..%2fetc%2fpasswd');
    expect(response.text).not.toContain('root:');
  });
});
