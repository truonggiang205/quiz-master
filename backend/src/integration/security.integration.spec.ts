import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io, Socket } from 'socket.io-client';
import { createHttpFixture } from './http.fixture.js';

/** Regression tests for access holes that were once exploitable against a real database. */
describe('Access control integration', () => {
  let fixture: Awaited<ReturnType<typeof createHttpFixture>>;
  let teacher: string, otherTeacher: string, student: string, classmate: string, stranger: string, admin: string;
  let classId: string;
  const sockets: Socket[] = [];
  const cleanup: [string, string[]][] = [];

  const call = async (user: string | null, role: string, method: string, path: string, body?: unknown, headers = {}) => {
    const res = await fixture.request(path, user ? fixture.token(user, role) : undefined, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, text, body: text ? JSON.parse(text) : null };
  };
  const insert = async (sql: string, values: unknown[]) => { await fixture.db.execute(sql, values as any[]); };

  beforeAll(async () => {
    process.env.AUTH_RATE_LIMIT_PER_ACCOUNT = '8';
    fixture = await createHttpFixture();
    teacher = await fixture.user('TEACHER');
    otherTeacher = await fixture.user('TEACHER');
    student = await fixture.user('STUDENT');
    classmate = await fixture.user('STUDENT');
    stranger = await fixture.user('STUDENT');
    admin = await fixture.user('ADMIN');
    await fixture.db.query("UPDATE users SET otpCode='654321', otpExpiresAt=NOW() + INTERVAL 5 MINUTE, phone='0900000001' WHERE id IN (?)", [[teacher, classmate]]);

    classId = `${fixture.namespace}-class`;
    await insert('INSERT INTO classes (id,name,inviteCode,teacherId,isPrivate) VALUES (?,?,?,?,0)', [classId, 'Lớp A', fixture.namespace.slice(-15), teacher]);
    await insert('INSERT INTO class_students (classId,studentId) VALUES (?,?),(?,?)', [classId, student, classId, classmate]);
    cleanup.push(['DELETE FROM class_students WHERE classId = ?', [classId]], ['DELETE FROM classes WHERE id = ?', [classId]]);
  }, 60_000);

  afterAll(async () => {
    sockets.forEach((socket) => socket.disconnect());
    for (const [sql, values] of cleanup) await fixture.db.execute(sql, values);
    await fixture?.close();
  });

  const SECRETS = /password|otpCode|otpExpiresAt|\$2[aby]\$|654321/;

  it('never returns hashes or OTPs, and hides classmates\' contact details', async () => {
    for (const path of ['/classrooms/student', `/classrooms/${classId}`, '/users/me', '/auth/me']) {
      const res = await call(student, 'STUDENT', 'GET', path);
      expect(res.status, path).toBe(200);
      expect(res.text, path).not.toMatch(SECRETS);
      expect(res.text, path).not.toContain(`${classmate}@example.test`);
      expect(res.text, path).not.toContain('0900000001');
    }
    const asTeacher = await call(teacher, 'TEACHER', 'GET', `/classrooms/${classId}`);
    expect(asTeacher.text).toContain(`${classmate}@example.test`);
    expect(asTeacher.text).not.toMatch(SECRETS);
    expect((await call(student, 'STUDENT', 'GET', `/classrooms/${classId}/students`)).status).toBe(403);
  });

  it('ignores the x-user-role header', async () => {
    const created = await call(student, 'STUDENT', 'POST', '/reports', { title: 't', description: 'd' });
    const id = created.body.data.id;
    const forged = { 'x-user-role': 'ADMIN' };
    expect((await call(student, 'STUDENT', 'GET', '/reports', undefined, forged)).status).toBe(403);
    expect((await call(student, 'STUDENT', 'DELETE', `/reports/${id}`, undefined, forged)).status).toBe(403);
    const list = await call(admin, 'ADMIN', 'GET', '/reports');
    expect(list.status).toBe(200);
    expect(list.text).toContain(id);
    expect(list.text).not.toMatch(SECRETS);
    expect((await call(admin, 'ADMIN', 'DELETE', `/reports/${id}`)).status).toBe(200);
  });

  const connect = (auth: object, query: Record<string, string> = {}) =>
    new Promise<Socket>((resolve, reject) => {
      const socket = io(new URL(fixture.baseUrl).origin, { auth, query, forceNew: true, reconnection: false, transports: ['websocket'] });
      sockets.push(socket);
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', reject);
    });

  it('identifies chat users by token only', async () => {
    await expect(connect({}, { userId: teacher })).rejects.toThrow('UNAUTHORIZED');
    await expect(connect({ token: 'forged' }, { userId: teacher })).rejects.toThrow('UNAUTHORIZED');

    const receiver = await connect({ token: fixture.token(classmate, 'STUDENT') });
    const sender = await connect({ token: fixture.token(student, 'STUDENT') }, { userId: teacher });
    const received = new Promise<any>((resolve) => receiver.once('newMessage', resolve));
    sender.emit('sendMessage', { receiverId: classmate, content: 'xin chào' });
    const message = await received;
    cleanup.unshift(['DELETE FROM messages WHERE conversationId = ?', [message.conversationId]], ['DELETE FROM conversations WHERE id = ?', [message.conversationId]]);
    expect(message.senderId).toBe(student);
    expect(Object.keys(message.sender).sort()).toEqual(['avatar', 'id', 'name', 'role']);

    const history = await call(classmate, 'STUDENT', 'GET', `/chat/conversations/${message.conversationId}/messages`);
    expect(history.body.data).toHaveLength(1);
    expect(history.text).not.toMatch(SECRETS);

    // An outsider can neither read the conversation nor mark it as read.
    expect((await call(stranger, 'STUDENT', 'GET', `/chat/conversations/${message.conversationId}/messages`)).status).toBe(404);
    const outsider = await connect({ token: fixture.token(stranger, 'STUDENT') });
    sender.emit('sendMessage', { receiverId: classmate, content: 'chưa đọc' });
    await new Promise((resolve) => receiver.once('newMessage', resolve));
    outsider.emit('readMessages', { conversationId: message.conversationId });
    await new Promise((resolve) => setTimeout(resolve, 300));
    const [rows] = await fixture.db.query<any[]>("SELECT isRead FROM messages WHERE conversationId=? AND content='chưa đọc'", [message.conversationId]);
    expect(rows[0].isRead).toBe(0);
  });

  it('limits user search to people the user knows', async () => {
    const search = async (user: string, role: string, q: string) =>
      (await call(user, role, 'GET', `/chat/search-users?q=${encodeURIComponent(q)}`)).body.data as any[];
    const found = await search(student, 'STUDENT', fixture.namespace);
    expect(found.map((u) => u.id).sort()).toEqual([classmate, teacher].sort());
    expect(found.every((u) => u.email === '')).toBe(true);
    expect(await search(student, 'STUDENT', '%')).toEqual([]);
    expect((await search(student, 'STUDENT', `${stranger}@example.test`)).map((u) => u.id)).toEqual([stranger]);
    expect(await search(student, 'STUDENT', `${admin}@example.test`)).toEqual([]);
    expect((await search(teacher, 'TEACHER', fixture.namespace)).map((u) => u.id).sort()).toEqual([classmate, student].sort());
  });

  it('hashes admin password resets, ends old sessions and blocks locked accounts at once', async () => {
    const login = (password: string) => call(null, '', 'POST', '/auth/login', { email: `${stranger}@example.test`, password });
    const oldToken = (await login('test-pass')).body.data.token;
    const me = async (token: string) => (await fixture.request('/users/me', token));
    expect((await me(oldToken)).status).toBe(200);

    expect((await call(admin, 'ADMIN', 'PATCH', `/admin/users/${stranger}/reset-password`, { newPassword: '123' })).status).toBe(400);
    const reset = await call(admin, 'ADMIN', 'PATCH', `/admin/users/${stranger}/reset-password`, { newPassword: 'BrandNew1' });
    expect(reset.status).toBe(200);
    const [rows] = await fixture.db.query<any[]>('SELECT password FROM users WHERE id=?', [stranger]);
    expect(rows[0].password).toMatch(/^\$2/);
    const rejected = await me(oldToken);
    expect(rejected.status).toBe(401);
    expect((await rejected.json()).error).toBe('SESSION_INVALID');

    const newToken = (await login('BrandNew1')).body.data.token;
    const locked = await call(admin, 'ADMIN', 'PATCH', `/admin/users/${stranger}/toggle-status`);
    expect(locked.text).not.toMatch(SECRETS);
    expect((await me(newToken)).status).toBe(401);
    await call(admin, 'ADMIN', 'PATCH', `/admin/users/${stranger}/toggle-status`);
    expect((await me(newToken)).status).toBe(200);
  });

  it('completes the password reset flow against hidden columns', async () => {
    const email = `${teacher}@example.test`;
    const wrong = await call(null, '', 'POST', '/auth/reset-password', { email, otp: '000000', newPassword: 'Changed1' });
    expect(wrong.status).toBe(400);
    const ok = await call(null, '', 'POST', '/auth/reset-password', { email, otp: '654321', newPassword: 'Changed1' });
    expect(ok.status).toBe(201);
    const [rows] = await fixture.db.query<any[]>('SELECT otpCode, otpExpiresAt FROM users WHERE id=?', [teacher]);
    expect(rows[0]).toEqual({ otpCode: null, otpExpiresAt: null });
    expect((await call(null, '', 'POST', '/auth/login', { email, password: 'Changed1' })).status).toBe(201);
  });

  it('rate-limits password guessing per account', async () => {
    const guess = (email: string) => call(null, '', 'POST', '/auth/login', { email, password: 'wrong-pass' });
    const statuses: number[] = [];
    for (let i = 0; i < 10; i++) statuses.push((await guess(`${classmate}@example.test`)).status);
    expect(statuses.slice(0, 8).every((s) => s === 401)).toBe(true);
    expect(statuses.slice(8)).toEqual([429, 429]);
    // Someone else on the same network is not affected.
    expect((await guess(`${student}@example.test`)).status).toBe(401);
  });

  it('keeps teachers out of each other\'s quizzes, question banks and rubrics', async () => {
    const quiz = async (owner: string) => {
      const res = await call(owner, 'TEACHER', 'POST', '/quizzes', { title: 'Đề', subject: 'Toán', durationMinutes: 10 });
      expect(res.status).toBe(201);
      fixture.register.quiz(res.body.data.id);
      return res.body.data.id as string;
    };
    const question = { content: '1+1?', type: 'SINGLE_CHOICE', score: 1, options: [{ text: '2', isCorrect: true }, { text: '3', isCorrect: false }] };
    const mine = await quiz(teacher);
    const theirs = await quiz(otherTeacher);
    const q = (await call(teacher, 'TEACHER', 'POST', `/quizzes/${mine}/questions`, question)).body.data.id;
    const bank = (await call(teacher, 'TEACHER', 'POST', '/questions/bank', question)).body.data.id;
    fixture.register.question(q); fixture.register.question(bank);

    expect((await call(teacher, 'TEACHER', 'GET', `/quizzes/${mine}`)).status).toBe(200);
    expect((await call(otherTeacher, 'TEACHER', 'GET', `/quizzes/${mine}`)).status).toBe(403);
    for (const id of [q, bank]) {
      expect((await call(otherTeacher, 'TEACHER', 'POST', `/quizzes/${theirs}/import-bank`, { questionIds: [id] })).status).toBe(403);
    }
    const imported = await call(teacher, 'TEACHER', 'POST', `/quizzes/${mine}/import-bank`, { questionIds: [bank] });
    expect(imported.status).toBe(201);
    imported.body.data.forEach((item: any) => fixture.register.question(item.id));
    expect((await call(teacher, 'TEACHER', 'POST', `/quizzes/${mine}/import-bank`, { questionIds: 'x' })).status).toBe(400);

    const rubric = { questionId: q, criteria: [], totalScore: 1 };
    expect((await call(otherTeacher, 'TEACHER', 'POST', '/grading/rubrics', rubric)).status).toBe(403);
    expect((await call(teacher, 'TEACHER', 'POST', '/grading/rubrics', rubric)).status).toBe(201);
    expect((await call(otherTeacher, 'TEACHER', 'DELETE', `/grading/rubrics/${q}`)).status).toBe(403);
    expect((await call(teacher, 'TEACHER', 'DELETE', `/grading/rubrics/${q}`)).status).toBe(204);
    expect((await call(otherTeacher, 'TEACHER', 'GET', '/grading/reviews/pending')).body).toEqual([]);
  });

  it('links a profile to an account only after that student agrees', async () => {
    cleanup.unshift(
      ['DELETE FROM teacher_student_profiles WHERE teacherId = ?', [otherTeacher]],
      ['DELETE FROM teacher_students WHERE teacherId = ?', [otherTeacher]],
      ['DELETE FROM notifications WHERE recipientId IN (?, ?, ?)', [otherTeacher, student, classmate]],
    );
    const profileId = (await call(otherTeacher, 'TEACHER', 'POST', '/teacher/students', { fullName: 'Bé An' })).body.data.id;
    const request = (id: string) => call(otherTeacher, 'TEACHER', 'POST', `/teacher/students/${profileId}/link-account`, { emailOrAccountId: `${id}@example.test` });
    const answer = (id: string, action: string) => call(id, 'STUDENT', 'POST', `/students/${action}-invite`, { teacherId: otherTeacher, profileId });
    const detail = async () => (await call(otherTeacher, 'TEACHER', 'GET', `/teacher/students/${profileId}`)).body.data;

    expect((await answer(student, 'accept')).status).toBe(403);
    expect((await request(student)).status).toBe(201);
    expect(await detail()).toMatchObject({ isExternal: true, linkPending: true, account: null });
    expect((await answer(classmate, 'accept')).status).toBe(403);

    expect((await answer(student, 'decline')).status).toBe(201);
    expect((await detail()).linkPending).toBe(false);
    expect((await answer(student, 'accept')).status).toBe(403);

    // A request to the right person withdraws the one sent by mistake.
    await request(student);
    await request(classmate);
    expect((await answer(student, 'accept')).status).toBe(403);
    const invite = await call(classmate, 'STUDENT', 'GET', `/students/invite?teacherId=${otherTeacher}&profileId=${profileId}`);
    expect(invite.body.data).toEqual({ teacherName: otherTeacher, profileName: 'Bé An' });
    expect((await answer(classmate, 'accept')).status).toBe(201);
    expect(await detail()).toMatchObject({ isExternal: false, linkPending: false, account: { id: classmate } });
    expect((await request(student)).status).toBe(400);
  });

  it('refuses 1-1 classes with strangers and joining without an invitation', async () => {
    const lesson = { classId: `private-${stranger}`, date: '2027-01-10', startTime: '08:00', endTime: '09:00' };
    expect((await call(teacher, 'TEACHER', 'POST', '/teacher/schedule', lesson)).status).toBe(404);
    const [rows] = await fixture.db.query<any[]>('SELECT id FROM classes WHERE id=?', [lesson.classId]);
    expect(rows).toHaveLength(0);

    const accept = () => call(stranger, 'STUDENT', 'POST', '/students/accept-invite', { teacherId: teacher });
    cleanup.unshift(
      ['DELETE FROM teacher_student_profiles WHERE teacherId = ?', [teacher]],
      ['DELETE FROM teacher_students WHERE teacherId = ?', [teacher]],
      ['DELETE FROM notifications WHERE recipientId IN (?, ?)', [teacher, stranger]],
    );
    expect((await accept()).status).toBe(403);
    expect((await call(teacher, 'TEACHER', 'POST', '/students/invite', { email: `${stranger}@example.test` })).status).toBe(201);
    expect((await accept()).status).toBe(201);
    const [left] = await fixture.db.query<any[]>("SELECT id FROM notifications WHERE recipientId=? AND actionUrl LIKE '%accept-invite%'", [stranger]);
    expect(left).toHaveLength(0);

    const schedule = await call(teacher, 'TEACHER', 'GET', '/teacher/schedule?startDate=2027-01-01&endDate=2027-01-31');
    expect(schedule.status).toBe(200);
    expect(schedule.text).not.toMatch(SECRETS);

    await fixture.db.query('UPDATE classes SET isPrivate=1 WHERE id=?', [classId]);
    expect((await call(stranger, 'STUDENT', 'POST', '/classrooms/join', { inviteCode: fixture.namespace.slice(-15) })).status).toBe(404);
    await fixture.db.query('UPDATE classes SET isPrivate=0 WHERE id=?', [classId]);
  });

  it('creates a list of accounts row by row without touching existing ones', async () => {
    const address = (name: string) => `${fixture.namespace}-${name}@example.test`;
    const row = (email: string, over = {}) => ({ name: 'Em Mới', email, password: 'BulkPass1', role: 'STUDENT', ...over });
    const bulk = (token: string, role: string, users: unknown) => call(token, role, 'POST', '/admin/users/bulk', { users });
    const login = (email: string, password: string) => call(null, '', 'POST', '/auth/login', { email, password });

    expect((await bulk(teacher, 'TEACHER', [row(address('bulk0'))])).status).toBe(403);
    expect((await bulk(admin, 'ADMIN', [])).status).toBe(400);
    expect((await bulk(admin, 'ADMIN', Array(51).fill(row(address('bulk0'))))).status).toBe(400);

    const result = await bulk(admin, 'ADMIN', [
      row(address('bulk1').toUpperCase()),
      row('không phải email'),
      row(address('bulk1'), { password: 'Overwrite1' }),
      row(address('bulk2'), { role: 'ADMIN' }),
      row(address('bulk3'), { role: 'TEACHER' }),
    ]);
    expect(result.status, result.text).toBe(201);
    const [created]: any = await fixture.db.execute('SELECT id FROM users WHERE email LIKE ?', [`${fixture.namespace}-bulk%`]);
    created.forEach((user: any) => fixture.register.user(user.id));
    expect(result.body.data.map((item: any) => item.created)).toEqual([true, false, false, false, true]);
    expect(result.body.data[1].message).toBe('Email không hợp lệ');
    expect(created).toHaveLength(2);
    expect((await login(address('bulk1'), 'BulkPass1')).status).toBeLessThan(300);
  });

  it('lets a signed-in user change their own password and ends the other sessions', async () => {
    const email = `${fixture.namespace}-chpass@example.test`;
    const made = await call(admin, 'ADMIN', 'POST', '/admin/users', { name: 'Em Đổi', email, password: 'Before123', role: 'STUDENT' });
    fixture.register.user(made.body.data.id);
    const login = (password: string) => call(null, '', 'POST', '/auth/login', { email, password });
    const token = (await login('Before123')).body.data.token;
    const withToken = (bearer: string, method: string, path: string, body?: unknown) =>
      call(null, '', method, path, body, { authorization: `Bearer ${bearer}` });
    const change = (currentPassword: string, newPassword: string) =>
      withToken(token, 'POST', '/auth/change-password', { currentPassword, newPassword });

    expect((await call(null, '', 'POST', '/auth/change-password', { currentPassword: 'Before123', newPassword: 'After1234' })).status).toBe(401);
    // Not a 401: the web app would read that as the session being over.
    expect((await change('wrong-one', 'After1234')).status).toBe(400);
    expect((await change('Before123', '123')).status).toBe(400);
    expect((await change('Before123', 'Before123')).status).toBe(400);

    const changed = await change('Before123', 'After1234');
    expect(changed.status, changed.text).toBeLessThan(300);
    expect((await withToken(token, 'GET', '/users/me')).status).toBe(401);
    expect((await withToken(changed.body.data.token, 'GET', '/users/me')).status).toBe(200);
    expect((await login('Before123')).status).toBe(401);
    expect((await login('After1234')).status).toBeLessThan(300);
  });

  it('lets only admins create ready-to-use teacher and student accounts', async () => {
    const email = `${fixture.namespace}-new@example.test`;
    const input = { name: 'Cô Mới', email: email.toUpperCase(), password: 'BrandNew1', role: 'TEACHER' };
    const login = (address: string, password: string) => call(null, '', 'POST', '/auth/login', { email: address, password });

    expect((await call(null, '', 'POST', '/admin/users', input)).status).toBe(401);
    expect((await call(teacher, 'TEACHER', 'POST', '/admin/users', input)).status).toBe(403);
    expect((await call(admin, 'ADMIN', 'POST', '/admin/users', { ...input, role: 'ADMIN' })).status).toBe(400);
    expect((await call(admin, 'ADMIN', 'POST', '/admin/users', { ...input, password: '123' })).status).toBe(400);

    const created = await call(admin, 'ADMIN', 'POST', '/admin/users', input);
    expect(created.status, created.text).toBe(201);
    fixture.register.user(created.body.data.id);
    expect(created.body.data).toMatchObject({ email, role: 'TEACHER' });
    expect(created.text).not.toMatch(/BrandNew1|\$2[aby]\$/);
    expect((await login(email, 'BrandNew1')).status).toBeLessThan(300);

    // An account in use is never overwritten; a sign-up stuck on its email code is completed.
    expect((await call(admin, 'ADMIN', 'POST', '/admin/users', { ...input, password: 'Overwrite1' })).status).toBe(409);
    expect((await login(email, 'Overwrite1')).status).toBe(401);
    await fixture.db.execute("UPDATE users SET isVerified=0, otpCode='654321' WHERE id=?", [created.body.data.id]);
    const completed = await call(admin, 'ADMIN', 'POST', '/admin/users', { ...input, password: 'SecondTry1', role: 'STUDENT' });
    expect(completed.status, completed.text).toBe(201);
    expect(completed.body.data).toMatchObject({ id: created.body.data.id, role: 'STUDENT' });
    expect((await login(email, 'SecondTry1')).status).toBeLessThan(300);
  });

  it('sends security headers', async () => {
    const res = await fixture.request('/quizzes');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-powered-by')).toBeNull();
    expect((await res.json()).error).toBe('SESSION_INVALID');
  });
});
