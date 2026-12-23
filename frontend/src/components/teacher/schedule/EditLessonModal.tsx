import React from 'react';
import { Modal } from '../../common/Modal';
import { Edit2 } from 'lucide-react';
import { TimePicker24h } from '../../common/TimePicker24h';
import { Lesson } from '../../../types/teaching';
import type { LessonEditForm } from './types';

interface EditLessonModalProps {
  editData: LessonEditForm;
  editError: string | null;
  handleEditSubmit: (event: React.FormEvent) => Promise<void>;
  isEditModalOpen: boolean;
  isSavingEdit: boolean;
  selectedLesson: Lesson | null;
  setEditData: React.Dispatch<React.SetStateAction<LessonEditForm>>;
  setIsEditModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export const EditLessonModal: React.FC<EditLessonModalProps> = ({
  editData,
  editError,
  handleEditSubmit,
  isEditModalOpen,
  isSavingEdit,
  selectedLesson,
  setEditData,
  setIsEditModalOpen,
}) => {
  return (
    <Modal
      isOpen={isEditModalOpen && !!selectedLesson}
      onClose={() => setIsEditModalOpen(false)}
      title="Chỉnh sửa buổi học"
      icon={<div className="p-2 bg-sky-50 dark:bg-sky-950/60 text-sky-600 rounded-xl"><Edit2 className="w-5 h-5" /></div>}
      maxWidth="xl"
      onSubmit={handleEditSubmit}
      footer={
        <>
          <button type="button" onClick={() => setIsEditModalOpen(false)} className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">Hủy</button>
          <button type="submit" disabled={isSavingEdit} className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-50 shadow-sm">
            {isSavingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {editError && <div className="p-3 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs">{editError}</div>}
        <p className="text-xs text-slate-500 dark:text-slate-400">Lớp/học sinh của buổi học giữ nguyên để bảo toàn điểm danh và học phí.</p>
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Tên buổi học</label>
          <input value={editData.title} onChange={e => setEditData({ ...editData, title: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Ngày học</label>
            <input type="date" required value={editData.date} onChange={e => setEditData({ ...editData, date: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Bắt đầu</label>
            <TimePicker24h value={editData.startTime} onChange={startTime => setEditData({ ...editData, startTime })} required />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Kết thúc</label>
            <TimePicker24h value={editData.endTime} onChange={endTime => setEditData({ ...editData, endTime })} startTimeReference={editData.startTime} required />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Học phí / buổi (VNĐ)</label>
          <input type="number" min="0" step="5000" value={editData.feePerLesson} onChange={e => setEditData({ ...editData, feePerLesson: Number(e.target.value) })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Nội dung</label><textarea rows={3} value={editData.content} onChange={e => setEditData({ ...editData, content: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm resize-y" /></div>
          <div><label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Bài tập về nhà</label><textarea rows={3} value={editData.homework} onChange={e => setEditData({ ...editData, homework: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm resize-y" /></div>
        </div>
        <div><label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Ghi chú</label><textarea rows={2} value={editData.notes} onChange={e => setEditData({ ...editData, notes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm resize-y" /></div>
      </div>
    </Modal>
  );
};
