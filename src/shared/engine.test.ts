import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Siege, evaluate } from './engine.ts';
import { dailyCastle, allowedDay, dayKey } from './levels.ts';
import { AMMO_IDS, VERSION, parseCastle, parseRun } from './types.ts';
import type { Run, Result } from './types.ts';
const solutions: { day: string; run: Run; result: Result }[] = JSON.parse(readFileSync(new URL('../../tests/fixtures/solutions.json', import.meta.url), 'utf8'));
for (const solution of solutions) test(`${solution.day}: stable multi-district castle, budget-valid clear and repeatable replay`, () => {
  const castle = dailyCastle(solution.day), siege = new Siege(castle);
  assert.equal(siege.unstable, false); assert.equal(siege.remaining, siege.totalGuards); assert.ok(castle.pieces.length >= 30); siege.dispose();
  const first = evaluate(castle, solution.run), second = evaluate(castle, solution.run);
  assert.deepEqual(first, second); assert.equal(first.result.cleared, true); assert.deepEqual(first.result, solution.result); assert.ok(first.result.spent <= castle.budget);
});
test('all six ammunition types and their live ability timings replay identically', () => {
  const castle = dailyCastle('2026-11-26');
  for (const ammo of AMMO_IDS) {
    const live = new Siege(castle);
    while (live.phase === 'aim') {
      live.fire({ ammo, angle: -16, power: 0.5, triggerFrame: null });
      while (live.shotFrame < 55 && live.flying) live.step(); live.activate(); while (live.flying) live.step();
    }
    assert.deepEqual(evaluate(castle, live.run).result, live.result, ammo); live.dispose();
  }
});
test('ammunition can change after a collapse, and only fired shots consume budget', () => {
  const castle = dailyCastle('2026-11-26'), live = new Siege(castle);
  for (const ammo of ['iron', 'frost', 'remote'] satisfies import('./types.ts').AmmoId[]) {
    assert.equal(live.phase, 'aim'); live.fire({ ammo, angle: -80, power: 0, triggerFrame: null }); while (live.flying) live.step();
  }
  assert.equal(live.phase, 'complete'); assert.equal(live.result.spent, 75);
  assert.deepEqual(live.run.shots.map(s => s.ammo), ['iron', 'frost', 'remote']);
  assert.deepEqual(evaluate(castle, live.run).result, live.result); live.dispose();
});
test('unused client cart metadata and client scores never influence canonical runs', () => {
  const solution = solutions[0]!, castle = dailyCastle(solution.day);
  const base = evaluate(castle, solution.run), forged = evaluate(castle, { ...solution.run, loadout: ['remote', 'remote', 'remote'], score: 999999 });
  assert.deepEqual(base, forged); assert.equal('loadout' in forged.run, false);
});
test('rejects nonfinite, unknown, over-budget, excessive and unquantized shots', () => {
  const run = solutions[0]!.run, shot = run.shots[0]!;
  for (const value of [null, {}, { ...run, version: 'old' }, { ...run, shots: Array.from({ length: 3 }, () => ({ ...shot, ammo: 'remote' })) }, { ...run, shots: [{ ...shot, angle: NaN }] }, { ...run, shots: [{ ...shot, triggerFrame: 721 }] }, { ...run, shots: [{ ...shot, ammo: 'unknown' }] }, { ...run, shots: Array(4).fill(shot) }, { ...run, shots: [{ ...shot, power: 0.5555 }] }]) assert.throws(() => parseRun(value, 70));
});
test('rejects extra shots after a clear and incomplete early submissions', () => {
  const run = solutions[0]!.run, castle = dailyCastle(solutions[0]!.day);
  assert.throws(() => evaluate(castle, { ...run, shots: [...run.shots, run.shots[0]] }));
  assert.throws(() => evaluate(castle, { version: VERSION, shots: [{ ammo: 'iron', angle: -80, power: 0, triggerFrame: null }] }), /incomplete/);
});
test('ordinary settled shots return before 720 frames, while a remote fuse remains usable', () => {
  const castle = dailyCastle('2026-11-26'), iron = new Siege(castle), remote = new Siege(castle);
  iron.fire({ ammo: 'iron', angle: -80, power: 0, triggerFrame: null }); while (iron.flying) iron.step();
  assert.ok(iron.shotFrame < 600); assert.equal(iron.phase, 'aim');
  remote.fire({ ammo: 'remote', angle: -80, power: 0, triggerFrame: null });
  while (remote.shotFrame < 500 && remote.flying) remote.step();
  assert.equal(remote.flying, true); assert.equal(remote.canActivate, true); assert.equal(remote.activate(), true);
  while (remote.flying) remote.step(); assert.ok(remote.shots[0]!.triggerFrame === 501); iron.dispose(); remote.dispose();
});
test('date window rejects impossible, future and expired days', () => {
  assert.equal(allowedDay('2026-11-26', '2026-11-26'), true); assert.equal(allowedDay('2026-11-20', '2026-11-26'), true);
  for (const day of ['2026-02-30', '2026-11-27', '2026-11-19', 'bad']) assert.equal(allowedDay(day, '2026-11-26'), false);
});
test('workshop rejects missing guards, duplicate IDs and oversized inputs', () => {
  const castle = dailyCastle(dayKey()); assert.ok(parseCastle(castle).pieces.length);
  assert.throws(() => parseCastle({ ...castle, pieces: castle.pieces.filter(p => !['guard', 'armored', 'sapper'].includes(p.kind)) }));
  assert.throws(() => parseCastle({ ...castle, pieces: [...castle.pieces, castle.pieces[0]] })); assert.throws(() => parseCastle({ ...castle, title: '<'.repeat(100) }));
});
