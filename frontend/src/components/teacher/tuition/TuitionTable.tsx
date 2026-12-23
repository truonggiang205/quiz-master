import React from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  DollarSign,
  History,
  Plus,
  Receipt,
  User,
  Users,
} from 'lucide-react';
import { UserAvatar } from '../../common/UserAvatar';
import { TuitionRow, TuitionStatus } from '../../../types/teaching';

interface TuitionTableProps {
  activeStatusDropdownId: string | null;
  expandedClassIds: Set<string>;
  fetchError: string | null;
  fetchTuitionList: () => Promise<void>;
  formattedMonthLabel: string;
  groupedTuition: { classId: string; className: string; rows: TuitionRow[]; }[];
  handleOpenDetail: (rowId: string) => Promise<void>;
  handleOpenPayment: (row: TuitionRow) => Promise<void>;
  handleOpenReceiptModal: (row: TuitionRow) => void;
  handleOpenSingleAdjustment: (row: TuitionRow) => void;
  handleQuickStatusChange: (tuitionId: string, status: TuitionStatus) => Promise<void>;
  isClassOneOnOne: (className?: string, classId?: string) => boolean;
  loading: boolean;
  navigate: import('react-router').NavigateFunction;
  setActiveStatusDropdownId: React.Dispatch<React.SetStateAction<string | null>>;
  toggleClassExpansion: (classId: string) => void;
  tuitionList: TuitionRow[];
}

