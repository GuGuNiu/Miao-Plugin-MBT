import path from "node:path";
import fsPromises from "node:fs/promises";
import { Resolve_Hades } from "./Hades.js";

const Default_Repo_Stats_TTL_Ms = 21600000;

export const Parse_Stats_Cache = (text, options = {}) => {
  const { nowMs = Date.now(), ttlMs = Default_Repo_Stats_TTL_Ms } = options;
  let parsed = null;
  try {
    parsed = JSON.parse(String(text ?? ""));
  } catch {
    parsed = null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ok: false, fresh: false, stats: {}, robotSize: null, reason: "无法解析" };
  const stats = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (key === "lastUpdated" || key === "robotSize") continue;
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    stats[key] = value;
  }
  const robotRaw = parsed.robotSize;
  const robotSize = robotRaw && typeof robotRaw === "object" && Number(robotRaw.size) > 0 ? { size: Number(robotRaw.size), at: Number(robotRaw.at) || 0 } : null;
  const rawUpdated = parsed.lastUpdated;
  const parsedUpdated = typeof rawUpdated === "number" ? rawUpdated : Date.parse(String(rawUpdated ?? ""));
  const lastUpdated = Number.isFinite(parsedUpdated) ? parsedUpdated : 0;
  const fresh = lastUpdated > 0 && nowMs - lastUpdated <= Math.max(0, Number(ttlMs) || 0);
  const ok = Object.keys(stats).length > 0 || robotSize !== null;
  return { ok, fresh, stats, robotSize, reason: ok ? (fresh ? "正常" : "过期") : "无有效条目" };
};

const Endpoint_Key_Bytes = Buffer.from("CwClp#7vN4qR9!xM2zL8pT", "utf8")
const Endpoint_Magic_Mask = 0xa7
const Endpoint_Mix_Seed = 0x6d2b79f5

function Next_Endpoint_Word(stateRef) {
  let word = stateRef.value >>> 0
  word ^= word << 13
  word ^= word >>> 17
  word ^= word << 5
  stateRef.value = (word >>> 0) || 1
  return stateRef.value
}

function Init_Endpoint_State(seedByte, length) {
  const mixed = (((seedByte + 1) * 0x9e3779b1) ^ (length * 0x85ebca6b) ^ Endpoint_Mix_Seed) >>> 0
  return { value: mixed || 1 }
}

function Build_Endpoint_Mask_And_Perm(length, seedByte) {
  const stateRef = Init_Endpoint_State(seedByte, length)
  const keyLen = Endpoint_Key_Bytes.length
  const masks = new Uint8Array(length)
  for (let i = 0; i < length; i++) {
    const step = Next_Endpoint_Word(stateRef) & 0xff
    masks[i] = (step ^ Endpoint_Key_Bytes[(i + seedByte) % keyLen]) & 0xff
  }
  const perm = new Int32Array(length)
  for (let i = 0; i < length; i++) perm[i] = i
  for (let i = length - 1; i > 0; i--) {
    const j = Next_Endpoint_Word(stateRef) % (i + 1)
    const swap = perm[i]
    perm[i] = perm[j]
    perm[j] = swap
  }
  return { masks, perm }
}

function Unseal_Endpoint_Text(sealed) {
  const token = Array.isArray(sealed) ? sealed.join("") : String(sealed ?? "")
  if (!token) return ""
  let raw
  try {
    raw = Buffer.from(token, "base64url")
  } catch {
    return ""
  }
  if (raw.length < 2) return ""
  const seedByte = raw[0]
  if (raw[1] !== ((seedByte ^ Endpoint_Magic_Mask) & 0xff)) return ""
  const len = raw.length - 2
  if (len === 0) return ""
  const { masks, perm } = Build_Endpoint_Mask_And_Perm(len, seedByte)
  const plain = Buffer.allocUnsafe(len)
  for (let i = 0; i < len; i++) {
    const byteVal = raw[2 + perm[i]]
    const rot = ((i + seedByte) % 7) + 1
    const unrot = ((byteVal >>> rot) | (byteVal << (8 - rot))) & 0xff
    plain[i] = unrot ^ masks[i]
  }
  return plain.toString("utf8")
}

const Github_Host = Unseal_Endpoint_Text(["I4TD78cr", "Fwpd-MrH"])

