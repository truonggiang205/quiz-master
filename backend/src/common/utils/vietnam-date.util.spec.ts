import { describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { normalizeMonth, vietnamDayRange, vietnamMonth, vietnamToday } from './vietnam-date.util.js';

describe('Ngày giờ Việt Nam', () => {
  it('không lùi ngày/tháng trong khung 00:00–07:00 giờ Việt Nam', () => {
    const earlyMorning = new Date('2026-12-31T18:30:00Z'); // 01:30 ngày 01/01/2027 ở Việt Nam
    expect(vietnamToday(earlyMorning)).toBe('2027-01-01');
    expect(vietnamMonth(earlyMorning)).toBe('2027-01');
  });

  it('tính một ngày từ 0h đến 24h giờ Việt Nam', () => {
    expect(vietnamDayRange('2027-01-01')).toEqual({
      start: new Date('2026-12-31T17:00:00Z'),
      end: new Date('2027-01-01T17:00:00Z'),
    });
    expect(() => vietnamDayRange('abc')).toThrow(BadRequestException);
  });

  it('chuẩn hóa mọi cách truyền tháng về YYYY-MM', () => {
    expect(normalizeMonth('2027-01')).toBe('2027-01');
    expect(normalizeMonth('2027-1')).toBe('2027-01');
    expect(normalizeMonth('1', '2027')).toBe('2027-01');
    expect(normalizeMonth()).toBeUndefined();
  });

  it('từ chối tháng không hợp lệ thay vì trả về danh sách rỗng', () => {
    for (const [month, year] of [['1'], ['2027-13'], ['0', '2027'], ['abc', '2027'], [undefined, '2027']]) {
      expect(() => normalizeMonth(month, year)).toThrow(BadRequestException);
    }
  });
});
