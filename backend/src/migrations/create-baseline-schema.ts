import 'dotenv/config';
import mysql from 'mysql2/promise';
import { BASELINE_STATEMENTS } from './baseline-schema.statements.js';

const MIGRATION_NAME = '20261223_baseline_schema_v1';
const MIGRATION_LOCK = 'quizmaster:baseline_schema:v1';
const CONFIRMATION = 'baseline-schema-v1';

export interface BaselineMigrationReport {
  migration: string;
  database: string;
  statementsApplied: number;
  alreadyRecorded: boolean;
}

/**
 * Creates every base table in an EMPTY database. It never alters an existing
 * schema: a database that already has tables (production included) is refused,
 * unless this very migration is recorded there, in which case it is a no-op.
 *
 * MySQL commits DDL implicitly, so a run that dies half-way leaves tables
 * behind. The next run then refuses; drop and recreate the database instead.
 */
export async function createBaselineSchema(): Promise<BaselineMigrationReport> {
  const host = process.env.DB_HOST || 'localhost';
  const database = process.env.DB_DATABASE || 'quizmaster';
  const local = ['localhost', '127.0.0.1', '::1'].includes(host);
  if (process.env.DB_MIGRATION_CONFIRM !== CONFIRMATION) {
    throw new Error(`Refusing baseline schema: set DB_MIGRATION_CONFIRM=${CONFIRMATION}.`);
  }
  if (!local && process.env.DB_MIGRATION_REMOTE_APPROVED !== CONFIRMATION) {
    throw new Error(`Refusing remote baseline schema: set DB_MIGRATION_REMOTE_APPROVED=${CONFIRMATION} after checking the target.`);
  }

  const connection = await mysql.createConnection({
    host,
    port: Number(process.env.DB_PORT || 3306),
    database,
    user: process.env.DB_USERNAME || 'root',
    password: process.env.DB_PASSWORD || '',
    ssl: process.env.DB_SSL === 'true' || host.includes('aivencloud.com') ? { rejectUnauthorized: false } : undefined,
  });
  let lockHeld = false;
  try {
    const [lockRows] = await connection.query<any[]>('SELECT GET_LOCK(?, 0) AS acquired', [MIGRATION_LOCK]);
    if (Number(lockRows[0]?.acquired) !== 1) {
      throw new Error('Refusing baseline schema: another baseline migration is running.');
    }
    lockHeld = true;

    const [tableRows] = await connection.query<any[]>(
      'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()',
    );
    const tables = tableRows.map((row) => row.name as string);
    if (tables.includes('schema_migrations')) {
      const [applied] = await connection.execute<any[]>('SELECT name FROM schema_migrations WHERE name = ?', [MIGRATION_NAME]);
      if (applied.length) return { migration: MIGRATION_NAME, database, statementsApplied: 0, alreadyRecorded: true };
    }
    const existing = tables.filter((table) => table !== 'schema_migrations');
    if (existing.length) {
      throw new Error(`Refusing baseline schema: database "${database}" is not empty (${existing.length} tables, e.g. ${existing[0]}).`);
    }
    const [charsetRows] = await connection.query<any[]>('SELECT @@character_set_database AS charset');
    if (charsetRows[0]?.charset !== 'utf8mb4') {
      throw new Error(`Refusing baseline schema: database charset must be utf8mb4, found ${charsetRows[0]?.charset}.`);
    }

    for (const statement of BASELINE_STATEMENTS) await connection.query(statement);
    await connection.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name varchar(128) NOT NULL PRIMARY KEY,
      appliedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    ) ENGINE=InnoDB`);
    await connection.execute('INSERT INTO schema_migrations (name) VALUES (?)', [MIGRATION_NAME]);
    return { migration: MIGRATION_NAME, database, statementsApplied: BASELINE_STATEMENTS.length, alreadyRecorded: false };
  } finally {
    if (lockHeld) {
      try { await connection.query('SELECT RELEASE_LOCK(?)', [MIGRATION_LOCK]); } catch { /* close releases it */ }
    }
    await connection.end();
  }
}

if (process.argv[1]?.includes('create-baseline-schema')) {
  createBaselineSchema()
    .then((report) => console.log('Baseline schema migration completed', JSON.stringify(report)))
    .catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    });
}
