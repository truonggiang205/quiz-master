import React from 'react';
import { Modal } from '../../common/Modal';
import { UserAvatar } from '../../common/UserAvatar';
import { AlertCircle, CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import { TuitionDetail, TuitionRow } from '../../../types/teaching';

interface TuitionHistoryModalProps {
  handleDeleteAdjustment: (adjustmentId: string) => Promise<void>;
  handleOpenPayment: (row: TuitionRow) => Promise<void>;
  isDetailModalOpen: boolean;
  selectedTuition: TuitionDetail | null;
  setIsDetailModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export const TuitionHistoryModal: React.FC<TuitionHistoryModalProps> = ({
  handleDeleteAdjustment,
  handleOpenPayment,
  isDetailModalOpen,
  selectedTuition,
  setIsDetailModalOpen,
}) => {
  return (
    <Modal
      isOpen={isDetailModalOpen && !!selectedTuition}
      onClose={() => setIsDetailModalOpen(false)}
      title="Lịch Sử Học Phí & Sổ Cái"
      maxWidth="lg"
      footer={
        <button
          type="button"
          onClick={() => setIsDetailModalOpen(false)}
          className="px-5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition-colors"
        >
          Đóng
        </button>
      }
    >
      {selectedTuition && (
        <div className="space-y-5 text-xs">
          {/* Student card info */}
          <div className="p-4 bg-slate-50 dark:bg-slate-800/80 rounded-2xl space-y-1.5 border border-slate-100 dark:border-slate-700/80">
            <div className="flex items-center justify-between">
              <span className="text-slate-400 font-medium">Học sinh:</span>
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                <UserAvatar
                  user={selectedTuition.student}
                  name={selectedTuition.student?.name}
                  size="xs"
                />
                <span>{selectedTuition.student?.name}</span>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400 font-medium">Lớp:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {selectedTuition.class?.name}
              </span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-slate-700">
              <span className="text-slate-500">Tổng học phí:</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {Number(selectedTuition.totalAmount).toLocaleString()} đ
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Đã xác nhận thu:</span>
              <span className="font-bold text-[#047857] dark:text-emerald-400">
                {Number(selectedTuition.paidAmount).toLocaleString()} đ
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Còn lại:</span>
              <span className="font-bold text-[#BE123C] dark:text-rose-400">
                {Number(selectedTuition.remainingAmount).toLocaleString()} đ
              </span>
            </div>
          </div>

          {/* Payments List */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px]">
                Lịch sử thanh toán ({selectedTuition.payments?.length || 0})
              </h4>
              {Number(selectedTuition.remainingAmount) > 0 && (
                <button
                  onClick={() => {
                    setIsDetailModalOpen(false);
                    handleOpenPayment({
                      id: selectedTuition.id,
                      studentId: selectedTuition.studentId,
                      studentName: selectedTuition.student?.name || (selectedTuition.student as any)?.fullName || 'Học sinh',
                      studentEmail: selectedTuition.student?.email || '',
                      studentAvatar: selectedTuition.student?.avatar,
                      classId: selectedTuition.classId,
                      className: selectedTuition.class?.name || '',
                      month: selectedTuition.month,
                      lessonCount: 0,
                      totalHours: 0,
                      baseAmount: Number(selectedTuition.baseAmount),
                      surcharge: Number(selectedTuition.surcharge),
                      discount: Number(selectedTuition.discount),
                      totalAmount: Number(selectedTuition.totalAmount),
                      paidAmount: Number(selectedTuition.paidAmount),
                      remainingAmount: Number(selectedTuition.remainingAmount),
                      status: selectedTuition.status,
                      adjustmentsCount: 0,
                      paymentsCount: 0,
                    });
                  }}
                  className="text-[#059669] dark:text-emerald-400 font-semibold hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thu thêm tiền</span>
                </button>
              )}
            </div>

            {selectedTuition.payments?.length === 0 ? (
              <p className="text-slate-400 italic">Chưa có giao dịch thanh toán nào</p>
            ) : (
              <div className="space-y-2">
                {selectedTuition.payments?.map((pay) => (
                  <div
                    key={pay.id}
                    className={`p-3 border rounded-2xl flex items-center justify-between ${
                      (pay as any).status === 'REFUNDED'
                        ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200/80 dark:border-rose-900/30'
                        : (pay as any).status === 'VOIDED'
                        ? 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/60 opacity-60'
                        : 'bg-[#ECFDF5] dark:bg-emerald-950/20 border-[#A7F3D0] dark:border-emerald-900/30'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-black text-sm ${
                            (pay as any).status === 'REFUNDED'
                              ? 'text-[#BE123C] dark:text-rose-400'
                              : (pay as any).status === 'VOIDED'
                              ? 'text-slate-400 dark:text-slate-500 line-through'
                              : 'text-[#047857] dark:text-emerald-400'
                          }`}
                        >
                          {(pay as any).status === 'REFUNDED' ? '-' : '+'}
                          {Number(pay.amount).toLocaleString()} đ
                        </span>
                        {(pay as any).status && (pay as any).status !== 'COMPLETED' && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {(pay as any).status === 'REFUNDED' ? 'Đã hoàn trả' : 'Đã hủy (Void)'}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {pay.paymentDate} • {pay.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : pay.paymentMethod === 'CASH' ? 'Tiền mặt' : pay.paymentMethod}
                      </div>
                      {pay.note && (
                        <div className="text-[11px] text-slate-500 italic mt-0.5">{pay.note}</div>
                      )}
                    </div>
                    {(pay as any).status === 'REFUNDED' ? (
                      <AlertCircle className="w-5 h-5 text-rose-500" />
                    ) : (pay as any).status === 'VOIDED' ? (
                      <X className="w-5 h-5 text-slate-400" />
                    ) : (
                      <CheckCircle2 className="w-5 h-5 text-[#059669]" />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Adjustments List */}
          <div>
            <h4 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px] mb-2">
              Các khoản điều chỉnh ({selectedTuition.adjustments?.length || 0})
            </h4>
            {selectedTuition.adjustments?.length === 0 ? (
              <p className="text-slate-400 italic">Không có phụ thu hay giảm trừ nào</p>
            ) : (
              <div className="space-y-2">
                {selectedTuition.adjustments?.map((adj) => (
                  <div
                    key={adj.id}
                    className={`p-3 rounded-2xl border flex items-center justify-between ${
                      adj.type === 'SURCHARGE'
                        ? 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-100 dark:border-indigo-900/30'
                        : 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-100 dark:border-rose-900/30'
                    }`}
                  >
                    <div>
                      <span
                        className={`font-black text-sm ${
                          adj.type === 'SURCHARGE' ? 'text-indigo-600' : 'text-rose-600'
                        }`}
                      >
                        {adj.type === 'SURCHARGE' ? '+' : '-'}
                        {Number(adj.amount).toLocaleString()} đ
                      </span>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        {adj.reason}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">
                        {adj.type === 'SURCHARGE' ? 'Phụ thu' : 'Giảm trừ'}
                      </span>
                      <button
                        onClick={() => handleDeleteAdjustment(adj.id)}
                        className="p-1 hover:bg-rose-100 text-rose-500 rounded-lg transition-colors"
                        title="Xóa khoản điều chỉnh này"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};
