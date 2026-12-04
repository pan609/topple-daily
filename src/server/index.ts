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
async function ensurePost(source: string) {
  const today = dayKey();
  const subredditName = context.subredditName;
  if (!subredditName) throw new Error('Missing subreddit.');
  const num = dayNumber(today);
  const castle = dailyCastle(today);
  const titlePrefix = `Topple Daily #${num} —`;
  const postId = await createDailyPostOnce(
    today,
    {
      get: key => redis.get(key),
      claim: async (key, token = `pending:${Date.now()}`) => !!await redis.set(key, token, { nx: true }),
      save: async (key, id) => { await redis.set(key, id); },
      release: async key => { await redis.del(key); },
    },
    async () => {
      const post = await reddit.submitCustomPost({
        subredditName,
        title: `${titlePrefix} ${castle.title} | How cheaply can you topple it?`,
        postData: { dayKey: today },
      });
      return post.id;
    },
    {
      async findExisting() {
        const recent = await reddit.getNewPosts({ subredditName, limit: 15 }).all();
        const match = recent.find(p => p.title.startsWith(titlePrefix));
        return match ? match.id : null;
      },
    },
  );
  console.log(`[topple-daily] ensurePost(${source}) day=${today} (#${num}) -> ${postId}`);
  return postId;
}
app.post('/internal/menu/post-create', async c => {
  try {
    const id = await ensurePost('menu');
    return c.json({ navigateTo: `https://www.reddit.com/r/${context.subredditName}/comments/${id}` });
  } catch (err) {
    console.error('[topple-daily] menu post-create failed:', err);
    return c.json({ showToast: 'Could not create a daily siege. Try again shortly.' }, 400);
  }
});
app.post('/internal/scheduler/daily-post', async c => {
  try {
    const postId = await ensurePost('scheduler');
    return c.json({ postId });
  } catch (err) {
    console.error('[topple-daily] scheduler daily-post failed:', err);
    return c.json({ error: err instanceof Error ? err.message : 'Daily post failed.' }, 500);
  }
});
app.post('/internal/triggers/on-app-install', async c => {
  const postId = await ensurePost('on-app-install');
  return c.json({ status: 'success', message: `Daily siege ready: ${postId}` });
});
app.post('/internal/triggers/on-app-upgrade', async c => {
  try {
    const postId = await ensurePost('on-app-upgrade');
    return c.json({ status: 'success', message: `Daily siege ready: ${postId}` });
  } catch (err) {
    console.error('[topple-daily] on-app-upgrade ensurePost failed:', err);
    return c.json({ status: 'error', message: err instanceof Error ? err.message : 'Upgrade post check failed.' });
  }
});
serve({ fetch: app.fetch, createServer, port: getServerPort() });
