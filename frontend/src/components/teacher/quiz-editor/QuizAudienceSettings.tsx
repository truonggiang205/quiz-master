import React from 'react';
import { Calendar, Users } from 'lucide-react';
import { Classroom } from '../../../types/classroom';

interface QuizAudienceSettingsProps {
  assignMode: 'CLASS' | 'STUDENTS';
  assignedStudentIds: string[];
  availableGroupClasses: Classroom[];
  availableStudents: any[];
  classId: string;
  endTime: string;
  setAssignMode: React.Dispatch<React.SetStateAction<'CLASS' | 'STUDENTS'>>;
  setAssignedStudentIds: React.Dispatch<React.SetStateAction<string[]>>;
  setClassId: React.Dispatch<React.SetStateAction<string>>;
  setEndTime: React.Dispatch<React.SetStateAction<string>>;
  setStartTime: React.Dispatch<React.SetStateAction<string>>;
  startTime: string;
}

export const QuizAudienceSettings: React.FC<QuizAudienceSettingsProps> = ({
  assignMode,
  assignedStudentIds,
  availableGroupClasses,
  availableStudents,
  classId,
  endTime,
  setAssignMode,
  setAssignedStudentIds,
  setClassId,
  setEndTime,
  setStartTime,
  startTime,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100 dark:border-slate-800">
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-white">Đối tượng tham gia</h3>
        </div>

        <div className="flex gap-2 mb-2">
          <button
            type="button"
            onClick={() => {
              setAssignMode('CLASS');
              setAssignedStudentIds([]);
            }}
            className={`flex-1 py-2 px-3 text-xs font-bold rounded-lg border transition-colors ${assignMode === 'CLASS' ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'}`}
          >Theo Lớp</button>
          <button
            type="button"
            onClick={() => {
              setAssignMode('STUDENTS');
              setClassId('');
            }}
            className={`flex-1 py-2 px-3 text-xs font-bold rounded-lg border transition-colors ${assignMode === 'STUDENTS' ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'}`}
          >Học sinh 1-1</button>
        </div>

        {assignMode === 'CLASS' && (
          <div>
            {availableGroupClasses.length > 0 ? (
              <select
                aria-label="Lớp nhận đề"
                value={classId}
                onChange={e => setClassId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-900 dark:text-white focus:outline-none"
              >
                <option value="">-- Chọn lớp học --</option>
                {availableGroupClasses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400">
                Chưa có lớp học nhóm. Hãy chọn “Học sinh 1-1” để giao đề riêng, việc này không tạo thêm lớp.
              </p>
            )}
          </div>
        )}

        {assignMode === 'STUDENTS' && (
          <div className="max-h-40 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl p-2 bg-slate-50 dark:bg-slate-900/50 space-y-1">
            {availableStudents.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">Chưa có học sinh 1-1 nào trong danh bạ</p>
            ) : (
              availableStudents.map(student => (
                <label key={student.id} className={`flex items-center gap-2 p-2 rounded-lg ${student.studentAccountId ? 'hover:bg-white dark:hover:bg-slate-800 cursor-pointer' : 'opacity-55 cursor-not-allowed'}`}>
                  <input 
                    type="checkbox"
                    checked={Boolean(student.studentAccountId && (
                      assignedStudentIds.includes(student.studentAccountId) || assignedStudentIds.includes(student.id)
                    ))}
                    disabled={!student.studentAccountId}
                    onChange={(e) => {
                      const accountId = student.studentAccountId;
                      if (!accountId) return;
                      if (e.target.checked) setAssignedStudentIds([...assignedStudentIds, accountId]);
                      else setAssignedStudentIds(assignedStudentIds.filter(id => id !== accountId && id !== student.id));
                    }}
                    className="rounded text-sky-600 focus:ring-sky-400"
                  />
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {student.name} ({student.email}){!student.studentAccountId ? ' — chưa liên kết tài khoản' : ''}
                  </span>
                </label>
              ))
            )}
          </div>
        )}
        <p className={`text-[11px] leading-relaxed ${(assignMode === 'CLASS' ? classId : assignedStudentIds.length) ? 'text-slate-500 dark:text-slate-400' : 'text-amber-700 dark:text-amber-300'}`}>
          {assignMode === 'CLASS'
            ? (classId ? `Đề sẽ được giao cho lớp ${availableGroupClasses.find(item => item.id === classId)?.name || 'đã chọn'}.` : 'Bạn chưa chọn lớp; đề chưa thể xuất bản.')
            : (assignedStudentIds.length ? `Đề sẽ được giao cho ${assignedStudentIds.length} học sinh đã chọn.` : 'Bạn chưa chọn học sinh; đề chưa thể xuất bản.')}
        </p>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-white">Thời gian</h3>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Mở bài thi lúc (Tùy chọn)</label>
          <input
            type="datetime-local"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Hạn chót nộp bài (Deadline)</label>
          <input
            type="datetime-local"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-900 dark:text-white"
          />
        </div>
      </div>
    </div>
  );
};
