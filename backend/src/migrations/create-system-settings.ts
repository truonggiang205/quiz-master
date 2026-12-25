import 'dotenv/config';
import mysql from 'mysql2/promise';
import { databaseSsl } from '../common/config/database-ssl.config.js';

const MIGRATION_NAME = '20261223_system_settings_v1';

function configuredAllowlist(value: string | undefined, fallback: string[]): Set<string> {
  return new Set((value || fallback.join(',')).split(',').map(item => item.trim()).filter(Boolean));
}

/**
 * Không bao giờ chạy lúc khởi động ứng dụng. Người vận hành phải xác nhận đúng tên
 * database và UUID của máy chủ MySQL, giống migration quiz_attempts.
 */
function readTarget() {
  const host = process.env.DB_HOST || 'localhost';
  const port = Number(process.env.DB_PORT || 3306);
  const database = process.env.DB_DATABASE || 'quizmaster';
  const environment = process.env.DB_MIGRATION_ENVIRONMENT || process.env.NODE_ENV || '';
  const local = ['localhost', '127.0.0.1', '::1'].includes(host);
  const allowedDatabases = configuredAllowlist(
    process.env.DB_MIGRATION_DATABASE_ALLOWLIST,
    ['quizmaster', 'quizmaster_local', 'quizmaster_test', 'quizmaster_external_migration_test'],
  );
  const allowedEnvironments = configuredAllowlist(
    process.env.DB_MIGRATION_ENVIRONMENT_ALLOWLIST,
    local ? ['development', 'test'] : [],
  );
  const expectedServerUuid = process.env.DB_MIGRATION_SERVER_UUID || process.env.DB_MIGRATION_TEST_SERVER_UUID;

  if (process.env.DB_MIGRATION_CONFIRM !== 'system-settings-v1' || !allowedDatabases.has(database) ||
      !allowedEnvironments.has(environment) || !expectedServerUuid) {
    throw new Error('Refusing schema migration: require DB_MIGRATION_CONFIRM=system-settings-v1, an allowlisted DB_MIGRATION_ENVIRONMENT/database, and DB_MIGRATION_SERVER_UUID.');
  }
  // A remote target needs an additional, deliberately separate acknowledgement.
  if (!local && process.env.DB_MIGRATION_REMOTE_APPROVED !== 'system-settings-v1') {
    throw new Error('Refusing remote schema migration: set DB_MIGRATION_REMOTE_APPROVED=system-settings-v1 after approved backup/preflight.');
  }
  return { host, port, database, expectedServerUuid };
}

/** Bảng lưu cài đặt của trang Admin (cho phép đăng ký, chế độ bảo trì). Chạy lại nhiều lần không ảnh hưởng dữ liệu. */
export async function createSystemSettingsTable() {
  const { host, port, database, expectedServerUuid } = readTarget();
  const connection = await mysql.createConnection({
    host, port, database, user: process.env.DB_USERNAME || 'root', password: process.env.DB_PASSWORD || '',
    ssl: databaseSsl(host),
  });
  try {
    const [serverIdentity] = await connection.query<any[]>('SELECT @@server_uuid AS serverUuid');
    if (serverIdentity[0]?.serverUuid !== expectedServerUuid) {
      throw new Error('Refusing schema migration: connected MySQL server does not match DB_MIGRATION_SERVER_UUID.');
    }
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS system_settings (
        settingKey varchar(64) NOT NULL,
        settingValue varchar(255) NOT NULL,
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (settingKey)
      ) ENGINE=InnoDB`);
    await connection.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name varchar(128) PRIMARY KEY, appliedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    ) ENGINE=InnoDB`);
    await connection.execute('INSERT IGNORE INTO schema_migrations (name) VALUES (?)', [MIGRATION_NAME]);
    return { migration: MIGRATION_NAME, database };
  } finally {
    await connection.end();
  }
}

if (process.argv[1]?.includes('create-system-settings')) {
  createSystemSettingsTable().then(report => console.log('system_settings migration completed', JSON.stringify(report))).catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
