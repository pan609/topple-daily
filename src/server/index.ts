import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort, context, redis, reddit } from '@devvit/web/server';
import { createApi } from './api.ts';
import { redisStore } from './redis-store.ts';
import { dailyCastle, dayKey, dayNumber } from '../shared/levels.ts';
import { isRecord } from '../shared/types.ts';
import { createDailyPostOnce } from './posting.ts';

function postDay() { const data: unknown = context.postData; return isRecord(data) && typeof data.dayKey === 'string' ? data.dayKey : null; }
const app = new Hono();
app.route('/api', createApi({
  store: redisStore, mode: 'reddit', postDay,
  async who() { const username = await reddit.getCurrentUsername(); return username && context.userId ? { id: context.userId, username } : null; },
  async comment(text) { if (!context.postId) return null; const comment = await reddit.submitComment({ id: context.postId, text, runAs: 'USER' }); return comment.url; },
  async flair(username, text) { if (!context.subredditName) return false; await reddit.setUserFlair({ subredditName: context.subredditName, username, text }); return true; },
}));
async function ensurePost() {
  const today = dayKey();
  if (!context.subredditName) throw new Error('Missing subreddit.');
  const castle = dailyCastle(today);
  return createDailyPostOnce(today, { get: key => redis.get(key), claim: async key => !!await redis.set(key, 'pending', { nx: true }), save: async (key, id) => { await redis.set(key, id); } }, async () => {
    const post = await reddit.submitCustomPost({ subredditName: context.subredditName!, title: `Topple Daily #${dayNumber(today)} — ${castle.title} | How cheaply can you topple it?`, postData: { dayKey: today } });
    return post.id;
  });
}
app.post('/internal/menu/post-create', async c => { try { const id = await ensurePost(); return c.json({ navigateTo: `https://www.reddit.com/r/${context.subredditName}/comments/${id}` }); } catch { return c.json({ showToast: 'Could not create a daily siege. Try again shortly.' }, 400); } });
app.post('/internal/scheduler/daily-post', async c => { const postId = await ensurePost(); return c.json({ postId }); });
app.post('/internal/triggers/on-app-install', async c => { const postId = await ensurePost(); return c.json({ status: 'success', message: `Daily siege ready: ${postId}` }); });
serve({ fetch: app.fetch, createServer, port: getServerPort() });
