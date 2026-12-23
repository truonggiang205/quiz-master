import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Quiz } from '../types/quiz';
import { Question } from '../types/question';

interface QuizTakingState {
  currentQuiz: Quiz | null;
  questions: Question[];
  currentQuestionIndex: number;
  answers: Record<string, string[]>; // questionId -> array of selected optionIds
  essayAnswers: Record<string, string[]>; // questionId -> array of uploaded image urls
  essayTextAnswers: Record<string, string>; // questionId -> text answer
  statementAnswers: Record<string, Record<string, boolean>>;
  flaggedQuestionIds: string[]; // questionIds marked for review
  remainingSeconds: number;
  expiresAtMs: number | null; // Server deadline, expressed on this device's clock
  isTimerRunning: boolean;
  isSubmitModalOpen: boolean;
  attemptId: string | null;

  // Actions
  initQuizTaking: (quiz: Quiz, questions: Question[], attemptId: string, expiresAtMs: number, draftAnswers?: any[]) => void;
  selectSingleAnswer: (questionId: string, optionId: string) => void;
  toggleMultipleAnswer: (questionId: string, optionId: string) => void;
  addEssayAnswer: (questionId: string, url: string) => void;
  removeEssayAnswer: (questionId: string, index: number) => void;
  setEssayTextAnswer: (questionId: string, text: string) => void;
  setStatementAnswer: (questionId: string, statementId: string, answer: boolean) => void;
  toggleFlagQuestion: (questionId: string) => void;
  goToQuestion: (index: number) => void;
  nextQuestion: () => void;
  prevQuestion: () => void;
  syncTimer: () => void;
  setSubmitModalOpen: (isOpen: boolean) => void;
  resetExam: () => void;
}

const secondsUntil = (deadlineMs: number) => Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));

