import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from './api.ts';
import { memoryStore } from './store.ts';
import { dailyCastle, dayKey } from '../shared/levels.ts';
import { VERSION } from '../shared/types.ts';
const run = { version: VERSION, shots: [{ ammo: 'iron', angle: -68, power: 0.5, triggerFrame: null }] };
function harness() {
  let user: { id: string; username: string } | null = { id: 'user-a', username: 'Alice' };
  let comments = 0;
  const store = memoryStore();
  const app = createApi({ store, mode: 'reddit', who: async () => user, postDay: () => dayKey(), comment: async () => { comments++; return 'https://reddit.com/test-comment'; }, flair: async () => false });
  const post = (path: string, body: unknown) => app.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { app, store, post, setUser: (next: typeof user) => { user = next; }, comments: () => comments };
}
test('logged-out players can load a real castle but cannot submit scores or create content', async () => {
  const h = harness(); h.setUser(null);
  const boot = await h.app.request('/bootstrap'); assert.equal(boot.status, 200); assert.equal((await boot.json()).username, null);
  for (const path of ['/run', '/share', '/community']) assert.equal((await h.post(path, { day: dayKey(), run })).status, 400);
});
test('new boards are empty, fabricated score fields cannot enter the ranking', async () => {
  const h = harness(); const initial = await (await h.app.request('/bootstrap')).json(); assert.equal(initial.players, 0); assert.deepEqual(initial.leaderboard, []);
  assert.equal((await h.post('/run', { day: dayKey(), score: 999999, run: {} })).status, 400);
  const board = await (await h.app.request('/board?day=' + dayKey())).json(); assert.deepEqual(board.leaderboard, []);
});
test('sharing requires a stored verified clear and never trusts client card text', async () => {
  const h = harness(); assert.equal((await h.post('/share', { day: dayKey(), text: 'fake' })).status, 400); assert.equal(h.comments(), 0);
});
test('invalid and oversized requests are rejected before simulation', async () => {
  const h = harness(); assert.equal((await h.post('/run', { day: '2099-01-01', run })).status, 400);
  assert.equal((await h.post('/community', { title: 'x'.repeat(40000) })).status, 413);
});
test('workshop without a genuine clear cannot publish', async () => {
  const h = harness(); const castle = dailyCastle(dayKey());
  const response = await h.post('/community', { castle, run: { ...run, shots: [] } }); assert.equal(response.status, 400);
  assert.deepEqual(await (await h.app.request('/community')).json(), []);
});
test('concurrent mutations and votes cannot duplicate an indexed member', async () => {
  const store = memoryStore(); await Promise.all(Array.from({ length: 20 }, () => store.mutate('counter', raw => ({ value: String(Number(raw ?? 0) + 1), indexes: [{ key: 'board', member: 'a', score: 7 }] }))));
  assert.equal(await store.get('counter'), '20'); assert.equal(await store.count('board'), 1); assert.equal(await store.rank('board', 'a'), 1);
});
