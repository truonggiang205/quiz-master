import React from 'react';
import { Clock } from 'lucide-react';

interface AnswerReleaseSettingsProps {
  customReleaseDate: string;
  endTime: string;
  manualEssayQuestionNumbers: number[];
  releaseMode: 'AFTER_SUBMISSION' | 'AFTER_CLOSE' | 'CUSTOM';
  requiresManualEssayGrading: boolean;
  setCustomReleaseDate: React.Dispatch<React.SetStateAction<string>>;
  setReleaseMode: React.Dispatch<React.SetStateAction<'AFTER_SUBMISSION' | 'AFTER_CLOSE' | 'CUSTOM'>>;
}

export const AnswerReleaseSettings: React.FC<AnswerReleaseSettingsProps> = ({
  customReleaseDate,
  endTime,
  manualEssayQuestionNumbers,
  releaseMode,
  requiresManualEssayGrading,
  setCustomReleaseDate,
  setReleaseMode,
}) => {
  return (
    <div className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${requiresManualEssayGrading
      ? 'bg-slate-100/80 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700'
      : 'bg-gradient-to-br from-sky-50/70 to-sky-50/70 dark:from-slate-900/60 dark:to-sky-950/40 border-sky-100 dark:border-sky-900/60'}`}>
      <div className="flex items-center gap-2">
        <Clock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
        <h3 className="text-xs sm:text-sm font-bold text-sky-950 dark:text-sky-200">
          Thiết lập thời gian công bố đáp án & lời giải
        </h3>
      </div>

      {requiresManualEssayGrading && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <p className="font-bold">Đang chờ chấm thủ công</p>
          <p className="mt-1">
            Câu tự luận {manualEssayQuestionNumbers.map(number => `#${number}`).join(', ')} chưa có đáp án hoặc từ khóa để tự chấm, nên không thể đặt lịch công bố đáp án/lời giải. Bạn vẫn có thể lưu và xuất bản đề; sau khi học sinh nộp bài, vào <strong>Kết quả → Chấm bài</strong> để cho điểm thủ công.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setReleaseMode('AFTER_SUBMISSION')}
          disabled={requiresManualEssayGrading}
          className={`p-2.5 rounded-xl border text-xs font-bold transition-colors ${
            releaseMode === 'AFTER_SUBMISSION'
              ? 'bg-sky-600 text-white border-sky-600'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          Sau khi nộp bài
        </button>
        <button
          type="button"
          onClick={() => setReleaseMode('AFTER_CLOSE')}
          disabled={requiresManualEssayGrading}
          className={`p-2.5 rounded-xl border text-xs font-bold transition-colors ${
            releaseMode === 'AFTER_CLOSE'
              ? 'bg-sky-600 text-white border-sky-600'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          Khi đề đóng
        </button>
        <button
          type="button"
          onClick={() => setReleaseMode('CUSTOM')}
          disabled={requiresManualEssayGrading}
          className={`p-2.5 rounded-xl border text-xs font-bold transition-colors ${
            releaseMode === 'CUSTOM'
              ? 'bg-sky-600 text-white border-sky-600'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          Tự chọn giờ
        </button>
      </div>

      {!requiresManualEssayGrading && releaseMode === 'CUSTOM' && (
        <div className="pt-2">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Chọn ngày và giờ mở đáp án:
          </label>
          <input
            type="datetime-local"
            value={customReleaseDate}
            onChange={(e) => setCustomReleaseDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl text-xs border border-sky-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
          />
        </div>
      )}
      {!requiresManualEssayGrading && releaseMode !== 'CUSTOM' && (
        <p className="text-[11px] leading-relaxed text-sky-700 dark:text-sky-300">
          {releaseMode === 'AFTER_SUBMISSION'
            ? 'Học sinh được xem nội dung bạn cho phép ngay sau khi nộp bài.'
            : (endTime ? `Đáp án và lời giải sẽ công bố khi đề đóng: ${new Date(endTime).toLocaleString('vi-VN')}.` : 'Hãy đặt hạn chót nộp bài để sử dụng lựa chọn này.')}
        </p>
      )}
    </div>
  );
};
