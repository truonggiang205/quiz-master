import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHttpFixture } from './http.fixture.js';

describe('Chat, notification and analytics queries on MySQL', () => {
  let fixture: Awaited<ReturnType<typeof createHttpFixture>>;
  let teacher: string, student: string, other: string, admin: string, convId: string;
  const get = async (user: string, role: string, path: string, method = 'GET') => {
    const res = await fixture.request(path, fixture.token(user, role), { method });
    expect(res.status, path).toBeLessThan(300);
    return (await res.json()).data;
  };

  beforeAll(async () => {
    fixture = await createHttpFixture();
    teacher = await fixture.user('TEACHER');
    student = await fixture.user('STUDENT');
    other = await fixture.user('STUDENT');
    admin = await fixture.user('ADMIN');
    convId = `${fixture.namespace}-c`;
    await fixture.db.execute('INSERT INTO conversations (id,participants,lastMessageAt) VALUES (?,?,NOW())', [convId, JSON.stringify([teacher, student])]);
    // Pairs share a timestamp, so paging must also order by id
    const rows = Array.from({ length: 120 }, (_, i) => [
      `${fixture.namespace}-${String(i).padStart(3, '0')}`, convId, i % 2 ? student : teacher, `m${i}`,
      `2026-01-01 00:00:00.${String(Math.floor(i / 2)).padStart(6, '0')}`,
    ]);
    await fixture.db.query('INSERT INTO messages (id,conversationId,senderId,content,createdAt) VALUES ?', [rows]);
  }, 60_000);

  afterAll(async () => {
    await fixture.db.execute('DELETE FROM conversations WHERE id = ?', [convId]);
    await fixture.db.query('DELETE FROM notifications WHERE title = ?', [fixture.namespace]);
    await fixture.close();
  });

  it('summarises conversations and pages messages without gaps or repeats', async () => {
    const [conversation] = await get(teacher, 'TEACHER', '/chat/conversations');
    expect(conversation).toMatchObject({ id: convId, unreadCount: 60, otherUser: { id: student } });
    expect(['m118', 'm119']).toContain(conversation.lastMessage.content);
    expect(await get(other, 'STUDENT', '/chat/conversations')).toEqual([]);

    const seen: string[] = [];
    let before = '';
    for (const size of [50, 50, 20, 0]) {
      const page = await get(teacher, 'TEACHER', `/chat/conversations/${convId}/messages${before && `?before=${before}`}`);
      expect(page).toHaveLength(size);
      seen.unshift(...page.map((message: any) => message.content));
      before = page[0]?.id ?? before;
    }
    expect(seen).toEqual(Array.from({ length: 120 }, (_, i) => `m${i}`));
    expect((await get(teacher, 'TEACHER', '/chat/conversations'))[0].unreadCount).toBe(0);
  });

  it('shows only relevant notifications and tracks each reader separately', async () => {
    const id = (name: string) => `${fixture.namespace.slice(-20)}-${name}`;
    const add = (name: string, type: string, role: string, recipient: string | null, readBy: string | null) =>
      fixture.db.execute('INSERT INTO notifications (id,title,message,type,targetRole,recipientId,readBy) VALUES (?,?,?,?,?,?,?)',
        [id(name), fixture.namespace, 'x', type, role, recipient, readBy]);
    await add('mine', 'PERSONAL', 'NONE', student, null);
    await add('theirs', 'PERSONAL', 'NONE', other, '[]');
    await add('all', 'GENERAL', 'ALL', null, '[]');
    await add('teachers', 'GENERAL', 'TEACHER', null, null);

    const list = async (user: string, role: string) => (await get(user, role, '/notifications'))
      .filter((n: any) => n.title === fixture.namespace)
      .map((n: any) => `${n.id.split('-').pop()}:${n.isRead}`).sort();
    expect(await list(student, 'STUDENT')).toEqual(['all:false', 'mine:false']);

    await Promise.all([
      get(student, 'STUDENT', '/notifications/read-all', 'POST'),
      get(other, 'STUDENT', `/notifications/${id('all')}/read`, 'PATCH'),
    ]);
    expect(await list(student, 'STUDENT')).toEqual(['all:true', 'mine:true']);
    expect(await list(other, 'STUDENT')).toEqual(['all:true', 'theirs:false']);
    expect(await list(teacher, 'TEACHER')).toEqual(['all:false', 'teachers:false']);
    await get(teacher, 'TEACHER', '/notifications/read-all', 'POST');
    expect(await list(teacher, 'TEACHER')).toEqual(['all:true', 'teachers:true']);
  });

  it('returns seven days of admin analytics', async () => {
    const data = await get(admin, 'ADMIN', '/admin/analytics/dashboard');
    expect(data.charts.activityTrend).toHaveLength(7);
    expect(data.stats.averageScore).toBeTypeOf('number');
  });
});
