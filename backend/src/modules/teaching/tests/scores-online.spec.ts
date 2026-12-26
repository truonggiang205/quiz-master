import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { ScoresService } from '../services/scores.service.js';

const teacherId = 't-1';
const classId = 'class-1';
const user = { id: 'user-1', name: 'An', email: 'an@example.com' };
const profile = { id: 'ts-1', teacherId, studentAccountId: 'user-1', fullName: 'Nguyễn An', email: 'an@example.com' };
const graded = [{ questionId: 'q1', questionType: 'SINGLE_CHOICE', isCorrect: true, scoreAwarded: 1 }];

const quiz = (over = {}) => ({ id: 'quiz-1', title: 'Số học', teacherId, classId, mode: 'QUIZ', assignedStudentIds: [], ...over });
const submission = (over = {}) => ({
  id: 'sub-1', quizId: 'quiz-1', studentId: 'user-1', studentName: 'An', score: 900, maxScore: 1000,
  submittedAt: '2026-10-21T08:00:00.000Z', createdAt: new Date('2026-10-21T08:00:00Z'), answers: graded, ...over,
});
const manual = (over = {}) => ({
  id: 'scr-1', teacherId, classId, studentId: 'ts-1', student: profile, assessmentType: 'QUIZ',
  assessmentName: 'Số học', score: 7, maxScore: 10, date: '2026-10-20', createdAt: new Date('2026-10-20'), ...over,
});

