export type DatabaseSsl = { rejectUnauthorized: boolean; minVersion?: 'TLSv1.2' };

/**
 * TLS options shared by the app and the database scripts.
 *
 * TiDB Cloud refuses plain connections and uses a public CA that Node already
 * trusts, so its certificate is verified. Aiven signs with a private CA per
 * project, which this app does not have, so that certificate is not verified.
 */
export function databaseSsl(host = process.env.DB_HOST || ''): DatabaseSsl | undefined {
  if (host.endsWith('.tidbcloud.com')) return { rejectUnauthorized: true, minVersion: 'TLSv1.2' };
  if (process.env.DB_SSL === 'true' || host.includes('aivencloud.com')) return { rejectUnauthorized: false };
  return undefined;
}
