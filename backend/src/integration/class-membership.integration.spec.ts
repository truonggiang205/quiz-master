import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHttpFixture } from './http.fixture.js';
import { writeSheet } from '../common/utils/excel.util.js';

describe('Class membership and exam access on MySQL', () => {
  let fixture: Awaited<ReturnType<typeof createHttpFixture>>;
  let teacher: string;
  let classId: string;
  let inviteCode: string;
  const students: string[] = [];

  const call = async (user: string, role: string, method: string, path: string, body?: unknown) => {
    const isForm = body instanceof FormData;
    const response = await fixture.request(path, fixture.token(user, role), {
      method,
      headers: body && !isForm ? { 'Content-Type': 'application/json' } : {},
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, data: (await response.json()).data };
  };
  const asTeacher = (method: string, path: string, body?: unknown) => call(teacher, 'TEACHER', method, path, body);
  const memberIds = async () => {
    const [rows] = await fixture.db.query<any[]>('SELECT studentId FROM class_students WHERE classId = ?', [classId]);
    return rows.map((row) => row.studentId).sort();
  };
  const excelForm = async (rows: unknown[][]) => {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(await writeSheet('Sheet1', rows))]), 'import.xlsx');
    return form;
  };

  beforeAll(async () => {
    fixture = await createHttpFixture();
    teacher = await fixture.user('TEACHER');
    for (let i = 0; i < 10; i++) students.push(await fixture.user('STUDENT'));
    const created = await asTeacher('POST', '/classrooms', { name: 'Toán 9', subject: 'Toán' });
    classId = created.data.id;
    inviteCode = created.data.inviteCode;
  }, 60_000);

  afterAll(async () => {
    await fixture.db.execute('DELETE FROM teaching_scores WHERE teacherId = ?', [teacher]);
    await fixture.db.execute('DELETE FROM teaching_tuition_items WHERE teacherId = ?', [teacher]);
    await fixture.db.execute('DELETE FROM teaching_lessons WHERE teacherId = ?', [teacher]);
    await fixture.db.execute('DELETE FROM quiz_attempts WHERE studentId = ?', [students[0]]);
    await fixture.db.execute('DELETE FROM class_students WHERE classId = ?', [classId]);
    await fixture.db.execute('DELETE FROM teacher_student_profiles WHERE teacherId = ?', [teacher]);
    await fixture.db.execute('DELETE FROM classes WHERE id = ?', [classId]);
    await fixture.close();
  });

  it('keeps every student when the whole class joins at the same moment', async () => {
    const joins = await Promise.all(students.map((id) => call(id, 'STUDENT', 'POST', '/classrooms/join', { inviteCode })));
    expect(joins.map((join) => join.status)).toEqual(students.map(() => 201));
    expect(await memberIds()).toEqual([...students].sort());

    expect((await call(students[0], 'STUDENT', 'POST', '/classrooms/join', { inviteCode })).status).toBe(400);
    const last = students[students.length - 1];
    expect((await asTeacher('DELETE', `/classrooms/${classId}/students/${last}`)).status).toBe(200);
    expect(await memberIds()).toEqual(students.slice(0, -1).sort());
  });

  it('imports two students with the same name as two profiles and does not duplicate them', async () => {
    const rows = [['Họ và tên', 'Email'], ['Trần Bình', `${fixture.namespace}-b1@example.test`], ['Trần Bình', `${fixture.namespace}-b2@example.test`]];
    for (let i = 0; i < 2; i++) {
      const { data } = await asTeacher('POST', `/classrooms/${classId}/students/import`, await excelForm(rows));
      expect(data).toMatchObject({ successCount: 2, profileOnlyCount: 2, errorCount: 0 });
    }
    const [profiles] = await fixture.db.query<any[]>('SELECT email FROM teacher_student_profiles WHERE teacherId = ? AND fullName = ? ORDER BY email', [teacher, 'Trần Bình']);
    expect(profiles.map((profile) => profile.email)).toEqual([rows[1][1], rows[2][1]]);
  });

  it('does not count a score twice when the same file is imported again, and rejects a blank score', async () => {
    const email = `${students[1]}@example.test`;
    const file = [['Email', 'Tên bài kiểm tra', 'Điểm', 'Thang điểm', 'Ngày'], [email, 'Bài 1', '7,5', 10, '2026-12-21'], [email, 'Bài 2', '', 10, '2026-12-21']];
    const first = await asTeacher('POST', `/teacher/scores/import?classId=${classId}`, await excelForm(file));
    expect(first.data).toMatchObject({ successCount: 1, errors: [expect.stringContaining('Dòng 3')] });
    const second = await asTeacher('POST', `/teacher/scores/import?classId=${classId}`, await excelForm(file));
    expect(second.data.successCount).toBe(0);

    const scores = (await asTeacher('GET', `/teacher/scores?classId=${classId}`)).data;
    expect(scores).toMatchObject([{ assessmentName: 'Bài 1', score: 7.5 }]);
    const detail = await asTeacher('GET', `/teacher/students/${scores[0].studentId}`);
    expect(detail.data.summary.avgScore).toBe(7.5);
  });

  it('schedules a whole school year of recurring lessons without cutting it short', async () => {
    const { status, data } = await asTeacher('POST', '/teacher/schedule', {
      classId, date: '2027-01-01', startTime: '18:00', endTime: '19:30', feePerLesson: 0,
      recurring: { daysOfWeek: [1, 3, 5], endDate: '2027-12-31' },
    });
    expect(status).toBe(201);
    expect(data).toHaveLength(157);
    expect(data[data.length - 1].date).toBe('2027-12-31');
  });

  it('finds a student whatever the letter case or accents', async () => {
    await fixture.db.execute('UPDATE users SET name = ? WHERE id = ?', ['Nguyễn Văn Ánh', students[2]]);
    for (const query of ['nguyễn', 'NGUYEN VAN']) {
      const found = await asTeacher('GET', `/chat/search-users?q=${encodeURIComponent(query)}`);
      expect(found.data.map((user: { id: string }) => user.id)).toContain(students[2]);
    }
  });

  it('hides exam questions until the student starts, and rejects edits to unknown questions', async () => {
    const quiz = (await asTeacher('POST', '/quizzes', { title: 'Kiểm tra 15 phút', subject: 'Toán', durationMinutes: 15, classId })).data;
    fixture.register.quiz(quiz.id);
    const options = [{ id: 'a', text: 'A', isCorrect: true }, { id: 'b', text: 'B', isCorrect: false }];
    const synced = await asTeacher('POST', `/quizzes/${quiz.id}/questions/sync`, {
      created: [{ content: 'Câu 1', type: 'SINGLE_CHOICE', score: 2, points: 1000, options }],
    });
    const [questionId] = synced.data.createdIds;
    fixture.register.question(questionId);
    const edit = (id: string) => asTeacher('POST', `/quizzes/${quiz.id}/questions/sync`, { updated: [{ id, changes: { content: 'Đã sửa' } }] });
    expect((await edit('q-temporary')).status).toBe(400);
    expect((await edit(questionId)).data.updatedCount).toBe(1);
    expect((await asTeacher('POST', `/quizzes/${quiz.id}/publish`)).status).toBeLessThan(300);

    const read = () => call(students[0], 'STUDENT', 'GET', `/quizzes/${quiz.id}/questions`);
    expect((await read()).status).toBe(403);
    expect((await call(students[0], 'STUDENT', 'POST', `/quizzes/${quiz.id}/start`)).status).toBe(201);
    const questions = await read();
    expect(questions.data).toMatchObject([{ content: 'Đã sửa' }]);
    expect(JSON.stringify(questions.data)).not.toContain('isCorrect');
  });
});
