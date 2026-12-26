import React from 'react';
import { Question, QuestionType, AnswerOption, EssayRubric } from '../../types/question';
import { Plus, Trash2, Copy, CheckCircle, Circle, Square, CheckSquare, Upload, Image as ImageIcon, X, Save, RefreshCw, Lock, Unlock, AlertTriangle, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { uploadService } from '../../services/upload.service';
import { rebalance } from '../../utils/points.util';
import { useUiStore } from '../../stores/ui.store';
import { resolveImageUrl } from '../../utils/image.util';
import { NumberInput } from '../common/NumberInput';
import { statementLabel } from '../../utils/quiz.utils';

interface QuestionBuilderProps {
  questions: Question[];
  onChange: (questions: Question[]) => void;
  totalPoints: number;
  hasSubmissions?: boolean;
  onImportFromBank?: () => void;
  onSaveToBank?: (qIndex: number) => void;
  onImportFromDocx?: (file: File) => void;
}

export const QuestionBuilder: React.FC<QuestionBuilderProps> = ({
  questions,
  onChange,
  totalPoints,
  hasSubmissions = false,
  onImportFromBank,
  onSaveToBank,
  onImportFromDocx,
}) => {
  const [uploadingImageFor, setUploadingImageFor] = React.useState<number | null>(null);
  const [activeQuestionId, setActiveQuestionId] = React.useState<string | null>(questions[0]?.id ?? null);
  const { addToast } = useUiStore();

  // Lưu đề đổi id tạm của câu mới thành id của máy chủ: giữ mở câu ở đúng vị trí đó thay vì nhảy về câu 1
  const previousQuestionsRef = React.useRef(questions);
  React.useEffect(() => {
    const previous = previousQuestionsRef.current;
    previousQuestionsRef.current = questions;
    if (questions.length === 0 || questions.some(question => question.id === activeQuestionId)) return;
    const previousIndex = previous.length === questions.length
      ? previous.findIndex(question => question.id === activeQuestionId)
      : -1;
    setActiveQuestionId(questions[Math.max(previousIndex, 0)].id);
  }, [activeQuestionId, questions]);

  const safeRebalance = (qs: Question[]) => {
    if (hasSubmissions) {
      return qs;
    }
    try {
      return rebalance(qs, totalPoints) as Question[];
    } catch (e: any) {
      addToast({ type: 'error', title: 'Lỗi chia điểm', message: e.message });
      return qs;
    }
  };

  const handleAddQuestion = () => {
    const questionId = `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newQ: Question = {
      id: questionId,
      quizId: '',
      content: '',
      type: 'SINGLE_CHOICE',
      score: 2,
      points: 0,
      isLocked: false,
      explanation: '',
      order: questions.length + 1,
      options: [
        { id: `opt-${Date.now()}-1`, text: '', isCorrect: true },
        { id: `opt-${Date.now()}-2`, text: '', isCorrect: false },
        { id: `opt-${Date.now()}-3`, text: '', isCorrect: false },
        { id: `opt-${Date.now()}-4`, text: '', isCorrect: false },
      ],
    };
    onChange(safeRebalance([...questions, newQ]));
    setActiveQuestionId(questionId);

    // Teachers commonly add the next question while they are already at the
    // bottom of a long exam. Keep the newly created card in view and ready to edit.
    window.setTimeout(() => {
      const card = document.getElementById(`question-card-${questionId}`);
      card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card?.querySelector<HTMLTextAreaElement>('textarea[aria-label="Nội dung câu hỏi"]')?.focus();
    }, 0);
  };

  const handleUpdateQuestion = (index: number, updated: Partial<Question>) => {
    const next = [...questions];
    next[index] = { ...next[index], ...updated };
    // If points are updated manually, we lock it and rebalance
    if (updated.points !== undefined) {
      next[index].isLocked = true;
      onChange(safeRebalance(next));
    } else if (updated.isLocked !== undefined) {
      // Just rebalance if lock status changed
      onChange(safeRebalance(next));
    } else {
      onChange(next);
    }
  };

  const handleUploadQuestionImage = async (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingImageFor(index);
      try {
        const res = await uploadService.uploadFile(file, 'quiz-master/de-bai');
        if (res?.url) {
          handleUpdateQuestion(index, { imageUrl: res.url });
          setUploadingImageFor(null);
          return;
        }
      } catch (uploadErr) {
        console.warn('Direct upload failed, fallback to base64 DataURL', uploadErr);
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        handleUpdateQuestion(index, { imageUrl: reader.result as string });
        setUploadingImageFor(null);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error('Failed to read file', err);
      addToast({ type: 'error', title: 'Tải ảnh thất bại!' });
      setUploadingImageFor(null);
    }
  };

  const handleDeleteQuestion = (index: number) => {
    if (hasSubmissions) {
      addToast({
        type: 'warning',
        title: 'Không thể xóa câu hỏi',
        message: 'Bài thi đã có học sinh làm bài. Không thể xóa câu hỏi để bảo toàn dữ liệu bài nộp.',
      });
      return;
    }
    const next = questions.filter((_, i) => i !== index);
    onChange(safeRebalance(next));
  };

  const handleDuplicateQuestion = (index: number) => {
    const source = questions[index];
    const duplicated: Question = {
      ...source,
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      quizId: '',
      content: `${source.content} (Bản sao)`,
      options: source.options.map((opt, i) => ({
        ...opt,
        id: `opt-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
      })),
      order: questions.length + 1,
      isLocked: false,
    };
    const next = [...questions];
    next.splice(index + 1, 0, duplicated);
    onChange(safeRebalance(next));
  };

  const handleTypeChange = async (index: number, newType: QuestionType) => {
    const q = questions[index];
    if (newType !== q.type && (newType === 'MULTIPLE_TRUE_FALSE' || q.type === 'MULTIPLE_TRUE_FALSE')) {
      const confirmed = await useUiStore.getState().confirm({ title: 'Thay đổi loại câu hỏi', description: 'Danh sách đáp án hiện tại sẽ được thay thế.', variant: 'warning' });
      if (!confirmed) return;
    }
    let newOptions: AnswerOption[] = [...q.options];

    if (newType === 'MULTIPLE_TRUE_FALSE') {
      // Deliberately leave each statement unconfigured. The save validation
      // requires a boolean value, preventing accidental "all true" questions.
      newOptions = Array.from({ length: 4 }, () => ({ id: crypto.randomUUID(), text: '', isCorrect: undefined }));
    } else if (newType === 'TRUE_FALSE') {
      newOptions = [
        { id: `opt-${Date.now()}-1`, text: 'Đúng (True)', isCorrect: true },
        { id: `opt-${Date.now()}-2`, text: 'Sai (False)', isCorrect: false },
      ];
    } else if (newType === 'ESSAY') {
      newOptions = [];
      const currentRubric = q.essayRubric || { acceptedAnswers: [], criteria: [] };
      handleUpdateQuestion(index, { type: newType, options: newOptions, essayRubric: currentRubric });
      return;
    } else if (q.type === 'TRUE_FALSE' || q.type === 'ESSAY' || q.type === 'MULTIPLE_TRUE_FALSE') {
      newOptions = [
        { id: `opt-${Date.now()}-1`, text: 'Đáp án A', isCorrect: true },
        { id: `opt-${Date.now()}-2`, text: 'Đáp án B', isCorrect: false },
        { id: `opt-${Date.now()}-3`, text: 'Đáp án C', isCorrect: false },
        { id: `opt-${Date.now()}-4`, text: 'Đáp án D', isCorrect: false },
      ];
    }

    handleUpdateQuestion(index, { type: newType, options: newOptions });
  };

  const handleOptionTextChange = (qIndex: number, optIndex: number, text: string) => {
    const q = questions[qIndex];
    const newOptions = [...q.options];
    newOptions[optIndex] = { ...newOptions[optIndex], text };
    handleUpdateQuestion(qIndex, { options: newOptions });
  };

  const handleToggleCorrect = (qIndex: number, optIndex: number) => {
    const q = questions[qIndex];
    const newOptions = q.options.map((opt, idx) => {
      if (q.type === 'SINGLE_CHOICE' || q.type === 'TRUE_FALSE') {
        return { ...opt, isCorrect: idx === optIndex };
      }
      // MULTIPLE_CHOICE toggle
      if (idx === optIndex) {
        return { ...opt, isCorrect: !opt.isCorrect };
      }
      return opt;
    });

    handleUpdateQuestion(qIndex, { options: newOptions });
  };

  const handleAddOption = (qIndex: number) => {
    const q = questions[qIndex];
    const newOption: AnswerOption = {
      id: `opt-${Date.now()}-${q.options.length + 1}`,
      text: '',
      isCorrect: false,
    };
    handleUpdateQuestion(qIndex, { options: [...q.options, newOption] });
  };

  const handleRemoveOption = (qIndex: number, optIndex: number) => {
    const q = questions[qIndex];
    if (q.options.length <= 2) return;
    const newOptions = q.options.filter((_, i) => i !== optIndex);
    handleUpdateQuestion(qIndex, { options: newOptions });
  };

  const currentTotalPoints = questions.reduce((sum, q) => sum + (q.points || 0), 0);
  const isPointsBalanced = currentTotalPoints === totalPoints;
  const pointDiff = totalPoints - currentTotalPoints;
  const questionIssue = (question: Question): string | null => {
    if (!question.content.trim()) return 'Thiếu nội dung';
    if (question.type === 'MULTIPLE_TRUE_FALSE') {
      if (question.options.some(option => !option.text.trim())) return 'Thiếu nhận định';
      if (question.options.some(option => typeof option.isCorrect !== 'boolean')) return 'Chưa chọn Đúng/Sai';
      return null;
    }
    if (question.type !== 'ESSAY') {
      if (question.options.filter(option => option.text.trim()).length < 2) return 'Thiếu đáp án';
      if (!question.options.some(option => option.isCorrect)) return 'Chưa chọn đáp án đúng';
    }
    return null;
  };

  const openQuestion = (id: string) => {
    setActiveQuestionId(id);
    window.setTimeout(() => document.getElementById(`question-card-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };

  const toggleQuestion = (id: string, isExpanded: boolean) => {
    setActiveQuestionId(isExpanded ? null : id);
    // When opening a collapsed card, keep its header below the sticky points
    // summary and question navigator instead of revealing it underneath them.
    if (!isExpanded) {
      window.setTimeout(() => document.getElementById(`question-card-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sticky Points Bar */}
      <div className={`sticky top-0 z-40 p-4 rounded-b-2xl border-x border-b shadow-sm backdrop-blur-md transition-colors ${isPointsBalanced ? 'bg-emerald-50/90 border-emerald-200 dark:bg-emerald-950/80 dark:border-emerald-800' : 'bg-rose-50/90 border-rose-200 dark:bg-rose-950/80 dark:border-rose-800'}`}>
        <div className="flex flex-wrap items-center justify-between gap-4 max-w-5xl mx-auto">
          <div className="flex items-center gap-3">
            {isPointsBalanced ? (
              <CheckCircle className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertTriangle className="w-6 h-6 text-rose-600 dark:text-rose-400" />
            )}
            <div>
              <h4 className={`text-sm font-bold ${isPointsBalanced ? 'text-emerald-800 dark:text-emerald-300' : 'text-rose-800 dark:text-rose-300'}`}>
                Tổng điểm: {(currentTotalPoints / 100).toFixed(2)} / {(totalPoints / 100).toFixed(2)}
              </h4>
              {!isPointsBalanced && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400 mt-0.5">
                  {pointDiff > 0 ? `Đang thiếu ${(pointDiff / 100).toFixed(2)}đ` : `Đang vượt ${(-pointDiff / 100).toFixed(2)}đ`}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              if (questions.some(q => q.isLocked)) {
                const confirmed = await useUiStore.getState().confirm({
                  title: 'Mở khóa điểm',
                  description: 'Có câu đang bị khóa. Bạn có chắc muốn mở khóa tất cả và chia đều lại?',
                  variant: 'warning'
                });
                if (!confirmed) return;
              }
              const unlockedQs = questions.map(q => ({ ...q, isLocked: false }));
              onChange(safeRebalance(unlockedQs));
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:bg-white text-slate-700 dark:text-slate-300 shadow-sm"
          >
            <RefreshCw className="w-4 h-4" />
            Chia đều lại
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Bộ câu hỏi bài kiểm tra ({questions.length} câu)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Soạn nội dung, thiết lập các lựa chọn đáp án và ghi chú lời giải
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {questions.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                const confirmed = await useUiStore.getState().confirm({
                  title: 'Xóa toàn bộ câu hỏi',
                  description: 'Bạn có chắc chắn muốn xoá toàn bộ câu hỏi trong bài thi?',
                  variant: 'danger',
                  confirmText: 'Xóa tất cả'
                });
                if (confirmed) {
                  onChange([]);
                }
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-100 dark:hover:bg-rose-900/40 shadow-sm transition-all"
            >
              <Trash2 className="w-4 h-4" />
              Xoá tất cả
            </button>
          )}
          {onImportFromBank && (
            <button
              type="button"
              onClick={onImportFromBank}
              className="flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-900/60 hover:bg-sky-50 dark:hover:bg-sky-900/40 shadow-sm transition-all"
            >
              <Upload className="w-4 h-4" />
              Nhập từ Ngân hàng
            </button>
          )}
          {onImportFromDocx && (
            <label className="cursor-pointer flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-900/60 hover:bg-sky-50 dark:hover:bg-sky-900/40 shadow-sm transition-all">
              <Upload className="w-4 h-4" />
              Nhập từ thiết bị
              <input 
                type="file" 
                accept=".docx,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf" 
                className="hidden" 
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onImportFromDocx(file);
                  }
                  e.target.value = '';
                }} 
              />
            </label>
          )}
          <button
            type="button"
            onClick={handleAddQuestion}
            id="add-question-btn"
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white shadow-sm shadow-sky-200 dark:shadow-none transition-all"
          >
            <Plus className="w-4 h-4" />
            Thêm câu hỏi
          </button>
        </div>
      </div>

      {questions.length > 1 && (
        <nav aria-label="Điều hướng câu hỏi" className="sticky top-20 z-30 flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-800/95">
          <span className="self-center mr-1 text-xs font-bold text-slate-500 dark:text-slate-400">Đi tới:</span>
          {questions.map((question, index) => {
            const issue = questionIssue(question);
            const isActive = activeQuestionId === question.id;
            return (
              <button
                type="button"
                key={question.id}
                onClick={() => openQuestion(question.id)}
                title={issue ? `Câu ${index + 1}: ${issue}` : `Mở câu ${index + 1}`}
                className={`min-w-8 rounded-lg px-2 py-1.5 text-xs font-bold transition-colors ${isActive ? 'bg-sky-600 text-white' : issue ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-300 dark:bg-amber-950/40 dark:text-amber-200' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-200'}`}
              >
                {index + 1}
              </button>
            );
          })}
        </nav>
      )}

      <AnimatePresence>
        {questions.map((q, qIndex) => {
          const isMultiple = q.type === 'MULTIPLE_CHOICE';
          const isExpanded = activeQuestionId === q.id;
          const issue = questionIssue(q);

          return (
            <motion.div
              key={q.id || qIndex}
              id={`question-card-${q.id}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="scroll-mt-56 bg-white/90 dark:bg-slate-800/90 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-700/80 shadow-xs space-y-4"
            >
              {/* Question Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-700/60">
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 font-bold text-xs flex items-center justify-center">
                    {qIndex + 1}
                  </span>

                  <button
                    type="button"
                    onClick={() => toggleQuestion(q.id, isExpanded)}
                    aria-expanded={isExpanded}
                    className="flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    {isExpanded ? 'Thu gọn' : 'Mở'}
                  </button>
                  {/* Question Type Select */}
                  <select
                    value={q.type}
                    onChange={(e) => handleTypeChange(qIndex, e.target.value as QuestionType)}
                    className="text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700 px-3 py-1.5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-300"
                  >
                    <option value="SINGLE_CHOICE">Một đáp án đúng</option>
                    <option value="MULTIPLE_CHOICE">Nhiều đáp án đúng</option>
                    <option value="TRUE_FALSE">Đúng / Sai</option>
                    <option value="MULTIPLE_TRUE_FALSE">Trắc nghiệm Đúng/Sai nhiều nhận định</option>
                    <option value="ESSAY">Tự luận (Tải ảnh)</option>
                  </select>
                  {issue && <span className="rounded-md bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">{issue}</span>}
                </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={hasSubmissions}
                      onClick={() => handleUpdateQuestion(qIndex, { isLocked: !q.isLocked })}
                      title={hasSubmissions ? "Bài thi đã có học sinh làm bài, điểm số được cố định" : (q.isLocked ? "Mở khóa điểm" : "Khóa điểm")}
                      className={`p-1.5 rounded-lg transition-colors ${hasSubmissions ? 'opacity-40 cursor-not-allowed text-slate-400' : (q.isLocked ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800')}`}
                    >
                      {q.isLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                    </button>
                    {/* Points input */}
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400" title={hasSubmissions ? "Bài thi đã có học sinh làm bài, không thể sửa điểm trực tiếp" : "Phần dư 0.01đ được cộng vào các câu đầu để tổng điểm khớp 100%"}>
                      <span>Điểm:</span>
                      <NumberInput
                        step="0.01"
                        min={0}
                        precision={2}
                        disabled={hasSubmissions}
                        value={Number(((q.points || 0) / 100).toFixed(2))}
                        onChange={(val) => {
                          handleUpdateQuestion(qIndex, { points: Math.round(val * 100) });
                        }}
                        className={`w-20 rounded-xl border px-2 py-1 text-center font-bold text-amber-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-300 ${hasSubmissions ? 'opacity-60 cursor-not-allowed bg-slate-100 dark:bg-slate-800' : (q.isLocked ? 'border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/20' : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-700')}`}
                      />
                      {questions.length > 1 && !hasSubmissions && (
                        <button
                          type="button"
                          title="Đặt mức điểm này làm mặc định cho tất cả câu"
                          onClick={async () => {
                            const confirmed = await useUiStore.getState().confirm({
                              title: 'Cập nhật điểm hàng loạt',
                              description: `Bạn có muốn đặt điểm ${((q.points || 0) / 100).toFixed(2)} cho tất cả các câu? (Lưu ý: Nếu tổng điểm vượt mức, hệ thống sẽ cảnh báo khi xuất bản)`,
                              variant: 'warning'
                            });
                            if (confirmed) {
                              const newPoints = q.points || 0;
                              onChange(questions.map(qq => ({ ...qq, points: newPoints, isLocked: true })));
                            }
                          }}
                          className="p-1 rounded-lg text-sky-400 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-900/40 transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                  <button
                    type="button"
                    onClick={() => handleDuplicateQuestion(qIndex)}
                    title="Nhân bản câu hỏi"
                    className="inline-flex items-center gap-1 p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <Copy className="w-4 h-4" />
                      <span className="hidden sm:inline">Nhân bản</span>
                  </button>
                  <button
                    type="button"
                    disabled={hasSubmissions}
                    onClick={() => handleDeleteQuestion(qIndex)}
                    title={hasSubmissions ? "Bài thi đã có học sinh làm bài, không thể xóa câu hỏi" : "Xóa câu hỏi"}
                    className={`inline-flex items-center gap-1 p-1.5 rounded-xl ${hasSubmissions ? 'opacity-30 cursor-not-allowed text-slate-400' : 'text-rose-600 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40'}`}
                  >
                    <Trash2 className="w-4 h-4" />
                    <span className="hidden sm:inline">Xóa</span>
                  </button>
                  {onSaveToBank && (
                    <button
                      type="button"
                      onClick={() => onSaveToBank(qIndex)}
                      title="Lưu vào ngân hàng câu hỏi"
                      className="inline-flex items-center gap-1 p-1.5 rounded-xl text-sky-600 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-900/40 ml-2 border-l border-slate-200 dark:border-slate-700 pl-3"
                    >
                      <Save className="w-4 h-4" />
                      <span className="hidden sm:inline">Ngân hàng</span>
                    </button>
                  )}
                </div>
              </div>

              {isExpanded && <>
              {/* Question Content TextArea */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Nội dung câu hỏi *
                </label>
                <textarea
                  rows={2}
                  aria-label="Nội dung câu hỏi"
                  value={q.content}
                  onChange={(e) => handleUpdateQuestion(qIndex, { content: e.target.value })}
                  onInput={(e) => {
                    const target = e.target as HTMLTextAreaElement;
                    target.style.height = 'auto';
                    target.style.height = `${target.scrollHeight}px`;
                  }}
                  ref={(el) => {
                    if (el) {
                      el.style.height = 'auto';
                      el.style.height = `${el.scrollHeight}px`;
                    }
                  }}
                  className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 p-3 text-sm text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-300 resize-none overflow-hidden"
                />

                {/* Question Image Attachment */}
                <div className="mt-3">
                  {q.imageUrl ? (
                    <div className="relative inline-block group">
                      <img src={resolveImageUrl(q.imageUrl)} alt="Đề bài" className="max-h-40 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40" />
                      <button
                        type="button"
                        onClick={() => handleUpdateQuestion(qIndex, { imageUrl: undefined })}
                        className="absolute -top-2 -right-2 bg-rose-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label className={`cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${uploadingImageFor === qIndex ? 'bg-slate-100 text-slate-400 border-slate-200' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'}`}>
                      {uploadingImageFor === qIndex ? <span className="animate-spin w-4 h-4 rounded-full border-2 border-slate-300 border-t-slate-600" /> : <ImageIcon className="w-4 h-4" />}
                      <span>{uploadingImageFor === qIndex ? 'Đang tải...' : 'Đính kèm ảnh đề bài'}</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadQuestionImage(qIndex, e)} disabled={uploadingImageFor === qIndex} />
                    </label>
                  )}
                </div>
              </div>

              {/* Options List */}
              {q.type === 'MULTIPLE_TRUE_FALSE' && (
                <div className="space-y-3">
                  {q.options.map((statement, index) => (
                    <div key={statement.id} className="flex flex-wrap items-start gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                      <span className="pt-2 font-bold">{statementLabel(index)}</span>
                      <textarea aria-label={`Nội dung nhận định ${statementLabel(index)}`} value={statement.text} onChange={event => handleOptionTextChange(qIndex, index, event.target.value)} className="min-w-0 flex-1 rounded-lg border p-2 dark:bg-slate-800" />
                      <div className="flex gap-3 p-2">
                        {[true, false].map(value => <label key={String(value)} className="flex items-center gap-1 text-sm"><input type="radio" name={`correct-${q.id}-${statement.id}`} checked={statement.isCorrect === value} onChange={() => handleUpdateQuestion(qIndex, { options: q.options.map(item => item.id === statement.id ? { ...item, isCorrect: value } : item) })} />{value ? 'Đúng' : 'Sai'}</label>)}
                      </div>
                      <button type="button" disabled={q.options.length <= 2} onClick={() => handleUpdateQuestion(qIndex, { options: q.options.filter(item => item.id !== statement.id) })} aria-label={`Xóa nhận định ${statementLabel(index)}`} className="p-2 disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  ))}
                  <p className="text-xs text-slate-500 dark:text-slate-400">{q.options.filter(option => typeof option.isCorrect === 'boolean').length}/{q.options.length} nhận định đã chọn đáp án.</p>
                  <button type="button" onClick={() => handleUpdateQuestion(qIndex, { options: [...q.options, { id: crypto.randomUUID(), text: '', isCorrect: undefined }] })} className="text-sm font-semibold text-sky-600">Thêm nhận định</button>
                </div>
              )}
              {q.type !== 'ESSAY' && q.type !== 'MULTIPLE_TRUE_FALSE' && (
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Các lựa chọn đáp án (tích vào biểu tượng để chọn đáp án đúng):
                </label>

                {q.options.map((opt, optIndex) => {
                  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
                  const letter = letters[optIndex] || String(optIndex + 1);

                  return (
                    <div key={opt.id || optIndex} className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleToggleCorrect(qIndex, optIndex)}
                        title={opt.isCorrect ? 'Đáp án đúng' : 'Đánh dấu là đáp án đúng'}
                        className={`p-1.5 rounded-xl transition-colors ${
                          opt.isCorrect
                            ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60'
                            : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                        }`}
                      >
                        {isMultiple ? (
                          opt.isCorrect ? (
                            <CheckSquare className="w-5 h-5" />
                          ) : (
                            <Square className="w-5 h-5" />
                          )
                        ) : opt.isCorrect ? (
                          <CheckCircle className="w-5 h-5" />
                        ) : (
                          <Circle className="w-5 h-5" />
                        )}
                      </button>

                      <span className="w-6 text-xs font-bold text-slate-400 text-center">
                        {letter}
                      </span>

                      <input
                        type="text"
                        aria-label={`Nội dung lựa chọn ${letter}`}
                        value={opt.text}
                        onChange={(e) =>
                          handleOptionTextChange(qIndex, optIndex, e.target.value)
                        }
                        className={`flex-1 rounded-xl border p-2.5 text-xs md:text-sm text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-300 ${
                          opt.isCorrect
                            ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                        }`}
                      />

                      {q.type !== 'TRUE_FALSE' && q.options.length > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveOption(qIndex, optIndex)}
                          className="p-1 text-slate-300 hover:text-rose-500 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}

                {q.type !== 'TRUE_FALSE' && (
                  <button
                    type="button"
                    onClick={() => handleAddOption(qIndex)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline mt-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm lựa chọn
                  </button>
                )}
              </div>
              )}

              {/* Essay Rubric */}
              {q.type === 'ESSAY' && (
                <div className="space-y-4 border-t border-slate-100 dark:border-slate-700/60 pt-4 mt-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-800 dark:text-white mb-2">Cấu hình chấm tự luận tự động</h4>

                    <div className="flex items-center gap-2 mb-3 p-2.5 bg-sky-50 dark:bg-sky-950/40 border border-sky-200/80 dark:border-sky-800/80 rounded-xl text-xs text-sky-800 dark:text-sky-300">
                      <Sparkles className="w-4 h-4 text-sky-500 shrink-0" />
                      <span>
                        {hasSubmissions
                          ? 'Bài thi đã có học sinh làm bài. Khi bạn thêm/sửa đáp án và bấm lưu, hệ thống sẽ tự động chấm điểm (auto-grade) lại cho các bài làm đã nộp!'
                          : 'Điền các câu trả lời đúng tuyệt đối hoặc từ khóa để hệ thống tự động chấm điểm khi học sinh nộp bài.'}
                      </span>
                    </div>
                    
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Đáp án đúng tuyệt đối (mỗi đáp án 1 dòng)
                        </label>
                        <textarea
                          rows={3}
                          aria-label="Đáp án đúng tuyệt đối"
                          value={q.essayRubric?.acceptedAnswers?.join('\n') || ''}
                          onChange={(e) => {
                            const answers = e.target.value.split('\n');
                            const currentRubric = q.essayRubric || { acceptedAnswers: [], criteria: [] };
                            handleUpdateQuestion(qIndex, { 
                              essayRubric: { ...currentRubric, acceptedAnswers: answers }
                            });
                          }}
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-300"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                          Tiêu chí chấm điểm (chấm theo từ khóa)
                        </label>
                        
                        <div className="space-y-3">
                          {(q.essayRubric?.criteria || []).map((criterion, cIndex) => (
                            <div key={criterion.id || cIndex} className="p-3 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-xl relative">
                              <button
                                type="button"
                                onClick={() => {
                                  const newCriteria = [...(q.essayRubric?.criteria || [])];
                                  newCriteria.splice(cIndex, 1);
                                  handleUpdateQuestion(qIndex, {
                                    essayRubric: { ...(q.essayRubric as EssayRubric), criteria: newCriteria }
                                  });
                                }}
                                className="absolute top-2 right-2 text-slate-400 hover:text-rose-500"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                              
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pr-6">
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Mô tả tiêu chí
                                  </label>
                                  <input
                                    type="text"
                                    aria-label="Mô tả tiêu chí"
                                    value={criterion.description}
                                    onChange={(e) => {
                                      const newCriteria = [...(q.essayRubric?.criteria || [])];
                                      newCriteria[cIndex] = { ...criterion, description: e.target.value };
                                      handleUpdateQuestion(qIndex, {
                                        essayRubric: { ...(q.essayRubric as EssayRubric), criteria: newCriteria }
                                      });
                                    }}
                                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-300"
                                  />
                                </div>
                                <div className="flex gap-2 items-end">
                                  <div className="flex-1">
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                      Từ khóa (phân cách bằng dấu phẩy)
                                    </label>
                                    <input
                                      type="text"
                                      aria-label="Từ khóa chấm điểm"
                                      value={criterion.keywords.join(', ')}
                                      onChange={(e) => {
                                        const kws = e.target.value.split(',').map(k => k.trim()).filter(k => k !== '');
                                        const newCriteria = [...(q.essayRubric?.criteria || [])];
                                        newCriteria[cIndex] = { ...criterion, keywords: kws };
                                        handleUpdateQuestion(qIndex, {
                                          essayRubric: { ...(q.essayRubric as EssayRubric), criteria: newCriteria }
                                        });
                                      }}
                                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-300"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 text-center">
                                      Điểm
                                    </label>
                                    <NumberInput
                                      aria-label="Điểm tiêu chí"
                                      min={0}
                                      step="0.1"
                                      defaultValue={0}
                                      title="Điểm tối đa cho tiêu chí này"
                                      value={criterion.maxPoints || 0}
                                      onChange={(pts) => {
                                        const newCriteria = [...(q.essayRubric?.criteria || [])];
                                        newCriteria[cIndex] = { ...criterion, maxPoints: pts };
                                        handleUpdateQuestion(qIndex, {
                                          essayRubric: { ...(q.essayRubric as EssayRubric), criteria: newCriteria },
                                        });
                                      }}
                                      className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-xs text-center text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-300"
                                    />
                                  </div>
                                </div>
                                <div className="col-span-full">
                                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer w-fit">
                                    <input
                                      type="checkbox"
                                      checked={!!criterion.requireAll}
                                      onChange={(e) => {
                                        const newCriteria = [...(q.essayRubric?.criteria || [])];
                                        newCriteria[cIndex] = { ...criterion, requireAll: e.target.checked };
                                        handleUpdateQuestion(qIndex, {
                                          essayRubric: { ...(q.essayRubric as EssayRubric), criteria: newCriteria }
                                        });
                                      }}
                                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                                    />
                                    Bắt buộc có tất cả từ khóa mới đạt điểm
                                  </label>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const currentRubric = q.essayRubric || { acceptedAnswers: [], criteria: [] };
                            const newCriteria = [
                              ...currentRubric.criteria,
                              { id: `crit-${Date.now()}`, description: '', keywords: [], maxPoints: q.points || 1 }
                            ];
                            handleUpdateQuestion(qIndex, {
                              essayRubric: { ...currentRubric, criteria: newCriteria }
                            });
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline mt-2"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Thêm tiêu chí
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Explanation Field */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Lời giải thích chi tiết (hiển thị khi công bố đáp án)
                </label>
                <textarea
                  rows={3}
                  aria-label="Lời giải thích chi tiết"
                  value={q.explanation || ''}
                  onChange={(e) => handleUpdateQuestion(qIndex, { explanation: e.target.value })}
                  placeholder="Nhập lời giải; nhấn Enter để xuống dòng…"
                  className="w-full min-h-24 resize-y rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 p-2.5 text-xs leading-relaxed text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-300"
                />
              </div>
              </>}
            </motion.div>
          );
        })}
      </AnimatePresence>

      {questions.length === 0 && (
        <div className="p-8 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Chưa có câu hỏi nào. Bắt đầu bằng câu hỏi đầu tiên của bạn.
          </p>
          <button
            type="button"
            onClick={handleAddQuestion}
            className="inline-flex items-center gap-2 mt-4 px-4 py-2.5 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Thêm câu hỏi đầu tiên
          </button>
        </div>
      )}

      {questions.length > 0 && (
        <div className="flex flex-col items-center gap-2 py-2">
          <button
            type="button"
            onClick={handleAddQuestion}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-sm font-bold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/50 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Thêm câu hỏi tiếp theo
          </button>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Câu hỏi mới sẽ được thêm ở cuối đề.</p>
        </div>
      )}
    </div>
  );
};