describe('ScoresService - điểm bài làm online', () => {
  let scores: any[], quizzes: any[], submissions: any[], classEntity: any;
  let scoreRepo: any, classRepo: any, submissionRepo: any, service: ScoresService;

  beforeEach(() => {
    scores = [];
    quizzes = [quiz()];
    submissions = [submission()];
    classEntity = { id: classId, name: 'Toán 10A1', teacherId, students: [user] };
    const qb: any = { getMany: async () => scores };
    for (const method of ['leftJoinAndSelect', 'where', 'andWhere', 'orderBy', 'addOrderBy']) qb[method] = () => qb;
    scoreRepo = { createQueryBuilder: () => qb, find: async () => scores, save: vi.fn(), remove: vi.fn(), findOne: vi.fn() };
    classRepo = {
      findOne: async ({ where }: any) => (classEntity?.id === where.id ? classEntity : null),
      find: async () => (classEntity ? [classEntity] : []),
      create: (data: any) => data,
      save: vi.fn(),
    };
    submissionRepo = {
      find: vi.fn(async ({ where }: any) =>
        submissions.filter((s) => where.quizId.value.includes(s.quizId) &&
          (!where.studentId || where.studentId.value.includes(s.studentId)))),
    };
    service = new ScoresService(
      scoreRepo, classRepo, {} as any, {} as any,
      {
        find: async () => [profile],
        findOne: async ({ where }: any) =>
          where.some((w: any) => w.id === profile.id || w.studentAccountId === user.id) ? profile : null,
      } as any,
      { find: async ({ where }: any) => quizzes.filter((q) => q.teacherId === where.teacherId) } as any,
      submissionRepo,
    );
  });

  const list = (query = {}) => service.getScores(teacherId, { classId, ...query });

  it('đưa bài đã làm vào danh sách và bảng điểm, quy về hệ 10 và gắn với hồ sơ học sinh', async () => {
    expect(await list()).toMatchObject([
      { source: 'ONLINE', studentId: 'ts-1', score: 9, maxScore: 10, date: '2026-10-21', student: { name: 'Nguyễn An' }, class: { name: 'Toán 10A1' } },
    ]);
    const matrix = await service.getClassScoreMatrix(teacherId, classId);
    expect(matrix.assessments).toMatchObject([{ name: 'Số học', source: 'ONLINE', quizId: 'quiz-1' }]);
    expect(matrix.students).toHaveLength(1);
    expect(matrix.students[0]).toMatchObject({ averageScore: 9, totalAssessments: 1 });
  });

  it('không có điểm khi học sinh chưa làm bài', async () => {
    submissions = [];
    expect(await list()).toEqual([]);
    expect((await service.getClassScoreMatrix(teacherId, classId)).students[0]).toMatchObject({ totalAssessments: 0, scores: {} });
  });

  it('tính trung bình trên cả điểm nhập tay và điểm online', async () => {
    scores = [manual({ assessmentName: 'Miệng', assessmentType: 'ORAL' })];
    expect((await list()).map((s) => s.source)).toEqual(['ONLINE', 'MANUAL']);
    const matrix = await service.getClassScoreMatrix(teacherId, classId);
    expect(matrix.students[0]).toMatchObject({ averageScore: 8, totalAssessments: 2 });
    expect(matrix.classAverage).toBe(8);
  });

  it('ưu tiên điểm giáo viên nhập cho bài cùng tên, không tính hai lần', async () => {
    scores = [manual({ assessmentName: ' số học ' })];
    expect((await list()).map((s) => s.source)).toEqual(['MANUAL']);
    expect((await service.getClassScoreMatrix(teacherId, classId)).students[0]).toMatchObject({ averageScore: 7, totalAssessments: 1 });
  });

  it('không lộ điểm cho giáo viên khác', async () => {
    expect(await service.getScores('t-2', { classId })).toEqual([]);
    quizzes = [quiz({ teacherId: 't-2' })];
    expect(await list()).toEqual([]);
  });

  it('lấy lần nộp mới nhất, và bỏ qua khi lần đó còn tự luận chưa chấm', async () => {
    submissions = [submission({ id: 'sub-2', score: 500 }), submission()];
    expect(await list()).toMatchObject([{ submissionId: 'sub-2', score: 5 }]);
    submissions[0].answers = [{ questionId: 'q1', questionType: 'ESSAY', scoreAwarded: 0 }];
    expect(await list()).toEqual([]);
    submissions[0].answers = [{ questionId: 'q1', questionType: 'ESSAY', scoreAwarded: 5, isCorrect: true, isManuallyGraded: true }];
    expect(await list()).toHaveLength(1);
  });

  it('không tính đề ôn tập và đề giao cho lớp khác', async () => {
    quizzes = [quiz({ mode: 'PRACTICE' })];
    expect(await list()).toEqual([]);
    quizzes = [quiz({ classId: 'class-2' })];
    expect(await list()).toEqual([]);
  });

  it('hiện đề giao riêng ở lớp 1-1 mà không ghi gì vào database khi xem danh sách', async () => {
    classEntity = null;
    quizzes = [quiz({ classId: null, assignedStudentIds: ['user-1'] })];
    expect(await list({ classId: 'private-user-1' })).toMatchObject([{ classId: 'private-user-1', score: 9 }]);
    expect(classRepo.save).not.toHaveBeenCalled();
  });

  it('lọc theo học sinh, ngày Việt Nam, loại đánh giá và buổi học', async () => {
    expect(await service.getScores(teacherId, { studentId: 'ts-1' })).toHaveLength(1);
    submissions = [submission({ submittedAt: '2026-10-21T18:00:00.000Z' })];
    expect(await list({ startDate: '2026-10-22', endDate: '2026-10-22' })).toHaveLength(1);
    expect(await list({ startDate: '2026-10-21', endDate: '2026-10-21' })).toEqual([]);
    expect(await list({ assessmentType: 'ORAL' })).toEqual([]);
    expect(await list({ lessonId: 'lesson-1' })).toEqual([]);
  });

  it('không cho sửa hoặc xóa điểm online trong sổ điểm', async () => {
    await expect(service.updateScore(teacherId, 'online-sub-1', { score: 9 })).rejects.toThrow(BadRequestException);
    await expect(service.deleteScore(teacherId, 'online-sub-1')).rejects.toThrow(BadRequestException);
    expect(scoreRepo.save).not.toHaveBeenCalled();
    expect(scoreRepo.remove).not.toHaveBeenCalled();
  });
});
