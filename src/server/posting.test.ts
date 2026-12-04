import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDailyPostOnce } from './posting.ts';
import type { PostReceiptStore } from './posting.ts';
function receipts(): PostReceiptStore {
  const values = new Map<string, string>();
  return {
    async get(key) { return values.get(key); },
    async claim(key, token = 'pending') { if (values.has(key)) return false; values.set(key, token); return true; },
    async save(key, value) { values.set(key, value); },
    async release(key) { values.delete(key); },
  };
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
test('pending receipt reconciles against existing subreddit post without creating a duplicate', async () => {
  const store = receipts(); let posts = 0;
  await store.claim('topple:v1:post:2026-12-04', 'pending');
  const id = await createDailyPostOnce('2026-12-04', store, async () => { posts++; return 't3_dup'; }, { findExisting: async () => 't3_already_live' });
  assert.equal(id, 't3_already_live');
  assert.equal(posts, 0);
  assert.equal(await store.get('topple:v1:post:2026-12-04'), 't3_already_live');
});
test('stale pending receipt recovers cleanly when subreddit confirms no post was created', async () => {
  const store = receipts(); let posts = 0; let clock = 1_000;
  await assert.rejects(createDailyPostOnce('2026-12-04', store, async () => { throw new Error('Midnight API spike'); }, { now: () => clock, findExisting: async () => null }));
  // Fresh (<60s) retry still refuses to duplicate while in-flight
  clock += 10_000;
  await assert.rejects(createDailyPostOnce('2026-12-04', store, async () => { posts++; return 't3_early'; }, { now: () => clock, findExisting: async () => null }), /pending/);
  assert.equal(posts, 0);
  // After 60s, verified absent on Reddit -> releases stale lock and creates post once
  clock += 60_000;
  const id = await createDailyPostOnce('2026-12-04', store, async () => { posts++; return 't3_recovered'; }, { now: () => clock, findExisting: async () => null });
  assert.equal(id, 't3_recovered');
  assert.equal(posts, 1);
  assert.equal(await store.get('topple:v1:post:2026-12-04'), 't3_recovered');
});
test('legacy pending receipt with no timestamp recovers when absent on Reddit', async () => {
  const store = receipts(); let posts = 0;
  await store.claim('topple:v1:post:2026-12-04', 'pending');
  const id = await createDailyPostOnce('2026-12-04', store, async () => { posts++; return 't3_fresh'; }, { findExisting: async () => null });
  assert.equal(id, 't3_fresh');
  assert.equal(posts, 1);
});
