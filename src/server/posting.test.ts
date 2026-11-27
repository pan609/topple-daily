import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDailyPostOnce } from './posting.ts';
import type { PostReceiptStore } from './posting.ts';
function receipts(): PostReceiptStore {
  const values = new Map<string, string>();
  return { async get(key) { return values.get(key); }, async claim(key) { if (values.has(key)) return false; values.set(key, 'pending'); return true; }, async save(key, value) { values.set(key, value); } };
}
test('concurrent daily triggers only create one post', async () => {
  const store = receipts(); let posts = 0;
  await Promise.allSettled(Array.from({ length: 15 }, () => createDailyPostOnce('2026-11-26', store, async () => { posts++; return 't3_first'; })));
  assert.equal(posts, 1); assert.equal(await store.get('topple:v1:post:2026-11-26'), 't3_first');
});
test('lost creation response remains pending and never automatically creates a second post', async () => {
  const store = receipts(); let posts = 0;
  await assert.rejects(createDailyPostOnce('2026-11-26', store, async () => { posts++; throw new Error('Response was lost after creation.'); }));
  await assert.rejects(createDailyPostOnce('2026-11-26', store, async () => { posts++; return 't3_duplicate'; }), /pending/);
  assert.equal(posts, 1);
  await store.save('topple:v1:post:2026-11-26', 't3_reconciled');
  assert.equal(await createDailyPostOnce('2026-11-26', store, async () => { posts++; return 'wrong'; }), 't3_reconciled'); assert.equal(posts, 1);
});
test('lost receipt save does not reopen the creation claim', async () => {
  const store = receipts(); let posts = 0;
  await assert.rejects(createDailyPostOnce('2026-11-26', { ...store, save: async () => { throw new Error('Storage unavailable.'); } }, async () => { posts++; return 't3_created'; }));
  await assert.rejects(createDailyPostOnce('2026-11-26', store, async () => { posts++; return 'wrong'; })); assert.equal(posts, 1);
});
