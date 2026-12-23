import React from 'react';
import { Modal } from '../../common/Modal';
import { Award, DollarSign, Edit2, FileText, Trash2, Users } from 'lucide-react';
import { UserAvatar } from '../../common/UserAvatar';
import { Lesson, LessonParticipant } from '../../../types/teaching';

interface LessonDetailModalProps {
  handleDeleteLesson: (lessonId: string) => Promise<void>;
  handleOpenEdit: () => void;
  handleToggleAttendance: (participant: LessonParticipant, newStatus: 'ATTENDED' | 'ABSENT' | 'EXCUSED') => Promise<void>;
  isDetailModalOpen: boolean;
  navigate: import('react-router').NavigateFunction;
  selectedLesson: Lesson | null;
  setIsDetailModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export const LessonDetailModal: React.FC<LessonDetailModalProps> = ({
  handleDeleteLesson,
  handleOpenEdit,
  handleToggleAttendance,
  isDetailModalOpen,
  navigate,
  selectedLesson,
  setIsDetailModalOpen,
}) => {
  return (
    <Modal
      isOpen={isDetailModalOpen && !!selectedLesson}
      onClose={() => setIsDetailModalOpen(false)}
      maxWidth="2xl"
      title={
        selectedLesson ? (
          <div>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
              {selectedLesson.class?.name}
            </span>
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-0.5 truncate">
              {selectedLesson.title}
            </h3>
          </div>
        ) : null
      }
      footer={
        selectedLesson ? (
          <div className="flex justify-between items-center w-full">
            <button
              type="button"
              onClick={() => handleDeleteLesson(selectedLesson.id)}
              className="flex items-center gap-1.5 text-red-600 hover:text-red-700 text-xs font-semibold px-3 py-2 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Xóa buổi học
            </button>
            <div className="flex items-center gap-2">
              <button type="button" onClick={handleOpenEdit} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-sky-600 hover:bg-sky-700 text-white transition-colors">
                <Edit2 className="w-4 h-4" /> Chỉnh sửa
              </button>
              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="px-5 py-2 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        ) : null
      }
    >
      {selectedLesson && (
        <div className="space-y-6">

            {/* Quick Info Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/60 dark:border-slate-700">
                <span className="text-[11px] font-semibold text-slate-400">Ngày học</span>
                <p className="text-sm font-bold text-slate-800 dark:text-white mt-0.5">{selectedLesson.date}</p>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/60 dark:border-slate-700">
                <span className="text-[11px] font-semibold text-slate-400">Thời gian</span>
                <p className="text-sm font-bold text-slate-800 dark:text-white mt-0.5">
                  {selectedLesson.startTime} - {selectedLesson.endTime}
                </p>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/60 dark:border-slate-700">
                <span className="text-[11px] font-semibold text-slate-400">Thời lượng</span>
                <p className="text-sm font-bold text-slate-800 dark:text-white mt-0.5">{selectedLesson.duration} giờ</p>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/60 dark:border-slate-700">
                <span className="text-[11px] font-semibold text-slate-400">Học phí / buổi</span>
                <p className="text-sm font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                  {Number(selectedLesson.feePerLesson).toLocaleString()} đ
                </p>
              </div>
            </div>

            {/* Attendance Table */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-500" />
                  Danh Sách Điểm Danh ({selectedLesson.participants?.length || 0})
                </h4>
              </div>

              <div className="max-h-56 overflow-y-auto border border-slate-100 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
                {selectedLesson.participants?.map((p) => (
                  <div key={p.id} className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar user={p.student} size="sm" />
                      <div>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{p.student?.name || (p.student as any)?.fullName || 'Học sinh'}</p>
                        <p className="text-[11px] text-slate-400">{p.student?.email || 'Học sinh thủ công'}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleToggleAttendance(p, 'ATTENDED')}
                        className={`px-2 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          p.attendanceStatus === 'ATTENDED'
                            ? 'bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-400'
                            : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        Có mặt
                      </button>
                      <button
                        onClick={() => handleToggleAttendance(p, 'EXCUSED')}
                        className={`px-2 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          p.attendanceStatus === 'EXCUSED'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                            : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        Phép
                      </button>
                      <button
                        onClick={() => handleToggleAttendance(p, 'ABSENT')}
                        className={`px-2 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          p.attendanceStatus === 'ABSENT'
                            ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400'
                            : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        Vắng
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Action Buttons to Jump to other 3 modules */}
            <div className="p-4 bg-blue-50/60 dark:bg-blue-950/30 rounded-2xl border border-blue-100 dark:border-blue-900/40 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-blue-900 dark:text-blue-300">
                Thao tác nhanh cho buổi học:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    setIsDetailModalOpen(false);
                    navigate(`/teacher/learning-logs?lessonId=${selectedLesson.id}`);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold shadow-xs hover:text-blue-600 transition-colors"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-500" />
                  Nhật ký
                </button>
                <button
                  onClick={() => {
                    setIsDetailModalOpen(false);
                    navigate(`/teacher/scores?lessonId=${selectedLesson.id}&classId=${selectedLesson.classId}`);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold shadow-xs hover:text-amber-600 transition-colors"
                >
                  <Award className="w-3.5 h-3.5 text-amber-500" />
                  Nhập điểm
                </button>
                <button
                  onClick={() => {
                    setIsDetailModalOpen(false);
                    navigate(`/teacher/tuition?classId=${selectedLesson.classId}`);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold shadow-xs hover:text-emerald-600 transition-colors"
                >
                  <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
                  Xem học phí
                </button>
              </div>
            </div>

        </div>
      )}
    </Modal>
  );
};
