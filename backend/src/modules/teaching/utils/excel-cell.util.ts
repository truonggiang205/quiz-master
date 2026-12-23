const DAY_MS = 24 * 60 * 60 * 1000;
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);

/**
 * Đưa giá trị ô ngày trong Excel về YYYY-MM-DD. Hỗ trợ ô kiểu Date (số serial),
 * `YYYY-MM-DD` và `DD/MM/YYYY`. Trả về null khi không đọc được.
 */
export function parseExcelDate(value: unknown): string | null {
  let year: number, month: number, day: number;

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 61) return null; // Trước 01/03/1900, Excel đếm sai ngày
    const serial = new Date(EXCEL_EPOCH_MS + Math.floor(value) * DAY_MS);
    [year, month, day] = [serial.getUTCFullYear(), serial.getUTCMonth() + 1, serial.getUTCDate()];
  } else {
    const text = String(value ?? '').trim();
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(text);
    const vn = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
    if (iso) [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
    else if (vn) [year, month, day] = [Number(vn[3]), Number(vn[2]), Number(vn[1])];
    else return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return date.toISOString().substring(0, 10);
}
