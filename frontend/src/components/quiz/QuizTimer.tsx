import React, { useEffect, useRef } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';
import { useQuizStore } from '../../stores/quiz.store';

interface QuizTimerProps {
  onTimeExpired: () => void;
}

export const QuizTimer: React.FC<QuizTimerProps> = ({ onTimeExpired }) => {
  const { remainingSeconds, attemptId } = useQuizStore();
  const expiredAttemptRef = useRef<string | null>(null);

  useEffect(() => {
    // Fires once per attempt: onTimeExpired changes identity on every render
    if (remainingSeconds > 0 || !attemptId || expiredAttemptRef.current === attemptId) return;
    expiredAttemptRef.current = attemptId;
    onTimeExpired();
  }, [remainingSeconds, attemptId, onTimeExpired]);

  // Format mm:ss
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  // Color warning thresholds
  const isDanger = remainingSeconds <= 300; // <= 5 minutes
  const isWarning = !isDanger && remainingSeconds <= 600; // <= 10 minutes

  let badgeStyle = 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800';
  if (isDanger) {
    badgeStyle = 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800 animate-pulse-glow';
  } else if (isWarning) {
    badgeStyle = 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800';
  }

  return (
    <div
      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-2xl border font-mono font-bold text-sm shadow-xs transition-colors duration-300 ${badgeStyle}`}
      title={isDanger ? 'Cảnh báo: Còn dưới 5 phút!' : isWarning ? 'Lưu ý: Còn dưới 10 phút' : 'Thời gian làm bài còn lại'}
    >
      {isDanger ? (
        <AlertTriangle className="w-4 h-4 text-rose-500 " />
      ) : (
        <Clock className={`w-4 h-4 ${isWarning ? 'text-amber-500' : 'text-sky-500'}`} />
      )}
      <span className="text-base tracking-wider">{formattedTime}</span>
    </div>
  );
};
