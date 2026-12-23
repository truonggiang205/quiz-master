import React from 'react';
import { Modal } from '../../common/Modal';
import { AlertCircle, Plus, Repeat, UserPlus } from 'lucide-react';
import { TimePicker24h } from '../../common/TimePicker24h';
import { Classroom } from '../../../types/classroom';
import type { CalendarDay } from '../../../types/calendar';
import type { LessonForm } from './types';

interface CreateLessonModalProps {
  classes: Classroom[];
  formData: LessonForm;
  formDateCls: CalendarDay;
  formError: string | null;
  handleCreateSubmit: (e: React.FormEvent) => Promise<void>;
  isCreateModalOpen: boolean;
  setFormData: React.Dispatch<React.SetStateAction<LessonForm>>;
  setIsCreateModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsManualStudentModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setManualStudentError: React.Dispatch<React.SetStateAction<string | null>>;
  submitting: boolean;
}

export const CreateLessonModal: React.FC<CreateLessonModalProps> = ({
  classes,
  formData,
  formDateCls,
  formError,
  handleCreateSubmit,
  isCreateModalOpen,
  setFormData,
  setIsCreateModalOpen,
  setIsManualStudentModalOpen,
  setManualStudentError,
  submitting,
}) => {
  return (
    <Modal
      isOpen={isCreateModalOpen}
      onClose={() => setIsCreateModalOpen(false)}
      title="Tạo Buổi Học Mới"
      icon={
        <div className="p-2 bg-blue-50 dark:bg-blue-950/60 text-blue-600 rounded-xl">
          <Plus className="w-5 h-5" />
        </div>
      }
      maxWidth="xl"
      onSubmit={handleCreateSubmit}
      footer={
        <>
          <button
            type="button"
            onClick={() => setIsCreateModalOpen(false)}
            className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 rounded-xl text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white shadow-sm disabled:opacity-50 transition-colors"
          >
            {submitting ? 'Đang tạo...' : 'Tạo Buổi Học'}
          </button>
        </>
      }
    >
      {formError && (
        <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/50 rounded-xl text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Lớp Học / Học Sinh <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setManualStudentError(null);
                      setIsManualStudentModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 hover:underline cursor-pointer"
                    aria-label="Thêm học sinh thủ công"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    + Thêm học sinh thủ công
                  </button>
                </div>

                {classes.length === 0 ? (
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-400 text-center space-y-2">
                    <p>Chưa có học sinh hoặc lớp học nào?</p>
                    <button
                      type="button"
                      onClick={() => {
                        setManualStudentError(null);
                        setIsManualStudentModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold shadow-xs transition-colors"
                      aria-label="Thêm học sinh thủ công"
                    >
                      <UserPlus className="w-4 h-4" />
                      Thêm học sinh thủ công
                    </button>
                  </div>
                ) : (
                  <>
                    <select
                      value={formData.classId}
                      onChange={(e) => setFormData({ ...formData, classId: e.target.value })}
                      required
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.subject || 'Tổng hợp'})
                        </option>
                      ))}
                    </select>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Chưa tìm thấy học sinh phù hợp?</span>
                      <button
                        type="button"
                        onClick={() => {
                          setManualStudentError(null);
                          setIsManualStudentModalOpen(true);
                        }}
                        className="text-sky-600 dark:text-sky-400 font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer"
                        aria-label="Thêm học sinh thủ công"
                      >
                        <UserPlus className="w-3 h-3" />
                        + Thêm học sinh thủ công
                      </button>
                    </div>
                  </>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tên Buổi Học
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  aria-label="Tên Buổi Học"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Ngày Học <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    required
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Giờ Bắt Đầu <span className="text-red-500">*</span>
                  </label>
                  <TimePicker24h
                    value={formData.startTime}
                    onChange={(val) => setFormData({ ...formData, startTime: val })}
                    placeholder="18:00"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Giờ Kết Thúc <span className="text-red-500">*</span>
                  </label>
                  <TimePicker24h
                    value={formData.endTime}
                    onChange={(val) => setFormData({ ...formData, endTime: val })}
                    placeholder="19:30"
                    startTimeReference={formData.startTime}
                    required
                  />
                </div>
              </div>

              {/* Special Day / Holiday / Weekend / Makeup Warning Banner */}
              {formDateCls.warningText && (
                <div
                  className={`p-3 rounded-xl text-xs flex items-start gap-2.5 shadow-2xs border ${
                    formDateCls.isMakeupWorkingDay
                      ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/60 text-sky-800 dark:text-sky-200'
                      : formDateCls.isPublicHoliday
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
                      : formDateCls.isSpecialDay && !formDateCls.isHoliday
                      ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-200/80 dark:border-indigo-800/60 text-indigo-900 dark:text-indigo-200'
                      : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  <AlertCircle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      formDateCls.isMakeupWorkingDay
                        ? 'text-sky-600 dark:text-sky-400'
                        : formDateCls.isPublicHoliday
                        ? 'text-rose-600 dark:text-rose-400'
                        : formDateCls.isSpecialDay && !formDateCls.isHoliday
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  />
                  <div className="space-y-0.5">
                    <p className="font-semibold">{formDateCls.warningText}</p>
                    <p className="text-[11px] opacity-80">
                      {formDateCls.isMakeupWorkingDay
                        ? 'Lịch làm việc bù chính thức - Buổi học vẫn diễn ra bình thường.'
                        : formDateCls.isPublicHoliday
                        ? 'Thông báo ngày nghỉ lễ - Bạn vẫn có toàn quyền tạo buổi học bình thường nếu có nhu cầu dạy.'
                        : formDateCls.isSpecialDay && !formDateCls.isHoliday
                        ? 'Thông tin ngày kỷ niệm - Buổi học vẫn diễn ra bình thường theo lịch.'
                        : 'Thông báo ngày cuối tuần - Bạn vẫn có toàn quyền tạo buổi học bình thường.'}
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Học Phí / Buổi (VNĐ)
                </label>
                <input
                  type="number"
                  min="0"
                  step="5000"
                  value={formData.feePerLesson}
                  onChange={(e) => setFormData({ ...formData, feePerLesson: Number(e.target.value) })}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {/* Recurring Schedule Checkbox */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.isRecurring}
                    onChange={(e) => setFormData({ ...formData, isRecurring: e.target.checked })}
                    className="w-4 h-4 text-blue-600 rounded-md focus:ring-blue-500"
                  />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Repeat className="w-3.5 h-3.5 text-blue-500" />
                    Lặp lại hàng tuần theo thứ
                  </span>
                </label>

                {formData.isRecurring && (
                  <div className="space-y-3 pt-2 border-t border-slate-200/60 dark:border-slate-700">
                    <div className="flex flex-wrap gap-2">
                      {[
                        { val: 1, label: 'Thứ 2' },
                        { val: 2, label: 'Thứ 3' },
                        { val: 3, label: 'Thứ 4' },
                        { val: 4, label: 'Thứ 5' },
                        { val: 5, label: 'Thứ 6' },
                        { val: 6, label: 'Thứ 7' },
                        { val: 0, label: 'Chủ Nhật' },
                      ].map((d) => {
                        const isChecked = formData.recurringDays.includes(d.val);
                        return (
                          <button
                            key={d.val}
                            type="button"
                            onClick={() => {
                              const newDays = isChecked
                                ? formData.recurringDays.filter((x) => x !== d.val)
                                : [...formData.recurringDays, d.val];
                              setFormData({ ...formData, recurringDays: newDays });
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                              isChecked
                                ? 'bg-blue-600 text-white'
                                : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600'
                            }`}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Lặp lại đến ngày
                      </label>
                      <input
                        type="date"
                        value={formData.recurringEndDate}
                        onChange={(e) => setFormData({ ...formData, recurringEndDate: e.target.value })}
                        className="w-full bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

      </div>
    </Modal>
  );
};