export function Tianshu(ctx = {}) {
  const { MiaoPluginMBT, Nomos, Ananke, DFC, Valid_Tags, toPosix, toFileUrl, getCore, HotModule, getCreFace } = ctx;

  class Tianshu {
    static async NormalizeName(inputName, options = {}) {
      const raw = inputName?.trim();
      if (!raw) return { mainName: null, exists: false };

      if (!MiaoPluginMBT._AliasData) await MiaoPluginMBT.MetaHub.AC(false);
      await this.BuildAliasIndex(MiaoPluginMBT._AliasData);

      const q = this._norNm(raw);
      if (!q) return { mainName: raw, exists: false };

      const { gameKey = null } = options;
      const gkList = gameKey ? [gameKey] : this._gkOrd;

      if (gameKey) {
        const gm = this._aliasGameIndex.get(gameKey);
        if (gm?.has(q)) return { mainName: gm.get(q), exists: true };
      } else if (this._aliasReverseIndex.has(q)) {
        const mainName = this._aliasReverseIndex.get(q);
        let foundGk = null;
        for (const gk of this._gkOrd) {
          if (this._aliasGameIndex.get(gk)?.has(q)) { foundGk = gk; break; }
        }
        return { mainName, exists: true, gameKey: foundGk };
      }

      const best = this._pickNm(q, gkList);
      if (best && best.sc >= this._minSc(q)) {
        return { mainName: best.mn, exists: true, gameKey: best.gk };
      }

      return { mainName: raw, exists: false };
    }

    static _ElemDataCache = new Map();

    static _gkOrd = ["gs", "sr", "waves", "zzz"];
    static _gkSrc = Object.freeze({
      gs: "GSAlias",
      sr: "SRAlias",
      waves: "WavesAlias",
      zzz: "ZZZAlias"
    });

    static _norNm(v) {
      return String(v || "")
        .trim()
        .toLowerCase()
        .replace(/[\s_\-.·・'":`~!?,/\\()[\]{}]/g, "");
    }

    static _mkTermList(mainName, aliases) {
      const set = new Set();
      const push = (v) => {
        const t = this._norNm(v);
        if (t) set.add(t);
      };
      push(mainName);
      [...(Array.isArray(aliases) ? aliases : String(aliases ?? "").split(","))].forEach(push);
      return [...set];
    }

    static _seqHit(a, b) {
      let ai = 0;
      let cnt = 0;
      for (let bi = 0; bi < b.length && ai < a.length; bi++) {
        if (a[ai] === b[bi]) {
          ai++;
          cnt++;
        }
      }
      return cnt;
    }

    static _dpBufA = new Float64Array(64);
    static _dpBufB = new Float64Array(64);
    static _blkBuf = new Uint16Array(64);

    static _ensureBuf(n) {
      if (this._dpBufA.length < n) {
        const size = Math.max(n, this._dpBufA.length * 2);
        this._dpBufA = new Float64Array(size);
        this._dpBufB = new Float64Array(size);
        this._blkBuf = new Uint16Array(size);
      }
    }

    static _blkHit(a, b) {
      if (!a || !b) return 0;
      const al = a.length;
      const bl = b.length;
      this._ensureBuf(bl + 1);
      const dp = this._blkBuf;
      dp.fill(0, 0, bl + 1);
      let best = 0;
      for (let i = 1; i <= al; i++) {
        const ca = a.charCodeAt(i - 1);
        for (let j = bl; j >= 1; j--) {
          if (ca === b.charCodeAt(j - 1)) {
            const v = dp[j - 1] + 1;
            dp[j] = v;
            if (v > best) best = v;
          } else {
            dp[j] = 0;
          }
        }
      }
      return best;
    }

    static _dpCost(a, b) {
      const al = a.length;
      const bl = b.length;
      if (!al || !bl) return Math.max(al, bl) * 3.2;
      this._ensureBuf(bl + 1);
      let prev = this._dpBufA;
      let curr = this._dpBufB;
      for (let j = 0; j <= bl; j++) prev[j] = j * 2.8;
      const jHd = bl >= 2 ? 2 : bl;
      const jTl = bl - 1;
      for (let i = 1; i <= al; i++) {
        curr[0] = i * 2.8;
        const rowHd = i <= 2;
        const rowTl = i >= al - 1;
        const ca = a.charCodeAt(i - 1);
        let left = curr[0];
        let diag = prev[0];
        for (let j = 1; j <= bl; j++) {
          const wt = (rowHd || j <= jHd ? 1.4 : 1) * (rowTl || j >= jTl ? 1.15 : 1);
          const up = prev[j];
          const ins = 2.7 * wt;
          const sub = ca === b.charCodeAt(j - 1) ? diag : diag + 3.6 * wt;
          let v = up + ins;
          const v2 = left + ins;
          if (v2 < v) v = v2;
          if (sub < v) v = sub;
          curr[j] = v;
          left = v;
          diag = up;
        }
        const tmp = prev; prev = curr; curr = tmp;
      }
      return prev[bl];
    }

    static _calcSc(q, t, skipAtOrBelow = -Infinity, skipBelow = -Infinity) {
      if (!q || !t) return 0;
      if (q === t) return 999;
      const minLen = Math.min(q.length, t.length);
      const maxLen = Math.max(q.length, t.length);
      if (minLen / maxLen < 0.34) return 0;

      let sc = 0;
      const gap = maxLen - minLen;
      const tHasQ = t.includes(q);
      const qHasT = q.includes(t);
      if (tHasQ || qHasT) sc += 54 - gap * 4;
      if (t.startsWith(q) || q.startsWith(t)) sc += 22;
      if (t.endsWith(q) || q.endsWith(t)) sc += 12;
      if (q[0] === t[0]) sc += 9;
      if (q[q.length - 1] === t[t.length - 1]) sc += 6;
      if (gap > 2) sc -= gap * 4;
      if (minLen <= 2 && q[0] !== t[0]) sc -= 24;
      if (!tHasQ && qHasT && t.length < q.length) sc -= (q.length - t.length) * 60;

      const seq = Math.max(this._seqHit(q, t), this._seqHit(t, q));
      sc += Math.floor((seq / minLen) * 20);

      const dpCap = Math.max(0, 92 - (gap * 2.7 * 8) / Math.max(1, maxLen));
      let ub = sc + 28 + dpCap;
      if (ub <= skipAtOrBelow || ub < skipBelow) return -Infinity;

      const blk = this._blkHit(q, t);
      sc += Math.floor((blk / minLen) * 28);
      ub = sc + dpCap;
      if (ub <= skipAtOrBelow || ub < skipBelow) return -Infinity;

      const dp = this._dpCost(q, t);
      sc += Math.max(0, 92 - (dp * 8) / Math.max(1, maxLen));
      return sc;
    }

    static _minSc(q) {
      const len = q.length;
      if (len <= 2) return 118;
      if (len === 3) return 108;
      if (len <= 5) return 99;
      return 93;
    }

    static _pickCache = new Map();
    static _pickCacheMax = 500;

    static _pickNm(q, gkList) {
      const ck = q + "\u0001" + gkList.join(",");
      if (this._pickCache.has(ck)) return this._pickCache.get(ck);
      const res = this._pickNmRaw(q, gkList);
      if (this._pickCache.size >= this._pickCacheMax) {
        this._pickCache.delete(this._pickCache.keys().next().value);
      }
      this._pickCache.set(ck, res);
      return res;
    }

    static _pickNmRaw(q, gkList) {
      let best = null;
      const minSc = this._minSc(q);
      for (const gk of gkList) {
        const rows = this._aliasGameList.get(gk) || [];
        for (const row of rows) {
          let top = 0;
          for (const term of row.terms) {
            if (term === q) return { mn: row.mn, sc: 999, gk };
            const floor = best && best.sc > top ? best.sc : top;
            const sc = this._calcSc(q, term, floor, minSc);
            if (sc > top) top = sc;
          }
          if (!best || top > best.sc) best = { mn: row.mn, sc: top, gk };
        }
      }
      return best;
    }

    static async ResolveGitNode(repoPath) {
      const configPath = path.join(repoPath, ".git", "config");
      const content = await Ananke.readFile(configPath, "utf-8");
      if (!content) return "未知";
      const urlMatch = content.match(/\[remote\s+"origin"\][^\[]*url\s*=\s*([^\n]+)/);
      const remoteUrl = urlMatch?.[1]?.trim();
      if (!remoteUrl) return "未知";
      const matchedProxy = DFC.F2Pool.find((p) => p.ClonePrefix && remoteUrl.startsWith(p.ClonePrefix));
      if (matchedProxy) return matchedProxy.name;
      return remoteUrl.includes(Github_Host) ? "GitHub" : "未知";
    }

    static async ScanSplashes(sourceDir) {
      if (!sourceDir) return [];

      try {
        const charDirs = (await Ananke.readDir(sourceDir)).filter((d) => d.isDirectory());
        const results = await Ananke.parallel(
          charDirs,
          async (charDir) => {
            const CREName = charDir.name;
            const imgsPath = path.join(sourceDir, CREName, "imgs");
            try {
              return (await Ananke.readDir(imgsPath))
                .filter((e) => e.name.toLowerCase().startsWith("splash") && e.name.toLowerCase().endsWith(".webp"))
                .map((e) => ({ src: path.join(imgsPath, e.name), CREName, fileName: e.name }));
            } catch {
              return [];
            }
          },
          10
        );

        return results.flat();
      } catch {
        return [];
      }
    }

    static _indexByGid = new Map();
    static _indexByCRE = new Map();
    static _indexByTag = new Map();
    static _aliasReverseIndex = new Map();
    static _aliasGameIndex = new Map();
    static _aliasGameList = new Map();
    static _pinyinModule = null;
    static _pinyinLoading = null;

    static async _loadPinyin() {
      if (this._pinyinModule) return this._pinyinModule;
      if (this._pinyinLoading) return this._pinyinLoading;
      this._pinyinLoading = (async () => {
        try {
          const candidates = [
            path.join(MiaoPluginMBT.Paths.OpsPath, "modules", "infra", "Pinyin.mjs"),
            MiaoPluginMBT.Paths.PinyinPath
          ];
          let mod = null;
          for (const p of candidates) {
            if (!p) continue;
            mod = await import(toFileUrl(p)).catch(() => null);
            if (mod) break;
          }
          this._pinyinModule = mod?.pinyin || false;
          return this._pinyinModule;
        } catch {
          this._pinyinModule = false;
          return false;
        } finally {
          this._pinyinLoading = null;
        }
      })();
      return this._pinyinLoading;
    }

    static BuildIndexes(imageData) {
      this._indexByGid.clear();
      this._indexByCRE.clear();
      this._indexByTag.clear();

      for (const item of imageData) {
        if (!item?.path) continue;
        const gid = toPosix(item.path);

        this._indexByGid.set(gid, item);

        if (item.CREName) {
          const arr = this._indexByCRE.get(item.CREName) ?? this._indexByCRE.set(item.CREName, []).get(item.CREName);
          arr.push(item);
        }

        if (item.attributes) {
          for (const tag of Object.values(Valid_Tags)) {
            const attrVal = item.attributes[tag.key];
            if (Array.isArray(attrVal) ? attrVal.includes(tag.value) : attrVal === tag.value) {
              const tagName = tag.key === "other" ? tag.value : tag.key;
              const tArr = this._indexByTag.get(tagName) ?? this._indexByTag.set(tagName, []).get(tagName);
              tArr.push(item);
            }
          }
        }
      }
    }

    static async BuildAliasIndex(aliasData) {
      if (this._aliasReverseIndex.size > 0) return;
      const pinyinFn = await this._loadPinyin();
      const exact = new Map();
      const gmIdx = new Map();
      const gmList = new Map();

      for (const gk of this._gkOrd) {
        const src = aliasData?.[this._gkSrc[gk]] || {};
        const em = new Map();
        const rows = [];
        for (const [mainName, aliases] of Object.entries(src)) {
          const terms = this._mkTermList(mainName, aliases);
          if (terms.length === 0) continue;
          const allTerms = [...terms];
          if (pinyinFn) {
            for (const term of terms) {
              if (/[\u4e00-\u9fff]/.test(term)) {
                try {
                  const fullPy = pinyinFn(term, { toneType: "none", type: "array" }).join("").toLowerCase();
                  if (fullPy) allTerms.push(fullPy);
                  const initials = pinyinFn(term, { pattern: "first" }).replace(/\s/g, "").toLowerCase();
                  if (initials) allTerms.push(initials);
                } catch {}
              }
            }
          }
          rows.push({ mn: mainName, terms: [...new Set(allTerms)] });
          for (const term of allTerms) {
            em.has(term) || em.set(term, mainName);
            exact.has(term) || exact.set(term, mainName);
          }
        }
        gmIdx.set(gk, em);
        gmList.set(gk, rows);
      }
      this._aliasReverseIndex = exact;
      this._aliasGameIndex = gmIdx;
      this._aliasGameList = gmList;
    }

    static ResetAliasIndex() {
      this._aliasReverseIndex = new Map();
      this._aliasGameIndex = new Map();
      this._aliasGameList = new Map();
      this._pickCache.clear();
    }

    static ResetIndexes() {
      this._indexByGid.clear();
      this._indexByCRE.clear();
      this._indexByTag.clear();
      this.ResetAliasIndex();
    }

    static ParseID(identifier) {
      if (!identifier) return null;
      const match = identifier.trim().match(/^(.*?)(?:Gu)?(\d+)$/i);
      if (match && match[1] && match[2]) {
        const mainName = match[1].trim();
        if (mainName) return { mainName: mainName, imgNum: match[2] };
      }
      return null;
    }

    static async FsQuery(relativePath) {
      if (!relativePath) return null;
      const normalizedPath = toPosix(relativePath);
      const imgData = this._indexByGid.get(normalizedPath);
      const context = await Nomos.getContext();
      const preferredPath = imgData?.storagebox ? Nomos.PathKey(imgData.storagebox, MiaoPluginMBT.Paths) : null;

      if (preferredPath) {
        const absPath = path.join(preferredPath, normalizedPath);
        if (await Ananke.Audit(absPath, false)) {
          return absPath;
        }
      }

      const ReliefScope = Nomos.ReliefScope(imgData?.storagebox, MiaoPluginMBT.Paths, MiaoPluginMBT.MBTConfig, context);

      for (const repo of ReliefScope) {
        if (repo.path === preferredPath) continue;
        const absPath = path.join(repo.path, normalizedPath);
        if (await Ananke.Audit(absPath, false)) {
          return absPath;
        }
      }
      return null;
    }

    static async UpdateStats(logger = getCore(), options = {}) {
      const { signal = null } = options;
      if (signal?.aborted) return;
      const Hades = Resolve_Hades(ctx, logger ?? getCore());
      const context = await Nomos.getContext();
      const config = await Ananke.loadingConfig(MiaoPluginMBT.Paths.ConfigFilePath, MiaoPluginMBT.MBTConfig);
      const repos = Nomos.ModuleRepoAC(MiaoPluginMBT.Paths, config, context);
      const timestamp = new Date().toISOString();
      const scanRepos = repos.filter((r) => r.path).map((r) => ({ name: r.name, path: r.path }));
      let scanResults = {};
      if (scanRepos.length > 0) {
        try {
          const worker = await HotModule.load("harma", { dirNames: Nomos.DirNames });
          scanResults = await worker.run("SCAN_STATS", { repos: scanRepos, _dirNames: Nomos.DirNames }, { signal });
        } catch (err) {
          if (signal?.aborted || err?.cancelled === true) return;
          Hades.E("仓库统计扫描失败:", err);
        }
      }
      if (signal?.aborted) return;
      const repoMeasureTargets = repos.filter((r) => r.path).flatMap((repo) => [{ key: `repo:${repo.num}`, dir: repo.path }, { key: `git:${repo.num}`, dir: repo.gitPath }]);
      const measureTargets = [...repoMeasureTargets, { key: "yz", dir: MiaoPluginMBT.Paths.YzPath }];
      const measureResults = await MiaoPluginMBT.MeasureDirs(measureTargets, logger, { signal }).catch(() => ({}));
      if (signal?.aborted) return;
      const robotSize = Number(measureResults?.yz?.size) || 0;
      const robotAt = Date.now();
      const results = await Promise.all(
        repos.map(async (repo) => {
          if (signal?.aborted) return [repo.num, {}];
          if (!repo.path) return [repo.num, {}];
          const gitStatus = await Nomos.getRepoStatus(repo.path);
          let fsCounts = { roles: 0, images: 0 };
          for (const gameStats of Object.values(scanResults[repo.name]?.games || {})) {
            fsCounts.roles += gameStats.roles;
            fsCounts.images += gameStats.images;
          }
          const size = measureResults[`repo:${repo.num}`]?.size ?? 0;
          const gitSize = measureResults[`git:${repo.num}`]?.size ?? 0;
          const nodeName = await Tianshu.ResolveGitNode(repo.path);
          return [
            repo.num,
            {
              ...fsCounts,
              size,
              gitSize,
              filesSize: Math.max(0, size - gitSize),
              ...gitStatus,
              lastUpdate: gitStatus.sha,
              nodeName,
              timestamp
            }
          ];
        })
      );
      if (signal?.aborted) return;

      const statsCache = {
        lastUpdated: timestamp,
        ...(robotSize > 0 ? { robotSize: { size: robotSize, at: robotAt } } : {}),
        ...Object.fromEntries(results)
      };
      await Ananke.writeText(MiaoPluginMBT.Paths.RTCPath, JSON.stringify(statsCache, null, 2)).catch((err) => Hades.E("索引写入仓库统计缓存失败:", err));
      MiaoPluginMBT.SetRobotSize?.(robotSize, robotAt);
    }

    static async ReadStats(options = {}) {
      const { nowMs = Date.now(), ttlMs = Number(DFC?.Repo_Stats_TTL) || Default_Repo_Stats_TTL_Ms } = options;
      const raw = await fsPromises.readFile(MiaoPluginMBT.Paths.RTCPath, "utf8").catch(() => "");
      return Parse_Stats_Cache(raw, { nowMs, ttlMs });
    }

    static async ReadRobotSize(options = {}) {
      const parsed = await Tianshu.ReadStats(options);
      return parsed?.robotSize ?? null;
    }

    static GetStrategy(gameKey) {
      const meta = Nomos.Universe[gameKey];
      if (!meta) return null;

      return {
        name: meta.name,
        folder: meta.dirName,
        resolveElem: async (charName) => {
          try {
            if (gameKey === "zzz") return { key: "unknown", label: "未知" };
            if (gameKey === "waves") {
              const role = MiaoPluginMBT._wavesRoleDataMap?.get(charName);
              const raw = role?.elem || "unknown";
              return { key: meta.elemMap[raw] || raw, label: raw };
            }

            const dataPath = path.join(MiaoPluginMBT.Paths.Target[gameKey === "gs" ? "Miao_GSAliasDir" : "Miao_SRAliasDir"], charName, "data.json");
            const stat = await Ananke.stat(dataPath);
            const stamp = stat?.mtimeMs ?? 0;
            const hit = this._ElemDataCache.get(dataPath);
            let raw;
            if (hit && hit.stamp === stamp) {
              raw = hit.raw;
            } else {
              const data = await Ananke.HydrateJson(dataPath);
              raw = data?.elem || "unknown";
              this._ElemDataCache.set(dataPath, { stamp, raw });
            }

            if (gameKey === "sr") {
              const srMap = {
                Fire: "fire", 火: "fire",
                Ice: "ice", 冰: "ice",
                Wind: "wind", 风: "wind",
                Lightning: "elec", 雷: "elec",
                Physical: "phy", 物理: "phy",
                Quantum: "quantum", 量子: "quantum",
                Imaginary: "imaginary", 虚数: "imaginary"
              };
              const key = srMap[raw] || meta.elemMap[raw] || "unknown";
              return { key, label: meta.elemMap[key] || raw };
            }

            return { key: raw, label: meta.elemMap[raw] || raw };
          } catch {
            return { key: "unknown", label: "未知" };
          }
        },
        resolveIcon: async (charName) => {
          const CreFaceMod = getCreFace?.();
          if (gameKey === "gs" || gameKey === "sr") return CreFaceMod?.ResolveFace(gameKey, charName);
          if (gameKey === "waves") return CreFaceMod?.ResolveWavesFace(charName);
          return null;
        },
        resolveBanner: async (elemKey) => {
          if (gameKey === "gs") {
            const p = path.join(MiaoPluginMBT.Paths.Target.Miao_GSAliasDir, "旅行者", elemKey, "imgs", "banner.webp");
            return `file://${p.replace(/\\/g, "/")}`;
          }
          return null;
        },
        getSortKeys: () => meta.sortOrders
      };
    }

    static async Dashboard(index) {
      const universe = Nomos.Universe;
      const GameData = {};
      const gameKeyMapping = {};

      for (const [key, meta] of Object.entries(universe)) {
        GameData[key] = { name: meta.name, elements: new Set(), exists: false };
        gameKeyMapping[meta.dirName] = key;
      }

      for (const [charName, images] of index.entries()) {
        const storageType = images[0]?.storagebox_type;
        const gameKey = storageType ? gameKeyMapping[storageType] : null;

        if (!gameKey || !GameData[gameKey]) continue;

        GameData[gameKey].exists = true;

        const strategy = this.GetStrategy(gameKey);
        if (strategy) {
          const { key, label } = await strategy.resolveElem(charName);
          if (key !== "unknown" && key !== "multi") {
            GameData[gameKey].elements.add(label);
          }
        }
      }

      const stats = {};
      for (const [key, data] of Object.entries(GameData)) {
        if (data.exists) {
          stats[key] = {
            name: data.name,
            elements: Array.from(data.elements).sort((a, b) => a.localeCompare(b, "zh-Hans-CN"))
          };
        }
      }
      return stats;
    }

    static async Search(inputMsg) {
      const msg = inputMsg.trim();
      if (!msg) {
        const stats = await this.Dashboard(Tianshu._indexByCRE);
        return { type: "dashboard", stats };
      }

      const parts = msg.split(/\s+/).filter(Boolean);
      const inputName = parts[0];
      const secInput = parts[1] || null;
      const lowerInput = inputName.toLowerCase();

      if (Valid_Tags[lowerInput]) {
        const tagKey = Valid_Tags[lowerInput].key;
        const items = Tianshu._indexByTag.get(tagKey) || [];
        return { type: "tag", title: `[${inputName.toUpperCase()}] 标签图库`, items };
      }

      if (MiaoPluginMBT._SecTagsCache.includes(inputName)) {
        const items = MiaoPluginMBT._MetaCache.filter((item) => item.attributes?.SecTags?.includes(inputName));
        return { type: "tag", title: `[${inputName}] 标签图库`, items };
      }

      const gameMeta = Nomos.MatchGame(inputName);
      if (gameMeta) {
        if (!secInput && (gameMeta.key === "gs" || gameMeta.key === "sr")) {
          const stats = await this.Dashboard(Tianshu._indexByCRE);
          return { type: "dashboard", stats };
        }

        if (gameMeta.pluginPath && !(await Ananke.Audit(gameMeta.pluginPath))) return null;

        const strategy = this.GetStrategy(gameMeta.key);
        const context = await Nomos.getContext();
        const ScanQueue = Nomos.ScanQueue(MiaoPluginMBT.Paths, MiaoPluginMBT.MBTConfig, context);
        const charSet = new Set();

        for (const repo of ScanQueue) {
          if (!(await Ananke.Audit(repo.gitPath))) continue;
          const repoGamePath = path.join(repo.path, gameMeta.dirName);
          try {
            const dirs = await Ananke.readDir(repoGamePath);
            for (const dir of dirs) {
              if (dir.isDirectory()) charSet.add(dir.name);
            }
          } catch {}
        }

        let targetChars = Array.from(charSet);
        let title = `『${gameMeta.name}』全角色`;

        if (secInput && strategy) {
          title = `『${gameMeta.name}』【${secInput}】属性`;
          const filtered = [];
          for (const char of targetChars) {
            const { label } = await strategy.resolveElem(char);
            if (label === secInput) filtered.push(char);
          }
          targetChars = filtered;
        }

        if (targetChars.length === 0) return { type: "empty", msg: `没有找到 ${title} 的角色` };
        return { type: "game_group", title, items: targetChars.sort((a, b) => a.localeCompare(b, "zh-Hans-CN")), gameKey: gameMeta.key };
      }

      const aliasRes = await this.NormalizeName(inputName);
      const primaryName = aliasRes.exists ? aliasRes.mainName : inputName;
      const items = Tianshu._indexByCRE.get(primaryName) || [];

      if (items.length > 0) {
        const storageType = items[0].storagebox_type;
        let gameKey = null;
        for (const [key, meta] of Object.entries(Nomos.Universe)) {
          if (storageType === meta.dirName) {
            gameKey = key;
            break;
          }
        }

        if (gameKey) {
          const meta = Nomos.Universe[gameKey];
          if (meta?.pluginPath && !(await Ananke.Audit(meta.pluginPath))) return null;
        }

        return { type: "character", title: `『${primaryName}』图库详情`, items, primaryName, gameKey };
      }

      return { type: "empty", msg: `图库里没有找到『${inputName}』` };
    }
  }

  return Tianshu;
}

export default { Tianshu, Parse_Stats_Cache };