import React from 'react';
import { Calendar as CalendarIcon, Clock, DollarSign, Users } from 'lucide-react';

interface ScheduleKpiPillsProps {
  viewMode: 'WEEK' | 'MONTH';
  weekStats: { totalLessons: number; totalHours: number; classStudentLabel: string; totalFees: number; };
}

export const ScheduleKpiPills: React.FC<ScheduleKpiPillsProps> = ({
  viewMode,
  weekStats,
}) => {
  return (
    <>
      {viewMode === 'WEEK' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between transition-all hover:shadow-md">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Tổng Buổi</span>
              <span className="text-2xl font-black text-slate-800 dark:text-white mt-0.5 block">{weekStats.totalLessons}</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <CalendarIcon className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between transition-all hover:shadow-md">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Tổng Giờ</span>
              <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-0.5 block">{weekStats.totalHours}h</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between transition-all hover:shadow-md">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Lớp / Học Sinh</span>
              <span className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-0.5 block">{weekStats.classStudentLabel}</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between transition-all hover:shadow-md">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Tổng Tiền Tuần</span>
              <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5 block">{weekStats.totalFees.toLocaleString()} đ</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
