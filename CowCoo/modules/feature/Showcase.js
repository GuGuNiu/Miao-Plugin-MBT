import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile as readFileAsync, stat, statfs } from "node:fs/promises";
import { Resolve_Hades } from "../infra/Hades.js";
import { Unseal_Text } from "../infra/Calypso.js";
import { Eigisu_Type } from "../argus/Eigisu.js";
import { Build_Proof_Capabilities } from "../argus/Proof.js";

const Vis_Supported_Exts = new Set([".jpg", ".png", ".jpeg", ".webp", ".bmp"]);
const Exec_File = promisify(execFile);
const Mode2_Blocked_Msg = "咕咕牛当前是以非面板图库主导的运行模式，没有面板图库。需要面板图库的话，发 #下载咕咕牛 完整下载就行。";

const Network_Probe_Sources = [
  { url: Unseal_Text(["jSrn4p04gfXqE5A7", "SW9DCoaXg7HzMbMt", "QYgh1APWshZzopDr"]), ip: "query", country: "country", code: "countryCode", region: "regionName", city: "city", zh: true },
  { url: Unseal_Text(["jSqJ45IPoeu5", "SILDOKkxhYvg", "v3sh9vde4w"]), ip: "ip", country: "country", code: "country_code", region: "region", city: "city" },
  { url: Unseal_Text(["jSqdvPKz80Y", "rQnI38dX3AF", "yu57ZwNi1b"]), ip: "ip", country: "country_name", code: "country_code", region: "region", city: "city" },
  { url: Unseal_Text(["jSq3mDWQaXN_xhQT1", "j_EwCPjuQUlXEouhQ", "uHYobBhaHjzbxxQA"]), ip: "ipAddress", country: "countryName", code: "countryCode", region: "regionName", city: "cityName" }
];

const Network_Fallback = () => ({
  proxyDetected: false,
  proxySoftware: "",
  proxyEndpoint: "",
  direct: { country: "未知", ipv4Masked: "未获取", ipv6Masked: "未分配" },
  proxy: { country: "未知", ipv4Masked: "未获取", ipv6Masked: "未分配" }
});

const Network_Mask_Ip = (ip) => {
  const text = String(ip ?? "").trim();
  if (!text || text === "N/A") return "";
  if (net.isIPv4(text)) return text.replace(/^(\d{1,3})\.\d{1,3}\.\d{1,3}\.(\d{1,3})$/, "$1.***.***.$2");
  if (net.isIPv6(text)) {
    const mapped = text.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
    if (mapped) return Network_Mask_Ip(mapped[1]);
    const parts = text.split(":").filter(Boolean);
    if (parts.length === 0) return "";
    const first = parts[0];
    const last = String(parts[parts.length - 1] || "").slice(-4);
    return `${first}:***:***:**${last}`;
  }
  return "";
};

const Network_Region_Names = (() => {
  try {
    return new Intl.DisplayNames(["zh-CN"], { type: "region" });
  } catch {
    return null;
  }
})();

const Network_Localize_Country = (code, fallback) => {
  const cc = String(code ?? "").trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(cc) && Network_Region_Names) {
    try {
      const name = Network_Region_Names.of(cc);
      if (name && name !== cc) return name;
    } catch {}
  }
  return String(fallback ?? "").trim();
};

const Network_Parse_Geo = (data, src) => {
  const ip = String(data?.[src.ip] ?? "").trim();
  if (!ip) return null;
  const country = Network_Localize_Country(data?.[src.code], data?.[src.country]);
  const region = String(data?.[src.region] ?? "").trim();
  const city = String(data?.[src.city] ?? "").trim();
  const hasCjk = /[\u4e00-\u9fa5]/.test(`${country}${region}${city}`);
  const place = [country, region && region !== country ? region : city].filter(Boolean).join(" · ");
  return { ip, country: place || "未知", hasCjk };
};

const Network_Probe_Geo = async (requestFn, proxy = null, timeout = 2500) => {
  if (typeof requestFn !== "function") return null;
  const base = { timeout, method: "GET", skipUAPool: true, skipGate: true, singleFlight: false };
  const opts = proxy
    ? { ...base, proxy: { scheme: proxy.scheme || "http", host: proxy.host, port: proxy.port }, forceProxy: true }
    : { ...base, skipRoute: true, skipSense: true, skipProxy: true };
  const probe = async (src) => {
    const res = await requestFn(src.url, opts);
    if (!res?.success || res.status !== 200) throw new Error("bad response");
    const parsed = Network_Parse_Geo(JSON.parse(String(res.body ?? "")), src);
    if (!parsed) throw new Error("no ip");
    return parsed;
  };
  const zhSource = Network_Probe_Sources.find((src) => src.zh);
  const zhAttempt = zhSource ? probe(zhSource).catch(() => null) : Promise.resolve(null);
  const racePromise = Promise.any(Network_Probe_Sources.map(probe)).catch(() => null);
  const winner = await racePromise;
  if (!zhSource) return winner;
  const zh = await Promise.race([
    zhAttempt,
    new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), winner ? 800 : 1500);
      timer.unref?.();
    })
  ]);
  if (zh) return zh;
  return winner;
};

const Network_Probe_Ipv6 = async (timeout = 2000) => {
  const sources = [
    { url: "https://v6.ident.me/.json", field: "address" },
    { url: "https://api6.ipify.org?format=json", field: "ip" }
  ];
  const attempts = sources.map(
    (src) =>
      new Promise((resolve, reject) => {
        const lib = src.url.startsWith("https:") ? https : http;
        const req = lib.get(src.url, { family: 6, timeout, headers: { "User-Agent": "curl/7.68.0" } }, (res) => {
          let body = "";
          res.on("data", (chunk) => (body += chunk));
          res.on("end", () => {
            try {
              const ip = JSON.parse(body)?.[src.field];
              if (net.isIPv6(ip)) resolve(ip);
              else reject(new Error("not ipv6"));
            } catch (err) {
              reject(err);
            }
          });
          res.on("error", reject);
        });
        req.on("error", reject);
        req.on("timeout", () => {
          req.destroy(new Error("timeout"));
          reject(new Error("timeout"));
        });
      })
  );
  try {
    return await Promise.any(attempts);
  } catch {
    return "";
  }
};

const Format_Repo_Updated = (timestamp) => {
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || ts <= 0) return "--";
  const date = new Date(ts * 1000);
  if (Number.isNaN(date.getTime())) return "--";
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yy}-${mm}/${dd}`;
};

const Read_Loose_Commit_Time = async (repoPath, sha) => {
  try {
    const objectFile = path.join(repoPath, ".git", "objects", sha.slice(0, 2), sha.slice(2));
    const raw = await readFileAsync(objectFile);
    const text = zlib.inflateSync(raw).toString("utf8");
    const match = text.match(/^committer .* (\d+) [+-]\d{4}$/m);
    return match ? Number(match[1]) || 0 : 0;
  } catch {
    return 0;
  }
};

const Repo_Updated_Cache = new Map();

const Build_Network_View = async (hermes, nyx, Hades) => {
  const view = Network_Fallback();
  const requestFn = typeof hermes?.request === "function" ? hermes.request.bind(hermes) : null;
  if (!requestFn) return view;
  const sysProxy =
    typeof hermes.getSystemProxy === "function"
      ? await Promise.resolve()
          .then(() => hermes.getSystemProxy(Hades))
          .catch(() => null)
      : null;
  const scanned =
    typeof nyx?.scan === "function"
      ? await Promise.resolve()
          .then(() => nyx.scan([], null, { network: { proxy: sysProxy } }, { probeTimeoutMs: 500 }))
          .catch(() => [])
      : [];
  const list = Array.isArray(scanned) ? scanned : [];
  const verified = list.find((item) => item && item.verified === true && item.isDirectMode !== true) || null;
  const sysEntry = sysProxy && (Array.isArray(sysProxy.entries) && sysProxy.entries.length > 0 ? sysProxy.entries[0] : sysProxy.host && sysProxy.port ? sysProxy : null);
  const proxyEntry = verified
    ? { host: verified.host || "127.0.0.1", port: verified.port, scheme: verified.protocol || "http", software: verified.software || "" }
    : sysEntry
      ? { host: sysEntry.host || "127.0.0.1", port: sysEntry.port, scheme: sysEntry.scheme || "http", software: sysEntry.software || "" }
      : null;
  const proxyDetected = Boolean(proxyEntry);
  const proxySoftware = proxyEntry?.software || list.find((item) => item?.software)?.software || "";
  const [directGeo, proxyGeo, ipv6] = await Promise.all([
    Network_Probe_Geo(requestFn, null).catch(() => null),
    proxyDetected ? Network_Probe_Geo(requestFn, proxyEntry).catch(() => null) : Promise.resolve(null),
    Network_Probe_Ipv6().catch(() => "")
  ]);
  return {
    proxyDetected,
    proxySoftware,
    proxyEndpoint: proxyEntry ? `${proxyEntry.host}:${proxyEntry.port}` : "",
    direct: {
      country: directGeo?.country || "未知",
      ipv4Masked: Network_Mask_Ip(directGeo?.ip) || "未获取",
      ipv6Masked: Network_Mask_Ip(ipv6) || "未分配"
    },
    proxy: proxyDetected
      ? {
          country: proxyGeo?.country || "未知",
          ipv4Masked: Network_Mask_Ip(proxyGeo?.ip) || "未获取",
          ipv6Masked: "未分配"
        }
      : { country: "未知", ipv4Masked: "未获取", ipv6Masked: "未分配" }
  };
};

const Resolve_Repo_Updated = async (repoPath, sha) => {
  const target = String(sha ?? "").trim();
  if (!repoPath || !/^[0-9a-f]{7,40}$/i.test(target)) return "--";
  const key = `${repoPath}|${target}`;
  if (Repo_Updated_Cache.has(key)) return Repo_Updated_Cache.get(key);
  let ts = 0;
  try {
    const res = await Exec_File("git", ["log", "-1", "--format=%ct"], { cwd: repoPath, timeout: 4000, windowsHide: true, encoding: "utf8" });
    ts = Number(String(res?.stdout ?? "").trim()) || 0;
  } catch {}
  if (!ts) ts = await Read_Loose_Commit_Time(repoPath, target);
  if (!ts) return "--";
  const formatted = Format_Repo_Updated(ts);
  if (Repo_Updated_Cache.size > 200) Repo_Updated_Cache.clear();
  Repo_Updated_Cache.set(key, formatted);
  return formatted;
};

const Safe_Body_Tag_Set = new Set(["span", "br", "code", "strong", "p", "ul", "li", "h3"]);

const Sanitize_Rich_Html = (rawHtml = "") => {
  const text = String(rawHtml ?? "");
  if (!text) return "";
  return text
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "")
    .replace(/<(\/?)([a-zA-Z0-9-]+)(?:\s+[^>]*)?>/g, (_, slash, tagRaw) => {
      const tag = tagRaw.toLowerCase();
      if (!Safe_Body_Tag_Set.has(tag)) return "";
      if (tag === "br" && !slash) return "<br>";
      return `<${slash ? "/" : ""}${tag}>`;
    });
};

const Format_Commit_Body = (body) => {
  let html = String(body ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
  let inList = false;
  html = html
    .split("\n")
    .map((line) => {
      line = line.trim();
      if (line.startsWith("###")) return `<h3>${line.replace(/###\s*/, "")}</h3>`;
      if (line.startsWith("- ")) {
        const item = `<li>${line.replace(/-\s*/, "")}</li>`;
        if (!inList) {
          inList = true;
          return `<ul>${item}`;
        }
        return item;
      }
      if (inList) {
        inList = false;
        return `</ul><p>${line}</p>`;
      }
      return line ? `<p>${line}</p>` : "";
    })
    .join("");
  if (inList) html += "</ul>";
  return Sanitize_Rich_Html(html);
};

const Format_Token_Count = (value) => {
  const count = Math.max(0, Number(value) || 0);
  if (count >= 1e9) return (count / 1e9).toFixed(2).replace(/\.0+$/, "") + "B";
  if (count >= 1e6) return (count / 1e6).toFixed(2).replace(/\.0+$/, "") + "M";
  if (count >= 1e3) return (count / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
  return String(Math.round(count));
};

const Format_Count_Text = (value) => Math.max(0, Math.round(Number(value) || 0)).toLocaleString("en-US");

const Format_Duration_Text = (ms) => {
  const minutes = Math.floor(Math.max(0, Number(ms) || 0) / 60000);
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return minutes + " 分钟";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return rest > 0 ? hours + " 小时 " + rest + " 分" : hours + " 小时";
  }
  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return restHours > 0 ? days + " 天 " + restHours + " 小时" : days + " 天";
};

