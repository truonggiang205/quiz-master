import { PDFParse } from 'pdf-parse';
import type { ParsedLine } from './question.parser.js';

export async function parsePdf(buffer: Buffer): Promise<ParsedLine[]> {
  const lines: ParsedLine[] = [];

  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  let rawText: string;
  try {
    // Mặc định thư viện chèn dòng "-- 1 of 2 --" giữa các trang, sẽ lẫn vào nội dung câu hỏi
    ({ text: rawText } = await parser.getText({ pageJoiner: '' }));
  } finally {
    await parser.destroy();
  }

  // Split by newlines and clean up
  const rawLines = rawText.split('\n');

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Handle tab-separated options on same line
    if (trimmed.includes('\t')) {
      const segments = trimmed.split('\t').map((s: string) => s.trim()).filter(Boolean);
      for (const seg of segments) {
        lines.push({ text: seg, isBold: false, isHighlight: false });
      }
    } else {
      lines.push({ text: trimmed, isBold: false, isHighlight: false });
    }
  }

  return lines;
}
