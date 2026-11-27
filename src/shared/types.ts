export type AmmoId = 'iron' | 'splitter' | 'frost' | 'fire' | 'vortex' | 'remote';
export type Material = 'wood' | 'stone' | 'glass' | 'steel' | 'ice';
export type Kind = Material | 'tnt' | 'oil' | 'guard' | 'armored' | 'sapper';
export type Piece = { id: string; kind: Kind; x: number; y: number; w: number; h: number; angle: number };
export type Castle = { id: string; title: string; subtitle: string; pieces: Piece[]; budget: number; wind: number; gravity: number; mutator: string; background: 'golden-sunset' | 'sunny-valley'; districts?: { x: number; title: string }[] };
export type Shot = { ammo: AmmoId; angle: number; power: number; triggerFrame: number | null };
export type Run = { version: string; shots: Shot[] };
export type Result = { cleared: boolean; stars: number; score: number; spent: number; shots: number; guards: number; totalGuards: number; destruction: number; combos: string[] };
export type SavedRun = { run: Run; result: Result; username: string; userId: string; at: number };
export type Player = { attempts: number; best: SavedRun | null; last: SavedRun; shared: boolean };
export type Ranking = { userId: string; username: string; score: number; stars: number; spent: number; shots: number };
export type CommunityCastle = { id: string; castle: Castle; author: string; userId: string; at: number; votes: string[] };
export type DayProgress = { day: string; number: number; title: string; cleared: boolean; stars: number; spent: number | null; score: number | null };
export type Bootstrap = { day: string; today: string; number: number; castle: Castle; username: string | null; mode: 'reddit' | 'practice'; leaderboard: Ranking[]; player: Player | null; streak: number; players: number; clears: number; progress: DayProgress[]; challenge?: 'powderworks' };
export type Submit = { result: Result; player: Player; leaderboard: Ranking[]; rank: number | null; streak: number; flair: string | null; progress: DayProgress[] };
export type Point = { x: number; y: number };

export const VERSION = 'topple-4';
export const TRIGGER_FRAME_LIMIT = 720;
export const WIDTH = 1100;
export const HEIGHT = 620;
export const GROUND = 520;
export const LAUNCH = { x: 155, y: 428 };
export const AMMO: Record<AmmoId, { name: string; cost: number; short: string; action: string; hint: string; color: string }> = {
  iron: { short: 'Heavy support smash', action: '', name: 'Iron shot', cost: 20, hint: 'Heavy. Break a support, let gravity work.', color: '#8c9ba9' },
  splitter: { short: 'Tap mid-air ×3', action: 'SPLIT', name: 'Triple crystal', cost: 25, hint: 'Tap in flight to split into three.', color: '#54d9ef' },
  frost: { short: 'Freeze, then shatter', action: 'FREEZE', name: 'Frost bomb', cost: 25, hint: 'Freeze stone and armor. Then shatter.', color: '#b2edff' },
  fire: { short: 'Burns wood + oil', action: 'IGNITE', name: 'Fire pot', cost: 25, hint: 'Burn wood. Ignite oil and powder.', color: '#ff9a32' },
  vortex: { short: 'Tap to pull', action: 'PULL', name: 'Gravity orb', cost: 30, hint: 'Pull nearby pieces into a two-second vortex.', color: '#c69aff' },
  remote: { short: 'Tap to blast', action: 'BLAST', name: 'Remote bomb', cost: 30, hint: 'Roll it into a gap. Tap to detonate.', color: '#ff625d' },
};
export const AMMO_IDS: AmmoId[] = ['iron', 'splitter', 'frost', 'fire', 'vortex', 'remote'];
export const KINDS: Kind[] = ['wood', 'stone', 'glass', 'steel', 'ice', 'tnt', 'oil', 'guard', 'armored', 'sapper'];
export const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const isAmmo = (v: unknown): v is AmmoId => typeof v === 'string' && AMMO_IDS.some(id => id === v);
export const isKind = (v: unknown): v is Kind => typeof v === 'string' && KINDS.some(id => id === v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export function parseRun(value: unknown, budget: number): Run {
  if (!isRecord(value) || value.version !== VERSION || !Array.isArray(value.shots)) throw new Error('Invalid run version or shape.');
  if (!value.shots.length || value.shots.length > 3) throw new Error('Fire between 1 and 3 shots.');
  const shots: Shot[] = value.shots.map((s: unknown) => {
    if (!isRecord(s) || !isAmmo(s.ammo) || !finite(s.angle) || s.angle < -80 || s.angle > -8 || !finite(s.power) || s.power < 0 || s.power > 1 || !(s.triggerFrame === null || (finite(s.triggerFrame) && Number.isInteger(s.triggerFrame) && s.triggerFrame >= 1 && s.triggerFrame <= TRIGGER_FRAME_LIMIT))) throw new Error('Invalid shot parameters.');
    if (Math.abs(s.angle * 10 - Math.round(s.angle * 10)) > 1e-7 || Math.abs(s.power * 1000 - Math.round(s.power * 1000)) > 1e-7) throw new Error('Unquantized shot parameters.');
    return { ammo: s.ammo, angle: s.angle, power: s.power, triggerFrame: s.triggerFrame };
  });
  if (shots.reduce((sum, shot) => sum + AMMO[shot.ammo].cost, 0) > budget) throw new Error('Shots exceed the castle budget.');
  return { version: VERSION, shots };
}
export function parseCastle(value: unknown): Castle {
  if (!isRecord(value) || typeof value.title !== 'string' || value.title.trim().length < 3 || value.title.length > 48 || !Array.isArray(value.pieces) || value.pieces.length < 2 || value.pieces.length > 40) throw new Error('Use a 3–48 character title and 2–40 pieces.');
  const ids = new Set<string>();
  const pieces: Piece[] = value.pieces.map((p: unknown) => {
    if (!isRecord(p) || typeof p.id !== 'string' || !/^[a-zA-Z0-9-]{1,40}$/.test(p.id) || ids.has(p.id) || !isKind(p.kind) || !finite(p.x) || p.x < 480 || p.x > 1010 || !finite(p.y) || p.y < 90 || p.y > GROUND - 8 || !finite(p.w) || p.w < 16 || p.w > 160 || !finite(p.h) || p.h < 16 || p.h > 120 || !finite(p.angle) || Math.abs(p.angle) > 45) throw new Error('Invalid castle piece.');
    ids.add(p.id);
    return { id: p.id, kind: p.kind, x: p.x, y: p.y, w: p.w, h: p.h, angle: p.angle };
  });
  const guards = pieces.filter(p => ['guard', 'armored', 'sapper'].includes(p.kind));
  if (!guards.length || guards.length > 8) throw new Error('Add between 1 and 8 guards.');
  for (const p of guards) { p.w = 32; p.h = 40; p.angle = 0; }
  return { id: 'workshop', title: value.title.trim(), subtitle: 'A castle built by the community.', pieces, budget: 100, wind: 0, gravity: 1, mutator: 'Clear skies', background: 'sunny-valley' };
}
