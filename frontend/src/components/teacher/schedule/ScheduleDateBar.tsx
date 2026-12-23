import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Lesson } from '../../../types/teaching';

interface ScheduleDateBarProps {
  handleNext: () => void;
  handlePrev: () => void;
  handleToday: () => void;
  lessons: Lesson[];
  periodLabel: string;
}

export const ScheduleDateBar: React.FC<ScheduleDateBarProps> = ({
  handleNext,
  handlePrev,
  handleToday,
  lessons,
  periodLabel,
}) => {
  return (
    <div className="flex flex-col lg:flex-row items-center justify-between bg-white dark:bg-slate-900 rounded-2xl px-6 py-3.5 shadow-sm border border-slate-200/80 dark:border-slate-800 gap-3">
      <div className="flex items-center gap-2">
        <button
          onClick={handlePrev}
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
          title="Trước đó"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          onClick={handleToday}
          className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold uppercase tracking-wider transition-colors"
        >
          Hôm nay
        </button>
        <button
          onClick={handleNext}
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
          title="Kế tiếp"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white capitalize ml-2">{periodLabel}</h2>
      </div>

      {/* Calendar Legend */}
      <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
          <span className="font-medium text-slate-700 dark:text-slate-300">Hôm nay</span>
        </div>
        <span className="text-slate-200 dark:text-slate-700">|</span>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
          <span>Thứ 7</span>
        </div>
        <span className="text-slate-200 dark:text-slate-700">|</span>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800" />
          <span className="text-blue-600 dark:text-blue-400 font-medium">Chủ nhật</span>
        </div>
        <span className="text-slate-200 dark:text-slate-700">|</span>
        <div className="flex items-center gap-1.5">
          <span className="text-xs">🇻🇳</span>
          <span className="font-semibold text-rose-700 dark:text-rose-300">Ngày nghỉ lễ</span>
        </div>
        <span className="text-slate-200 dark:text-slate-700">|</span>
        <div className="flex items-center gap-1.5">
          <span className="text-xs">💼</span>
          <span className="font-semibold text-sky-700 dark:text-sky-300">Ngày làm bù</span>
        </div>
        <span className="text-slate-200 dark:text-slate-700">|</span>
        <div className="flex items-center gap-1.5">
          <span className="text-xs">⭐</span>
          <span className="font-medium text-indigo-600 dark:text-indigo-400">Ngày đặc biệt</span>
        </div>
      </div>

      <div className="text-xs text-slate-500 dark:text-slate-400 hidden xl:block">
        Tổng số: <span className="font-semibold text-blue-600 dark:text-blue-400">{lessons.length}</span> buổi học
      </div>
    </div>
  );
};
