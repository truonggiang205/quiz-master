export interface LessonForm {
  classId: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  feePerLesson: number;
  content: string;
  homework: string;
  notes: string;
  isRecurring: boolean;
  recurringDays: number[];
  recurringEndDate: string;
  selectedStudentIds: string[];
}

export interface LessonEditForm {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  feePerLesson: number;
  content: string;
  homework: string;
  notes: string;
}

export interface LessonPalette {
  name: string;
  bg: string;
  border: string;
  text: string;
  timeText: string;
  badgeBg: string;
  hoverShadow: string;
  indicator: string;
  monthPill: string;
}
