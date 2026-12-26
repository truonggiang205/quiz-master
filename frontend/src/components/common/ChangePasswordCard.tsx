import React, { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { AuthService } from '../../services/auth.service';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';

const EMPTY = { current: '', next: '', repeat: '' };

const FIELDS = [
  { key: 'current', label: 'Mật khẩu hiện tại', autoComplete: 'current-password' },
  { key: 'next', label: 'Mật khẩu mới (ít nhất 6 ký tự)', autoComplete: 'new-password' },
  { key: 'repeat', label: 'Nhập lại mật khẩu mới', autoComplete: 'new-password' },
] as const;

/** Ô đổi mật khẩu của chính người đang đăng nhập, dùng chung cho mọi vai trò. */
export const ChangePasswordCard: React.FC = () => {
  const { user, setAuthSession } = useAuthStore();
  const { addToast } = useUiStore();
  const [values, setValues] = useState(EMPTY);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || !user) return;
    if (values.next !== values.repeat) {
      addToast({ type: 'error', title: 'Hai lần nhập mật khẩu mới không giống nhau' });
      return;
    }
    setIsSaving(true);
    try {
      const { token } = await AuthService.changePassword(values.current, values.next);
      setAuthSession(user, token);
      setValues(EMPTY);
      addToast({
        type: 'success',
        title: 'Đã đổi mật khẩu',
        message: 'Các thiết bị khác đang đăng nhập tài khoản này sẽ phải đăng nhập lại.',
      });
    } catch (err: any) {
      addToast({ type: 'error', title: err?.response?.data?.message || 'Không đổi được mật khẩu' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Đổi mật khẩu"
      className="bg-white/90 dark:bg-slate-800/90 rounded-3xl p-6 sm:p-8 border border-slate-200/80 dark:border-slate-700/80 shadow-xs space-y-4"
    >
      <h2 className="text-base font-bold text-slate-900 dark:text-white">Đổi mật khẩu</h2>
      {/* Giúp trình quản lý mật khẩu biết đang đổi cho tài khoản nào */}
      <input type="email" name="username" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
      {FIELDS.map(({ key, label, autoComplete }) => (
        <div key={key}>
          <label htmlFor={`password-${key}`} className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            {label}
          </label>
          <input
            id={`password-${key}`}
            type="password"
            autoComplete={autoComplete}
            minLength={key === 'current' ? undefined : 6}
            maxLength={100}
            required
            value={values[key]}
            onChange={(e) => setValues({ ...values, [key]: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 text-base md:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-300"
          />
        </div>
      ))}
      <button
        type="submit"
        disabled={isSaving}
        className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white shadow-sm transition-all disabled:opacity-50"
      >
        <KeyRound className="w-4 h-4" />
        <span>{isSaving ? 'Đang đổi...' : 'Đổi mật khẩu'}</span>
      </button>
    </form>
  );
};
