import React from 'react';
import Latex from 'react-latex-next';
import { Modal } from '../../common/Modal';
import { Question } from '../../../types/question';

interface BankImportModalProps {
  bankQuestions: Question[];
  handleImportBankQuestions: () => Promise<void>;
  isLoadingBank: boolean;
  selectedBankQIds: string[];
  setSelectedBankQIds: React.Dispatch<React.SetStateAction<string[]>>;
  setShowBankModal: React.Dispatch<React.SetStateAction<boolean>>;
  showBankModal: boolean;
}

export const BankImportModal: React.FC<BankImportModalProps> = ({
  bankQuestions,
  handleImportBankQuestions,
  isLoadingBank,
  selectedBankQIds,
  setSelectedBankQIds,
  setShowBankModal,
  showBankModal,
}) => {
  return (
    <Modal
      isOpen={showBankModal}
      onClose={() => setShowBankModal(false)}
      maxWidth="3xl"
      title="Ngân hàng câu hỏi của tôi"
      description="Chọn các câu hỏi từ ngân hàng để thêm vào bài thi"
      footer={
        <div className="flex justify-end gap-3 w-full">
          <button
            type="button"
            onClick={() => setShowBankModal(false)}
            className="py-2.5 px-5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium transition-colors text-sm"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={selectedBankQIds.length === 0}
            onClick={handleImportBankQuestions}
            className="py-2.5 px-5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl font-medium transition-colors disabled:opacity-50 text-sm shadow-sm"
          >
            Nhập {selectedBankQIds.length > 0 ? `(${selectedBankQIds.length})` : ''} câu hỏi
          </button>
        </div>
      }
    >
      {isLoadingBank ? (
        <div className="flex justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-sky-600"></div>
        </div>
      ) : bankQuestions.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-slate-500 dark:text-slate-400">Ngân hàng câu hỏi của bạn đang trống.</p>
          <p className="text-xs text-slate-400 mt-2">Hãy lưu các câu hỏi hay vào ngân hàng để sử dụng lại sau này.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {bankQuestions.map((q, idx) => (
            <label key={q.id} className={`flex items-start gap-3 p-4 rounded-2xl border cursor-pointer transition-colors ${selectedBankQIds.includes(q.id) ? 'bg-sky-50/50 border-sky-200 dark:bg-sky-900/20 dark:border-sky-800' : 'bg-slate-50 border-slate-200 hover:bg-white dark:bg-slate-800 dark:border-slate-700'}`}>
              <input 
                type="checkbox"
                checked={selectedBankQIds.includes(q.id)}
                onChange={(e) => {
                  if (e.target.checked) setSelectedBankQIds([...selectedBankQIds, q.id]);
                  else setSelectedBankQIds(selectedBankQIds.filter(id => id !== q.id));
                }}
                className="mt-1 rounded text-sky-600 focus:ring-sky-400"
              />
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Câu {idx + 1}: <Latex>{q.content}</Latex></p>
                <p className="text-xs text-slate-500 mt-1">Loại: {q.type === 'SINGLE_CHOICE' ? 'Một đáp án' : q.type === 'MULTIPLE_CHOICE' ? 'Nhiều đáp án' : q.type === 'TRUE_FALSE' ? 'Đúng/Sai' : q.type === 'MULTIPLE_TRUE_FALSE' ? 'Đúng/Sai nhiều nhận định' : 'Tự luận'} • Điểm: {q.score}</p>
              </div>
            </label>
          ))}
        </div>
      )}
    </Modal>
  );
};
