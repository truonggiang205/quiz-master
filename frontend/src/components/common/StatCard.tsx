import React from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  variant?: 'lavender' | 'mint' | 'peach' | 'sky' | 'rose';
  trend?: string;
  delay?: number;
  onClick?: () => void;
  clickableHint?: string;
}

const variantStyles = {
  lavender: { iconBg: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300', border: 'border-slate-200 dark:border-slate-700', glow: 'group-hover:border-slate-300 dark:group-hover:border-slate-600' },
  mint: {
    iconBg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
    border: 'border-slate-200 dark:border-slate-700',
    glow: 'group-hover:border-emerald-300 dark:group-hover:border-emerald-700',
  },
  peach: {
    iconBg: 'bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-400',
    border: 'border-slate-200 dark:border-slate-700',
    glow: 'group-hover:border-orange-300 dark:group-hover:border-orange-700',
  },
  sky: {
    iconBg: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
    border: 'border-slate-200 dark:border-slate-700',
    glow: 'group-hover:border-sky-300 dark:group-hover:border-sky-700',
  },
  rose: {
    iconBg: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
    border: 'border-slate-200 dark:border-slate-700',
    glow: 'group-hover:border-rose-300 dark:group-hover:border-rose-700',
  },
};

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  variant = 'lavender',
  trend,
  delay = 0,
  onClick,
  clickableHint,
}) => {
  const styles = variantStyles[variant];
  const isClickable = Boolean(onClick);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
      onClick={onClick}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={
        isClickable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      className={`group relative p-5 bg-white dark:bg-[#172033] rounded-2xl border ${styles.border} ${styles.glow} shadow-sm select-none ${
        isClickable
          ? 'cursor-pointer hover:shadow-md transition-[border-color,box-shadow] duration-150 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900'
          : ''
      }`}
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <span className="text-sm font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          {title}
          {isClickable && (
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all opacity-70 group-hover:opacity-100" />
          )}
        </span>
        <div className={`p-2.5 rounded-xl ${styles.iconBg}`}>
          {icon}
        </div>
      </div>

      <div className="flex items-baseline gap-2">
        <span className="text-2xl md:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight tabular-nums">
          {value}
        </span>
        {trend && (
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
            {trend}
          </span>
        )}
      </div>

      <div className="mt-1 flex items-center justify-between gap-2">
        {subtitle && (
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {subtitle}
          </p>
        )}
        {clickableHint && isClickable && (
          <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap ml-auto">
            {clickableHint} →
          </span>
        )}
      </div>
    </motion.div>
  );
};
