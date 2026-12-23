import React from 'react';
import { Modal } from '../../common/Modal';
import { AlertCircle, Loader2 } from 'lucide-react';
import { PaymentMethod, TuitionRow } from '../../../types/teaching';
import { UserAvatar } from '../../common/UserAvatar';

interface BulkPaymentModalProps {
  bulkPaymentDate: string;
  bulkPaymentMethod: PaymentMethod;
  bulkPaymentNote: string;
  bulkPaymentSelectedIds: string[];
  formError: string | null;
  handleSubmitBulkPayment: (e: React.FormEvent) => Promise<void>;
  isBulkPaymentModalOpen: boolean;
  isClassOneOnOne: (className?: string, classId?: string) => boolean;
  setBulkPaymentDate: React.Dispatch<React.SetStateAction<string>>;
  setBulkPaymentMethod: React.Dispatch<React.SetStateAction<PaymentMethod>>;
  setBulkPaymentNote: React.Dispatch<React.SetStateAction<string>>;
  setBulkPaymentSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  setIsBulkPaymentModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  submitting: boolean;
  tuitionList: TuitionRow[];
}

export const BulkPaymentModal: React.FC<BulkPaymentModalProps> = ({
  bulkPaymentDate,
  bulkPaymentMethod,
  bulkPaymentNote,
  bulkPaymentSelectedIds,
  formError,
  handleSubmitBulkPayment,
  isBulkPaymentModalOpen,
  isClassOneOnOne,
  setBulkPaymentDate,
  setBulkPaymentMethod,
  setBulkPaymentNote,
  setBulkPaymentSelectedIds,
  setIsBulkPaymentModalOpen,
  submitting,
  tuitionList,
}) => {
  return (
    <Modal
      isOpen={isBulkPaymentModalOpen}
      onClose={() => setIsBulkPaymentModalOpen(false)}
      title="Thanh Toán Học Phí Hàng Loạt"
      maxWidth="md"
      onSubmit={handleSubmitBulkPayment}
      footer={
        <div className="flex items-center justify-between w-full">
          <button
            type="button"
            onClick={() => setIsBulkPaymentModalOpen(false)}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[#059669] hover:bg-[#047857] transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {submitting ? 'Đang lưu...' : 'Xác Nhận Thu Tiền'}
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

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Ngày nộp
            </label>
            <input
              type="date"
              value={bulkPaymentDate}
              onChange={(e) => setBulkPaymentDate(e.target.value)}
              required
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Hình thức
            </label>
            <select
              value={bulkPaymentMethod}
              onChange={(e) => setBulkPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            >
              <option value="BANK_TRANSFER">Chuyển khoản</option>
              <option value="CASH">Tiền mặt</option>
              <option value="MOMO">Ví MoMo</option>
              <option value="OTHER">Khác</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
            Ghi chú chung
          </label>
          <input
            type="text"
            value={bulkPaymentNote}
            onChange={(e) => setBulkPaymentNote(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          />
        </div>

        {/* Student selection */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-300">
              Học sinh cần thu ({bulkPaymentSelectedIds.length})
            </label>
            <button
              type="button"
              onClick={() => {
                const unpaid = tuitionList.filter((r) => r.remainingAmount > 0);
                const allUnpaidSelected = bulkPaymentSelectedIds.length === unpaid.length;
                setBulkPaymentSelectedIds(allUnpaidSelected ? [] : unpaid.map((r) => r.id));
              }}
              className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline"
            >
              Chọn tất cả
            </button>
          </div>

          <div className="max-h-48 overflow-y-auto space-y-1 bg-slate-50 dark:bg-slate-800/50 p-2 rounded-2xl border border-slate-200 dark:border-slate-700">
            {tuitionList
              .filter((r) => r.remainingAmount > 0)
              .map((row) => {
                const isChecked = bulkPaymentSelectedIds.includes(row.id);
                return (
                  <label
                    key={row.id}
                    className="flex items-center justify-between p-2 rounded-xl hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...bulkPaymentSelectedIds, row.id]
                            : bulkPaymentSelectedIds.filter((id) => id !== row.id);
                          setBulkPaymentSelectedIds(next);
                        }}
                        className="rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      <UserAvatar
                        user={{
                          name: row.studentName,
                          avatar: row.studentAvatar,
                        }}
                        name={row.studentName}
                        size="xs"
                      />
                      <div>
                        <div className="font-bold text-slate-800 dark:text-slate-200">
                          {row.studentName}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {isClassOneOnOne(row.className, row.classId) ? 'Kèm 1-1' : 'Lớp học chung'}
                        </div>
                      </div>
                    </div>
                    <span className="font-bold text-rose-600 dark:text-rose-400">
                      {row.remainingAmount.toLocaleString()} đ
                    </span>
                  </label>
                );
              })}
          </div>
        </div>
      </div>
    </Modal>
  );
};
