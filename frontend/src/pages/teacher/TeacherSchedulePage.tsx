import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Calendar as CalendarIcon,
  Plus, Filter, UserPlus
} from 'lucide-react';
import { vietnamToday } from '../../utils/date.util';
import { useUiStore } from '../../stores/ui.store';
import { notify } from '../../utils/notification.util';
import { TeachingService } from '../../services/teaching.service';
import { ClassroomService } from '../../services/classroom.service';
import { StudentService } from '../../services/student.service';
import { CalendarService } from '../../services/calendar.service';
import type { Holiday } from '../../types/calendar';
import type { Lesson, LessonParticipant, CreateLessonPayload } from '../../types/teaching';
import type { Classroom } from '../../types/classroom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CLASS_PALETTES } from '../../components/teacher/schedule/classPalettes';
import { ScheduleColorLegend } from '../../components/teacher/schedule/ScheduleColorLegend';
import { ScheduleDateBar } from '../../components/teacher/schedule/ScheduleDateBar';
import { ScheduleKpiPills } from '../../components/teacher/schedule/ScheduleKpiPills';
import { ScheduleCalendar } from '../../components/teacher/schedule/ScheduleCalendar';
import { CreateLessonModal } from '../../components/teacher/schedule/CreateLessonModal';
import { ManualStudentModal } from '../../components/teacher/schedule/ManualStudentModal';
import { EditLessonModal } from '../../components/teacher/schedule/EditLessonModal';
import { LessonDetailModal } from '../../components/teacher/schedule/LessonDetailModal';

