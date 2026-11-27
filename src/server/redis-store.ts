import { redis } from '@devvit/web/server';
import type { Store } from './store.ts';

export const redisStore: Store = {
  get: key => redis.get(key),
  count: key => redis.zCard(key),
  top: (key, count) => redis.zRange(key, 0, count - 1, { by: 'rank', reverse: true }),
  async rank(key, member) { const [position, total] = await Promise.all([redis.zRank(key, member), redis.zCard(key)]); return position === undefined ? null : total - position; },
  async mutate(key, update) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const transaction = await redis.watch(key);
      try {
        const mutation = update(await redis.get(key));
        await transaction.multi();
        await transaction.set(key, mutation.value);
        for (const index of mutation.indexes ?? []) await transaction.zAdd(index.key, { member: index.member, score: index.score });
        const results: unknown = await transaction.exec();
        if (Array.isArray(results) && results.length) return mutation.value;
      } catch (error) {
        await transaction.discard().catch(() => undefined);
        if (!(error instanceof Error) || !/transaction|watch|conflict/i.test(error.message)) throw error;
      }
    }
    throw new Error('Your score is busy updating. Please retry.');
  },
};
