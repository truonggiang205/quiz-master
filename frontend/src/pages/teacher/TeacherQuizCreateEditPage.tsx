import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { quizService } from '../../services/quiz.service';
import { submissionService } from '../../services/submission.service';
import { ClassroomService } from '../../services/classroom.service';
import { StudentService } from '../../services/student.service';
import { Classroom } from '../../types/classroom';
import { Question } from '../../types/question';
import { QuestionBuilder } from '../../components/teacher/QuestionBuilder';
import { useUiStore } from '../../stores/ui.store';
import { uploadService } from '../../services/upload.service';
import { ArrowLeft, Save, Sparkles, CheckCircle2, BookmarkPlus, AlertTriangle } from 'lucide-react';
import { rebalance } from '../../utils/points.util';
import { NumberInput } from '../../components/common/NumberInput';
import { QuizAudienceSettings } from '../../components/teacher/quiz-editor/QuizAudienceSettings';
import { AnswerReleaseSettings } from '../../components/teacher/quiz-editor/AnswerReleaseSettings';
import { BankImportModal } from '../../components/teacher/quiz-editor/BankImportModal';
import { SaveToBankModal } from '../../components/teacher/quiz-editor/SaveToBankModal';

const hasAutomaticEssayGrading = (question: Question) => {
  if (question.type !== 'ESSAY') return true;
  const acceptedAnswers = question.essayRubric?.acceptedAnswers || [];
  const criteria = question.essayRubric?.criteria || [];
  return acceptedAnswers.some(answer => answer.trim().length > 0)
    || criteria.some(criterion => (criterion?.keywords || []).some(keyword => keyword.trim().length > 0));
};