const Format_Elapsed_Ms_Text = (ms) => {
  const value = Math.max(0, Number(ms) || 0);
  if (value < 1000) return `${Math.round(value)} ms`;
  if (value < 60000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")} 秒`;
  const totalSeconds = Math.round(value / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds > 0 ? `${minutes} 分 ${seconds} 秒` : `${minutes} 分`;
};

const Format_Day_Text = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
};

const Magpie_Usage_Totals_Of = (source = {}) => ({
  calls: Number(source.calls) || 0,
  errors: Number(source.errors) || 0,
  input_tokens: Number(source.input) || 0,
  output_tokens: Number(source.output) || 0,
  cache_read_tokens: Number(source.cache_read) || 0,
  cache_write_tokens: Number(source.cache_write) || 0,
  reasoning_tokens: Number(source.reasoning) || 0,
  cost: Number(source.cost) || 0
});

const Magpie_Daily_Rows_Of = (payload = {}) => {
  const series = Array.isArray(payload?.series) ? payload.series : [];
  const rows = [];
  const updatedAt = Date.now();
  for (const point of series) {
    const day = Format_Day_Text(point?.time ?? "");
    if (!day) continue;
    rows.push({ day, ...Magpie_Usage_Totals_Of(point), updated_at: updatedAt });
  }
  return rows;
};

const Magpie_Model_Rows_Of = (payload = {}) => {
  const models = Array.isArray(payload?.models) ? payload.models : [];
  const aggregated = new Map();
  const updatedAt = Date.now();
  for (const item of models) {
    const provider = String(item?.provider ?? "").trim();
    const model = String(item?.model ?? "").trim();
    if (!provider && !model) continue;
    const key = provider && model ? provider + "/" + model : provider || model;
    let row = aggregated.get(key);
    if (!row) {
      row = {
        model_key: key,
        provider,
        model,
        display_name: "",
        calls: 0,
        input_tokens: 0,
        output_tokens: 0,
        cache_read_tokens: 0,
        reasoning_tokens: 0,
        cost: 0,
        updated_at: updatedAt
      };
      aggregated.set(key, row);
    }
    row.calls += Number(item?.calls) || 0;
    row.input_tokens += Number(item?.input) || 0;
    row.output_tokens += Number(item?.output) || 0;
    row.cache_read_tokens += Number(item?.cache_read) || 0;
    row.reasoning_tokens += Number(item?.reasoning) || 0;
    row.cost += Number(item?.cost) || 0;
    const shownName = String(item?.name ?? "").trim();
    if (!row.display_name && shownName && shownName !== model) row.display_name = shownName;
  }
  return [...aggregated.values()];
};

const Capability_Title_Map = {
  tria: Unseal_Text(["KY7an4Zd", "pomR7Vs"]),
  tessera: Unseal_Text(["Ko1LhC-9", "1j1_EoE"])
};

const Capability_Subtitle_Map = {
  tria: "页面解算 · 无纯协议通道",
  tessera: ""
};

const Capability_Label_Map = {
  [Eigisu_Type.Ai]: Unseal_Text(["K4z0ZYX4FR", "4ies1BX60"]),
  [Eigisu_Type.Slide]: Eigisu_Type.ZhSlider,
  [Eigisu_Type.Match]: Eigisu_Type.ZhMatch,
  [Eigisu_Type.Winlinze]: Eigisu_Type.ZhWinlinze,
  [Eigisu_Type.Nine]: Eigisu_Type.ZhNine,
  [Eigisu_Type.Word]: Eigisu_Type.ZhWord,
  [Eigisu_Type.Phrase]: Eigisu_Type.ZhPhrase,
  [Eigisu_Type.Icon]: Eigisu_Type.ZhIcon,
  [Eigisu_Type.Generic]: Unseal_Text(["LItaLlwsVr", "B-_dwr_po"]),
  other: Unseal_Text(["LYottYeru", "guBkQDUQY", "-hI6OF6js"])
};

const Capability_Path_Map = {
  triaGap: Unseal_Text(["Wf5dXVL8nFY62_FlwvbmYKWU", "rjiv--bDL6_R7zzl4V9R_tx7", "ULb5g5wafZ6_EnUtxrubnu-2"]),
  triaVision: Unseal_Text(["Wv0GC9pXa2EvAcwr68N8KO", "HMrPfYtKIw6srfSC6mLwTm", "r3vuYeeZe7nf_CVn4mhQ"]),
  protoIdle: Unseal_Text(["W_zgGlDOQAVqnRxys4", "LRhuZZSgT5pdYEa7Fy", "5zc2AzAHJb1zRU4I"]),
  protoGap: Unseal_Text(["XPtTq15Yp5WYcM6OxdEO", "3NjtxpdXeG22z4hNy1b6", "UmebqgLPGNm9McC8EP9o"]),
  protoBoard: Unseal_Text(["XfqsvpCyUXL2GRiX3pfi", "P6RaIQf3TPRj4i4yXkt9", "wdusywMWN9QxX2hnRLPy"]),
  pageVision: Unseal_Text(["XvkokK3k4", "7kNUkHkrc", "_gqD6dmyQ"]),
  tailOff: Unseal_Text(["X_intdhq3N9FMf2hutEx", "D_WnsMyYQJjnH9wuYxJJ", "79RkBS9vfReuqcmv3mA"]),
  none: Unseal_Text(["YMehOPAyM4Lvnevcc", "9JBLU88UjeixqhTdp", "Jvk2PXENKIXO3DA7E"])
};

const Capability_Status_Map = {
  ready: { statusText: "支持", statusClass: "is-ok" },
  vision: { statusText: "需视觉模型", statusClass: "is-mixed" },
  off: { statusText: "开关关闭", statusClass: "is-off" },
  unsupported: { statusText: "不支持", statusClass: "is-err" }
};

export function Build_Decode_Capability(model = {}, options = {}) {
  const { typeStats = [] } = options;
  const statMap = new Map();
  for (const row of Array.isArray(typeStats) ? typeStats : []) {
    const key = String(row?.type || "");
    if (!key) continue;
    const acc = statMap.get(key) || { total: 0, solved: 0, failed: 0 };
    acc.total += Math.max(0, Number(row?.total) || 0);
    acc.solved += Math.max(0, Number(row?.solved) || 0);
    acc.failed += Math.max(0, Number(row?.failed) || 0);
    statMap.set(key, acc);
  }
  const sourceGroups = Array.isArray(model?.groups) ? model.groups : [];
  const capabilityGroups = sourceGroups.map((group) => {
    const versionTag = group?.key === "tria" ? 3 : 4;
    return {
      title: Capability_Title_Map[group?.key] || "",
      subtitle: Capability_Subtitle_Map[group?.key] || "",
      rows: (Array.isArray(group?.items) ? group.items : []).map((item) => {
        const statusView = Capability_Status_Map[item?.status] || Capability_Status_Map.unsupported;
        const keys = Array.isArray(item?.types)
          ? item.types.map((type) => `${versionTag}:${type}`)
          : [`${versionTag}:${String(item?.type || "")}`];
        let statTotal = 0;
        let statSolved = 0;
        let statFailed = 0;
        for (const key of keys) {
          const stat = statMap.get(key);
          if (!stat) continue;
          statTotal += stat.total;
          statSolved += stat.solved;
          statFailed += stat.failed;
        }
        const hasStat = statTotal > 0;
        const solvedPct = hasStat ? Math.round((statSolved / statTotal) * 100) : 0;
        const failedPct = hasStat ? 100 - solvedPct : 0;
        const rateText = hasStat ? `${(Math.round((statSolved / statTotal) * 1000) / 10).toFixed(1)}%` : "--";
        const totalText = Math.max(0, Math.round(statTotal)).toLocaleString("en-US");
        return {
          typeLabel: Capability_Label_Map[item?.type] || "",
          statusText: statusView.statusText,
          statusClass: statusView.statusClass,
          methodText: Capability_Path_Map[item?.path] || Capability_Path_Map.none,
          hasStat,
          solvedPct,
          failedPct,
          statMetaText: hasStat ? `${totalText} 次 · ${rateText}` : "暂无分项记录"
        };
      })
    };
  });
  return { capabilityGroups };
}

export function Showcase(ctx = {}) {
  const {
    MiaoPluginMBT,
    Nomos,
    Ananke,
    Pheme,
    Morpheus,
    Cerberus,
    MBTAdapterEnv,
    MBTPagination,
    DFC,
    PFL,
    Valid_Tags,
    Commit_Prefix_Map = {},
    Commit_Game_Prefixes = [],
    Img_Re,
    Repo1,
    Repo2,
    Repo3,
    Repo4,
    common,
    getCreTargets,
    toPosix,
    toFileUrl,
    toBase64Url,
    HotModule = null,
    getPanelApi = null,
    getExtensionCount = null,
    Hermes = null,
    getNyx = null,
    getArgus = null,
    CowStore = null
  } = ctx;
  const docHubOf = () => (typeof ctx.getDocHub === "function" ? ctx.getDocHub() : null) ?? null;
  const panelOf = () => (typeof ctx.getPanel === "function" ? ctx.getPanel() : null) ?? null;
  const tianshuOf = () => (typeof ctx.getTianshu === "function" ? ctx.getTianshu() : null) ?? null;
  const creFaceOf = () => (typeof ctx.getCreFace === "function" ? ctx.getCreFace() : null) ?? null;
  const mapTileOf = () => (typeof ctx.getMapTile === "function" ? ctx.getMapTile() : null) ?? null;
  const filterOf = () => (typeof ctx.getFilter === "function" ? ctx.getFilter() : null) ?? null;
  const capsuleOf = () => (typeof ctx.getCapsule === "function" ? ctx.getCapsule() : null) ?? null;
  const nyxOf = () => (typeof getNyx === "function" ? getNyx() : null) ?? null;
  const argusOf = () => (typeof getArgus === "function" ? getArgus() : null) ?? null;

  let magpieFallbackSince = 0;
  let magpieLastSyncAt = 0;

  const Build_Magpie_View = async (runtime, status, store) => {
    const linked = Boolean(status?.usable);
    const port = Number(status?.port) || 0;
    const modelCount = Number(status?.modelCount) || 0;
    const dayText = Format_Day_Text(Date.now());
    const fromDate = new Date();
    fromDate.setHours(0, 0, 0, 0);
    fromDate.setDate(fromDate.getDate() - 6);
    const fromDay = Format_Day_Text(fromDate);
    const storeReady = Boolean(
      store &&
        typeof store.Mg_Usage_Upsert === "function" &&
        typeof store.Mg_Usage_Daily_List === "function" &&
        typeof store.Mg_Model_Replace === "function" &&
        typeof store.Mg_Model_Top === "function"
    );
    let connectedSince = 0;
    if (linked) {
      if (storeReady && typeof store.Meta_Get === "function") {
        const storedText = await Promise.resolve()
          .then(() => store.Meta_Get("magpie", "connected_since"))
          .catch(() => "");
        const storedAt = Number(storedText) || 0;
        connectedSince = storedAt > 0 && storedAt <= Date.now() ? storedAt : Date.now();
        if (connectedSince !== storedAt && typeof store.Meta_Set === "function") {
          await Promise.resolve()
            .then(() => store.Meta_Set("magpie", "connected_since", String(connectedSince)))
            .catch(() => false);
        }
      } else {
        if (!magpieFallbackSince) magpieFallbackSince = Date.now();
        connectedSince = magpieFallbackSince;
      }
    } else {
      magpieFallbackSince = 0;
      if (storeReady && typeof store.Meta_Get === "function" && typeof store.Meta_Set === "function") {
        const storedText = await Promise.resolve()
          .then(() => store.Meta_Get("magpie", "connected_since"))
          .catch(() => "");
        if (String(storedText ?? "").trim()) {
          await Promise.resolve()
            .then(() => store.Meta_Set("magpie", "connected_since", ""))
            .catch(() => false);
        }
      }
    }
    const connectedText = linked ? Format_Duration_Text(Date.now() - connectedSince) : "--";
    let liveDailyRows = [];
    let liveModelRows = [];
    if (linked && runtime && typeof runtime.usage === "function") {
      const due = Date.now() - magpieLastSyncAt >= 30000;
      if (due) {
        const [todayRaw, weekRaw] = await Promise.all([
          Promise.resolve()
            .then(() => runtime.usage("today"))
            .catch(() => null),
          Promise.resolve()
            .then(() => runtime.usage("7d"))
            .catch(() => null)
        ]);
        if (todayRaw || weekRaw) {
          const rowMap = new Map();
          for (const row of Magpie_Daily_Rows_Of(weekRaw ?? {})) rowMap.set(row.day, row);
          if (todayRaw) rowMap.set(dayText, { day: dayText, ...Magpie_Usage_Totals_Of(todayRaw), updated_at: Date.now() });
          liveDailyRows = [...rowMap.values()].filter((row) => row.day >= fromDay && row.day <= dayText);
          liveModelRows = Magpie_Model_Rows_Of(weekRaw ?? todayRaw ?? {});
          if (storeReady) {
            const dailySaved = await Promise.resolve()
              .then(() => store.Mg_Usage_Upsert(liveDailyRows))
              .catch(() => false);
            await Promise.resolve()
              .then(() => store.Mg_Model_Replace(liveModelRows))
              .catch(() => false);
            if (dailySaved) magpieLastSyncAt = Date.now();
          } else {
            magpieLastSyncAt = Date.now();
          }
        }
      }
    }
    let dailyRows = [];
    let modelRows = [];
    if (storeReady) {
      dailyRows = await Promise.resolve()
        .then(() => store.Mg_Usage_Daily_List(fromDay, dayText))
        .catch(() => []);
      modelRows = await Promise.resolve()
        .then(() => store.Mg_Model_Top(3))
        .catch(() => []);
    }
    if (!dailyRows.length && liveDailyRows.length) dailyRows = liveDailyRows;
    if (!modelRows.length && liveModelRows.length) {
      modelRows = liveModelRows
        .filter((row) => String(row.display_name ?? "").trim())
        .slice()
        .sort(
          (a, b) =>
            (Number(b.calls) || 0) - (Number(a.calls) || 0) ||
            Number(b.input_tokens) + Number(b.output_tokens) - (Number(a.input_tokens) + Number(a.output_tokens))
        )
        .slice(0, 3);
    }
    const sortedRows = dailyRows.slice().sort((a, b) => String(a.day).localeCompare(String(b.day)));
    const todayRow = sortedRows.find((row) => row.day === dayText) || null;
    const hasUsage = Boolean(todayRow);
    const dayTokens = (row) => (Number(row?.input_tokens) || 0) + (Number(row?.output_tokens) || 0);
    const weekCalls = sortedRows.reduce((sum, row) => sum + (Number(row.calls) || 0), 0);
    const weekTokens = sortedRows.reduce((sum, row) => sum + dayTokens(row), 0);
    const weekCacheRead = sortedRows.reduce((sum, row) => sum + (Number(row.cache_read_tokens) || 0), 0);
    const weekCost = sortedRows.reduce((sum, row) => sum + (Number(row.cost) || 0), 0);
    const maxDayTokens = Math.max(1, ...sortedRows.map(dayTokens));
    const bars = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - offset);
      const day = Format_Day_Text(date);
      const row = sortedRows.find((item) => item.day === day) || null;
      const tokens = dayTokens(row);
      bars.push({
        label: day.slice(5).replace("-", "/"),
        tokensText: Format_Token_Count(tokens),
        heightPct: tokens > 0 ? Math.max(10, Math.round((tokens / maxDayTokens) * 100)) : 4,
        isToday: day === dayText
      });
    }
    const namedModels = modelRows.filter((row) => String(row.display_name ?? "").trim()).slice(0, 3);
    const maxModelCalls = Math.max(1, ...namedModels.map((row) => Number(row.calls) || 0));
    const topModels = namedModels.map((row, index) => ({
      rank: String(index + 1).padStart(2, "0"),
      name: String(row.display_name ?? "").trim(),
      callsText: Format_Count_Text(row.calls),
      tokensText: Format_Token_Count(dayTokens(row)),
      barPct: Math.max(8, Math.round(((Number(row.calls) || 0) / maxModelCalls) * 100))
    }));
    const gatewayAddress = status?.address || (port ? `127.0.0.1:${port}` : "");
    const gatewayConfigured = status?.configured === true || Boolean(gatewayAddress);
    return {
      linked,
      stateClass: linked ? "is-ready" : gatewayConfigured ? "is-warn" : "is-err",
      stateText: linked ? "已连接" : gatewayConfigured ? "未连接" : "未配置",
      headerText: linked ? "已连接 · " + (gatewayAddress || "端口 " + port) : gatewayConfigured ? "未连接 · " + gatewayAddress : "未配置网关",
      port,
      modelCount,
      connectedText,
      hasUsage,
      today: {
        callsText: hasUsage ? Format_Count_Text(todayRow.calls) : "--",
        tokensText: hasUsage ? Format_Token_Count(dayTokens(todayRow)) : "--",
        inputText: hasUsage ? Format_Token_Count(todayRow.input_tokens) : "--",
        outputText: hasUsage ? Format_Token_Count(todayRow.output_tokens) : "--",
        cacheReadText: hasUsage ? Format_Token_Count(todayRow.cache_read_tokens) : "--",
        costText: hasUsage ? "$" + (Number(todayRow.cost) || 0).toFixed(2) : "--"
      },
      week: {
        callsText: Format_Count_Text(weekCalls),
        tokensText: Format_Token_Count(weekTokens),
        cacheReadText: Format_Token_Count(weekCacheRead),
        costText: "$" + weekCost.toFixed(2)
      },
      bars,
      hasWeek: sortedRows.length > 0,
      topModels
    };
  };

  const Build_Title_Prefix = async (data) => {
    if (data.type !== "character" || data.gameKey !== "zzz") return null;
    const titleFaceUrl = await creFaceOf()?.FindZZZIcon?.(data.primaryName);
    if (!titleFaceUrl) return null;
    if (titleFaceUrl.startsWith("http://") || titleFaceUrl.startsWith("https://") || titleFaceUrl.startsWith("base64://")) {
      return segment.image(titleFaceUrl);
    }
    try {
      const titlePath = titleFaceUrl.replace(/^file:\/\//, "");
      return segment.image(toBase64Url(fs.readFileSync(titlePath)));
    } catch {
      return segment.image(titleFaceUrl);
    }
  };

  const Build_Forward_Item = async (item, indexGlobal, isCharacter, Hades) => {
    const relativePath = toPosix(item.path);
    const fileName = path.basename(relativePath);
    const absolutePath = await MiaoPluginMBT.FsQuery(relativePath);
    const msgNode = [];
    if (absolutePath) {
      const imgSeg = MiaoPluginMBT.ToImgSeg(absolutePath, { audit: true, fallbackText: `[图片无法加载: ${fileName}]` });
      if (imgSeg) msgNode.push(imgSeg);
    } else {
      msgNode.push(`[图片文件丢失: ${fileName}]`);
    }

    if (!isCharacter) {
      msgNode.push(`${item.CREName} - ${fileName}`);
      return msgNode;
    }

    const lines = [`${indexGlobal}. ${fileName}`];
    const tags = [];
    if (item.attributes?.rated === "r18") tags.push("R18");
    if (item.attributes?.rated === "p18") tags.push("P18");
    const other = item.attributes?.other || [];
    if (other.includes("LLMCanvas")) tags.push("Ai");
    if (other.includes("Egg")) tags.push("彩蛋");
    if (tags.length > 0) lines.push(`Tag：${tags.join(" / ")}`);

    if (absolutePath) {
      const stats = await Ananke.stat(absolutePath);
      if (stats) lines.push(`占用：${await Ananke.measure(stats.size, true)}`);
    }

    const constraints = [];
    const isUserBanned = MiaoPluginMBT._userBanSet.has(relativePath);
    const isPurified = await MiaoPluginMBT.QueryBanState(relativePath, Hades);
    if (isUserBanned) constraints.push("❌封禁");
    if (isPurified && !isUserBanned) constraints.push("🌱净化");
    if (constraints.length > 0) lines.push(`约束:  ${constraints.join("     ")}`);

    msgNode.push(lines.join("\n"));
    return msgNode;
  };

  const Paginate_Forward = async (e, data) => {
    const isTag = data.type === "tag";
    const isChar = data.type === "character";
    if (!isTag && !isChar) return true;

    const Hades = Resolve_Hades(ctx, e?.logger);
    const cerberus = Cerberus.getInstance();
    const items = Array.isArray(data.items) ? data.items : [];
    const subjectName = isTag ? data.title : data.primaryName;
    if (items.length === 0) return Pheme.emptyResult(e, data.type, subjectName);

    const isOneBot = MBTAdapterEnv.isOneBotFamily(e);
    const itemsPerBatch = isOneBot ? 8 : 28;
    const sleepInterval = isOneBot ? 2000 : 1000;
    const itemCount = items.length;
    const pageCount = Math.ceil(itemCount / itemsPerBatch);

    const waitMsg = isTag
      ? pageCount > 1
        ? `${data.title} (共 ${itemCount} 张)，将分 ${pageCount} 批发送，请稍候...`
        : `收到！正在查找 ${data.title} 的图片，共 ${itemCount} 张...`
      : pageCount > 1
        ? `正在为『${data.primaryName}』整理 ${itemCount} 张图片，将分 ${pageCount} 批发送，请稍候...`
        : `正在为『${data.primaryName}』整理 ${itemCount} 张图片...`;
    await Pheme.wait(e, waitMsg);

    const titleSeg = isChar ? await Build_Title_Prefix(data) : null;

    for (let batchNum = 1; batchNum <= pageCount; batchNum++) {
      await cerberus.breath(batchNum);
      const startIndex = (batchNum - 1) * itemsPerBatch;
      const activeBatch = items.slice(startIndex, startIndex + itemsPerBatch);
      const rangeText = `${startIndex + 1}-${Math.min(startIndex + activeBatch.length, itemCount)} / ${itemCount} 张`;
      const contSuffix = batchNum === 1 ? "" : "(续)";
      const firstNodeText = isTag ? `${data.title}${contSuffix} (${rangeText})` : `查看『${data.primaryName}』${contSuffix} (${rangeText})`;
      const forwardTitle = isTag
        ? `${data.title} (${batchNum}/${pageCount})`
        : titleSeg
          ? [titleSeg, ` [${data.primaryName}] 图库详情 (${batchNum}/${pageCount})`]
          : `[${data.primaryName}] 图库详情 (${batchNum}/${pageCount})`;

      const forwardList = [firstNodeText];
      for (let i = 0; i < activeBatch.length; i++) {
        forwardList.push(await Build_Forward_Item(activeBatch[i], startIndex + i + 1, isChar, Hades));
      }

      if (forwardList.length > 1) {
        const ok = await Pheme.forward(e, forwardList, forwardTitle);
        if (!ok) {
          Hades.W(`第 ${batchNum}/${pageCount} 批合并转发发送失败`);
          await Pheme.send(e, `第 ${batchNum}/${pageCount} 批没发出去，可以再发一次指令重看。`).catch(() => {});
        }
        await common.sleep(sleepInterval);
      }
    }
    return true;
  };

  const Render_Dashboard = async (e, stats) => {
    const Hades = Resolve_Hades(ctx, e?.logger);
    const imgBuffer = await Morpheus.shot("Search", {
      tplName: "tools/search_helper.html",
      data: {
        gameData: stats,
        tags: Object.keys(Valid_Tags).sort(),
        secTags: MiaoPluginMBT._SecTagsCache,
        RenderWidth: 556
      },
      logger: Hades,
      width: 556,
      pageBoundingRect: { selector: "body" },
      Transparent_Background: true
    });
    if (imgBuffer) await Pheme.img(e, imgBuffer, "查询面板图片发送失败，已切换文本模式。", Hades);
    else await Pheme.genFail(e, "search");
    return true;
  };

  const Trigger_Map_Gen = async (e, logger) => {
    const Hades = Resolve_Hades(ctx, logger);
    const mapTile = mapTileOf();
    const tasks = [
      { key: "gs", width: 1412 },
      { key: "sr", width: 1460 },
      { key: "zzz", width: 1060, optional: true },
      { key: "waves", width: 1012, optional: true }
    ];
    const generatedImgs = [];

    for (const task of tasks) {
      if (task.optional) {
        const targetPluginPath = task.key === "zzz" ? MiaoPluginMBT.Paths.ZZZPluginPath : MiaoPluginMBT.Paths.WavesPluginPath;
        if (!targetPluginPath || !(await Ananke.Audit(targetPluginPath))) continue;
      }
      const imgBuffer = await mapTile?.render?.(task.key, task.width, Hades);
      if (imgBuffer) {
        generatedImgs.push(MiaoPluginMBT.ToImgSeg(imgBuffer));
        if (generatedImgs.length < tasks.length) await common.sleep(300);
      }
    }

    if (generatedImgs.length > 0) {
      if (generatedImgs.length === 1) {
        await Pheme.send(e, generatedImgs[0]);
      } else {
        try {
          await Pheme.forward(e, generatedImgs, "咕咕牛图库地图总览");
          await common.sleep(1500);
        } catch {
          for (const img of generatedImgs) {
            await Pheme.send(e, img);
            await common.sleep(500);
          }
        }
      }
    }
  };

  const Build_Decode_View = async () => {
    const argus = argusOf();
    const stats = typeof argus?.Stats_View === "function"
      ? await Promise.resolve()
          .then(() => argus.Stats_View({ days: 7 }))
          .catch(() => null)
      : null;
    const hasStats = Boolean(stats);
    const config = MiaoPluginMBT?.MBTConfig || {};
    const argusSolveOn = Boolean(config.Argus_Solve_Enabled === true || DFC?.Argus_Solve_Enabled === true);
    const total = Math.max(0, Number(stats?.total) || 0);
    const solved = Math.max(0, Number(stats?.solved) || 0);
    const failed = Math.max(0, Number(stats?.failed) || 0);
    const today = Math.max(0, Number(stats?.today) || 0);
    const todayFailed = Math.max(0, Number(stats?.todayFailed) || 0);
    const todaySolved = Math.max(0, Number(stats?.todaySolved) || Math.max(0, today - todayFailed));
    const msSum = Math.max(0, Number(stats?.msSum) || 0);
    const msCount = Math.max(0, Number(stats?.msCount) || 0);
    const todayText = Format_Day_Text(Date.now());
    const dailyMap = new Map((Array.isArray(stats?.daily) ? stats.daily : []).map((row) => [String(row?.day ?? ""), row]));
    const bars = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - offset);
      const day = Format_Day_Text(date);
      const row = dailyMap.get(day) || null;
      const dayTotal = Math.max(0, Number(row?.total) || 0);
      const daySolved = Math.max(0, Number(row?.solved) || 0);
      const dayFailed = Math.max(0, Number(row?.failed) || Math.max(0, dayTotal - daySolved));
      bars.push({
        day,
        label: day.slice(5).replace("-", "/"),
        total: dayTotal,
        solved: daySolved,
        failed: dayFailed,
        isToday: day === todayText
      });
    }
    const maxDay = Math.max(1, ...bars.map((bar) => bar.total));
    const hasUsage = hasStats && (total > 0 || bars.some((bar) => bar.total > 0));
    const Count_Text_Of = (value) => (hasStats ? Format_Count_Text(value) : "--");
    const successRateNum = hasStats && total > 0 ? Math.round((solved / total) * 1000) / 10 : 0;
    const failRateNum = hasStats && total > 0 ? Math.max(0, Math.round((100 - successRateNum) * 10) / 10) : 0;
    const successRateText = hasStats && total > 0 ? `${successRateNum.toFixed(1)}%` : "--";
    const avgMsText = hasStats && msCount > 0 ? Format_Elapsed_Ms_Text(msSum / msCount) : "--";
    const memoryOnly = Boolean(stats?.memoryOnly);
    const capabilityModel = typeof argus?.Capabilities === "function"
      ? argus.Capabilities()
      : Build_Proof_Capabilities({ visionLongTail: config.Argus_Vision_LongTail_Enabled === true });
    const capStats = typeof argus?.Stats_View === "function"
      ? await Promise.resolve()
          .then(() => argus.Stats_View({ days: 30 }))
          .catch(() => stats)
      : stats;
    const capabilityView = Build_Decode_Capability(capabilityModel, { typeStats: Array.isArray(capStats?.types) ? capStats.types : [] });
    const ringCircumference = 138.2;
    const ringDashOffset = hasStats && total > 0
      ? (ringCircumference * (1 - Math.max(0, Math.min(1, successRateNum / 100)))).toFixed(1)
      : ringCircumference.toFixed(1);
    return {
      argusSolveOff: !argusSolveOn,
      argusSolvePillText: `解算器 ${argusSolveOn ? "已开启" : "已关闭"}`,
      argusSolvePillClass: argusSolveOn ? "is-on" : "is-off",
      totalText: Count_Text_Of(total),
      solvedText: Count_Text_Of(solved),
      failedText: Count_Text_Of(failed),
      todayText: Count_Text_Of(today),
      todaySolvedText: Count_Text_Of(todaySolved),
      todayFailedText: Count_Text_Of(todayFailed),
      successRateNum,
      failRateNum,
      hasRateSplit: hasStats && total > 0,
      successRateText,
      ringDashOffset,
      avgMsText,
      memoryOnly,
      memoryTagText: memoryOnly ? "仅本次运行" : "",
      hasUsage,
      ...capabilityView,
      bars: bars.map((bar) => {
        const heightPct = bar.total > 0 ? Math.max(14, Math.round((bar.total / maxDay) * 100)) : 4;
        const solvedPct = bar.total > 0 ? Math.round((bar.solved / bar.total) * 100) : 0;
        const failedPct = bar.total > 0 ? Math.max(0, 100 - solvedPct) : 0;
        return {
          label: bar.label,
          totalText: bar.total > 0 ? Format_Count_Text(bar.total) : "",
          hasData: bar.total > 0,
          heightPct,
          solvedPct,
          failedPct,
          isToday: bar.isToday
        };
      }),
      emptyText: hasStats ? "最近 7 天还没有解算记录" : "暂时读不到解算统计，详情可以看后台日志",
      offNoteText: "解算器已关闭，遇到验证码不会自动处理；发 #咕咕牛设置解算器开启 可以打开。"
    };
  };

  const Build_Decode_Summary = (view) => {
    const lines = [
      "解算统计",
      `解算器：${view.argusSolveOff ? "已关闭" : "已开启"}`,
      `总次数 ${view.totalText} · 成功 ${view.solvedText} · 失败 ${view.failedText} · 今日 ${view.todayText} (败 ${view.todayFailedText})`,
      `成功率 ${view.successRateText} · 平均耗时 ${view.avgMsText}`
    ];
    if (view.memoryOnly) lines.push(view.memoryTagText);
    if (!view.hasUsage) lines.push(view.emptyText);
    return lines.join("\n");
  };

  const CheckStatus = async (e, rawLogger) => {
    const repo1Exists = await MiaoPluginMBT.ICI();
    if (!repo1Exists) return Pheme.noRepo(e);
    const Hades = Resolve_Hades(ctx, rawLogger);
    const tianshu = tianshuOf();
    const docHub = docHubOf();

    try {
      const context = await Nomos.getContext();
      const activeRepos = Nomos.ScanQueue(MiaoPluginMBT.Paths, MiaoPluginMBT.MBTConfig, context);
      const auditPromises = activeRepos.map((repo) => Ananke.Audit(repo.gitPath).then((exists) => (exists ? { ...repo, exists } : null)));
      const scanRepos = (await Promise.all(auditPromises)).filter(Boolean).map((r) => ({ name: String(r.num), path: r.path, exists: true }));
      const statsCache = await Promise.resolve()
        .then(() => tianshu?.ReadStats?.({ ttlMs: DFC?.Repo_Stats_TTL }))
        .catch(() => null);
      const cachedRepos = statsCache?.stats ?? {};
      const Cached_Git_Size = (name) => {
        const measured = Number(cachedRepos[`git:${name}`]?.size) || 0;
        if (measured > 0) return measured;
        return Number(cachedRepos[name]?.gitSize) || 0;
      };
      const worker = await ctx.loadHarma();
      const repoTasks = scanRepos.map((r) => {
        const statusTask = Promise.resolve()
          .then(() => Nomos.getRepoStatus(r.path))
          .catch(() => ({ sha: "N/A" }));
        return Promise.all([
          tianshu?.ResolveGitNode?.(r.path) ?? "未知",
          statusTask.then((res) => String(res?.sha ?? "N/A").slice(0, 15)),
          statusTask.then((res) => Resolve_Repo_Updated(r.path, res?.sha))
        ]);
      });
      const scanBudgetMs = Math.max(1000, Number(DFC?.Status_Scan_Budget_Ms) || 8000);
      const scanTask = Promise.resolve()
        .then(() => worker.run("SCAN_STATS", scanRepos))
        .then((res) => ({ res }))
        .catch(() => ({ res: null }));
      const scanBounded = Promise.race([
        scanTask,
        new Promise((resolve) => {
          const timer = setTimeout(() => resolve({ res: null }), scanBudgetMs);
          timer.unref?.();
        })
      ]);

      const [scanOutcome, diskStats, robotSizeRaw, installStats, ...repoResults] = await Promise.all([
        scanBounded,
        statfs(MiaoPluginMBT.Paths.YzPath).catch(() => ({ blocks: 0, bsize: 0, bfree: 0 })),
        MiaoPluginMBT.CachedRobotSize(Hades),
        Ananke.stat(MiaoPluginMBT.Paths.MountRepoPath).catch(() => null),
        ...repoTasks
      ]);
      const scanResults = scanOutcome?.res ?? {};

      const Universe = Nomos.Universe;
      const keyDir = {};
      for (const [k, v] of Object.entries(Universe)) keyDir[v.dirName] = k;

      const statsData = {
        meta: { roles: 0, images: 0, games: {}, gameRoles: {} },
        scan: {
          roles: 0,
          images: 0,
          gameImages: {},
          gameRoles: {},
          gameSizes: {},
          gameSizesFormatted: {},
          size: 0,
          gitSize: 0,
          filesSize: 0,
          sizeFormatted: "0 B",
          gitSizeFormatted: "0 B",
          filesSizeFormatted: "0 B"
        },
        repos: {}
      };

      Object.values(Universe).forEach((meta) => {
        const cnName = meta.name;
        statsData.scan.gameImages[cnName] = 0;
        statsData.scan.gameRoles[cnName] = 0;
        statsData.scan.gameSizes[cnName] = 0;
        statsData.scan.gameSizesFormatted[cnName] = "0 B";
      });

      let gitWorkingSize = 0;
      let scanKnownCount = 0;
      let gitKnownCount = 0;
      scanRepos.forEach((repo, index) => {
        const data = scanResults[repo.name] || null;
        const [nodeName, currentSha, lastUpdated] = repoResults[index] || ["未知", "N/A", "--"];
        const scanKnown = Boolean(data?.summary);
        const gitSize = Cached_Git_Size(repo.name);
        if (scanKnown) scanKnownCount++;
        if (gitSize > 0) {
          gitKnownCount++;
          gitWorkingSize += gitSize;
        }

        statsData.repos[repo.name] = {
          name: [Repo1, Repo2, Repo3, Repo4][parseInt(repo.name, 10) - 1],
          nodeName,
          sha: currentSha,
          lastUpdated: lastUpdated || "--",
          exists: true,
          filesSize: scanKnown ? data.summary.filesSize : 0,
          gitSize,
          filesSizeFormatted: "计算中...",
          gitSizeFormatted: "计算中...",
          sizeFormatted: "计算中..."
        };

        if (!scanKnown) return;
        for (const [dirName, gameStats] of Object.entries(data.games || {})) {
          const gameKey = keyDir[dirName];
          if (gameKey) {
            const cnName = Universe[gameKey].name;
            statsData.scan.gameRoles[cnName] += gameStats.roles;
            statsData.scan.gameImages[cnName] += gameStats.images;
            statsData.scan.gameSizes[cnName] += gameStats.size;
            statsData.scan.roles += gameStats.roles;
            statsData.scan.images += gameStats.images;
            statsData.scan.filesSize += gameStats.size;
          }
        }
      });

      const fmtTasks = [];
      for (const cnName of Object.keys(statsData.scan.gameSizes)) {
        fmtTasks.push(Ananke.measure(statsData.scan.gameSizes[cnName], true).then((s) => (statsData.scan.gameSizesFormatted[cnName] = s)));
      }
      for (const repoName of Object.keys(statsData.repos)) {
        const r = statsData.repos[repoName];
        const scanKnown = Boolean(scanResults[repoName]?.summary);
        const gitKnown = Cached_Git_Size(repoName) > 0;
        if (scanKnown) fmtTasks.push(Ananke.measure(r.filesSize, true).then((s) => (r.filesSizeFormatted = s)));
        if (gitKnown) fmtTasks.push(Ananke.measure(r.gitSize, true).then((s) => (r.gitSizeFormatted = s)));
        if (scanKnown && gitKnown) fmtTasks.push(Ananke.measure(r.filesSize + r.gitSize, true).then((s) => (r.sizeFormatted = s)));
      }
      statsData.scan.gitSize = gitWorkingSize;
      statsData.scan.size = statsData.scan.filesSize + gitWorkingSize;
      if (scanKnownCount > 0) fmtTasks.push(Ananke.measure(statsData.scan.filesSize, true).then((s) => (statsData.scan.filesSizeFormatted = s)));
      if (gitKnownCount > 0) {
        fmtTasks.push(Ananke.measure(gitWorkingSize, true).then((s) => (statsData.scan.gitSizeFormatted = s)));
        if (scanKnownCount > 0) fmtTasks.push(Ananke.measure(statsData.scan.size, true).then((s) => (statsData.scan.sizeFormatted = s)));
      }
      const robotSize = robotSizeRaw;
      let robotSizeFormatted = "计算中...";
      if (robotSize > 0) fmtTasks.push(Ananke.measure(robotSize, true).then((s) => (robotSizeFormatted = s)));
      await Promise.all(fmtTasks);

      if (MiaoPluginMBT._MetaCache) {
        statsData.meta.images = MiaoPluginMBT._MetaCache.length;
        const roleSet = new Set();
        const gameRoleSets = {};
        Object.values(Universe).forEach((m) => (gameRoleSets[m.name] = new Set()));
        MiaoPluginMBT._MetaCache.forEach((item) => {
          if (item.CREName) {
            roleSet.add(item.CREName);
            const gameKey = keyDir[item.storagebox_type];
            if (gameKey) {
              const cnName = Universe[gameKey].name;
              statsData.meta.games[cnName] = (statsData.meta.games[cnName] || 0) + 1;
              gameRoleSets[cnName].add(item.CREName);
            }
          }
        });
        statsData.meta.roles = roleSet.size;
        Object.entries(gameRoleSets).forEach(([k, v]) => (statsData.meta.gameRoles[k] = v.size));
      }

      const diskSize = diskStats.blocks * diskStats.bsize;
      const diskFree = diskStats.bfree * diskStats.bsize;
      const diskUsed = diskSize - diskFree;
      let installationTime = "N/A";
      let insDaysText = "";
      if (installStats) {
        installationTime = new Date(installStats.birthtime).toLocaleString("zh-CN", { hour12: false });
        insDaysText = Math.floor((Date.now() - installStats.birthtimeMs) / 86400000).toString();
      }

      const corpusSize = statsData.scan.filesSize;
      const pluginSize = statsData.scan.size;
      const footprint = {};
      for (const [key, meta] of Object.entries(Universe)) {
        const cnName = meta.name;
        footprint[key] = {
          percentage: corpusSize > 0 ? (((statsData.scan.gameSizes[cnName] || 0) / corpusSize) * 100).toFixed(2) : 0,
          size: {
            raw: statsData.scan.gameSizes[cnName] || 0,
            display: statsData.scan.gameSizesFormatted[cnName]
          }
        };
      }
      footprint.HostPlugin = {
        percentage: robotSize > 0 ? ((pluginSize / robotSize) * 100).toFixed(2) : 0,
        sizeFormatted: await Ananke.measure(pluginSize, true)
      };
      footprint.Contents = { raw: corpusSize, display: statsData.scan.filesSizeFormatted };
      footprint.GitCache = { raw: gitWorkingSize, display: statsData.scan.gitSizeFormatted };
      footprint.Occupancy = { raw: pluginSize, display: statsData.scan.sizeFormatted };

      const filterMod = filterOf();
      const hotSnap = HotModule?.snapshot?.() ?? {};
      const panelSnap = panelOf()?.snapshot?.() ?? {};
      const panelApiOn = getPanelApi?.()?.snapshot?.()?.enabled === true;
      const panelMode = panelSnap.mode || Nomos.PanelMode || "M0";
      const panelComposite = panelMode === "M0" ? "M0" : panelApiOn ? `${panelMode}+M0` : panelMode;
      const panelModeTextMap = { M2: "动态注入", M1: "创建副本", M0: "空载运行" };
      const panelModeText = panelModeTextMap[panelMode] ?? "空载运行";

      const Resolve_Module_Card = (key, title, code, readyHint, iconKey) => {
        const entry = hotSnap[key];
        const hmrGen = entry?.gen ?? entry?.moiraiGen ?? 0;
        if (!entry) return { key, title, code, iconKey, hmrGen: 0, stateClass: "is-err", stateText: "未加载", hintText: "请检查" };
        if (entry.restartRequired) return { key, title, code, iconKey, hmrGen, stateClass: "is-warn", stateText: "需重启", hintText: "待重载" };
        if (entry.loaded) return { key, title, code, iconKey, hmrGen, stateClass: "is-ready", stateText: "已加载", hintText: readyHint };
        return { key, title, code, iconKey, hmrGen, stateClass: "is-standby", stateText: "待命", hintText: "按需启用" };
      };

      const panelCard = (() => {
        const entry = hotSnap.panel;
        const hmrGen = entry?.gen ?? entry?.moiraiGen ?? 0;
        if (entry?.restartRequired) return { key: "panel", title: "面板图供给", code: "PANEL", iconKey: "panel", hmrGen, stateClass: "is-warn", stateText: "需重启", hintText: "待重载" };
        if (entry?.loaded || panelSnap.status === "ready") {
          return { key: "panel", title: "面板图供给", code: "PANEL", iconKey: "panel", hmrGen, stateClass: "is-ready", stateText: "已加载", hintText: `${panelComposite} · ${panelModeText}` };
        }
        if (entry) return { key: "panel", title: "面板图供给", code: "PANEL", iconKey: "panel", hmrGen, stateClass: "is-standby", stateText: "待命", hintText: "按需启用" };
        return { key: "panel", title: "面板图供给", code: "PANEL", iconKey: "panel", hmrGen: 0, stateClass: "is-err", stateText: "未加载", hintText: "请检查" };
      })();

      const extEntries = Object.entries(hotSnap).filter(([k]) => k.startsWith("ext:"));
      const extTotal = Math.max(extEntries.length, Number(getExtensionCount?.() ?? 0));
      const extRestart = extEntries.filter(([, v]) => v?.restartRequired).length;
      const extReady = extEntries.filter(([, v]) => v?.loaded && !v?.restartRequired).length;
      const extHmrGen = extEntries.reduce((max, [, v]) => Math.max(max, v?.gen ?? v?.moiraiGen ?? 0), 0);
      const extCard =
        extTotal === 0
          ? { key: "ext", title: "扩展挂载", code: "EXT: 0", iconKey: "ext", hmrGen: 0, stateClass: "is-standby", stateText: "待命", hintText: "待挂载" }
          : extRestart > 0
            ? { key: "ext", title: "扩展挂载", code: `EXT: ${extTotal}`, iconKey: "ext", hmrGen: extHmrGen, stateClass: "is-warn", stateText: `${extRestart} 需重启`, hintText: "待重载" }
            : extReady > 0
              ? { key: "ext", title: "扩展挂载", code: `EXT: ${extTotal}`, iconKey: "ext", hmrGen: extHmrGen, stateClass: "is-ready", stateText: "已挂载", hintText: "已启用" }
              : { key: "ext", title: "扩展挂载", code: `EXT: ${extTotal}`, iconKey: "ext", hmrGen: extHmrGen, stateClass: "is-err", stateText: "未加载", hintText: "请检查" };

      const submodules = [
        panelCard,
        Resolve_Module_Card("gitnotice", "仓库推送", "GITNOTICE", "运行中", "gitnotice"),
        Resolve_Module_Card("aphrodite", "图站鉴赏", "APHRODITE", "运行中", "aphrodite"),
        Resolve_Module_Card("auster", "全球天气", "AUSTER", "运行中", "auster"),
        Resolve_Module_Card("tyche", "大盘交易", "TYCHE", "运行中", "tyche"),
        Resolve_Module_Card("kairos", "基金", "KAIROS", "运行中", "kairos"),
        Resolve_Module_Card("plutus", "数字货币", "PLUTUS", "运行中", "plutus"),
        Resolve_Module_Card("argus", "解码器", "ARGUS", "运行中", "argus"),
        extCard
      ];

      const yunzaiDiskPercentage = diskUsed > 0 ? ((robotSize / diskUsed) * 100).toFixed(2) : "0.00";
      const yunzaiBarWidth = diskUsed > 0 ? Math.min(100, Math.max(2, Number(((robotSize / diskUsed) * 100).toFixed(2)))).toFixed(2) : "0";
      const yunzaiTotalWidth = diskSize > 0 && robotSize > 0 ? Math.min(100, (Math.min(robotSize, diskUsed) / diskSize) * 100).toFixed(2) : "0";
      const otherUsedWidth = diskSize > 0 ? Math.max(0, ((diskUsed - Math.min(robotSize, diskUsed)) / diskSize) * 100).toFixed(2) : "0";

      const mStatus = Morpheus?.status?.() ?? {};
      const backendRaw = String(mStatus.backend || "shotium").toLowerCase();
      const activeBackendLabel = backendRaw === "puppeteer" ? "Puppeteer" : "Shotium";
      const shotiumState = mStatus.shotiumUnavailable
        ? { stateClass: "is-err", stateText: "不可用" }
        : mStatus.shotiumReleaseFailed
          ? { stateClass: "is-warn", stateText: "降级" }
          : mStatus.shotiumAlive
            ? { stateClass: "is-ready", stateText: "在线" }
            : { stateClass: "is-standby", stateText: "待命" };
      const pupState = mStatus.degraded && !mStatus.shotiumReleaseFailed
        ? { stateClass: "is-warn", stateText: "降级" }
        : mStatus.browserAlive
          ? { stateClass: "is-ready", stateText: "在线" }
          : { stateClass: "is-standby", stateText: "待命" };
      const renderEngine = {
        activeBackendLabel,
        shotium: {
          ...shotiumState,
          sinceRelease: Number(mStatus.shotiumSinceRelease ?? 0),
          releaseEvery: Number(mStatus.shotiumReleaseEvery ?? 100),
          releaseCount: Number(mStatus.shotiumReleaseCount ?? 0),
          activeShots: Number(mStatus.shotiumActiveShots ?? 0)
        },
        puppeteer: {
          ...pupState,
          shotCount: Number(mStatus.shotCount ?? 0),
          threshold: Number(mStatus.shotThreshold ?? 200),
          generation: Number(mStatus.generation ?? 0),
          activePages: Number(mStatus.activePages ?? 0)
        }
      };

      const magpieRuntime = MiaoPluginMBT?.MagpieRuntime ?? null;
      let magpieStatus = null;
      try {
        magpieStatus = typeof magpieRuntime?.status === "function" ? magpieRuntime.status() : null;
      } catch {}
      const networkTask = Build_Network_View(Hermes, nyxOf(), Hades);
      const magpie = await Build_Magpie_View(magpieRuntime, magpieStatus, CowStore);

      const viewProps = {
        stats: statsData,
        config: {
          pflLevel: MiaoPluginMBT.MBTConfig.PFL_Ops ?? DFC.PFL_Ops,
          pflDesc: PFL.getDescription(MiaoPluginMBT.MBTConfig.PFL_Ops ?? DFC.PFL_Ops),
          aiStatusText: (MiaoPluginMBT.MBTConfig.Ai ?? true) ? "开启" : "关闭",
          aiEnabled: MiaoPluginMBT.MBTConfig.Ai ?? true,
          easterEggStatusText: (MiaoPluginMBT.MBTConfig.EasterEgg ?? true) ? "开启" : "关闭",
          easterEggEnabled: MiaoPluginMBT.MBTConfig.EasterEgg ?? true,
          layoutStatusText: (MiaoPluginMBT.MBTConfig.layout ?? true) ? "开启" : "关闭",
          layoutEnabled: MiaoPluginMBT.MBTConfig.layout ?? true,
          installationTime,
          insDaysText,
          remoteBansCount: MiaoPluginMBT._remoteBanCount || filterMod?.remoteBanCount || 0,
          activeBans: MiaoPluginMBT._activeBanSet?.size ?? 0,
          userBans: MiaoPluginMBT._userBanSet?.size ?? 0,
          purifiedBans: Math.max(0, (MiaoPluginMBT._activeBanSet?.size ?? 0) - (MiaoPluginMBT._userBanSet?.size ?? 0))
        },
        diskChartData: {
          size: diskSize,
          usedSize: diskUsed,
          freeSize: diskFree,
          sizeFormatted: await Ananke.measure(diskSize, true),
          usedSizeFormatted: await Ananke.measure(diskUsed, true),
          freeSizeFormatted: await Ananke.measure(diskFree, true),
          usedPercentage: diskSize > 0 ? ((diskUsed / diskSize) * 100).toFixed(2) : 0,
          yunzaiWidth: yunzaiTotalWidth,
          otherUsedWidth,
          chartValues: [diskUsed, diskFree]
        },
        Footprint: footprint,
        robotChartData: {
          size: { raw: robotSize, display: robotSizeFormatted },
          sizeFormatted: robotSizeFormatted,
          diskPercentage: yunzaiDiskPercentage,
          diskBarWidth: yunzaiBarWidth
        },
        submodules,
        renderEngine,
        network: await networkTask,
        magpie,
        JSON,
        Date
      };

      const imgBuffer = await Morpheus.shot("Status", {
        tplName: "tools/status.html",
        data: viewProps,
        logger: Hades,
        width: 670,
        pageBoundingRect: { selector: "body" },
        MorpheusSignal: true,
        Transparent_Background: true
      });
      if (imgBuffer) await Pheme.img(e, imgBuffer, "状态面板图片发送失败已文本回执。", Hades);
      else await Pheme.genFail(e, "status");

      await Pheme.quote(e, await MiaoPluginMBT._EngineDigest(Hades));
      await Trigger_Map_Gen(e, Hades);
    } catch (error) {
      await docHub?.report?.(e, "咕咕牛状态或地图", error);
    }
    return true;
  };

  const DecodeStats = async (e, rawLogger) => {
    if (!(await MiaoPluginMBT.ICI())) return Pheme.noRepo(e);
    const Hades = Resolve_Hades(ctx, rawLogger);
    const docHub = docHubOf();

    try {
      const data = await Build_Decode_View();
      const imgBuffer = await Morpheus.shot("DecodeStats", {
        tplName: "tools/decode_stats.html",
        data,
        logger: Hades,
        width: 670,
        pageBoundingRect: { selector: "body" },
        Transparent_Background: true,
        MorpheusSignal: true
      });
      if (imgBuffer) {
        await Pheme.img(e, imgBuffer, "解算统计图片没发出去，可以再发一次 #咕咕牛解算统计。", Hades);
      } else {
        const summary = Build_Decode_Summary(data);
        await Pheme.send(e, `${summary}\n（解算统计图片没生成出来，可以再发一次 #咕咕牛解算统计 试试）`);
      }
    } catch (error) {
      await docHub?.report?.(e, "咕咕牛解算统计", error);
    }
    return true;
  };

  const QueryData = async (e, rawLogger) => {
    if (MiaoPluginMBT?.InstallMode?.() === 2) return Pheme.quote(e, Mode2_Blocked_Msg);
    if (!(await MiaoPluginMBT.ICI())) return Pheme.noRepo(e);
    const Hades = Resolve_Hades(ctx, rawLogger);
    const tianshu = tianshuOf();

    try {
      const msg = e.msg.replace(/^#咕咕牛查看\s*/i, "").trim();
      const data = await tianshu?.Search?.(msg);
      if (!data) return true;
      if (data.type === "dashboard") return Render_Dashboard(e, data.stats);

      if (!(await MiaoPluginMBT.OpsGate(e, "QueryData"))) return true;
      if (data.type === "help") return Pheme.quote(e, "想看哪个角色？格式：#咕咕牛查看 角色名/游戏名/标签，比如 #咕咕牛查看 原神 火");
      if (data.type === "empty") return Pheme.quote(e, data.msg);
      if (data.type === "game_group") {
        await Pheme.wait(e, `收到！将发送 ${data.title} 的 ${data.items.length} 个角色图库...`);
        const cerberus = Cerberus.getInstance();
        for (const charName of data.items) {
          await cerberus.breath(10);
          const charData = await tianshu?.Search?.(charName);
          if (charData && charData.type === "character") await Paginate_Forward(e, charData);
        }
        return true;
      }
      await Paginate_Forward(e, data);
      return true;
    } catch (error) {
      Hades.E(`查看图库异常:`, error);
      await docHubOf()?.report?.(e, "查看图库", error, "", Hades);
      return true;
    }
  };

  const VisSplashes = async (e, rawLogger) => {
    if (MiaoPluginMBT?.InstallMode?.() === 2) return Pheme.quote(e, Mode2_Blocked_Msg);
    const canContinue = await MiaoPluginMBT.OpsGate(e, "VisSplashes");
    if (!canContinue) return true;

    const match = e.msg.match(/^#可视化\s*(.+)$/i);
    if (!match?.[1]) return Pheme.quote(e, "想可视化哪个角色？格式：#可视化 角色名");
    const roleNameInput = match[1].trim();

    let primaryName = "";
    const Hades = Resolve_Hades(ctx, rawLogger);
    const tianshu = tianshuOf();
    const docHub = docHubOf();

    try {
      const aliasResult = await tianshu?.NormalizeName?.(roleNameInput);
      primaryName = aliasResult?.mainName || roleNameInput;

      const panel = panelOf();
      const panelMode = panel?.snapshot?.().mode ?? null;
      let poolImages = [];
      if (panelMode === "M2" && typeof panel?.roleImages === "function") {
        const result = await panel.roleImages(primaryName);
        if (result?.mode === "M2" && Array.isArray(result.items)) poolImages = result.items;
      }

      let roleFolderPath = null;
      for (const targetDir of getCreTargets()) {
        if (!targetDir) continue;
        const potentialPath = path.join(targetDir, primaryName);
        if (await Ananke.Audit(potentialPath)) {
          roleFolderPath = potentialPath;
          break;
        }
      }

      if (!roleFolderPath && poolImages.length === 0) {
        Hades.W(`没有找到角色文件夹: ${primaryName}`);
        return Pheme.emptyResult(e, "role", primaryName);
      }

      let allImgFiles = [];
      if (roleFolderPath) {
        try {
          const entries = await Ananke.readDir(roleFolderPath);
          allImgFiles = entries
            .filter((entry) => entry.isFile() && Vis_Supported_Exts.has(path.extname(entry.name).toLowerCase()))
            .map((entry) => ({ fileName: entry.name, absolute: path.join(roleFolderPath, entry.name) }));
        } catch (readErr) {
          if (poolImages.length === 0) {
            Hades.E(`读取角色文件夹失败: ${roleFolderPath}`, readErr);
            await docHub?.report?.(e, `可视化角色 ${primaryName}`, readErr, "读取角色文件夹失败");
            return true;
          }
        }
      }
      const fileKeys = new Set(allImgFiles.map(item => item.fileName.toLowerCase()));
      for (const item of poolImages) {
        const fileName = String(item?.fileName ?? "");
        const absolute = String(item?.absolute ?? "");
        const key = fileName.toLowerCase();
        if (!absolute || !Vis_Supported_Exts.has(path.extname(fileName).toLowerCase()) || fileKeys.has(key)) continue;
        fileKeys.add(key);
        allImgFiles.push({ fileName, absolute });
      }

      if (allImgFiles.length === 0) {
        Hades.W(`角色文件夹没有可用图片: ${roleFolderPath}`);
        return Pheme.emptyResult(e, "folder", primaryName);
      }

      allImgFiles.sort((a, b) => {
        const numA = parseInt(a.fileName.match(/(\d+)\.\w+$/)?.[1] || "0", 10);
        const numB = parseInt(b.fileName.match(/(\d+)\.\w+$/)?.[1] || "0", 10);
        return numA === numB ? a.fileName.localeCompare(b.fileName) : numA - numB;
      });

      const Page_Size = MBTPagination.getPageSize("Vis");
      const splashCount = allImgFiles.length;
      const pageCount = Math.ceil(splashCount / Page_Size);
      const pageCountNum = pageCount === 1 ? 2 : pageCount;

      const waitMsg = pageCount > 1
        ? `[${primaryName}] 的图片过多 (共 ${splashCount} 张)，将分 ${pageCount} 批生成预览，请注意查收...`
        : `[${primaryName}] 有 ${splashCount} 张面板图，正在生成可视化预览...`;
      await Pheme.wait(e, waitMsg);
      await common.sleep(500);

      const pluginRolePath = toPosix(roleFolderPath ?? allImgFiles[0]?.absolute ?? "").toLowerCase();
      const origins = [
        [toPosix(MiaoPluginMBT.Paths.MiaoPluginPath).toLowerCase(), "Miao-Plugin", "miao"],
        [toPosix(MiaoPluginMBT.Paths.ZZZPluginPath).toLowerCase(), "ZZZ-Plugin", "zzz"],
        [toPosix(MiaoPluginMBT.Paths.WavesPluginPath).toLowerCase(), "Waves-Plugin", "waves"]
      ];
      const matchedOrigin = origins.find(([root]) => pluginRolePath.startsWith(root));
      const originPlugin = matchedOrigin ? matchedOrigin[1] : null;
      const originPluginKey = matchedOrigin ? matchedOrigin[2] : null;

      let folderSizeBytes = 0;
      if (poolImages.length > 0) {
        for (const item of allImgFiles) {
          const stats = await stat(item.absolute).catch(() => null);
          if (stats?.isFile()) folderSizeBytes += Number(stats.size ?? 0);
        }
      } else {
        folderSizeBytes = await Ananke.measure(roleFolderPath);
      }
      const folderSizeFormatted = await Ananke.measure(folderSizeBytes, true);
      const totalDigits = String(splashCount).split("");

      for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
        await MiaoPluginMBT.OpsGate(e, "VisRoleSplashes_Page");
        const startIndex = (pageNum - 1) * Page_Size;
        const currentFiles = allImgFiles.slice(startIndex, startIndex + Page_Size);
        const visCharacterData = currentFiles.map((item, index) => ({
          fileName: item.fileName.replace(/\.\w+$/, ""),
          filePath: toFileUrl(item.absolute),
          originalIndex: startIndex + index,
          isGu: /gu/i.test(item.fileName)
        }));

        const imgBuffer = await Morpheus.shot(`Vis-${primaryName}-P${pageNum}`, {
          tplName: "filter/visualize.html",
          data: {
            CREName: primaryName,
            characterName: primaryName,
            images: visCharacterData,
            batchNum: pageNum,
            pageCount: pageCountNum,
            totalPages: pageCount,
            odometer: totalDigits,
            originPlugin,
            originPluginKey,
            folderSize: folderSizeFormatted,
            panelMode
          },
          logger: Hades,
          navOpts: { waitUntil: "load", timeout: 45000 },
          width: 1044,
          pageBoundingRect: { selector: "body" },
          Transparent_Background: true
        });

        if (imgBuffer) await Pheme.img(e, imgBuffer, "角色可视化图片发送失败已文本回执。", Hades);
        else await Pheme.quote(e, `⛔ 第 ${pageNum}/${pageCount} 部分没生成出来，详情可以看后台日志。`);

        if (pageNum < pageCount) await common.sleep(1000);
      }
    } catch (error) {
      Hades.E(`处理角色 '${roleNameInput}' 时发生顶层错误:`, error);
      await docHub?.report?.(e, `可视化角色 ${roleNameInput}`, error);
    }
    return true;
  };

  const Src_Id = (source) => {
    const keys = Object.keys(source ?? {});
    const i = keys.indexOf("url");
    const v = i >= 0 ? source[keys[i + 1]] : null;
    return v === null || v === undefined || String(v).trim() === "" ? null : String(v);
  };

  const Find_Meta = async (fileName, type = "") => {
    try {
      const cache = await MiaoPluginMBT.ImgMetaAC();
      const target = String(fileName ?? "").toLowerCase();
      if (!Array.isArray(cache) || !target) return null;
      const prefer = { miao: ["gs-character", "sr-character"], zzz: ["zzz-character"], waves: ["waves-character"] }[type] ?? [];
      const matched = cache.filter((item) => path.basename(toPosix(item?.path ?? "")).toLowerCase() === target);
      return matched.find((item) => !prefer.length || prefer.includes(item.storagebox_type)) ?? matched[0] ?? null;
    } catch {
      return null;
    }
  };

  const Src_Line = (meta) => {
    const src = meta?.source;
    if (!src || typeof src !== "object") return null;
    const id = Src_Id(src);
    const url = typeof src.url === "string" ? src.url.trim() : "";
    const lines = [src.platform && `来源: ${src.platform}`, id && `ID: ${id}`, url && `链接: ${url}`].filter(Boolean);
    return lines.length ? lines.join("\n") : null;
  };

  const Preempt = async (e, sourceMsgId, presetKeys = null) => {
    if (MiaoPluginMBT?.InstallMode?.() === 2) return Pheme.quote(e, Mode2_Blocked_Msg);
    const _cfg = MiaoPluginMBT.MBTConfig || {};
    if (!(_cfg.Preempt ?? DFC.Preempt)) return true;
    const keyTemplates = Array.isArray(_cfg.PreemptKeys) && _cfg.PreemptKeys.length > 0 ? _cfg.PreemptKeys : DFC.PreemptKeys;
    const ProbeKeys = Array.isArray(presetKeys) && presetKeys.length > 0 ? presetKeys : keyTemplates.map((tpl) => {
      const key = String(tpl).replaceAll("{msgId}", sourceMsgId);
      const type = key.includes("miao:original-picture:") ? "miao" : key.includes("ZZZ:PANEL:IMAGE:") ? "zzz" : key.includes("waves:originpic:") ? "waves" : "unknown";
      return { key, type };
    });
    for (const { key, type } of ProbeKeys) {
      if (type === "unknown") continue;
      try {
        const dataJson = await redis.get(key);
        if (!dataJson) continue;
        let imgPathEncoded = "";
        if (type === "miao") imgPathEncoded = JSON.parse(dataJson).img || "";
        else if (type === "zzz") imgPathEncoded = dataJson;
        else if (type === "waves") imgPathEncoded = (JSON.parse(dataJson).img || [])[0] || "";
        if (!imgPathEncoded) continue;
        const imgPath = decodeURIComponent(imgPathEncoded);
        const fileName = path.basename(imgPath);
        let absolutePath;
        if (imgPath.startsWith("http")) absolutePath = imgPath;
        else if (type === "miao") absolutePath = path.join(MiaoPluginMBT.Paths.YzPath, "plugins", "miao-plugin", "resources", imgPath);
        else if (type === "zzz") absolutePath = path.join(MiaoPluginMBT.Paths.Target.ZZZCRE, imgPath);
        else if (type === "waves") absolutePath = path.join(MiaoPluginMBT.Paths.Target.WavesCRE, imgPath);
        else continue;
        if (!fileName.toLowerCase().includes("gu")) return false;
        try {
          const CREName = fileName.replace(/Gu\d+\.webp$/i, "");
          const promptText = `输入#咕咕牛查看${CREName}可以看图库全部图片`;
          const imgSegment = MiaoPluginMBT.ToImgSeg(absolutePath);
          const sourceLine = Src_Line(await Find_Meta(fileName, type));
          const forwardList = sourceLine ? [promptText, sourceLine, imgSegment] : [promptText, imgSegment];
          await Pheme.forward(e, forwardList, `原图 - ${fileName}`);
          await common.sleep(300);
          await Pheme.send(e, segment.at(e.user_id), false);
        } catch {
          await Pheme.quote(e, `无法获取原图，请稍后再试。`);
        }
        return true;
      } catch {}
    }
    return false;
  };

  const Read_Rows = async (logger) => {
    try {
      const raw = await Ananke.readFile(path.join(MiaoPluginMBT.Paths.MountRepoPath, "CowCoo", "data", "AssetData.json"), "utf8");
      return raw ? JSON.parse(raw) : [];
    } catch (err) {
      Resolve_Hades(ctx, logger).E(`读取图库索引失败:`, err);
      return [];
    }
  };

  const SnapIndex = async (logger) => {
    const gids = new Set();
    const paths = new Set();
    const hashes = new Set();
    for (const item of await Read_Rows(logger)) {
      if (item?.gid) gids.add(String(item.gid));
      if (item?.path) paths.add(toPosix(item.path).toLowerCase());
      if (item?.attributes?.phash) hashes.add(String(item.attributes.phash));
    }
    return { gids, paths, hashes };
  };

  const Pick_Shots = async (reportResults, preIndex, logger) => {
    if (!preIndex) return [];
    const Hades = Resolve_Hades(ctx, logger);
    const rows = await Read_Rows(Hades);
    const byPath = new Map(rows.map((item) => [toPosix(item?.path ?? "").toLowerCase(), item]));
    const dirNames = Nomos.DirNames;
    const shots = [];
    for (const repo of reportResults ?? []) {
      if (!repo?.repoPath) continue;
      for (const raw of repo.changedFiles ?? []) {
        const rel = toPosix(raw);
        if (!Img_Re.test(rel) || rel === "咕咕牛图库管理器.js" || rel.startsWith("CowCoo/")) continue;
        if (!dirNames.some((d) => rel.startsWith(`${d}/`))) continue;
        const lower = rel.toLowerCase();
        const item = byPath.get(lower);
        const isOld =
          preIndex.paths.has(lower) ||
          (item?.gid ? preIndex.gids.has(String(item.gid)) : false) ||
          (item?.attributes?.phash ? preIndex.hashes.has(String(item.attributes.phash)) : false);
        if (!isOld) shots.push({ rel, abs: path.join(repo.repoPath, rel), item });
      }
    }
    return shots;
  };

  const Send_Shots = async (e, isScheduled, shots, logger) => {
    if (!shots?.length) return false;
    const Hades = Resolve_Hades(ctx, logger);
    const forwardList = [];
    let shotIndex = 0;
    for (const { rel, abs, item } of shots) {
      if (item?.attributes?.isBan === true) continue;
      const fileName = path.basename(rel);
      const imgSeg = MiaoPluginMBT.ToImgSeg(abs, { audit: true, fallbackText: `[图片无法加载: ${fileName}]` });
      if (!imgSeg) continue;
      shotIndex++;
      const textInfoLines = [`${shotIndex}. ${fileName}`];
      if (item?.attributes?.rated === "r18") textInfoLines.push("分级：R18");
      else if (item?.attributes?.rated === "p18") textInfoLines.push("分级：P18");
      const stats = await Ananke.stat(abs);
      if (stats) textInfoLines.push(`体积：${await Ananke.measure(stats.size, true)}`);
      forwardList.push([imgSeg, textInfoLines.join("\n")]);
    }
    if (forwardList.length === 0) return false;
    const shotCount = forwardList.length;
    forwardList.unshift(`咕咕牛本次更新了 ${shotCount} 张面板图，以下是本次的更新内容：`);
    await common.sleep(1500);
    const title = `咕咕牛图库新增 - ${shotCount} 张`;
    if (!isScheduled && e) {
      const ok = await Pheme.forward(e, forwardList, title);
      if (!ok) {
        Hades.W(`面板图合并转发发送失败 (共 ${shotCount} 张)`);
        await Pheme.send(e, "这次的更新面板图没发出去，可以再发一次 #更新咕咕牛。").catch(() => {});
      }
      return ok;
    }
    await MiaoPluginMBT.Oshirase(await common.makeForwardMsg(e, forwardList, title), e, 0, Hades);
    return true;
  };

  const FormatUpdateLogs = async (rawLog) => {
    const tianshu = tianshuOf();
    const creFace = creFaceOf();
    const capsule = capsuleOf();
    const entries = rawLog.split(/(?=\d{2}-\d{2}\s\d{2}:\d{2}\s+\[)/).filter((s) => s.trim());
    const btnFaceUrl = toFileUrl(path.join(MiaoPluginMBT.Paths.OpsPath, "resources", "picture", "null-btn.png"));
    const resolveCharFace = async (gk, name) => {
      if (gk === "gs" || gk === "sr") return (await creFace?.ResolveFace?.(gk, name)) || btnFaceUrl;
      if (gk === "zzz") return (await creFace?.FindZZZIcon?.(name)) || btnFaceUrl;
      if (gk === "waves") return creFace?.ResolveWavesFace?.(name) || btnFaceUrl;
      return btnFaceUrl;
    };

    return Promise.all(
      entries.map(async (entry) => {
        const lines = entry.trim().split("\n");
        const header = lines.shift() || "";
        const subject = lines.shift() || "";
        const body = lines.join("\n").trim();
        const commit = {
          hash: (header.match(/\[([a-f0-9]+)\]/) || [])[1] || "N/A",
          date: (header.match(/^(\d{2}-\d{2}\s\d{2}:\d{2})/) || [])[1] ? `[${RegExp.$1}]` : "",
          commitTitle: subject.trim(),
          descriptionBodyHtml: "",
          isDescription: true,
          displayParts: [],
          groupedDisplayParts: [],
          commitScopeClass: "scope-default"
        };

        let prefixMatched = false;
        for (const gp of Commit_Game_Prefixes) {
          if (gp.pattern.test(subject)) {
            prefixMatched = true;
            commit.isDescription = false;
            commit.commitTitle = subject.replace(gp.pattern, "").trim();
            const names = commit.commitTitle.split(/[/、，,]/).map((n) => n.trim()).filter(Boolean);
            for (const rawName of names) {
              const aliasRes = await tianshu?.NormalizeName?.(rawName, { gameKey: gp.key });
              const displayName = aliasRes?.exists ? aliasRes.mainName : rawName;
              commit.displayParts.push({ type: "character", name: displayName, game: gp.key, imageUrl: await resolveCharFace(gp.key, displayName) });
            }
            break;
          }
        }

        if (!prefixMatched && /^UP[:：]\s*/i.test(subject)) {
          prefixMatched = true;
          commit.isDescription = false;
          commit.commitTitle = subject.replace(/^UP[:：]\s*/i, "").trim();
          const names = commit.commitTitle.split(/[/、，,]/).map((n) => n.trim()).filter(Boolean);
          for (const rawName of names) {
            const aliasRes = await tianshu?.NormalizeName?.(rawName, {});
            if (aliasRes?.exists) {
              commit.displayParts.push({ type: "character", name: aliasRes.mainName, game: aliasRes.gameKey, imageUrl: await resolveCharFace(aliasRes.gameKey, aliasRes.mainName) });
            } else {
              commit.displayParts.push({ type: "character", name: rawName, game: "unknown", imageUrl: btnFaceUrl });
            }
          }
        }

        if (!prefixMatched) {
          let ccMatched = false;
          const ccMatch = subject.match(/^([a-zA-Z\u4e00-\u9fa5]+)(?:\(([^)]+)\))?[:：]\s*(?:\[([^\]]+)\]\s*)?(.+)/);
          if (ccMatch) {
            ccMatched = true;
            const rawPrefix = ccMatch[1].toLowerCase();
            commit.commitPrefix = Commit_Prefix_Map[rawPrefix] || rawPrefix;
            commit.commitScope = ccMatch[2] || ccMatch[3];
            commit.commitTitle = ccMatch[4].trim();
            if (commit.commitScope) {
              const lowerScope = commit.commitScope.toLowerCase();
              commit.commitScopeClass = lowerScope.includes("web") ? "scope-web" : lowerScope.includes("core") ? "scope-core" : "scope-default";
            }
          }
          if (body) commit.descriptionBodyHtml = Format_Commit_Body(body);
          if (!ccMatched && commit.displayParts.length === 0 && commit.commitTitle) {
            const segments = commit.commitTitle.split(/[/、，,\s]+/).map((n) => n.trim()).filter(Boolean);
            if (segments.length > 0) {
              const segResults = [];
              for (const seg of segments) {
                const aliasRes = await tianshu?.NormalizeName?.(seg, {});
                if (aliasRes?.exists) segResults.push({ matched: true, mainName: aliasRes.mainName, gameKey: aliasRes.gameKey });
                else segResults.push({ matched: false, rawName: seg });
              }
              const matchCount = segResults.filter((r) => r.matched).length;
              if (matchCount > 0 && matchCount >= Math.ceil(segments.length * 0.5)) {
                commit.isDescription = false;
                for (const r of segResults) {
                  if (r.matched) commit.displayParts.push({ type: "character", name: r.mainName, game: r.gameKey, imageUrl: await resolveCharFace(r.gameKey, r.mainName) });
                  else commit.displayParts.push({ type: "character", name: r.rawName, game: "unknown", imageUrl: btnFaceUrl });
                }
              }
            }
          }
        }

        if (commit.displayParts.length > 0 && capsule?.group) commit.groupedDisplayParts = capsule.group(commit.displayParts);
        return commit;
      })
    );
  };

  const Resolve_Failed_Repos = (failedRepos = [], reportResults = []) => {
    if (Array.isArray(failedRepos) && failedRepos.length > 0) {
      return failedRepos.filter((item) => item && item.error);
    }
    return (Array.isArray(reportResults) ? reportResults : [])
      .filter((item) => item?.statusClass === "status-fail" && item?.error)
      .map((item) => ({ name: item.name, error: item.error }));
  };

  const Brief_Failure_Reason = (err) => {
    const rawMsg = String(err?.message ?? "").replace(/^命令执行失败\s*\([^)]*\)\s*:\s*[^|\n]*\|\s*/, "").trim();
    const stderrLines = String(err?.stderr ?? "")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.includes("未知Git错误"));
    const picked = stderrLines.find((line) => /^fatal:/i.test(line)) ?? stderrLines[0] ?? rawMsg;
    return (picked || "同步没成功").slice(0, 140);
  };

  const Build_Update_Failure_Report = (failedItems, duration) => {
    const names = failedItems.map((item) => item.name).filter(Boolean);
    const summaryMsg = `${failedItems.length} 个仓库没更新成功：${names.join(" · ")}`;
    const aggregatedErr = new Error(summaryMsg);
    const firstErr = failedItems[0]?.error;
    aggregatedErr.name = firstErr?.name ?? "Error";
    aggregatedErr.stack = firstErr?.stack ?? aggregatedErr.stack;

    const nonNumericCodes = [...new Set(
      failedItems
        .map((item) => item.error?.code)
        .filter((code) => code !== undefined && code !== null && !/^\d+$/.test(String(code)))
        .map((code) => String(code))
    )];
    if (nonNumericCodes.length === 1) aggregatedErr.code = nonNumericCodes[0];

    const perRepoBudget = Math.max(180, Math.floor(1050 / Math.max(1, failedItems.length)));
    const stderrBlocks = failedItems
      .map((item) => {
        const body = String(item.error?.stderr || item.error?.message || "").trim();
        if (!body) return "";
        return `error: [${item.name}]\n${body.slice(0, perRepoBudget)}`;
      })
      .filter(Boolean);
    if (stderrBlocks.length > 0) aggregatedErr.stderr = stderrBlocks.join("\n");

    const stdoutBlocks = failedItems
      .map((item) => {
        const body = String(item.error?.stdout || "").trim();
        if (!body) return "";
        return `error: [${item.name}]\n${body.slice(0, perRepoBudget)}`;
      })
      .filter(Boolean);
    if (stdoutBlocks.length > 0) aggregatedErr.stdout = stdoutBlocks.join("\n");

    const ctxLines = [
      `失败仓库数: ${failedItems.length} 个`,
      `更新耗时: ${duration}s`,
      ...failedItems.map((item) => {
        const codePrefix = item.error?.code !== undefined && item.error?.code !== null ? `退出码 ${item.error.code} · ` : "";
        return `${item.name}: ${codePrefix}${Brief_Failure_Reason(item.error)}`;
      })
    ];
    return { error: aggregatedErr, context: ctxLines.join("\n") };
  };

  const DeliverUpdateReport = async ({ e, isScheduled = false, duration = "0.0", reportResults = [], allSuccess = false, isAnyChanged = false, failedRepos = [], preIndex = null, javaScriptSyncStatus = false, autoReload = false, logger }) => {
    const Hades = Resolve_Hades(ctx, logger);
    const now = new Date();
    const pad2 = (n) => String(n).padStart(2, "0");
    const reportTime = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}   ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

    let summaryText = "更新过程中遇到问题，详情见诊断报告。";
    if (allSuccess) {
      if (isAnyChanged) {
        summaryText = "所有仓库更新检查完成，部分仓库有更新！";
        const newData = await MiaoPluginMBT.ImgMetaAC(true, Hades);
        await MiaoPluginMBT.GenerateList(newData, Hades);
      } else {
        summaryText = "所有仓库更新检查完成，均已是最新版本！";
      }
    }

    const safeResults = Array.isArray(reportResults)
      ? reportResults.map((repo) => ({
          ...repo,
          log: Array.isArray(repo?.log)
            ? repo.log.map((commit) => ({
                ...commit,
                descriptionBodyHtml: commit?.descriptionBodyHtml ? Sanitize_Rich_Html(commit.descriptionBodyHtml) : ""
              }))
            : repo?.log
        }))
      : reportResults;

    const newShots = isAnyChanged && MiaoPluginMBT?.InstallMode?.() !== 2 ? await Pick_Shots(safeResults, preIndex, Hades) : [];
    const viewProps = { duration, results: safeResults, allSuccess, HasAnyChanges: isAnyChanged, reportTime, summaryText };

    let imgBuffer = null;
    const notifyStatus = isScheduled && viewProps.HasAnyChanges;
    const updateRenderFlag = (!isScheduled && e) || notifyStatus;

    if (updateRenderFlag) {
      imgBuffer = await Morpheus.shot("Update", {
        tplName: "sync/update.html",
        data: viewProps,
        logger: Hades,
        width: 804,
        pageBoundingRect: { selector: "body" },
        Transparent_Background: true,
        MorpheusSignal: true
      });
    }

    const failedItems = Resolve_Failed_Repos(failedRepos, reportResults);
    const docHub = docHubOf();
    const Deliver_Aggregated_Error = async (deliverTarget) => {
      if (allSuccess || failedItems.length === 0 || typeof docHub?.report !== "function") return;
      const { error: aggregatedErr, context: aggregatedCtx } = Build_Update_Failure_Report(failedItems, duration);
      const opName = isScheduled ? "定时更新咕咕牛" : "更新咕咕牛";
      try {
        await docHub.report(deliverTarget, opName, aggregatedErr, aggregatedCtx, Hades);
      } catch (reportErr) {
        Hades.E(`发送聚合错误报告失败:`, reportErr);
      }
    };

    if (imgBuffer) {
      const imgSegment = MiaoPluginMBT.ToImgSeg(imgBuffer);
      if (!isScheduled && e) {
        await Pheme.send(e, imgSegment);
        await Send_Shots(e, isScheduled, newShots, Hades);
        if (!allSuccess && failedItems.length > 0) {
          await common.sleep(500);
          await Deliver_Aggregated_Error(e);
        }
      } else if (notifyStatus) {
        await MiaoPluginMBT.Oshirase(imgSegment, e, 0, Hades);
        await Send_Shots(e, isScheduled, newShots, Hades);
        if (!allSuccess && failedItems.length > 0) {
          await common.sleep(1000);
          await Deliver_Aggregated_Error({ reply: async (seg) => await MiaoPluginMBT.Oshirase(seg, null, 0, Hades) });
        }
      }
    } else if (updateRenderFlag) {
      let reliefMsg = `更新检查完成（状态图没生成出来）。\n`;
      reportResults.forEach((res) => {
        reliefMsg += `${res.name}: ${res.statusText}\n`;
      });
      if (e && !isScheduled) {
        await Pheme.send(e, reliefMsg);
        if (!allSuccess && failedItems.length > 0) {
          await common.sleep(500);
          await Deliver_Aggregated_Error(e);
        }
      } else if (notifyStatus) {
        await MiaoPluginMBT.Oshirase(reliefMsg, e, 0, Hades);
        if (!allSuccess && failedItems.length > 0) {
          await common.sleep(1000);
          await Deliver_Aggregated_Error({ reply: async (seg) => await MiaoPluginMBT.Oshirase(seg, null, 0, Hades) });
        }
      }
    } else if (!isScheduled && e && !viewProps.HasAnyChanges && viewProps.allSuccess) {
      await Pheme.quote(e, "更新检查完成，图库已是最新。");
    }

    if (javaScriptSyncStatus) {
      const resMsg = autoReload
        ? `咕咕牛的部分功能更新了，稍后会自动热更新生效；一直没生效的话再重启一次机器人。`
        : `咕咕牛的部分功能更新了，重启一次机器人就能全部生效。`;
      if (!isScheduled && e) await Pheme.quote(e, resMsg).catch((err) => Hades.E("发送重启建议消息失败:", err));
      else if (notifyStatus) await MiaoPluginMBT.Oshirase(resMsg);
    }
  };

  const Magpie_Runtime = () => MiaoPluginMBT?.MagpieRuntime ?? null;
  const Magpie_Time_Text = () => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  };
  const Magpie_Probe_Text = (status) =>
    ({ online: "探测在线", auth_required: "还需要配置密钥", unreachable: "暂时没连上" })[status] || "";
  const Magpie_Config_Error_Text = (code) => {
    const message = {
      store_unavailable: "网关没保存成功，稍后再试。",
      store_failed: "网关没保存成功，稍后再试。",
      default_failed: "网关没设为当前使用，稍后再试。",
      scheme: "网关地址只认 http 或 https，例如 #咕咕牛配置网关192.168.31.6:1229。",
      host: "网关地址里的主机名不对，例如 #咕咕牛配置网关192.168.31.6:1229。",
      port: "网关端口要在 1 到 65535 之间，例如 #咕咕牛配置网关192.168.31.6:1229。",
      unspecified: "不要填 0.0.0.0 这类监听地址，要填实际能连上的地址。"
    }[code];
    return message || "网关地址格式不对，要写成 地址:端口，例如 #咕咕牛配置网关192.168.31.6:1229。";
  };
  const Magpie_Key_Error_Text = (code) => {
    const message = {
      empty: "在指令后面写上密钥，例如 #咕咕牛网关密钥xxxxxxxxxx。",
      length: "密钥长度要控制在 8 到 512 个字符。",
      chars: "密钥里不能有空格或控制字符。",
      no_gateway: "还没有当前网关，先发 #咕咕牛配置网关地址:端口，再配置密钥。",
      gateway_missing: "没找到这个网关，先发 #咕咕牛配置网关地址:端口 添加。",
      secret_unavailable: "密钥文件不可用，这次没有保存。检查密钥文件权限后再试。",
      store_unavailable: "密钥没保存成功，稍后再试。",
      store_failed: "密钥没保存成功，稍后再试。",
      address: "网关地址格式不对，要写成 地址:端口。"
    }[code];
    return message || "密钥没保存成功，稍后再试。";
  };
  const Magpie_Source_Text = (source) =>
    ({ manual: "手动配置", windows_discovery: "Windows 自动发现", legacy: "旧配置迁移" })[source] || "手动配置";
  const Magpie_Status_Text = (status) => ({ online: "在线", auth_required: "需要密钥", unreachable: "连不上" })[status] || "未检查";
  const Magpie_Status_Class = (status) => ({ online: "is-ready", auth_required: "is-warn", unreachable: "is-err" })[status] || "is-idle";
  const Magpie_Key_Class = (item) => {
    if (item.keySet) return item.keyReadable ? "is-ready" : "is-err";
    return item.isLoopback ? "is-muted" : "is-warn";
  };
  const Build_Magpie_List_View = (data) => {
    const gateways = (Array.isArray(data?.gateways) ? data.gateways : []).map((item) => {
      const sourceText = Magpie_Source_Text(item.source);
      const versionText = item.version ? "v" + String(item.version).replace(/^v/i, "") : "";
      const pidText = item.pid ? "PID " + item.pid : "";
      const scopeText = item.isLoopback ? "本机" : "局域网";
      return {
        ...item,
        scopeText,
        sourceText,
        statusText: Magpie_Status_Text(item.lastStatus),
        statusClass: Magpie_Status_Class(item.lastStatus),
        keyStatusText: item.keyStatusText || (item.keySet ? "密钥已配置" : "未配置"),
        keyClass: Magpie_Key_Class(item),
        metaText: [scopeText, sourceText, versionText, pidText].filter(Boolean).join(" · "),
        versionText,
        pidText
      };
    });
    return {
      platformLabel: data?.platformLabel || "Windows",
      countText: String(gateways.length),
      gateways,
      hasGateways: gateways.length > 0,
      defaultAddress: data?.defaultAddress || "",
      commandExample: data?.commandExample || "#咕咕牛配置网关192.168.31.6:1229",
      timeText: Magpie_Time_Text()
    };
  };
  const MagpieConfig = async (e) => {
    if (!e?.isMaster) return Pheme.noPerm(e);
    const runtime = Magpie_Runtime();
    if (!runtime?.configureGateway) return Pheme.quote(e, "网关模块还没准备好，稍后再试。");
    const raw = String(e.msg ?? "").trim();
    const match = raw.match(/^#\s*咕咕牛\s*配置网关(?:\s*(.*?))?\s*$/i);
    const address = String(match?.[1] ?? "").trim();
    if (!address) return Pheme.quote(e, "在指令后面写上网关地址，例如 #咕咕牛配置网关192.168.31.6:1229。");
    const result = await runtime.configureGateway(address);
    if (!result?.ok) return Pheme.quote(e, Magpie_Config_Error_Text(result?.code));
    const addressText = result.gateway?.displayAddress || address;
    const probeText = Magpie_Probe_Text(result.status);
    return Pheme.quote(e, `网关已保存并设为当前使用：${addressText}${probeText ? "，" + probeText : ""}。`);
  };
  const MagpieKey = async (e) => {
    if (!e?.isMaster) return Pheme.noPerm(e);
    const runtime = Magpie_Runtime();
    if (!runtime?.setGatewayKey) return Pheme.quote(e, "网关模块还没准备好，稍后再试。");
    const raw = String(e.msg ?? "").trim();
    const match = raw.match(/^#\s*咕咕牛\s*网关密钥(?:\s*(.*?))?\s*$/i);
    const body = String(match?.[1] ?? "").trim();
    if (!body) return Pheme.quote(e, "在指令后面写上密钥，例如 #咕咕牛网关密钥xxxxxxxxxx；给指定网关配置时写成 #咕咕牛网关密钥192.168.31.6:1229 密钥。");
    const parts = body.split(/\s+/).filter(Boolean);
    if (parts.length > 2) return Pheme.quote(e, "密钥指令最多带一个网关地址，格式：#咕咕牛网关密钥192.168.31.6:1229 密钥。");
    let target = "";
    let key = "";
    if (parts.length === 2) {
      target = parts[0];
      key = parts[1];
      if (!runtime.parseGatewayAddress?.(target)?.ok) return Pheme.quote(e, Magpie_Key_Error_Text("address"));
    } else {
      key = parts[0];
      if (runtime.parseGatewayAddress?.(key)?.ok) return Pheme.quote(e, "这是网关地址，后面还要写密钥，例如 #咕咕牛网关密钥192.168.31.6:1229 密钥。");
    }
    const result = await runtime.setGatewayKey(key, target);
    if (!result?.ok) return Pheme.quote(e, Magpie_Key_Error_Text(result?.code));
    const addressText = result.gateway?.displayAddress || target || "当前网关";
    const probeText = Magpie_Probe_Text(result.status);
    return Pheme.quote(e, `密钥已更新：${addressText}（${result.keyMasked || "••••"}）${probeText ? "，" + probeText : ""}。`);
  };
  const MagpieList = async (e) => {
    const Hades = Resolve_Hades(ctx, e?.logger);
    if (!e?.isMaster) return Pheme.noPerm(e);
    const runtime = Magpie_Runtime();
    if (!runtime?.gatewayList) return Pheme.quote(e, "网关模块还没准备好，稍后再试。");
    const data = await runtime.gatewayList();
    const viewProps = Build_Magpie_List_View(data);
    const imgBuffer = await Morpheus.shot("Magpie-List", {
      tplName: "tools/gateway_list.html",
      data: viewProps,
      logger: Hades,
      width: 640,
      pageBoundingRect: { selector: "body" },
      MorpheusSignal: true,
      Transparent_Background: true
    });
    if (imgBuffer) {
      await Pheme.img(e, imgBuffer, "网关列表图片没发出去，可以再发一次 #咕咕牛网关列表。", Hades);
      return true;
    }
    const lines = viewProps.hasGateways
      ? viewProps.gateways.map((item) => `${item.isDefault ? "【当前】" : ""}${item.displayAddress} · ${item.statusText} · ${item.keyStatusText}${item.keyMasked ? " " + item.keyMasked : ""}`)
      : ["还没有配置网关。", `发送 ${viewProps.commandExample} 添加。`];
    await Pheme.send(e, lines.join("\n"));
    return true;
  };

  const ShowcaseSource = { CheckStatus, DecodeStats, QueryData, VisSplashes, Preempt, SnapIndex, FormatUpdateLogs, DeliverUpdateReport, MagpieConfig, MagpieList, MagpieKey };
  return ShowcaseSource;
}

export default { Showcase };
