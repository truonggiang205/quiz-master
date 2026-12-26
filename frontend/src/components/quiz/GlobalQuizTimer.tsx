import React, { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuizStore } from '../../stores/quiz.store';
import { Clock, AlertCircle, Play } from 'lucide-react';
import { quizService } from '../../services/quiz.service';
import { useUiStore } from '../../stores/ui.store';
import { submissionToast, submitCurrentExam } from '../../utils/exam-submission';

export const GlobalQuizTimer: React.FC = () => {
  const { currentQuiz, attemptId, remainingSeconds, isTimerRunning, syncTimer, resetExam } = useQuizStore();
  const { addToast } = useUiStore();
  const location = useLocation();
  const navigate = useNavigate();
  const submittingRef = useRef<string | null>(null);

  const takeQuizPath = currentQuiz ? `/student/quizzes/${currentQuiz.id}/take` : null;
  const isOnExamPage = location.pathname === takeQuizPath;

  // Main countdown, re-synced as soon as the tab becomes visible again
  useEffect(() => {
    if (!isTimerRunning) return;
    syncTimer();
    const timer = setInterval(syncTimer, 1000);
    document.addEventListener('visibilitychange', syncTimer);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', syncTimer);
    };
  }, [isTimerRunning, syncTimer]);

  // Time ran out while the student was on another page: hand the paper in for them
  useEffect(() => {
    if (!attemptId || remainingSeconds > 0 || isOnExamPage || submittingRef.current === attemptId) return;
    submittingRef.current = attemptId;
    submitCurrentExam()
      .then((submission) => addToast(submissionToast(submission)))
      .catch(() => addToast({
        type: 'warning',
        title: 'Hết thời gian làm bài',
        message: 'Chưa gửi được bài từ thiết bị này. Hệ thống sẽ tự thu bài theo câu trả lời đã lưu.',
      }))
      .finally(() => {
        // The student may have opened another exam in the meantime
        if (useQuizStore.getState().attemptId === attemptId) resetExam();
      });
  }, [attemptId, remainingSeconds, isOnExamPage, resetExam, addToast]);

  // Drop the local exam only when the server says the quiz is gone, not on a network error
  const quizId = currentQuiz?.id;
  useEffect(() => {
    if (!quizId || !isTimerRunning) return;
    quizService.getQuizById(quizId).catch((error) => {
      if (error?.response?.status === 404) resetExam();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- check once per quiz
  }, [quizId, resetExam]);

  if (!isTimerRunning || !currentQuiz || !takeQuizPath) return null;

  // If user is currently taking the quiz, don't show the global popup
  if (isOnExamPage) return null;

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const timeString = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

  const isLowTime = remainingSeconds < 300; // Less than 5 minutes

  return (
    <div className="fixed bottom-6 left-6 z-50 animate-in slide-in-from-bottom-2 fade-in duration-200">
      <div className={`flex flex-col gap-2 p-4 rounded-xl shadow-lg border ${
        isLowTime 
          ? 'bg-rose-50 dark:bg-rose-950/90 border-rose-200 dark:border-rose-800' 
          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
      }`}>
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-xl ${
            isLowTime ? 'bg-rose-100 dark:bg-rose-900/50' : 'bg-sky-50 dark:bg-sky-900/50'
          }`}>
            {isLowTime ? (
              <AlertCircle className={`w-5 h-5 ${isLowTime ? 'text-rose-600 dark:text-rose-400' : 'text-sky-600 dark:text-sky-400'}`} />
            ) : (
              <Clock className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            )}
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Đang trong giờ làm bài
            </p>
            <p className={`text-sm font-semibold ${isLowTime ? 'text-rose-700 dark:text-rose-300' : 'text-slate-800 dark:text-white'} truncate max-w-[200px]`}>
              {currentQuiz.title}
            </p>
          </div>
        </div>
        
        <div className="flex items-center justify-between gap-4 mt-1">
          <div className="flex items-center gap-1.5">
            <span className={`text-xl font-semibold font-mono tabular-nums tracking-tight ${
              isLowTime ? 'text-rose-600 dark:text-rose-400' : 'text-sky-600 dark:text-sky-400'
            }`}>
              {timeString}
            </span>
          </div>
          
          <button
            onClick={() => navigate(takeQuizPath)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
              isLowTime ? 'bg-rose-600 hover:bg-rose-700' : 'bg-sky-600 hover:bg-sky-700'
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            Vào thi
          </button>
        </div>
      </div>
    </div>
  );
};
