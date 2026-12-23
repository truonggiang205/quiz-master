import { describe, it, expect } from 'vitest';
import { ScoresService } from '../services/scores.service.js';
import { BadRequestException } from '@nestjs/common';

describe('ScoresService - Validation & Matrix calculations', () => {
  const service = new ScoresService(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );

  it('TC-TCH-SCORE-UNIT-001: Validate khoảng điểm hợp lệ: 0 <= score <= maxScore', () => {
    // Valid: 8 / 10
    expect(() => (service as any).validateScoreRange(8, 10)).not.toThrow();

    // Valid: 0 / 10
    expect(() => (service as any).validateScoreRange(0, 10)).not.toThrow();

    // Valid: 10 / 10
    expect(() => (service as any).validateScoreRange(10, 10)).not.toThrow();

    // Invalid: score < 0
    expect(() => (service as any).validateScoreRange(-1, 10)).toThrow(BadRequestException);

    // Invalid: maxScore <= 0
    expect(() => (service as any).validateScoreRange(5, 0)).toThrow(BadRequestException);

    // Invalid: score > maxScore (12 / 10)
    expect(() => (service as any).validateScoreRange(12, 10)).toThrow(BadRequestException);
  });

  it('TC-TCH-SCORE-UNIT-002: Nhập điểm bằng id tài khoản được lưu theo id hồ sơ và hiện trong bảng ma trận', async () => {
    const store: any[] = [];
    const user = { id: 'user-1', name: 'An', email: 'an@example.com' };
    const profile = { id: 'ts-1', teacherId: 't-1', studentAccountId: 'user-1', fullName: 'An', email: null };
    const withProfile = new ScoresService(
      {
        create: (d: any) => d,
        save: async (d: any) => { store.push(d); return d; },
        find: async () => store.map((s) => ({ ...s, student: profile })),
      } as any,
      { findOne: async () => ({ id: 'class-1', name: 'Lớp A', teacherId: 't-1', students: [user] }) } as any,
      {} as any,
      {} as any,
      {
        find: async () => [profile],
        findOne: async ({ where }: any) =>
          where.some((w: any) => w.id === 'ts-1' || w.studentAccountId === 'user-1') ? profile : null,
      } as any,
    );
    const dto = {
      classId: 'class-1', assessmentType: 'QUIZ' as const, assessmentName: '15 phút', score: 8, date: '2026-12-23',
    };

    await withProfile.createScore('t-1', { ...dto, studentId: 'user-1' });
    expect(store[0].studentId).toBe('ts-1');

    const matrix = await withProfile.getClassScoreMatrix('t-1', 'class-1');
    expect(matrix.students).toHaveLength(1);
    expect(matrix.students[0]).toMatchObject({ studentId: 'ts-1', studentName: 'An', averageScore: 8 });
    expect(matrix.classAverage).toBe(8);

    await expect(withProfile.createScore('t-1', { ...dto, studentId: 'nguoi-la' })).rejects.toThrow(BadRequestException);
  });
});
