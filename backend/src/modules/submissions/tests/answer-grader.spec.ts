import { describe, expect, it } from 'vitest';
import { gradeAnswer, hasDraftWork, normalizeDraft, summarizeAnswers } from '../grading/answer-grader.js';
import { canShuffleOptions, seededShuffle } from '../grading/attempt-shuffle.js';

const choice = { id: 'q1', type: 'SINGLE_CHOICE', points: 200, options: [{ id: 'a', text: 'A', isCorrect: true }, { id: 'b', text: 'B' }] };
const statements = { id: 'q2', type: 'MULTIPLE_TRUE_FALSE', points: 100, options: [{ id: 's1', text: '1', isCorrect: true }, { id: 's2', text: '2', isCorrect: false }] };

describe('gradeAnswer', () => {
  it('leaves an essay without a marking key pending', () => {
    expect(gradeAnswer({ id: 'e', type: 'ESSAY', points: 100 }, { essayText: 'bài làm' })).toEqual({ isCorrect: undefined, scoreAwarded: 0 });
  });

  it('leaves an essay handed in only as a photo pending even with a marking key', () => {
    const essay = { id: 'e', type: 'ESSAY', points: 100, essayRubric: { acceptedAnswers: ['Hà Nội'] } };
    expect(gradeAnswer(essay, { essayImageUrl: 'https://example.test/bai-lam.jpg' })).toEqual({ isCorrect: undefined, scoreAwarded: 0 });
    expect(gradeAnswer(essay, { essayText: ' ', essayImageUrl: '' })).toEqual({ isCorrect: false, scoreAwarded: 0 });
    expect(gradeAnswer(essay, { essayText: 'Hà Nội', essayImageUrl: 'https://example.test/bai-lam.jpg' }).scoreAwarded).toBe(100);
  });

  it('never marks a blank choice as correct, even when the question has no key', () => {
    expect(gradeAnswer({ ...choice, options: [{ id: 'a', text: 'A' }] }, {})).toEqual({ isCorrect: false, scoreAwarded: 0 });
  });
});

describe('summarizeAnswers', () => {
  it('does not count an unanswered question as wrong too', () => {
    const answers = [
      { questionId: 'q1', questionType: 'SINGLE_CHOICE', selectedOptionIds: ['a'], isCorrect: true, scoreAwarded: 200 },
      { questionId: 'q3', questionType: 'SINGLE_CHOICE', selectedOptionIds: [], isCorrect: false, scoreAwarded: 0 },
      { questionId: 'q4', questionType: 'SINGLE_CHOICE', selectedOptionIds: ['b'], isCorrect: false, scoreAwarded: 0 },
      { questionId: 'e', questionType: 'ESSAY', essayText: 'x', scoreAwarded: 0 },
    ];
    expect(summarizeAnswers(answers, 400)).toEqual({ score: 200, percentage: 50, correctCount: 1, wrongCount: 1, unansweredCount: 1 });
  });
});

describe('drafts', () => {
  it('drops entries the grader would reject', () => {
    const draft = [
      null,
      { questionId: 'gone', selectedOptionIds: ['a'] },
      { questionId: 'q1', selectedOptionIds: ['a', 5] },
      { questionId: 'q1', selectedOptionIds: ['b'] },
      { questionId: 'q2', statementAnswers: [{ statementId: 's1', answer: true }, { statementId: 's1', answer: false }, { statementId: 'x', answer: true }, { statementId: 's2', answer: null }] },
    ];
    const [first, second, ...rest] = normalizeDraft(draft, [choice, statements]);
    expect(rest).toHaveLength(0);
    expect(first.selectedOptionIds).toEqual(['a']);
    expect(gradeAnswer(statements, second).scoreAwarded).toBe(0);
    expect(normalizeDraft('garbage', [choice])).toEqual([]);
  });

  it('distinguishes real work from the blank entries the client saves', () => {
    expect(hasDraftWork([{ questionId: 'q1', selectedOptionIds: [], essayText: ' ', essayImageUrl: '' }])).toBe(false);
    expect(hasDraftWork(null)).toBe(false);
    expect(hasDraftWork([{ questionId: 'q1', selectedOptionIds: ['a'] }])).toBe(true);
  });
});

describe('attempt shuffle', () => {
  const items = Array.from({ length: 12 }, (_, index) => ({ id: `q${index}` }));

  it('is stable for one attempt, differs between attempts and keeps every item', () => {
    const first = seededShuffle(items, 'attempt-1');
    expect(seededShuffle(items, 'attempt-1')).toEqual(first);
    expect(seededShuffle(items, 'attempt-2')).not.toEqual(first);
    expect(new Set(first.map(item => item.id)).size).toBe(items.length);
  });

  it.each(['Cả A và B', 'Tất cả các đáp án trên', 'Không có đáp án nào đúng', 'A và C đúng', 'Cả ba ý trên', 'Đáp án D'])('keeps the order when an option says "%s"', text => {
    expect(canShuffleOptions({ type: 'SINGLE_CHOICE', options: [{ text: '1' }, { text }] })).toBe(false);
  });

  it('shuffles plain options but not true/false', () => {
    const options = [{ text: 'Năm 1945' }, { text: 'Cả nước đồng lòng' }, { text: 'Hà Nội và Huế' }];
    expect(canShuffleOptions({ type: 'MULTIPLE_CHOICE', options })).toBe(true);
    expect(canShuffleOptions({ type: 'TRUE_FALSE', options })).toBe(false);
  });
});
