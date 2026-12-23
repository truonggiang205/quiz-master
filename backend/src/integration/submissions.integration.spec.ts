import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHttpFixture } from './http.fixture.js';

let fixture: Awaited<ReturnType<typeof createHttpFixture>>;
let teacher: string;
let teacherToken: string;
const quizIds: string[] = [];

const post = async (path: string, token: string, body: unknown = {}, method = 'POST') => {
  const response = await fixture.request(path, token, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await response.json();
  return { status: response.status, data: json.data, message: json.message };
};
const rows = async (sql: string, params: any[] = []) => (await fixture.db.query<any[]>(sql, params))[0] as any[];

async function createQuiz(students: string[], overrides: Record<string, unknown> = {}, questionCount = 2) {
  const { data: quiz } = await post('/quizzes', teacherToken, {
    title: 'Đề tích hợp', subject: 'Toán', durationMinutes: 30, totalPoints: 1000,
    answerReleaseAt: '2020-01-01T00:00:00.000Z', assignedStudentIds: students, ...overrides,
  });
  quizIds.push(quiz.id);
  const created = Array.from({ length: questionCount }, (_, index) => ({
    content: `Câu ${index + 1}`, type: 'SINGLE_CHOICE', score: 2, points: 1000 / questionCount, order: index + 1,
    options: ['đúng', 'sai 1', 'sai 2', 'sai 3'].map((text, i) => ({ text, isCorrect: i === 0 })),
  }));
  await post(`/quizzes/${quiz.id}/questions/sync`, teacherToken, { created });
  const questions = await rows('SELECT id, options FROM questions WHERE quizId = ? ORDER BY `order`', [quiz.id]);
  return { id: quiz.id as string, questions };
}
const answersFor = (questions: any[], optionIndex: number) => questions.map(q => ({ questionId: q.id, selectedOptionIds: [q.options[optionIndex].id] }));
const expire = (attemptId: string, secondsAgo: number) => fixture.db.execute('UPDATE quiz_attempts SET expiresAt = ? WHERE id = ?', [new Date(Date.now() - secondsAgo * 1000).toISOString(), attemptId]);
const collect = async () => {
  const { SubmissionsService } = await import('../modules/submissions/submissions.service.js');
  return fixture.app.get(SubmissionsService, { strict: false }).collectOverdueAttempts(true);
};

describe('quiz submission lifecycle', () => {
  beforeAll(async () => {
    fixture = await createHttpFixture();
    teacher = await fixture.user('TEACHER');
    teacherToken = fixture.token(teacher, 'TEACHER');
  }, 60_000);
  afterAll(async () => {
    for (const id of quizIds) for (const table of ['quiz_attempts', 'submissions', 'questions']) await fixture.db.execute(`DELETE FROM ${table} WHERE quizId = ?`, [id]);
    for (const id of quizIds) await fixture.db.execute('DELETE FROM quizzes WHERE id = ?', [id]);
    await fixture.db.execute('DELETE FROM notifications WHERE userId LIKE ?', [`${fixture.namespace}%`]).catch(() => undefined);
    await fixture?.close();
  });

  it('stores every paper when a whole class submits at once, and one per attempt', async () => {
    const students: string[] = [];
    for (let i = 0; i < 30; i++) students.push(await fixture.user('STUDENT'));
    const quiz = await createQuiz(students);
    expect((await post(`/quizzes/${quiz.id}/publish`, teacherToken)).status).toBe(201);
    const tokens = students.map(id => fixture.token(id, 'STUDENT'));
    const attempts: string[] = [];
    for (const token of tokens) attempts.push((await post(`/quizzes/${quiz.id}/start`, token)).data.attemptId);

    const submit = (index: number) => post(`/quizzes/${quiz.id}/submit`, tokens[index], { attemptId: attempts[index], answers: answersFor(quiz.questions, 0), timeUsedSeconds: 5 });
    const results = await Promise.all([...students.keys(), ...students.keys()].map(submit));
    expect(results.map(result => result.status).filter(status => status !== 201)).toEqual([]);
    expect(results[0].data.id).toBe(results[30].data.id);
    expect((await rows('SELECT COUNT(DISTINCT studentId) s, COUNT(*) n FROM submissions WHERE quizId = ?', [quiz.id]))[0]).toEqual({ s: 30, n: 30 });
  }, 60_000);

  it('accepts a slightly late submit and grades the saved draft when it is too late', async () => {
    const student = await fixture.user('STUDENT');
    const token = fixture.token(student, 'STUDENT');
    const quiz = await createQuiz([student], { totalAttempts: 2 });
    await post(`/quizzes/${quiz.id}/publish`, teacherToken);

    const first = (await post(`/quizzes/${quiz.id}/start`, token)).data;
    await expire(first.attemptId, 10);
    const inGrace = await post(`/quizzes/${quiz.id}/submit`, token, { attemptId: first.attemptId, answers: answersFor(quiz.questions, 0), timeUsedSeconds: 1800 });
    expect(inGrace.data).toMatchObject({ score: 1000, collectedAfterDeadline: false });

    const second = (await post(`/quizzes/${quiz.id}/start`, token)).data;
    await post(`/quizzes/${quiz.id}/attempts/${second.attemptId}/answers`, token, { answers: answersFor(quiz.questions.slice(0, 1), 0) });
    await expire(second.attemptId, 600);
    const late = await post(`/quizzes/${quiz.id}/submit`, token, { attemptId: second.attemptId, answers: answersFor(quiz.questions, 0), timeUsedSeconds: 1800 });
    expect(late.status).toBe(201);
    expect(late.data).toMatchObject({ score: 500, unansweredCount: 1, collectedAfterDeadline: true });
  });

  it('collects abandoned papers, recovers old expired ones and ignores blank attempts', async () => {
    const students = [await fixture.user('STUDENT'), await fixture.user('STUDENT'), await fixture.user('STUDENT'), await fixture.user('STUDENT')];
    const quiz = await createQuiz(students);
    await post(`/quizzes/${quiz.id}/publish`, teacherToken);
    const attempts: string[] = [];
    for (const [index, id] of students.entries()) {
      const token = fixture.token(id, 'STUDENT');
      const { data } = await post(`/quizzes/${quiz.id}/start`, token);
      attempts.push(data.attemptId);
      await post(`/quizzes/${quiz.id}/attempts/${data.attemptId}/answers`, token, {
        answers: index === 2 ? quiz.questions.map(q => ({ questionId: q.id, selectedOptionIds: [] })) : answersFor(quiz.questions, 0),
      });
      await expire(data.attemptId, 600);
    }
    await fixture.db.execute("UPDATE quiz_attempts SET status = 'EXPIRED' WHERE id = ?", [attempts[1]]);

    // Reopening the exam leads to the result instead of an error.
    const reopened = await post(`/quizzes/${quiz.id}/start`, fixture.token(students[3], 'STUDENT'));
    expect(reopened.data.collectedSubmissionId).toBeTruthy();

    await collect();
    await collect();
    const stored = await rows('SELECT studentId, score FROM submissions WHERE quizId = ?', [quiz.id]);
    expect(stored.map(row => row.studentId).sort()).toEqual([students[0], students[1], students[3]].sort());
    expect(stored.every(row => row.score === 1000)).toBe(true);
    expect((await rows('SELECT status FROM quiz_attempts WHERE id = ?', [attempts[2]]))[0].status).toBe('EXPIRED');
  });

  it('regrades submitted papers and exams in progress after the key is corrected', async () => {
    const students = [await fixture.user('STUDENT'), await fixture.user('STUDENT')];
    const [done, working] = students.map(id => fixture.token(id, 'STUDENT'));
    const quiz = await createQuiz(students);
    await post(`/quizzes/${quiz.id}/publish`, teacherToken);
    const answers = answersFor(quiz.questions, 1);
    const firstAttempt = (await post(`/quizzes/${quiz.id}/start`, done)).data.attemptId;
    const openAttempt = (await post(`/quizzes/${quiz.id}/start`, working)).data.attemptId;
    const submitted = await post(`/quizzes/${quiz.id}/submit`, done, { attemptId: firstAttempt, answers, timeUsedSeconds: 5 });
    expect(submitted.data.score).toBe(0);

    const target = quiz.questions[0];
    const options = target.options.map((option: any, index: number) => ({ ...option, isCorrect: index === 1 }));
    await post(`/quizzes/${quiz.id}/questions/sync`, teacherToken, { updated: [{ id: target.id, changes: { options } }] });
    const regraded = await post(`/quizzes/${quiz.id}/regrade`, teacherToken);
    expect(regraded.data).toMatchObject({ regradedCount: 1, changedCount: 1 });

    const review = await (await fixture.request(`/submissions/${submitted.data.id}`, done)).json();
    expect(review.data).toMatchObject({ score: 500, percentage: 50, correctCount: 1, wrongCount: 1 });
    expect(review.data.detailedAnswers[0].options[1].isCorrect).toBe(true);
    const later = await post(`/quizzes/${quiz.id}/submit`, working, { attemptId: openAttempt, answers, timeUsedSeconds: 5 });
    expect(later.data.score).toBe(500);

    const results = await (await fixture.request(`/quizzes/${quiz.id}/results`, teacherToken)).json();
    expect(results.data.stats).toMatchObject({ avgScore: 500, passRate: 100 });
    const removal = await post(`/quizzes/${quiz.id}/questions/sync`, teacherToken, { deletedIds: [target.id] });
    expect(removal.status).toBe(400);
  });

  it('shuffles per student, stays stable on reload and grades correctly', async () => {
    const students = [await fixture.user('STUDENT'), await fixture.user('STUDENT')];
    const quiz = await createQuiz(students, {}, 10);
    await post(`/quizzes/${quiz.id}/publish`, teacherToken);
    const order = (attempt: any) => attempt.questions.map((q: any) => [q.id, ...q.options.map((o: any) => o.id)]);
    const [a, b] = await Promise.all(students.map(async id => (await post(`/quizzes/${quiz.id}/start`, fixture.token(id, 'STUDENT'))).data));
    const reload = (await post(`/quizzes/${quiz.id}/start`, fixture.token(students[0], 'STUDENT'))).data;
    expect(order(reload)).toEqual(order(a));
    expect(order(b)).not.toEqual(order(a));
    expect(JSON.stringify(a)).not.toContain('isCorrect');
    const result = await post(`/quizzes/${quiz.id}/submit`, fixture.token(students[0], 'STUDENT'), { attemptId: a.attemptId, answers: answersFor(quiz.questions, 0), timeUsedSeconds: 5 });
    expect(result.data.score).toBe(1000);
  });

  it('refuses to publish without an audience or with the wrong total, through either route', async () => {
    const student = await fixture.user('STUDENT');
    const noAudience = await createQuiz([]);
    const wrongTotal = await createQuiz([student], { totalPoints: 900 });
    for (const quiz of [noAudience, wrongTotal]) {
      expect((await post(`/quizzes/${quiz.id}/publish`, teacherToken)).status).toBe(400);
      expect((await post(`/quizzes/${quiz.id}`, teacherToken, { status: 'PUBLISHED' }, 'PATCH')).status).toBe(400);
      expect((await rows('SELECT status FROM quizzes WHERE id = ?', [quiz.id]))[0].status).toBe('DRAFT');
    }
  });

  it('leaves nothing behind when an admin deletes a quiz', async () => {
    const student = await fixture.user('STUDENT');
    const token = fixture.token(student, 'STUDENT');
    const quiz = await createQuiz([student]);
    await post(`/quizzes/${quiz.id}/publish`, teacherToken);
    const { attemptId } = (await post(`/quizzes/${quiz.id}/start`, token)).data;
    await post(`/quizzes/${quiz.id}/submit`, token, { attemptId, answers: [], timeUsedSeconds: 1 });
    const adminToken = fixture.token(await fixture.user('ADMIN'), 'ADMIN');
    expect((await fixture.request(`/admin/content/quizzes/${quiz.id}`, adminToken, { method: 'DELETE' })).status).toBe(200);
    for (const table of ['questions', 'submissions', 'quiz_attempts']) {
      expect((await rows(`SELECT COUNT(*) n FROM ${table} WHERE quizId = ?`, [quiz.id]))[0].n).toBe(0);
    }
  });
});
