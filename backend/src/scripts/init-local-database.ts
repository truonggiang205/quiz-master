import 'dotenv/config';
import mysql from 'mysql2/promise';
import { createBaselineSchema } from '../migrations/create-baseline-schema.js';
import { createQuizAttemptsTable } from '../migrations/create-quiz-attempts.js';
import { createSystemSettingsTable } from '../migrations/create-system-settings.js';

/**
 * One command to build a fresh LOCAL database: creates it when missing, then
 * runs every schema migration in order. Safe to repeat. Remote databases must
 * go through the individual migration commands and their approvals.
 *
 * When you add a schema migration, append it to the list below.
 */
async function initLocalDatabase() {
  const host = process.env.DB_HOST || 'localhost';
  const database = process.env.DB_DATABASE || 'quizmaster';
  if (!['localhost', '127.0.0.1', '::1'].includes(host) || process.env.NODE_ENV === 'production') {
    throw new Error('Refusing db:init: this command only targets a local development/test database.');
  }
  const connection = await mysql.createConnection({
    host,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USERNAME || 'root',
    password: process.env.DB_PASSWORD || '',
  });
  let serverUuid: string;
  try {
    await connection.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4', [database]);
    const [rows] = await connection.query<any[]>('SELECT @@server_uuid AS serverUuid');
    serverUuid = rows[0].serverUuid;
  } finally {
    await connection.end();
  }

  // The migrations keep their own guards; this local-only command satisfies them.
  Object.assign(process.env, {
    DB_MIGRATION_ENVIRONMENT: 'development',
    DB_MIGRATION_ENVIRONMENT_ALLOWLIST: 'development',
    DB_MIGRATION_DATABASE_ALLOWLIST: database,
    DB_MIGRATION_SERVER_UUID: serverUuid,
  });
  const migrations: Array<{ confirm: string; run: () => Promise<unknown> }> = [
    { confirm: 'baseline-schema-v1', run: () => createBaselineSchema() },
    { confirm: 'quiz-attempts-v1', run: () => createQuizAttemptsTable() },
    { confirm: 'system-settings-v1', run: () => createSystemSettingsTable() },
  ];
  for (const { confirm, run } of migrations) {
    process.env.DB_MIGRATION_CONFIRM = confirm;
    console.log(JSON.stringify(await run()));
  }
}

initLocalDatabase().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
