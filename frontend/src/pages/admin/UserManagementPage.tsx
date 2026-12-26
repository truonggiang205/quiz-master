import React, { useEffect, useState } from 'react';
import { adminService } from '../../services/admin.service';
import { User } from '../../types/user';
import { useUiStore } from '../../stores/ui.store';
import { withNotification } from '../../utils/notification.util';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';
import { BulkCreateUsersModal } from '../../components/admin/BulkCreateUsersModal';
import { Search, Lock, Unlock, KeyRound, UserPlus, Users } from 'lucide-react';
import { formatUserName } from '../../utils/user.utils';
import { UserAvatar } from '../../components/common/UserAvatar';

const EMPTY_USER = { name: '', email: '', password: '', role: 'STUDENT' as 'TEACHER' | 'STUDENT' };

export const UserManagementPage: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [newUser, setNewUser] = useState(EMPTY_USER);
  const { addToast, confirm } = useUiStore();

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await adminService.getUsers(roleFilter, searchTerm);
      setUsers(data);
    } catch {
      addToast({ type: 'error', title: 'Lỗi tải danh sách người dùng' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // debounce search
    const delay = setTimeout(() => {
      loadUsers();
    }, 500);
    return () => clearTimeout(delay);
  }, [searchTerm, roleFilter]);

  const handleToggleStatus = async (id: string, currentStatus: boolean, role: string) => {
    if (role === 'ADMIN') {
      addToast({ type: 'error', title: 'Không thể khóa Admin' });
      return;
    }
    const action = currentStatus ? 'Khóa' : 'Mở khóa';
    const confirmed = await confirm({
      title: `${action} tài khoản`,
      description: `Bạn có chắc muốn ${action.toLowerCase()} tài khoản này?`,
      variant: currentStatus ? 'danger' : 'success',
      confirmText: action,
    });
    if (!confirmed) return;

    try {
      await withNotification(
        {
          actionKey: `admin-toggle-user-${id}`,
          loadingTitle: `Đang ${action.toLowerCase()} tài khoản...`,
          successTitle: `Đã ${action.toLowerCase()} tài khoản thành công`,
          errorTitle: `Lỗi khi ${action.toLowerCase()} tài khoản`,
        },
        async () => {
          await adminService.toggleUserStatus(id);
          await loadUsers();
        }
      );
    } catch {
      // Handled by withNotification
    }
  };

  const openCreateUser = () => {
    setNewUser(EMPTY_USER);
    setIsCreating(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      await withNotification(
        {
          actionKey: 'admin-create-user',
          loadingTitle: 'Đang tạo tài khoản...',
          successTitle: 'Đã tạo tài khoản thành công',
          errorTitle: 'Lỗi khi tạo tài khoản',
        },
        () => adminService.createUser(newUser)
      );
      setIsCreating(false);
      await loadUsers();
    } catch {
      // Handled by withNotification; the form stays open with what was typed
    } finally {
      setIsSaving(false);
    }
  };

  const openResetPassword = (user: User) => {
    if (user.role === 'ADMIN') {
      addToast({ type: 'error', title: 'Không thể reset mật khẩu Admin' });
      return;
    }
    setNewPassword('');
    setResetTarget(user);
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    const { id } = resetTarget;
    const newPass = newPassword;
    setResetTarget(null);

    try {
      await withNotification(
        {
          actionKey: `admin-reset-pass-${id}`,
          loadingTitle: 'Đang đặt lại mật khẩu...',
          successTitle: 'Đã đặt lại mật khẩu thành công',
          errorTitle: 'Lỗi khi đặt lại mật khẩu',
        },
        async () => {
          const result = await adminService.resetUserPassword(id, newPass);
          if (!newPass) {
            addToast({
              type: 'warning',
              title: 'Mật khẩu mới',
              message: `Gửi cho người dùng mật khẩu này: ${result.newPassword}`,
              duration: 0,
            });
          }
        }
      );
    } catch {
      // Handled by withNotification
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Quản Lý Người Dùng</h1>
          <p className="text-sm text-slate-500 mt-1">Danh sách tất cả giáo viên và học sinh trên hệ thống.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={() => setIsBulkOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 transition-colors"
          >
            <Users className="w-4 h-4" /> Tạo theo danh sách
          </button>
          <button
            type="button"
            onClick={openCreateUser}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-sky-600 hover:bg-sky-700 text-white transition-colors"
          >
            <UserPlus className="w-4 h-4" /> Tạo tài khoản
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
        <div className="relative flex-1 w-full max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            aria-label="Tìm theo tên hoặc email"
            placeholder="Tìm theo tên hoặc email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-sky-500"
        >
          <option value="">Tất cả vai trò</option>
          <option value="TEACHER">Giáo viên</option>
          <option value="STUDENT">Học sinh</option>
          <option value="ADMIN">Admin</option>
        </select>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
              <tr>
                <th className="px-6 py-4">Tài khoản</th>
                <th className="px-6 py-4">Vai trò</th>
                <th className="px-6 py-4">Trạng thái</th>
                <th className="px-6 py-4">Ngày đăng ký</th>
                <th className="px-6 py-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-400">Đang tải dữ liệu...</td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-400">Không tìm thấy người dùng nào.</td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <UserAvatar user={u} size="sm" />
                        <div className="flex flex-col">
                          <span className="font-bold text-slate-900">{formatUserName(u)}</span>
                          <span className="text-xs text-slate-500">{u.email}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant={u.role === 'TEACHER' ? 'lavender' : u.role === 'ADMIN' ? 'rose' : 'sky'} size="sm">
                        {u.role}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      {u.isActive !== false ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 bg-emerald-50 px-2 py-1 rounded-md text-xs font-semibold">
                          <Unlock className="w-3 h-3" /> Hoạt động
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-600 bg-rose-50 px-2 py-1 rounded-md text-xs font-semibold">
                          <Lock className="w-3 h-3" /> Bị khóa
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {new Date(u.createdAt!).toLocaleDateString('vi-VN')}
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <button
                        onClick={() => openResetPassword(u)}
                        disabled={u.role === 'ADMIN'}
                        className="p-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
                        title="Đặt lại mật khẩu"
                      >
                        <KeyRound className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleToggleStatus(u.id, u.isActive !== false, u.role)}
                        disabled={u.role === 'ADMIN'}
                        className={`p-2 rounded-lg transition-colors disabled:opacity-50 ${
                          u.isActive !== false
                            ? 'bg-rose-50 text-rose-600 hover:bg-rose-100'
                            : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                        }`}
                        title={u.isActive !== false ? 'Khóa tài khoản' : 'Mở khóa'}
                      >
                        {u.isActive !== false ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={!!resetTarget}
        onClose={() => setResetTarget(null)}
        onSubmit={handleResetPassword}
        title="Đặt lại mật khẩu"
        description={resetTarget?.email}
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-sky-600 hover:bg-sky-700 text-white transition-colors"
            >
              Đặt lại
            </button>
          </>
        }
      >
        <label htmlFor="reset-password" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
          Mật khẩu mới
        </label>
        <input
          id="reset-password"
          type="text"
          autoComplete="off"
          autoFocus
          minLength={6}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Ít nhất 6 ký tự. Để trống để hệ thống tự tạo mật khẩu ngẫu nhiên.
        </p>
      </Modal>

      {isBulkOpen && <BulkCreateUsersModal onClose={() => setIsBulkOpen(false)} onCreated={loadUsers} />}

      <Modal
        isOpen={isCreating}
        onClose={() => setIsCreating(false)}
        onSubmit={handleCreateUser}
        title="Tạo tài khoản"
        description="Đăng nhập được ngay, không cần mã xác nhận qua email."
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-sky-600 hover:bg-sky-700 text-white transition-colors disabled:opacity-50"
            >
              Tạo tài khoản
            </button>
          </>
        }
      >
        <div className="space-y-1.5">
          <label htmlFor="create-name" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
            Họ tên
          </label>
          <input
            id="create-name"
            type="text"
            autoFocus
            maxLength={255}
            required
            autoComplete="off"
            value={newUser.name}
            onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
            className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="create-email" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
            Email
          </label>
          <input
            id="create-email"
            type="email"
            maxLength={255}
            required
            autoComplete="off"
            value={newUser.email}
            onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
            className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="create-password" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
            Mật khẩu (ít nhất 6 ký tự)
          </label>
          <input
            id="create-password"
            type="text"
            minLength={6}
            maxLength={100}
            required
            autoComplete="off"
            value={newUser.password}
            onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
            className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="create-role" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
            Vai trò
          </label>
          <select
            id="create-role"
            value={newUser.role}
            onChange={(e) => setNewUser({ ...newUser, role: e.target.value as 'TEACHER' | 'STUDENT' })}
            className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="STUDENT">Học sinh</option>
            <option value="TEACHER">Giáo viên</option>
          </select>
        </div>
      </Modal>
    </div>
  );
};
