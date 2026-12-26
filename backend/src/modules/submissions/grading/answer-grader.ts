import { BadRequestException } from '@nestjs/common';
import type { QuestionOptionSnapshot, StudentAnswer } from '../../../entities/submission.entity.js';
import { DEFAULT_GRADING_CONFIG } from '../../grading/grading.config.js';
import { gradeWithRubric } from '../../grading/rubric/rubric-grader.js';

export interface GradableQuestion {
  id: string;
  type: string;
  options?: QuestionOptionSnapshot[] | null;
  essayRubric?: any;
  points?: number;
  score?: number;
}

export interface AnswerResponse {
  selectedOptionIds?: string[];
  statementAnswers?: { statementId: string; answer: boolean | null }[];
  essayText?: string;
  essayImageUrl?: string;
}

export type GradedAnswer = Pick<StudentAnswer, 'isCorrect' | 'scoreAwarded' | 'statementAnswers'>;

/** Marking key of an essay, or null when it has to be graded by hand. */
export function getEssayKey(question: Pick<GradableQuestion, 'options' | 'essayRubric'>) {
  const acceptedAnswers = new Set<string>();
  for (const answer of Array.isArray(question.essayRubric?.acceptedAnswers) ? question.essayRubric.acceptedAnswers : []) {
    if (typeof answer === 'string' && answer.trim()) acceptedAnswers.add(answer.trim());
  }
  for (const option of question.options || []) {
    if (option.isCorrect && option.text?.trim()) acceptedAnswers.add(option.text.trim());
  }
  const criteria = Array.isArray(question.essayRubric?.criteria)
    ? question.essayRubric.criteria.filter((item: any) => Array.isArray(item.keywords) && item.keywords.length > 0)
    : [];
  return acceptedAnswers.size || criteria.length ? { acceptedAnswers: [...acceptedAnswers], criteria } : null;
}

function gradeEssay(question: GradableQuestion, { essayText, essayImageUrl }: AnswerResponse): GradedAnswer {
  const key = getEssayKey(question);
  if (!key) return { isCorrect: undefined, scoreAwarded: 0 };
  const studentAnswer = (essayText || '').trim();
  // The marking key only reads text, so work handed in as a photo waits for the teacher.
  if (!studentAnswer) return { isCorrect: essayImageUrl ? undefined : false, scoreAwarded: 0 };

  const maxPoints = Number(question.points) || (Number(question.score) ? Math.round(Number(question.score) * 100) : 100);
  const { score } = gradeWithRubric(
    {
      questionId: question.id,
      submissionId: '',
      studentAnswer,
      rubric: { questionId: question.id, ...key, totalScore: maxPoints },
    },
    DEFAULT_GRADING_CONFIG,
  );
  const scoreAwarded = Math.min(maxPoints, Math.max(0, Math.round(score)));
  return { isCorrect: scoreAwarded > 0, scoreAwarded };
}

function gradeStatements(question: GradableQuestion, submitted: AnswerResponse['statementAnswers'] = []): GradedAnswer {
  const statements = question.options || [];
  const validIds = new Set(statements.map(statement => statement.id));
  if (submitted.some(item => !validIds.has(item.statementId)) ||
      new Set(submitted.map(item => item.statementId)).size !== submitted.length) {
    throw new BadRequestException('Nhận định không hợp lệ hoặc bị trùng');
  }
  const statementAnswers = statements.map(statement => {
    const answer = submitted.find(item => item.statementId === statement.id)?.answer ?? null;
    return {
      statementId: statement.id, text: statement.text, answer,
      correctAnswer: statement.isCorrect === true,
      isCorrect: answer !== null && answer === statement.isCorrect,
    };
  });
  const correct = statementAnswers.filter(item => item.isCorrect).length;
  return {
    statementAnswers,
    scoreAwarded: statements.length ? Math.round((Number(question.points) || 0) * correct / statements.length) : 0,
    isCorrect: correct === statements.length && statements.length > 0,
  };
}

export function gradeAnswer(question: GradableQuestion, response: AnswerResponse): GradedAnswer {
  if (question.type === 'MULTIPLE_TRUE_FALSE') return gradeStatements(question, response.statementAnswers);
  if (question.type === 'ESSAY') return gradeEssay(question, response);

  const selected = response.selectedOptionIds || [];
  const correctIds = (question.options || []).filter(option => option.isCorrect).map(option => option.id);
  const isCorrect = selected.length > 0 && correctIds.length === selected.length && correctIds.every(id => selected.includes(id));
  return { isCorrect, scoreAwarded: isCorrect ? Number(question.points) || 0 : 0 };
}

function isUnanswered(answer: StudentAnswer): boolean {
  if (answer.questionType === 'ESSAY') return false;
  if (answer.statementAnswers) return answer.statementAnswers.every(item => item.answer === null);
  return Array.isArray(answer.selectedOptionIds) && answer.selectedOptionIds.length === 0;
}

/** Derives every total from the answers so submit, manual grading and regrading always agree. */
export function summarizeAnswers(answers: StudentAnswer[], maxScore: number) {
  const score = answers.reduce((sum, answer) => sum + (Number(answer.scoreAwarded) || 0), 0);
  const unanswered = answers.filter(isUnanswered);
  const answered = answers.filter(answer => !unanswered.includes(answer));
  return {
    score,
    percentage: maxScore > 0 ? Number(((score / maxScore) * 100).toFixed(1)) : 0,
    correctCount: answered.filter(answer => answer.isCorrect === true).length,
    wrongCount: answered.filter(answer => answer.isCorrect === false).length,
    unansweredCount: unanswered.length,
  };
}

/** Whether a saved draft holds any actual work (the client also saves blank entries). */
export function hasDraftWork(draft: unknown): boolean {
  return Array.isArray(draft) && draft.some(answer =>
    Boolean(answer?.selectedOptionIds?.length || answer?.statementAnswers?.length ||
      answer?.essayText?.trim?.() || answer?.essayImageUrl));
}

/** Drafts are stored as sent by the client, so drop anything the grader would reject. */
export function normalizeDraft(draft: unknown, questions: GradableQuestion[]) {
  if (!Array.isArray(draft)) return [];
  const byId = new Map(questions.map(question => [question.id, question]));
  const seen = new Set<string>();
  return draft.flatMap(answer => {
    const question = byId.get(answer?.questionId);
    if (!question || seen.has(question.id)) return [];
    seen.add(question.id);
    const statementIds = new Set((question.options || []).map(option => option.id));
    const statements = new Map<string, boolean>();
    if (question.type === 'MULTIPLE_TRUE_FALSE' && Array.isArray(answer.statementAnswers)) {
      for (const item of answer.statementAnswers) {
        if (statementIds.has(item?.statementId) && typeof item.answer === 'boolean') statements.set(item.statementId, item.answer);
      }
    }
    return [{
      questionId: question.id,
      selectedOptionIds: Array.isArray(answer.selectedOptionIds)
        ? answer.selectedOptionIds.filter((id: unknown): id is string => typeof id === 'string') : [],
      essayText: typeof answer.essayText === 'string' ? answer.essayText : undefined,
      essayImageUrl: typeof answer.essayImageUrl === 'string' && answer.essayImageUrl ? answer.essayImageUrl : undefined,
      ...(question.type === 'MULTIPLE_TRUE_FALSE'
        ? { statementAnswers: [...statements].map(([statementId, value]) => ({ statementId, answer: value })) } : {}),
    }];
  });
}
