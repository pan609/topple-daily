import { writeFileSync, mkdirSync } from 'node:fs';
import { Siege } from '../src/shared/engine.ts';
import { dailyCastle, dayKey } from '../src/shared/levels.ts';
import { AMMO } from '../src/shared/types.ts';
import type { AmmoId, Castle, Run, Shot } from '../src/shared/types.ts';

function tryRun(castle: Castle, ammo: AmmoId, shots: Shot[], count: number) {
  const siege = new Siege(castle);
  for (const shot of shots) { if (siege.phase !== 'aim') break; siege.fire(shot); while (siege.flying) siege.step(); }
  const progress = siege.entities.filter(e => e.kind !== 'projectile').reduce((sum, entity) => sum + (entity.dead ? entity.maxHp + (['guard', 'armored', 'sapper'].includes(entity.kind) ? 10000 : 100) : entity.maxHp - entity.hp), 0);
  const result = { result: siege.result, run: siege.run, progress }; siege.dispose(); return result;
}
function solve(castle: Castle): { run: Run; result: ReturnType<typeof tryRun>['result'] } {
  for (const ammo of ['iron', 'fire', 'remote', 'splitter'] satisfies AmmoId[]) {
    const count = Math.min(3, Math.floor(castle.budget / AMMO[ammo].cost));
    const chosen: Shot[] = [];
    for (let shot = 0; shot < count; shot++) {
      let best: ReturnType<typeof tryRun> | null = null;
      for (let angle = -8; angle >= -72; angle -= 4) for (const power of [0.35, 0.55, 0.7, 0.85, 1]) {
        const actions = [...chosen, { ammo, angle, power, triggerFrame: ammo === 'remote' ? 135 : null }];
        const candidate = tryRun(castle, ammo, actions, count);
        if (candidate.result.cleared) return { run: candidate.run, result: candidate.result };
        if (!best || best.progress < candidate.progress) best = candidate;
      }
      if (best) chosen.push(best.run.shots.at(-1)!);
    }
  }
  throw new Error(`No solution found: ${castle.id}`);
}
const fixtures = [];
for (let index = 0; index < 14; index++) {
  const day = dayKey(new Date(Date.UTC(2026, 10, 26 + index)));
  const castle = dailyCastle(day);
  const solution = solve(castle); fixtures.push({ day, ...solution });
  console.log(day, castle.title, solution.result.spent, JSON.stringify(solution.run.shots));
}
mkdirSync('tests/fixtures', { recursive: true });
writeFileSync('tests/fixtures/solutions.json', JSON.stringify(fixtures, null, 2) + '\n');
