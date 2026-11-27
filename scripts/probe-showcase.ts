import { mkdirSync, writeFileSync } from 'node:fs';
import { Siege, isGuard } from '../src/shared/engine.ts';
import { showcaseCastle, TACTICS } from '../src/shared/showcase.ts';
import type { AmmoId, Shot } from '../src/shared/types.ts';

const castle = showcaseCastle();
function simulate(loadout: AmmoId[], shots: Shot[]) {
  const siege = new Siege(castle);
  for (const shot of shots) { if (siege.phase !== 'aim') break; siege.fire(shot); while (siege.flying) siege.step(); }
  const result = siege.result, run = siege.run;
  const progress = result.guards * 100000 + siege.entities.filter(e => e.kind !== 'projectile').reduce((sum, e) => sum + (e.dead ? e.maxHp + 20 : e.maxHp - e.hp + (e.frozen > siege.frame ? e.maxHp * 0.15 : 0)), 0);
  const remaining = siege.entities.filter(e => isGuard(e.kind) && !e.dead).map(e => ({ x: e.body.position.x, y: e.body.position.y, hp: e.hp }));
  const effects = Object.fromEntries(['fire', 'frost', 'vortex', 'blast'].map(kind => [kind, siege.effects.filter(effect => effect.kind === kind).length]));
  siege.dispose(); return { run, result, progress, remaining, effects };
}
const queues = [
  ...TACTICS,
  { name: 'All iron', loadout: ['iron', 'iron', 'iron'] satisfies AmmoId[] },
  { name: 'All fire', loadout: ['fire', 'fire', 'fire'] satisfies AmmoId[] },
  { name: 'Demolition crew', loadout: ['fire', 'iron', 'remote'] satisfies AmmoId[] },
];
const report = [];
for (const queue of queues) {
  let beam = [simulate(queue.loadout, [])];
  const wins: ReturnType<typeof simulate>[] = [];
  for (let depth = 0; depth < queue.loadout.length; depth++) {
    const ammo = queue.loadout[depth]!;
    const candidates = [];
    for (const node of beam) for (let angle = -8; angle >= -72; angle -= (queue.loadout.includes('frost') ? 4 : 8)) for (const power of [0.35, 0.55, 0.7, 0.85, 1]) {
      for (const triggerFrame of ammo === 'iron' ? [null] : [null, 90, 150]) {
        const candidate = simulate(queue.loadout, [...node.run.shots, { ammo, angle, power, triggerFrame }]);
        if (candidate.result.cleared) { if (!queue.loadout.includes('frost') || candidate.result.combos.includes('SHATTER')) wins.push(candidate); } else candidates.push(candidate);
      }
    }
    const priority = (candidate: ReturnType<typeof simulate>) => candidate.progress + (queue.loadout.includes('frost') && candidate.result.combos.includes('SHATTER') ? 10000000 : 0);
    beam = candidates.sort((a, b) => priority(b) - priority(a)).slice(0, queue.loadout.includes('frost') ? 5 : 3);
    if (wins.length) break;
  }
  const best = wins.sort((a, b) => b.result.score - a.result.score)[0] ?? beam[0]!;
  report.push({ name: queue.name, ...best });
  console.log(JSON.stringify({ name: queue.name, result: best.result, shots: best.run.shots }));
}
mkdirSync('docs/evidence/showcase', { recursive: true });
writeFileSync('docs/evidence/showcase/strategy-probe.json', JSON.stringify({ note: 'Bounded heuristic search, not an optimality proof or player leaderboard.', castle: castle.id, report }, null, 2) + '\n');
