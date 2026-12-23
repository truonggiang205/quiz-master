import React from 'react';
import { Modal } from '../../common/Modal';
import { AlertCircle, FileText } from 'lucide-react';
import { LearningLog, Lesson, SaveLearningLogPayload } from '../../../types/teaching';
import type { RosterStudent } from './types';

interface LogEditModalProps {
  editFormData: SaveLearningLogPayload;
  formError: string | null;
  handleSaveLog: (e: React.FormEvent) => Promise<void>;
  isEditModalOpen: boolean;
  lessons: Lesson[];
  rosterStudents: RosterStudent[];
  selectedLog: LearningLog | null;
  setEditFormData: React.Dispatch<React.SetStateAction<SaveLearningLogPayload>>;
  setIsEditModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  submitting: boolean;
}

export const LogEditModal: React.FC<LogEditModalProps> = ({
  editFormData,
  formError,
  handleSaveLog,
  isEditModalOpen,
  lessons,
  rosterStudents,
  selectedLog,
  setEditFormData,
  setIsEditModalOpen,
  submitting,
}) => {
  return (
    <Modal
      isOpen={isEditModalOpen}
      onClose={() => setIsEditModalOpen(false)}
      title={selectedLog ? 'Cập Nhật Nhật Ký Học Tập' : 'Ghi Nhật Ký Học Tập'}
      icon={
        <div className="p-2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 rounded-xl">
          <FileText className="w-5 h-5" />
        </div>
      }
      maxWidth="lg"
      onSubmit={handleSaveLog}
      footer={
        <>
          <button
            type="button"
            onClick={() => setIsEditModalOpen(false)}
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50 transition-colors"
          >
            {submitting ? 'Đang lưu...' : 'Lưu Nhật Ký'}
          </button>
        </>
      }
    >
      {formError && (
        <div className="p-3 bg-red-50 dark:bg-red-950/50 rounded-xl text-red-600 text-xs flex items-center gap-2 mb-3">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <div className="space-y-3.5">
        {!selectedLog && (
          <>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Buổi Học <span className="text-red-500">*</span>
              </label>
              <select
                value={editFormData.lessonId}
                onChange={(e) => setEditFormData({ ...editFormData, lessonId: e.target.value })}
                required
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              >
                <option value="">-- Chọn buổi học --</option>
                {lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.date} - {l.title} ({l.class?.name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Học Sinh <span className="text-red-500">*</span>
              </label>
              <select
                value={editFormData.studentId}
                onChange={(e) => setEditFormData({ ...editFormData, studentId: e.target.value })}
                required
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              >
                <option value="">-- Chọn học sinh --</option>
                {rosterStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.className})
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Nội dung bài học
          </label>
          <textarea
            rows={3}
            value={editFormData.content}
            onChange={(e) => setEditFormData({ ...editFormData, content: e.target.value })}
            aria-label="Nội dung bài học"
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none leading-relaxed"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Bài tập về nhà (BTVN)
          </label>
          <textarea
            rows={2}
            value={editFormData.homework}
            onChange={(e) => setEditFormData({ ...editFormData, homework: e.target.value })}
            aria-label="Bài tập về nhà (BTVN)"
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none leading-relaxed"
          />
          {/* Quick completion tags */}
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
            <span className="text-[10px] text-slate-400 font-medium">Gợi ý tỷ lệ:</span>
            {['100%', '90%', '80%', '70%', '50%'].map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setEditFormData({ ...editFormData, homework: rate })}
                className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 hover:text-indigo-600 text-[10px] font-bold text-slate-600 dark:text-slate-300 transition-colors"
              >
                {rate}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Ý thức học tập
          </label>
          <select
            value={editFormData.attitude}
            onChange={(e) => setEditFormData({ ...editFormData, attitude: e.target.value })}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          >
            <option value="Tốt">Tốt</option>
            <option value="Khá">Khá</option>
            <option value="Trung bình">Trung bình</option>
            <option value="Chưa tốt">Chưa tốt</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Nhận xét của giáo viên
          </label>
          <textarea
            rows={3}
            value={editFormData.comment}
            onChange={(e) => setEditFormData({ ...editFormData, comment: e.target.value })}
            aria-label="Nhận xét của giáo viên"
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none leading-relaxed"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Ghi chú riêng
          </label>
          <input
            type="text"
            value={editFormData.note}
            onChange={(e) => setEditFormData({ ...editFormData, note: e.target.value })}
            aria-label="Ghi chú riêng"
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
        </div>
      </div>
    </Modal>
  );
};
