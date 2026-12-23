import React from 'react';
import { UserAvatar } from '../../common/UserAvatar';
import { LearningLog, Lesson } from '../../../types/teaching';
import type { ColumnPreferences, LogSession, RosterStudent } from './types';

interface LogExportDocumentProps {
  activeStudent: RosterStudent | null;
  columns: ColumnPreferences;
  displayedSessions: LogSession[];
  exportDocRef: React.RefObject<HTMLDivElement | null>;
  formatCurrency: (val?: number) => string;
  formatDayMonth: (dateStr: string) => string;
  formattedMonthLabel: string;
  getDayOfWeekName: (dateStr: string) => string;
  isExportingImage: boolean;
  studentSessions: LogSession[];
  studentSubtitle: string;
  totalFeeInMonth: number;
}

export const LogExportDocument: React.FC<LogExportDocumentProps> = ({
  activeStudent,
  columns,
  displayedSessions,
  exportDocRef,
  formatCurrency,
  formatDayMonth,
  formattedMonthLabel,
  getDayOfWeekName,
  isExportingImage,
  studentSessions,
  studentSubtitle,
  totalFeeInMonth,
}) => {
  return (
    <>
      {isExportingImage && (
        <div
          ref={exportDocRef}
        style={{
          position: 'fixed',
          left: '-9999px',
          top: 0,
          width: '1080px',
          backgroundColor: '#ffffff',
          color: '#0f172a',
          zIndex: -100,
          pointerEvents: 'none',
        }}
        className="font-sans"
      >
        {/* Document Header */}
        <div className="bg-gradient-to-r from-blue-50/90 via-sky-50/40 to-white border-b border-blue-100 p-8 flex items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            {activeStudent && (
              <UserAvatar
                user={activeStudent}
                size={64}
                ring
                ringColor="ring-blue-200"
                className="shadow-sm shrink-0"
              />
            )}
            <div>
              <h2 className="text-2xl font-black text-blue-600 uppercase tracking-tight">
                {activeStudent ? activeStudent.name : 'NHẬT KÝ HỌC TẬP'}
              </h2>
              <p className="text-sm font-semibold text-slate-600 mt-1">
                {studentSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="px-3.5 py-1.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold border border-blue-200">
              {studentSessions.length} Buổi học
            </span>
            {columns.fee && totalFeeInMonth > 0 && (
              <span className="px-3.5 py-1.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
                {formatCurrency(totalFeeInMonth)}
              </span>
            )}
            <span className="px-3.5 py-1.5 rounded-full bg-white text-slate-700 text-xs font-bold border border-slate-200 shadow-xs">
              {formattedMonthLabel.toUpperCase()}
            </span>
          </div>
        </div>

        {/* Document Table */}
        <div className="p-8">
          <table className="w-full table-fixed text-left border-collapse text-xs border border-slate-200 rounded-xl overflow-hidden">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold text-slate-600 uppercase tracking-wider border-b border-slate-200">
                <th className="py-3.5 px-3 text-center w-[60px]">
                  <span>STT</span>
                </th>
                <th className="py-3.5 px-3 w-[130px]">
                  <span>NGÀY</span>
                </th>
                {columns.content && (
                  <th className="py-3.5 px-4 w-[280px]">
                    <span>NỘI DUNG</span>
                  </th>
                )}
                {columns.homework && (
                  <th className="py-3.5 px-3 w-[110px]">
                    <span>BTVN</span>
                  </th>
                )}
                {columns.attitude && (
                  <th className="py-3.5 px-3 text-center w-[100px]">
                    <span>Ý THỨC</span>
                  </th>
                )}
                {columns.comment && (
                  <th className="py-3.5 px-4 w-[260px]">
                    <span>NHẬN XÉT</span>
                  </th>
                )}
                {columns.note && (
                  <th className="py-3.5 px-3 w-[140px]">
                    <span>GHI CHÚ</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {displayedSessions.map((session) => {
                const dayName = getDayOfWeekName(session.date);
                const dayMonth = formatDayMonth(session.date);
                const hwText = (session.homework || '').trim();
                const isPercentage = /^\d+%$/.test(hwText);
                const percentVal = isPercentage ? parseInt(hwText, 10) : null;

                return (
                  <tr key={session.lessonId || session.index} className="align-top">
                    {/* STT */}
                    <td className="py-4 px-3 text-center align-top">
                      <div className="session-number font-bold text-slate-900 text-xs">
                        Buổi {session.index}
                      </div>
                    </td>

                    {/* NGÀY (Vertical block layout) */}
                    <td className="py-4 px-3 align-top">
                      <div className="session-meta flex flex-col space-y-1">
                        <div className="session-date font-bold text-slate-900 text-xs">
                          {dayMonth}
                        </div>
                        <div className="session-time text-[11px] text-slate-500 font-medium leading-tight">
                          {session.startTime} – {session.endTime}
                        </div>
                        <div className="session-weekday text-[11px] font-semibold text-slate-600">
                          {dayName}
                        </div>
                        {columns.fee && session.fee ? (
                          <div className="session-fee text-[11px] font-bold text-blue-600">
                            {formatCurrency(session.fee)}
                          </div>
                        ) : null}
                      </div>
                    </td>

                    {/* NỘI DUNG */}
                    {columns.content && (
                      <td className="py-4 px-4 align-top leading-relaxed text-xs break-words">
                        <div className="whitespace-pre-line text-slate-800">
                          {session.content || <span className="text-slate-400 italic">Chưa ghi nội dung</span>}
                        </div>
                      </td>
                    )}

                    {/* BTVN */}
                    {columns.homework && (
                      <td className="py-4 px-3 align-top leading-relaxed text-xs break-words">
                        {session.homework ? (
                          isPercentage ? (
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                                (percentVal ?? 0) >= 80
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : (percentVal ?? 0) >= 50
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              {session.homework}
                            </span>
                          ) : (
                            <div className="text-slate-700 whitespace-pre-line">
                              {session.homework}
                            </div>
                          )
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    )}

                    {/* Ý THỨC */}
                    {columns.attitude && (
                      <td className="py-4 px-3 align-top text-center">
                        {session.attitude && session.attitude !== '-' ? (
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                              session.attitude === 'Tốt'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : session.attitude === 'Khá'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : session.attitude === 'Trung bình'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {session.attitude}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    )}

                    {/* NHẬN XÉT */}
                    {columns.comment && (
                      <td className="py-4 px-4 align-top leading-relaxed text-xs break-words">
                        <div className="whitespace-pre-line text-slate-700">
                          {session.comment || <span className="text-slate-400">—</span>}
                        </div>
                      </td>
                    )}

                    {/* GHI CHÚ */}
                    {columns.note && (
                      <td className="py-4 px-3 align-top leading-relaxed text-xs break-words">
                        <div className="whitespace-pre-line text-slate-500">
                          {session.note || <span className="text-slate-400">—</span>}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Document Footer */}
        <div className="border-t border-slate-200 px-8 py-4 flex items-center justify-between text-xs text-slate-400">
          <span>QuizMaster • Hệ thống quản lý học tập & gia sư chuyên nghiệp</span>
          <span>Xuất ngày {new Date().toLocaleDateString('vi-VN')}</span>
        </div>
      </div>
    )}
    </>
  );
};
