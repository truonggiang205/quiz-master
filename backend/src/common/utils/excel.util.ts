import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';

export type ExcelCell = string | number | boolean | undefined;

const MAX_IMPORT_ROWS = 10_000;
const LEGACY_XLS_SIGNATURE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0]);

/** Đưa giá trị ô của ExcelJS về kiểu đơn giản: ngày thành YYYY-MM-DD, giờ thành HH:mm. */
function normalizeValue(value: ExcelJS.CellValue): ExcelCell {
  if (value === null || value === undefined) return undefined;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return undefined;
    const iso = value.toISOString(); // ExcelJS biểu diễn ngày giờ trong ô bằng UTC
    return value.getUTCFullYear() < 1900 ? iso.substring(11, 16) : iso.substring(0, 10);
  }
  if (typeof value !== 'object') return value;
  if ('richText' in value) return value.richText.map((part) => part.text).join('');
  if ('hyperlink' in value) return normalizeValue(value.text as ExcelJS.CellValue);
  if ('formula' in value || 'sharedFormula' in value) return normalizeValue(value.result as ExcelJS.CellValue);
  return undefined; // Ô lỗi như #N/A
}

/**
 * Đọc sheet đầu tiên thành lưới ô. `grid[i]` luôn là dòng Excel thứ `i + 1`;
 * dòng trống là mảng rỗng. Ô gộp chỉ có giá trị ở ô đầu tiên.
 */
export async function readFirstSheet(buffer: Buffer): Promise<ExcelCell[][]> {
  if (buffer.subarray(0, 4).equals(LEGACY_XLS_SIGNATURE)) {
    throw new BadRequestException('File .xls (Excel 97-2003) không được hỗ trợ. Hãy mở file và lưu lại dạng .xlsx');
  }
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  } catch {
    throw new BadRequestException('File không đúng định dạng Excel (.xlsx)');
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new BadRequestException('File Excel không có sheet nào');

  const grid: ExcelCell[][] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber > MAX_IMPORT_ROWS) {
      throw new BadRequestException(`File Excel vượt quá ${MAX_IMPORT_ROWS} dòng`);
    }
    const cells: ExcelCell[] = [];
    row.eachCell((cell, column) => {
      if (cell.isMerged && cell.master.address !== cell.address) return;
      cells[column - 1] = normalizeValue(cell.value);
    });
    grid[rowNumber - 1] = Array.from(cells);
  });
  return Array.from(grid, (row) => row ?? []);
}

/** Tạo file .xlsx một sheet từ các dòng dữ liệu, dòng đầu là tiêu đề. */
export async function writeSheet(name: string, rows: unknown[][], columnWidths: number[] = []): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(name);
  sheet.addRows(rows);
  columnWidths.forEach((width, index) => {
    sheet.getColumn(index + 1).width = width;
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
