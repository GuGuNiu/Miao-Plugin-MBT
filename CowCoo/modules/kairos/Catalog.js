const Search_Cache_Max = 200;
const Search_Cache_TTL_Ms = 10 * 60 * 1000;

const Normalize_Keyword = (value = "") => String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();

export function Catalog(Feed) {
  const cache = new Map();

  const Prune_Cache = (now = Date.now()) => {
    for (const [key, entry] of cache) {
      if (entry.expiresAt <= now) cache.delete(key);
    }
    while (cache.size > Search_Cache_Max) {
      const firstKey = cache.keys().next().value;
      if (firstKey === undefined) break;
      cache.delete(firstKey);
    }
  };

  const Search = async (keyword = "", options = {}) => {
    const key = Normalize_Keyword(keyword);
    if (!key) return [];
    const now = Date.now();
    const cached = cache.get(key);
    if (cached && cached.expiresAt > now) return cached.list.map((item) => ({ ...item }));
    const list = await Feed.Search(keyword, options);
    cache.set(key, { expiresAt: now + Search_Cache_TTL_Ms, list });
    Prune_Cache(now);
    return list.map((item) => ({ ...item }));
  };

  const Resolve = async (token = "", options = {}) => {
    const code = /^\d{6}$/.test(String(token ?? "").trim()) ? String(token).trim() : "";
    if (code) return { code, name: "", matched: "code" };
    const list = await Search(token, options);
    if (list.length === 0) return null;
    const exact = list.find((item) => item.name === String(token ?? "").trim());
    const picked = exact ?? list[0];
    return { code: picked.code, name: picked.name, matched: exact ? "name" : "search" };
  };

  const Reset = () => {
    cache.clear();
  };

  return { Search, Resolve, Reset, status: () => ({ size: cache.size, max: Search_Cache_Max }) };
}

export default { Catalog };
