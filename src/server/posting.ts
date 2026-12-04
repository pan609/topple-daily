export type PostReceiptStore = {
  get: (key: string) => Promise<string | undefined>;
  claim: (key: string, token?: string) => Promise<boolean>;
  save: (key: string, postId: string) => Promise<void>;
  release?: (key: string) => Promise<void>;
};

export type DailyPostOptions = {
  /** Check whether today's post already exists on Reddit before creating or retrying a pending claim. */
  findExisting?: () => Promise<string | null>;
  now?: () => number;
  staleMs?: number;
};

const DEFAULT_STALE_MS = 60_000;

function isPendingReceipt(value: string | undefined): boolean {
  return value === 'pending' || (typeof value === 'string' && value.startsWith('pending:'));
}

function isStalePending(value: string, nowMs: number, staleMs: number): boolean {
  if (value === 'pending') return true;
  const ts = Number(value.slice('pending:'.length));
  return !Number.isFinite(ts) || nowMs - ts >= staleMs;
}

/**
 * Idempotent daily post creation with Reddit-backed reconciliation:
 * - Never blindly duplicates a post while a fresh claim is in flight.
 * - If a previous attempt crashed/timed out (leaving a stale `pending` receipt),
 *   reconciles against actual subreddit posts first: saves the existing post ID if found,
 *   or releases the stale lock and retries if Reddit truly has no post for `day`.
 */
export async function createDailyPostOnce(
  day: string,
  receipts: PostReceiptStore,
  create: () => Promise<string>,
  options: DailyPostOptions = {},
): Promise<string> {
  const key = `topple:v1:post:${day}`;
  const now = options.now ?? (() => Date.now());
  const staleMs = options.staleMs ?? DEFAULT_STALE_MS;
  const existing = await receipts.get(key);

  if (existing && !isPendingReceipt(existing)) return existing;

  if (existing && isPendingReceipt(existing)) {
    if (options.findExisting) {
      const found = await options.findExisting();
      if (found) {
        await receipts.save(key, found);
        return found;
      }
      if (receipts.release && isStalePending(existing, now(), staleMs)) {
        await receipts.release(key);
      } else {
        throw new Error('Post creation is pending. Reconcile the existing post receipt before retrying.');
      }
    } else {
      throw new Error('Post creation is pending. Reconcile the existing post receipt before retrying.');
    }
  }

  const token = `pending:${now()}`;
  if (!await receipts.claim(key, token)) {
    throw new Error('Post creation is pending. Reconcile the existing post receipt before retrying.');
  }

  if (options.findExisting) {
    const found = await options.findExisting();
    if (found) {
      await receipts.save(key, found);
      return found;
    }
  }

  const postId = await create();
  await receipts.save(key, postId);
  return postId;
}
