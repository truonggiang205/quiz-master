import type { LearningLog, Lesson } from '../../../types/teaching';

export interface RosterStudent {
  id: string;
  name: string;
  email?: string;
  avatar?: string;
  className: string;
  classId: string;
  subject?: string;
  accentColor?: string;
}

export interface ColumnPreferences {
  fee: boolean;
  content: boolean;
  homework: boolean;
  attitude: boolean;
  comment: boolean;
  note: boolean;
}

export interface LogSession {
  index: number;
  lesson: Lesson;
  log: LearningLog | undefined;
  lessonId: string;
  date: string;
  startTime: string;
  endTime: string;
  fee: number;
  content: string;
  homework: string;
  attitude: string;
  comment: string;
  note: string;
}
