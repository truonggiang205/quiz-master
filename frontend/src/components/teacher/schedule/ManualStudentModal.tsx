import React from 'react';
import { Modal } from '../../common/Modal';
import { AlertCircle, UserPlus } from 'lucide-react';

interface ManualStudentModalProps {
  handleCreateManualStudentSubmit: (e: React.FormEvent) => Promise<void>;
  isManualStudentModalOpen: boolean;
  manualStudentError: string | null;
  manualStudentForm: { fullName: string; phone: string; email: string; note: string; };
  setIsManualStudentModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setManualStudentForm: React.Dispatch<React.SetStateAction<{ fullName: string; phone: string; email: string; note: string; }>>;
  submittingManualStudent: boolean;
}

export const ManualStudentModal: React.FC<ManualStudentModalProps> = ({
  handleCreateManualStudentSubmit,
  isManualStudentModalOpen,
  manualStudentError,
  manualStudentForm,
  setIsManualStudentModalOpen,
  setManualStudentForm,
  submittingManualStudent,
}) => {
  return (
    <Modal
      isOpen={isManualStudentModalOpen}
      onClose={() => setIsManualStudentModalOpen(false)}
      title="Thêm học sinh thủ công"
      icon={
        <div className="p-2 bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 rounded-xl">
          <UserPlus className="w-5 h-5" />
        </div>
      }
      maxWidth="lg"
      onSubmit={handleCreateManualStudentSubmit}
      footer={
        <>
          <button
            type="button"
            onClick={() => setIsManualStudentModalOpen(false)}
            className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submittingManualStudent || !manualStudentForm.fullName.trim()}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-50 transition-colors shadow-sm"
            aria-label="Thêm học sinh thủ công"
          >
            {submittingManualStudent ? 'Đang tạo...' : 'Thêm học sinh thủ công'}
          </button>
        </>
      }
    >
      {manualStudentError && (
        <div className="p-3 mb-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/50 rounded-xl text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{manualStudentError}</span>
        </div>
      )}

      <div className="space-y-4">
        <div className="bg-amber-50 dark:bg-amber-950/30 p-3.5 rounded-xl border border-amber-200 dark:border-amber-800/40 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
          Học sinh này chưa có tài khoản trên hệ thống. Bạn vẫn có thể tạo lịch dạy, theo dõi học phí, nhật ký học tập và điểm số cho học sinh này.
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Họ và tên học sinh <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            required
            autoFocus
            value={manualStudentForm.fullName}
            onChange={(e) => setManualStudentForm({ ...manualStudentForm, fullName: e.target.value })}
            aria-label="Họ và tên học sinh"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Số điện thoại
            </label>
            <input
              type="tel"
              value={manualStudentForm.phone}
              onChange={(e) => setManualStudentForm({ ...manualStudentForm, phone: e.target.value })}
              aria-label="Số điện thoại"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Email
            </label>
            <input
              type="email"
              value={manualStudentForm.email}
              onChange={(e) => setManualStudentForm({ ...manualStudentForm, email: e.target.value })}
              aria-label="Email"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Ghi chú
          </label>
          <textarea
            rows={2}
            value={manualStudentForm.note}
            onChange={(e) => setManualStudentForm({ ...manualStudentForm, note: e.target.value })}
            aria-label="Ghi chú"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none focus:ring-2 focus:ring-sky-500 resize-none"
          />
        </div>
      </div>
    </Modal>
  );
};
