import React from 'react';
import { X } from 'lucide-react';
import { Classroom } from '../../../types/classroom';
import type { LessonPalette } from './types';

interface ScheduleColorLegendProps {
  classes: Classroom[];
  getLessonPalette: (classId?: string) => LessonPalette;
  selectedClassId: string;
  selectedStudentId: string | undefined;
  setSelectedClassId: React.Dispatch<React.SetStateAction<string>>;
  setSelectedStudentId: React.Dispatch<React.SetStateAction<string | undefined>>;
}

export const ScheduleColorLegend: React.FC<ScheduleColorLegendProps> = ({
  classes,
  getLessonPalette,
  selectedClassId,
  selectedStudentId,
  setSelectedClassId,
  setSelectedStudentId,
}) => {
  return (
    <>
      {classes.length > 0 && (
        <div className="w-full pt-3 mt-1 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row items-start gap-2 overflow-x-auto text-xs custom-scrollbar">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0 flex items-center gap-1">
            Bảng màu học sinh / lớp:
          </span>
          <div className="flex min-w-0 items-center gap-1.5 flex-wrap">
            {classes.map((cls) => {
              const palette = getLessonPalette(cls.id);
              const isSelected = selectedClassId === cls.id;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => setSelectedClassId(isSelected ? 'ALL' : cls.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-all border ${
                    isSelected
                      ? `${palette.monthPill} ring-2 ring-blue-500/50 shadow-xs font-bold`
                      : 'bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                  }`}
                  title={`Lọc xem lịch của: ${cls.name}`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${palette.indicator}`} />
                  <span className="truncate max-w-[180px]">{cls.name}</span>
                </button>
              );
            })}
            {selectedClassId !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedClassId('ALL')}
                className="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline ml-1"
              >
                (Xem tất cả lớp)
              </button>
            )}
            {selectedStudentId && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/80 dark:text-amber-200 dark:border-amber-700 shadow-xs ml-2">
                <span>Lọc theo học sinh nguồn</span>
                <button
                  type="button"
                  onClick={() => setSelectedStudentId(undefined)}
                  className="hover:text-red-600 transition-colors ml-0.5 cursor-pointer"
                  title="Bỏ lọc theo học sinh này"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
