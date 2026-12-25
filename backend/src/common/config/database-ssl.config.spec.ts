import { afterEach, describe, expect, it, vi } from 'vitest';
import { databaseSsl } from './database-ssl.config.js';

describe('databaseSsl', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('verifies the certificate of TiDB Cloud, even without DB_SSL', () => {
    vi.stubEnv('DB_SSL', 'false');
    expect(databaseSsl('gateway01.ap-southeast-1.prod.aws.tidbcloud.com')).toEqual({ rejectUnauthorized: true, minVersion: 'TLSv1.2' });
  });

  it('encrypts Aiven and DB_SSL=true without verifying a private CA', () => {
    vi.stubEnv('DB_SSL', 'false');
    expect(databaseSsl('db.l.aivencloud.com')).toEqual({ rejectUnauthorized: false });
    vi.stubEnv('DB_SSL', 'true');
    expect(databaseSsl('mysql.example.com')).toEqual({ rejectUnauthorized: false });
  });

  it('uses a plain connection for a local database', () => {
    vi.stubEnv('DB_SSL', 'false');
    expect(databaseSsl('localhost')).toBeUndefined();
  });
});
