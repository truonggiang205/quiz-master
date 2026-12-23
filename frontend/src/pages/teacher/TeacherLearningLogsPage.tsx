import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  FileText,
  Plus,
  Download,
  Upload, Calendar, Image as ImageIcon,
  ChevronLeft,
  ChevronRight, Settings2
} from 'lucide-react';
import html2canvas from 'html2canvas';
import { vietnamMonth } from '../../utils/date.util';
import { notify } from '../../utils/notification.util';
import { TeachingService } from '../../services/teaching.service';
import { ClassroomService } from '../../services/classroom.service';
import { UserAvatar } from '../../components/common/UserAvatar';
import { resolveAvatarUrl } from '../../utils/avatar.util';
import type { LearningLog, Lesson, SaveLearningLogPayload } from '../../types/teaching';
import type { Classroom } from '../../types/classroom';
import { useSearchParams } from 'react-router-dom';
import { downloadBlob } from '../../utils/download.util';
import type { ColumnPreferences, RosterStudent } from '../../components/teacher/learning-logs/types';
import { LogRosterPanel } from '../../components/teacher/learning-logs/LogRosterPanel';
import { LogJournalCard } from '../../components/teacher/learning-logs/LogJournalCard';
import { LogExportDocument } from '../../components/teacher/learning-logs/LogExportDocument';
import { LogImagePreviewModal } from '../../components/teacher/learning-logs/LogImagePreviewModal';
import { LogEditModal } from '../../components/teacher/learning-logs/LogEditModal';
import { LogImportModal } from '../../components/teacher/learning-logs/LogImportModal';

const CLASS_ACCENT_COLORS = [
  '#6366F1', // indigo
  '#3B82F6', // blue
  '#10B981', // emerald
  '#8B5CF6', // purple
  '#F59E0B', // amber
  '#EC4899', // pink
  '#06B6D4', // cyan
];

