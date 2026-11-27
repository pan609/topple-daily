import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { getRequestListener } from '@hono/node-server';
import { createApi } from './src/server/api.ts';
import { memoryStore } from './src/server/store.ts';
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { Identity } from './src/server/api.ts';

const identities = new AsyncLocalStorage<Identity>();
const app = createApi({ store: memoryStore(), mode: 'practice', who: async () => identities.getStore() ?? null, postDay: () => null, comment: async () => null, flair: async () => false });
const handler = getRequestListener(request => app.fetch(new Request(request.url.replace('/api/', '/'), request)));
export default defineConfig({ plugins: [react(), { name: 'local-practice-api', configureServer(server) { server.middlewares.use((req, res, next) => {
  if (!req.url?.startsWith('/api/')) { next(); return; }
  let id = req.headers.cookie?.match(/(?:^|;\s*)topple-practice=([a-z0-9-]{36})(?:;|$)/)?.[1];
  if (!id) { id = randomUUID(); res.setHeader('Set-Cookie', `topple-practice=${id}; Path=/; HttpOnly; SameSite=Strict`); }
  identities.run({ id: `practice-${id}`, username: 'You' }, () => { void handler(req, res); });
}); } }], server: { host: '127.0.0.1', port: 4192, strictPort: true } });
