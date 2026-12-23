import React from 'react';
import { Clock, Plus, Users } from 'lucide-react';
import { CalendarService } from '../../../services/calendar.service';
import { motion } from 'framer-motion';
import { Holiday } from '../../../types/calendar';
import { Lesson } from '../../../types/teaching';
import type { LessonPalette } from './types';

interface ScheduleCalendarProps {
  HOUR_HEIGHT: 68;
  dayFeeMap: Record<string, number>;
  endHour: number;
  getLessonPalette: (classId?: string) => LessonPalette;
  handleOpenDetail: (lesson: Lesson) => void;
  handleSlotClick: (dateStr: string, hour: number) => void;
  holidayMap: Map<string, Holiday>;
  hours: number[];
  lessons: Lesson[];
  loading: boolean;
  monthMatrix: { date: Date; dateStr: string; isCurrentMonth: boolean; }[];
  now: Date;
  startHour: number;
  viewMode: 'WEEK' | 'MONTH';
  weekDays: { date: Date; dateStr: string; dayName: string; }[];
}

export const ScheduleCalendar: React.FC<ScheduleCalendarProps> = ({
  HOUR_HEIGHT,
  dayFeeMap,
  endHour,
  getLessonPalette,
  handleOpenDetail,
  handleSlotClick,
  holidayMap,
  hours,
  lessons,
  loading,
  monthMatrix,
  now,
  startHour,
  viewMode,
  weekDays,
}) => {
  return (
    <>
      {loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <div className="grid grid-cols-7 gap-3 animate-pulse">
            {[...Array(7)].map((_, i) => (
              <div key={i} className="h-96 bg-slate-100 dark:bg-slate-800/50 rounded-2xl" />
            ))}
          </div>
        </div>
      ) : viewMode === 'WEEK' ? (
        /* WEEK VIEW - Modern Timetable Schedule Grid */
        <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[880px]">
              {/* Day Headers */}
              <div className="grid grid-cols-[64px_repeat(7,1fr)] border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 sticky top-0 z-20 backdrop-blur-md">
                {/* Time corner header */}
                <div className="p-3 text-center border-r border-slate-100 dark:border-slate-800 flex items-center justify-center text-slate-400">
                  <Clock className="w-4 h-4" />
                </div>

                {/* 7 Day Headers */}
                {weekDays.map((day) => {
                  const dayCls = CalendarService.classifyDay(day.dateStr, holidayMap);
                  const isToday = dayCls.isToday;
                  const dayFee = dayFeeMap[day.dateStr] || 0;

                  // Visual background for header
                  let headerBg = 'bg-slate-50/70 dark:bg-slate-800/50';
                  if (isToday) {
                    headerBg = 'bg-blue-50/80 dark:bg-blue-950/40 ring-1 ring-inset ring-blue-500/40';
                  } else if (dayCls.isMakeupWorkingDay) {
                    headerBg = 'bg-sky-50/70 dark:bg-sky-950/30 border-b-2 border-b-sky-400 dark:border-b-sky-600';
                  } else if (dayCls.isHolidayWeekend) {
                    headerBg = 'bg-rose-50/80 dark:bg-rose-950/40 border-b-2 border-b-rose-400 dark:border-b-rose-600';
                  } else if (dayCls.isPublicHoliday) {
                    headerBg = 'bg-rose-50/70 dark:bg-rose-950/30 border-b-2 border-b-rose-400 dark:border-b-rose-600';
                  } else if (dayCls.isSpecialDay) {
                    headerBg = 'bg-indigo-50/40 dark:bg-indigo-950/20';
                  } else if (dayCls.isSunday) {
                    headerBg = 'bg-blue-50/40 dark:bg-blue-950/25';
                  } else if (dayCls.isSaturday) {
                    headerBg = 'bg-slate-100/60 dark:bg-slate-800/40';
                  }

                  let dayTitleColor = 'text-slate-700 dark:text-slate-300';
                  if (isToday) {
                    dayTitleColor = 'text-blue-600 dark:text-blue-400 font-bold';
                  } else if (dayCls.isSunday) {
                    dayTitleColor = 'text-blue-700 dark:text-blue-300 font-bold';
                  } else if (dayCls.isSaturday) {
                    dayTitleColor = 'text-slate-700 dark:text-slate-200 font-semibold';
                  }

                  return (
                    <div
                      key={day.dateStr}
                      className={`p-3 text-center border-r border-slate-100 dark:border-slate-800 last:border-r-0 transition-colors ${headerBg}`}
                    >
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        <span className={`text-xs uppercase tracking-wider ${dayTitleColor}`}>
                          {day.dayName} · {day.date.getDate()}/{day.date.getMonth() + 1}
                        </span>
                        {isToday && (
                          <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                        )}
                      </div>

                      {/* Holiday / Special Day / Makeup Working Day indicator in header */}
                      {dayCls.holiday && (
                        <div className="mt-1 flex items-center justify-center">
                          {dayCls.isSpecialDay ? (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-800 dark:text-indigo-200 bg-indigo-100/80 dark:bg-indigo-900/50 px-1.5 py-0.5 rounded-md truncate max-w-[120px] shadow-2xs border border-indigo-200/80 dark:border-indigo-800/80"
                              title={dayCls.holiday.name}
                            >
                              <span className="text-[10px] leading-none">⭐</span>
                              <span className="truncate">{dayCls.holiday.name}</span>
                            </span>
                          ) : dayCls.isMakeupWorkingDay ? (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-800 dark:text-sky-200 bg-sky-100/90 dark:bg-sky-900/60 px-1.5 py-0.5 rounded-md truncate max-w-[120px] shadow-2xs border border-sky-200/80 dark:border-sky-800/80"
                              title={dayCls.holiday.name}
                            >
                              <span className="text-[10px] leading-none">💼</span>
                              <span className="truncate">{dayCls.holiday.name}</span>
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-800 dark:text-rose-200 bg-rose-100/90 dark:bg-rose-900/60 px-1.5 py-0.5 rounded-md truncate max-w-[120px] shadow-2xs border border-rose-200/80 dark:border-rose-800/80"
                              title={dayCls.holiday.name}
                            >
                              <span className="text-[11px] leading-none">🇻🇳</span>
                              <span className="truncate">{dayCls.holiday.name}</span>
                            </span>
                          )}
                        </div>
                      )}

                      <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500 mt-1">
                        {dayFee > 0 ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            {dayFee.toLocaleString()} đ
                          </span>
                        ) : (
                          <span>0 đ</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Timetable Body (Hourly grid + Absolutely positioned lesson cards) */}
              <div
                className="grid grid-cols-[64px_repeat(7,1fr)] relative"
                style={{ height: `${hours.length * HOUR_HEIGHT}px` }}
              >
                {/* Left Column: Time Axis Labels */}
                <div className="border-r border-slate-100 dark:border-slate-800 select-none bg-slate-50/30 dark:bg-slate-900/30">
                  {hours.map((hour) => {
                    const isFirst = hour === startHour;
                    return (
                      <div
                        key={hour}
                        className="relative text-[11px] font-semibold text-slate-400"
                        style={{ height: `${HOUR_HEIGHT}px` }}
                      >
                        <span
                          className={`absolute right-2 px-1 text-[11px] font-mono font-medium text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 z-10 ${
                            isFirst ? 'top-1' : '-top-2.5'
                          }`}
                        >
                          {String(hour).padStart(2, '0')}:00
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* 7 Day Columns */}
                {weekDays.map((day) => {
                  const dayCls = CalendarService.classifyDay(day.dateStr, holidayMap);
                  const isToday = dayCls.isToday;
                  const dayLessons = lessons.filter((l) => l.date === day.dateStr);

                  // Column body background tint
                  let colBg = '';
                  if (isToday) {
                    colBg = 'bg-blue-50/[0.08] dark:bg-blue-950/[0.08]';
                  } else if (dayCls.isMakeupWorkingDay) {
                    colBg = 'bg-sky-50/15 dark:bg-sky-950/10';
                  } else if (dayCls.isHolidayWeekend) {
                    colBg = 'bg-rose-50/20 dark:bg-rose-950/15';
                  } else if (dayCls.isPublicHoliday) {
                    colBg = 'bg-rose-50/15 dark:bg-rose-950/10';
                  } else if (dayCls.isSunday) {
                    colBg = 'bg-blue-50/20 dark:bg-blue-950/15';
                  } else if (dayCls.isSaturday) {
                    colBg = 'bg-slate-50/50 dark:bg-slate-900/25';
                  }

                  return (
                    <div
                      key={day.dateStr}
                      className={`relative border-r border-slate-100 dark:border-slate-800 last:border-r-0 ${colBg}`}
                    >
                      {/* Horizontal Grid lines for each hour */}
                      {hours.map((hour) => (
                        <div
                          key={hour}
                          onClick={() => handleSlotClick(day.dateStr, hour)}
                          className="group/slot border-b border-slate-100 dark:border-slate-800/80 relative cursor-pointer hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors"
                          style={{ height: `${HOUR_HEIGHT}px` }}
                        >
                          {/* Subtle 30-min dashed line */}
                          <div className="absolute top-1/2 left-0 right-0 border-b border-dashed border-slate-100 dark:border-slate-800/40 pointer-events-none" />

                          {/* Quick Add Button on Slot Hover */}
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/slot:opacity-100 transition-opacity pointer-events-none">
                            <span className="flex items-center gap-1 text-[10px] font-bold text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-800 px-2.5 py-1 rounded-full shadow-md border border-blue-200 dark:border-blue-900">
                              <Plus className="w-3 h-3" /> {String(hour).padStart(2, '0')}:00
                            </span>
                          </div>
                        </div>
                      ))}

                      {/* Red Current Time Line if isToday */}
                      {isToday && now.getHours() >= startHour && now.getHours() <= endHour && (
                        <div
                          className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                          style={{
                            top: `${(((now.getHours() * 60 + now.getMinutes()) - startHour * 60) / 60) * HOUR_HEIGHT}px`,
                          }}
                        >
                          <div className="w-2.5 h-2.5 rounded-full bg-red-500 -ml-1.5 shadow-sm ring-2 ring-white dark:ring-slate-900 animate-pulse" />
                          <div className="flex-1 h-[2px] bg-red-500 shadow-sm" />
                          <span className="text-[10px] font-mono font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/90 px-1.5 py-0.5 rounded border border-red-200 dark:border-red-900 shadow-xs mr-1">
                            {String(now.getHours()).padStart(2, '0')}:{String(now.getMinutes()).padStart(2, '0')}
                          </span>
                        </div>
                      )}

                      {/* Lessons positioned at their exact start/end time */}
                      {dayLessons.map((l) => {
                        const palette = getLessonPalette(l.classId);
                        const [sH, sM] = (l.startTime || '00:00').split(':').map(Number);
                        const [eH, eM] = (l.endTime || '00:00').split(':').map(Number);
                        const startMins = (isNaN(sH) ? 0 : sH) * 60 + (isNaN(sM) ? 0 : sM);
                        const endMins = (isNaN(eH) ? 0 : eH) * 60 + (isNaN(eM) ? 0 : eM);
                        const durationMins = Math.max(30, endMins - startMins);

                        const top = ((startMins - startHour * 60) / 60) * HOUR_HEIGHT;
                        const height = (durationMins / 60) * HOUR_HEIGHT;

                        return (
                          <motion.div
                            key={l.id}
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            whileHover={{ scale: 1.02, y: -2, zIndex: 30 }}
                            transition={{ duration: 0.15 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenDetail(l);
                            }}
                            className={`absolute left-1 right-1 rounded-2xl p-2.5 border shadow-xs cursor-pointer overflow-hidden transition-all flex flex-col justify-between group/card ${palette.bg} ${palette.border} ${palette.hoverShadow}`}
                            style={{
                              top: `${Math.max(2, top + 2)}px`,
                              height: `${Math.max(48, height - 4)}px`,
                            }}
                          >
                            <div>
                              <div className="flex items-center justify-between text-[11px] font-bold mb-0.5">
                                <span className={`flex items-center gap-1 truncate ${palette.timeText}`}>
                                  <Clock className="w-3 h-3 shrink-0" />
                                  {l.startTime} - {l.endTime}
                                </span>
                                <span className={`text-[10px] font-semibold px-1.5 py-0.2 rounded-md ${palette.badgeBg}`}>
                                  {l.duration}h
                                </span>
                              </div>

                              <h4 className="text-xs font-bold line-clamp-1 tracking-tight text-slate-900 dark:text-white group-hover/card:text-blue-600 dark:group-hover/card:text-blue-400 transition-colors">
                                {l.title}
                              </h4>

                              <div className="text-[11px] font-medium opacity-80 truncate text-slate-600 dark:text-slate-300">
                                {l.class?.name}
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-[10px] font-semibold mt-1 pt-1 border-t border-black/5 dark:border-white/10">
                              <span className="font-bold text-slate-800 dark:text-slate-100">
                                {Number(l.feePerLesson || 0).toLocaleString()} đ
                              </span>
                              <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                                <Users className="w-3 h-3" />
                                {l.participants?.length || 0}
                              </span>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* MONTH VIEW */
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-100 dark:border-slate-800 text-center text-xs font-bold uppercase tracking-wider py-3 bg-slate-50/50 dark:bg-slate-800/40">
            <div className="text-slate-400">Thứ 2</div>
            <div className="text-slate-400">Thứ 3</div>
            <div className="text-slate-400">Thứ 4</div>
            <div className="text-slate-400">Thứ 5</div>
            <div className="text-slate-400">Thứ 6</div>
            <div className="text-slate-500 dark:text-slate-400 bg-slate-100/50 dark:bg-slate-800/60 rounded-lg mx-1 py-0.5">Thứ 7</div>
            <div className="text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/40 rounded-lg mx-1 py-0.5">Chủ Nhật</div>
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
            {monthMatrix.map((cell, idx) => {
              const cellLessons = lessons.filter((l) => l.date === cell.dateStr);
              const cellCls = CalendarService.classifyDay(cell.dateStr, holidayMap);
              const isToday = cellCls.isToday;

              // Cell background tint
              let cellBg = cell.isCurrentMonth
                ? 'bg-white dark:bg-slate-900'
                : 'bg-slate-50/40 dark:bg-slate-950/40 text-slate-300 dark:text-slate-600';

              if (cell.isCurrentMonth) {
                if (cellCls.isMakeupWorkingDay) {
                  cellBg = 'bg-sky-50/20 dark:bg-sky-950/15';
                } else if (cellCls.isHolidayWeekend) {
                  cellBg = 'bg-rose-50/30 dark:bg-rose-950/25';
                } else if (cellCls.isPublicHoliday) {
                  cellBg = 'bg-rose-50/25 dark:bg-rose-950/20';
                } else if (cellCls.isSunday) {
                  cellBg = 'bg-blue-50/20 dark:bg-blue-950/15';
                } else if (cellCls.isSaturday) {
                  cellBg = 'bg-slate-50/60 dark:bg-slate-800/25';
                }
              }

              let dateTextColor = cell.isCurrentMonth
                ? 'text-slate-700 dark:text-slate-300'
                : 'text-slate-400 dark:text-slate-600';
              if (isToday) {
                dateTextColor = 'bg-blue-600 text-white';
              } else if (cell.isCurrentMonth && cellCls.isSunday) {
                dateTextColor = 'text-blue-600 dark:text-blue-400 font-bold';
              } else if (cell.isCurrentMonth && cellCls.isSaturday) {
                dateTextColor = 'text-slate-700 dark:text-slate-200 font-bold';
              }

              return (
                <div
                  key={idx}
                  className={`min-h-[110px] p-2 flex flex-col justify-between transition-colors ${cellBg} ${
                    isToday ? 'ring-2 ring-inset ring-blue-500' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs rounded-full w-6 h-6 flex items-center justify-center font-bold ${dateTextColor}`}
                      >
                        {cell.date.getDate()}
                      </span>
                      {cellLessons.length > 0 && (
                        <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded-full">
                          {cellLessons.length}
                        </span>
                      )}
                    </div>

                    {/* Holiday / Special Day / Makeup Working Day badge in Month View */}
                    {cellCls.holiday && (
                      <div
                        className={`mt-1 flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md truncate max-w-full shadow-2xs border ${
                          cellCls.isSpecialDay
                            ? 'text-indigo-800 dark:text-indigo-200 bg-indigo-100/80 dark:bg-indigo-900/50 border-indigo-200/80 dark:border-indigo-800/80'
                            : cellCls.isMakeupWorkingDay
                            ? 'text-sky-800 dark:text-sky-200 bg-sky-100/90 dark:bg-sky-900/60 border-sky-200/80 dark:border-sky-800/80'
                            : 'text-rose-800 dark:text-rose-200 bg-rose-100/90 dark:bg-rose-900/60 border-rose-200/80 dark:border-rose-800/80'
                        }`}
                        title={cellCls.holiday.name}
                      >
                        <span className="shrink-0 text-[11px] leading-none">
                          {cellCls.isSpecialDay ? '⭐' : cellCls.isMakeupWorkingDay ? '💼' : '🇻🇳'}
                        </span>
                        <span className="truncate">{cellCls.holiday.name}</span>
                      </div>
                    )}
                  </div>

                  {/* Lessons list */}
                  <div className="space-y-1 my-1 overflow-y-auto max-h-[64px] pr-0.5 custom-scrollbar">
                    {cellLessons.map((l) => {
                      const palette = getLessonPalette(l.classId);
                      return (
                        <div
                          key={l.id}
                          onClick={() => handleOpenDetail(l)}
                          className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium truncate cursor-pointer transition-all border flex items-center gap-1 shadow-2xs hover:scale-[1.01] ${palette.monthPill}`}
                          title={`${l.title} (${l.startTime} - ${l.endTime})`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${palette.indicator}`} />
                          <span className="font-mono font-bold shrink-0">{l.startTime}</span>
                          <span className="truncate">{l.title}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
};
