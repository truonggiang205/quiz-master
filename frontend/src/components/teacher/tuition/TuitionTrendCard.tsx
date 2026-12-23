import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

interface TuitionTrendCardProps {
  monthDiffText: string;
  setShowTrend: React.Dispatch<React.SetStateAction<boolean>>;
  showTrend: boolean;
  trendData: { month: string; label: string; total: number; paid: number; unpaid: number; }[];
}

export const TuitionTrendCard: React.FC<TuitionTrendCardProps> = ({
  monthDiffText,
  setShowTrend,
  showTrend,
  trendData,
}) => {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
      <div
        onClick={() => setShowTrend(!showTrend)}
        className="p-4 sm:px-6 flex items-center justify-between cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-sm text-slate-900 dark:text-white">
            Biến động theo tháng
          </span>
          <span className="text-xs text-slate-400 font-normal">
            (6 tháng gần nhất)
          </span>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/40">
            {monthDiffText}
          </span>
        </div>

        <button className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1">
          {showTrend ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* Trend Area Chart (Collapsible) */}
      <AnimatePresence>
        {showTrend && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="px-6 pb-6 pt-2 border-t border-slate-100 dark:border-slate-800"
          >
            <div className="h-44 w-full">
              {trendData.length === 0 || trendData.every((m) => m.total === 0) ? (
                <div className="h-full flex items-center justify-center text-xs font-semibold text-slate-400 dark:text-slate-500">
                  Chưa có học phí phát sinh trong các tháng này.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trendData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                    <XAxis dataKey="label" stroke="#94A3B8" fontSize={12} tickLine={false} />
                    <YAxis
                      stroke="#94A3B8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(val) => `${(val / 1000000).toFixed(1)}M`}
                    />
                    <Tooltip
                      formatter={(val: any) => [`${Number(val).toLocaleString()} đ`, 'Học phí']}
                      labelFormatter={(label) => `Tháng: ${label}`}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: '12px',
                        border: '1px solid #E8EDF5',
                        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
                        color: '#0F172A',
                        fontSize: '12px',
                        fontWeight: '600',
                      }}
                    />
                    <Bar dataKey="total" radius={[6, 6, 0, 0]} fill="#4F46E5">
                      {trendData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={index === trendData.length - 1 ? '#4F46E5' : '#C7D2FE'}
                          className="transition-colors hover:opacity-90"
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
