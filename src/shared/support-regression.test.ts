import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Siege } from './engine.ts';
import type { Castle } from './types.ts';
import { showcaseCastle } from './showcase.ts';
function platform(): Siege {
  const castle: Castle = { id: 'support-test', title: 'Support regression', subtitle: '', budget: 100, wind: 0, gravity: 1, mutator: 'Clear skies', background: 'sunny-valley', pieces: [
    { id: 'left', kind: 'stone', x: 725, y: 470, w: 20, h: 100, angle: 0 }, { id: 'right', kind: 'stone', x: 865, y: 470, w: 20, h: 100, angle: 0 },
    { id: 'beam', kind: 'wood', x: 795, y: 410, w: 160, h: 20, angle: 0 }, { id: 'guard', kind: 'guard', x: 795, y: 380, w: 32, h: 40, angle: 0 },
  ] }; return new Siege(castle);
}
test('destroying a sleeping platform immediately releases the guard above it', () => {
  const siege = platform(), guard = siege.entities.find(e => e.id === 'guard')!, beam = siege.entities.find(e => e.id === 'beam')!;
  assert.equal(guard.body.isSleeping, true); const before = guard.body.position.y;
  siege.fire({ ammo: 'iron', angle: -80, power: 0.35, triggerFrame: null }); beam.hp = 0.1; beam.burning = 1000;
  for (let i = 0; i < 20; i++) siege.step();
  assert.equal(beam.dead, true); assert.equal(guard.body.isSleeping, false); assert.ok(guard.body.position.y > before + 5); siege.dispose();
});
test('removing the crown attic releases its counterweight before settling completes', () => {
  const siege = new Siege(showcaseCastle()), rock = siege.entities.find(e => e.id === 'crown-counterweight')!;
  siege.fire({ ammo: 'iron', angle: -80, power: 0.35, triggerFrame: null }); for (const support of siege.entities.filter(e => e.kind === 'steel' && e.body.position.y < 210)) { support.hp = 0.1; support.burning = 1000; }
  while (siege.flying) siege.step(); assert.ok(rock.dead || rock.body.position.y > rock.originalY + 60); siege.dispose();
});
test('a fresh support failure resets the settled window instead of freezing the fall', () => {
  const siege = platform(), beam = siege.entities.find(e => e.id === 'beam')!, guard = siege.entities.find(e => e.id === 'guard')!;
  siege.fire({ ammo: 'remote', angle: -80, power: 0.35, triggerFrame: null });
  while (siege.shotFrame < 499) siege.step(); beam.hp = 0.1; beam.burning = 2000; siege.activate(); siege.step();
  assert.equal(siege.flying, true); while (siege.flying) siege.step();
  assert.ok(guard.dead || guard.body.position.y > guard.originalY + 80); siege.dispose();
});
