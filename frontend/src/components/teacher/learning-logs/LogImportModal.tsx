import React from 'react';
import { Modal } from '../../common/Modal';
import { FileSpreadsheet } from 'lucide-react';

interface LogImportModalProps {
  handleImportExcel: (e: React.FormEvent) => Promise<void>;
  importFile: File | null;
  importResult: { successCount: number; errors: string[]; } | null;
  importing: boolean;
  isImportModalOpen: boolean;
  setImportFile: React.Dispatch<React.SetStateAction<File | null>>;
  setIsImportModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export const LogImportModal: React.FC<LogImportModalProps> = ({
  handleImportExcel,
  importFile,
  importResult,
  importing,
  isImportModalOpen,
  setImportFile,
  setIsImportModalOpen,
}) => {
  return (
    <Modal
      isOpen={isImportModalOpen}
      onClose={() => setIsImportModalOpen(false)}
      title="Nhập Nhật Ký Từ Excel"
      icon={
        <div className="p-2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 rounded-xl">
          <FileSpreadsheet className="w-5 h-5" />
        </div>
      }
      maxWidth="md"
      onSubmit={handleImportExcel}
      footer={
        <>
          <button
            type="button"
            onClick={() => setIsImportModalOpen(false)}
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Đóng
          </button>
          <button
            type="submit"
            disabled={!importFile || importing}
            className="px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 transition-colors shadow-sm"
          >
            {importing ? 'Đang xử lý...' : 'Tải lên & Nhập'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl p-6 text-center">
          <input
            type="file"
            accept=".xlsx"
            onChange={(e) => setImportFile(e.target.files?.[0] || null)}
            className="hidden"
            id="excel-file-input"
          />
          <label htmlFor="excel-file-input" className="cursor-pointer block">
            <FileSpreadsheet className="w-8 h-8 text-indigo-500 mx-auto mb-2" />
            <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              {importFile ? importFile.name : 'Chọn file Excel (.xlsx)'}
            </span>
            <p className="text-[11px] text-slate-400 mt-1">
              Dùng file đã xuất từ hệ thống, hoặc file có cột: Email, Ngày học, Nội dung, BTVN, Ý thức, Nhận xét
            </p>
          </label>
        </div>

        {importResult && (
          <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl text-xs space-y-1">
            <div className="text-emerald-600 font-bold">
              ✓ Đã nhập thành công: {importResult.successCount} bản ghi
            </div>
            {importResult.errors.length > 0 && (
              <div className="text-red-500 text-[11px]">
                {importResult.errors.map((err, i) => (
                  <div key={i}>• {err}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
