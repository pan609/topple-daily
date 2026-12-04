import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createHash, randomUUID } from 'node:crypto';
import { Siege, evaluate } from '../shared/engine.ts';
import { allowedDay, dailyCastle, dayKey, dayNumber, recentDays } from '../shared/levels.ts';
import { VERSION, isRecord, parseCastle } from '../shared/types.ts';
import type { Bootstrap, Castle, CommunityCastle, DayProgress, Player, Ranking, SavedRun, Submit } from '../shared/types.ts';
import type { Store } from './store.ts';
import { SHOWCASE } from '../shared/showcase.ts';

export type Identity = { id: string; username: string };
export type Platform = { store: Store; mode: 'reddit' | 'practice'; who: () => Promise<Identity | null>; postDay: () => string | null; comment: (text: string) => Promise<string | null>; flair: (username: string, text: string) => Promise<boolean> };
const readPlayer = (raw: string | undefined): Player | null => raw ? JSON.parse(raw) : null;
const prefix = `topple:${VERSION}:`;
const keyFor = (scope: string, id: string) => `${prefix}${scope}:player:${id}`;
const boardFor = (scope: string) => `${prefix}${scope}:board`;
const communityKey = (id: string) => `${prefix}community:${id}`;
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
const markdown = (text: string) => text.replace(/[[\]()*_`<>\\]/g, '\\$&').replace(/[\r\n]/g, ' ');
export function createApi(platform: Platform) {
  const { store } = platform;
  const api = new Hono();
  api.use('*', bodyLimit({ maxSize: 32768, onError: c => c.json({ message: 'Request is too large.' }, 413) }));
  api.onError((error, c) => c.json({ message: error.message || 'Please try again.' }, 400));
  const requireUser = async () => { const user = await platform.who(); if (!user) throw new Error('Sign in to Reddit to save or share your siege.'); return user; };
  async function streak(id: string) {
    const dates = new Set((await store.top(`${prefix}history:${id}`, 370)).map(item => item.member));
    let count = 0, time = Date.parse(dayKey());
    if (!dates.has(dayKey())) time -= 86400000;
    for (; count < 370; count++, time -= 86400000) if (!dates.has(dayKey(new Date(time)))) break;
    return count;
  }
  async function leaderboard(scope: string): Promise<Ranking[]> {
    const entries = await store.top(boardFor(scope), 20);
    const players = await Promise.all(entries.map(entry => store.get(keyFor(scope, entry.member))));
    return players.flatMap(raw => { const best = readPlayer(raw)?.best; return best ? [{ userId: best.userId, username: best.username, score: best.result.score, stars: best.result.stars, spent: best.result.spent, shots: best.result.shots }] : []; });
  }
  async function campaignProgress(userId: string | null, today = dayKey()): Promise<DayProgress[]> {
    const days = recentDays(today).reverse();
    const records = userId ? await Promise.all(days.map(d => store.get(keyFor(d, userId)))) : days.map(() => undefined);
    return days.map((d, index) => {
      const best = readPlayer(records[index])?.best;
      const castle = dailyCastle(d);
      return { day: d, number: dayNumber(d), title: castle.title, cleared: !!best?.result.cleared, stars: best?.result.stars ?? 0, spent: best ? best.result.spent : null, score: best ? best.result.score : null };
    });
  }
  const validPostDay = (day: unknown, today = dayKey()): day is string => {
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
    const stamp = Date.parse(day + 'T00:00:00Z');
    return Number.isFinite(stamp) && dayKey(new Date(stamp)) === day && stamp <= Date.parse(today) && stamp >= Date.UTC(2026, 10, 26);
  };
  const playableDay = (day: unknown): day is string => allowedDay(day) || (validPostDay(day) && day === platform.postDay());
  async function resolve(day: unknown, customId: unknown, challenge?: unknown): Promise<{ castle: Castle; scope: string }> {
    if (challenge !== undefined) {
      if (challenge !== SHOWCASE || customId != null) throw new Error('This castle selector is unavailable.');
    }
    if (customId !== undefined && customId !== null) {
      if (!validId(customId)) throw new Error('Invalid community castle.');
      const raw = await store.get(communityKey(customId)); if (!raw) throw new Error('Castle was not found.');
      const community: CommunityCastle = JSON.parse(raw); return { castle: community.castle, scope: `custom:${customId}` };
    }
    if (!playableDay(day)) throw new Error('Choose today or one of the last six UTC days.');
    return { castle: dailyCastle(day), scope: day };
  }
  api.get('/bootstrap', async c => {
    const requested = c.req.query('day') ?? platform.postDay() ?? dayKey();
    const day = playableDay(requested) ? requested : dayKey();
    const challenge = c.req.query('challenge');
    const { castle, scope } = await resolve(day, undefined, challenge);
    const user = await platform.who();
    const today = dayKey();
    const [board, player, days, players, progress] = await Promise.all([leaderboard(scope), user ? store.get(keyFor(scope, user.id)) : undefined, user ? streak(user.id) : 0, store.count(`${prefix}${scope}:players`), campaignProgress(user?.id ?? null, today)]);
    return c.json<Bootstrap>({ day, today, number: dayNumber(day), castle, username: user?.username ?? null, mode: platform.mode, leaderboard: board, player: readPlayer(player), streak: days, players, clears: await store.count(boardFor(scope)), progress });
  });
  api.get('/board', async c => { const { scope } = await resolve(c.req.query('day'), c.req.query('customId'), c.req.query('challenge')); return c.json({ leaderboard: await leaderboard(scope) }); });
  api.post('/run', async c => {
    const user = await requireUser(); const input: unknown = await c.req.json(); if (!isRecord(input)) throw new Error('Invalid run.');
    const { castle, scope } = await resolve(input.day, input.customId, input.challenge);
    // Rate limit BEFORE doing any physics work. Unique retries remain harmless.
    await store.mutate(`${prefix}rate:${user.id}`, raw => { const at = Number(raw ?? 0); if (Date.now() - at < 1500) throw new Error('Please wait a moment before submitting again.'); return { value: String(Date.now()) }; });
    const { result, run } = evaluate(castle, input.run);
    const fingerprint = createHash('sha256').update(JSON.stringify(run)).digest('hex');
    const saved: SavedRun = { run, result, userId: user.id, username: user.username, at: Date.now() };
    const raw = await store.mutate(keyFor(scope, user.id), previous => {
      const old: (Player & { seen?: string[] }) | null = previous ? JSON.parse(previous) : null;
      const better = result.cleared && (!old?.best || old.best.result.score < result.score);
      const player = { attempts: (old?.attempts ?? 0) + (old?.seen?.includes(fingerprint) ? 0 : 1), best: better ? saved : old?.best ?? null, last: saved, shared: old?.shared ?? false, seen: [...new Set([fingerprint, ...(old?.seen ?? [])])].slice(0, 40) };
      const indexes = [{ key: `${prefix}${scope}:players`, member: user.id, score: 0 }];
      if (better) indexes.push({ key: boardFor(scope), member: user.id, score: result.score });
      if (result.cleared && allowedDay(scope)) indexes.push({ key: `${prefix}history:${user.id}`, member: scope, score: Date.parse(scope) });
      return { value: JSON.stringify(player), indexes };
    });
    const player = readPlayer(raw)!; const board = await leaderboard(scope);
    const rank = player.best ? await store.rank(boardFor(scope), user.id) : null;
    const [currentStreak, progress] = await Promise.all([streak(user.id), campaignProgress(user.id)]);
    let flair: string | null = null;
    if (platform.mode === 'reddit' && scope === dayKey() && result.cleared) {
      const wanted = result.spent <= 40 ? `💰 $${result.spent} Budget Ace` : currentStreak >= 3 ? `🔥 ${currentStreak}-Day Siege Streak` : null;
      if (wanted && await platform.flair(user.username, wanted).catch(() => false)) flair = wanted;
    }
    return c.json<Submit>({ result, player, leaderboard: board, rank: rank || null, streak: currentStreak, flair, progress });
  });
  api.get('/replay/:day/:userId', async c => {
    const { scope } = await resolve(c.req.param('day'), c.req.query('customId'), c.req.query('challenge'));
    const id = c.req.param('userId'); if (!validId(id)) throw new Error('Invalid player.');
    const saved = readPlayer(await store.get(keyFor(scope, id)))?.best;
    if (!saved) return c.json({ message: 'No verified replay yet.' }, 404);
    return c.json(saved);
  });
  api.post('/share', async c => {
    const user = await requireUser(); const input: unknown = await c.req.json();
    if (!isRecord(input) || !playableDay(input.day)) throw new Error('Invalid date.');
    const best = readPlayer(await store.get(keyFor(input.day, user.id)))?.best;
    if (!best) throw new Error('Finish a siege before sharing a verified score.');
    const r = best.result, castle = dailyCastle(input.day);
    const card = `**Topple Daily #${dayNumber(input.day)} — ${markdown(castle.title)}** ${'⭐'.repeat(r.stars)}\n\n${best.run.shots.map(s => ({ iron: '🪨', splitter: '🔵', frost: '❄️', fire: '🔥', vortex: '🌀', remote: '💣' })[s.ammo]).join(' ')} | **$${r.spent}/$${castle.budget}** • ${r.destruction}% rubble • **${r.score.toLocaleString('en-US')} pts**\n\n${r.combos.length ? r.combos.join(' · ') + '\n\n' : ''}Can you topple it cheaper? Play above and watch my replay.\n\n*No angles. No spoilers.*`;
    if (platform.mode === 'practice' || platform.postDay() !== input.day) return c.json({ posted: false, text: card, reason: platform.mode === 'practice' ? 'Local practice: copy your card.' : 'Open this day’s Reddit post to share in its comments.' });
    const shareKey = `${prefix}share:${input.day}:${user.id}`;
    await store.mutate(shareKey, raw => { if (raw) throw new Error('A card for this day has already been posted or is pending.'); return { value: 'pending' }; });
    try { const url = await platform.comment(card); if (!url) throw new Error('Comment was not confirmed.'); await store.mutate(shareKey, () => ({ value: url })); return c.json({ posted: true, text: card, url }); }
    catch { return c.json({ posted: false, text: card, reason: 'Reddit did not confirm delivery. Copy the card and check comments before retrying.' }); }
  });
  api.get('/community', async c => {
    const user = await platform.who();
    const entries = await store.top(`${prefix}community-index`, 40);
    const raw = await Promise.all(entries.map(item => store.get(communityKey(item.member))));
    return c.json(raw.flatMap(item => { if (!item) return []; const level: CommunityCastle = JSON.parse(item); return [{ id: level.id, castle: level.castle, author: level.author, at: level.at, votes: level.votes.length, hasVoted: !!user && level.votes.includes(user.id) }]; }));
  });
  api.post('/community', async c => {
    const user = await requireUser(); const input: unknown = await c.req.json(); if (!isRecord(input)) throw new Error('Invalid castle.');
    const castle = parseCastle(input.castle);
    await store.mutate(`${prefix}build-rate:${user.id}`, raw => { if (Date.now() - Number(raw ?? 0) < 60000) throw new Error('One castle per minute, architect.'); return { value: String(Date.now()) }; });
    const check = new Siege(castle); const unstable = check.unstable; check.dispose();
    if (unstable || !evaluate(castle, input.run).result.cleared) throw new Error('Your castle needs a stable start and a verified clear.');
    const id = randomUUID(); castle.id = id;
    const level: CommunityCastle = { id, castle, author: user.username, userId: user.id, at: Date.now(), votes: [] };
    await store.mutate(communityKey(id), () => ({ value: JSON.stringify(level), indexes: [{ key: `${prefix}community-index`, member: id, score: level.at }] }));
    return c.json({ id, castle }, 201);
  });
  api.post('/community/:id/vote', async c => {
    const user = await requireUser(); const id = c.req.param('id'); if (!validId(id)) throw new Error('Invalid castle.');
    const updated = await store.mutate(communityKey(id), raw => {
      if (!raw) throw new Error('Castle not found.'); const level: CommunityCastle = JSON.parse(raw);
      if (!level.votes.includes(user.id) && level.votes.length < 2000) level.votes.push(user.id);
      return { value: JSON.stringify(level) };
    });
    const level: CommunityCastle = JSON.parse(updated); return c.json({ votes: level.votes.length, hasVoted: level.votes.includes(user.id) });
  });
  return api;
}
