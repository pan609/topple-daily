export type PostReceiptStore = {
  get: (key: string) => Promise<string | undefined>;
  claim: (key: string) => Promise<boolean>;
  save: (key: string, postId: string) => Promise<void>;
};
/** Never expire an uncertain receipt: a lost response must not produce a duplicate. */
export async function createDailyPostOnce(day: string, receipts: PostReceiptStore, create: () => Promise<string>): Promise<string> {
  const key = `topple:v1:post:${day}`;
  const existing = await receipts.get(key);
  if (existing && existing !== 'pending') return existing;
  if (existing === 'pending' || !await receipts.claim(key)) throw new Error('Post creation is pending. Reconcile the existing post receipt before retrying.');
  const postId = await create();
  await receipts.save(key, postId);
  return postId;
}
