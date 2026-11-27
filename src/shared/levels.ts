import type { Castle } from './types.ts';
import { ARCHETYPE_NAMES, showcaseCastle } from './showcase.ts';

export const dayKey = (date = new Date()) => date.toISOString().slice(0, 10);
export const dayNumber = (day: string) => Math.floor((Date.parse(day + 'T00:00:00Z') - Date.UTC(2026, 10, 26)) / 86400000) + 1;
export function allowedDay(day: unknown, today = dayKey()): day is string {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const stamp = Date.parse(day + 'T00:00:00Z');
  return Number.isFinite(stamp) && dayKey(new Date(stamp)) === day && stamp <= Date.parse(today) && stamp >= Date.parse(today) - 6 * 86400000;
}
export const recentDays = (today = dayKey()) => Array.from({ length: 7 }, (_, i) => dayKey(new Date(Date.parse(today) - i * 86400000)));
export const MILESTONES = [
  { stars: 3, icon: '🥉', title: 'Bronze Sapper' },
  { stars: 9, icon: '🥈', title: 'Siege Engineer' },
  { stars: 15, icon: '🥇', title: 'Iron Architect' },
  { stars: 21, icon: '👑', title: 'Grand Toppler' },
] as const;
export function currentMilestone(stars: number) {
  return [...MILESTONES].reverse().find(m => stars >= m.stars) ?? null;
}
export function castleArchetype(day: string): string {
  const index = ((dayNumber(day) - 1) % 14 + 14) % 14;
  return ARCHETYPE_NAMES[index % 7]!;
}
const names = [
  'The Powderworks Citadel',
  'The Glass Pagoda',
  'Powder & Promises',
  'The Leaning Keep',
  'A Cold Reception',
  'The Copper Crown',
  'The Oil Merchant',
  'Twin Trouble',
  'The Last Support',
  'Crystal Crossing',
  'The Powder Room',
  'An Iron Alibi',
  'The Emerald Gate',
  'The Grand Collapse',
];
export function dailyCastle(day: string): Castle {
  const index = ((dayNumber(day) - 1) % 14 + 14) % 14;
  const castle = showcaseCastle(index);
  const mutator = index % 6;
  return {
    ...castle,
    id: day,
    title: names[index]!,
    budget: 100,
    wind: mutator === 1 ? 0.000035 : 0,
    gravity: mutator === 5 ? 0.72 : 1,
    mutator: ['Three districts · one siege', 'Alpine crosswind', 'Volatile powder', 'Frostbite air', 'Cold foundations', 'Low gravity'][mutator]!,
    background: index % 2 ? 'sunny-valley' : 'golden-sunset',
  };
}
