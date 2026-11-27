import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import Matter from 'matter-js';
import { DT, Siege, evaluate } from './engine.ts';
import { dailyCastle, dayKey } from './levels.ts';
import { DEFAULT_AIM } from './aim.ts';
import { AMMO_IDS, VERSION } from './types.ts';

test('every daily castle has three districts and a stable ten-second idle start', () => {
  for (let i = 0; i < 14; i++) {
    const castle = dailyCastle(dayKey(new Date(Date.UTC(2026, 10, 26 + i)))), siege = new Siege(castle);
    assert.equal(castle.districts?.length, 3); assert.ok(castle.pieces.length >= 30 && castle.pieces.length <= 40); assert.equal(siege.unstable, false);
    for (let frame = 0; frame < 1200; frame++) Matter.Engine.update(siege.engine, DT);
    assert.equal(siege.remaining, siege.totalGuards); siege.dispose();
  }
});
test('the default aim is rewarding but never a one-shot clear, with any ammunition on any day', () => {
  let defaultIronTopples = 0;
  for (let i = 0; i < 14; i++) for (const ammo of AMMO_IDS) {
    const day = dayKey(new Date(Date.UTC(2026, 10, 26 + i))), siege = new Siege(dailyCastle(day));
    siege.fire({ ammo, ...DEFAULT_AIM, triggerFrame: null }); while (siege.flying) siege.step();
    assert.equal(siege.result.cleared, false, `${day} ${ammo}`);
    if (ammo === 'iron') defaultIronTopples += siege.result.guards; siege.dispose();
  }
  assert.ok(defaultIronTopples > 0);
});
test('same aim produces material-specific fire, frost and iron outcomes', () => {
  const outcomes = AMMO_IDS.map(ammo => { const siege = new Siege(dailyCastle('2026-11-26')); siege.fire({ ammo, ...DEFAULT_AIM, triggerFrame: null }); while (siege.flying) siege.step(); const outcome = { ammo, result: siege.result, effects: siege.effects.map(e => e.kind) }; siege.dispose(); return outcome; });
  assert.ok(outcomes.find(o => o.ammo === 'fire')!.result.combos.includes('INFERNO'));
  assert.ok(outcomes.find(o => o.ammo === 'frost')!.effects.includes('frost'));
  assert.ok(outcomes.find(o => o.ammo === 'remote')!.effects.includes('blast'));
  assert.ok(new Set(outcomes.map(o => JSON.stringify(o.result))).size >= 3);
});
test('the reproducible 91-point per-ammo grid contains no majority one-shot strategy', () => {
  const grid = JSON.parse(readFileSync(new URL('../../docs/evidence/r2-iteration/balance-grid.json', import.meta.url), 'utf8'));
  for (const name of ['engine.ts', 'types.ts', 'aim.ts', 'levels.ts', 'showcase.ts']) assert.equal(grid.inputs[name], createHash('sha256').update(readFileSync(new URL('./' + name, import.meta.url))).digest('hex'), `Re-run the balance audit after changing ${name}`);
  assert.equal(grid.version, VERSION); assert.equal(grid.total, 7644); assert.equal(grid.report.length, 14); assert.deepEqual(grid.violations, []);
  for (const entry of grid.report) for (const ammo of entry.checks) { assert.equal(ammo.samples, 91); assert.ok(ammo.wins <= 45); assert.equal(ammo.defaultClear, false); }
});

test('fire/splitter, frost/iron/remote and budget iron routes retain verified distinct outcomes', () => {
  const { report } = JSON.parse(readFileSync(new URL('../../docs/evidence/showcase/strategy-probe.json', import.meta.url), 'utf8'));
  const routes = report.filter((r: { name: string }) => ['Light the fuse', 'Crack the crown', 'All iron'].includes(r.name));
  assert.equal(routes.length, 3);
  for (const route of routes) { const result = evaluate(dailyCastle('2026-11-26'), route.run); assert.equal(result.result.cleared, true); assert.deepEqual(result.result, route.result); }
  const frost = routes.find((r: { name: string }) => r.name === 'Crack the crown'); assert.ok(frost.result.combos.includes('SHATTER')); assert.ok(frost.result.destruction >= 90);
});
