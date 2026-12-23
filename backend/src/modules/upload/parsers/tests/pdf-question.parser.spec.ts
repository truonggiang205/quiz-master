import { describe, expect, it } from 'vitest';
import { parsePdf } from '../pdf.parser.js';
import { parseQuestions } from '../question.parser.js';

/** Tạo một PDF tối giản, mỗi phần tử là một trang gồm nhiều dòng chữ. */
function buildPdf(pages: string[][]): Buffer {
  const objects: string[] = [];
  const pageIds = pages.map((_, i) => 4 + i * 2);
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  pages.forEach((lines, i) => {
    const stream = `BT /F1 12 Tf 50 750 Td ${lines.map((line) => `(${line}) Tj 0 -20 Td`).join(' ')} ET`;
    objects[pageIds[i]] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageIds[i] + 1} 0 R >>`;
    objects[pageIds[i] + 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = body.length;
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = body.length;
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) body += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body, 'latin1');
}

describe('PDF question import', () => {
  it('đọc câu hỏi qua nhiều trang và nhận đáp án ghi bằng chữ', async () => {
    const questions = parseQuestions(
      await parsePdf(
        buildPdf([
          ['Question 1. Two plus two?', 'A. 3', 'B. 4', 'C. 5', 'D. 6'],
          ['Answer: B', 'Question 2. Capital of France?', 'A. Rome', 'B. Berlin', 'C. Paris', 'D. Madrid'],
        ]),
      ),
    );

    expect(questions).toHaveLength(2);
    expect(questions[0].content).toBe('Two plus two?');
    expect(questions[0].options.map((o) => o.text)).toEqual(['3', '4', '5', '6']);
    expect(questions[0].options.map((o) => o.isCorrect)).toEqual([false, true, false, false]);
    expect(questions[0].warnings).toEqual([]);
    // Không có dấu hiệu đáp án: để trống và cảnh báo, không tự chọn A
    expect(questions[1].options.some((o) => o.isCorrect)).toBe(false);
    expect(questions[1].warnings).toEqual(['Chưa xác định được đáp án đúng']);
  });
});

describe('Đáp án ghi bằng chữ', () => {
  const line = (text: string, isBold = false) => ({ text, isBold, isHighlight: false });

  it('bảng đáp án cuối file được áp vào lựa chọn, ưu tiên hơn chữ in đậm', () => {
    const [question] = parseQuestions([
      line('Câu 1. Chọn đáp án'),
      line('A. Một', true),
      line('B. Hai'),
      line('Câu 1: B'),
    ]);
    expect(question.correctAnswer).toBe('B');
    expect(question.options.map((o) => o.isCorrect)).toEqual([false, true]);
  });
});
