import React, { useState, useEffect, useMemo } from 'react';
import {
  DollarSign,
  Download, CheckCircle2,
  Clock,
  Plus,
  Minus, Receipt, Calendar, ChevronLeft,
  ChevronRight, Building2, CheckCheck
} from 'lucide-react';
import { vietnamMonth, vietnamToday } from '../../utils/date.util';
import { TeachingService } from '../../services/teaching.service';
import { ClassroomService } from '../../services/classroom.service';
import { TuitionReceiptBuilderModal } from '../../components/teacher/tuition-receipt';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import { withNotification } from '../../utils/notification.util';
import type {
    TuitionRow,
    TuitionDetail,
    TuitionStatus,
    PaymentMethod,
    TeacherBankInfo,
} from '../../types/teaching';
import type { Classroom } from '../../types/classroom';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { downloadBlob } from '../../utils/download.util';
import { TuitionTrendCard } from '../../components/teacher/tuition/TuitionTrendCard';
import { TuitionTable } from '../../components/teacher/tuition/TuitionTable';
import { AdjustmentModal } from '../../components/teacher/tuition/AdjustmentModal';
import { BulkPaymentModal } from '../../components/teacher/tuition/BulkPaymentModal';
import { PaymentModal } from '../../components/teacher/tuition/PaymentModal';
import { TuitionHistoryModal } from '../../components/teacher/tuition/TuitionHistoryModal';
import { BankSettingsModal } from '../../components/teacher/tuition/BankSettingsModal';

