import React from 'react';
import { UserAvatar } from '../../common/UserAvatar';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  Clock,
  Edit2,
  FileSpreadsheet,
  MessageSquare,
  Plus,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { LearningLog, Lesson } from '../../../types/teaching';
import type { ColumnPreferences, LogSession, RosterStudent } from './types';

interface LogJournalCardProps {
  activeStudent: RosterStudent | null;
  captureRef: React.RefObject<HTMLDivElement | null>;
  columns: ColumnPreferences;
  displayedSessions: LogSession[];
  formatCurrency: (val?: number) => string;
  formatDayMonth: (dateStr: string) => string;
  formattedMonthLabel: string;
  getDayOfWeekName: (dateStr: string) => string;
  handleOpenEdit: (sessionOrLog?: any) => void;
  isMobile: boolean;
  searchKeyword: string;
  studentSessions: LogSession[];
  studentSubtitle: string;
  totalFeeInMonth: number;
}

export const LogJournalCard: React.FC<LogJournalCardProps> = ({
  activeStudent,
  captureRef,
  columns,
  displayedSessions,
  formatCurrency,
  formatDayMonth,
  formattedMonthLabel,
  getDayOfWeekName,
  handleOpenEdit,
  isMobile,
  searchKeyword,
  studentSessions,
  studentSubtitle,
  totalFeeInMonth,
}) => {
  return (
    <div
      id="logExportCapture"
      ref={captureRef}
      className="w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden"
    >
      {/* Academic Education Header with Real Student Avatar & Clean Hierarchy */}
      <div className="bg-gradient-to-r from-blue-50/80 via-sky-50/50 to-white dark:from-slate-800/80 dark:via-slate-800/50 dark:to-slate-900 border-b border-blue-100 dark:border-slate-800 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-h-[72px]">
        <div className="flex items-center gap-3.5 min-w-0">
          {activeStudent && (
            <UserAvatar
              user={activeStudent}
              size="lg"
              ring
              ringColor="ring-blue-200 dark:ring-blue-800"
              className="shadow-xs shrink-0"
            />
          )}
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-blue-600 dark:text-blue-400 uppercase tracking-tight break-words">
              {activeStudent ? activeStudent.name : 'NHẬT KÝ HỌC TẬP'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5 break-words whitespace-normal leading-relaxed">
              {studentSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <span className="px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs font-semibold border border-blue-200 dark:border-blue-800">
            {studentSessions.length} Buổi học
          </span>
          {columns.fee && totalFeeInMonth > 0 && (
            <span className="px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold border border-emerald-200 dark:border-emerald-800">
              {formatCurrency(totalFeeInMonth)}
            </span>
          )}
          <span className="px-3 py-1 rounded-full bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold border border-slate-200 dark:border-slate-700">
            {formattedMonthLabel.toUpperCase()}
          </span>
        </div>
      </div>

      {/* EMPTY STATE */}
      {displayedSessions.length === 0 ? (
        <div className="p-12 text-center">
          <div className="w-14 h-14 bg-blue-50 dark:bg-blue-950/60 text-blue-500 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <FileSpreadsheet className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-800 dark:text-white">
            Chưa có nhật ký học tập nào
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            {searchKeyword
              ? `Không tìm thấy nhật ký phù hợp với từ khóa "${searchKeyword}".`
              : `Chưa có buổi học nào được ghi nhận cho học sinh này trong ${formattedMonthLabel}.`}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              onClick={() => handleOpenEdit()}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Ghi nhật ký buổi học
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* DESKTOP TABLE: table-fixed + 100% total column distribution guarantees NO horizontal scrollbar */}
          {!isMobile ? (
            <div className="w-full">
              <table
                id="studentLogsTable"
                className="w-full table-fixed text-left border-collapse text-xs"
              >
                <thead>
                  <tr className="bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider border-b border-slate-200 dark:border-slate-700">
                    <th className="py-3 px-3 w-[7%] text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>STT</span>
                      </div>
                    </th>
                    <th className="py-3 px-3 w-[13%]">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>NGÀY</span>
                      </div>
                    </th>
                    {columns.content && (
                      <th className="py-3 px-3.5 w-[24%]">
                        <div className="flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5 text-blue-500" />
                          <span>NỘI DUNG</span>
                        </div>
                      </th>
                    )}
                    {columns.homework && (
                      <th className="py-3 px-3 w-[11%]">
                        <div className="flex items-center gap-1">
                          <CheckSquare className="w-3.5 h-3.5 text-blue-500" />
                          <span>BTVN</span>
                        </div>
                      </th>
                    )}
                    {columns.attitude && (
                      <th className="py-3 px-3 w-[10%] text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                          <span>Ý THỨC</span>
                        </div>
                      </th>
                    )}
                    {columns.comment && (
                      <th className="py-3 px-3.5 w-[22%]">
                        <div className="flex items-center gap-1">
                          <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
                          <span>NHẬN XÉT</span>
                        </div>
                      </th>
                    )}
                    {columns.note && (
                      <th className="py-3 px-3 w-[9%]">
                        <div className="flex items-center gap-1">
                          <StickyNote className="w-3.5 h-3.5 text-slate-400" />
                          <span>GHI CHÚ</span>
                        </div>
                      </th>
                    )}
                    <th className="py-3 px-2 w-[4%] text-center log-export-hide">
                      <span>SỬA</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {displayedSessions.map((session) => {
                    const dayName = getDayOfWeekName(session.date);
                    const dayMonth = formatDayMonth(session.date);

                    // Homework badge analysis
                    const hwText = (session.homework || '').trim();
                    const isPercentage = /^\d+%$/.test(hwText);
                    const percentVal = isPercentage ? parseInt(hwText, 10) : null;

                    return (
                      <tr
                        key={session.lessonId || session.index}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors align-top"
                      >
                        {/* 1. STT / Buổi học */}
                        <td className="py-3.5 px-3 text-center align-top">
                          <div className="session-number font-bold text-slate-900 dark:text-slate-100 text-xs">
                            Buổi {session.index}
                          </div>
                        </td>

                        {/* 2. NGÀY (Vertical block layout - Zero collision between time and weekday) */}
                        <td className="py-3.5 px-3 align-top">
                          <div className="session-meta flex flex-col space-y-1">
                            <div className="session-date font-bold text-slate-900 dark:text-slate-100 text-xs">
                              {dayMonth}
                            </div>
                            <div className="session-time text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-tight">
                              {session.startTime} – {session.endTime}
                            </div>
                            <div className="session-weekday text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              {dayName}
                            </div>
                            {columns.fee && session.fee ? (
                              <div className="session-fee text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                                {formatCurrency(session.fee)}
                              </div>
                            ) : null}
                          </div>
                        </td>

                        {/* 3. NỘI DUNG (Natural wrapping without ellipsis or truncation) */}
                        {columns.content && (
                          <td className="py-3.5 px-3.5 align-top text-slate-800 dark:text-slate-200 leading-relaxed text-xs break-words">
                            <div className="whitespace-pre-line overflow-wrap-anywhere">
                              {session.content ? (
                                session.content
                              ) : (
                                <span className="text-slate-400 italic">Chưa ghi nội dung</span>
                              )}
                            </div>
                          </td>
                        )}

                        {/* 4. BTVN */}
                        {columns.homework && (
                          <td className="py-3.5 px-3 align-top leading-relaxed text-xs break-words">
                            <div className="whitespace-pre-line overflow-wrap-anywhere">
                              {session.homework ? (
                                isPercentage ? (
                                  <span
                                    className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                                      (percentVal ?? 0) >= 80
                                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                        : (percentVal ?? 0) >= 50
                                        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                                        : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                    }`}
                                  >
                                    {session.homework}
                                  </span>
                                ) : (
                                  <div className="text-slate-700 dark:text-slate-300">
                                    {session.homework}
                                  </div>
                                )
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </div>
                          </td>
                        )}

                        {/* 5. Ý THỨC (Soft Education Pills) */}
                        {columns.attitude && (
                          <td className="py-3.5 px-3 align-top text-center">
                            {session.attitude && session.attitude !== '-' ? (
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                                  session.attitude === 'Tốt'
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                    : session.attitude === 'Khá'
                                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                                    : session.attitude === 'Trung bình'
                                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                    : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                }`}
                              >
                                {session.attitude}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        )}

                        {/* 6. NHẬN XÉT (Natural wrapping, no crop) */}
                        {columns.comment && (
                          <td className="py-3.5 px-3.5 align-top text-slate-700 dark:text-slate-300 leading-relaxed text-xs break-words">
                            <div className="whitespace-pre-line overflow-wrap-anywhere">
                              {session.comment ? (
                                session.comment
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </div>
                          </td>
                        )}

                        {/* 7. GHI CHÚ (Natural wrapping) */}
                        {columns.note && (
                          <td className="py-3.5 px-3 align-top text-slate-500 dark:text-slate-400 text-xs break-words">
                            <div className="whitespace-pre-line overflow-wrap-anywhere">
                              {session.note ? (
                                session.note
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </div>
                          </td>
                        )}

                        {/* 8. SỬA / THAO TÁC */}
                        <td className="py-3.5 px-2 align-top text-center log-export-hide">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(session)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center justify-center"
                            title="Sửa nhật ký buổi học"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* MOBILE CARD VIEW: Stacked Row / Card layout for perfect readability on mobile without horizontal scrolling */
            <div className="p-4 space-y-4">
              {displayedSessions.map((session) => {
                const dayName = getDayOfWeekName(session.date);
                const dayMonth = formatDayMonth(session.date);
                const hwText = (session.homework || '').trim();
                const isPercentage = /^\d+%$/.test(hwText);
                const percentVal = isPercentage ? parseInt(hwText, 10) : null;

                return (
                  <div
                    key={session.lessonId || session.index}
                    className="bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 space-y-3"
                  >
                    {/* Mobile Card Header */}
                    <div className="flex items-start justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800 gap-2">
                      <div className="session-meta space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="session-number font-bold text-slate-900 dark:text-white text-xs">
                            Buổi {session.index}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                          <span className="session-date font-bold text-blue-600 dark:text-blue-400 text-xs">
                            {dayMonth}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                          <span className="session-weekday font-medium text-slate-600 dark:text-slate-300 text-xs">
                            {dayName}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <Clock className="w-3 h-3 text-slate-400" />
                          <span className="session-time font-medium">
                            {session.startTime} – {session.endTime}
                          </span>
                          {columns.fee && session.fee ? (
                            <>
                              <span className="text-slate-300 dark:text-slate-600">•</span>
                              <span className="session-fee font-semibold text-blue-600 dark:text-blue-400">
                                {formatCurrency(session.fee)}
                              </span>
                            </>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {columns.attitude && session.attitude && session.attitude !== '-' && (
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                              session.attitude === 'Tốt'
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                : session.attitude === 'Khá'
                                ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                                : session.attitude === 'Trung bình'
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                            }`}
                          >
                            {session.attitude}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(session)}
                          className="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors"
                          title="Sửa nhật ký"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Mobile Card Body with full text wrapping and no horizontal scroll */}
                    {columns.content && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <BookOpen className="w-3 h-3 text-blue-500" />
                          <span>Nội dung bài học</span>
                        </div>
                        <p className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed break-words">
                          {session.content || <span className="text-slate-400 italic">Chưa ghi nội dung</span>}
                        </p>
                      </div>
                    )}

                    {columns.homework && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <CheckSquare className="w-3 h-3 text-blue-500" />
                          <span>BTVN</span>
                        </div>
                        {session.homework ? (
                          isPercentage ? (
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                                (percentVal ?? 0) >= 80
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                  : (percentVal ?? 0) >= 50
                                  ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                              }`}
                            >
                              {session.homework}
                            </span>
                          ) : (
                            <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed break-words">
                              {session.homework}
                            </p>
                          )
                        ) : (
                          <p className="text-xs text-slate-400">—</p>
                        )}
                      </div>
                    )}

                    {columns.comment && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <MessageSquare className="w-3 h-3 text-emerald-500" />
                          <span>Nhận xét</span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed break-words">
                          {session.comment || <span className="text-slate-400">—</span>}
                        </p>
                      </div>
                    )}

                    {columns.note && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <StickyNote className="w-3 h-3 text-slate-400" />
                          <span>Ghi chú</span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 whitespace-pre-line leading-relaxed break-words">
                          {session.note || <span className="text-slate-400">—</span>}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
