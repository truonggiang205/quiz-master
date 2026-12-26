import { BadRequestException } from '@nestjs/common';

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000; // UTC+7, không có giờ mùa hè

/** Ngày hiện tại theo giờ Việt Nam (YYYY-MM-DD), không phụ thuộc múi giờ của máy chủ. */
export function vietnamToday(now: Date = new Date()): string {
  return new Date(now.getTime() + VIETNAM_OFFSET_MS).toISOString().substring(0, 10);
}

/** Tháng hiện tại theo giờ Việt Nam (YYYY-MM). */
export function vietnamMonth(now: Date = new Date()): string {
  return vietnamToday(now).substring(0, 7);
}

/**
 * Chuẩn hóa tham số tháng về YYYY-MM. Chấp nhận `2027-01`, `2027-1` hoặc cặp
 * `month=1&year=2027`. Trả về undefined khi không truyền tháng.
 */
export function normalizeMonth(month?: string, year?: string): string | undefined {
  const rawMonth = month?.trim();
  const rawYear = year?.trim();
  if (!rawMonth && !rawYear) return undefined;

  const match =
    /^(\d{4})-(\d{1,2})$/.exec(rawMonth || '') ||
    /^(\d{4})-(\d{1,2})$/.exec(`${rawYear || ''}-${rawMonth || ''}`);
  const monthNumber = match ? Number(match[2]) : 0;
  if (!match || monthNumber < 1 || monthNumber > 12) {
    throw new BadRequestException('Tháng không hợp lệ, định dạng đúng là YYYY-MM (ví dụ 2027-01)');
  }
  return `${match[1]}-${String(monthNumber).padStart(2, '0')}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Khoảng thời gian [start, end) của một ngày YYYY-MM-DD theo giờ Việt Nam. */
export function vietnamDayRange(day: string): { start: Date; end: Date } {
  const start = new Date(`${day}T00:00:00+07:00`);
  if (Number.isNaN(start.getTime())) {
    throw new BadRequestException('Ngày không hợp lệ, định dạng đúng là YYYY-MM-DD');
  }
  return { start, end: new Date(start.getTime() + DAY_MS) };
}
