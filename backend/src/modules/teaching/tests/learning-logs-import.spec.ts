import { describe, expect, it } from 'vitest';
import * as xlsx from 'xlsx';
import { parseExcelDate } from '../utils/excel-cell.util.js';
import { parseLearningLogRows } from '../utils/learning-logs-import.util.js';

const sheet = (rows: unknown[][]) => xlsx.utils.aoa_to_sheet(rows);

describe('Nhập nhật ký học tập từ Excel', () => {
  it('đọc được file do hệ thống xuất cho một học sinh', () => {
    const rows = parseLearningLogRows(
      sheet([
        [],
        ['NHẬT KÝ HỌC TẬP'],
        [],
        ['HỌC SINH', null, 'Hà Giang', null, 'LỚP HỌC', null, 'Kèm 1-1'],
        [],
        ['STT', 'NGÀY', 'THỜI GIAN', 'NỘI DUNG HỌC TẬP', 'BTVN', 'Ý THỨC', 'NHẬN XÉT', 'GHI CHÚ'],
        [1, '17/10/2026', '08:00 – 09:30', 'Hàm số', '100%', 'Tốt', '—', 'Ôn thêm'],
        ['TỔNG CỘNG TIẾN ĐỘ', null, null, '1 buổi học đã ghi nhận'],
      ]),
    );
    expect(rows).toEqual([
      {
        rowNum: 7, email: '', studentName: 'Hà Giang', className: '', date: '2026-10-17', startTime: '08:00',
        content: 'Hàm số', homework: '100%', attitude: 'Tốt', comment: '', note: 'Ôn thêm',
      },
    ]);
  });

  it('vẫn đọc được mẫu cũ có cột Email; cột thiếu là undefined để không ghi đè dữ liệu', () => {
    const rows = parseLearningLogRows(
      sheet([['Email', 'Ngày học', 'Nội dung buổi học'], ['a@x.vn', '2026-10-17', 'Hình học']]),
    );
    expect(rows).toHaveLength(1);
    expect(rows![0]).toMatchObject({ rowNum: 2, email: 'a@x.vn', date: '2026-10-17', content: 'Hình học' });
    expect(rows![0].comment).toBeUndefined();
  });

  it('trả về null khi không có dòng tiêu đề', () => {
    expect(parseLearningLogRows(sheet([['x', 'y'], [1, 2]]))).toBeNull();
  });

  it('đọc ngày ở mọi kiểu ô thường gặp', () => {
    expect(parseExcelDate('17/10/2026')).toBe('2026-10-17');
    expect(parseExcelDate('2026-10-17')).toBe('2026-10-17');
    expect(parseExcelDate(46312)).toBe('2026-10-17');
    expect(parseExcelDate('31/02/2026')).toBeNull();
    expect(parseExcelDate(undefined)).toBeNull();
  });
});
