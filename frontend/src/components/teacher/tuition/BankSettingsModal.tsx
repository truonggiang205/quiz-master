import React from 'react';
import { Modal } from '../../common/Modal';
import { TeacherBankInfo } from '../../../types/teaching';

const POPULAR_BANKS = [
  { code: 'MB', name: 'MBBank (Quân Đội)' },
  { code: 'VCB', name: 'Vietcombank' },
  { code: 'TCB', name: 'Techcombank' },
  { code: 'VPB', name: 'VPBank' },
  { code: 'ACB', name: 'ACB' },
  { code: 'BIDV', name: 'BIDV' },
  { code: 'ICB', name: 'VietinBank' },
  { code: 'TPB', name: 'TPBank' },
  { code: 'STB', name: 'Sacombank' },
  { code: 'VIB', name: 'VIB' },
  { code: 'TIMO', name: 'Timo' },
];

interface BankSettingsModalProps {
  bankInfo: TeacherBankInfo;
  handleSaveBankInfo: (info: TeacherBankInfo) => void;
  isBankSetupOpen: boolean;
  setIsBankSetupOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export const BankSettingsModal: React.FC<BankSettingsModalProps> = ({
  bankInfo,
  handleSaveBankInfo,
  isBankSetupOpen,
  setIsBankSetupOpen,
}) => {
  return (
    <Modal
      isOpen={isBankSetupOpen}
      onClose={() => setIsBankSetupOpen(false)}
      title="Cài Đặt Tài Khoản Nhận Học Phí (VietQR)"
      maxWidth="md"
      footer={null}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const formData = new FormData(e.currentTarget);
          const bankCode = String(formData.get('bankCode'));
          const bankObj = POPULAR_BANKS.find((b) => b.code === bankCode);
          handleSaveBankInfo({
            bankCode,
            bankName: bankObj?.name || bankCode,
            accountNumber: String(formData.get('accountNumber')).trim(),
            accountHolder: String(formData.get('accountHolder')).trim().toUpperCase(),
          });
        }}
        className="space-y-4 text-xs"
      >
        <div>
          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
            Ngân hàng
          </label>
          <select
            name="bankCode"
            defaultValue={bankInfo.bankCode}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          >
            {POPULAR_BANKS.map((b) => (
              <option key={b.code} value={b.code}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
            Số tài khoản (STK) *
          </label>
          <input
            type="text"
            name="accountNumber"
            defaultValue={bankInfo.accountNumber}
            required
            aria-label="Số tài khoản (STK)"
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-black text-indigo-700 dark:text-indigo-400 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
            Tên chủ tài khoản (in hoa không dấu) *
          </label>
          <input
            type="text"
            name="accountHolder"
            defaultValue={bankInfo.accountHolder}
            required
            aria-label="Tên chủ tài khoản"
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold uppercase focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
        </div>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setIsBankSetupOpen(false)}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            Đóng
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs"
          >
            Lưu Thông Tin
          </button>
        </div>
      </form>
    </Modal>
  );
};
