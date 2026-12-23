import React from 'react';
import { Modal } from '../../common/Modal';
import { AlertCircle, Loader2 } from 'lucide-react';
import { UserAvatar } from '../../common/UserAvatar';
import { PaymentMethod, TuitionDetail } from '../../../types/teaching';
import type { PaymentForm } from './types';

interface PaymentModalProps {
  formError: string | null;
  handleSubmitPayment: (e: React.FormEvent) => Promise<void>;
  isPaymentModalOpen: boolean;
  paymentForm: PaymentForm;
  selectedTuition: TuitionDetail | null;
  setIsPaymentModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPaymentForm: React.Dispatch<React.SetStateAction<PaymentForm>>;
  submitting: boolean;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  formError,
  handleSubmitPayment,
  isPaymentModalOpen,
  paymentForm,
  selectedTuition,
  setIsPaymentModalOpen,
  setPaymentForm,
  submitting,
}) => {
  return (
    <Modal
      isOpen={isPaymentModalOpen && !!selectedTuition}
      onClose={() => setIsPaymentModalOpen(false)}
      title="Ghi Nhận Thanh Toán"
      maxWidth="md"
      onSubmit={handleSubmitPayment}
      footer={
        <div className="flex items-center justify-between w-full">
          <button
            type="button"
            onClick={() => setIsPaymentModalOpen(false)}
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
            {submitting ? 'Đang lưu...' : 'Xác Nhận Nộp Tiền'}
          </button>
        </div>
      }
    >
      {selectedTuition && (
        <div className="space-y-4 text-xs">
          {formError && (
            <div className="p-3 bg-red-50 text-red-600 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-400 font-medium">Học sinh:</span>
              <div className="flex items-center gap-2">
                <UserAvatar
                  user={selectedTuition.student}
                  name={selectedTuition.student?.name}
                  size="xs"
                />
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {selectedTuition.student?.name}
                </span>
              </div>
            </div>
            <div>
              <span className="text-slate-400 font-medium">Lớp học:</span>{' '}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {selectedTuition.class?.name}
              </span>
            </div>
            <div>
              <span className="text-slate-400 font-medium">Số tiền còn lại:</span>{' '}
              <span className="font-black text-rose-600 dark:text-rose-400">
                {Number(selectedTuition.remainingAmount).toLocaleString()} đ
              </span>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Số tiền thanh toán (VNĐ) *
            </label>
            <input
              type="number"
              min="1000"
              max={Number(selectedTuition.remainingAmount) || undefined}
              value={paymentForm.amount}
              onChange={(e) => setPaymentForm({ ...paymentForm, amount: Number(e.target.value) })}
              required
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-black text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Ngày nộp
              </label>
              <input
                type="date"
                value={paymentForm.paymentDate}
                onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                required
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Hình thức
              </label>
              <select
                value={paymentForm.paymentMethod}
                onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value as PaymentMethod })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              >
                <option value="CASH">Tiền mặt</option>
                <option value="BANK_TRANSFER">Chuyển khoản</option>
                <option value="MOMO">Ví MoMo</option>
                <option value="OTHER">Khác</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Ghi chú
            </label>
            <input
              type="text"
              value={paymentForm.note}
              onChange={(e) => setPaymentForm({ ...paymentForm, note: e.target.value })}
              aria-label="Ghi chú thanh toán"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>
        </div>
      )}
    </Modal>
  );
};
