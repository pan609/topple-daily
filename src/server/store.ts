export type IndexWrite = { key: string; member: string; score: number };
export type Mutation = { value: string; indexes?: IndexWrite[] };
export type Store = {
  get: (key: string) => Promise<string | undefined>;
  mutate: (key: string, update: (previous: string | undefined) => Mutation) => Promise<string>;
  top: (key: string, count: number) => Promise<{ member: string; score: number }[]>;
  count: (key: string) => Promise<number>;
  rank: (key: string, member: string) => Promise<number | null>;
};
export function memoryStore(): Store {
  const data = new Map<string, string>(), indexes = new Map<string, Map<string, number>>();
  return {
    async get(key) { return data.get(key); },
    async mutate(key, update) {
      const result = update(data.get(key)); data.set(key, result.value);
      for (const index of result.indexes ?? []) { let map = indexes.get(index.key); if (!map) { map = new Map(); indexes.set(index.key, map); } map.set(index.member, index.score); }
      return result.value;
    },
    async top(key, count) { return [...(indexes.get(key) ?? [])].map(([member, score]) => ({ member, score })).sort((a, b) => b.score - a.score || b.member.localeCompare(a.member)).slice(0, count); },
    async count(key) { return indexes.get(key)?.size ?? 0; },
    async rank(key, member) { const list = [...(indexes.get(key) ?? [])].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1)); const position = list.findIndex(item => item[0] === member); return position < 0 ? null : position + 1; },
  };
}
