import { QuestionType } from './question';

export interface StudentAnswer {
  questionType?: QuestionType;
  questionId: string;
  selectedOptionIds?: string[];
  essayImageUrl?: string;
  essayText?: string;
  isCorrect?: boolean;
  scoreAwarded?: number;
  statementAnswers?: { statementId: string; text: string; answer: boolean | null; correctAnswer: boolean; isCorrect: boolean }[];
}

export interface DetailedAnswerReview extends StudentAnswer {
  questionContent: string;
  questionImageUrl?: string;
  questionType: QuestionType;
  score: number;
  options: {
    id: string;
    text: string;
    isCorrect?: boolean;
  }[];
  explanation?: string;
  essayRubric?: any;
}

export interface Submission {
  id: string;
  quizId: string;
  quizTitle: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentAvatar: string;
  startedAt: string;
  submittedAt: string;
  score: number;
  maxScore: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  timeUsedSeconds: number;
  answers: StudentAnswer[];
  isAnswerReleased?: boolean;
  canViewScore?: boolean;
  collectedAfterDeadline?: boolean;
  canViewCorrectAnswers?: boolean;
  canViewExplanation?: boolean;
  answerReleaseAt?: string | null;
  detailedAnswers?: DetailedAnswerReview[];
  quizType?: 'QUIZ' | 'PRACTICE';
  isFullyGraded?: boolean;
}

export interface QuizResultsResponse {
  quizId: string;
  totalSubmissions: number;
  statistics: {
    averageScore: number;
    highestScore: number;
    lowestScore: number;
    completionRate: number;
    passRate: number;
  };
  submissions: Submission[];
  unsubmittedStudents: {
    id: string;
    name: string;
    email: string;
    avatar?: string;
  }[];
}
