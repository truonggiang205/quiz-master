import type { StudentAnswer } from '../types/submission';

/** Câu tự luận chưa có kết quả chấm: máy không chấm được và giáo viên chưa chấm. */
export const isAwaitingGrading = (answer: StudentAnswer): boolean =>
  answer.questionType === 'ESSAY' && (answer.isCorrect === undefined || answer.isCorrect === null);
