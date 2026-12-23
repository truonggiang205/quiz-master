import * as xlsx from 'xlsx';
import { parseExcelDate } from './excel-cell.util.js';

/**
 * Tên cột được chấp nhận khi nhập nhật ký. Bao gồm cả tiêu đề của file do hệ thống
 * xuất ra, để file xuất có thể sửa rồi nhập lại.
 */
const COLUMN_ALIASES = {
  index: ['stt'],
  email: ['email'],
  studentName: ['học sinh', 'tên học sinh', 'họ tên', 'họ và tên'],
  className: ['lớp học', 'lớp'],
  date: ['ngày học', 'ngày', 'date'],
  time: ['thời gian', 'giờ học'],
  content: ['nội dung buổi học', 'nội dung học tập', 'nội dung', 'content'],
  homework: ['btvn giao về', 'btvn', 'homework'],
  attitude: ['ý thức học tập', 'ý thức', 'attitude'],
  comment: ['nhận xét của giáo viên', 'nhận xét', 'comment'],
  note: ['ghi chú thêm', 'ghi chú', 'note'],
} as const;

type ColumnKey = keyof typeof COLUMN_ALIASES;

export interface ImportedLogRow {
  rowNum: number; // Số dòng thật trong file Excel
  email: string;
  studentName: string;
  className: string;
  date: string | null; // YYYY-MM-DD
  startTime: string; // HH:mm, rỗng nếu file không có
  // undefined = file không có cột này, giữ nguyên dữ liệu cũ
  content?: string;
  homework?: string;
  attitude?: string;
  comment?: string;
  note?: string;
}

const normalizeHeader = (cell: unknown): string =>
  String(cell ?? '').normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');

function cellText(cell: unknown): string {
  const text = String(cell ?? '').trim();
  return text === '—' ? '' : text; // File xuất dùng "—" cho ô trống
}

function mapColumns(row: unknown[]): Partial<Record<ColumnKey, number>> {
  const headers = Array.from(row, normalizeHeader);
  const columns: Partial<Record<ColumnKey, number>> = {};
  for (const key of Object.keys(COLUMN_ALIASES) as ColumnKey[]) {
    for (const alias of COLUMN_ALIASES[key]) {
      const index = headers.indexOf(alias);
      if (index >= 0) {
        columns[key] = index;
        break;
      }
    }
  }
  return columns;
}

/** Trả về null khi không tìm thấy dòng tiêu đề hợp lệ. */
export function parseLearningLogRows(sheet: xlsx.WorkSheet): ImportedLogRow[] | null {
  const firstRow = sheet['!ref'] ? xlsx.utils.decode_range(sheet['!ref']).s.r : 0;
  const grid: unknown[][] = xlsx.utils.sheet_to_json(sheet, { header: 1, blankrows: true });

  let columns: Partial<Record<ColumnKey, number>> = {};
  const headerIdx = grid.slice(0, 30).findIndex((row) => {
    if (!Array.isArray(row)) return false;
    columns = mapColumns(row);
    return columns.date !== undefined && (columns.content !== undefined || columns.email !== undefined);
  });
  if (headerIdx < 0) return null;

  // File xuất cho một học sinh ghi tên ở phần thông tin phía trên bảng, không có cột riêng
  let sheetStudentName = '';
  if (columns.studentName === undefined) {
    for (const row of grid.slice(0, headerIdx)) {
      const labelIdx = Array.from(row || [], normalizeHeader).indexOf('học sinh');
      if (labelIdx >= 0) {
        sheetStudentName = cellText(row.slice(labelIdx + 1).find((cell) => cellText(cell)));
        break;
      }
    }
  }

  const rows: ImportedLogRow[] = [];
  for (let i = headerIdx + 1; i < grid.length; i++) {
    const row = grid[i] || [];
    const get = (key: ColumnKey) => (columns[key] === undefined ? undefined : row[columns[key]!]);
    const text = (key: ColumnKey) => (columns[key] === undefined ? undefined : cellText(get(key)));

    if (!row.some((cell) => cellText(cell))) continue;
    // Bỏ dòng tổng kết / dòng thông báo trống của file xuất (cột STT không phải là số)
    if (/^(tổng cộng|chưa có nhật ký)/.test(normalizeHeader(row[columns.index ?? 0]))) continue;

    rows.push({
      rowNum: firstRow + i + 1,
      email: text('email') || '',
      studentName: text('studentName') || sheetStudentName,
      className: text('className') || '',
      date: parseExcelDate(get('date')),
      startTime: /^(\d{1,2}:\d{2})/.exec(text('time') || '')?.[1].padStart(5, '0') || '',
      content: text('content'),
      homework: text('homework'),
      attitude: text('attitude'),
      comment: text('comment'),
      note: text('note'),
    });
  }
  return rows;
}
