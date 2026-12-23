import { randomUUID } from 'crypto';

/**
 * Primary keys must be unique across concurrent requests: `save()` is an
 * upsert, so a clash either fails the request or overwrites another row.
 */
export function createId(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}
