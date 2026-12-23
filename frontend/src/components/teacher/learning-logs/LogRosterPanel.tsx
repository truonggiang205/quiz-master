import React from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { UserAvatar } from '../../common/UserAvatar';
import { Classroom } from '../../../types/classroom';
import type { RosterStudent } from './types';

interface LogRosterPanelProps {
  activeStudentId: string;
  classGroups: { classId: string; className: string; accentColor: string; students: RosterStudent[]; }[];
  classes: Classroom[];
  expandedClasses: Record<string, boolean>;
  rosterStudents: RosterStudent[];
  searchKeyword: string;
  selectedClassId: string;
  setActiveStudentId: React.Dispatch<React.SetStateAction<string>>;
  setExpandedClasses: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setSearchKeyword: React.Dispatch<React.SetStateAction<string>>;
  setSelectedClassId: React.Dispatch<React.SetStateAction<string>>;
}

export const LogRosterPanel: React.FC<LogRosterPanelProps> = ({
  activeStudentId,
  classGroups,
  classes,
  expandedClasses,
  rosterStudents,
  searchKeyword,
  selectedClassId,
  setActiveStudentId,
  setExpandedClasses,
  setSearchKeyword,
  setSelectedClassId,
}) => {
  return (
    <aside className="w-full bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
      {/* Search box (Placeholder matches Playwright test) */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        <input
          type="text"
          value={searchKeyword}
          onChange={(e) => setSearchKeyword(e.target.value)}
          aria-label="Tìm tên học sinh hoặc nội dung"
          placeholder="Tìm tên học sinh hoặc nội dung..."
          className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
        />
        {searchKeyword && (
          <button
            onClick={() => setSearchKeyword('')}
            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Class Filter Dropdown */}
      <div>
        <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
          Lọc theo lớp
        </label>
        <select
          value={selectedClassId}
          onChange={(e) => setSelectedClassId(e.target.value)}
          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all cursor-pointer"
        >
          <option value="ALL">Tất cả lớp học ({rosterStudents.length} học sinh)</option>
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name} ({cls.students?.length || 0} học sinh)
            </option>
          ))}
        </select>
      </div>

      {/* Class Groups Accordion List */}
      <div className="space-y-2.5 pt-1 max-h-[620px] overflow-y-auto pr-1">
        {classGroups.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400">
            Không tìm thấy học sinh nào.
          </div>
        ) : (
          classGroups.map((group) => {
            const isExpanded = expandedClasses[group.classId] ?? true;
            return (
              <div
                key={group.classId}
                className="border border-slate-200/70 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/50 dark:bg-slate-800/30"
              >
                {/* Group Header Button */}
                <button
                  type="button"
                  onClick={() =>
                    setExpandedClasses((prev) => ({
                      ...prev,
                      [group.classId]: !isExpanded,
                    }))
                  }
                  className="w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-slate-100/60 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs"
                      style={{ backgroundColor: group.accentColor }}
                    />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                      {group.className}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                      {group.students.length}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                </button>

                {/* Student items inside class */}
                {isExpanded && (
                  <div className="p-1 space-y-1 bg-white dark:bg-slate-900 border-t border-slate-200/60 dark:border-slate-800">
                    {group.students.map((student) => {
                      const isActive = student.id === activeStudentId;
                      return (
                        <button
                          key={student.id}
                          type="button"
                          onClick={() => setActiveStudentId(student.id)}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-all relative ${
                            isActive
                              ? 'bg-blue-50/90 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/60 shadow-xs'
                              : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/50 border border-transparent'
                          }`}
                        >
                          {isActive && (
                            <div className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-blue-600 rounded-r" />
                          )}
                          <UserAvatar
                            user={student}
                            size="md"
                            ring={isActive}
                            ringColor="ring-blue-300 dark:ring-blue-700"
                            className="shadow-xs"
                          />
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-xs font-bold leading-tight truncate ${
                                isActive
                                  ? 'text-blue-950 dark:text-blue-100'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {student.name}
                            </div>
                            <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                              {student.subject || student.className}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