export const TuitionTable: React.FC<TuitionTableProps> = ({
  activeStatusDropdownId,
  expandedClassIds,
  fetchError,
  fetchTuitionList,
  formattedMonthLabel,
  groupedTuition,
  handleOpenDetail,
  handleOpenPayment,
  handleOpenReceiptModal,
  handleOpenSingleAdjustment,
  handleQuickStatusChange,
  isClassOneOnOne,
  loading,
  navigate,
  setActiveStatusDropdownId,
  toggleClassExpansion,
  tuitionList,
}) => {
  return (
    <>
      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-20 bg-slate-100 dark:bg-slate-800 rounded-3xl animate-pulse" />
          ))}
        </div>
      ) : fetchError ? (
        <div className="bg-rose-50/50 dark:bg-rose-950/20 rounded-3xl p-8 text-center border border-rose-200/80 dark:border-rose-800/50 shadow-xs">
          <div className="w-12 h-12 bg-rose-100 dark:bg-rose-900/40 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-rose-900 dark:text-rose-200">
            {fetchError}
          </h3>
          <p className="text-xs text-rose-600/80 dark:text-rose-400 mt-1 max-w-sm mx-auto">
            Hệ thống không thể tải bảng tổng hợp học phí. Vui lòng kiểm tra kết nối mạng và thử lại.
          </p>
          <button
            onClick={() => fetchTuitionList()}
            className="mt-4 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors"
          >
            Thử lại
          </button>
        </div>
      ) : tuitionList.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-12 text-center border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <DollarSign className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-slate-800 dark:text-white">
            Chưa phát sinh học phí trong khoảng thời gian này
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            Học phí được tính toán tự động từ các buổi học hợp lệ trên Lịch dạy trong {formattedMonthLabel}.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] dark:bg-slate-800/50 text-[11px] font-semibold text-[#64748B] dark:text-slate-400 uppercase tracking-wider border-b border-[#E8EDF5] dark:border-slate-800 whitespace-nowrap">
                  <th className="py-3.5 px-4 w-12 text-center whitespace-nowrap">STT</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">HỌC SINH</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">LỚP</th>
                  <th className="py-3.5 px-4 text-center whitespace-nowrap">SỐ BUỔI</th>
                  <th className="py-3.5 px-4 text-center whitespace-nowrap">SỐ GIỜ</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">TỔNG</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">ĐÃ XÁC NHẬN THU</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">CÒN LẠI</th>
                  <th className="py-3.5 px-4 text-center whitespace-nowrap">TRẠNG THÁI</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">THAO TÁC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {groupedTuition.map((group) => {
                  const isExpanded = expandedClassIds.has(group.classId);
                  return (
                    <React.Fragment key={group.classId}>
                      {/* Accordion Class Group Header */}
                      <tr
                        onClick={() => toggleClassExpansion(group.classId)}
                        className="bg-[#F8FAFC] dark:bg-slate-800/30 hover:bg-slate-100/60 dark:hover:bg-slate-800/60 cursor-pointer transition-colors border-y border-[#E8EDF5] dark:border-slate-800 font-semibold"
                      >
                        <td colSpan={10} className="py-3 px-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 uppercase tracking-wider text-xs font-bold">
                              <span>{group.className}</span>
                              <span className="text-[11px] text-[#64748B] font-normal lowercase">
                                ({group.rows.length} học sinh)
                              </span>
                            </div>
                            <span className="text-slate-400">
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </span>
                          </div>
                        </td>
                      </tr>

                      {/* Student Rows in this Class */}
                      {isExpanded &&
                        group.rows.map((row, idx) => {
                          const isDropdownOpen = activeStatusDropdownId === row.id;
                          return (
                            <tr
                              key={row.id}
                              className="hover:bg-[#F8FAFC] dark:hover:bg-slate-800/30 transition-colors border-b border-[#F1F5F9] dark:border-slate-800/60"
                            >
                              {/* STT */}
                              <td className="py-3.5 px-4 text-center font-medium text-[#94A3B8]">
                                {idx + 1}
                              </td>

                              {/* Student Name & Avatar */}
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  <UserAvatar
                                    user={{
                                      name: row.studentName,
                                      avatar: row.studentAvatar,
                                    }}
                                    name={row.studentName}
                                    size="sm"
                                  />
                                  <div>
                                    <div className="font-semibold text-slate-900 dark:text-white text-sm">
                                      {row.studentName}
                                    </div>
                                    <div className="text-[11px] text-[#94A3B8] font-normal">
                                      {row.studentEmail}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              {/* Class */}
                              <td className="py-3.5 px-4 font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {isClassOneOnOne(row.className, row.classId) ? (
                                  <span
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200/80 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/50 whitespace-nowrap"
                                    title={row.className}
                                  >
                                    <User className="w-3 h-3 shrink-0" />
                                    <span>Kèm 1-1</span>
                                  </span>
                                ) : (
                                  <span
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/80 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/50 whitespace-nowrap"
                                    title={row.className}
                                  >
                                    <Users className="w-3 h-3 shrink-0" />
                                    <span>Lớp học chung</span>
                                  </span>
                                )}
                              </td>

                              {/* Sessions: Clickable Link to Schedule */}
                              <td className="py-3.5 px-4 text-center whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigate(
                                      `/teacher/schedule?classId=${row.classId}&studentId=${row.studentId}&date=${row.month}-01`,
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold text-[#4338CA] bg-[#EEF2FF] hover:bg-[#E0E7FF] border border-[#C7D2FE] dark:text-indigo-300 dark:bg-indigo-950/60 dark:hover:bg-indigo-900 transition-all cursor-pointer group shadow-2xs whitespace-nowrap shrink-0"
                                  title="Bấm để xem các buổi học này trên Lịch dạy"
                                >
                                  <Calendar className="w-3.5 h-3.5 text-[#4F46E5] group-hover:scale-110 transition-transform shrink-0" />
                                  <span className="whitespace-nowrap">{row.lessonCount} buổi</span>
                                </button>
                                {Boolean(row.upcomingLessonCount) && (
                                  <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                                    gồm {row.upcomingLessonCount} buổi chưa dạy (
                                    {(row.upcomingAmount || 0).toLocaleString('vi-VN')} đ)
                                  </div>
                                )}
                              </td>

                              {/* Hours */}
                              <td className="py-3.5 px-4 text-center font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {row.totalHours}h
                              </td>

                              {/* Total Amount */}
                              <td className="py-3.5 px-4 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                {row.totalAmount.toLocaleString('vi-VN')} đ
                              </td>

                              {/* Paid Amount */}
                              <td className="py-3.5 px-4 text-right font-semibold text-[#047857] dark:text-emerald-400 whitespace-nowrap">
                                {row.paidAmount.toLocaleString('vi-VN')} đ
                              </td>

                              {/* Remaining Amount */}
                              <td className="py-3.5 px-4 text-right font-semibold text-[#BE123C] dark:text-rose-400 whitespace-nowrap">
                                {row.remainingAmount.toLocaleString('vi-VN')} đ
                              </td>

                              {/* Status Dropdown Pill (Interactive) */}
                              <td className="py-3.5 px-4 text-center relative">
                                <div className="inline-block relative">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveStatusDropdownId(isDropdownOpen ? null : row.id);
                                    }}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold transition-all shadow-2xs ${
                                      row.status === 'PAID'
                                        ? 'bg-[#ECFDF5] text-[#047857] hover:bg-emerald-100/70 dark:bg-emerald-950/60 dark:text-emerald-300 border border-[#A7F3D0] dark:border-emerald-800/50'
                                        : row.status === 'PARTIALLY_PAID'
                                        ? 'bg-[#FFFBEB] text-[#B45309] hover:bg-amber-100/70 dark:bg-amber-950/60 dark:text-amber-300 border border-[#FDE68A] dark:border-amber-800/50'
                                        : 'bg-[#FFF1F2] text-[#BE123C] hover:bg-rose-100/70 dark:bg-rose-950/60 dark:text-rose-300 border border-[#FECDD3] dark:border-rose-800/50'
                                    }`}
                                  >
                                    {row.status === 'PAID' ? (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
                                    ) : row.status === 'PARTIALLY_PAID' ? (
                                      <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                                    ) : (
                                      <AlertCircle className="w-3.5 h-3.5 text-[#DC2626]" />
                                    )}
                                    <span>
                                      {row.status === 'PAID'
                                        ? 'Đã hoàn tất'
                                        : row.status === 'PARTIALLY_PAID'
                                        ? 'Đã thu một phần'
                                        : 'Chưa thu'}
                                    </span>
                                    <ChevronDown className="w-3 h-3 opacity-60" />
                                  </button>

                                  {/* Dropdown Menu */}
                                  {isDropdownOpen && (
                                    <div
                                      onClick={(e) => e.stopPropagation()}
                                      className="absolute z-30 left-1/2 -translate-x-1/2 mt-1 w-48 bg-white dark:bg-slate-800 rounded-xl shadow-lg border border-[#E8EDF5] dark:border-slate-700 p-1.5 text-left text-xs"
                                    >
                                      <button
                                        onClick={() => handleQuickStatusChange(row.id, 'PAID')}
                                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#ECFDF5] dark:hover:bg-emerald-950/40 text-[#047857] dark:text-emerald-400 font-semibold flex items-center gap-2"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
                                        <span>Đã hoàn tất</span>
                                      </button>
                                      <button
                                        onClick={() => handleQuickStatusChange(row.id, 'UNPAID')}
                                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#FFF1F2] dark:hover:bg-rose-950/40 text-[#BE123C] dark:text-rose-400 font-semibold flex items-center gap-2"
                                      >
                                        <AlertCircle className="w-3.5 h-3.5 text-[#DC2626]" />
                                        <span>Chưa thu</span>
                                      </button>
                                      <button
                                        onClick={() => handleOpenPayment(row)}
                                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#EEF2FF] dark:hover:bg-indigo-950/40 text-[#4338CA] dark:text-indigo-400 font-semibold flex items-center gap-2 border-t border-slate-100 dark:border-slate-700 mt-1"
                                      >
                                        <CreditCard className="w-3.5 h-3.5 text-[#4F46E5]" />
                                        <span>Ghi nhận thu tiền...</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </td>

                              {/* Receipt / Invoice & History Actions */}
                              <td className="py-3.5 px-4 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  {/* Xuất phiếu button */}
                                  <button
                                    onClick={() => handleOpenReceiptModal(row)}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 font-medium text-[11px] transition-colors flex items-center gap-1.5"
                                    title="Tạo phiếu học phí gửi phụ huynh"
                                  >
                                    <Receipt className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Xuất phiếu</span>
                                  </button>

                                  {/* History button */}
                                  <button
                                    onClick={() => handleOpenDetail(row.id)}
                                    className="p-1.5 text-slate-400 hover:text-[#4F46E5] dark:hover:text-indigo-400 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
                                    title="Lịch sử thanh toán & điều chỉnh"
                                  >
                                    <History className="w-4 h-4" />
                                  </button>

                                  {/* Single student adjustment */}
                                  <button
                                    onClick={() => handleOpenSingleAdjustment(row)}
                                    className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                    title="Thêm phụ thu / giảm trừ cho học sinh này"
                                  >
                                    <Plus className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
};
