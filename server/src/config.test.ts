import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

describe('loadConfig', () => {
  it('has sensible defaults', () => {
    const config = loadConfig({});
    expect(config).toMatchObject({
      nodeEnv: 'development',
      host: '0.0.0.0',
      port: 3000,
      logLevel: 'info',
      allowedHosts: ['localhost', '127.0.0.1', '[::1]'],
      version: '1.0.0',
    });
    expect(config.clientDistDir).toMatch(/client[\\/]dist$/);
  });

  it('reads the documented variables', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      PORT: '3001',
      LOG_LEVEL: 'debug',
      DB_HOST: 'postgres',
      DB_PASSWORD: 'secret',
    });
    expect(config).toMatchObject({ nodeEnv: 'production', port: 3001, logLevel: 'debug' });
    expect(config.databaseUrl).toContain('@postgres:5432/familytree');
  });

  it('treats empty values, as passed by Docker Compose, as unset', () => {
    const config = loadConfig({
      PORT: '',
      LOG_LEVEL: '',
      ALLOWED_HOSTS: '',
      CLIENT_DIST_DIR: '',
      HOST: '',
    });
    expect(config).toMatchObject({ port: 3000, logLevel: 'info', host: '0.0.0.0' });
    expect(config.allowedHosts).toHaveLength(3);
  });

  it('adds ALLOWED_HOSTS to the defaults', () => {
    const config = loadConfig({ ALLOWED_HOSTS: ' family.lan ,, tree.example ' });
    expect(config.allowedHosts).toEqual([
      'localhost',
      '127.0.0.1',
      '[::1]',
      'family.lan',
      'tree.example',
    ]);
  });

  it.each([
    [{ PORT: 'abc' }, /PORT/],
    [{ PORT: '0' }, /PORT/],
    [{ PORT: '70000' }, /PORT/],
    [{ LOG_LEVEL: 'loud' }, /LOG_LEVEL/],
    [{ NODE_ENV: 'staging' }, /NODE_ENV/],
  ])('rejects invalid values %j', (env, message) => {
    expect(() => loadConfig(env)).toThrow(message);
  });

  it('refuses to run in production without database credentials', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/DB_PASSWORD/);
    expect(() => loadConfig({ NODE_ENV: 'production', DB_PASSWORD: '' })).toThrow(/DB_PASSWORD/);
    expect(() =>
      loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgresql://u:p@h/db' }),
    ).not.toThrow();
  });
});
