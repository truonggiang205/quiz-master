import axios from 'axios';
import { submissionService } from '../services/submission.service';
import { useQuizStore } from '../stores/quiz.store';
import { Submission } from '../types/submission';

type ExamState = Pick<
  ReturnType<typeof useQuizStore.getState>,
  'questions' | 'answers' | 'essayAnswers' | 'essayTextAnswers' | 'statementAnswers'
>;

export function buildAnswers(state: ExamState) {
  return state.questions.map((q) => ({
    questionId: q.id,
    selectedOptionIds: state.answers[q.id] || [],
    essayImageUrl: ([] as string[]).concat(state.essayAnswers[q.id] || []).join('|||'),
    essayText: state.essayTextAnswers[q.id] || '',
    ...(q.type === 'MULTIPLE_TRUE_FALSE'
      ? {
          statementAnswers: q.options.flatMap((statement) => {
            const answer = state.statementAnswers?.[q.id]?.[statement.id];
            return typeof answer === 'boolean' ? [{ statementId: statement.id, answer }] : [];
          }),
        }
      : {}),
  }));
}

const RETRY_DELAYS_MS = [2000, 5000];

const isTransient = (error: unknown) =>
  axios.isAxiosError(error) && (!error.response || error.response.status >= 500);

/**
 * Submits the exam held in the store. Retrying is safe: the server returns the
 * stored result when an attempt has already been submitted.
 */
export async function submitCurrentExam(): Promise<Submission> {
  const state = useQuizStore.getState();
  if (!state.currentQuiz || !state.attemptId) throw new Error('Không có bài thi đang làm');
  const quizId = state.currentQuiz.id;
  const attemptId = state.attemptId;
  const answers = buildAnswers(state);
  const timeUsedSeconds = Math.max(1, state.currentQuiz.durationMinutes * 60 - state.remainingSeconds);

  for (let attempt = 0; ; attempt++) {
    try {
      return await submissionService.submitQuiz(quizId, attemptId, answers, timeUsedSeconds);
    } catch (error) {
      if (attempt >= RETRY_DELAYS_MS.length || !isTransient(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
    }
  }
}

export function submissionToast(submission: Submission) {
  const score = submission.canViewScore === false
    ? 'Giáo viên sẽ công bố điểm theo thiết lập của bài kiểm tra.'
    : `Bạn đạt ${(submission.score / 100).toFixed(2)}/${(submission.maxScore / 100).toFixed(2)} điểm (${submission.percentage}%)`;
  return submission.collectedAfterDeadline
    ? { type: 'info' as const, title: 'Bài thi đã được thu khi hết giờ', message: `Hệ thống chấm theo câu trả lời đã lưu trước khi hết giờ. ${score}` }
    : { type: 'success' as const, title: 'Nộp bài thi thành công!', message: score };
}