export const TeacherLearningLogsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialLessonId = searchParams.get('lessonId') || '';
  const initialClassId = searchParams.get('classId') || 'ALL';

  const [logs, setLogs] = useState<LearningLog[]>([]);
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);

  // Active student selection
  const [activeStudentId, setActiveStudentId] = useState<string>('');

  // Month state (YYYY-MM)
  const [selectedMonth, setSelectedMonth] = useState<string>(
    vietnamMonth(),
  );

  // Filters
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId);
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [filterLessonId, setFilterLessonId] = useState<string>(initialLessonId);

  // Column preferences
  const [columns, setColumns] = useState<ColumnPreferences>({
    fee: true,
    content: true,
    homework: true,
    attitude: true,
    comment: true,
    note: true,
  });
  const [isColumnPickerOpen, setIsColumnPickerOpen] = useState(false);

  // Accordion state for class groups in left sidebar
  const [expandedClasses, setExpandedClasses] = useState<Record<string, boolean>>({});

  // Modals
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isImagePreviewOpen, setIsImagePreviewOpen] = useState(false);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [isExportingImage, setIsExportingImage] = useState(false);
  const [selectedLog, setSelectedLog] = useState<LearningLog | null>(null);

  // Log Edit Form
  const [editFormData, setEditFormData] = useState<SaveLearningLogPayload>({
    lessonId: '',
    studentId: '',
    content: '',
    homework: '',
    attitude: 'Tốt',
    comment: '',
    note: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Responsive layout state (breakpoint at lg: 1024px)
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 1024;
    }
    return false;
  });

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 1024);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Excel Import State
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ successCount: number; errors: string[] } | null>(null);

  // Ref for DOM snapshot capture
  const captureRef = useRef<HTMLDivElement>(null);
  const exportDocRef = useRef<HTMLDivElement>(null);
  const columnPickerRef = useRef<HTMLDivElement>(null);

  // Close column picker on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (columnPickerRef.current && !columnPickerRef.current.contains(e.target as Node)) {
        setIsColumnPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Load teacher classes
  useEffect(() => {
    ClassroomService.getTeacherClasses()
      .then((data) => {
        setClasses(data);
        const initExpanded: Record<string, boolean> = {};
        data.forEach((c) => {
          initExpanded[c.id] = true;
        });
        setExpandedClasses(initExpanded);
      })
      .catch((err) => console.error('Failed to load classes', err));
  }, []);

  // Load teacher lessons for the selected month and class
  useEffect(() => {
    TeachingService.getLessons({
      classId: selectedClassId !== 'ALL' ? selectedClassId : undefined,
      month: selectedMonth || undefined,
    })
      .then((data) => setLessons(data))
      .catch((err) => console.error('Failed to load lessons', err));
  }, [selectedClassId, selectedMonth]);

  // Fetch logs
  const fetchLogs = async () => {
    setLoading(true);
    try {
      const data = await TeachingService.getLogs({
        month: selectedMonth || undefined,
        classId: selectedClassId !== 'ALL' ? selectedClassId : undefined,
        lessonId: filterLessonId || undefined,
        search: searchKeyword || undefined,
      });
      setLogs(data);
    } catch (err) {
      console.error('Failed to fetch learning logs', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [selectedMonth, selectedClassId, filterLessonId, searchKeyword]);

  // Build full list of students across classes and logs
  const rosterStudents = useMemo(() => {
    const studentMap = new Map<string, RosterStudent>();

    const upsertStudent = (
      id: string,
      data: {
        name: string;
        email?: string;
        avatar?: string | null;
        className: string;
        classId: string;
        subject?: string;
        accentColor?: string;
      },
    ) => {
      const cleanAvatar = resolveAvatarUrl(data.avatar) || (data as any).avatar || undefined;
      const existing = studentMap.get(id);
      if (!existing) {
        studentMap.set(id, {
          id,
          name: data.name,
          email: data.email,
          avatar: cleanAvatar,
          className: data.className,
          classId: data.classId,
          subject: data.subject,
          accentColor: data.accentColor,
        });
      } else {
        if (!existing.avatar && cleanAvatar) {
          existing.avatar = cleanAvatar;
        }
        if (!existing.email && data.email) {
          existing.email = data.email;
        }
      }
    };

    // 1. Add students from loaded classes
    classes.forEach((cls, classIdx) => {
      const accent = CLASS_ACCENT_COLORS[classIdx % CLASS_ACCENT_COLORS.length];
      if (cls.students && cls.students.length > 0) {
        cls.students.forEach((s) => {
          upsertStudent(s.id, {
            name: s.name,
            email: s.email,
            avatar: resolveAvatarUrl(s) || s.avatar,
            className: cls.name,
            classId: cls.id,
            subject: cls.subject || 'Tổng hợp',
            accentColor: accent,
          });
        });
      }
    });

    // 2. Add students found in logs (e.g. from tests or historical records)
    logs.forEach((log) => {
      if (log.student) {
        upsertStudent(log.student.id, {
          name: log.student.name || (log.student as any).fullName || 'Học sinh',
          email: log.student.email,
          avatar: resolveAvatarUrl(log.student) || log.student.avatar,
          className: log.class?.name || 'Lớp học',
          classId: log.classId,
          subject: log.class?.subject || 'Tổng hợp',
          accentColor: CLASS_ACCENT_COLORS[0],
        });
      }
    });

    // 3. Add students found in lesson participants
    lessons.forEach((l) => {
      if (l.participants) {
        l.participants.forEach((p) => {
          if (p.student) {
            upsertStudent(p.student.id, {
              name: p.student.name || (p.student as any).fullName || 'Học sinh',
              email: p.student.email,
              avatar: resolveAvatarUrl(p.student) || p.student.avatar,
              className: l.class?.name || 'Lớp học',
              classId: l.classId,
              subject: l.class?.subject || 'Tổng hợp',
              accentColor: CLASS_ACCENT_COLORS[1],
            });
          }
        });
      }
    });

    return Array.from(studentMap.values());
  }, [classes, logs, lessons]);

  // Set default active student
  useEffect(() => {
    if (activeStudentId && rosterStudents.some((s) => s.id === activeStudentId)) {
      return;
    }
    // If a search keyword matches a log, prioritize that log's student
    if (searchKeyword && logs.length > 0) {
      const match = logs.find(
        (l) =>
          l.content?.toLowerCase().includes(searchKeyword.toLowerCase()) ||
          l.student?.name?.toLowerCase().includes(searchKeyword.toLowerCase()),
      );
      if (match?.student?.id) {
        setActiveStudentId(match.student.id);
        return;
      }
    }
    // Or if logs exist, default to first student with log
    if (logs.length > 0 && logs[0].student?.id) {
      setActiveStudentId(logs[0].student.id);
      return;
    }
    // Otherwise first roster student
    if (rosterStudents.length > 0) {
      setActiveStudentId(rosterStudents[0].id);
    }
  }, [rosterStudents, logs, searchKeyword]);

  // Filter roster students by search keyword and class filter
  const visibleStudents = useMemo(() => {
    return rosterStudents.filter((student) => {
      if (selectedClassId !== 'ALL' && student.classId !== selectedClassId) {
        return false;
      }
      if (searchKeyword.trim()) {
        const query = searchKeyword.toLowerCase();
        const matchesName = (student.name || '').toLowerCase().includes(query);
        const matchesEmail = student.email ? student.email.toLowerCase().includes(query) : false;
        const matchesSubject = student.subject ? student.subject.toLowerCase().includes(query) : false;
        const matchesClass = (student.className || '').toLowerCase().includes(query);
        const matchesLog = logs.some(
          (l) =>
            l.studentId === student.id &&
            (l.content?.toLowerCase().includes(query) ||
              l.homework?.toLowerCase().includes(query) ||
              l.comment?.toLowerCase().includes(query)),
        );
        return matchesName || matchesEmail || matchesSubject || matchesClass || matchesLog;
      }
      return true;
    });
  }, [rosterStudents, selectedClassId, searchKeyword, logs]);

  // Group visible students by class
  const classGroups = useMemo(() => {
    const map = new Map<string, { classId: string; className: string; accentColor: string; students: RosterStudent[] }>();
    visibleStudents.forEach((student) => {
      if (!map.has(student.classId)) {
        map.set(student.classId, {
          classId: student.classId,
          className: student.className,
          accentColor: student.accentColor || '#6366F1',
          students: [],
        });
      }
      map.get(student.classId)!.students.push(student);
    });
    return Array.from(map.values());
  }, [visibleStudents]);

  // Active student object
  const activeStudent = useMemo(() => {
    return (
      rosterStudents.find((s) => s.id === activeStudentId) ||
      (rosterStudents.length > 0 ? rosterStudents[0] : null)
    );
  }, [rosterStudents, activeStudentId]);

  // Student descriptive subtitle (e.g. Gia sư cá nhân • Kèm 1-1: Hà Trường Giang)
  const studentSubtitle = useMemo(() => {
    if (!activeStudent) return 'Theo dõi tiến trình bài tập và nhận xét';
    if (activeStudent.subject && activeStudent.subject !== 'Tổng hợp') {
      return `${activeStudent.subject} • ${activeStudent.className}`;
    }
    if (activeStudent.className.toLowerCase().includes('kèm 1-1')) {
      return `Gia sư cá nhân • ${activeStudent.className}`;
    }
    return `${activeStudent.subject || 'Tổng hợp'} • ${activeStudent.className}`;
  }, [activeStudent]);

  // Horizontal student tabs: students from the active student's class, or all visible students
  const stripStudents = useMemo(() => {
    if (!activeStudent) return visibleStudents;
    const sameClass = visibleStudents.filter((s) => s.classId === activeStudent.classId);
    return sameClass.length > 0 ? sameClass : visibleStudents;
  }, [visibleStudents, activeStudent]);

  // Switch student index
  const handleShiftStudent = (delta: number) => {
    if (stripStudents.length === 0) return;
    const currentIdx = stripStudents.findIndex((s) => s.id === activeStudentId);
    let newIdx = currentIdx + delta;
    if (newIdx < 0) newIdx = stripStudents.length - 1;
    if (newIdx >= stripStudents.length) newIdx = 0;
    setActiveStudentId(stripStudents[newIdx].id);
  };

  // Build sessions table rows for active student in the selected month
  const studentSessions = useMemo(() => {
    if (!activeStudent) return [];

    // Filter lessons belonging to this student in selected month
    const matchedLessons = lessons.filter((lesson) => {
      if (selectedMonth && !lesson.date.startsWith(selectedMonth)) return false;
      const isParticipant = lesson.participants?.some((p) => p.studentId === activeStudent.id);
      const isPrivate = lesson.classId === `private-${activeStudent.id}`;
      const isSameClass = lesson.classId === activeStudent.classId;
      return isParticipant || isPrivate || isSameClass;
    });

    matchedLessons.sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      if (cmp !== 0) return cmp;
      return (a.startTime || '').localeCompare(b.startTime || '');
    });

    const rows = matchedLessons.map((lesson, idx) => {
      const log =
        logs.find((l) => l.lessonId === lesson.id && l.studentId === activeStudent.id) ||
        lesson.learningLogs?.find((l) => l.studentId === activeStudent.id);

      return {
        index: idx + 1,
        lesson,
        log,
        lessonId: lesson.id,
        date: lesson.date,
        startTime: lesson.startTime,
        endTime: lesson.endTime,
        fee: lesson.feePerLesson,
        content: log?.content || lesson.content || '',
        homework: log?.homework || lesson.homework || '',
        attitude: log?.attitude || '-',
        comment: log?.comment || '',
        note: log?.note || lesson.notes || '',
      };
    });

    // Check if there are logs in `logs` for this student that did not match a lesson in `matchedLessons`
    const coveredLessonIds = new Set(rows.map((r) => r.lessonId));
    const extraLogs = logs.filter(
      (l) =>
        l.studentId === activeStudent.id &&
        (!selectedMonth || (l.lesson?.date && l.lesson.date.startsWith(selectedMonth))) &&
        !coveredLessonIds.has(l.lessonId),
    );

    extraLogs.forEach((l) => {
      rows.push({
        index: rows.length + 1,
        lesson: l.lesson as Lesson,
        log: l,
        lessonId: l.lessonId,
        date: l.lesson?.date || '',
        startTime: l.lesson?.startTime || '08:00',
        endTime: l.lesson?.endTime || '10:00',
        fee: l.lesson?.feePerLesson || 0,
        content: l.content || '',
        homework: l.homework || '',
        attitude: l.attitude || 'Tốt',
        comment: l.comment || '',
        note: l.note || '',
      });
    });

    return rows;
  }, [activeStudent, lessons, logs, selectedMonth]);

  // Filtered rows if search keyword is present
  const displayedSessions = useMemo(() => {
    if (!searchKeyword.trim()) return studentSessions;
    const query = searchKeyword.toLowerCase();
    return studentSessions.filter(
      (s) =>
        s.content.toLowerCase().includes(query) ||
        s.homework.toLowerCase().includes(query) ||
        s.comment.toLowerCase().includes(query) ||
        s.note.toLowerCase().includes(query) ||
        activeStudent?.name.toLowerCase().includes(query),
    );
  }, [studentSessions, searchKeyword, activeStudent]);

  // Calculate total fee of the student in the selected month
  const totalFeeInMonth = useMemo(() => {
    return studentSessions.reduce((acc, s) => acc + (s.fee || 0), 0);
  }, [studentSessions]);

  // Month navigation helpers
  const shiftMonth = (delta: number) => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    const newY = d.getFullYear();
    const newM = String(d.getMonth() + 1).padStart(2, '0');
    setSelectedMonth(`${newY}-${newM}`);
  };

  const formattedMonthLabel = useMemo(() => {
    if (!selectedMonth) return 'Tất cả các tháng';
    const [y, m] = selectedMonth.split('-').map(Number);
    return `Tháng ${m}/${y}`;
  }, [selectedMonth]);

  // Format Day of Week in Vietnamese
  const getDayOfWeekName = (dateStr: string): string => {
    if (!dateStr) return '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const day = date.getDay();
    switch (day) {
      case 0:
        return 'CN';
      case 1:
        return 'Thứ 2';
      case 2:
        return 'Thứ 3';
      case 3:
        return 'Thứ 4';
      case 4:
        return 'Thứ 5';
      case 5:
        return 'Thứ 6';
      case 6:
        return 'Thứ 7';
      default:
        return '';
    }
  };

  const formatDayMonth = (dateStr: string): string => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length >= 3) {
      return `${parts[2]}/${parts[1]}`;
    }
    return dateStr;
  };

  const formatCurrency = (val?: number): string => {
    if (val == null || isNaN(val)) return '0 ₫';
    return new Intl.NumberFormat('vi-VN').format(val) + ' ₫';
  };

  // Open Edit / Create Log Modal
  const handleOpenEdit = (sessionOrLog?: any) => {
    setFormError(null);
    if (sessionOrLog && sessionOrLog.lessonId) {
      const existingLog = sessionOrLog.log;
      setSelectedLog(existingLog || null);
      setEditFormData({
        lessonId: sessionOrLog.lessonId,
        studentId: activeStudent?.id || sessionOrLog.log?.studentId || '',
        content: existingLog?.content || sessionOrLog.content || '',
        homework: existingLog?.homework || sessionOrLog.homework || '',
        attitude: existingLog?.attitude || (sessionOrLog.attitude !== '-' ? sessionOrLog.attitude : 'Tốt'),
        comment: existingLog?.comment || sessionOrLog.comment || '',
        note: existingLog?.note || sessionOrLog.note || '',
      });
    } else if (sessionOrLog && sessionOrLog.id) {
      setSelectedLog(sessionOrLog);
      setEditFormData({
        lessonId: sessionOrLog.lessonId,
        studentId: sessionOrLog.studentId,
        content: sessionOrLog.content || '',
        homework: sessionOrLog.homework || '',
        attitude: sessionOrLog.attitude || 'Tốt',
        comment: sessionOrLog.comment || '',
        note: sessionOrLog.note || '',
      });
    } else {
      setSelectedLog(null);
      const defaultLesson = lessons[0];
      const defaultStudent = activeStudent?.id || defaultLesson?.participants?.[0]?.studentId || '';
      setEditFormData({
        lessonId: defaultLesson?.id || '',
        studentId: defaultStudent,
        content: '',
        homework: '',
        attitude: 'Tốt',
        comment: '',
        note: '',
      });
    }
    setIsEditModalOpen(true);
  };

  // Save log submit
  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await TeachingService.saveLog(editFormData);
      setIsEditModalOpen(false);
      fetchLogs();
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'Có lỗi xảy ra khi lưu nhật ký');
    } finally {
      setSubmitting(false);
    }
  };

  // Export Excel
  const handleExportExcel = async () => {
    try {
      const blob = await TeachingService.exportLogs({
        month: selectedMonth || undefined,
        classId: selectedClassId !== 'ALL' ? selectedClassId : undefined,
        studentId: activeStudent?.id || undefined,
      });

      // Format clean, standardized filename according to education report standards
      let fileName = 'NhatKyHocTap';
      if (activeStudent?.name) {
        const cleanName = activeStudent.name
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd')
          .replace(/Đ/g, 'D')
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .replace(/_+/g, '_')
          .replace(/^_|_$/g, '');
        if (cleanName) {
          fileName += `_${cleanName}`;
        }
        if (selectedMonth) {
          fileName += `_${selectedMonth}`;
        }
      } else if (selectedMonth && /^\d{4}-\d{2}$/.test(selectedMonth)) {
        const [y, m] = selectedMonth.split('-');
        fileName += `_Thang${m}_${y}`;
      } else if (selectedMonth) {
        fileName += `_${selectedMonth}`;
      } else {
        fileName += '_TatCa';
      }
      fileName += '.xlsx';

      downloadBlob(blob, fileName);
    } catch (err) {
      console.error('Failed to export logs', err);
      notify.error('Không thể xuất file Excel');
    }
  };

  // Import Excel
  const handleImportExcel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) return;

    setImporting(true);
    setImportResult(null);
    try {
      const res = await TeachingService.importLogs(importFile);
      setImportResult(res);
      fetchLogs();
    } catch (err: any) {
      notify.error('Lỗi khi nhập file Excel', err.response?.data?.message);
    } finally {
      setImporting(false);
    }
  };

  // Export image preview using html2canvas on dedicated export document
  const handleGenerateImage = async () => {
    setIsExportingImage(true);
    // Allow state update to mount exportDocRef
    await new Promise((resolve) => setTimeout(resolve, 80));

    const targetElement = exportDocRef.current || captureRef.current;
    if (!targetElement) {
      setIsExportingImage(false);
      return;
    }
    try {
      // 1. Wait for document fonts to be ready
      if (document.fonts) {
        await document.fonts.ready;
      }
      // 2. Wait for all images inside targetElement to finish loading
      const images = Array.from(targetElement.querySelectorAll('img'));
      await Promise.all(
        images.map((img) => {
          if (img.complete) return Promise.resolve(true);
          return new Promise((resolve) => {
            img.onload = () => resolve(true);
            img.onerror = () => resolve(false);
          });
        }),
      );

      // 3. Small tick to allow layout stabilization
      await new Promise((resolve) => setTimeout(resolve, 100));

      const canvas = await html2canvas(targetElement, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        scrollX: 0,
        scrollY: 0,
        windowWidth: 1080,
        ignoreElements: (element) => element.classList.contains('log-export-hide'),
      });
      const dataUrl = canvas.toDataURL('image/png');
      setImagePreviewUrl(dataUrl);
      setIsImagePreviewOpen(true);
    } catch (err) {
      console.error('Failed to generate log image', err);
      notify.error('Không thể tạo ảnh nhật ký học tập');
    } finally {
      setIsExportingImage(false);
    }
  };

  // Download rendered image
  const handleDownloadImage = () => {
    if (!imagePreviewUrl) return;
    const a = document.createElement('a');
    a.href = imagePreviewUrl;
    const studentNameSlug = activeStudent?.name ? activeStudent.name.replace(/\s+/g, '_') : 'HocSinh';
    a.download = `NhatKy_${studentNameSlug}_${selectedMonth}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {/* 1. TOP HEADER & MONTH NAVIGATOR */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-50 dark:bg-blue-950/60 rounded-xl text-blue-600 dark:text-blue-400 shrink-0">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Nhật Ký Học Tập
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Theo dõi chi tiết tiến trình bài tập, ý thức học tập và nhận xét qua từng buổi học.
            </p>
          </div>
        </div>

        {/* Month Navigator */}
        <div className="flex items-center gap-2 self-start md:self-auto bg-slate-50 dark:bg-slate-800/80 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700">
          <button
            onClick={() => shiftMonth(-1)}
            className="w-8 h-8 flex items-center justify-center rounded-xl bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-600 shadow-sm transition-colors"
            title="Tháng trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="relative px-3 py-1 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 cursor-pointer">
            <Calendar className="w-3.5 h-3.5 text-blue-600" />
            <span>{formattedMonthLabel}</span>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              title="Chọn tháng"
            />
          </div>

          <button
            onClick={() => shiftMonth(1)}
            className="w-8 h-8 flex items-center justify-center rounded-xl bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-600 shadow-sm transition-colors"
            title="Tháng sau"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. MASTER-DETAIL TWO-COLUMN LAYOUT (Strict minmax(0, 1fr) prevents container overflow) */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-6 items-start">
        {/* LEFT COLUMN: ROSTER ACCORDION PANEL */}
        <LogRosterPanel
          activeStudentId={activeStudentId}
          classGroups={classGroups}
          classes={classes}
          expandedClasses={expandedClasses}
          rosterStudents={rosterStudents}
          searchKeyword={searchKeyword}
          selectedClassId={selectedClassId}
          setActiveStudentId={setActiveStudentId}
          setExpandedClasses={setExpandedClasses}
          setSearchKeyword={setSearchKeyword}
          setSelectedClassId={setSelectedClassId}
        />

        {/* RIGHT COLUMN: MAIN JOURNAL CARD */}
        <main className="w-full min-w-0 space-y-4">
          {/* Top Selection Toolbar: Navigation strip & structured functional actions */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-2.5 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
            {/* Horizontal student tabs with prev/next navigation */}
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => handleShiftStudent(-1)}
                className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0 transition-colors"
                title="Học sinh trước"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 scrollbar-none flex-1">
                {stripStudents.map((s) => {
                  const isActive = s.id === activeStudentId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setActiveStudentId(s.id)}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                        isActive
                          ? 'bg-blue-600 text-white shadow-xs shadow-blue-500/20'
                          : 'bg-slate-100/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                      }`}
                    >
                      <UserAvatar
                        user={s}
                        size={20}
                        className="shadow-xs"
                      />
                      <span>{s.name}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => handleShiftStudent(1)}
                className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0 transition-colors"
                title="Học sinh tiếp theo"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Action Buttons with clear hierarchy */}
            <div className="flex items-center gap-2 self-end md:self-auto shrink-0 flex-wrap">
              {/* Column Visibility Picker Dropdown */}
              <div className="relative" ref={columnPickerRef}>
                <button
                  type="button"
                  onClick={() => setIsColumnPickerOpen(!isColumnPickerOpen)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Settings2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Hiển thị</span>
                </button>

                {isColumnPickerOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-3 z-30 space-y-2">
                    <div className="text-[11px] font-bold text-slate-800 dark:text-white pb-1 border-b border-slate-100 dark:border-slate-700">
                      Chọn các cột hiển thị
                    </div>
                    {[
                      { key: 'fee', label: 'SỐ TIỀN MỖI BUỔI' },
                      { key: 'content', label: 'NỘI DUNG' },
                      { key: 'homework', label: 'BTVN' },
                      { key: 'attitude', label: 'Ý THỨC' },
                      { key: 'comment', label: 'NHẬN XÉT' },
                      { key: 'note', label: 'GHI CHÚ' },
                    ].map((col) => (
                      <label
                        key={col.key}
                        className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50 p-1.5 rounded-lg transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={columns[col.key as keyof ColumnPreferences]}
                          onChange={(e) =>
                            setColumns({
                              ...columns,
                              [col.key]: e.target.checked,
                            })
                          }
                          className="rounded text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5"
                        />
                        <span className="font-semibold text-[11px]">{col.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Tertiary: Export Image */}
              <button
                type="button"
                onClick={handleGenerateImage}
                disabled={isExportingImage || !activeStudent}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                title="Xuất ảnh nhật ký để gửi phụ huynh"
              >
                <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
                <span>{isExportingImage ? 'Đang xuất...' : 'Xuất ảnh'}</span>
              </button>

              {/* Secondary: Export Excel */}
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>Xuất Excel</span>
              </button>

              {/* Secondary: Import Excel */}
              <button
                type="button"
                onClick={() => {
                  setImportFile(null);
                  setImportResult(null);
                  setIsImportModalOpen(true);
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Upload className="w-3.5 h-3.5 text-indigo-600" />
                <span>Nhập Excel</span>
              </button>

              {/* Primary Action: Ghi nhật ký */}
              <button
                type="button"
                onClick={() => handleOpenEdit()}
                className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm shadow-blue-500/20 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ghi nhật ký</span>
              </button>
            </div>
          </div>

          {/* MAIN CAPTURE CARD (Modern Education Dashboard / Soft Editorial UI) */}
          <LogJournalCard
            activeStudent={activeStudent}
            captureRef={captureRef}
            columns={columns}
            displayedSessions={displayedSessions}
            formatCurrency={formatCurrency}
            formatDayMonth={formatDayMonth}
            formattedMonthLabel={formattedMonthLabel}
            getDayOfWeekName={getDayOfWeekName}
            handleOpenEdit={handleOpenEdit}
            isMobile={isMobile}
            searchKeyword={searchKeyword}
            studentSessions={studentSessions}
            studentSubtitle={studentSubtitle}
            totalFeeInMonth={totalFeeInMonth}
          />
        </main>
      </div>

      {/* DEDICATED OFF-SCREEN EXPORT DOCUMENT (Rendered on-demand during export to keep DOM clean) */}
      <LogExportDocument
        activeStudent={activeStudent}
        columns={columns}
        displayedSessions={displayedSessions}
        exportDocRef={exportDocRef}
        formatCurrency={formatCurrency}
        formatDayMonth={formatDayMonth}
        formattedMonthLabel={formattedMonthLabel}
        getDayOfWeekName={getDayOfWeekName}
        isExportingImage={isExportingImage}
        studentSessions={studentSessions}
        studentSubtitle={studentSubtitle}
        totalFeeInMonth={totalFeeInMonth}
      />

      {/* 3. MODAL: IMAGE PREVIEW MODAL */}
      <LogImagePreviewModal
        activeStudent={activeStudent}
        handleDownloadImage={handleDownloadImage}
        imagePreviewUrl={imagePreviewUrl}
        isImagePreviewOpen={isImagePreviewOpen}
        setIsImagePreviewOpen={setIsImagePreviewOpen}
      />

      {/* 4. MODAL: EDIT / CREATE LOG MODAL */}
      <LogEditModal
        editFormData={editFormData}
        formError={formError}
        handleSaveLog={handleSaveLog}
        isEditModalOpen={isEditModalOpen}
        lessons={lessons}
        rosterStudents={rosterStudents}
        selectedLog={selectedLog}
        setEditFormData={setEditFormData}
        setIsEditModalOpen={setIsEditModalOpen}
        submitting={submitting}
      />

      {/* 5. MODAL: IMPORT EXCEL MODAL */}
      <LogImportModal
        handleImportExcel={handleImportExcel}
        importFile={importFile}
        importResult={importResult}
        importing={importing}
        isImportModalOpen={isImportModalOpen}
        setImportFile={setImportFile}
        setIsImportModalOpen={setIsImportModalOpen}
      />
    </div>
  );
};