export const useQuizStore = create<QuizTakingState>()(
  persist(
    (set, get) => ({
  currentQuiz: null,
  questions: [],
  currentQuestionIndex: 0,
  answers: {},
  essayAnswers: {},
  essayTextAnswers: {},
  statementAnswers: {},
  flaggedQuestionIds: [],
  remainingSeconds: 0,
  expiresAtMs: null,
  isTimerRunning: false,
  isSubmitModalOpen: false,
  attemptId: null,

  initQuizTaking: (quiz: Quiz, questions: Question[], attemptId: string, expiresAtMs: number, draftAnswers?: any[]) => {
    const current = get();
    const timer = { expiresAtMs, remainingSeconds: secondsUntil(expiresAtMs), isTimerRunning: true };

    // Resume same quiz in progress: local answers are at least as new as the draft
    if (current.currentQuiz?.id === quiz.id && current.attemptId === attemptId) {
      set({ currentQuiz: quiz, questions, ...timer });
      return;
    }

    const restored = (draftAnswers || []).reduce((state, answer) => {
      if (!answer?.questionId) return state;
      state.answers[answer.questionId] = answer.selectedOptionIds || [];
      if (answer.essayImageUrl) state.essayAnswers[answer.questionId] = String(answer.essayImageUrl).split('|||').filter(Boolean);
      if (answer.essayText) state.essayTextAnswers[answer.questionId] = answer.essayText;
      if (Array.isArray(answer.statementAnswers)) {
        state.statementAnswers[answer.questionId] = Object.fromEntries(answer.statementAnswers
          .filter((statement: any) => typeof statement?.answer === 'boolean')
          .map((statement: any) => [statement.statementId, statement.answer]));
      }
      return state;
    }, { answers: {} as Record<string, string[]>, essayAnswers: {} as Record<string, string[]>, essayTextAnswers: {} as Record<string, string>, statementAnswers: {} as Record<string, Record<string, boolean>> });

    // Brand-new attempt or server-side restored work
    set({
      currentQuiz: quiz,
      questions,
      currentQuestionIndex: 0,
      answers: restored.answers,
      essayAnswers: restored.essayAnswers,
      essayTextAnswers: restored.essayTextAnswers,
      statementAnswers: restored.statementAnswers,
      flaggedQuestionIds: [],
      ...timer,
      isSubmitModalOpen: false,
      attemptId,
    });
  },

  selectSingleAnswer: (questionId: string, optionId: string) => {
    set((state) => ({
      answers: {
        ...state.answers,
        [questionId]: [optionId],
      },
    }));
  },

  toggleMultipleAnswer: (questionId: string, optionId: string) => {
    const currentList = get().answers[questionId] || [];
    const exists = currentList.includes(optionId);
    const updated = exists
      ? currentList.filter((id) => id !== optionId)
      : [...currentList, optionId];

    set((state) => ({
      answers: {
        ...state.answers,
        [questionId]: updated,
      },
    }));
  },

  addEssayAnswer: (questionId: string, url: string) => {
    set((state) => {
      const current = Array.isArray(state.essayAnswers[questionId]) 
        ? state.essayAnswers[questionId] 
        : (state.essayAnswers[questionId] ? [state.essayAnswers[questionId] as unknown as string] : []);
      return {
        essayAnswers: {
          ...state.essayAnswers,
          [questionId]: [...current, url],
        }
      };
    });
  },

  removeEssayAnswer: (questionId: string, index: number) => {
    set((state) => {
      const current = Array.isArray(state.essayAnswers[questionId]) 
        ? state.essayAnswers[questionId] 
        : (state.essayAnswers[questionId] ? [state.essayAnswers[questionId] as unknown as string] : []);
      return {
        essayAnswers: {
          ...state.essayAnswers,
          [questionId]: current.filter((_, i) => i !== index),
        }
      };
    });
  },

  setEssayTextAnswer: (questionId: string, text: string) => {
    set((state) => ({
      essayTextAnswers: {
        ...state.essayTextAnswers,
        [questionId]: text,
      }
    }));
  },

  setStatementAnswer: (questionId, statementId, answer) => set(state => ({
    statementAnswers: { ...state.statementAnswers, [questionId]: { ...state.statementAnswers?.[questionId], [statementId]: answer } },
  })),

  toggleFlagQuestion: (questionId: string) => {
    const list = get().flaggedQuestionIds;
    const updated = list.includes(questionId)
      ? list.filter((id) => id !== questionId)
      : [...list, questionId];
    set({ flaggedQuestionIds: updated });
  },

  goToQuestion: (index: number) => {
    const total = get().questions.length;
    if (index >= 0 && index < total) {
      set({ currentQuestionIndex: index });
    }
  },

  nextQuestion: () => {
    const { currentQuestionIndex, questions } = get();
    if (currentQuestionIndex < questions.length - 1) {
      set({ currentQuestionIndex: currentQuestionIndex + 1 });
    }
  },

  prevQuestion: () => {
    const { currentQuestionIndex } = get();
    if (currentQuestionIndex > 0) {
      set({ currentQuestionIndex: currentQuestionIndex - 1 });
    }
  },

  // Derived from the deadline, so a throttled or sleeping tab cannot drift
  syncTimer: () => {
    const { expiresAtMs, isTimerRunning } = get();
    if (!isTimerRunning || !expiresAtMs) return;
    const remainingSeconds = secondsUntil(expiresAtMs);
    set({ remainingSeconds, isTimerRunning: remainingSeconds > 0 });
  },

  setSubmitModalOpen: (isOpen: boolean) => set({ isSubmitModalOpen: isOpen }),

  resetExam: () => {
    set({
      currentQuiz: null,
      questions: [],
      currentQuestionIndex: 0,
      answers: {},
      essayAnswers: {},
      essayTextAnswers: {},
      statementAnswers: {},
      flaggedQuestionIds: [],
      remainingSeconds: 0,
      expiresAtMs: null,
      isTimerRunning: false,
      isSubmitModalOpen: false,
      attemptId: null,
    });
  },
    }),
    {
      name: 'quiz-master-taking-storage',
      version: 1, // Older entries have no deadline; the server draft restores them
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        currentQuiz: state.currentQuiz,
        questions: state.questions,
        currentQuestionIndex: state.currentQuestionIndex,
        answers: state.answers,
        essayAnswers: state.essayAnswers,
        essayTextAnswers: state.essayTextAnswers,
        statementAnswers: state.statementAnswers,
        flaggedQuestionIds: state.flaggedQuestionIds,
        remainingSeconds: state.remainingSeconds,
        expiresAtMs: state.expiresAtMs,
        isTimerRunning: state.isTimerRunning,
        attemptId: state.attemptId,
      }),
    }
  )
);
