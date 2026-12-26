import React, { useMemo, useState } from 'react';
import { Copy } from 'lucide-react';
import { Modal } from '../common/Modal';
import { adminService } from '../../services/admin.service';
import { useUiStore } from '../../stores/ui.store';
import { generatePassword, parseUserList } from '../../utils/user-list.util';

type Status = 'WAITING' | 'CREATED' | 'FAILED' | 'UNKNOWN';

interface Account {
  name: string;
  email: string;
  password: string;
  status: Status;
  message?: string;
}

// Băm mật khẩu tốn CPU, mà máy chủ miễn phí rất chậm: gửi từng nhóm nhỏ để không quá thời gian chờ
const BATCH_SIZE = 5;
const MAX_ROWS = 300;

const STATUS_LABEL: Record<Status, string> = {
  WAITING: 'Chưa tạo',
  CREATED: 'Đã tạo',
  FAILED: 'Không tạo được',
  UNKNOWN: 'Chưa rõ, hãy thử lại',
};

const FIELD =
  'w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500';
const PRIMARY =
  'inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-sky-600 hover:bg-sky-700 text-white transition-colors disabled:opacity-50';
const SECONDARY =
  'px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50';

interface Props {
  onClose: () => void;
  onCreated: () => void;
}

export const BulkCreateUsersModal: React.FC<Props> = ({ onClose, onCreated }) => {
  const { addToast } = useUiStore();
  const [text, setText] = useState('');
  const [role, setRole] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  const rows = useMemo(() => parseUserList(text), [text]);
  const valid = rows.filter((row) => !row.error);
  const invalid = rows.filter((row) => row.error);
  const tooMany = valid.length > MAX_ROWS;

  const created = accounts?.filter((account) => account.status === 'CREATED') ?? [];
  const pending = accounts?.filter((account) => account.status === 'WAITING' || account.status === 'UNKNOWN') ?? [];

  const run = async (list: Account[]) => {
    const next = [...list];
    const queue = next.flatMap((account, index) => (account.status === 'WAITING' || account.status === 'UNKNOWN' ? [index] : []));
    setIsRunning(true);
    setAccounts([...next]);
    try {
      for (let start = 0; start < queue.length; start += BATCH_SIZE) {
        const batch = queue.slice(start, start + BATCH_SIZE);
        try {
          const results = await adminService.createUsers(
            batch.map((index) => ({ name: next[index].name, email: next[index].email, password: next[index].password, role })),
          );
          batch.forEach((index, i) => {
            const wasUnknown = next[index].status === 'UNKNOWN';
            next[index] = {
              ...next[index],
              status: results[i].created ? 'CREATED' : 'FAILED',
              message:
                wasUnknown && !results[i].created
                  ? 'Email đã có tài khoản, có thể vừa được tạo với mật khẩu này'
                  : results[i].message,
            };
          });
          setAccounts([...next]);
        } catch (err: any) {
          // Mất phản hồi không có nghĩa là chưa tạo, nên giữ lại mật khẩu đã gửi để không ai bị khóa ngoài
          batch.forEach((index) => {
            next[index] = { ...next[index], status: 'UNKNOWN' };
          });
          setAccounts([...next]);
          addToast({
            type: 'error',
            title: 'Bị gián đoạn khi đang tạo tài khoản',
            message: err?.response?.data?.message || 'Hãy bấm "Tạo tiếp" để thử lại các dòng còn lại.',
          });
          return;
        }
      }
    } finally {
      setIsRunning(false);
      onCreated();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRunning || accounts || valid.length === 0 || tooMany) return;
    void run(valid.map(({ name, email }) => ({ name, email, password: generatePassword(), status: 'WAITING' })));
  };

  const copyCreated = async () => {
    const lines = created.map((account) => [account.name, account.email, account.password].join('\t'));
    try {
      await navigator.clipboard.writeText([['Họ tên', 'Email', 'Mật khẩu'].join('\t'), ...lines].join('\n'));
      addToast({ type: 'success', title: `Đã sao chép ${created.length} tài khoản`, message: 'Dán vào Excel để lưu lại.' });
    } catch {
      addToast({ type: 'error', title: 'Trình duyệt không cho sao chép', message: 'Hãy bôi đen bảng rồi chép thủ công.' });
    }
  };

  const done = accounts ? accounts.length - pending.length : 0;

  return (
    <Modal
      isOpen
      onClose={() => !isRunning && onClose()}
      onSubmit={handleSubmit}
      title="Tạo tài khoản theo danh sách"
      maxWidth="2xl"
      // Mật khẩu chỉ hiện một lần, nên không để bấm trượt ra ngoài làm mất
      closeOnBackdropClick={!accounts}
      closeOnEsc={!accounts}
      showCloseButton={!isRunning}
      footer={
        accounts ? (
          <>
            <button type="button" onClick={onClose} disabled={isRunning} className={SECONDARY}>
              Đóng
            </button>
            {pending.length > 0 && !isRunning && (
              <button type="button" onClick={() => run(accounts)} className={SECONDARY}>
                Tạo tiếp {pending.length} tài khoản
              </button>
            )}
            <button type="button" onClick={copyCreated} disabled={isRunning || created.length === 0} className={PRIMARY}>
              <Copy className="w-4 h-4" /> Sao chép danh sách
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={onClose} className={SECONDARY}>
              Hủy bỏ
            </button>
            <button type="submit" disabled={valid.length === 0 || tooMany} className={PRIMARY}>
              Tạo {valid.length} tài khoản
            </button>
          </>
        )
      }
    >
      {accounts ? (
        <>
          <p role="status" className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {isRunning ? `Đang tạo ${done}/${accounts.length}...` : `Đã tạo ${created.length}/${accounts.length} tài khoản`}
          </p>
          {!isRunning && created.length > 0 && (
            <p className="text-sm text-amber-700 dark:text-amber-300">
              Hãy sao chép danh sách trước khi đóng. Mật khẩu chỉ hiện ở đây một lần, và người dùng nên đổi lại trong trang hồ sơ.
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Họ tên và email</th>
                  <th className="py-2 pr-3">Mật khẩu</th>
                  <th className="py-2">Kết quả</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {accounts.map((account) => (
                  <tr key={account.email} className="align-top text-slate-700 dark:text-slate-200">
                    <td className="py-2 pr-3">
                      <span className="block font-semibold">{account.name}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400 break-all">{account.email}</span>
                    </td>
                    <td className="py-2 pr-3 font-mono">
                      {account.status === 'CREATED' || account.status === 'UNKNOWN' || account.message?.includes('mật khẩu này')
                        ? account.password
                        : ''}
                    </td>
                    <td className={`py-2 ${account.status === 'CREATED' ? 'text-emerald-600 dark:text-emerald-400' : account.status === 'FAILED' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>
                      {account.message || STATUS_LABEL[account.status]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <div className="space-y-1.5">
            <label htmlFor="bulk-role" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Vai trò của cả danh sách
            </label>
            <select id="bulk-role" value={role} onChange={(e) => setRole(e.target.value as 'STUDENT' | 'TEACHER')} className={FIELD}>
              <option value="STUDENT">Học sinh</option>
              <option value="TEACHER">Giáo viên</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="bulk-list" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Danh sách họ tên và email
            </label>
            <textarea
              id="bulk-list"
              rows={8}
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={'Nguyễn Văn An, an@gmail.com\nTrần Thị Bình, binh@gmail.com'}
              className={FIELD}
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bôi đen cột họ tên và email trong Excel hoặc Google Sheets rồi dán vào đây. Hệ thống tự tạo mật khẩu cho từng người.
            </p>
          </div>
          {rows.length > 0 && (
            <div className="text-sm space-y-1">
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                {valid.length} dòng hợp lệ{invalid.length > 0 && `, ${invalid.length} dòng sẽ bị bỏ qua`}
              </p>
              {valid[0] && (
                <p className="text-slate-500 dark:text-slate-400">
                  Dòng đầu tiên: {valid[0].name}, {valid[0].email}
                </p>
              )}
              {tooMany && <p className="text-rose-600 dark:text-rose-400">Mỗi lần tạo tối đa {MAX_ROWS} tài khoản, hãy chia nhỏ danh sách.</p>}
              {invalid.slice(0, 10).map((row) => (
                <p key={row.line} className="text-rose-600 dark:text-rose-400">
                  Dòng {row.line}: {row.error}
                </p>
              ))}
              {invalid.length > 10 && <p className="text-rose-600 dark:text-rose-400">và {invalid.length - 10} dòng khác</p>}
            </div>
          )}
        </>
      )}
    </Modal>
  );
};
