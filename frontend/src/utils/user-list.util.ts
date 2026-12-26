export interface ParsedUserRow {
  line: number;
  name: string;
  email: string;
  error?: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HAS_LETTER = /\p{L}/u;

const longest = (cells: string[]) =>
  cells.filter((cell) => HAS_LETTER.test(cell)).sort((a, b) => b.length - a.length)[0];

/**
 * Đọc danh sách dán từ Excel hoặc Google Sheets. Cột email được nhận ra nhờ dấu @,
 * họ tên là ô chữ dài nhất đứng trước email, nên cột số thứ tự hay lớp không gây nhầm.
 */
export function parseUserList(text: string): ParsedUserRow[] {
  const rows: ParsedUserRow[] = [];
  const seen = new Set<string>();

  text.split(/\r?\n/).forEach((raw, index) => {
    if (!raw.trim()) return;
    const separator = raw.includes('\t') ? '\t' : /[;,]/;
    const cells = raw.split(separator).map((cell) => cell.trim()).filter(Boolean);
    const emailIndex = cells.findIndex((cell) => cell.includes('@'));
    if (emailIndex === -1 && rows.length === 0 && /e-?mail/i.test(raw)) return; // Dòng tiêu đề

    const email = (cells[emailIndex] ?? '').toLowerCase();
    const name =
      emailIndex === -1
        ? longest(cells) ?? cells[0] ?? ''
        : longest(cells.slice(0, emailIndex)) ?? cells.slice(emailIndex + 1).find((cell) => HAS_LETTER.test(cell)) ?? '';

    let error: string | undefined;
    if (!email) error = 'Thiếu email';
    else if (!EMAIL.test(email)) error = 'Email không hợp lệ';
    else if (!name) error = 'Thiếu họ tên';
    else if (seen.has(email)) error = 'Email bị trùng trong danh sách';
    if (email) seen.add(email);
    rows.push({ line: index + 1, name, email, error });
  });
  return rows;
}

// Bỏ các ký tự dễ đọc nhầm như 0/o và 1/l/i, vì mật khẩu thường được chép tay cho học sinh
const PASSWORD_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';

export function generatePassword(length = 8): string {
  const values = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(values, (value) => PASSWORD_CHARS[value % PASSWORD_CHARS.length]).join('');
}
