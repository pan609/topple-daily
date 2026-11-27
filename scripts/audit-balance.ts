import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Siege } from '../src/shared/engine.ts';
import { dailyCastle, dayKey } from '../src/shared/levels.ts';
import { DEFAULT_AIM } from '../src/shared/aim.ts';
import { AMMO_IDS, VERSION } from '../src/shared/types.ts';
import type { Shot } from '../src/shared/types.ts';

const days = Array.from({ length: 14 }, (_, i) => dayKey(new Date(Date.UTC(2026, 10, 26 + i))));
const angles = Array.from({ length: 13 }, (_, i) => -8 - i * 5);
const powers = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1];
const inputs = Object.fromEntries(['engine.ts', 'types.ts', 'aim.ts', 'levels.ts', 'showcase.ts'].map(name => [name, createHash('sha256').update(readFileSync(new URL('../src/shared/' + name, import.meta.url))).digest('hex')]));
const report = [];
for (const day of days) {
  const castle = dailyCastle(day), checks = [];
  for (const ammo of AMMO_IDS) {
    let wins = 0, bestScore = 0; const guardCounts = new Set<number>();
    let bestShot: Shot | null = null;
    for (const angle of angles) for (const power of powers) {
      const siege = new Siege(castle); const shot = { ammo, angle, power, triggerFrame: null };
      if (siege.unstable) throw new Error(`Unstable castle: ${day}`);
      siege.fire(shot); while (siege.flying) siege.step();
      guardCounts.add(siege.result.guards);
      if (siege.result.cleared) { wins++; if (siege.result.score > bestScore) { bestScore = siege.result.score; bestShot = shot; } }
      siege.dispose();
    }
    const baseline = new Siege(castle); baseline.fire({ ammo, ...DEFAULT_AIM, triggerFrame: null }); while (baseline.flying) baseline.step();
    checks.push({ ammo, wins, samples: angles.length * powers.length, rate: wins / (angles.length * powers.length), bestScore, bestShot, defaultClear: baseline.result.cleared, defaultGuards: baseline.result.guards, observedGuards: [...guardCounts].sort() }); baseline.dispose();
  }
  const entry = { day, title: castle.title, pieces: castle.pieces.length, checks }; report.push(entry);
  console.log(JSON.stringify({ day, rates: Object.fromEntries(checks.map(c => [c.ammo, `${c.wins}/${c.samples}`])), defaults: checks.filter(c => c.defaultClear).map(c => c.ammo) }));
}
mkdirSync('docs/evidence/r2-iteration', { recursive: true });
const violations = report.flatMap(entry => entry.checks.flatMap(check => check.rate > 0.5 || check.defaultClear ? [{ day: entry.day, ...check }] : []));
writeFileSync('docs/evidence/r2-iteration/balance-grid.json', JSON.stringify({ version: VERSION, inputs, note: 'Read-only 91-point fixed aim grid per ammo/day; automatic contact abilities, remote auto-fuse. This is a reproducible difficulty check, not an estimate of player success or proof over all possible inputs.', angles, powers, total: days.length * AMMO_IDS.length * angles.length * powers.length, report, violations }, null, 2) + '\n');
if (violations.length) process.exitCode = 1;
