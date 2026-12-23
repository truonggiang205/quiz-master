import React from 'react';
import { Modal } from '../../common/Modal';
import { Download, Image as ImageIcon } from 'lucide-react';
import type { RosterStudent } from './types';

interface LogImagePreviewModalProps {
  activeStudent: RosterStudent | null;
  handleDownloadImage: () => void;
  imagePreviewUrl: string | null;
  isImagePreviewOpen: boolean;
  setIsImagePreviewOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export const LogImagePreviewModal: React.FC<LogImagePreviewModalProps> = ({
  activeStudent,
  handleDownloadImage,
  imagePreviewUrl,
  isImagePreviewOpen,
  setIsImagePreviewOpen,
}) => {
  return (
    <Modal
      isOpen={isImagePreviewOpen}
      onClose={() => setIsImagePreviewOpen(false)}
      title="Xem Trước Ảnh Nhật Ký Học Tập"
      icon={
        <div className="p-2 bg-blue-50 dark:bg-blue-950/60 text-blue-600 rounded-xl">
          <ImageIcon className="w-5 h-5" />
        </div>
      }
      maxWidth="4xl"
      footer={
        <>
          <button
            type="button"
            onClick={() => setIsImagePreviewOpen(false)}
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleDownloadImage}
            className="px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm flex items-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Tải ảnh PNG</span>
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Ảnh chụp nhật ký học tập chất lượng cao (2x) phản ánh chính xác bản in/tải về để gửi phụ huynh qua Zalo / Facebook:
        </p>
        <div className="max-h-[70vh] overflow-y-auto overflow-x-hidden border border-slate-200 dark:border-slate-800 rounded-2xl p-3 bg-slate-100/80 dark:bg-slate-950 flex justify-center items-start">
          {imagePreviewUrl ? (
            <img
              src={imagePreviewUrl}
              alt={`Nhật ký học tập - ${activeStudent?.name || ''}`}
              className="w-full max-w-[1080px] h-auto rounded-xl shadow-lg border border-slate-200/80 dark:border-slate-800 object-contain"
            />
          ) : (
            <div className="py-16 text-slate-400 text-xs">Đang tải ảnh...</div>
          )}
        </div>
      </div>
    </Modal>
  );
};
