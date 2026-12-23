import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { readFirstSheet, writeSheet } from './excel.util.js';

describe('Đọc và ghi file Excel', () => {
  it('ghi rồi đọc lại đúng dữ liệu, giữ nguyên vị trí dòng trống', async () => {
    const buffer = await writeSheet('Diem', [['STT', 'Tên'], [], [1, 'Nguyễn Văn An']], [6, 25]);
    expect(await readFirstSheet(buffer)).toEqual([['STT', 'Tên'], [], [1, 'Nguyễn Văn An']]);
  });

  it('đọc ô ngày, giờ, liên kết email, chữ định dạng, công thức, ô lỗi và ô gộp', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('S');
    sheet.getCell('A1').value = new Date(Date.UTC(2026, 9, 17));
    sheet.getCell('B1').value = new Date(Date.UTC(1899, 11, 30, 8, 30));
    sheet.getCell('C1').value = { text: 'a@x.vn', hyperlink: 'mailto:a@x.vn' };
    sheet.getCell('D1').value = { richText: [{ text: 'Hàm ' }, { text: 'số' }] };
    sheet.getCell('E1').value = { formula: '4+5', result: 9 } as ExcelJS.CellValue;
    sheet.getCell('F1').value = { error: '#N/A' } as ExcelJS.CellValue;
    sheet.getCell('A2').value = 'gộp';
    sheet.mergeCells('A2:C2');
    const grid = await readFirstSheet(Buffer.from(await workbook.xlsx.writeBuffer()));

    expect(grid[0].slice(0, 5)).toEqual(['2026-10-17', '08:30', 'a@x.vn', 'Hàm số', 9]);
    expect(grid[0][5]).toBeUndefined();
    expect(grid[1].filter((cell) => cell !== undefined)).toEqual(['gộp']);
  });

  it('báo lỗi rõ ràng với file .xls cũ và file không phải Excel', async () => {
    const xls = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    await expect(readFirstSheet(xls)).rejects.toThrow('lưu lại dạng .xlsx');
    await expect(readFirstSheet(Buffer.from('không phải excel'))).rejects.toThrow('không đúng định dạng');
  });
});
