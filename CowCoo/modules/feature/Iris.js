import os from "node:os";
import fsPromises from "node:fs/promises";
import path from "node:path";
import { Unseal_List, Unseal_Text } from "../infra/Calypso.js";
import {
  IrisMedia,
  Iris_Max_Send_Bytes,
  Iris_Max_Send_S,
  Iris_Duration_S,
  Iris_File_Prefix,
  Run_Process
} from "./iris/Media.js";

const Iris_Timeout_Ms = 12000;
const Iris_Hedge_Delay_Ms = 300;
const Iris_Scan_Max = 240000;
const Iris_Douyin_Feed_List = Unseal_List([
  ["JIPO1eodsoaQ", "Jw5jiGjCkDkj", "-Hg_FPCr0BU"],
  ["KY6qT-DIZ-X9", "lXdhkNp_L1FL", "yKV2nj6btHE"],
  ["LonDNRpONht", "4vrtReykbYn", "HiRX-Gzw4"]
]);
const Iris_Douyin_Feed_Query = "?aid=1128&version_code=170400&device_platform=android&device_type=Pixel%206&os_version=13&aweme_id=";
const Iris_Link_Pat = /https?:\/\/[^\s"'<>()（）【】「」《》，。！？、]+/i;
const Iris_Bv_Pat = /BV[0-9A-Za-z]{10}/;
const Iris_Av_Pat = /\bav(\d+)\b/i;
const Iris_Aweme_Pat = /(?:video|note|share\/video|share\/note|modal_id=)\/?(\d{15,20})/;
const Iris_Douyin_Digit_Pat = /\d{18,20}/;
const Iris_Kuaishou_Pat = /(?:short-video|fw\/photo|photo|photoId=)[\/=]?([0-9A-Za-z_-]{8,})/i;
const Iris_Douyin_Work_Pat = /(?:video|note|share\/video|share\/note)\/\d{15,20}|modal_id=\d{15,20}/i;
const Iris_Kuaishou_F_Pat = /\/f\/([0-9A-Za-z_-]{8,})/i;
const Iris_Douyin_Short_List = Unseal_List([["M5QdfdgK9N", "tsbyDFg6g"]]);
const Iris_Kuaishou_Short_List = Unseal_List([
  ["OJ_wUjSD", "JyzpAo8h", "-GUwuw"],
  ["PZp7u8r9", "-uO3MBhs", "IvevPt4"]
]);
const Iris_Short_Host_Group = [...Iris_Douyin_Short_List, ...Iris_Kuaishou_Short_List].map((host) => host.replace(/\./g, "\\.")).join("|");
const Iris_Short_Link_Pat = new RegExp(`^https?:\\/\\/(${Iris_Short_Host_Group})\\/([0-9A-Za-z_-]+)`, "i");
const Iris_Bare_Brand_List = Unseal_List([
  ["dNM-31", "JyC2g"],
  ["ed5hhBf", "dpGUW3Q"],
  ["ftmPk9", "ciAuhw"],
  ["gyRcHKmhJs", "D7DEf5xuEs"]
]);
const Iris_Bare_Pat = new RegExp(`(?<![A-Za-z0-9._\\/\\-])((?:[A-Za-z0-9-]+\\.)*(?:${Iris_Bare_Brand_List.join("|")})\\.com[\\/?][^\\s"'<>()（）【】「」《》，。！？、]*)`, "i");
const Iris_Link_Tail_Pat = /[)\]"'】》。，、！？；：.,;:!]+$/;
const Iris_Link_Char_Pat = /[^A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]/;
const Iris_Dy_Domain = Unseal_Text(["QuUpCbU_", "rMoUDCEp"]);
const Iris_Dy_Home_Base = `https://www.${Iris_Dy_Domain}/`;
const Iris_Dy_Detail_Base = Unseal_Text(["iS6spa7BjksiEKkvojde-", "bHlOiRuE-yGBN1qsPvUx0", "nXApuOByDbmhCtpwzrQw"]);
const Iris_Ks_Domain_List = Unseal_List([
  ["R-A8iiI-tv", "vDAkjz1lw"],
  ["TOshSvcqY", "ej-qaNwQx", "89E6k9Ng"],
  ["UfaydFel0", "vMQ0WHBkw"]
]);
const Iris_Bl_Domain_List = Unseal_List([
  ["VvFcdLS0tj", "_jFWgpdjM"],
  ["W_xiFF", "trOf0"],
  ["YMeQFAkwC", "snMqAcQQA"],
  ["ZcJYFdoZ", "BJMIKTc"],
  ["as29tCQg", "9xxROWI"],
  ["b8if6voh", "Dycv1Sg"]
]);
const Iris_Web_Bili_Base = Unseal_Text(["iC8IPicDbVwp2PE", "45AwOD4mYIcBkqH", "HoLgYtFBzEBD0M"]);
const Iris_Web_Dy_Base = Unseal_Text(["jSphcoXsm1vyyn", "3gycinrKuCpc1Q", "cKS_3BiQZ7lJyw"]);
const Iris_Bili_Referer = Unseal_Text(["kjW5NmKfG27v", "jD7FQGAEpMcs", "8GH-DixD101G"]);
const Iris_Bili_View_Base = Unseal_Text(["lzC3QN_RtDijQLF5Gelpyg", "GH3DTeljZiX37lB5v4YTpt", "WSMOJD8nZFrpRyHNQauZ"]);
const Iris_Bili_Spi_Url = Unseal_Text(["nDtz_WcXZjhmtxoWWWzgY8", "dKfSd6wHSWj8SP6Cvq1Mf3", "FTAwvJD81it9qcd3wzhj"]);
const Iris_Bili_Play_Base = Unseal_Text(["oQaa7_2dwrDCQaEPI9WQ", "5P324suUaWUInHHEbO21", "EyEJA-XfAP3mz0GOL_g"]);
const Iris_Ks_Route_Bases = Unseal_List([
  ["pgHAhORTRgI_zqkJ1vE", "uxOYVLnkPztt2wm4Vxj", "zM0-9OabBo4CCUBrY"],
  ["qwyNQPtk08xM5tk", "wZB-jknxvAtLxwJ", "b9BjE8Bddmea85"]
]);
const Iris_Dy_Route_Bases = Unseal_List([
  ["sBdoscQVZ0RAzqP60F", "u8Axu6Q1s0eAmgtA6_", "-qwrSbH5VG7CVbURRQ"],
  ["tRKTbmIvsXKvxmCt", "ZrpCIEuuy3EEhOut", "1mFlyb1YIIgIm6Q"],
  ["uh32iY6q8yiY9ZtKs2", "5XrxcJCJKgSjWr6M4s", "rU7aN7SDkivnnu6g"]
]);
const Iris_Host_List = [Iris_Dy_Domain, ...Iris_Ks_Domain_List, ...Iris_Bl_Domain_List];
const Iris_Host_Pat = new RegExp(`(?:${Iris_Host_List.map((host) => host.replace(/\./g, "\\.")).join("|")})`, "i");
const Iris_Detect_Source = `${Iris_Host_Pat.source}|${Iris_Bv_Pat.source}`;
const Iris_Detect_Pat = new RegExp(`(?:${Iris_Detect_Source})`, "i");
const Iris_Switch_Key = "VideoParse_Ops";
const Iris_Platform_Switch_Map = {
  bilibili: { key: "VideoParse_Bili", fallback: false },
  kuaishou: { key: "VideoParse_Kuaishou", fallback: true },
  douyin: { key: "VideoParse_Douyin", fallback: true }
};
const Iris_Fail_Text = "视频没解析出来，稍后再发一次";
const Iris_Image_Fail_Text = "图文没发出去，稍后再发一次";
const Iris_Image_Direct_Max = 2;
const Iris_Caption_Limit = 100;
const Iris_Queue_Full_Text = "排队处理视频的任务有点多，稍后再发一次";
const Iris_Wait_Long_Text = "前面排队等待时间太长了，先不排了，稍后再试";
const Iris_Wait_Timeout_Text = "视频排队等太久了，先跳过这次，稍后再试";
const Iris_Session_Limit_Text = "你还有视频正在排队，等前面那个发完再试";
const Iris_Fanout_Full_Text = "等待接收这个视频的群太多了，稍后再发一次";
const Iris_Exec_Timeout_Text = "视频处理或发送超时了，稍后再发一次";
const Iris_Rules = [{ reg: Iris_Detect_Pat, fnc: "VideoParse", log: false }];

