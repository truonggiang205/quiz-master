import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import { ThemeToggle } from './ThemeToggle';
import { NotificationBell } from './NotificationBell';
import { formatUserName } from '../../utils/user.utils';
import { UserAvatar } from './UserAvatar';
import { Logo } from './Logo';
import {
  Menu,
  LogOut,
  User,
  ChevronDown,
} from 'lucide-react';

interface NavbarProps {
  showSidebarToggle?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({ showSidebarToggle = false }) => {
  const { user, logout } = useAuthStore();
  const { isSidebarOpen, toggleSidebar } = useUiStore();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-30 h-[calc(3.75rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] bg-white dark:bg-[#172033] border-b border-slate-200 dark:border-slate-800 transition-colors">
      <div className="h-full px-4 md:px-6 flex items-center justify-between gap-4">
        {/* Left: Hamburger & Brand */}
        <div className="flex items-center gap-3">
          {showSidebarToggle && (
            <button
              onClick={toggleSidebar}
              id="sidebar-toggle-btn"
              className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              aria-label="Toggle sidebar"
            >
              <Menu className="w-6 h-6" />
            </button>
          )}

          <Link
            to="/"
            className={`items-center gap-2.5 group transition-all duration-200 ${
              showSidebarToggle && !isSidebarOpen ? 'hidden md:hidden' : 'flex'
            }`}
          >
            <Logo 
              className="h-9 w-9 shrink-0 transition-transform group-hover:scale-105" 
              alt="QuizMaster" 
            />
            <span className="font-bold text-lg tracking-tight text-slate-800 dark:text-white hidden sm:inline">
              QuizMaster
            </span>
          </Link>
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-3 md:gap-4">
          {user && <NotificationBell />}
          <ThemeToggle />

          {user ? (
            <div className="relative">
              <button
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                id="user-menu-btn"
                className="flex items-center gap-2 p-1.5 pr-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <UserAvatar
                  user={user}
                  size="sm"
                  ring
                  ringColor="ring-sky-200 dark:ring-sky-900"
                />
                <div className="hidden sm:flex flex-col text-left">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate max-w-[120px]">
                    {formatUserName(user)}
                  </span>
                  <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400">
                    {user.role === 'TEACHER' ? 'Giáo Viên' : 'Học Sinh'}
                  </span>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 hidden sm:block" />
              </button>

              {/* Dropdown Menu */}
              {isDropdownOpen && (
                <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-800 rounded-xl shadow-lg border border-slate-200 dark:border-slate-700 py-2 z-50 animate-in fade-in duration-150">
                  <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-700">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {formatUserName(user)}
                    </p>
                    <p className="text-xs text-slate-400 truncate">{user.email}</p>
                  </div>

                  <Link
                    to={user.role === 'TEACHER' ? '/teacher/profile' : '/student/profile'}
                    onClick={() => setIsDropdownOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors"
                  >
                    <User className="w-4 h-4 text-slate-400" />
                    Hồ sơ cá nhân
                  </Link>

                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Đăng xuất
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Đăng nhập
              </Link>
              <Link
                to="/register"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white shadow-sm shadow-sky-200 dark:shadow-none transition-all"
              >
                Đăng ký
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
