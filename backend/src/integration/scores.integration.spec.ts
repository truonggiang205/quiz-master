import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHttpFixture } from './http.fixture.js';

describe('Online quiz results in the teacher score book on MySQL', () => {
  let fixture: Awaited<ReturnType<typeof createHttpFixture>>;
  let teacher: string, otherTeacher: string, student: string, classId: string, quizId: string;
  const call = (user: string, path: string, method = 'GET') =>
    fixture.request(path, fixture.token(user, 'TEACHER'), { method });

  beforeAll(async () => {
    fixture = await createHttpFixture();
    teacher = await fixture.user('TEACHER');
    otherTeacher = await fixture.user('TEACHER');
    student = await fixture.user('STUDENT');
    classId = `${fixture.namespace}-class`;
    quizId = `${fixture.namespace}-quiz`;
    await fixture.db.execute('INSERT INTO classes (id,name,subject,inviteCode,teacherId) VALUES (?,?,?,?,?)', [classId, 'Toán 10A1', 'Toán', fixture.namespace.slice(-10), teacher]);
    await fixture.db.execute('INSERT INTO class_students (classId,studentId) VALUES (?,?)', [classId, student]);
    fixture.register.quiz(quizId);
    await fixture.db.execute('INSERT INTO quizzes (id,title,subject,status,teacherId,teacherName,classId) VALUES (?,?,?,?,?,?,?)', [quizId, 'Số học', 'Toán', 'PUBLISHED', teacher, 'GV', classId]);
    const submissionId = `${fixture.namespace}-sub`;
    fixture.register.submission(submissionId);
    await fixture.db.execute(
      'INSERT INTO submissions (id,quizId,studentId,studentName,studentEmail,score,maxScore,percentage,answers,submittedAt) VALUES (?,?,?,?,?,?,?,?,?,?)',
      [submissionId, quizId, student, 'An', 'an@example.test', 850, 1000, 85, JSON.stringify([{ questionId: 'q1', questionType: 'SINGLE_CHOICE', isCorrect: true, scoreAwarded: 850 }]), '2026-10-21T18:00:00.000Z'],
    );
  }, 60_000);

  afterAll(async () => {
    await fixture.db.execute('DELETE FROM class_students WHERE classId = ?', [classId]);
    await fixture.db.execute('DELETE FROM classes WHERE id = ?', [classId]);
    await fixture.close();
  });

  it('shows the result in the list and the matrix, and only to the owning teacher', async () => {
    const list = (await (await call(teacher, `/teacher/scores?classId=${classId}`)).json()).data;
    expect(list).toMatchObject([{ source: 'ONLINE', score: 8.5, maxScore: 10, date: '2026-10-22', class: { name: 'Toán 10A1' } }]);
    const matrix = (await (await call(teacher, `/teacher/scores/matrix?classId=${classId}`)).json()).data;
    expect(matrix.students).toMatchObject([{ averageScore: 8.5, totalAssessments: 1 }]);

    expect((await (await call(otherTeacher, `/teacher/scores?classId=${classId}`)).json()).data).toEqual([]);
    expect((await call(otherTeacher, `/teacher/scores/matrix?classId=${classId}`)).status).toBe(403);
    expect((await call(teacher, `/teacher/scores/${list[0].id}`, 'DELETE')).status).toBe(400);
  });
});