const Iris_Tool_Probe_Ms = 5000;
const Iris_Wait_Limit_S = 120;
const Iris_Wait_Limit_Ms = Iris_Wait_Limit_S * 1000;
const Iris_Exec_Limit_Ms = 600 * 1000;
const Iris_Aging_S = 60;
const Iris_Session_Wait_Cap = 2;
const Iris_User_Wait_Cap = 1;
const Iris_Cold_Down_Bps = 4 * 1024 * 1024;
const Iris_Cold_Up_Bps = 4 * 1024 * 1024;
const Iris_Cold_Encode_Factor = 0.35;
const Iris_Wait_Text = "视频太大，正在切片或压缩，稍等一会儿";
const Iris_Process_Text = "视频正在处理，稍等一会儿";
const Iris_No_Ffmpeg_Text = "视频太大，这台机器没装 ffmpeg，压缩不了";
const Iris_Media_Fail_Text = "视频太大，切片或压缩没成功";
const Iris_Ffmpeg_Candidates = ["ffmpeg", "ffprobe"];
const Iris_Ffmpeg_Dirs = ["E:\\SF\\ffmpeg\\bin", "C:\\ffmpeg\\bin", `${process.env.ProgramFiles ?? ""}\\ffmpeg\\bin`, `${process.env.LOCALAPPDATA ?? ""}\\Microsoft\\WinGet\\Links`]
  .filter((dir) => dir && /^[A-Za-z]:\\/.test(dir));

const Bili_Quality_Map = new Map([
  [6, "240P"],
  [16, "360P"],
  [32, "480P"],
  [64, "720P"],
  [74, "720P60"],
  [80, "1080P"],
  [112, "1080P+"],
  [116, "1080P60"],
  [120, "4K"],
  [125, "HDR"],
  [126, "杜比视界"],
  [127, "8K"]
]);

function Safe_Json(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function Cache_Put(cache, key, value, limit = 200) {
  cache.set(key, value);
  if (cache.size > limit) cache.delete(cache.keys().next().value);
}

function Unescape_Json_Text(text) {
  return String(text ?? "")
    .replace(/\\\//g, "/")
    .replace(/\\u0026/gi, "&")
    .replace(/\\u003d/gi, "=")
    .replace(/\\u002f/gi, "/");
}

function Balanced_Json(text, marker) {
  const start = text.indexOf(marker);
  if (start < 0) return null;
  const open = text.indexOf("{", start + marker.length);
  if (open < 0) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return Safe_Json(text.slice(open, i + 1));
    }
  }
  return null;
}

function Deep_Find(root, predicate) {
  const queue = [root];
  const seen = new Set();
  let cursor = 0;
  while (cursor < queue.length) {
    const node = queue[cursor];
    cursor++;
    if (!node || typeof node !== "object" || seen.has(node)) continue;
    seen.add(node);
    if (cursor > Iris_Scan_Max) return null;
    if (predicate(node)) return node;
    const values = Array.isArray(node) ? node : Object.values(node);
    for (const value of values) {
      if (value && typeof value === "object") queue.push(value);
    }
  }
  return null;
}

function Normalize_Urls(value) {
  if (!value) return [];
  if (typeof value === "string") return /^https?:\/\//i.test(value) ? [value] : [];
  if (Array.isArray(value)) return value.flatMap((item) => Normalize_Urls(item));
  if (typeof value === "object") return Object.values(value).flatMap((item) => Normalize_Urls(item));
  return [];
}

