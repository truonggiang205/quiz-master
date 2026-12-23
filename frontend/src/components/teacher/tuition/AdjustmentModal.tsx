import React from 'react';
import { Modal } from '../../common/Modal';
import { AlertCircle, Loader2, Minus, Plus } from 'lucide-react';
import { UserAvatar } from '../../common/UserAvatar';
import { TuitionRow } from '../../../types/teaching';
import type { AdjustmentForm } from './types';

interface AdjustmentModalProps {
  adjustmentForm: AdjustmentForm;
  formError: string | null;
  groupedTuition: { classId: string; className: string; rows: TuitionRow[]; }[];
  handleSubmitAdjustment: (e: React.FormEvent) => Promise<void>;
  isAdjustmentModalOpen: boolean;
  setAdjustmentForm: React.Dispatch<React.SetStateAction<AdjustmentForm>>;
  setIsAdjustmentModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  submitting: boolean;
  tuitionList: TuitionRow[];
}

export const AdjustmentModal: React.FC<AdjustmentModalProps> = ({
  adjustmentForm,
  formError,
  groupedTuition,
  handleSubmitAdjustment,
  isAdjustmentModalOpen,
  setAdjustmentForm,
  setIsAdjustmentModalOpen,
  submitting,
  tuitionList,
}) => {
  return (
    <Modal
      isOpen={isAdjustmentModalOpen}
      onClose={() => setIsAdjustmentModalOpen(false)}
      title={adjustmentForm.type === 'SURCHARGE' ? 'Thêm Phụ Thu Học Phí' : 'Giảm Trừ Học Phí'}
      maxWidth="lg"
      onSubmit={handleSubmitAdjustment}
      footer={
        <div className="flex items-center justify-between w-full">
          <button
            type="button"
            onClick={() => setIsAdjustmentModalOpen(false)}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className={`px-5 py-2 rounded-xl text-xs font-semibold text-white transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed ${
              adjustmentForm.type === 'SURCHARGE'
                ? 'bg-[#4F46E5] hover:bg-[#4338CA]'
                : 'bg-[#DC2626] hover:bg-[#B91C1C]'
            }`}
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {submitting ? 'Đang lưu...' : 'Lưu Khoản Điều Chỉnh'}
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {formError && (
          <div className="p-3 bg-red-50 text-red-600 rounded-xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Type Selector */}
        <div>
          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Loại điều chỉnh
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAdjustmentForm({ ...adjustmentForm, type: 'SURCHARGE' })}
              className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors ${
                adjustmentForm.type === 'SURCHARGE'
                  ? 'bg-[#4F46E5] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>Phụ thu</span>
            </button>
            <button
              type="button"
              onClick={() => setAdjustmentForm({ ...adjustmentForm, type: 'DISCOUNT' })}
              className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors ${
                adjustmentForm.type === 'DISCOUNT'
                  ? 'bg-[#DC2626] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Minus className="w-4 h-4" />
              <span>Giảm học phí</span>
            </button>
          </div>
        </div>

        {/* Amount Input */}
        <div>
          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            {adjustmentForm.type === 'SURCHARGE' ? 'Mức phụ thu (VNĐ) *' : 'Mức giảm (VNĐ) *'}
          </label>
          <input
            type="number"
            min="1000"
            step="5000"
            value={adjustmentForm.amount}
            onChange={(e) => setAdjustmentForm({ ...adjustmentForm, amount: Number(e.target.value) })}
            required
            className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
        </div>

        {/* Reason Input */}
        <div>
          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Khoản điều chỉnh / Lý do *
          </label>
          <input
            type="text"
            value={adjustmentForm.reason}
            onChange={(e) => setAdjustmentForm({ ...adjustmentForm, reason: e.target.value })}
            aria-label="Khoản điều chỉnh hoặc lý do"
            required
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
        </div>

        {/* Applied Students Checklist */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="font-bold text-slate-700 dark:text-slate-300">
              Học sinh áp dụng ({adjustmentForm.selectedTuitionIds.length}/{tuitionList.length})
            </label>
            <button
              type="button"
              onClick={() => {
                const allSelected = adjustmentForm.selectedTuitionIds.length === tuitionList.length;
                setAdjustmentForm({
                  ...adjustmentForm,
                  selectedTuitionIds: allSelected ? [] : tuitionList.map((r) => r.id),
                });
              }}
              className="text-xs text-indigo-600 dark:text-indigo-400 font-bold hover:underline"
            >
              {adjustmentForm.selectedTuitionIds.length === tuitionList.length
                ? 'Bỏ chọn tất cả'
                : 'Chọn tất cả'}
            </button>
          </div>

          <div className="max-h-48 overflow-y-auto space-y-1.5 bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-700">
            {groupedTuition.map((g) => (
              <div key={g.classId} className="space-y-1">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                  {g.className}
                </div>
                {g.rows.map((row) => {
                  const isChecked = adjustmentForm.selectedTuitionIds.includes(row.id);
                  return (
                    <label
                      key={row.id}
                      className="flex items-center justify-between p-1.5 rounded-xl hover:bg-white dark:hover:bg-slate-800 cursor-pointer text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...adjustmentForm.selectedTuitionIds, row.id]
                              : adjustmentForm.selectedTuitionIds.filter((id) => id !== row.id);
                            setAdjustmentForm({ ...adjustmentForm, selectedTuitionIds: next });
                          }}
                          className="rounded text-indigo-600 focus:ring-indigo-500"
                        />
                        <UserAvatar
                          user={{
                            name: row.studentName,
                            avatar: row.studentAvatar,
                          }}
                          name={row.studentName}
                          size="xs"
                        />
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {row.studentName}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 font-semibold">
                        {row.totalAmount.toLocaleString()} đ
                      </span>
                    </label>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
};