/** Value for a datetime-local input, which works in the browser's timezone, not UTC. */
const toLocalInputValue = (iso: string) => {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export const TeacherQuizCreateEditPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { addToast } = useUiStore();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('Tin học / Lập trình Web');
  const [mode, setMode] = useState<'QUIZ' | 'PRACTICE'>('QUIZ');
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [totalAttempts, setTotalAttempts] = useState(1);
  const [totalPoints, setTotalPoints] = useState(1000); // Feature: 1000 = 10.00
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleAnswers, setShuffleAnswers] = useState(true);
  const [showScoreImmediately, setShowScoreImmediately] = useState(true);
  const [showCorrectAnswers, setShowCorrectAnswers] = useState(true);
  const [showExplanation, setShowExplanation] = useState(true);

  // Bank settings
  const [showBankModal, setShowBankModal] = useState(false);
  const [bankQuestions, setBankQuestions] = useState<Question[]>([]);
  const [selectedBankQIds, setSelectedBankQIds] = useState<string[]>([]);
  const [isLoadingBank, setIsLoadingBank] = useState(false);

  // Assignment settings
  const [assignMode, setAssignMode] = useState<'CLASS' | 'STUDENTS'>('CLASS');
  const [classId, setClassId] = useState<string>('');
  const [assignedStudentIds, setAssignedStudentIds] = useState<string[]>([]);
  
  const [availableClasses, setAvailableClasses] = useState<Classroom[]>([]);
  const [availableStudents, setAvailableStudents] = useState<any[]>([]);

  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');

  // The API persists a concrete release timestamp. These choices map to stable
  // timestamps instead of recalculating a relative time every time the quiz is saved.
  const [releaseMode, setReleaseMode] = useState<'AFTER_SUBMISSION' | 'AFTER_CLOSE' | 'CUSTOM'>('AFTER_SUBMISSION');
  const [customReleaseDate, setCustomReleaseDate] = useState('');

  const [questions, setQuestions] = useState<Question[]>([]);
  const initialQuestionsRef = useRef<Question[]>([]);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // Modal sao chép câu hỏi vào ngân hàng
  const [showSaveBankModal, setShowSaveBankModal] = useState(false);
  const [selectedSaveBankQIds, setSelectedSaveBankQIds] = useState<string[]>([]);
  const [saveBankSubject, setSaveBankSubject] = useState('');
  const [saveBankSearch, setSaveBankSearch] = useState('');
  const [saveBankTypeFilter, setSaveBankTypeFilter] = useState('ALL');
  const [isSavingToBank, setIsSavingToBank] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [hasSubmissions, setHasSubmissions] = useState(false);
  const [submissionsCount, setSubmissionsCount] = useState(0);
  const [isEditorReady, setIsEditorReady] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const savedSignatureRef = useRef<string>('');
  const hasCheckedLocalDraftRef = useRef(false);
  const localDraftKey = `quiz-authoring-draft:${id || 'new'}`;
  const manualEssayQuestionNumbers = questions
    .map((question, index) => ({ question, number: index + 1 }))
    .filter(({ question }) => question.type === 'ESSAY' && !hasAutomaticEssayGrading(question))
    .map(({ number }) => number);
  const requiresManualEssayGrading = manualEssayQuestionNumbers.length > 0;

  // Quiz assignments must contain login-account IDs. A TeacherStudent profile
  // has its own ID, which cannot be used by a student session to discover a quiz.
  const linkedStudentAccountIds = new Set(
    availableStudents.map(student => student.studentAccountId).filter(Boolean),
  );
  // 1-1 tutoring entries are represented as private/virtual classes for
  // scheduling. Quiz distribution must use the explicit student audience so a
  // teacher cannot accidentally turn a 1-1 relationship into a class quiz.
  const availableGroupClasses = availableClasses.filter(classroom =>
    !classroom.isPrivate && !classroom.id.startsWith('private-'),
  );

  const buildSignature = (currentQuestions: Question[]) => JSON.stringify({
    title, description, subject, mode, durationMinutes, totalAttempts, totalPoints,
    shuffleQuestions, shuffleAnswers, showScoreImmediately, showCorrectAnswers,
    showExplanation, assignMode, classId, assignedStudentIds, startTime, endTime,
    releaseMode, customReleaseDate, questions: currentQuestions,
  });
  const editorSignature = buildSignature(questions);

  useEffect(() => {
    if (isEditing && id) {
      // Vừa tạo xong đề thì trang chuyển sang chế độ sửa: so sánh lại từ dữ liệu đã lưu
      setIsEditorReady(false);
      savedSignatureRef.current = '';
      const loadExisting = async (students: Awaited<ReturnType<typeof StudentService.getMyStudents>>) => {
        const [quiz, qs, results] = await Promise.all([
          quizService.getQuizById(id),
          quizService.getQuestions(id, false),
          submissionService.getQuizResults(id).catch(() => null),
        ]);

        if (results?.submissions?.length) {
          setHasSubmissions(true);
          setSubmissionsCount(results.submissions.length);
        }

        if (quiz) {
          setTitle(quiz.title);
          setDescription(quiz.description);
          setSubject(quiz.subject);
          setMode(quiz.mode || 'QUIZ');
          setDurationMinutes(quiz.durationMinutes);
          setTotalAttempts(quiz.totalAttempts);
          setTotalPoints(quiz.totalPoints || 1000);
          setShuffleQuestions(quiz.shuffleQuestions);
          setShuffleAnswers(quiz.shuffleAnswers);
          setShowScoreImmediately(quiz.showScoreImmediately);
          setShowCorrectAnswers(quiz.showCorrectAnswers);
          setShowExplanation(quiz.showExplanation);

          if (quiz.classId) {
            // Earlier versions represented a 1-1 relationship as a virtual
            // private classroom. Keep old quizzes editable, but move that
            // audience to the explicit 1-1 assignment mode instead of showing
            // a virtual class in the group-class picker.
            const privateStudentId = quiz.classId.startsWith('private-')
              ? quiz.classId.slice('private-'.length)
              : null;
            const privateStudent = privateStudentId
              ? students.find(student => student.id === privateStudentId || student.studentAccountId === privateStudentId)
              : null;

            if (privateStudent?.studentAccountId) {
              setAssignMode('STUDENTS');
              setClassId('');
              setAssignedStudentIds([privateStudent.studentAccountId]);
            } else {
              setAssignMode('CLASS');
              setClassId(quiz.classId);
            }
          } else if (quiz.assignedStudentIds && quiz.assignedStudentIds.length > 0) {
            setAssignMode('STUDENTS');
            setAssignedStudentIds(quiz.assignedStudentIds);
          } else {
            setAssignMode('CLASS'); // default to class if no assignment set
          }

          if (quiz.startTime) {
            setStartTime(toLocalInputValue(quiz.startTime));
          }
          if (quiz.endTime) {
            setEndTime(toLocalInputValue(quiz.endTime));
          }

          if (quiz.answerReleaseAt) {
            const releaseAt = toLocalInputValue(quiz.answerReleaseAt);
            const quizEnd = quiz.endTime ? toLocalInputValue(quiz.endTime) : '';
            if (quizEnd && releaseAt === quizEnd) setReleaseMode('AFTER_CLOSE');
            else if (new Date(quiz.answerReleaseAt) <= new Date()) setReleaseMode('AFTER_SUBMISSION');
            else {
              setReleaseMode('CUSTOM');
              setCustomReleaseDate(releaseAt);
            }
          }
        }
        initialQuestionsRef.current = JSON.parse(JSON.stringify(qs));
        setQuestions(qs);
        setIsEditorReady(true);
      };
      
      const loadOptions = async () => {
        try {
          const [classes, students] = await Promise.all([
            ClassroomService.getTeacherClasses(),
            StudentService.getMyStudents(),
          ]);
          setAvailableClasses(classes);
          setAvailableStudents(students);
          return students;
        } catch (e) {}
        return [];
      };

      loadOptions().then(loadExisting);
    } else {
      const loadOptions = async () => {
        try {
          const [classes, students] = await Promise.all([
            ClassroomService.getTeacherClasses(),
            StudentService.getMyStudents(),
          ]);
          setAvailableClasses(classes);
          setAvailableStudents(students);
        } catch (e) {}
      };
      loadOptions();
      // Start with an intentional empty state. A pre-filled question can otherwise
      // be published accidentally without the teacher replacing its placeholder text.
      setQuestions([]);
      setIsEditorReady(true);
    }
  }, [id, isEditing]);

  useEffect(() => {
    if (!isEditorReady) return;
    if (!savedSignatureRef.current) {
      savedSignatureRef.current = editorSignature;
      return;
    }
    setHasUnsavedChanges(editorSignature !== savedSignatureRef.current);
  }, [editorSignature, isEditorReady]);

  useEffect(() => {
    if (!isEditorReady || hasCheckedLocalDraftRef.current) return;
    hasCheckedLocalDraftRef.current = true;
    const offerLocalDraft = async () => {
      try {
        const rawDraft = window.localStorage.getItem(localDraftKey);
        if (!rawDraft) return;
        const draft = JSON.parse(rawDraft);
        if (!draft?.savedAt || !draft?.data) return;
        const confirmed = await useUiStore.getState().confirm({
          title: 'Khôi phục bản nháp?',
          description: `Có bản nháp cục bộ được lưu lúc ${new Date(draft.savedAt).toLocaleString('vi-VN')}. Khôi phục bản nháp này?`,
          confirmText: 'Khôi phục',
          cancelText: 'Bỏ qua',
        });
        if (!confirmed) return;
        const data = draft.data;
        setTitle(data.title || ''); setDescription(data.description || ''); setSubject(data.subject || '');
        setMode(data.mode || 'QUIZ'); setDurationMinutes(data.durationMinutes || 45);
        setTotalAttempts(data.totalAttempts || 1); setTotalPoints(data.totalPoints || 1000);
        setShuffleQuestions(!!data.shuffleQuestions); setShuffleAnswers(!!data.shuffleAnswers);
        setShowScoreImmediately(!!data.showScoreImmediately); setShowCorrectAnswers(!!data.showCorrectAnswers); setShowExplanation(!!data.showExplanation);
        setAssignMode(data.assignMode || 'CLASS'); setClassId(data.classId || ''); setAssignedStudentIds(data.assignedStudentIds || []);
        setStartTime(data.startTime || ''); setEndTime(data.endTime || ''); setReleaseMode(data.releaseMode || 'AFTER_SUBMISSION');
        setCustomReleaseDate(data.customReleaseDate || ''); setQuestions(data.questions || []);
        setHasUnsavedChanges(true);
      } catch {
        // A malformed or quota-truncated draft must never prevent the editor opening.
        window.localStorage.removeItem(localDraftKey);
      }
    };
    void offerLocalDraft();
  }, [isEditorReady, localDraftKey]);

  // Leaving the page must not leave the draft question open over the next one.
  useEffect(() => () => useUiStore.getState().hideConfirm(), []);

  useEffect(() => {
    if (!isEditorReady || !hasUnsavedChanges) return;
    try {
      const data = JSON.parse(editorSignature);
      window.localStorage.setItem(localDraftKey, JSON.stringify({ savedAt: new Date().toISOString(), data }));
    } catch {
      // Image-heavy drafts can exceed browser quota; the on-screen unsaved state remains accurate.
    }
  }, [editorSignature, hasUnsavedChanges, isEditorReady, localDraftKey]);

  useEffect(() => {
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges || isSaving) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [hasUnsavedChanges, isSaving]);

  const computeReleaseDate = (): string => {
    if (releaseMode === 'AFTER_SUBMISSION') return new Date(Date.now() - 1000).toISOString();
    if (releaseMode === 'AFTER_CLOSE' && endTime) return new Date(endTime).toISOString();
    if (releaseMode === 'CUSTOM' && customReleaseDate) {
      return new Date(customReleaseDate).toISOString();
    }
    return '';
  };

  const handleSave = async (publishImmediately = false) => {
    if (!title.trim()) {
      addToast({ type: 'error', title: 'Vui lòng nhập tên bài kiểm tra' });
      return;
    }

    if (!questions || questions.length === 0) {
      addToast({
        type: 'error',
        title: 'Chưa có câu hỏi',
        message: 'Vui lòng thêm ít nhất 1 câu hỏi cho bài kiểm tra.',
      });
      return;
    }

    const currentTotalPoints = questions.reduce((sum, question) => sum + (question.points || 0), 0);
    if (publishImmediately && currentTotalPoints !== Number(totalPoints)) {
      const difference = Math.abs(Number(totalPoints) - currentTotalPoints) / 100;
      addToast({
        type: 'error',
        title: 'Chưa thể xuất bản vì thang điểm chưa khớp',
        message: `Tổng điểm câu hỏi đang ${currentTotalPoints > Number(totalPoints) ? 'vượt' : 'thiếu'} ${difference.toFixed(2)} điểm. Hãy chia lại điểm trước khi xuất bản.`,
      });
      return;
    }

    const hasAudience = assignMode === 'CLASS' ? Boolean(classId) : assignedStudentIds.length > 0;
    if (publishImmediately && !hasAudience) {
      addToast({
        type: 'error',
        title: 'Chưa chọn người nhận đề',
        message: 'Hãy chọn một lớp hoặc ít nhất một học sinh trước khi xuất bản.',
      });
      return;
    }

    if (!requiresManualEssayGrading && releaseMode === 'AFTER_CLOSE' && !endTime) {
      addToast({ type: 'error', title: 'Thiếu thời điểm đóng đề', message: 'Chọn hạn chót nộp bài để công bố đáp án khi đề đóng.' });
      return;
    }

    if (!requiresManualEssayGrading && releaseMode === 'CUSTOM' && (!customReleaseDate || Number.isNaN(new Date(customReleaseDate).getTime()))) {
      addToast({ type: 'error', title: 'Thời điểm công bố không hợp lệ', message: 'Hãy chọn ngày và giờ công bố đáp án.' });
      return;
    }

    // Validate questions and options
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.content || !q.content.trim()) {
        addToast({
          type: 'error',
          title: 'Nội dung câu hỏi trống',
          message: `Câu hỏi số ${i + 1} chưa có nội dung. Vui lòng kiểm tra lại.`,
        });
        return;
      }

      if (q.type === 'MULTIPLE_TRUE_FALSE') {
        if (q.options.some(o => o.text?.trim() && typeof o.isCorrect !== 'boolean')) {
          addToast({ type: 'error', title: 'Chưa chọn Đúng/Sai', message: `Câu hỏi số ${i + 1} còn nhận định chưa chọn Đúng hoặc Sai.` });
          return;
        }
        if (q.options.length < 2 || q.options.some(o => !o.id?.trim() || !o.text?.trim() || typeof o.isCorrect !== 'boolean') || new Set(q.options.map(o => o.id)).size !== q.options.length) {
          addToast({ type: 'error', title: `Câu ${i + 1} cần ít nhất hai nhận định hợp lệ và ID duy nhất` });
          return;
        }
      } else if (q.type !== 'ESSAY') {
        const validOpts = (q.options || []).filter(o => o.text && o.text.trim());
        if (validOpts.length < 2) {
          addToast({
            type: 'error',
            title: 'Thiếu đáp án',
            message: `Câu hỏi số ${i + 1} phải có ít nhất 2 lựa chọn có nội dung.`,
          });
          return;
        }

        const hasCorrect = (q.options || []).some(o => o.isCorrect);
        if (!hasCorrect) {
          addToast({
            type: 'error',
            title: 'Chưa chọn đáp án đúng',
            message: `Câu hỏi số ${i + 1} chưa được chọn đáp án đúng.`,
          });
          return;
        }
      }
    }

    // Validate times
    // null xóa mốc thời gian đã lưu; undefined bị JSON bỏ đi nên máy chủ giữ giá trị cũ
    let parsedStartTime: string | null = null;
    if (startTime) {
      const d = new Date(startTime);
      if (isNaN(d.getTime())) {
        addToast({ type: 'error', title: 'Thời gian bắt đầu không hợp lệ' });
        return;
      }
      parsedStartTime = d.toISOString();
    }

    let parsedEndTime: string | null = null;
    if (endTime) {
      const d = new Date(endTime);
      if (isNaN(d.getTime())) {
        addToast({ type: 'error', title: 'Thời gian kết thúc không hợp lệ' });
        return;
      }
      parsedEndTime = d.toISOString();
    }

    if (parsedStartTime && parsedEndTime && new Date(parsedStartTime) >= new Date(parsedEndTime)) {
      addToast({
        type: 'error',
        title: 'Thời gian không hợp lệ',
        message: 'Thời gian kết thúc phải diễn ra sau thời gian bắt đầu.',
      });
      return;
    }

    setIsSaving(true);
    addToast({
      type: 'info',
      title: 'Đang lưu bài kiểm tra...',
      message: 'Hệ thống đang xử lý, vui lòng chờ trong giây lát',
    });

    let createdQuizId = '';
    try {
      // Manual essays are released only after the teacher has graded them.
      // Send an explicit null so the backend does not apply its legacy default.
      const releaseTime = requiresManualEssayGrading ? null : computeReleaseDate();
      const cleanClassId = assignMode === 'CLASS' && classId?.trim() ? classId.trim() : null;
      const cleanAssignedStudentIds = assignMode === 'STUDENTS'
        ? [...new Set(assignedStudentIds
          .map(id => availableStudents.find(student => student.id === id)?.studentAccountId || id)
          .filter(studentId => linkedStudentAccountIds.has(studentId)))]
        : [];

      const quizInput = {
        title: title.trim(),
        description: description?.trim() || '',
        subject: subject?.trim() || 'Tổng hợp',
        mode,
        durationMinutes: Number(durationMinutes) || 45,
        totalAttempts: Number(totalAttempts) || 1,
        totalPoints: Number(totalPoints) || 1000,
        shuffleQuestions,
        shuffleAnswers,
        showScoreImmediately,
        showCorrectAnswers,
        showExplanation,
        answerReleaseAt: releaseTime,
        startTime: parsedStartTime,
        endTime: parsedEndTime,
        classId: cleanClassId,
        assignedStudentIds: cleanAssignedStudentIds,
      };

      // Clean options, format essayRubric, and conditionally rebalance points
      let processedQuestions: Question[] = questions.map((q, idx) => ({
        ...q,
        order: idx + 1,
        content: q.content.trim(),
        options: q.type === 'ESSAY'
          ? []
          : (q.options || []).filter(o => o.text && o.text.trim()).map(o => ({
              ...o,
              text: o.text.trim(),
            })),
        essayRubric: q.type === 'ESSAY' && q.essayRubric
          ? {
              acceptedAnswers: (q.essayRubric.acceptedAnswers || [])
                .map((a: string) => (typeof a === 'string' ? a.trim() : ''))
                .filter((a: string) => a.length > 0),
              criteria: (q.essayRubric.criteria || []).map((c: any) => ({
                id: c.id || `crit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                description: c.description?.trim() || '',
                keywords: (c.keywords || [])
                  .map((k: string) => (typeof k === 'string' ? k.trim() : ''))
                  .filter((k: string) => k.length > 0),
                maxPoints: Number(c.maxPoints) || 0,
                requireAll: !!c.requireAll,
              })),
              totalScore: q.points || Math.round((q.score || 2) * 100),
            }
          : q.essayRubric,
      }));

      // Chỉ rebalance điểm khi bài thi chưa có học sinh làm bài
      if (!hasSubmissions) {
        try {
          processedQuestions = rebalance(processedQuestions, Number(totalPoints)) as Question[];
        } catch (e: any) {
          console.warn('Rebalance warn:', e);
        }
      }

      let currentQuizId = id || '';
      let regradeMessage = '';
      let savedQuestions = questions;
      setSaveStatus('saving');

      if (isEditing && id) {
        await quizService.updateQuiz(id, quizInput);
        currentQuizId = id;

        // Đồng bộ câu hỏi theo DIFF (chỉ gửi câu thay đổi, không gửi lại cả 30 câu)
        const initialMap = new Map((initialQuestionsRef.current || []).map((eq) => [eq.id, eq]));
        const currentActiveIds = new Set(processedQuestions.map((pq) => pq.id));

        // 1. Delete questions (chỉ khi chưa có bài nộp)
        const deletedIds = hasSubmissions
          ? []
          : (initialQuestionsRef.current || [])
              .filter((eq) => !currentActiveIds.has(eq.id))
              .map((eq) => eq.id);

        // 2. Created questions (các câu mới thêm vào danh sách)
        const newQuestions = processedQuestions.filter((pq) => !initialMap.has(pq.id));
        const created = newQuestions
          .map((pq) => ({
            content: pq.content,
            type: pq.type,
            options: pq.options,
            score: pq.score,
            points: pq.points,
            isLocked: pq.isLocked,
            explanation: pq.explanation,
            order: pq.order,
            imageUrl: pq.imageUrl,
            essayRubric: pq.essayRubric,
          }));

        // 3. Updated questions (chỉ các câu thực sự có thay đổi)
        const updated: { id: string; changes: any }[] = [];
        for (const pq of processedQuestions) {
          const oldQ = initialMap.get(pq.id);
          if (oldQ) {
            const isContentDiff = oldQ.content !== pq.content;
            const isTypeDiff = oldQ.type !== pq.type;
            const isScoreDiff = oldQ.score !== pq.score || oldQ.points !== pq.points;
            const isLockedDiff = oldQ.isLocked !== pq.isLocked;
            const isExplDiff = (oldQ.explanation || '') !== (pq.explanation || '');
            const isImageDiff = oldQ.imageUrl !== pq.imageUrl;
            const isOrderDiff = oldQ.order !== pq.order;
            const isOptionsDiff = JSON.stringify(oldQ.options) !== JSON.stringify(pq.options);
            const isRubricDiff = JSON.stringify(oldQ.essayRubric || null) !== JSON.stringify(pq.essayRubric || null);

            if (
              isContentDiff ||
              isTypeDiff ||
              isScoreDiff ||
              isLockedDiff ||
              isExplDiff ||
              isImageDiff ||
              isOrderDiff ||
              isOptionsDiff ||
              isRubricDiff
            ) {
              updated.push({
                id: pq.id,
                changes: {
                  content: pq.content,
                  type: pq.type,
                  options: pq.options,
                  score: pq.score,
                  points: pq.points,
                  isLocked: pq.isLocked,
                  explanation: pq.explanation,
                  order: pq.order,
                  imageUrl: pq.imageUrl,
                  essayRubric: pq.essayRubric,
                },
              });
            }
          }
        }

        // Gọi diff sync trong 1 transaction duy nhất nếu có câu thay đổi
        if (created.length > 0 || updated.length > 0 || deletedIds.length > 0) {
          const { createdIds } = await quizService.syncQuestionsDiff(id, { created, updated, deletedIds });
          // Câu mới phải mang id của máy chủ, nếu không lần lưu sau sẽ sửa/xóa một id không tồn tại
          const savedIds = new Map(newQuestions.map((question, index) => [question.id, createdIds[index]]));
          const withSavedId = (question: Question): Question =>
            savedIds.has(question.id) ? { ...question, id: savedIds.get(question.id)! } : question;
          processedQuestions = processedQuestions.map(withSavedId);
          savedQuestions = questions.map(withSavedId);
          setQuestions((current) => current.map(withSavedId));
        }

        // Đổi đáp án khi đã có học sinh làm bài thì chấm lại ngay theo đáp án mới
        const answerKey = (q?: Question) => JSON.stringify([
          (q?.options || []).map((o) => [o.id, !!o.isCorrect]),
          q?.essayRubric?.acceptedAnswers || [],
          q?.essayRubric?.criteria || [],
        ]);
        const keyChanged = processedQuestions.some((pq) => initialMap.has(pq.id) && answerKey(initialMap.get(pq.id)) !== answerKey(pq));
        if (keyChanged) {
          // Đề đã lưu xong, nên lỗi chấm lại không được báo thành lỗi lưu đề
          try {
            regradeMessage = (await submissionService.regradeQuiz(id)).message;
          } catch {
            regradeMessage = 'Chưa chấm lại được bài đã nộp, hãy bấm "Chấm lại theo đáp án hiện tại" ở trang kết quả.';
          }
        }
        initialQuestionsRef.current = JSON.parse(JSON.stringify(processedQuestions));
      } else {
        const created = await quizService.createQuiz(quizInput);
        currentQuizId = created.id;

        // Lưu câu hỏi mới hàng loạt qua sync endpoint trong 1 transaction
        const saveQuestions = quizService.syncQuestionsDiff(created.id, {
          created: processedQuestions.map((pq) => ({
            content: pq.content,
            type: pq.type,
            options: pq.options,
            score: pq.score,
            points: pq.points,
            isLocked: pq.isLocked,
            explanation: pq.explanation,
            order: pq.order,
            imageUrl: pq.imageUrl,
            essayRubric: pq.essayRubric,
          })),
        });
        try {
          await saveQuestions;
        } catch (error) {
          // Không để lại đề rỗng, vì bấm lưu lần nữa sẽ tạo thêm một đề khác
          await quizService.deleteQuiz(created.id).catch(() => undefined);
          throw error;
        }
        createdQuizId = created.id;
      }

      setSaveStatus('saved');
      savedSignatureRef.current = buildSignature(savedQuestions);
      setHasUnsavedChanges(false);
      window.localStorage.removeItem(localDraftKey);

      if (publishImmediately && currentQuizId) {
        await quizService.publishQuiz(currentQuizId);
      }

      addToast({
        type: 'success',
        title: isEditing ? 'Cập nhật thành công' : 'Đã tạo bài kiểm tra',
        message: hasSubmissions
          ? ['Đã cập nhật bài thi.', regradeMessage].filter(Boolean).join(' ')
          : (publishImmediately ? 'Bài thi đã được xuất bản cho học sinh!' : 'Đã lưu vào danh sách bản thảo.'),
      });
      if (!isEditing && currentQuizId) {
        navigate(`/teacher/quizzes/${currentQuizId}/edit`, { replace: true });
      }
    } catch (err: any) {
      console.error('Lỗi khi lưu bài kiểm tra:', err);
      const rawMsg = err?.response?.data?.message || err?.message || 'Có lỗi xảy ra khi lưu bài kiểm tra. Vui lòng kiểm tra lại kết nối.';
      const displayMsg = Array.isArray(rawMsg) ? rawMsg.join(', ') : rawMsg;
      addToast({
        type: 'error',
        title: 'Lưu bài kiểm tra thất bại',
        message: createdQuizId ? `Đề đã được lưu thành bản nháp nhưng chưa xuất bản được: ${displayMsg}` : displayMsg,
      });
      if (createdQuizId) navigate(`/teacher/quizzes/${createdQuizId}/edit`, { replace: true });
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenBankModal = async () => {
    setShowBankModal(true);
    setIsLoadingBank(true);
    try {
      const qBank = await quizService.getQuestionBank();
      setBankQuestions(qBank);
      setSelectedBankQIds([]);
    } catch {
      addToast({ type: 'error', title: 'Không thể tải ngân hàng câu hỏi' });
    } finally {
      setIsLoadingBank(false);
    }
  };

  const handleImportBankQuestions = async () => {
    if (selectedBankQIds.length === 0) return;
    
    const selectedQs = bankQuestions.filter(q => selectedBankQIds.includes(q.id));
    const cloned = selectedQs.map((q, idx) => ({
      ...q,
      id: `q-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      quizId: '',
      options: q.options.map((opt, oIdx) => ({
        ...opt,
        id: `opt-${Date.now()}-${idx}-${oIdx}`,
      })),
    }));
    
    const nextQuestions = [...questions, ...cloned];
    try {
      setQuestions(rebalance(nextQuestions, Number(totalPoints)) as Question[]);
    } catch {
      setQuestions(nextQuestions);
    }

    setShowBankModal(false);
    addToast({ type: 'success', title: `Đã nhập ${cloned.length} câu hỏi từ ngân hàng` });
  };

  const handleSaveToBank = async (qIndex: number) => {
    const q = questions[qIndex];
    if (!q.content) {
      addToast({ type: 'error', title: 'Vui lòng nhập nội dung câu hỏi trước khi lưu' });
      return;
    }
    
    try {
      await quizService.saveToBank(q);
      addToast({ type: 'success', title: 'Đã lưu câu hỏi vào ngân hàng' });
    } catch {
      addToast({ type: 'error', title: 'Lỗi khi lưu vào ngân hàng' });
    }
  };

  const handleImportDocx = async (file: File) => {
    try {
      addToast({ type: 'info', title: 'Đang xử lý file, vui lòng đợi...' });

      // Upload and parse via uploadService
      const parsedData = await uploadService.parseDocument(file);
      
      const parsedQs = (parsedData || []).filter(
        (q: any) => q.content?.trim() && Array.isArray(q.options) && q.options.length > 0
      );

      if (!parsedQs.length) {
        addToast({ type: 'error', title: 'Không tìm thấy câu hỏi hợp lệ trong file' });
        return;
      }

      // Convert parsed questions to the Question format
      const PLACEHOLDER_PREFIXES = ['Nội dung câu hỏi số', 'Nội dung câu hỏi'];
      const isPlaceholder = (q: any) =>
        !q.content ||
        q.content.trim() === '' ||
        PLACEHOLDER_PREFIXES.some(p => q.content.trim().startsWith(p));

      const converted = parsedQs.map((q: any, idx: number) => {
        const opts = (q.options || []).map((o: any, oIdx: number) => ({
          id: `opt-import-${Date.now()}-${idx}-${oIdx}`,
          text: (o.text || o.label || '').trim(),
          isCorrect: o.isCorrect ?? false,
        })).filter((o: any) => o.text !== '');

        const correctCount = opts.filter((o: any) => o.isCorrect).length;
        return {
          id: `q-import-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
          quizId: '',
          content: q.content.trim(),
          type: correctCount > 1 ? 'MULTIPLE_CHOICE' : 'SINGLE_CHOICE',
          score: 2,
          points: 0,
          isLocked: false,
          explanation: '',
          options: opts,
          order: 0,
        } as any;
      });

      setQuestions(prev => {
        const existing = [...prev];
        let importIdx = 0;

        // Rule: Overwrite placeholder/empty slots first
        for (let i = 0; i < existing.length && importIdx < converted.length; i++) {
          if (isPlaceholder(existing[i])) {
            existing[i] = { ...converted[importIdx], order: i + 1 };
            importIdx++;
          }
        }

        // Rule: Append remaining imported questions after existing real ones
        const appended = converted.slice(importIdx).map((q: any, i: number) => ({
          ...q,
          order: existing.length + i + 1,
        }));

        const combined = [...existing, ...appended];
        try {
          return rebalance(combined, Number(totalPoints)) as Question[];
        } catch {
          return combined;
        }
      });

      addToast({ type: 'success', title: `Đã nhập ${converted.length} câu hỏi từ file` });
      const unanswered = converted.filter((q: any) => !q.options.some((o: any) => o.isCorrect)).length;
      if (unanswered > 0) {
        addToast({
          type: 'warning',
          title: `${unanswered} câu chưa có đáp án đúng`,
          message: 'File không đánh dấu đáp án cho các câu này. Vui lòng chọn đáp án trước khi lưu đề.',
        });
      }
    } catch (err: any) {
      console.error('[Import]', err);
      addToast({
        type: 'error',
        title: 'Lỗi nhập file',
        message: err?.response?.data?.message || 'Vui lòng kiểm tra lại định dạng file.',
      });
    }
  };

  const handleOpenSaveBankModal = () => {
    if (!id) {
      addToast({
        type: 'warning',
        title: 'Chưa lưu bài kiểm tra',
        message: 'Vui lòng nhấn "Lưu bản thảo" hoặc "Xuất bản ngay" trước khi sao chép câu hỏi vào ngân hàng câu hỏi để bảo đảm câu hỏi đã được tạo ID bền vững.',
      });
      return;
    }

    if (questions.length === 0) {
      addToast({ type: 'warning', title: 'Không có câu hỏi', message: 'Bài thi hiện chưa có câu hỏi nào để lưu vào ngân hàng.' });
      return;
    }

    setSaveBankSubject(subject || 'Chưa phân loại');
    setSelectedSaveBankQIds(questions.map((q) => q.id));
    setSaveBankSearch('');
    setSaveBankTypeFilter('ALL');
    setShowSaveBankModal(true);
  };

  const handleExecuteSaveToBank = async () => {
    if (!id || selectedSaveBankQIds.length === 0) return;
    setIsSavingToBank(true);
    try {
      const res = await quizService.saveToBankFromExam(id, selectedSaveBankQIds, saveBankSubject);
      addToast({
        type: 'success',
        title: 'Lưu vào ngân hàng thành công',
        message: `Đã lưu ${res.savedCount} câu hỏi vào ngân hàng${res.duplicateCount > 0 ? ` (bỏ qua ${res.duplicateCount} câu trùng lặp)` : ''}!`,
      });
      setShowSaveBankModal(false);
    } catch (err: any) {
      addToast({
        type: 'error',
        title: 'Lưu ngân hàng thất bại',
        message: err?.response?.data?.message || 'Có lỗi xảy ra khi sao chép câu hỏi vào ngân hàng.',
      });
    } finally {
      setIsSavingToBank(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Top action bar */}
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/teacher/quizzes"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại danh sách
        </Link>

        <div className="flex items-center gap-2">
          {saveStatus === 'saving' && (
            <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 flex items-center gap-1 mr-1">
              <span className="w-2 h-2 rounded-full bg-sky-500 animate-ping" />
              Đang lưu...
            </span>
          )}
          {saveStatus === 'saved' && (
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mr-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Đã lưu
            </span>
          )}
          {hasUnsavedChanges && !isSaving && (
            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1 mr-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              Có thay đổi chưa lưu
            </span>
          )}

          <button
            type="button"
            onClick={handleOpenSaveBankModal}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-sm"
            title="Sao chép các câu hỏi trong đề này vào ngân hàng câu hỏi dùng chung"
          >
            <BookmarkPlus className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            Lưu ngân hàng
          </button>

          <button
            type="button"
            onClick={() => handleSave(false)}
            disabled={isSaving}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 transition-colors shadow-sm"
          >
            <Save className="w-4 h-4 text-slate-500" />
            Lưu bản thảo
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            id="publish-quiz-btn"
            disabled={isSaving}
            className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            Xuất bản ngay
          </button>
        </div>
      </div>

      {/* Submissions notice banner */}
      {hasSubmissions && (
        <div className="flex items-start gap-3.5 p-4 sm:p-5 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/80 rounded-2xl text-xs text-sky-900 dark:text-sky-200 shadow-sm">
          <div className="p-2 rounded-xl bg-sky-100 dark:bg-sky-900/60 text-sky-600 dark:text-sky-400 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-sky-950 dark:text-white flex items-center gap-2">
              Bài thi đã có {submissionsCount} học sinh nộp bài
            </h4>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-xs">
              Điểm số câu hỏi được giữ cố định để bảo đảm tính công bằng. Bạn có thể tự do cập nhật nội dung, lời giải và <strong>cấu hình đáp án tự luận (chấm tuyệt đối & tiêu chí từ khóa)</strong>. Khi bấm lưu, hệ thống sẽ <strong>tự động chấm điểm (auto-grade)</strong> lại các bài làm tự luận của học sinh!
            </p>
          </div>
        </div>
      )}

      {/* Main Settings Card */}
      <div className="bg-white dark:bg-[#172033] rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-700 shadow-sm space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            {isEditing ? 'Chỉnh sửa bài kiểm tra' : 'Thiết lập bài kiểm tra mới'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Cấu hình thời lượng, thể lệ làm bài và thời gian công bố đáp án
          </p>
        </div>

        {/* Title & Description */}
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Tiêu đề bài kiểm tra *
            </label>
            <input
              type="text"
              aria-label="Tiêu đề bài kiểm tra"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-300"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Mô tả ngắn & hướng dẫn làm bài
            </label>
            <textarea
              rows={2}
              aria-label="Mô tả ngắn & hướng dẫn làm bài"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 text-xs md:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-300"
            />
          </div>
        </div>

        {/* Configurations Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4 pt-2">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Chế độ
            </label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as 'QUIZ' | 'PRACTICE')}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-900 dark:text-white focus:outline-none"
            >
              <option value="QUIZ">Bài Thi</option>
              <option value="PRACTICE">Ôn Tập</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Môn học
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Thời lượng làm bài (phút)
            </label>
            <NumberInput
              min={1}
              defaultValue={45}
              value={durationMinutes}
              onChange={(val) => setDurationMinutes(val)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Số lần làm tối đa
            </label>
            <NumberInput
              min={1}
              defaultValue={1}
              value={totalAttempts}
              onChange={(val) => setTotalAttempts(val)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Thang điểm
            </label>
            <select
              value={totalPoints}
              onChange={async (e) => {
                const val = Number(e.target.value);
                const confirmed = await useUiStore.getState().confirm({
                  title: 'Xác nhận thay đổi thang điểm',
                  description: 'Thay đổi thang điểm sẽ chia lại toàn bộ điểm các câu hỏi hiện có. Bạn có chắc chắn?',
                  variant: 'warning'
                });
                if (confirmed) {
                  setTotalPoints(val);
                  setQuestions(prev => {
                    try {
                      return rebalance(prev.map(q => ({ ...q, isLocked: false })), val) as Question[];
                    } catch {
                      return prev;
                    }
                  });
                }
              }}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-900 dark:text-white focus:outline-none"
            >
              <option value={1000}>Thang 10 (10.00)</option>
              <option value={10000}>Thang 100 (100.0)</option>
              <option value={400}>Thang 4 (4.00)</option>
            </select>
          </div>
        </div>

        {/* Assignment & Deadlines */}
        <QuizAudienceSettings
          assignMode={assignMode}
          assignedStudentIds={assignedStudentIds}
          availableGroupClasses={availableGroupClasses}
          availableStudents={availableStudents}
          classId={classId}
          endTime={endTime}
          setAssignMode={setAssignMode}
          setAssignedStudentIds={setAssignedStudentIds}
          setClassId={setClassId}
          setEndTime={setEndTime}
          setStartTime={setStartTime}
          startTime={startTime}
        />

        {/* Answer Release Settings */}
        <AnswerReleaseSettings
          customReleaseDate={customReleaseDate}
          endTime={endTime}
          manualEssayQuestionNumbers={manualEssayQuestionNumbers}
          releaseMode={releaseMode}
          requiresManualEssayGrading={requiresManualEssayGrading}
          setCustomReleaseDate={setCustomReleaseDate}
          setReleaseMode={setReleaseMode}
        />

        {/* Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-2 text-xs">
          <label className={`flex items-center gap-2 ${requiresManualEssayGrading ? 'cursor-not-allowed text-slate-400 dark:text-slate-500' : 'cursor-pointer text-slate-700 dark:text-slate-300'}`}>
            <input
              type="checkbox"
              checked={shuffleQuestions}
              onChange={(e) => setShuffleQuestions(e.target.checked)}
              className="rounded-md text-sky-600 focus:ring-sky-400"
            />
            <span>Đảo thứ tự câu hỏi</span>
          </label>
          <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={shuffleAnswers}
              onChange={(e) => setShuffleAnswers(e.target.checked)}
              className="rounded-md text-sky-600 focus:ring-sky-400"
            />
            <span>Đảo thứ tự các đáp án</span>
          </label>
          <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showScoreImmediately}
              onChange={(e) => setShowScoreImmediately(e.target.checked)}
              className="rounded-md text-sky-600 focus:ring-sky-400"
            />
            <span>Hiển thị điểm ngay sau nộp</span>
          </label>
          <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showCorrectAnswers}
              onChange={(e) => setShowCorrectAnswers(e.target.checked)}
              className="rounded-md text-sky-600 focus:ring-sky-400"
            />
            <span>{requiresManualEssayGrading ? 'Cho xem đáp án sau khi chấm xong' : 'Cho xem đáp án đúng khi công bố'}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={showExplanation}
              onChange={(e) => setShowExplanation(e.target.checked)}
              className="rounded-md text-sky-600 focus:ring-sky-400"
            />
            <span>{requiresManualEssayGrading ? 'Cho xem lời giải sau khi chấm xong' : 'Cho xem lời giải khi công bố'}</span>
          </label>
        </div>
      </div>

      {/* Question Builder Section */}
      <QuestionBuilder 
        questions={questions} 
        onChange={setQuestions}
        totalPoints={totalPoints}
        hasSubmissions={hasSubmissions}
        onImportFromBank={handleOpenBankModal}
        onSaveToBank={handleSaveToBank}
        onImportFromDocx={handleImportDocx}
      />

      {/* Bank Import Modal */}
      <BankImportModal
        bankQuestions={bankQuestions}
        handleImportBankQuestions={handleImportBankQuestions}
        isLoadingBank={isLoadingBank}
        selectedBankQIds={selectedBankQIds}
        setSelectedBankQIds={setSelectedBankQIds}
        setShowBankModal={setShowBankModal}
        showBankModal={showBankModal}
      />

      {/* Save Questions to Bank Modal */}
      <SaveToBankModal
        handleExecuteSaveToBank={handleExecuteSaveToBank}
        isSavingToBank={isSavingToBank}
        questions={questions}
        saveBankSearch={saveBankSearch}
        saveBankSubject={saveBankSubject}
        saveBankTypeFilter={saveBankTypeFilter}
        selectedSaveBankQIds={selectedSaveBankQIds}
        setSaveBankSearch={setSaveBankSearch}
        setSaveBankSubject={setSaveBankSubject}
        setSaveBankTypeFilter={setSaveBankTypeFilter}
        setSelectedSaveBankQIds={setSelectedSaveBankQIds}
        setShowSaveBankModal={setShowSaveBankModal}
        showSaveBankModal={showSaveBankModal}
      />
    </div>
  );
};