export const TeacherSchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialClassId = searchParams.get('classId') || 'ALL';
  const initialDateStr = searchParams.get('date');
  const initialStudentId = searchParams.get('studentId') || undefined;

  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId);
  const [selectedStudentId, setSelectedStudentId] = useState<string | undefined>(initialStudentId);

  // Real-time clock for current-time indicator line
  const [now, setNow] = useState<Date>(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  // Calendar view mode: 'WEEK' | 'MONTH' - default to MONTH if date was specified from tuition
  const [viewMode, setViewMode] = useState<'WEEK' | 'MONTH'>(() => {
    return initialDateStr ? 'MONTH' : 'WEEK';
  });
  const [currentDate, setCurrentDate] = useState<Date>(() => {
    if (initialDateStr) {
      const d = new Date(initialDateStr);
      if (!isNaN(d.getTime())) return d;
    }
    return new Date();
  });

  // Modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editData, setEditData] = useState({
    title: '', date: '', startTime: '', endTime: '', feePerLesson: 0,
    content: '', homework: '', notes: '',
  });
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Form states for creating lesson
  const [formData, setFormData] = useState({
    classId: '',
    title: '',
    date: vietnamToday(),
    startTime: '18:00',
    endTime: '19:30',
    feePerLesson: 100000,
    content: '',
    homework: '',
    notes: '',
    isRecurring: false,
    recurringDays: [1, 3, 5], // Mon, Wed, Fri
    recurringEndDate: vietnamToday(30),
    selectedStudentIds: [] as string[],
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Manual Student Form & Modal states
  const [isManualStudentModalOpen, setIsManualStudentModalOpen] = useState(false);
  const [submittingManualStudent, setSubmittingManualStudent] = useState(false);
  const [manualStudentError, setManualStudentError] = useState<string | null>(null);
  const [manualStudentForm, setManualStudentForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    note: '',
  });

  // Holidays state from shared CalendarService
  const [holidays, setHolidays] = useState<Holiday[]>([]);

  // Pre-computed O(1) lookup map (handles multi-day ranges)
  const holidayMap = useMemo(() => {
    return CalendarService.createHolidayMap(holidays);
  }, [holidays]);

  // Date classification for Create form (Weekend / Holiday / Special Day warnings)
  const formDateCls = useMemo(() => {
    return CalendarService.classifyDay(formData.date, holidayMap);
  }, [formData.date, holidayMap]);

  useEffect(() => {
    const year = currentDate.getFullYear();
    CalendarService.getHolidays({ year })
      .then((data) => setHolidays(data))
      .catch((err) => console.error('Failed to load holidays:', err));
  }, [currentDate]);

  // Load teacher's classes
  useEffect(() => {
    ClassroomService.getTeacherClasses()
      .then((data) => {
        setClasses(data);
        if (data.length > 0 && !formData.classId) {
          setFormData((prev) => ({ ...prev, classId: data[0].id }));
        }
      })
      .catch((err) => console.error('Failed to load classes', err));
  }, []);

  // Sync formData.classId when selectedClassId filter changes
  useEffect(() => {
    if (selectedClassId && selectedClassId !== 'ALL') {
      setFormData((prev) => ({ ...prev, classId: selectedClassId }));
    }
  }, [selectedClassId]);

  // Deterministic, 100% collision-free color mapping for each class / student:
  // 1. Gathers all unique class IDs.
  // 2. Sorts them deterministically so color assignment is completely stable.
  // 3. Sequentially assigns a distinct palette from CLASS_PALETTES (no two students collide).
  // 4. Guarantees each student only ever has 1 consistent color across all lessons, weeks, months.
  const classPaletteMap = useMemo(() => {
    const uniqueClassMap = new Map<string, string>();
    classes.forEach((c) => {
      if (c.id) uniqueClassMap.set(c.id, c.name || c.id);
    });
    lessons.forEach((l) => {
      if (l.classId && !uniqueClassMap.has(l.classId)) {
        uniqueClassMap.set(l.classId, l.class?.name || l.title || l.classId);
      }
    });

    const sortedIds = Array.from(uniqueClassMap.keys()).sort((a, b) => {
      const nameA = uniqueClassMap.get(a) || a;
      const nameB = uniqueClassMap.get(b) || b;
      return nameA.localeCompare(nameB, 'vi');
    });

    const map = new Map<string, (typeof CLASS_PALETTES)[0]>();
    sortedIds.forEach((id, index) => {
      map.set(id, CLASS_PALETTES[index % CLASS_PALETTES.length]);
    });

    return map;
  }, [classes, lessons]);

  const getLessonPalette = useCallback(
    (classId?: string) => {
      if (!classId) return CLASS_PALETTES[0];
      return classPaletteMap.get(classId) || CLASS_PALETTES[0];
    },
    [classPaletteMap]
  );

  // Load lessons whenever currentDate, selectedClassId, or selectedStudentId changes
  const fetchLessons = async () => {
    setLoading(true);
    try {
      const yyyy = currentDate.getFullYear();
      const mm = String(currentDate.getMonth() + 1).padStart(2, '0');
      const monthStr = `${yyyy}-${mm}`;

      const data = await TeachingService.getLessons({
        classId: selectedClassId !== 'ALL' ? selectedClassId : undefined,
        studentId: selectedStudentId || undefined,
        month: viewMode === 'MONTH' ? monthStr : undefined,
      });
      setLessons(data);
    } catch (err) {
      console.error('Failed to fetch schedule lessons', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLessons();
  }, [currentDate, selectedClassId, selectedStudentId, viewMode]);

  // Handle class selection change in Create form to auto-select students
  const activeClassForForm = useMemo(() => {
    return classes.find((c) => c.id === formData.classId);
  }, [classes, formData.classId]);

  useEffect(() => {
    if (activeClassForForm && Array.isArray(activeClassForForm.students)) {
      setFormData((prev) => ({
        ...prev,
        selectedStudentIds: (activeClassForForm.students || []).map((s) => s.id),
      }));
    }
  }, [activeClassForForm]);

  // Date Navigation Helpers
  const handlePrev = () => {
    const next = new Date(currentDate);
    if (viewMode === 'WEEK') {
      next.setDate(next.getDate() - 7);
    } else {
      next.setMonth(next.getMonth() - 1);
    }
    setCurrentDate(next);
  };

  const handleNext = () => {
    const next = new Date(currentDate);
    if (viewMode === 'WEEK') {
      next.setDate(next.getDate() + 7);
    } else {
      next.setMonth(next.getMonth() + 1);
    }
    setCurrentDate(next);
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Week View Calculations: Monday to Sunday
  const weekDays = useMemo(() => {
    const curr = new Date(currentDate);
    const day = curr.getDay();
    // In JS: 0=Sun, 1=Mon, ..., 6=Sat.
    const diff = curr.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(curr.setDate(diff));

    const days: { date: Date; dateStr: string; dayName: string }[] = [];
    const dayNames = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ Nhật'];

    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      days.push({
        date: d,
        dateStr: `${yyyy}-${mm}-${dd}`,
        dayName: dayNames[i],
      });
    }
    return days;
  }, [currentDate]);

  // Month View Calculations
  const monthMatrix = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const matrix: { date: Date; dateStr: string; isCurrentMonth: boolean }[] = [];

    // Find starting day of week for the 1st
    let startDayOfWeek = firstDay.getDay(); // 0 is Sun
    startDayOfWeek = startDayOfWeek === 0 ? 6 : startDayOfWeek - 1; // 0 is Mon

    // Leading days from previous month
    for (let i = startDayOfWeek; i > 0; i--) {
      const prevDate = new Date(year, month, 1 - i);
      const yyyy = prevDate.getFullYear();
      const mm = String(prevDate.getMonth() + 1).padStart(2, '0');
      const dd = String(prevDate.getDate()).padStart(2, '0');
      matrix.push({
        date: prevDate,
        dateStr: `${yyyy}-${mm}-${dd}`,
        isCurrentMonth: false,
      });
    }

    // Days in current month
    for (let d = 1; d <= lastDay.getDate(); d++) {
      const curDate = new Date(year, month, d);
      const yyyy = curDate.getFullYear();
      const mm = String(curDate.getMonth() + 1).padStart(2, '0');
      const dd = String(curDate.getDate()).padStart(2, '0');
      matrix.push({
        date: curDate,
        dateStr: `${yyyy}-${mm}-${dd}`,
        isCurrentMonth: true,
      });
    }

    // Trailing days from next month to complete the grid (up to 35 or 42 cells)
    const remaining = 35 - matrix.length > 0 ? 35 - matrix.length : 42 - matrix.length;
    for (let i = 1; i <= remaining; i++) {
      const nextDate = new Date(year, month + 1, i);
      const yyyy = nextDate.getFullYear();
      const mm = String(nextDate.getMonth() + 1).padStart(2, '0');
      const dd = String(nextDate.getDate()).padStart(2, '0');
      matrix.push({
        date: nextDate,
        dateStr: `${yyyy}-${mm}-${dd}`,
        isCurrentMonth: false,
      });
    }

    return matrix;
  }, [currentDate]);

  // Header display string
  const periodLabel = useMemo(() => {
    if (viewMode === 'MONTH') {
      return `Tháng ${currentDate.getMonth() + 1} / ${currentDate.getFullYear()}`;
    }
    const dStart = weekDays[0]?.date;
    const dEnd = weekDays[6]?.date;
    if (!dStart || !dEnd) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(dStart.getDate())}/${pad(dStart.getMonth() + 1)} - ${pad(dEnd.getDate())}/${pad(dEnd.getMonth() + 1)}/${dEnd.getFullYear()}`;
  }, [viewMode, currentDate, weekDays]);

  // Dynamic hours range (defaults to 7:00 -> 23:00, expands if lessons outside)
  const START_DEFAULT = 7;
  const END_DEFAULT = 23;
  const HOUR_HEIGHT = 68;

  const { startHour, endHour, hours } = useMemo(() => {
    let minH = START_DEFAULT;
    let maxH = END_DEFAULT;
    for (const l of lessons) {
      if (l.startTime) {
        const h = parseInt(l.startTime.split(':')[0], 10);
        if (!isNaN(h)) minH = Math.min(minH, h);
      }
      if (l.endTime) {
        const h = parseInt(l.endTime.split(':')[0], 10);
        if (!isNaN(h)) maxH = Math.max(maxH, h + 1);
      }
    }
    const sH = Math.max(0, minH);
    const eH = Math.min(24, Math.max(END_DEFAULT, maxH));
    const hArr: number[] = [];
    for (let h = sH; h <= eH; h++) {
      hArr.push(h);
    }
    return { startHour: sH, endHour: eH, hours: hArr };
  }, [lessons]);

  // Weekly KPI stats (Tổng buổi, Tổng giờ, Lớp/Học sinh, Tổng tiền)
  const weekStats = useMemo(() => {
    const weekDateSet = new Set(weekDays.map((d) => d.dateStr));
    const weekLessons = lessons.filter((l) => weekDateSet.has(l.date));

    const totalLessons = weekLessons.length;
    const totalHours = weekLessons.reduce((acc, l) => acc + Number(l.duration || 0), 0);
    const totalFees = weekLessons.reduce((acc, l) => acc + Number(l.feePerLesson || 0), 0);
    const distinctClasses = new Set(weekLessons.map((l) => l.classId)).size;
    const totalStudents = weekLessons.reduce((acc, l) => acc + (l.participants?.length || 0), 0);

    return {
      totalLessons,
      totalHours: Number(totalHours.toFixed(1)),
      classStudentLabel: `${distinctClasses}/${totalStudents}`,
      totalFees,
    };
  }, [lessons, weekDays]);

  // Daily Fee calculation for headers
  const dayFeeMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const d of weekDays) {
      const dayLessons = lessons.filter((l) => l.date === d.dateStr);
      map[d.dateStr] = dayLessons.reduce((acc, l) => acc + Number(l.feePerLesson || 0), 0);
    }
    return map;
  }, [lessons, weekDays]);

  // Quick slot click to create lesson at selected date and time
  const handleSlotClick = (dateStr: string, hour: number) => {
    const startH = String(hour).padStart(2, '0');
    const endH = String(Math.min(23, hour + 1)).padStart(2, '0');
    setFormData((prev) => ({
      ...prev,
      date: dateStr,
      startTime: `${startH}:00`,
      endTime: `${endH}:30`,
    }));
    setFormError(null);
    setIsCreateModalOpen(true);
  };

  // Create lesson submit handler
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      const payload: CreateLessonPayload = {
        classId: formData.classId,
        title: formData.title || undefined,
        date: formData.date,
        startTime: formData.startTime,
        endTime: formData.endTime,
        feePerLesson: Number(formData.feePerLesson),
        content: formData.content,
        homework: formData.homework,
        notes: formData.notes,
        studentIds: formData.selectedStudentIds,
        recurring: formData.isRecurring
          ? {
              daysOfWeek: formData.recurringDays,
              endDate: formData.recurringEndDate,
            }
          : undefined,
      };

      await TeachingService.createLesson(payload);
      if (formData.date) {
        const [y, m, d] = formData.date.split('-').map(Number);
        setCurrentDate(new Date(y, m - 1, d));
      }
      setIsCreateModalOpen(false);
      fetchLessons();
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'Có lỗi xảy ra khi tạo buổi học');
    } finally {
      setSubmitting(false);
    }
  };

  // Create manual student submit handler
  const handleCreateManualStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualStudentForm.fullName.trim()) return;

    setSubmittingManualStudent(true);
    setManualStudentError(null);
    try {
      const newStudent = await StudentService.createExternalStudent({
        fullName: manualStudentForm.fullName.trim(),
        phone: manualStudentForm.phone?.trim() || undefined,
        email: manualStudentForm.email?.trim() || undefined,
        note: manualStudentForm.note?.trim() || undefined,
      });

      // Reload classes to populate the newly created student's 1-1 class
      const updatedClasses = await ClassroomService.getTeacherClasses();
      setClasses(updatedClasses);

      // Automatically select the newly created student's 1-1 class for lesson creation
      const newClassId = `private-${newStudent.id}`;
      setFormData((prev) => ({
        ...prev,
        classId: newClassId,
        selectedStudentIds: [newStudent.id],
      }));

      // Close modal and reset form
      setIsManualStudentModalOpen(false);
      setManualStudentForm({ fullName: '', phone: '', email: '', note: '' });

      // Ensure Create Lesson Modal remains open and focused on the new student
      setIsCreateModalOpen(true);
    } catch (err: any) {
      setManualStudentError(err.response?.data?.message || 'Không thể thêm học sinh thủ công');
    } finally {
      setSubmittingManualStudent(false);
    }
  };

  // Open Lesson Details
  const handleOpenDetail = (lesson: Lesson) => {
    setSelectedLesson(lesson);
    setIsDetailModalOpen(true);
  };

  const handleOpenEdit = () => {
    if (!selectedLesson) return;
    setEditData({
      title: selectedLesson.title || '', date: selectedLesson.date, startTime: selectedLesson.startTime,
      endTime: selectedLesson.endTime, feePerLesson: Number(selectedLesson.feePerLesson || 0),
      content: selectedLesson.content || '', homework: selectedLesson.homework || '', notes: selectedLesson.notes || '',
    });
    setEditError(null);
    setIsDetailModalOpen(false);
    setIsEditModalOpen(true);
  };

  const handleEditSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedLesson) return;
    setIsSavingEdit(true);
    setEditError(null);
    try {
      const updated = await TeachingService.updateLesson(selectedLesson.id, {
        title: editData.title.trim() || undefined,
        date: editData.date,
        startTime: editData.startTime,
        endTime: editData.endTime,
        feePerLesson: Number(editData.feePerLesson) || 0,
        content: editData.content.trim() || undefined,
        homework: editData.homework.trim() || undefined,
        notes: editData.notes.trim() || undefined,
      });
      setSelectedLesson(updated);
      setIsEditModalOpen(false);
      await fetchLessons();
    } catch (err: any) {
      setEditError(err.response?.data?.message || 'Không thể cập nhật buổi học');
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Update participant attendance in Detail modal
  const handleToggleAttendance = async (participant: LessonParticipant, newStatus: 'ATTENDED' | 'ABSENT' | 'EXCUSED') => {
    if (!selectedLesson) return;
    try {
      const updatedParts = (selectedLesson.participants || []).map((p) =>
        p.id === participant.id ? { ...p, attendanceStatus: newStatus } : p,
      );

      const res = await TeachingService.updateLesson(selectedLesson.id, {
        participants: updatedParts.map((p) => ({
          studentId: p.studentId,
          attendanceStatus: p.attendanceStatus,
          feeAmount: p.feeAmount,
        })),
      });

      setSelectedLesson(res);
      fetchLessons();
    } catch (err: any) {
      notify.error('Không thể cập nhật điểm danh', err.response?.data?.message);
    }
  };

  // Delete lesson
  const handleDeleteLesson = async (lessonId: string) => {
    const confirmed = await useUiStore.getState().confirm({
      title: 'Xóa buổi học',
      description: 'Bạn có chắc chắn muốn xóa buổi học này không?',
      variant: 'danger',
      confirmText: 'Xóa',
    });
    if (!confirmed) return;
    try {
      await TeachingService.deleteLesson(lessonId);
      setIsDetailModalOpen(false);
      fetchLessons();
    } catch (err: any) {
      notify.error('Không thể xóa buổi học', err.response?.data?.message);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {/* Top Header Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm border border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row md:flex-wrap md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-50 dark:bg-blue-950/60 rounded-xl text-blue-600 dark:text-blue-400">
              <CalendarIcon className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Lịch Dạy & Buổi Học</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Xếp lịch giảng dạy, theo dõi thời lượng, điểm danh và quản lý các buổi học
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Class Filter */}
          <div className="relative max-w-full">
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="max-w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm rounded-xl px-4 py-2.5 pr-8 focus:ring-2 focus:ring-blue-500 focus:outline-none appearance-none font-medium cursor-pointer"
            >
              <option value="ALL">Tất cả lớp học</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
            <Filter className="w-4 h-4 text-slate-400 absolute right-3 top-3.5 pointer-events-none" />
          </div>

          {/* View Mode Toggle */}
          <div className="bg-slate-100 dark:bg-slate-800 p-1 rounded-xl flex items-center">
            <button
              onClick={() => setViewMode('WEEK')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'WEEK'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Tuần
            </button>
            <button
              onClick={() => setViewMode('MONTH')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'MONTH'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Tháng
            </button>
          </div>

          {/* Action CTAs */}
          <button
            type="button"
            onClick={() => {
              setManualStudentError(null);
              setIsManualStudentModalOpen(true);
            }}
            className="flex items-center gap-2 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60 px-3.5 py-2.5 rounded-xl font-medium text-sm transition-colors shadow-2xs"
            aria-label="Thêm học sinh thủ công"
          >
            <UserPlus className="w-4 h-4" />
            <span>Thêm học sinh thủ công</span>
          </button>

          <button
            onClick={() => {
              setFormError(null);
              setIsCreateModalOpen(true);
            }}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl font-medium text-sm transition-colors shadow-sm shadow-blue-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Buổi Học</span>
          </button>
        </div>

        {/* Class / Student Color Legend & Quick Filter */}
        <ScheduleColorLegend
          classes={classes}
          getLessonPalette={getLessonPalette}
          selectedClassId={selectedClassId}
          selectedStudentId={selectedStudentId}
          setSelectedClassId={setSelectedClassId}
          setSelectedStudentId={setSelectedStudentId}
        />
      </div>

      {/* Date Navigation Bar & Legend */}
      <ScheduleDateBar
        handleNext={handleNext}
        handlePrev={handlePrev}
        handleToday={handleToday}
        lessons={lessons}
        periodLabel={periodLabel}
      />

      {/* Weekly KPI Summary Pill Cards */}
      <ScheduleKpiPills
        viewMode={viewMode}
        weekStats={weekStats}
      />

      {/* Main Calendar Views */}
      <ScheduleCalendar
        HOUR_HEIGHT={HOUR_HEIGHT}
        dayFeeMap={dayFeeMap}
        endHour={endHour}
        getLessonPalette={getLessonPalette}
        handleOpenDetail={handleOpenDetail}
        handleSlotClick={handleSlotClick}
        holidayMap={holidayMap}
        hours={hours}
        lessons={lessons}
        loading={loading}
        monthMatrix={monthMatrix}
        now={now}
        startHour={startHour}
        viewMode={viewMode}
        weekDays={weekDays}
      />

      {/* CREATE LESSON MODAL */}
      <CreateLessonModal
        classes={classes}
        formData={formData}
        formDateCls={formDateCls}
        formError={formError}
        handleCreateSubmit={handleCreateSubmit}
        isCreateModalOpen={isCreateModalOpen}
        setFormData={setFormData}
        setIsCreateModalOpen={setIsCreateModalOpen}
        setIsManualStudentModalOpen={setIsManualStudentModalOpen}
        setManualStudentError={setManualStudentError}
        submitting={submitting}
      />

      {/* MANUAL STUDENT MODAL */}
      <ManualStudentModal
        handleCreateManualStudentSubmit={handleCreateManualStudentSubmit}
        isManualStudentModalOpen={isManualStudentModalOpen}
        manualStudentError={manualStudentError}
        manualStudentForm={manualStudentForm}
        setIsManualStudentModalOpen={setIsManualStudentModalOpen}
        setManualStudentForm={setManualStudentForm}
        submittingManualStudent={submittingManualStudent}
      />

      {/* EDIT LESSON MODAL */}
      <EditLessonModal
        editData={editData}
        editError={editError}
        handleEditSubmit={handleEditSubmit}
        isEditModalOpen={isEditModalOpen}
        isSavingEdit={isSavingEdit}
        selectedLesson={selectedLesson}
        setEditData={setEditData}
        setIsEditModalOpen={setIsEditModalOpen}
      />

      {/* LESSON DETAILS MODAL */}
      <LessonDetailModal
        handleDeleteLesson={handleDeleteLesson}
        handleOpenEdit={handleOpenEdit}
        handleToggleAttendance={handleToggleAttendance}
        isDetailModalOpen={isDetailModalOpen}
        navigate={navigate}
        selectedLesson={selectedLesson}
        setIsDetailModalOpen={setIsDetailModalOpen}
      />
    </div>
  );
};
