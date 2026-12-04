import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createApi } from './api.ts';
import { memoryStore } from './store.ts';
import { dayKey } from '../shared/levels.ts';
const fixture = JSON.parse(readFileSync(new URL('../../tests/fixtures/solutions.json', import.meta.url), 'utf8'))[0];
function harness(mode: 'practice' | 'reddit', postDayValue: string | null = '2026-11-26') {
  const store = memoryStore(); const app = createApi({ store, mode, who: async () => ({ id: 'tester', username: 'Tester' }), postDay: () => postDayValue, comment: async () => { throw new Error('No external comment allowed.'); }, flair: async () => false });
  const post = (path: string, body: unknown) => app.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { app, store, post };
}
test('the complex castle is daily production content with a shared board, replay and share card', async () => {
  for (const mode of ['practice', 'reddit'] satisfies ('practice' | 'reddit')[]) {
    const h = harness(mode, '2026-11-26'), boot = await (await h.app.request('/bootstrap?day=2026-11-26')).json();
    assert.ok(boot.castle.pieces.length >= 30); assert.equal(boot.challenge, undefined);
    const legacy = await (await h.app.request('/bootstrap?day=2026-11-26&challenge=powderworks')).json(); assert.deepEqual(legacy.castle, boot.castle);
    const response = await h.post('/run', { day: '2026-11-26', run: fixture.run, score: 999999 }); assert.equal(response.status, 200);
    const saved = await response.json(); assert.deepEqual(saved.result, fixture.result);
    const replay = await h.app.request('/replay/2026-11-26/tester'); assert.equal(replay.status, 200); assert.deepEqual((await replay.json()).run, fixture.run);
    const share = await (await h.post('/share', { day: '2026-11-26' })).json(); assert.match(share.text, /Powderworks Citadel/); assert.match(share.text, /No angles/);
    const restored = await (await h.app.request('/bootstrap?day=2026-11-26&challenge=powderworks')).json(); assert.equal(restored.player.best.result.score, saved.result.score);
  }
});
test('unknown selectors and mixed workshop/daily selectors are rejected', async () => {
  const h = harness('reddit'); assert.equal((await h.app.request('/bootstrap?challenge=unknown')).status, 400);
  assert.equal((await h.post('/run', { day: dayKey(), challenge: 'powderworks', customId: 'other', run: fixture.run })).status, 400);
});
