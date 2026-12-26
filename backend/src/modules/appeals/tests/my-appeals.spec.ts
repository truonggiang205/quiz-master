import { describe, expect, it } from 'vitest';
import { AppealsService } from '../appeals.service.js';

const listFor = async (quiz: Record<string, unknown>) => {
  const appeal = {
    id: 'appeal-1',
    submission: { id: 'sub-1', quizId: 'quiz-1', score: 850, percentage: 85, correctCount: 3, answers: [{ questionId: 'q-1', isCorrect: true }] },
  };
  const queryBuilder: any = { getMany: async () => [appeal] };
  for (const method of ['leftJoinAndSelect', 'orderBy', 'where']) queryBuilder[method] = () => queryBuilder;
  const service: any = Object.create(AppealsService.prototype);
  service.appealRepo = { createQueryBuilder: () => queryBuilder };
  service.quizRepo = { findOneBy: async () => quiz };
  const [result] = await service.getMyAppeals('student-1', 'STUDENT');
  return result.submission;
};

describe('AppealsService.getMyAppeals', () => {
  const later = new Date(Date.now() + 3600_000).toISOString();

  it('does not reveal a score the teacher is still hiding', async () => {
    const submission = await listFor({ showScoreImmediately: false, showCorrectAnswers: true, answerReleaseAt: later });
    expect(submission.score).toBeUndefined();
    expect(submission.percentage).toBeUndefined();
    expect(JSON.stringify(submission)).not.toContain('isCorrect');
  });

  it('keeps the score when the quiz shows it immediately', async () => {
    const submission = await listFor({ showScoreImmediately: true, showCorrectAnswers: true, answerReleaseAt: later });
    expect(submission.score).toBe(850);
  });
});
