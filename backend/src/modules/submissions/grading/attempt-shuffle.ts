import { createHash } from 'crypto';

/** Orders items by a hash of the seed, so one attempt always sees the same order. */
export function seededShuffle<T extends { id: string }>(items: T[], seed: string): T[] {
  return items
    .map(item => ({ item, key: createHash('sha256').update(`${seed}:${item.id}`).digest('hex') }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map(({ item }) => item);
}

// "Cả A và B", "Tất cả các đáp án trên", "Không có đáp án nào đúng"... only make
// sense in the order the teacher wrote them.
const POSITIONAL_OPTION = /(^|\s)(cả\s+(hai|ba|bốn|[2-4a-d])(?=$|[\s,.])|tất cả|(đáp án|phương án|ý|câu)\s+([a-d](?=$|[\s,.])|trên|nào)|(ở|bên) trên|[a-d]\s*(,|và|&)\s*[a-d](?=$|[\s,.])|all of|none of)/iu;

export function canShuffleOptions(question: { type: string; options: { text?: string }[] }): boolean {
  return (question.type === 'SINGLE_CHOICE' || question.type === 'MULTIPLE_CHOICE')
    && !question.options.some(option => POSITIONAL_OPTION.test((option.text || '').normalize('NFC')));
}