export const TeacherTuitionPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialClassId = searchParams.get('classId') || 'ALL';
  const { user } = useAuthStore();
  const { addToast, confirm } = useUiStore();

  const [tuitionList, setTuitionList] = useState<TuitionRow[]>([]);
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Month navigation: default to current year-month
  const [selectedMonth, setSelectedMonth] = useState<string>(
    vietnamMonth()
  );
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId);
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Accordion state: set of expanded class IDs
  const [expandedClassIds, setExpandedClassIds] = useState<Set<string>>(new Set());

  // Trend toggle
  const [showTrend, setShowTrend] = useState<boolean>(true);

  // Status dropdown toggle: active tuition ID
  const [activeStatusDropdownId, setActiveStatusDropdownId] = useState<string | null>(null);

  const classMap = useMemo(() => {
    const map = new Map<string, Classroom>();
    classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [classes]);

  const isClassOneOnOne = (className?: string, classId?: string): boolean => {
    if (classId) {
      const cls = classMap.get(classId);
      if (cls?.isPrivate !== undefined) return cls.isPrivate;
    }
    if (!className) return false;
    const lower = className.toLowerCase();
    return lower.includes('kèm 1-1') || lower.includes('kèm 1:1') || lower.includes('1-1') || lower.includes('1:1');
  };

  // Teacher Bank Info (persisted in localStorage)
  const [bankInfo, setBankInfo] = useState<TeacherBankInfo>(() => {
    try {
      const saved = localStorage.getItem('quizmaster_teacher_bank_info');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {
      bankName: 'MBBank',
      bankCode: 'MB',
      accountNumber: '', // Chưa cài đặt: không tạo mã QR cho tới khi giáo viên nhập tài khoản của mình
      accountHolder: user?.name || 'GIAO VIEN',
    };
  });
  const [isBankSetupOpen, setIsBankSetupOpen] = useState(false);

  // Modals state
  const [selectedTuition, setSelectedTuition] = useState<TuitionDetail | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
  const [isBulkPaymentModalOpen, setIsBulkPaymentModalOpen] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);

  // Invoice Receipt Modal State
  const [invoiceStudent, setInvoiceStudent] = useState<TuitionRow | null>(null);

  // Single payment form state
  const [paymentForm, setPaymentForm] = useState({
    amount: 0,
    paymentDate: vietnamToday(),
    paymentMethod: 'CASH' as PaymentMethod,
    note: '',
  });

  // Adjustment form state
  const [adjustmentForm, setAdjustmentForm] = useState({
    type: 'SURCHARGE' as 'SURCHARGE' | 'DISCOUNT',
    mode: 'FIXED' as 'FIXED' | 'PERCENT',
    amount: 50000,
    percent: 10,
    reason: '',
    selectedTuitionIds: [] as string[],
  });

  // Bulk Payment state
  const [bulkPaymentSelectedIds, setBulkPaymentSelectedIds] = useState<string[]>([]);
  const [bulkPaymentDate, setBulkPaymentDate] = useState<string>(
    vietnamToday()
  );
  const [bulkPaymentMethod, setBulkPaymentMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [bulkPaymentNote, setBulkPaymentNote] = useState<string>('Thanh toán hàng loạt');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Save bank info to localStorage
  const handleSaveBankInfo = (info: TeacherBankInfo) => {
    setBankInfo(info);
    try {
      localStorage.setItem('quizmaster_teacher_bank_info', JSON.stringify(info));
      addToast({ type: 'success', title: 'Đã lưu thông tin tài khoản ngân hàng' });
    } catch {
      // ignore
    }
    setIsBankSetupOpen(false);
  };

  // Load teacher classes
  useEffect(() => {
    ClassroomService.getTeacherClasses()
      .then((data) => setClasses(data))
      .catch((err) => console.error('Failed to load classes', err));
  }, []);

  // Fetch tuition list
  const fetchTuitionList = async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const data = await TeachingService.getTuitionList({
        month: selectedMonth,
        classId: selectedClassId !== 'ALL' ? selectedClassId : undefined,
        status: selectedStatus !== 'ALL' ? (selectedStatus as TuitionStatus) : undefined,
      });
      setTuitionList(data);

      // By default expand all unique class IDs found in the list
      const allClassIds = new Set(data.map((r) => r.classId));
      setExpandedClassIds(allClassIds);
    } catch (err) {
      console.error('Failed to fetch tuition list', err);
      setFetchError('Không thể tải dữ liệu học phí. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTuitionList();
  }, [selectedMonth, selectedClassId, selectedStatus]);

  // Overall KPI statistics
  const kpiStats = useMemo(() => {
    const total = tuitionList.reduce((acc, cur) => acc + cur.totalAmount, 0);
    const paid = tuitionList.reduce((acc, cur) => acc + cur.paidAmount, 0);
    const remaining = tuitionList.reduce((acc, cur) => acc + cur.remainingAmount, 0);
    const rate = total > 0 ? Number(((paid / total) * 100).toFixed(1)) : 100;
    return { total, paid, remaining, rate };
  }, [tuitionList]);

  // Group tuition rows by class
  const groupedTuition = useMemo(() => {
    const map = new Map<string, { className: string; rows: TuitionRow[] }>();
    for (const row of tuitionList) {
      if (!map.has(row.classId)) {
        map.set(row.classId, { className: row.className || 'Chưa phân lớp', rows: [] });
      }
      map.get(row.classId)!.rows.push(row);
    }
    return Array.from(map.entries()).map(([classId, data]) => ({
      classId,
      className: data.className,
      rows: data.rows,
    }));
  }, [tuitionList]);

  // Month navigation helpers
  const handleShiftMonth = (offset: number) => {
    const [yearStr, monthStr] = selectedMonth.split('-');
    let year = parseInt(yearStr, 10);
    let month = parseInt(monthStr, 10) + offset;
    if (month > 12) {
      month = 1;
      year += 1;
    } else if (month < 1) {
      month = 12;
      year -= 1;
    }
    const newMonth = `${year}-${String(month).padStart(2, '0')}`;
    setSelectedMonth(newMonth);
  };

  const formattedMonthLabel = useMemo(() => {
    const [year, month] = selectedMonth.split('-');
    return `Tháng ${parseInt(month, 10)}/${year}`;
  }, [selectedMonth]);

  const dateRangeDisplay = useMemo(() => {
    const [year, month] = selectedMonth.split('-');
    const daysInMonth = new Date(parseInt(year, 10), parseInt(month, 10), 0).getDate();
    return `01/${month}/${year} - ${daysInMonth}/${month}/${year}`;
  }, [selectedMonth]);

  // Real Trend Data loaded from database
  const [trendData, setTrendData] = useState<
    { month: string; label: string; total: number; paid: number; unpaid: number }[]
  >([]);

  useEffect(() => {
    TeachingService.getTuitionTrend({ month: selectedMonth })
      .then((data) => setTrendData(data))
      .catch((err) => console.error('Failed to load real tuition trend', err));
  }, [selectedMonth, tuitionList]);

  const monthDiffText = useMemo(() => {
    if (trendData.length < 2) return 'Ổn định so với tháng trước';
    const prev = trendData[trendData.length - 2]?.total || 0;
    const curr = trendData[trendData.length - 1]?.total || 0;
    const diff = curr - prev;
    if (prev === 0 && curr > 0) return `Tăng ${curr.toLocaleString()} đ so với tháng trước`;
    if (diff > 0) return `Tăng ${diff.toLocaleString()} đ so với tháng trước`;
    if (diff < 0) return `Giảm ${Math.abs(diff).toLocaleString()} đ so với tháng trước`;
    return 'Ổn định so với tháng trước';
  }, [trendData]);


  // Toggle class accordion
  const toggleClassExpansion = (classId: string) => {
    setExpandedClassIds((prev) => {
      const next = new Set(prev);
      if (next.has(classId)) {
        next.delete(classId);
      } else {
        next.add(classId);
      }
      return next;
    });
  };

  // Quick Status update directly from dropdown
  const handleQuickStatusChange = async (tuitionId: string, status: TuitionStatus) => {
    setActiveStatusDropdownId(null);
    try {
      await withNotification(
        {
          actionKey: `tuition-status-${tuitionId}`,
          loadingTitle: 'Đang cập nhật trạng thái...',
          successTitle: 'Cập nhật trạng thái thành công',
          errorTitle: 'Không thể cập nhật trạng thái',
        },
        async () => {
          await TeachingService.updateTuitionStatus(tuitionId, status);
          await fetchTuitionList();
        }
      );
    } catch (err: any) {
      // Error handled by withNotification
    }
  };

  // Open Details Modal
  const handleOpenDetail = async (rowId: string) => {
    try {
      const detail = await TeachingService.getTuitionDetail(rowId);
      setSelectedTuition(detail);
      setIsDetailModalOpen(true);
    } catch (err) {
      console.error('Failed to get tuition detail', err);
    }
  };

  // Open Payment Modal
  const handleOpenPayment = async (row: TuitionRow) => {
    setActiveStatusDropdownId(null);
    setFormError(null);
    try {
      const detail = await TeachingService.getTuitionDetail(row.id);
      setSelectedTuition(detail);
      setPaymentForm({
        amount: row.remainingAmount > 0 ? row.remainingAmount : row.totalAmount,
        paymentDate: vietnamToday(),
        paymentMethod: 'CASH',
        note: '',
      });
      setIsPaymentModalOpen(true);
    } catch (err) {
      console.error('Failed to prepare payment', err);
    }
  };

  // Submit Payment
  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTuition || submitting) return;
    setFormError(null);
    setSubmitting(true);

    try {
      await withNotification(
        {
          actionKey: `tuition-payment-${selectedTuition.id}`,
          loadingTitle: 'Đang ghi nhận thanh toán...',
          loadingMessage: 'Hệ thống đang xử lý giao dịch, vui lòng chờ trong giây lát',
          successTitle: 'Ghi nhận thanh toán thành công',
          errorTitle: 'Không thể ghi nhận thanh toán',
        },
        async () => {
          await TeachingService.recordPayment(selectedTuition.id, paymentForm);
          setIsPaymentModalOpen(false);
          await fetchTuitionList();
        }
      );
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'Có lỗi xảy ra khi ghi nhận thanh toán');
    } finally {
      setSubmitting(false);
    }
  };

  // Open Adjustment Modal from toolbar
  const handleOpenAdjustmentFromToolbar = (type: 'SURCHARGE' | 'DISCOUNT') => {
    setAdjustmentForm({
      type,
      mode: 'FIXED',
      amount: type === 'SURCHARGE' ? 50000 : 100000,
      percent: 10,
      reason: '',
      selectedTuitionIds: tuitionList.map((r) => r.id),
    });
    setIsAdjustmentModalOpen(true);
  };

  // Open Adjustment Modal for single student
  const handleOpenSingleAdjustment = (row: TuitionRow) => {
    setAdjustmentForm({
      type: 'SURCHARGE',
      mode: 'FIXED',
      amount: 50000,
      percent: 10,
      reason: '',
      selectedTuitionIds: [row.id],
    });
    setIsAdjustmentModalOpen(true);
  };

  // Submit Adjustment
  const handleSubmitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (adjustmentForm.selectedTuitionIds.length === 0) {
      setFormError('Vui lòng chọn ít nhất một học sinh');
      return;
    }
    setFormError(null);
    setSubmitting(true);

    try {
      await withNotification(
        {
          actionKey: 'tuition-adjustment-submit',
          loadingTitle: 'Đang lưu điều chỉnh học phí...',
          loadingMessage: 'Vui lòng chờ trong giây lát',
          successTitle: 'Đã áp dụng điều chỉnh học phí thành công',
          errorTitle: 'Có lỗi xảy ra khi lưu điều chỉnh',
        },
        async () => {
          await TeachingService.bulkAdjustment({
            tuitionIds: adjustmentForm.selectedTuitionIds,
            type: adjustmentForm.type,
            amount: adjustmentForm.amount,
            reason: adjustmentForm.reason || (adjustmentForm.type === 'SURCHARGE' ? 'Phụ thu' : 'Giảm trừ'),
          });
          setIsAdjustmentModalOpen(false);
          await fetchTuitionList();
        }
      );
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'Có lỗi xảy ra khi lưu điều chỉnh');
    } finally {
      setSubmitting(false);
    }
  };

  // Delete Adjustment
  const handleDeleteAdjustment = async (adjustmentId: string) => {
    const confirmed = await confirm({
      title: 'Xóa khoản điều chỉnh',
      description: 'Bạn có chắc muốn xóa khoản điều chỉnh này không?',
      variant: 'danger',
      confirmText: 'Xóa',
    });
    if (!confirmed) return;
    try {
      await withNotification(
        {
          actionKey: `tuition-delete-adjustment-${adjustmentId}`,
          loadingTitle: 'Đang xóa khoản điều chỉnh...',
          successTitle: 'Đã xóa khoản điều chỉnh',
          errorTitle: 'Không thể xóa khoản điều chỉnh',
        },
        async () => {
          await TeachingService.deleteAdjustment(adjustmentId);
          if (selectedTuition) {
            const updated = await TeachingService.getTuitionDetail(selectedTuition.id);
            setSelectedTuition(updated);
          }
          await fetchTuitionList();
        }
      );
    } catch (err) {
      // Error handled by withNotification
    }
  };

  // Open Bulk Payment Modal
  const handleOpenBulkPayment = () => {
    const unpaidRows = tuitionList.filter((r) => r.remainingAmount > 0);
    setBulkPaymentSelectedIds(unpaidRows.map((r) => r.id));
    setBulkPaymentDate(vietnamToday());
    setBulkPaymentMethod('BANK_TRANSFER');
    setBulkPaymentNote('Thanh toán hàng loạt');
    setIsBulkPaymentModalOpen(true);
  };

  // Submit Bulk Payment
  const handleSubmitBulkPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (bulkPaymentSelectedIds.length === 0) {
      setFormError('Vui lòng chọn ít nhất một học sinh');
      return;
    }
    setSubmitting(true);
    try {
      await withNotification(
        {
          actionKey: 'tuition-bulk-payment-submit',
          loadingTitle: 'Đang ghi nhận thanh toán hàng loạt...',
          loadingMessage: `Đang xử lý ${bulkPaymentSelectedIds.length} học sinh, vui lòng chờ trong giây lát`,
          successTitle: 'Đã ghi nhận thanh toán hàng loạt thành công',
          errorTitle: 'Có lỗi xảy ra khi ghi nhận thanh toán hàng loạt',
        },
        async () => {
          await TeachingService.bulkPayment({
            tuitionIds: bulkPaymentSelectedIds,
            paymentDate: bulkPaymentDate,
            paymentMethod: bulkPaymentMethod,
            note: bulkPaymentNote,
          });
          setIsBulkPaymentModalOpen(false);
          await fetchTuitionList();
        }
      );
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'Có lỗi xảy ra khi ghi nhận thanh toán hàng loạt');
    } finally {
      setSubmitting(false);
    }
  };

  // Open Receipt Modal
  const handleOpenReceiptModal = (row: TuitionRow) => {
    setInvoiceStudent(row);
    setIsInvoiceModalOpen(true);
  };

  // Export Excel
  const handleExportExcel = async () => {
    try {
      await withNotification(
        {
          actionKey: `tuition-export-excel-${selectedMonth}`,
          loadingTitle: 'Đang xuất file Excel...',
          loadingMessage: 'Hệ thống đang tổng hợp dữ liệu học phí, vui lòng chờ trong giây lát',
          successTitle: 'Xuất file Excel thành công!',
          errorTitle: 'Không thể xuất file Excel',
        },
        async () => {
          const blob = await TeachingService.exportTuition({
            month: selectedMonth,
            classId: selectedClassId !== 'ALL' ? selectedClassId : undefined,
            status: selectedStatus !== 'ALL' ? (selectedStatus as TuitionStatus) : undefined,
          });
          downloadBlob(blob, `BaoCao_HocPhi_${selectedMonth}.xlsx`);
        }
      );
    } catch (err) {
      console.error('Failed to export tuition', err);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 py-6 font-sans">
      {/* ==================== 1. TOP HEADER & MONTH NAVIGATOR ==================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-xs border border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-[#4F46E5] dark:text-indigo-400 font-bold">
              <Receipt className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Học Phí
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                Xem thông tin và theo dõi ghi nhận học phí của tất cả học sinh
              </p>
            </div>
          </div>
        </div>

        {/* Month Selector Pill */}
        <div className="flex items-center gap-1 self-start md:self-auto bg-white dark:bg-slate-800 p-1 rounded-xl border border-slate-200/90 dark:border-slate-700 shadow-2xs">
          <button
            onClick={() => handleShiftMonth(-1)}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
            title="Tháng trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="px-3 py-1 font-semibold text-xs sm:text-sm text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <span>{formattedMonthLabel}</span>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="opacity-0 absolute w-6 cursor-pointer"
              title="Chọn tháng"
            />
          </div>
          <button
            onClick={() => handleShiftMonth(1)}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
            title="Tháng tiếp theo"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ==================== 2. TOP 3 KPI CARDS ==================== */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: ĐÃ XÁC NHẬN THU (Emerald / Green) */}
        <div className="bg-[#ECFDF5] dark:bg-emerald-950/20 rounded-2xl p-5 sm:p-6 border border-[#A7F3D0] dark:border-emerald-800/50 shadow-xs flex items-center justify-between transition-all hover:shadow-sm">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#047857] dark:text-emerald-400 tracking-wider uppercase">
              <CheckCircle2 className="w-4 h-4 text-[#059669] dark:text-emerald-400" />
              <span>ĐÃ XÁC NHẬN THU</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#047857] dark:text-emerald-300 mt-2 tracking-tight">
              {kpiStats.paid.toLocaleString('vi-VN')} đ
            </h2>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-100/70 dark:bg-emerald-900/40 text-[#059669] dark:text-emerald-300 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: CÒN PHẢI THU (Soft Rose) */}
        <div className="bg-[#FFF1F2] dark:bg-rose-950/20 rounded-2xl p-5 sm:p-6 border border-[#FECDD3] dark:border-rose-800/50 shadow-xs flex items-center justify-between transition-all hover:shadow-sm">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#BE123C] dark:text-rose-400 tracking-wider uppercase">
              <Clock className="w-4 h-4 text-[#DC2626] dark:text-rose-400" />
              <span>CÒN PHẢI THU</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#BE123C] dark:text-rose-300 mt-2 tracking-tight">
              {kpiStats.remaining.toLocaleString('vi-VN')} đ
            </h2>
          </div>
          <div className="w-12 h-12 rounded-xl bg-rose-100/70 dark:bg-rose-900/40 text-[#DC2626] dark:text-rose-300 flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3: TỔNG HỌC PHÍ (Soft Indigo - NO Black/Navy) */}
        <div className="bg-gradient-to-br from-[#EEF2FF] to-[#F5F3FF] dark:from-indigo-950/30 dark:to-purple-950/20 rounded-2xl p-5 sm:p-6 border border-[#C7D2FE] dark:border-indigo-800/50 shadow-xs flex items-center justify-between transition-all hover:shadow-sm">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#4338CA] dark:text-indigo-300 tracking-wider uppercase">
              <DollarSign className="w-4 h-4 text-[#4F46E5] dark:text-indigo-400" />
              <span>TỔNG HỌC PHÍ</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#312E81] dark:text-indigo-200 mt-2 tracking-tight">
              {kpiStats.total.toLocaleString('vi-VN')} đ
            </h2>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#E0E7FF] dark:bg-indigo-900/40 text-[#4F46E5] dark:text-indigo-300 flex items-center justify-center shrink-0">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* ==================== 3. MONTHLY TREND BANNER ==================== */}
      <TuitionTrendCard
        monthDiffText={monthDiffText}
        setShowTrend={setShowTrend}
        showTrend={showTrend}
        trendData={trendData}
      />

      {/* ==================== 4. CONTROLS & ACTION TOOLBAR ==================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 shadow-xs border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        {/* Date Range Navigation */}
        <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 rounded-xl border border-slate-200/80 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <Calendar className="w-4 h-4 text-slate-400" />
          <span>&lt; {dateRangeDisplay} &gt;</span>
        </div>

        {/* Quick Actions Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Phụ thu */}
          <button
            onClick={() => handleOpenAdjustmentFromToolbar('SURCHARGE')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#4338CA] bg-[#EEF2FF] hover:bg-[#E0E7FF] border border-[#C7D2FE] dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60 transition-colors shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Phụ thu</span>
          </button>

          {/* Giảm học phí */}
          <button
            onClick={() => handleOpenAdjustmentFromToolbar('DISCOUNT')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#BE123C] bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60 transition-colors shadow-2xs"
          >
            <Minus className="w-3.5 h-3.5" />
            <span>Giảm học phí</span>
          </button>

          {/* Thanh toán hàng loạt */}
          <button
            onClick={handleOpenBulkPayment}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#047857] bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60 transition-colors shadow-2xs"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Thanh toán hàng loạt</span>
          </button>

          {/* Cấu hình STK ngân hàng */}
          <button
            onClick={() => setIsBankSetupOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 bg-[#F8FAFC] hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 border border-slate-200/80 dark:border-slate-700 transition-colors shadow-2xs"
            title="Cài đặt thông tin tài khoản ngân hàng & QR"
          >
            <Building2 className="w-3.5 h-3.5 text-slate-500" />
            <span>STK Ngân hàng</span>
          </button>

          {/* Xuất Báo Cáo Excel */}
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-indigo-600 dark:hover:bg-indigo-700 transition-colors shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất Excel</span>
          </button>
        </div>
      </div>

      {/* ==================== 5. CLASS FILTER PILL TABS ==================== */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <button
          onClick={() => setSelectedClassId('ALL')}
          className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all shadow-2xs ${
            selectedClassId === 'ALL'
              ? 'bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE] font-bold dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800'
              : 'bg-white text-slate-600 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800'
          }`}
        >
          Tất cả lớp ({tuitionList.length})
        </button>

        {classes.map((cls) => {
          const count = tuitionList.filter((r) => r.classId === cls.id).length;
          const isSelected = selectedClassId === cls.id;
          return (
            <button
              key={cls.id}
              onClick={() => setSelectedClassId(cls.id)}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all shadow-2xs ${
                isSelected
                  ? 'bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE] font-bold dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800'
                  : 'bg-white text-slate-600 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800'
              }`}
            >
              {cls.name} {count > 0 && `(${count})`}
            </button>
          );
        })}
      </div>

      {/* ==================== 6. ACCORDION TUITION TABLE ==================== */}
      <TuitionTable
        activeStatusDropdownId={activeStatusDropdownId}
        expandedClassIds={expandedClassIds}
        fetchError={fetchError}
        fetchTuitionList={fetchTuitionList}
        formattedMonthLabel={formattedMonthLabel}
        groupedTuition={groupedTuition}
        handleOpenDetail={handleOpenDetail}
        handleOpenPayment={handleOpenPayment}
        handleOpenReceiptModal={handleOpenReceiptModal}
        handleOpenSingleAdjustment={handleOpenSingleAdjustment}
        handleQuickStatusChange={handleQuickStatusChange}
        isClassOneOnOne={isClassOneOnOne}
        loading={loading}
        navigate={navigate}
        setActiveStatusDropdownId={setActiveStatusDropdownId}
        toggleClassExpansion={toggleClassExpansion}
        tuitionList={tuitionList}
      />

      {/* ==================== 7. MODAL: TẠO PHIẾU HỌC PHÍ CHUYÊN NGHIỆP ==================== */}
      <TuitionReceiptBuilderModal
        isOpen={isInvoiceModalOpen && !!invoiceStudent}
        onClose={() => setIsInvoiceModalOpen(false)}
        student={invoiceStudent}
        selectedMonth={selectedMonth}
        bankInfo={bankInfo}
        onOpenBankSetup={() => setIsBankSetupOpen(true)}
      />

      {/* ==================== 8. MODAL: PHỤ THU & GIẢM HỌC PHÍ ==================== */}
      <AdjustmentModal
        adjustmentForm={adjustmentForm}
        formError={formError}
        groupedTuition={groupedTuition}
        handleSubmitAdjustment={handleSubmitAdjustment}
        isAdjustmentModalOpen={isAdjustmentModalOpen}
        setAdjustmentForm={setAdjustmentForm}
        setIsAdjustmentModalOpen={setIsAdjustmentModalOpen}
        submitting={submitting}
        tuitionList={tuitionList}
      />

      {/* ==================== 9. MODAL: THANH TOÁN HÀNG LOẠT ==================== */}
      <BulkPaymentModal
        bulkPaymentDate={bulkPaymentDate}
        bulkPaymentMethod={bulkPaymentMethod}
        bulkPaymentNote={bulkPaymentNote}
        bulkPaymentSelectedIds={bulkPaymentSelectedIds}
        formError={formError}
        handleSubmitBulkPayment={handleSubmitBulkPayment}
        isBulkPaymentModalOpen={isBulkPaymentModalOpen}
        isClassOneOnOne={isClassOneOnOne}
        setBulkPaymentDate={setBulkPaymentDate}
        setBulkPaymentMethod={setBulkPaymentMethod}
        setBulkPaymentNote={setBulkPaymentNote}
        setBulkPaymentSelectedIds={setBulkPaymentSelectedIds}
        setIsBulkPaymentModalOpen={setIsBulkPaymentModalOpen}
        submitting={submitting}
        tuitionList={tuitionList}
      />

      {/* ==================== 10. MODAL: GHI NHẬN THANH TOÁN ĐƠN LẺ ==================== */}
      <PaymentModal
        formError={formError}
        handleSubmitPayment={handleSubmitPayment}
        isPaymentModalOpen={isPaymentModalOpen}
        paymentForm={paymentForm}
        selectedTuition={selectedTuition}
        setIsPaymentModalOpen={setIsPaymentModalOpen}
        setPaymentForm={setPaymentForm}
        submitting={submitting}
      />

      {/* ==================== 11. MODAL: LỊCH SỬ THANH TOÁN & CHI TIẾT ==================== */}
      <TuitionHistoryModal
        handleDeleteAdjustment={handleDeleteAdjustment}
        handleOpenPayment={handleOpenPayment}
        isDetailModalOpen={isDetailModalOpen}
        selectedTuition={selectedTuition}
        setIsDetailModalOpen={setIsDetailModalOpen}
      />

      {/* ==================== 12. MODAL: CÀI ĐẶT STK NGÂN HÀNG & QR ==================== */}
      <BankSettingsModal
        bankInfo={bankInfo}
        handleSaveBankInfo={handleSaveBankInfo}
        isBankSetupOpen={isBankSetupOpen}
        setIsBankSetupOpen={setIsBankSetupOpen}
      />
    </div>
  );
};