function isPicUrl(value) {
  const text = String(value ?? "").trim();
  if (!/^https?:\/\//i.test(text)) return false;
  if (/new-water|watermark|[-_/]water(?:[._/-]|$)/i.test(text)) return false;
  return true;
}

function Pic_Url_Of(entry) {
  if (typeof entry === "string") return isPicUrl(entry) ? entry.trim() : "";
  if (!entry || typeof entry !== "object") return "";
  const lists = [entry.url_list, entry.urlList, entry.urls, entry.url];
  for (const value of lists) {
    const candidates = Array.isArray(value) ? value : value ? [value] : [];
    for (let i = candidates.length - 1; i >= 0; i -= 1) {
      const text = String(candidates[i] ?? "").trim();
      if (isPicUrl(text)) return text;
    }
  }
  return "";
}

function Clip_Caption(value) {
  const text = String(value ?? "").trim();
  const chars = Array.from(text);
  if (chars.length <= Iris_Caption_Limit) return text;
  return `${chars.slice(0, Iris_Caption_Limit - 1).join("")}…`;
}

function Join_Reasons(reasons) {
  const unique = [...new Set(reasons.filter(Boolean))];
  return unique.length > 0 ? unique.join("；") : "每条线路都没走通";
}

function Host_Of(link) {
  try {
    return new URL(link).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function Trim_Link(raw) {
  const text = String(raw ?? "");
  const hit = Iris_Link_Char_Pat.exec(text);
  const cut = hit ? text.slice(0, hit.index) : text;
  return cut.replace(Iris_Link_Tail_Pat, "");
}

function Clean_Link(link) {
  const hit = Iris_Short_Link_Pat.exec(String(link ?? ""));
  return hit ? `https://${hit[1].toLowerCase()}/${hit[2]}` : link;
}

function Is_Work_Link(link) {
  const host = Host_Of(link);
  if (Iris_Douyin_Short_List.includes(host)) return true;
  if (Iris_Douyin_Work_Pat.test(link)) return true;
  if (Iris_Kuaishou_Short_List.includes(host)) return true;
  if (Iris_Kuaishou_F_Pat.test(link)) return true;
  if (Iris_Kuaishou_Pat.test(link)) return true;
  if (Iris_Bv_Pat.test(link) || Iris_Av_Pat.test(link)) return true;
  return false;
}

function Extract_Link(text) {
  const raw = String(text ?? "");
  const hit = raw.match(Iris_Link_Pat)?.[0] ?? "";
  const trimmed = Clean_Link(Trim_Link(hit));
  if (trimmed) return trimmed;
  const bv = raw.match(Iris_Bv_Pat)?.[0] ?? "";
  if (bv) return `${Iris_Web_Bili_Base}${bv}`;
  const aweme = raw.match(Iris_Aweme_Pat)?.[1] ?? "";
  if (aweme) return `${Iris_Web_Dy_Base}${aweme}`;
  return "";
}

function Platform_Of(link) {
  const host = Host_Of(link);
  if (host.includes(Iris_Dy_Domain)) return "douyin";
  if (Iris_Ks_Domain_List.some((domain) => host.includes(domain))) return "kuaishou";
  if (Iris_Bl_Domain_List.some((domain) => host.includes(domain))) return "bilibili";
  if (Iris_Bv_Pat.test(link) || Iris_Av_Pat.test(link)) return "bilibili";
  if (Iris_Aweme_Pat.test(link) || Iris_Douyin_Digit_Pat.test(link)) return "douyin";
  if (Iris_Kuaishou_Pat.test(link)) return "kuaishou";
  return "";
}

function Extract_Platform_Link(text) {
  const raw = String(text ?? "");
  const hits = raw.match(new RegExp(Iris_Link_Pat.source, "gi")) ?? [];
  for (const hit of hits) {
    const trimmed = Clean_Link(Trim_Link(hit));
    if (trimmed && Platform_Of(trimmed) && Is_Work_Link(trimmed)) return trimmed;
  }
  const bare = raw.match(Iris_Bare_Pat)?.[1] ?? "";
  if (bare) {
    const guess = Clean_Link(Trim_Link(`https://${bare}`));
    if (Platform_Of(guess) && Is_Work_Link(guess)) return guess;
  }
  const fallback = Extract_Link(raw);
  return fallback && Platform_Of(fallback) && Is_Work_Link(fallback) ? fallback : "";
}

let Iris_Hermes = null;
let Iris_Ua_Source = null;

async function Iris_Ua_Pick(platform) {
  try {
    const picked = await Iris_Ua_Source?.(platform);
    return typeof picked === "string" ? picked.trim() : "";
  } catch {
    return "";
  }
}

async function Fetch_Text(targetUrl, options = {}) {
  const { ua: givenUa, headers = {}, timeoutMs = Iris_Timeout_Ms, signal = null } = options;
  const ua = String(givenUa || (await Iris_Ua_Pick("ios")) || "").trim();
  if (!Iris_Hermes?.request) {
    const fail = new Error("网络请求没成功：网络通道还没准备好");
    fail.code = "iris_network";
    throw fail;
  }
  try {
    const requestOptions = {
      headers: {
        ...(ua ? { "user-agent": ua } : {}),
        accept: "text/html,application/json;q=0.9,*/*;q=0.8",
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
        ...headers
      },
      timeout: timeoutMs,
      buffer: false,
      retries: 0
    };
    if (signal) requestOptions.signal = signal;
    const res = await Iris_Hermes.request(targetUrl, requestOptions);
    if (!res?.success) {
      const fail = new Error(`网络请求没成功：${res?.error?.message ?? `HTTP ${res?.status ?? 0}`}`);
      fail.code = "iris_network";
      throw fail;
    }
    return { status: res.status, text: String(res.body ?? ""), url: res.finalUrl || targetUrl, headers: res.headers ?? null };
  } catch (err) {
    if (err?.code === "iris_network") throw err;
    const fail = new Error(`网络请求没成功：${err?.message ?? "连不上服务器"}`);
    fail.code = "iris_network";
    throw fail;
  }
}

async function Fetch_Json(targetUrl, options) {
  const res = await Fetch_Text(targetUrl, options);
  const json = Safe_Json(res.text);
  if (!json) {
    const err = new Error(`接口返回的内容看不懂（HTTP ${res.status}）`);
    err.code = "iris_json";
    throw err;
  }
  return json;
}

async function Follow_Redirect(link, ua, signal = null) {
  const res = await Fetch_Text(link, { ua, signal });
  return res.url || link;
}

function Hedge_Race(lanes, options = {}) {
  const { delayMs = Iris_Hedge_Delay_Ms, signal = null } = options;
  const list = Array.isArray(lanes) ? lanes.filter((lane) => typeof lane === "function") : [];
  return new Promise((resolve, reject) => {
    if (!list.length) {
      reject(new Error("没有可用的解析线路"));
      return;
    }
    if (signal?.aborted) {
      reject(signal.reason || new Error("处理已取消"));
      return;
    }
    let cursor = 0;
    let active = 0;
    let settled = false;
    let timer = null;
    let lastError = null;
    const controllers = new Set();
    const cleanup = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (signal) signal.removeEventListener("abort", onAbort);
      for (const ctrl of controllers) {
        try {
          ctrl.abort("hedge_lost");
        } catch {}
      }
      controllers.clear();
    };
    const finish = (ok, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (ok) resolve(value);
      else reject(value);
    };
    const scheduleNext = (delay) => {
      if (settled) return;
      if (cursor >= list.length) {
        if (active === 0) finish(false, lastError || new Error("没有拿到可用结果"));
        return;
      }
      const wait = Math.max(0, delay);
      if (timer) {
        if (wait > 0) return;
        clearTimeout(timer);
        timer = null;
      }
      timer = setTimeout(() => {
        timer = null;
        launch();
      }, wait);
    };
    const launch = () => {
      if (settled || cursor >= list.length) return;
      const lane = list[cursor];
      cursor++;
      const ctrl = new AbortController();
      controllers.add(ctrl);
      const laneSignal = signal ? AbortSignal.any([signal, ctrl.signal]) : ctrl.signal;
      active += 1;
      Promise.resolve()
        .then(() => lane(laneSignal))
        .then((value) => {
          active -= 1;
          controllers.delete(ctrl);
          if (settled) return;
          if (value !== null && value !== undefined && value !== false && value !== "") {
            finish(true, value);
            return;
          }
          scheduleNext(active === 0 ? 0 : delayMs);
        })
        .catch((err) => {
          active -= 1;
          controllers.delete(ctrl);
          lastError = err || lastError;
          if (settled) return;
          scheduleNext(active === 0 ? 0 : delayMs);
        });
      scheduleNext(delayMs);
    };
    const onAbort = () => finish(false, signal.reason || new Error("处理已取消"));
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
    launch();
  });
}

function Bili_Page(link) {
  const hit = /[?&]p=(\d+)/i.exec(link);
  const page = Number(hit?.[1] ?? 1);
  return Number.isFinite(page) && page > 0 ? page : 1;
}

function Bili_Fail(json, topic) {
  const code = json?.code ?? "无响应";
  const detail = json?.message ?? json?.msg ?? "";
  const err = new Error(code === -404 ? `${topic}：视频不存在或已经被删了` : `${topic}返回 ${code} ${detail}`.trim());
  err.code = "iris_bili_api";
  return err;
}

async function Bili_Locate(link) {
  const bvid = link.match(Iris_Bv_Pat)?.[0] ?? "";
  if (bvid) return { bvid, aid: "", page: Bili_Page(link) };
  const aid = link.match(Iris_Av_Pat)?.[1] ?? "";
  if (aid) return { bvid: "", aid, page: Bili_Page(link) };
  const finalUrl = await Follow_Redirect(link, await Iris_Ua_Pick("windows"));
  const finalBv = finalUrl.match(Iris_Bv_Pat)?.[0] ?? "";
  if (finalBv) return { bvid: finalBv, aid: "", page: Bili_Page(finalUrl) };
  const finalAid = finalUrl.match(Iris_Av_Pat)?.[1] ?? "";
  if (finalAid) return { bvid: "", aid: finalAid, page: Bili_Page(finalUrl) };
  const err = new Error("链接里没有解析出B站视频号");
  err.code = "iris_bili_id";
  throw err;
}

const Iris_Bili_Result_TTL_Ms = 10 * 60 * 1000;
const Iris_Bili_Result_Cache = new Map();
const Iris_Bili_Inflight = new Map();

async function Bili_Resolve_One(located) {
  const ua = await Iris_Ua_Pick("windows");
  const query = located.bvid ? `bvid=${located.bvid}` : `aid=${located.aid}`;
  const spiJob = Fetch_Json(Iris_Bili_Spi_Url, { ua, headers: { referer: Iris_Bili_Referer } }).catch(() => null);
  const view = await Fetch_Json(`${Iris_Bili_View_Base}${query}`, { ua, headers: { referer: Iris_Bili_Referer } });
  if (view?.code !== 0) throw Bili_Fail(view, "B站视频信息");
  const data = view.data ?? {};
  const pages = Array.isArray(data.pages) ? data.pages : [];
  const page = pages[Math.min(located.page, pages.length) - 1] ?? pages[0] ?? {};
  const cid = page.cid ?? data.cid;
  const bvid = data.bvid ?? located.bvid;
  if (!cid) {
    const err = new Error("没拿到B站视频的分片编号，这条可能是付费或分区受限");
    err.code = "iris_bili_cid";
    throw err;
  }
  const spi = await spiJob;
  const buvid3 = spi?.data?.b_3 ?? "";
  const buvid4 = spi?.data?.b_4 ?? "";
  const cookie = buvid3 ? `buvid3=${buvid3}${buvid4 ? `; buvid4=${buvid4}` : ""}` : "";
  const playQuery = `bvid=${bvid}&cid=${cid}&qn=64&fnver=0&fourk=0&platform=html5&high_quality=1`;
  const playHeaders = { referer: `${Iris_Web_Bili_Base}${bvid}` };
  if (cookie) playHeaders.cookie = cookie;
  const play = await Fetch_Json(`${Iris_Bili_Play_Base}${playQuery}`, { ua, headers: playHeaders });
  if (play?.code !== 0) throw Bili_Fail(play, "B站播放地址");
  const durl = Array.isArray(play.data?.durl) ? play.data.durl : [];
  const address = durl[0]?.url ?? "";
  if (!address) {
    const err = new Error("B站没有给出可直接播放的地址，这条可能限地区或会员");
    err.code = "iris_bili_play";
    throw err;
  }
  const quality = play.data?.quality;
  return {
    platform: "B站",
    title: data.title ?? `视频 ${bvid}`,
    author: data.owner?.name ?? "",
    cover: data.pic ?? "",
    videoUrl: address,
    quality: Bili_Quality_Map.get(quality) ?? `清晰度 ${quality ?? "未知"}`,
    durationS: Number(page.duration ?? data.duration) || 0,
    note: durl.length > 1 ? `该视频共 ${durl.length} 段分片，这里给出第 1 段直链` : ""
  };
}

async function Bili_Resolve(link) {
  const located = await Bili_Locate(link);
  const cacheKey = `${located.bvid || located.aid}|${located.page}`;
  const cached = Iris_Bili_Result_Cache.get(cacheKey);
  if (cached && Date.now() - cached.at < Iris_Bili_Result_TTL_Ms) return cached.value;
  if (Iris_Bili_Inflight.has(cacheKey)) return Iris_Bili_Inflight.get(cacheKey);
  const job = Bili_Resolve_One(located)
    .then((value) => {
      Cache_Put(Iris_Bili_Result_Cache, cacheKey, { at: Date.now(), value });
      return value;
    })
    .finally(() => Iris_Bili_Inflight.delete(cacheKey));
  Iris_Bili_Inflight.set(cacheKey, job);
  return job;
}

function Kuaishou_Id(link) {
  const raw = Iris_Kuaishou_Pat.exec(link)?.[1] ?? Iris_Kuaishou_F_Pat.exec(link)?.[1] ?? "";
  return /^[0-9A-Za-z_-]{8,}$/.test(raw) ? raw : "";
}

const Iris_Ks_Result_TTL_Ms = 10 * 60 * 1000;
const Iris_Ks_Link_TTL_Ms = 30 * 60 * 1000;
const Iris_Ks_Result_Cache = new Map();
const Iris_Ks_Link_Cache = new Map();
const Iris_Ks_Inflight = new Map();

async function Kuaishou_Locate(link) {
  const direct = Kuaishou_Id(link);
  if (direct) return direct;
  const uas = [await Iris_Ua_Pick("windows"), await Iris_Ua_Pick("ios")].filter(Boolean);
  try {
    return await Hedge_Race(
      uas.map((ua) => async (signal) => {
        const finalUrl = await Follow_Redirect(link, ua, signal);
        const id = Kuaishou_Id(finalUrl);
        if (!id) throw new Error("miss");
        return id;
      })
    );
  } catch {
    return "";
  }
}

function Kuaishou_Is_Photo(node) {
  if (Array.isArray(node)) return false;
  if (Array.isArray(node.mainMvUrls)) return true;
  if (node.manifest) return true;
  return Boolean(node.caption) && Boolean(node.coverUrls);
}

function Kuaishou_Bytes(photo) {
  const candidates = [photo?.photoSize, photo?.fileSize, photo?.size, photo?.videoSize, photo?.mainMvUrls?.[0]?.size, photo?.mainMvUrls?.[0]?.data_size];
  for (const value of candidates) {
    const num = Number(value);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 0;
}

function Kuaishou_Atlas_Host(atlas) {
  if (!atlas || typeof atlas !== "object") return "";
  const values = [];
  if (Array.isArray(atlas.cdnList)) {
    for (const item of atlas.cdnList) values.push(typeof item === "string" ? item : item?.cdn);
  }
  const cdn = atlas.cdn;
  if (Array.isArray(cdn)) {
    for (const item of cdn) values.push(typeof item === "string" ? item : item?.cdn);
  } else {
    values.push(typeof cdn === "string" ? cdn : cdn?.cdn);
  }
  for (const value of values) {
    const host = String(value ?? "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    if (host && !/[\s/]/.test(host)) return host;
  }
  return "";
}

function Kuaishou_Atlas_Routes(list) {
  if (!Array.isArray(list)) return [];
  const routes = [];
  for (const item of list) {
    const value = typeof item === "string" ? item : item && typeof item === "object" ? item.url ?? item.path ?? item.src ?? item.route : "";
    const route = String(value ?? "").trim();
    if (route) routes.push(route);
  }
  return routes;
}

function Kuaishou_Atlas_Urls(photo, atlasNode) {
  const layers = [atlasNode?.atlas, photo?.ext_params?.atlas];
  for (const atlas of layers) {
    if (!atlas || !Array.isArray(atlas.list) || atlas.list.length === 0) continue;
    const host = Kuaishou_Atlas_Host(atlas);
    const urls = [];
    for (const route of Kuaishou_Atlas_Routes(atlas.list)) {
      let url = "";
      if (/^https?:\/\//i.test(route)) url = route;
      else if (host) url = `https://${host}${route.startsWith("/") ? route : `/${route}`}`;
      if (url && isPicUrl(url) && !urls.includes(url)) urls.push(url);
    }
    if (urls.length > 0) return urls;
  }
  return [];
}

function Kuaishou_Build(photo, photoId, atlasNode) {
  const videos = Normalize_Urls(photo.mainMvUrls ?? photo.manifest?.adaptationSet ?? photo.manifest);
  const cover = Normalize_Urls(photo.coverUrls)[0] ?? "";
  const address = videos[0] ?? "";
  const caption = String(photo.caption ?? "").trim();
  const images = address ? [] : Kuaishou_Atlas_Urls(photo, atlasNode);
  return {
    platform: "快手",
    title: photo.caption || `快手作品 ${photoId}`,
    author: photo.userName ?? photo.userEid ?? "",
    cover,
    videoUrl: address,
    quality: "",
    bytes: Kuaishou_Bytes(photo),
    durationS: Math.round(Number(photo.duration) / 1000) || 0,
    images,
    caption,
    note: ""
  };
}

async function Kuaishou_Race(photoId) {
  const reasons = [];
  const ua = await Iris_Ua_Pick("ios");
  const lanes = Iris_Ks_Route_Bases.map((base) => async (signal) => {
    let res = null;
    try {
      res = await Fetch_Text(`${base}${photoId}`, { ua, signal });
    } catch (err) {
      reasons.push(err?.message ?? "连不上服务器");
      throw err;
    }
    if (res.status !== 200) {
      reasons.push(`HTTP ${res.status}`);
      throw new Error("miss");
    }
    const state = Balanced_Json(res.text, "window.INIT_STATE") ?? Balanced_Json(res.text, "__APOLLO_STATE__");
    const photo = state ? Deep_Find(state, Kuaishou_Is_Photo) : null;
    if (!photo) {
      reasons.push("页面里没有作品数据");
      throw new Error("miss");
    }
    const atlasNode = Deep_Find(state, (node) => Array.isArray(node?.atlas?.list));
    return Kuaishou_Build(photo, photoId, atlasNode);
  });
  try {
    return await Hedge_Race(lanes);
  } catch {
    const err = new Error(`快手页面没有返回作品数据（${Join_Reasons(reasons)}）`);
    err.code = "iris_ks_empty";
    throw err;
  }
}

async function Kuaishou_Resolve(link) {
  let photoId = Kuaishou_Id(link);
  if (!photoId) {
    const cachedLink = Iris_Ks_Link_Cache.get(link);
    if (cachedLink && Date.now() - cachedLink.at < Iris_Ks_Link_TTL_Ms) photoId = cachedLink.id;
  }
  if (!photoId) {
    photoId = await Kuaishou_Locate(link);
    if (photoId) Cache_Put(Iris_Ks_Link_Cache, link, { at: Date.now(), id: photoId });
  }
  if (!photoId) {
    const err = new Error("链接里没有解析出快手作品号");
    err.code = "iris_ks_id";
    throw err;
  }
  const cached = Iris_Ks_Result_Cache.get(photoId);
  if (cached && Date.now() - cached.at < Iris_Ks_Result_TTL_Ms) return cached.value;
  if (Iris_Ks_Inflight.has(photoId)) return Iris_Ks_Inflight.get(photoId);
  const job = Kuaishou_Race(photoId)
    .then((value) => {
      Cache_Put(Iris_Ks_Result_Cache, photoId, { at: Date.now(), value });
      return value;
    })
    .finally(() => Iris_Ks_Inflight.delete(photoId));
  Iris_Ks_Inflight.set(photoId, job);
  return job;
}

function Douyin_Id(link) {
  return Iris_Aweme_Pat.exec(link)?.[1] ?? Iris_Douyin_Digit_Pat.exec(link)?.[0] ?? "";
}

function Douyin_Is_Bucket(node) {
  if (Array.isArray(node)) return false;
  const list = node.item_list ?? node.aweme_list;
  return Array.isArray(list) && list.length > 0;
}

function Douyin_Pick_Stream(video) {
  const list = Array.isArray(video?.bit_rate) ? video.bit_rate : [];
  const cands = list
    .map((b) => {
      const addr = b?.play_addr ?? {};
      return {
        url: Normalize_Urls(addr.url_list ?? addr)[0] ?? "",
        bytes: Number(addr.data_size ?? 0) || 0,
        width: Number(addr.width ?? b?.width ?? 0) || 0,
        height: Number(addr.height ?? b?.height ?? 0) || 0,
        rate: Number(b?.bit_rate ?? 0) || 0,
        h265: Number(b?.is_h265 ?? 0) === 1 || /bytevc1|h265/i.test(String(b?.gear_name ?? "")) ? 1 : 0
      };
    })
    .filter((c) => c.url && c.bytes > 0 && c.bytes <= Iris_Max_Send_Bytes);
  cands.sort((a, b) => a.h265 - b.h265 || Math.min(b.width, b.height) - Math.min(a.width, a.height) || b.rate - a.rate);
  return cands[0] ?? null;
}

function Douyin_Images(item) {
  const lists = [
    item?.image_post_info?.images,
    item?.image_post_info?.image_list,
    item?.images,
    item?.image_list,
    item?.image_infos,
    item?.original_images
  ];
  const entries = lists.find((value) => Array.isArray(value) && value.length > 0) ?? [];
  const urls = [];
  for (const entry of entries) {
    const url = Pic_Url_Of(entry);
    if (url) urls.push(url);
  }
  return urls;
}

function Douyin_Video_Url(raw) {
  const url = String(raw ?? "").trim().replace(/playwm/g, "play");
  if (!url) return "";
  const lower = url.toLowerCase();
  if (/\.mp3(?:[?#]|$)/.test(lower) || lower.includes("ies-music")) return "";
  try {
    const parsed = new URL(url);
    if (parsed.pathname.toLowerCase().endsWith(".mp3")) return "";
    for (const value of parsed.searchParams.values()) {
      const param = String(value).toLowerCase();
      if (param.endsWith(".mp3") || param.includes("ies-music")) return "";
    }
  } catch {}
  return url;
}

function Douyin_Build(item, itemId) {
  const video = item.video ?? {};
  const images = Douyin_Images(item);
  const caption = String(item.desc ?? "").trim();
  const cover = Normalize_Urls(video.cover?.url_list ?? video.origin_cover?.url_list)[0] ?? "";
  const widthBase = Number(video.width || 0);
  const heightBase = Number(video.height || 0);
  if (images.length > 0) {
    const short = widthBase > 0 && heightBase > 0 ? Math.min(widthBase, heightBase) : heightBase;
    return {
      awemeId: itemId,
      bytes: 0,
      platform: "抖音",
      title: item.desc ?? `抖音作品 ${itemId}`,
      author: item.author?.nickname ?? "",
      cover,
      videoUrl: "",
      quality: short > 0 ? `${short}P` : "",
      durationS: 0,
      images,
      caption,
      note: ""
    };
  }
  const picked = Douyin_Pick_Stream(video);
  const address = video.play_addr ?? video.play_addr_h264 ?? video.download_addr ?? video.bit_rate?.[0]?.play_addr ?? {};
  const raw = picked?.url || (Normalize_Urls(address.url_list ?? address)[0] ?? "");
  const bytes = picked?.bytes || Number(address.data_size ?? 0) || 0;
  const width = Number(picked?.width || video.width || 0);
  const height = Number(picked?.height || video.height || 0);
  const short = width > 0 && height > 0 ? Math.min(width, height) : height;
  return {
    awemeId: itemId,
    bytes,
    platform: "抖音",
    title: item.desc ?? `抖音作品 ${itemId}`,
    author: item.author?.nickname ?? "",
    cover,
    videoUrl: Douyin_Video_Url(raw),
    quality: short > 0 ? `${short}P` : "",
    durationS: Math.round(Number(video.duration) / 1000) || 0,
    images: [],
    caption,
    note: ""
  };
}

function Douyin_Match(json, itemId) {
  const list = json?.aweme_list ?? (json?.aweme_detail ? [json.aweme_detail] : []);
  if (!Array.isArray(list)) return null;
  return list.find((node) => String(node?.aweme_id ?? "") === itemId) ?? null;
}

function Iris_Cookie_Store() {
  const store = new Map();
  return {
    absorb(res) {
      const raw = res?.headers?.["set-cookie"];
      if (!raw) return;
      const list = Array.isArray(raw) ? raw : [raw];
      for (const line of list) {
        const first = String(line).split(";")[0];
        const eq = first.indexOf("=");
        const name = eq > 0 ? first.slice(0, eq).trim() : "";
        if (name) store.set(name, first.slice(eq + 1).trim());
      }
    },
    header() {
      return [...store].map(([name, value]) => `${name}=${value}`).join("; ");
    }
  };
}

const Iris_Dy_Cookie_TTL_Ms = 30 * 60 * 1000;
const Iris_Dy_Result_TTL_Ms = 10 * 60 * 1000;
const Iris_Dy_Fast_Timeout_Ms = 8000;
const Iris_Dy_Shared_Store = Iris_Cookie_Store();
let Iris_Dy_Cookie_At = 0;
let Iris_Dy_Warm_Pending = null;
const Iris_Dy_Result_Cache = new Map();
const Iris_Dy_Inflight = new Map();

async function Douyin_Warm(store) {
  if (!store) return false;
  if (store === Iris_Dy_Shared_Store && store.header() && Date.now() - Iris_Dy_Cookie_At < Iris_Dy_Cookie_TTL_Ms) return true;
  if (!Iris_Dy_Warm_Pending) {
    Iris_Dy_Warm_Pending = Iris_Ua_Pick("windows")
      .then((ua) => Fetch_Text(Iris_Dy_Home_Base, { ua, timeoutMs: Iris_Dy_Fast_Timeout_Ms }))
      .then((res) => {
        store.absorb(res);
        if (store.header()) Iris_Dy_Cookie_At = Date.now();
      })
      .catch(() => {})
      .finally(() => {
        Iris_Dy_Warm_Pending = null;
      });
  }
  await Iris_Dy_Warm_Pending;
  return store.header() !== "";
}

async function Douyin_Share_Item(route, ua, store, reasons, signal = null) {
  let res = null;
  try {
    const cookie = store ? store.header() : "";
    res = await Fetch_Text(route, cookie ? { ua, headers: { cookie }, timeoutMs: Iris_Dy_Fast_Timeout_Ms, signal } : { ua, timeoutMs: Iris_Dy_Fast_Timeout_Ms, signal });
  } catch (err) {
    reasons.push(err?.message ?? "连不上服务器");
    return null;
  }
  if (store) store.absorb(res);
  if (res.status !== 200) {
    reasons.push(`HTTP ${res.status}`);
    return null;
  }
  if (res.text.includes("验证码中间页")) {
    reasons.push("平台要求先验证");
    return null;
  }
  const state = Balanced_Json(res.text, "window._ROUTER_DATA");
  const bucket = state ? Deep_Find(state, Douyin_Is_Bucket) : null;
  const item = bucket?.item_list?.[0] ?? bucket?.aweme_list?.[0] ?? null;
  if (!item) {
    reasons.push("分享页里没有作品数据");
    return null;
  }
  return item;
}

async function Douyin_Detail_One(itemId, reasons, signal = null) {
  try {
    const res = await Fetch_Text(`${Iris_Dy_Detail_Base}?aid=6383&device_platform=web&version_code=190500&aweme_id=${itemId}`, {
      ua: await Iris_Ua_Pick("android"),
      headers: { accept: "application/json" },
      timeoutMs: Iris_Dy_Fast_Timeout_Ms,
      signal
    });
    if (res.status !== 200) {
      reasons.push(`作品详情接口 HTTP ${res.status}`);
      return null;
    }
    const json = Safe_Json(res.text);
    const item = Douyin_Match(json, itemId);
    if (!item) {
      reasons.push(json?.status_code !== undefined ? `作品详情接口返回 ${json.status_code}` : "作品详情接口没有返回这条作品");
      return null;
    }
    return item;
  } catch (err) {
    reasons.push(err?.message ?? "连不上服务器");
    return null;
  }
}

async function Douyin_Feed_One(host, itemId, reasons, signal = null) {
  try {
    const res = await Fetch_Text(`${host}/aweme/v1/feed/${Iris_Douyin_Feed_Query}${itemId}`, {
      ua: await Iris_Ua_Pick("android"),
      headers: { accept: "application/json" },
      timeoutMs: Iris_Dy_Fast_Timeout_Ms,
      signal
    });
    if (res.status !== 200) {
      reasons.push(`作品接口 HTTP ${res.status}`);
      return null;
    }
    const item = Douyin_Match(Safe_Json(res.text), itemId);
    if (!item) reasons.push("作品接口没有返回这条作品");
    return item;
  } catch (err) {
    reasons.push(err?.message ?? "连不上服务器");
    return null;
  }
}

async function Douyin_Resolve(link) {
  const itemId = Douyin_Id(link) || Douyin_Id(await Follow_Redirect(link, await Iris_Ua_Pick("ios")));
  if (!itemId) {
    const err = new Error("链接里没有解析出抖音作品号");
    err.code = "iris_dy_id";
    throw err;
  }
  const cached = Iris_Dy_Result_Cache.get(itemId);
  if (cached && Date.now() - cached.at < Iris_Dy_Result_TTL_Ms) return cached.value;
  if (Iris_Dy_Inflight.has(itemId)) return Iris_Dy_Inflight.get(itemId);
  const job = Douyin_Race(itemId)
    .then((value) => {
      Cache_Put(Iris_Dy_Result_Cache, itemId, { at: Date.now(), value });
      return value;
    })
    .finally(() => Iris_Dy_Inflight.delete(itemId));
  Iris_Dy_Inflight.set(itemId, job);
  return job;
}

async function Douyin_Race(itemId) {
  const reasons = [];
  const ua = await Iris_Ua_Pick("ios");
  const store = Iris_Dy_Shared_Store;
  const orThrow = (item) => {
    if (!item) throw new Error("miss");
    return item;
  };
  const detailLane = (signal) => Douyin_Detail_One(itemId, reasons, signal).then(orThrow);
  const feedLane = (signal) =>
    Hedge_Race(Iris_Douyin_Feed_List.map((host) => (laneSignal) => Douyin_Feed_One(host, itemId, reasons, laneSignal).then(orThrow)), { signal });
  const bareLane = (signal) =>
    Hedge_Race(
      [0, 1, 2].map((i) => (laneSignal) => Douyin_Share_Item(`${Iris_Dy_Route_Bases[i]}${itemId}/`, ua, null, reasons, laneSignal).then(orThrow)),
      { signal }
    );
  const cookieLane = async (signal) => {
    if (!(await Douyin_Warm(store))) throw new Error("miss");
    return Hedge_Race(
      [1, 0, 2].map((i) => (laneSignal) => Douyin_Share_Item(`${Iris_Dy_Route_Bases[i]}${itemId}/`, ua, store, reasons, laneSignal).then(orThrow)),
      { signal }
    );
  };
  try {
    const item = await Hedge_Race([detailLane, feedLane, bareLane, cookieLane]);
    return Douyin_Build(item, itemId);
  } catch {}
  const err = new Error(`抖音没有返回这条作品（${Join_Reasons(reasons)}），可能是作品删了，或者平台临时不让未登录读取`);
  err.code = "iris_dy_empty";
  throw err;
}

const Iris_Providers = { bilibili: Bili_Resolve, kuaishou: Kuaishou_Resolve, douyin: Douyin_Resolve };

function Normalize_Source_Key(parsed, fallbackLink = "") {
  const platform = String(parsed?.platform || Platform_Of(fallbackLink || parsed?.sourceLink || "") || "unknown").toLowerCase();
  const stableId = parsed?.id || parsed?.awemeId || parsed?.bvid || "";
  if (stableId) return `${platform}|id:${stableId}|send:600s:99.5MiB`;
  const raw = String(parsed?.sourceLink || fallbackLink || "");
  try {
    const u = new URL(raw);
    for (const key of Array.from(u.searchParams.keys())) {
      if (/^(utm_|vd_source|share_|timestamp|ts|sign|token|expire|_t)/i.test(key)) u.searchParams.delete(key);
    }
    u.hash = "";
    u.pathname = u.pathname.replace(/\/+$/, "") || "/";
    return `${platform}|url:${u.origin}${u.pathname}${u.search}|send:600s:99.5MiB`;
  } catch {
    return `${platform}|raw:${raw}|send:600s:99.5MiB`;
  }
}

function Session_Key_Of(e) {
  if (e?.group_id !== undefined && e?.group_id !== null && e?.group_id !== "") return `group:${e.group_id}`;
  return `private:${e?.user_id ?? e?.sender?.user_id ?? "unknown"}`;
}

function User_Key_Of(e) {
  return String(e?.user_id ?? e?.sender?.user_id ?? Session_Key_Of(e));
}

export function Iris(ctx = {}) {
  const { getCore, Pheme, MiaoPluginMBT, DFC, Hermes = null, UA_Pool = null, Ananke = null, Cerberus = null } = ctx;
  if (Hermes) Iris_Hermes = Hermes;
  Iris_Ua_Source = UA_Pool || Iris_Ua_Source;
  const hermesInstance = Hermes;
  const nowMs = typeof ctx.now === "function" ? ctx.now : Date.now;
  const mediaTools = ctx.media || IrisMedia({ Hermes: hermesInstance || Iris_Hermes, UA_Pool: UA_Pool || Iris_Ua_Source });
  const deliverWaitNotice = ctx.notifyQueued !== false;
  let disposed = false;
  let encodeFactorEwma = Iris_Cold_Encode_Factor;

  const Switch_On = () => (MiaoPluginMBT?.MBTConfig?.[Iris_Switch_Key] ?? DFC?.[Iris_Switch_Key] ?? true) === true;

  const Platform_Switch_On = (platform) => {
    const spec = Iris_Platform_Switch_Map[platform];
    if (!spec) return false;
    return (MiaoPluginMBT?.MBTConfig?.[spec.key] ?? DFC?.[spec.key] ?? spec.fallback) === true;
  };

  const Iris_Ffmpeg_Of = (() => {
    let cached = null;
    return async () => {
      if (ctx.tools) return ctx.tools;
      if (cached) return cached;
      const found = {};
      for (const name of Iris_Ffmpeg_Candidates) {
        found[name] = "";
        for (const dir of ["", ...Iris_Ffmpeg_Dirs]) {
          const bin = dir ? path.join(dir, `${name}.exe`) : name;
          const res = await Run_Process(bin, ["-version"], Iris_Tool_Probe_Ms);
          if (res.ok) {
            found[name] = bin;
            break;
          }
        }
      }
      if (found.ffmpeg && found.ffprobe) {
        cached = found;
        return cached;
      }
      return null;
    };
  })();

  const Iris_Remove_File = async (file) => {
    if (!file) return;
    if (Ananke?.obliterate) {
      await Ananke.obliterate(file).catch(() => {});
      return;
    }
    await fsPromises.rm(file, { force: true }).catch(() => {});
  };

  const Iris_Work_Dir = () => ctx.workDir || MiaoPluginMBT?.Paths?.TempDownloadPath || path.join(process.cwd(), "temp", "CowCoo", "Tasks");

  const Resolve_Tier_Caps = () => {
    const snap = Cerberus?.getQuotaSnapshot?.() || Cerberus?.getInstance?.()?.getQuotaSnapshot?.() || Cerberus?.getInstance?.() || Cerberus;
    if (snap && (Number.isFinite(Number(snap.freeMemMB)) || Number.isFinite(Number(snap.tier)))) {
      const freeMem = Number(snap.freeMemMB);
      const tier = Number.isFinite(freeMem) && freeMem > 0 ? (freeMem < 400 ? 1 : freeMem < 800 ? 2 : 3) : Number(snap.tier) === 1 ? 1 : Number(snap.tier) === 2 ? 2 : 3;
      const cap = tier === 1 ? 2 : tier === 2 ? 10 : 30;
      return { tier, waitCap: cap, fanoutCap: cap };
    }
    const osFreeMB = os.freemem() / 1024 / 1024;
    const tier = osFreeMB < 400 ? 1 : osFreeMB < 800 ? 2 : 3;
    const cap = tier === 1 ? 2 : tier === 2 ? 10 : 30;
    return { tier, waitCap: cap, fanoutCap: cap };
  };

  const waitingTasks = [];
  let activeTask = null;
  let taskSeq = 0;

  const Classify_Tier = (durationS, bytes) => {
    const overS = durationS > Iris_Max_Send_S || !durationS;
    const estRatio = durationS > Iris_Max_Send_S && bytes > 0 ? Math.min(1, (Iris_Max_Send_S / durationS) * 1.05) : 1;
    const estPostCutBytes = bytes > 0 ? bytes * estRatio : 0;
    if (durationS > Iris_Max_Send_S && bytes > 0 && estPostCutBytes <= Iris_Max_Send_Bytes) return 0;
    if (durationS > 0 && durationS <= Iris_Max_Send_S && (bytes > Iris_Max_Send_Bytes || !bytes)) return 1;
    return 2;
  };

  const Estimate_Task_Sec = (task) => {
    const downSnap = hermesInstance?.getTrafficSnapshot?.(task.address, "download");
    const upSnap = hermesInstance?.getTrafficSnapshot?.(task.address, "upload");
    const downRate = downSnap?.hasSamples ? Math.max(32 * 1024, Number(downSnap.conservativeRateBps) || 32 * 1024) : Iris_Cold_Down_Bps;
    const upRate = upSnap?.hasSamples ? Math.max(32 * 1024, Number(upSnap.conservativeRateBps) || 32 * 1024) : Iris_Cold_Up_Bps;
    const estBytes = task.bytes > 0 ? task.bytes : 12 * 1024 * 1024;
    const downBytes =
      task.durationS > Iris_Max_Send_S && task.bytes > 0
        ? Math.min(task.bytes, Math.ceil((task.bytes * Iris_Max_Send_S) / task.durationS * 1.05))
        : estBytes;
    const downSec = downBytes / downRate;
    const tier = Classify_Tier(task.durationS, task.bytes);
    const mediaEncodeS = tier === 0 ? 0 : Math.min(Iris_Max_Send_S, task.durationS || 60);
    const encodeSec = mediaEncodeS * encodeFactorEwma;
    const outBytes = tier === 0 && task.bytes > 0 ? Math.min(Iris_Max_Send_Bytes, downBytes) : Math.min(Iris_Max_Send_Bytes, estBytes);
    const upSingleSec = Math.min(30, Math.max(1, outBytes / upRate));
    return Math.max(1, downSec + encodeSec + task.receivers.length * upSingleSec);
  };

  const Compare_Tasks = (a, b, now) => {
    const waitA = Math.max(0, (now - a.createdAt) / 1000);
    const waitB = Math.max(0, (now - b.createdAt) / 1000);
    const agedA = waitA >= Iris_Aging_S;
    const agedB = waitB >= Iris_Aging_S;
    if (agedA !== agedB) return agedA ? -1 : 1;
    if (agedA && agedB) {
      if (waitA !== waitB) return waitB - waitA;
      return a.seq - b.seq;
    }
    const tierA = Classify_Tier(a.durationS, a.bytes);
    const tierB = Classify_Tier(b.durationS, b.bytes);
    if (tierA !== tierB) return tierA - tierB;
    const estA = Estimate_Task_Sec(a);
    const estB = Estimate_Task_Sec(b);
    const pA = estA / (1 + waitA / 30);
    const pB = estB / (1 + waitB / 30);
    if (Math.abs(pA - pB) > 1e-6) return pA - pB;
    return a.seq - b.seq;
  };

  const Estimate_Wait_Ahead = (candidate, now) => {
    let aheadSec = 0;
    if (activeTask && !activeTask.done) {
      const elapsedS = Math.max(0, (now - activeTask.startedAt) / 1000);
      aheadSec += Math.max(1, Estimate_Task_Sec(activeTask) - elapsedS);
    }
    for (const item of waitingTasks) {
      if (Compare_Tasks(item, candidate, now) < 0) aheadSec += Estimate_Task_Sec(item);
    }
    return aheadSec;
  };

  const Reply_Brief = async (e, text) => {
    if (disposed || !text) return;
    await Pheme?.quote?.(e, text).catch(() => {});
  };

  const Build_Video_Segment = (target) => {
    const seg = ctx.segment ?? globalThis.segment;
    return typeof seg?.video === "function" ? seg.video(target) : null;
  };

  const Build_Image_Segment = (target) => {
    const seg = ctx.segment ?? globalThis.segment;
    return typeof seg?.image === "function" ? seg.image(target) : null;
  };

  const Deliver_To_Receivers = async (task, payloadTarget, deadlineAt, failReason = "") => {
    for (const recv of task.receivers) {
      if (disposed) break;
      if (failReason) {
        await Reply_Brief(recv.e, failReason);
        continue;
      }
      if (nowMs() >= deadlineAt) {
        await Reply_Brief(recv.e, Iris_Exec_Timeout_Text);
        continue;
      }
      const segmentObj = Build_Video_Segment(payloadTarget);
      if (!segmentObj) {
        await Reply_Brief(recv.e, Iris_Fail_Text);
        continue;
      }
      let sendRes = null;
      let sendErr = null;
      try {
        sendRes = await recv.e.reply(segmentObj);
      } catch (err) {
        sendErr = err;
      }
      if (sendErr || sendRes?.error?.length) {
        await Reply_Brief(recv.e, Iris_Fail_Text);
      }
    }
  };

  const Execute_Task = async (task) => {
    if (disposed || task.done || task.receivers.length === 0) return;
    if (task.waitTimer) {
      clearTimeout(task.waitTimer);
      task.waitTimer = null;
    }
    task.running = true;
    task.startedAt = nowMs();
    activeTask = task;
    const deadlineAt = task.startedAt + Iris_Exec_Limit_Ms;
    const execCtrl = new AbortController();
    task.abortCtrl = execCtrl;
    const execTimer = setTimeout(() => {
      execCtrl.abort("iris_exec_timeout");
    }, Iris_Exec_Limit_Ms);
    execTimer.unref?.();

    let producedFile = "";
    try {
      const inspect = await mediaTools.Lightweight_Inspect({
        url: task.address,
        durationS: task.durationS,
        knownBytes: task.bytes,
        signal: execCtrl.signal
      });
      if (disposed) return;
      if (inspect.durationS > 0) task.durationS = inspect.durationS;
      if (inspect.bytes > 0) task.bytes = inspect.bytes;

      if (!inspect.needLocal && task.durationS > 0 && task.durationS <= Iris_Max_Send_S && task.bytes > 0 && task.bytes <= Iris_Max_Send_Bytes) {
        task.sealed = true;
        await Deliver_To_Receivers(task, task.address, deadlineAt);
        return;
      }

      const tools = await Iris_Ffmpeg_Of();
      if (!tools) {
        task.sealed = true;
        await Deliver_To_Receivers(task, "", deadlineAt, Iris_No_Ffmpeg_Text);
        return;
      }

      const workDir = Iris_Work_Dir();
      if (!(await Ananke?.mkdirs?.(workDir)) && !Ananke) {
        await fsPromises.mkdir(workDir, { recursive: true }).catch(() => {});
      }
      if (deliverWaitNotice) {
        const waitText = task.durationS > Iris_Max_Send_S || task.bytes > Iris_Max_Send_Bytes ? Iris_Wait_Text : Iris_Process_Text;
        await Pheme?.quote?.(task.receivers[0].e, waitText).catch(() => {});
      }
      const media = await mediaTools.Produce({
        bin: tools.ffmpeg,
        ffprobe: tools.ffprobe,
        url: task.address,
        workDir,
        fallbackS: task.durationS,
        signal: execCtrl.signal,
        deadlineMs: Math.max(1000, deadlineAt - nowMs()),
        removeFn: Iris_Remove_File
      });
      if (disposed) {
        await Iris_Remove_File(media?.file);
        return;
      }
      if (media?.encodeS > 0 && media?.durationS > 0) {
        const sampleFactor = media.encodeS / Math.max(1, media.durationS);
        encodeFactorEwma = encodeFactorEwma * 0.8 + sampleFactor * 0.2;
      }
      producedFile = media?.file || "";
      task.sealed = true;
      const sendTarget = producedFile ? `file://${producedFile.replace(/\\/g, "/")}` : task.address;
      await Deliver_To_Receivers(task, sendTarget, deadlineAt);
    } catch (err) {
      task.sealed = true;
      if (!disposed) {
        const msg =
          execCtrl.signal.aborted
            ? Iris_Exec_Timeout_Text
            : err?.code === "iris_media_tool"
              ? Iris_No_Ffmpeg_Text
              : err?.code === "iris_media_novideo"
                ? Iris_Fail_Text
                : err?.code?.startsWith?.("iris_media_")
                  ? `${Iris_Media_Fail_Text}：${err.message}`
                  : Iris_Fail_Text;
        await Deliver_To_Receivers(task, "", deadlineAt, msg);
      }
    } finally {
      clearTimeout(execTimer);
      task.done = true;
      await Iris_Remove_File(producedFile);
      if (activeTask === task) activeTask = null;
      if (!disposed) Pump_Queue();
    }
  };

  const Pump_Queue = () => {
    if (disposed || activeTask || waitingTasks.length === 0) return;
    const now = nowMs();
    waitingTasks.sort((a, b) => Compare_Tasks(a, b, now));
    const next = waitingTasks.shift();
    if (!next) return;
    void Execute_Task(next);
  };

  const Find_Open_Task = (key) => {
    if (activeTask && !activeTask.sealed && !activeTask.done && activeTask.key === key) return activeTask;
    return waitingTasks.find((item) => !item.sealed && !item.done && item.key === key) || null;
  };

  const Count_Session_Waiting = (sessionKey, excludeKey = "") => {
    let count = 0;
    for (const item of waitingTasks) {
      if (item.key === excludeKey) continue;
      if (item.receiversBySession.has(sessionKey)) count += 1;
    }
    return count;
  };

  const Count_User_Waiting = (userKey, excludeKey = "") => {
    let count = 0;
    for (const item of waitingTasks) {
      if (item.key === excludeKey) continue;
      if (item.receiversByUser.has(userKey)) count += 1;
    }
    return count;
  };

  const Enqueue_Or_Deliver = async (e, parsed, sourceLink) => {
    if (disposed) return false;
    const address = parsed?.videoUrl ?? "";
    if (!address) return false;
    const durationS = Iris_Duration_S(parsed?.durationS);
    const bytes = Number(parsed?.bytes ?? parsed?.size ?? 0) || 0;
    if (durationS > 0 && durationS <= Iris_Max_Send_S && bytes > 0 && bytes <= Iris_Max_Send_Bytes) {
      const segObj = Build_Video_Segment(address);
      if (!segObj) return false;
      let res = null;
      try {
        res = await e.reply(segObj);
      } catch {
        return false;
      }
      return !(res?.error?.length);
    }

    const caps = Resolve_Tier_Caps();
    const key = Normalize_Source_Key(parsed, sourceLink);
    const sessionKey = Session_Key_Of(e);
    const userKey = User_Key_Of(e);
    const existing = Find_Open_Task(key);
    if (existing) {
      if (existing.receiversBySession.has(sessionKey)) return true;
      if (existing.receivers.length >= caps.fanoutCap) {
        await Reply_Brief(e, Iris_Fanout_Full_Text);
        return true;
      }
      if (!existing.running) {
        if (Count_Session_Waiting(sessionKey, key) >= Iris_Session_Wait_Cap || Count_User_Waiting(userKey, key) >= Iris_User_Wait_Cap) {
          await Reply_Brief(e, Iris_Session_Limit_Text);
          return true;
        }
      }
      existing.receivers.push({ e, sessionKey, userKey });
      existing.receiversBySession.add(sessionKey);
      existing.receiversByUser.add(userKey);
      return true;
    }

    if (waitingTasks.length >= caps.waitCap) {
      await Reply_Brief(e, Iris_Queue_Full_Text);
      return true;
    }
    if (Count_Session_Waiting(sessionKey) >= Iris_Session_Wait_Cap || Count_User_Waiting(userKey) >= Iris_User_Wait_Cap) {
      await Reply_Brief(e, Iris_Session_Limit_Text);
      return true;
    }

    const now = nowMs();
    taskSeq += 1;
    const task = {
      id: `IrisQ-${taskSeq}`,
      seq: taskSeq,
      key,
      address,
      durationS,
      bytes,
      createdAt: now,
      startedAt: 0,
      receivers: [{ e, sessionKey, userKey }],
      receiversBySession: new Set([sessionKey]),
      receiversByUser: new Set([userKey]),
      running: false,
      sealed: false,
      done: false,
      waitTimer: null,
      abortCtrl: null
    };

    const estWaitS = Estimate_Wait_Ahead(task, now);
    if (estWaitS > Iris_Wait_Limit_S) {
      await Reply_Brief(e, Iris_Wait_Long_Text);
      return true;
    }

    task.waitTimer = setTimeout(() => {
      if (disposed || task.running || task.done) return;
      const idx = waitingTasks.indexOf(task);
      if (idx >= 0) waitingTasks.splice(idx, 1);
      task.done = true;
      task.sealed = true;
      void Deliver_To_Receivers(task, "", nowMs() + 1000, Iris_Wait_Timeout_Text);
    }, Iris_Wait_Limit_Ms);
    task.waitTimer.unref?.();

    waitingTasks.push(task);
    Pump_Queue();
    return true;
  };

  const Iris_Dispose = async () => {
    disposed = true;
    for (const item of waitingTasks.splice(0, waitingTasks.length)) {
      if (item.waitTimer) clearTimeout(item.waitTimer);
      item.waitTimer = null;
      item.done = true;
      item.sealed = true;
      item.receivers.length = 0;
    }
    if (activeTask) {
      activeTask.sealed = true;
      try {
        activeTask.abortCtrl?.abort?.("iris_dispose");
      } catch {}
    }
    await mediaTools.Dispose();
  };

  const Resolve_Link = async (link) => {
    const platform = Platform_Of(link);
    const runner = Iris_Providers[platform];
    if (!runner) {
      const err = new Error("这个链接目前还不在支持范围里，只认抖音、快手、B站");
      err.code = "iris_platform";
      throw err;
    }
    const parsed = await runner(link);
    return { ...parsed, sourceLink: link };
  };

  const Get_Queue_Snapshot = () => {
    const now = nowMs();
    const caps = Resolve_Tier_Caps();
    return {
      disposed,
      caps,
      active: activeTask ? { id: activeTask.id, key: activeTask.key, sealed: activeTask.sealed, receiverCount: activeTask.receivers.length } : null,
      waitingCount: waitingTasks.length,
      waiting: waitingTasks.map((t) => ({
        id: t.id,
        key: t.key,
        tier: Classify_Tier(t.durationS, t.bytes),
        waitS: Math.max(0, (now - t.createdAt) / 1000),
        estimateS: Estimate_Task_Sec(t),
        receiverCount: t.receivers.length
      }))
    };
  };

  const Base_Plugin = ctx.plugin || globalThis.plugin || class {
    constructor(cfg) {
      Object.assign(this, cfg);
    }
  };

  class IrisCommands extends Base_Plugin {
    constructor() {
      super({
        name: "『咕咕牛』视频解析",
        event: "message",
        priority: 42,
        rule: Iris_Rules
      });
    }

    _Video_Segment(url) {
      return Build_Video_Segment(url);
    }

    async _Notify(e, text = Iris_Fail_Text) {
      await Reply_Brief(e, text);
    }

    async _Prepare(e, parsed) {
      const address = parsed?.videoUrl ?? "";
      if (!address) return { address: "", file: "", stage: "none" };
      const fallbackS = Iris_Duration_S(parsed?.durationS);
      const tools = await Iris_Ffmpeg_Of();
      if (!tools) {
        if (fallbackS > Iris_Max_Send_S) throw Object.assign(new Error("这台机器没有可用的 ffmpeg"), { code: "iris_media_tool" });
        return { address, file: "", stage: "direct" };
      }
      if (!(await Ananke?.mkdirs?.(Iris_Work_Dir())) && !Ananke) await fsPromises.mkdir(Iris_Work_Dir(), { recursive: true }).catch(() => {});
      let media;
      try {
        media = await mediaTools.Produce({
          bin: tools.ffmpeg,
          ffprobe: tools.ffprobe,
          url: address,
          workDir: Iris_Work_Dir(),
          fallbackS,
          removeFn: Iris_Remove_File
        });
      } catch (err) {
        if (err?.code === "iris_media_probe") {
          if (fallbackS > Iris_Max_Send_S) throw err;
          return { address, file: "", stage: "direct" };
        }
        throw err;
      }
      if (!media.file) return { address, file: "", stage: "direct" };
      return { address, file: media.file, stage: media.stage, durationS: media.durationS, bytes: media.bytes, originalBytes: media.originalBytes };
    }

    async _Deliver_Images(e, parsed) {
      const urls = Array.isArray(parsed?.images) ? parsed.images : [];
      const segs = urls.map((url) => Build_Image_Segment(url)).filter(Boolean);
      if (segs.length === 0) return false;
      const caption = Clip_Caption(parsed?.caption);
      const Reply_Ok = async (payload) => {
        if (typeof e?.reply !== "function") return false;
        try {
          const res = await e.reply(payload);
          return res !== false && !res?.error?.length;
        } catch {
          return false;
        }
      };
      if (segs.length <= Iris_Image_Direct_Max) {
        if (segs.length === 1 && !caption) return await Reply_Ok(segs[0]);
        const payload = caption ? [...segs, `\n${caption}`] : [...segs];
        return await Reply_Ok(payload);
      }
      const nodes = caption ? [caption, ...segs] : [...segs];
      const Title_Map = {
        "抖音": `抖音图文（共 ${segs.length} 张）`,
        "快手": `快手图集（共 ${segs.length} 张）`
      };
      const title = Title_Map[parsed?.platform] ?? `图文（共 ${segs.length} 张）`;
      let forwarded = false;
      try {
        if (typeof Pheme?.forward === "function") {
          const res = await Pheme.forward(e, nodes, title);
          forwarded = res !== false && !res?.error?.length;
        }
      } catch {
        forwarded = false;
      }
      if (forwarded) return true;
      return await Reply_Ok(segs[0]);
    }

    async _Deliver(e, parsed) {
      return Enqueue_Or_Deliver(e, parsed, parsed?.sourceLink || "");
    }

    async VideoParse(e) {
      if (!Switch_On()) return false;
      const raw = Unescape_Json_Text(String(e.msg ?? ""));
      if (raw.trimStart().startsWith("#")) return false;
      const link = Extract_Platform_Link(raw);
      if (!link) return false;
      const platform = Platform_Of(link);
      if (!Platform_Switch_On(platform)) return false;
      try {
        const parsed = await Resolve_Link(link);
        if (parsed?.images?.length) {
          const delivered = await this._Deliver_Images(e, parsed);
          if (!delivered) await this._Notify(e, Iris_Image_Fail_Text);
          return true;
        }
        const delivered = await this._Deliver(e, parsed);
        if (!delivered) await this._Notify(e);
      } catch (err) {
        const mediaFail =
          err?.code === "iris_media_tool"
            ? Iris_No_Ffmpeg_Text
            : err?.code === "iris_media_novideo"
              ? Iris_Fail_Text
              : err?.code?.startsWith?.("iris_media_")
                ? `${Iris_Media_Fail_Text}：${err.message}`
                : "";
        await this._Notify(e, mediaFail || Iris_Fail_Text);
      }
      return true;
    }
  }

  const IrisSource = {
    PluginClass: IrisCommands,
    rules: Iris_Rules,
    resolve: Resolve_Link,
    dispose: Iris_Dispose,
    terminate: Iris_Dispose,
    getQueueSnapshot: Get_Queue_Snapshot
  };
  return IrisSource;
}

export default { Iris, Iris_Rules };
