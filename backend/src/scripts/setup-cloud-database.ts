import 'dotenv/config';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import * as bcrypt from 'bcrypt';
import mysql from 'mysql2/promise';
import { databaseSsl } from '../common/config/database-ssl.config.js';
import { createId } from '../common/utils/id.util.js';
import { createBaselineSchema } from '../migrations/create-baseline-schema.js';
import { createQuizAttemptsTable } from '../migrations/create-quiz-attempts.js';
import { createSystemSettingsTable } from '../migrations/create-system-settings.js';

/**
 * Prepares a NEW cloud database (TiDB Cloud, Aiven...): creates the database,
 * every table and the first admin account. It asks for the connection details
 * instead of reading .env, so it cannot hit whatever .env happens to point to,
 * and it never prints or stores a password.
 *
 * Safe to repeat. A database that holds tables not created by the baseline
 * migration is refused by that migration, before anything is changed.
 */
const interactive = Boolean(process.stdin.isTTY);
let hideInput = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!hideInput) process.stdout.write(chunk);
    done();
  },
});
const terminal = createInterface({ input: process.stdin, output, terminal: interactive });
const lines = terminal[Symbol.asyncIterator]();

async function ask(label: string, options: { fallback?: string; secret?: boolean } = {}): Promise<string> {
  process.stdout.write(`${label}${options.fallback ? ` [${options.fallback}]` : ''}: `);
  hideInput = Boolean(options.secret);
  const { value, done } = await lines.next();
  hideInput = false;
  if (options.secret || !interactive) process.stdout.write('\n');
  if (done) throw new Error('Đã dừng: thiếu thông tin nhập vào.');
  return (options.secret ? value : value.trim()) || options.fallback || '';
}

async function askUntil(label: string, valid: (value: string) => boolean, hint: string, options: { fallback?: string; secret?: boolean } = {}) {
  for (;;) {
    const value = await ask(label, options);
    if (valid(value)) return value;
    console.log(`  ${hint}`);
  }
}

async function setupCloudDatabase() {
  console.log('Nhập thông tin trong cửa sổ Connect của dịch vụ database. Mật khẩu sẽ không hiện khi gõ hoặc dán.\n');
  const host = await askUntil('Host', (value) => /^[\w.-]+$/.test(value), 'Host chỉ gồm tên máy chủ, không có mysql:// hay cổng.');
  const port = Number(await askUntil('Port', (value) => /^\d{1,5}$/.test(value), 'Port phải là số.', { fallback: '4000' }));
  const user = await askUntil('Username', Boolean, 'Username không được để trống.');
  const password = await askUntil('Password', Boolean, 'Password không được để trống.', { secret: true });
  const database = await askUntil('Tên database', (value) => /^\w{1,64}$/.test(value), 'Chỉ dùng chữ, số và dấu gạch dưới.', { fallback: 'quizmaster' });

  const connection = await mysql.createConnection({ host, port, user, password, ssl: databaseSsl(host), connectTimeout: 20_000 });
  try {
    const [identity] = await connection.query<any[]>('SELECT VERSION() AS version, @@server_uuid AS serverUuid');
    console.log(`\nĐã kết nối ${host}, phiên bản ${identity[0].version}.`);
    const confirmation = await ask(`Gõ lại "${database}" để tạo bảng trong database này`);
    if (confirmation !== database) throw new Error('Đã dừng, chưa thay đổi gì.');
    await connection.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4', [database]);

    // The person just confirmed this exact target, which is what these guards ask for.
    Object.assign(process.env, {
      DB_HOST: host, DB_PORT: String(port), DB_USERNAME: user, DB_PASSWORD: password, DB_DATABASE: database,
      DB_MIGRATION_ENVIRONMENT: 'production',
      DB_MIGRATION_ENVIRONMENT_ALLOWLIST: 'production',
      DB_MIGRATION_DATABASE_ALLOWLIST: database,
      DB_MIGRATION_SERVER_UUID: identity[0].serverUuid,
    });
    const migrations: Array<{ confirm: string; run: () => Promise<unknown> }> = [
      { confirm: 'baseline-schema-v1', run: () => createBaselineSchema() },
      { confirm: 'quiz-attempts-v1', run: () => createQuizAttemptsTable() },
      { confirm: 'system-settings-v1', run: () => createSystemSettingsTable() },
    ];
    for (const { confirm, run } of migrations) {
      process.env.DB_MIGRATION_CONFIRM = confirm;
      process.env.DB_MIGRATION_REMOTE_APPROVED = confirm;
      await run();
    }
    console.log('Đã tạo đủ bảng.\n');

    await connection.query('USE ??', [database]);
    const [admins] = await connection.query<any[]>("SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1");
    if (admins.length) {
      console.log('Database đã có tài khoản admin nên không tạo thêm.');
    } else {
      console.log('Tạo tài khoản admin đầu tiên để đăng nhập web:');
      const email = (await askUntil('Email admin', (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'Email không hợp lệ.')).toLowerCase();
      const name = await ask('Tên hiển thị', { fallback: 'Quản trị viên' });
      const adminPassword = await askUntil('Mật khẩu admin (ít nhất 10 ký tự)', (value) => value.length >= 10 && Buffer.byteLength(value) <= 72,
        'Mật khẩu cần từ 10 ký tự và không quá 72 byte.', { secret: true });
      if (await ask('Nhập lại mật khẩu admin', { secret: true }) !== adminPassword) {
        throw new Error('Hai lần nhập mật khẩu không khớp. Bảng đã tạo xong, hãy chạy lại lệnh để tạo admin.');
      }
      await connection.execute(
        "INSERT INTO users (id, name, email, password, role, isVerified, isActive) VALUES (?, ?, ?, ?, 'ADMIN', 1, 1)",
        [createId('user'), name, email, await bcrypt.hash(adminPassword, 10)],
      );
      console.log(`Đã tạo admin ${email}.`);
    }

    console.log(`\nXong. Đặt các biến này trong Environment của backend (Render), DB_PASSWORD là mật khẩu vừa nhập:
DB_HOST=${host}
DB_PORT=${port}
DB_USERNAME=${user}
DB_DATABASE=${database}
DB_SSL=true`);
  } finally {
    await connection.end();
  }
}

setupCloudDatabase()
  .catch((error) => {
    console.error(`\n${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  })
  .finally(() => terminal.close());
