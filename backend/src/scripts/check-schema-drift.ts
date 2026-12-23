import 'reflect-metadata';
import 'dotenv/config';
import path from 'node:path';
import { DataSource } from 'typeorm';

/**
 * Read-only check that the migrations and the entities describe the same
 * tables and columns. CI runs it on a database built only from migrations, so
 * an entity change without a migration fails the build.
 *
 * Ignored on purpose: index and foreign-key differences (hand-written
 * migrations use readable names where TypeORM generates hashes) and columns
 * that exist only in the database (create-quiz-attempts.ts adds
 * submissions.answerReleaseAt, which no entity maps).
 */
async function checkSchemaDrift() {
  const host = process.env.DB_HOST || 'localhost';
  const dataSource = new DataSource({
    type: 'mysql',
    host,
    port: Number(process.env.DB_PORT) || 3306,
    username: process.env.DB_USERNAME || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_DATABASE || 'quizmaster',
    ssl: process.env.DB_SSL === 'true' || host.includes('aivencloud.com') ? { rejectUnauthorized: false } : false,
    entities: [path.join(import.meta.dirname, '..', '**', '*.entity.js')],
    synchronize: false,
  });
  await dataSource.initialize();
  try {
    if (!dataSource.entityMetadatas.length) throw new Error('No entities were loaded; the drift check would be meaningless.');
    // log() only computes the statements synchronize() would run; it executes none.
    const { upQueries } = await dataSource.driver.createSchemaBuilder().log();
    const ignored = [
      /^(CREATE (UNIQUE )?INDEX|DROP INDEX)\b/i,
      /^ALTER TABLE \S+ (ADD (UNIQUE )?INDEX|DROP INDEX|ADD CONSTRAINT|DROP FOREIGN KEY|DROP COLUMN)\b/i,
    ];
    const drift = upQueries.map(({ query }) => query).filter((query) => !ignored.some((pattern) => pattern.test(query)));
    if (drift.length) {
      console.error(`Schema drift: ${drift.length} change(s) have no migration:\n${drift.join('\n')}`);
      process.exitCode = 1;
    } else {
      console.log(`No schema drift across ${dataSource.entityMetadatas.length} entities.`);
    }
  } finally {
    await dataSource.destroy();
  }
}

checkSchemaDrift().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
