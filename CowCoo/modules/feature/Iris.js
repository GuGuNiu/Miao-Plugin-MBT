import { Resolve_Hades } from "../infra/Hades.js";

const Iris_Timeout_Ms = 12000;
const Iris_Scan_Max = 240000;
const Iris_Ua_Iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const Iris_Ua_Pc = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";
const Iris_Ua_App = "com.ss.android.ugc.aweme/170400 (Linux; U; Android 13; zh_CN; Pixel 6; Build/TQ3A.230805.001; Cronet/58.0.2991.0)";
const Iris_Douyin_Feed_List = ["https://api-hl.amemv.com", "https://aweme.snssdk.com", "https://api.amemv.com"];
const Iris_Douyin_Feed_Query = "?aid=1128&version_code=170400&device_platform=android&device_type=Pixel%206&os_version=13&aweme_id=";
const Iris_Link_Pat = /https?:\/\/[^\s"'<>()（）【】「」《》，。！？、]+/i;
const Iris_Bv_Pat = /BV[0-9A-Za-z]{10}/;
const Iris_Av_Pat = /\bav(\d+)\b/i;
const Iris_Aweme_Pat = /(?:video|note|share\/video|share\/note|modal_id=)\/?(\d{15,20})/;
const Iris_Douyin_Digit_Pat = /\d{18,20}/;
const Iris_Kuaishou_Pat = /(?:short-video|fw\/photo|photo|photoId=)[\/=]?([0-9A-Za-z_-]{8,})/i;
const Iris_Douyin_Work_Pat = /(?:video|note|share\/video|share\/note)\/\d{15,20}|modal_id=\d{15,20}/i;
const Iris_Kuaishou_F_Pat = /\/f\/([0-9A-Za-z_-]{8,})/i;
const Iris_Short_Link_Pat = /^https?:\/\/(v\.douyin\.com|v\.kuaishou\.com|v\.m\.gifshow\.com)\/([0-9A-Za-z_-]+)/i;
const Iris_Bare_Pat = /(?<![A-Za-z0-9._\/-])((?:[A-Za-z0-9-]+\.)*(?:douyin|kuaishou|gifshow|chenzhongtech)\.com[\/?][^\s"'<>()（）【】「」《》，。！？、]*)/i;
const Iris_Douyin_Short_List = ["v.douyin.com"];
const Iris_Kuaishou_Short_List = ["v.kuaishou.com", "v.m.gifshow.com"];
const Iris_Link_Tail_Pat = /[)\]"'】》。，、！？；：.,;:!]+$/;
const Iris_Link_Char_Pat = /[^A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]/;
const Bili_Enable = false;
const Iris_Host_List = ["douyin.com", "kuaishou.com", "chenzhongtech.com", "gifshow.com"].concat(Bili_Enable ? ["bilibili.com", "b23.tv", "bili2233.cn", "bili22.cn", "bili33.cn", "bili23.cn"] : []);
const Iris_Host_Pat = new RegExp(`(?:${Iris_Host_List.map((host) => host.replace(/\./g, "\\.")).join("|")})`, "i");
const Iris_Detect_Source = Bili_Enable ? `${Iris_Host_Pat.source}|${Iris_Bv_Pat.source}` : Iris_Host_Pat.source;
const Iris_Detect_Pat = new RegExp(`(?:${Iris_Detect_Source})`, "i");
const Iris_Switch_Key = "VideoParse_Ops";
const Iris_Log_Cooldown_Ms = 60000;
const Iris_Fail_Text = "视频没解析出来，稍后再发一次";
const Iris_Rules = [{ reg: Iris_Detect_Pat, fnc: "VideoParse", log: false }];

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
  let scanned = 0;
  while (queue.length) {
    const node = queue.shift();
    if (!node || typeof node !== "object" || seen.has(node)) continue;
    seen.add(node);
    scanned++;
    if (scanned > Iris_Scan_Max) return null;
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
  if (Bili_Enable && (Iris_Bv_Pat.test(link) || Iris_Av_Pat.test(link))) return true;
  return false;
}

function Extract_Link(text) {
  const raw = String(text ?? "");
  const hit = raw.match(Iris_Link_Pat)?.[0] ?? "";
  const trimmed = Clean_Link(Trim_Link(hit));
  if (trimmed) return trimmed;
  const bv = raw.match(Iris_Bv_Pat)?.[0] ?? "";
  if (bv) return `https://www.bilibili.com/video/${bv}`;
  const aweme = raw.match(Iris_Aweme_Pat)?.[1] ?? "";
  if (aweme) return `https://www.douyin.com/video/${aweme}`;
  return "";
}

function Platform_Of(link) {
  const host = Host_Of(link);
  if (host.includes("douyin.com")) return "douyin";
  if (host.includes("kuaishou.com") || host.includes("chenzhongtech.com") || host.includes("gifshow.com")) return "kuaishou";
  if (Bili_Enable && (host.includes("bilibili.com") || host.includes("b23.tv") || host.includes("bili2233.cn") || host.includes("bili22.cn") || host.includes("bili33.cn") || host.includes("bili23.cn"))) return "bilibili";
  if (Bili_Enable && (Iris_Bv_Pat.test(link) || Iris_Av_Pat.test(link))) return "bilibili";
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

async function Iris_Ua_Pick(platform, fallback) {
  try {
    const picked = await Iris_Ua_Source?.(platform);
    return typeof picked === "string" && picked.length > 0 ? picked : fallback;
  } catch {
    return fallback;
  }
}

async function Fetch_Text(targetUrl, options = {}) {
  const { ua: givenUa, headers = {}, timeoutMs = Iris_Timeout_Ms } = options;
  const ua = givenUa || (await Iris_Ua_Pick("ios", Iris_Ua_Iphone));
  if (!Iris_Hermes?.request) {
    const fail = new Error("网络请求没成功：网络通道还没准备好");
    fail.code = "iris_network";
    throw fail;
  }
  try {
    const res = await Iris_Hermes.request(targetUrl, {
      headers: {
        "user-agent": ua,
        accept: "text/html,application/json;q=0.9,*/*;q=0.8",
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
        ...headers
      },
      timeout: timeoutMs,
      buffer: false,
      retries: 0
    });
    if (!res?.success) {
      const fail = new Error(`网络请求没成功：${res?.error?.message ?? `HTTP ${res?.status ?? 0}`}`);
      fail.code = "iris_network";
      throw fail;
    }
    return { status: res.status, text: String(res.body ?? ""), url: res.finalUrl || targetUrl };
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

async function Follow_Redirect(link, ua) {
  const res = await Fetch_Text(link, { ua });
  return res.url || link;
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
  const finalUrl = await Follow_Redirect(link, await Iris_Ua_Pick("windows", Iris_Ua_Pc));
  const finalBv = finalUrl.match(Iris_Bv_Pat)?.[0] ?? "";
  if (finalBv) return { bvid: finalBv, aid: "", page: Bili_Page(finalUrl) };
  const finalAid = finalUrl.match(Iris_Av_Pat)?.[1] ?? "";
  if (finalAid) return { bvid: "", aid: finalAid, page: Bili_Page(finalUrl) };
  const err = new Error("链接里没有解析出 B 站视频号");
  err.code = "iris_bili_id";
  throw err;
}

async function Bili_Resolve(link) {
  const located = await Bili_Locate(link);
  const query = located.bvid ? `bvid=${located.bvid}` : `aid=${located.aid}`;
  const view = await Fetch_Json(`https://api.bilibili.com/x/web-interface/view?${query}`, { ua: await Iris_Ua_Pick("windows", Iris_Ua_Pc), headers: { referer: "https://www.bilibili.com/" } });
  if (view?.code !== 0) throw Bili_Fail(view, "B站视频信息");
  const data = view.data ?? {};
  const pages = Array.isArray(data.pages) ? data.pages : [];
  const page = pages[Math.min(located.page, pages.length) - 1] ?? pages[0] ?? {};
  const cid = page.cid ?? data.cid;
  const bvid = data.bvid ?? located.bvid;
  if (!cid) {
    const err = new Error("没拿到 B 站视频的分片编号，这条可能是付费或分区受限");
    err.code = "iris_bili_cid";
    throw err;
  }
  const spi = await Fetch_Json("https://api.bilibili.com/x/frontend/finger/spi", { ua: await Iris_Ua_Pick("windows", Iris_Ua_Pc), headers: { referer: "https://www.bilibili.com/" } }).catch(() => null);
  const buvid3 = spi?.data?.b_3 ?? "";
  const buvid4 = spi?.data?.b_4 ?? "";
  const cookie = buvid3 ? `buvid3=${buvid3}${buvid4 ? `; buvid4=${buvid4}` : ""}` : "";
  const playQuery = `bvid=${bvid}&cid=${cid}&qn=64&fnver=0&fourk=0&platform=html5&high_quality=1`;
  const playHeaders = { referer: `https://www.bilibili.com/video/${bvid}` };
  if (cookie) playHeaders.cookie = cookie;
  const play = await Fetch_Json(`https://api.bilibili.com/x/player/playurl?${playQuery}`, { ua: await Iris_Ua_Pick("windows", Iris_Ua_Pc), headers: playHeaders });
  if (play?.code !== 0) throw Bili_Fail(play, "B站播放地址");
  const durl = Array.isArray(play.data?.durl) ? play.data.durl : [];
  const address = durl[0]?.url ?? "";
  if (!address) {
    const err = new Error("B 站没有给出可直接播放的地址，这条可能限地区或会员");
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
    note: durl.length > 1 ? `该视频共 ${durl.length} 段分片，这里给出第 1 段直链` : ""
  };
}

function Kuaishou_Id(link) {
  const raw = Iris_Kuaishou_Pat.exec(link)?.[1] ?? Iris_Kuaishou_F_Pat.exec(link)?.[1] ?? "";
  return /^[0-9A-Za-z_-]{8,}$/.test(raw) ? raw : "";
}

async function Kuaishou_Locate(link) {
  const direct = Kuaishou_Id(link);
  if (direct) return direct;
  for (const ua of [await Iris_Ua_Pick("windows", Iris_Ua_Pc), await Iris_Ua_Pick("ios", Iris_Ua_Iphone)]) {
    const finalUrl = await Follow_Redirect(link, ua).catch(() => "");
    const id = Kuaishou_Id(finalUrl);
    if (id) return id;
  }
  return "";
}

function Kuaishou_Is_Photo(node) {
  if (Array.isArray(node)) return false;
  if (Array.isArray(node.mainMvUrls)) return true;
  if (node.manifest) return true;
  return Boolean(node.caption) && Boolean(node.coverUrls);
}

function Kuaishou_Build(photo, photoId, albumCount) {
  const videos = Normalize_Urls(photo.mainMvUrls ?? photo.manifest?.adaptationSet ?? photo.manifest);
  const cover = Normalize_Urls(photo.coverUrls)[0] ?? "";
  const address = videos[0] ?? "";
  return {
    platform: "快手",
    title: photo.caption || `快手作品 ${photoId}`,
    author: photo.userName ?? photo.userEid ?? "",
    cover,
    videoUrl: address,
    quality: "",
    note: address ? "" : albumCount > 0 ? `这是图集作品，共 ${albumCount} 张图片，没有视频直链` : "这条作品没有给出视频直链"
  };
}

async function Kuaishou_Resolve(link) {
  const photoId = await Kuaishou_Locate(link);
  if (!photoId) {
    const err = new Error("链接里没有解析出快手作品号");
    err.code = "iris_ks_id";
    throw err;
  }
  const routes = [`https://v.m.chenzhongtech.com/fw/photo/${photoId}`, `https://m.gifshow.com/fw/photo/${photoId}`];
  const reasons = [];
  for (const route of routes) {
    let res = null;
    try {
      res = await Fetch_Text(route, { ua: await Iris_Ua_Pick("ios", Iris_Ua_Iphone) });
    } catch (err) {
      reasons.push(err?.message ?? "连不上服务器");
      continue;
    }
    if (res.status !== 200) {
      reasons.push(`HTTP ${res.status}`);
      continue;
    }
    const state = Balanced_Json(res.text, "window.INIT_STATE") ?? Balanced_Json(res.text, "__APOLLO_STATE__");
    const photo = state ? Deep_Find(state, Kuaishou_Is_Photo) : null;
    if (!photo) {
      reasons.push("页面里没有作品数据");
      continue;
    }
    const atlasNode = Deep_Find(state, (node) => Array.isArray(node?.atlas?.list));
    return Kuaishou_Build(photo, photoId, atlasNode?.atlas?.list?.length ?? 0);
  }
  const err = new Error(`快手页面没有返回作品数据（${Join_Reasons(reasons)}）`);
  err.code = "iris_ks_empty";
  throw err;
}

function Douyin_Id(link) {
  return Iris_Aweme_Pat.exec(link)?.[1] ?? Iris_Douyin_Digit_Pat.exec(link)?.[0] ?? "";
}

function Douyin_Is_Bucket(node) {
  if (Array.isArray(node)) return false;
  const list = node.item_list ?? node.aweme_list;
  return Array.isArray(list) && list.length > 0;
}

function Douyin_Build(item, itemId) {
  const video = item.video ?? {};
  const address = video.play_addr ?? video.play_addr_h264 ?? video.download_addr ?? video.bit_rate?.[0]?.play_addr ?? {};
  const raw = Normalize_Urls(address.url_list ?? address)[0] ?? "";
  const images = Normalize_Urls(item.images);
  const width = Number(video.width ?? 0);
  const height = Number(video.height ?? 0);
  const short = width > 0 && height > 0 ? Math.min(width, height) : height;
  return {
    platform: "抖音",
    title: item.desc ?? `抖音作品 ${itemId}`,
    author: item.author?.nickname ?? "",
    cover: Normalize_Urls(video.cover?.url_list ?? video.origin_cover?.url_list)[0] ?? "",
    videoUrl: raw.replace(/playwm/g, "play"),
    quality: short > 0 ? `${short}P` : "",
    note: raw ? "" : images.length ? `这是图文作品，共 ${images.length} 张图片，没有视频直链` : ""
  };
}

function Douyin_Match(json, itemId) {
  const list = json?.aweme_list ?? (json?.aweme_detail ? [json.aweme_detail] : []);
  if (!Array.isArray(list)) return null;
  return list.find((node) => String(node?.aweme_id ?? "") === itemId) ?? null;
}

async function Douyin_Feed(itemId, reasons) {
  for (const host of Iris_Douyin_Feed_List) {
    const targetUrl = `${host}/aweme/v1/feed/${Iris_Douyin_Feed_Query}${itemId}`;
    try {
      const res = await Fetch_Text(targetUrl, { ua: Iris_Ua_App, headers: { accept: "application/json" } });
      if (res.status !== 200) {
        reasons.push(`作品接口 HTTP ${res.status}`);
        continue;
      }
      const item = Douyin_Match(Safe_Json(res.text), itemId);
      if (!item) {
        reasons.push("作品接口没有返回这条作品");
        continue;
      }
      return item;
    } catch (err) {
      reasons.push(err?.message ?? "连不上服务器");
    }
  }
  return null;
}

async function Douyin_Resolve(link) {
  const itemId = Douyin_Id(link) || Douyin_Id(await Follow_Redirect(link, await Iris_Ua_Pick("ios", Iris_Ua_Iphone)));
  if (!itemId) {
    const err = new Error("链接里没有解析出抖音作品号");
    err.code = "iris_dy_id";
    throw err;
  }
  const reasons = [];
  const feedItem = await Douyin_Feed(itemId, reasons);
  if (feedItem) return Douyin_Build(feedItem, itemId);
  const routes = [`https://www.iesdouyin.com/share/video/${itemId}/`, `https://m.douyin.com/share/video/${itemId}`, `https://www.iesdouyin.com/share/note/${itemId}/`];
  for (const route of routes) {
    let res = null;
    try {
      res = await Fetch_Text(route, { ua: await Iris_Ua_Pick("ios", Iris_Ua_Iphone) });
    } catch (err) {
      reasons.push(err?.message ?? "连不上服务器");
      continue;
    }
    if (res.status !== 200) {
      reasons.push(`HTTP ${res.status}`);
      continue;
    }
    if (res.text.includes("验证码中间页")) {
      reasons.push("平台要求先验证");
      continue;
    }
    const state = Balanced_Json(res.text, "window._ROUTER_DATA");
    const bucket = state ? Deep_Find(state, Douyin_Is_Bucket) : null;
    const item = bucket?.item_list?.[0] ?? bucket?.aweme_list?.[0] ?? null;
    if (!item) {
      reasons.push("分享页里没有作品数据");
      continue;
    }
    return Douyin_Build(item, itemId);
  }
  const err = new Error(`抖音没有返回这条作品（${Join_Reasons(reasons)}），可能是作品删了，或者平台临时不让未登录读取`);
  err.code = "iris_dy_empty";
  throw err;
}

const Iris_Providers = { bilibili: Bili_Resolve, kuaishou: Kuaishou_Resolve, douyin: Douyin_Resolve };

export function Iris(ctx = {}) {
  const { getCore, Pheme, MiaoPluginMBT, DFC, Hermes = null, UA_Pool = null } = ctx;
  Iris_Hermes = Hermes || Iris_Hermes;
  Iris_Ua_Source = UA_Pool || Iris_Ua_Source;

  const Switch_On = () => (MiaoPluginMBT?.MBTConfig?.[Iris_Switch_Key] ?? DFC?.[Iris_Switch_Key] ?? true) === true;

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

  class IrisCommands extends plugin {
    constructor() {
      super({
        name: "『咕咕牛』视频解析",
        dsc: "抖音快手链接自动解析（免登录）",
        event: "message",
        priority: 42,
        rule: Iris_Rules
      });
      this.logger = Resolve_Hades(ctx, getCore?.());
      this._LogAt = 0;
    }

    _Note(msg, err) {
      const now = Date.now();
      if (now - this._LogAt < Iris_Log_Cooldown_Ms) return;
      this._LogAt = now;
      this.logger.D(`${msg}: ${err?.message ?? err}`);
    }

    _Log_Send(err) {
      const error = err instanceof Error ? err : new Error(String(err ?? "未知错误"));
      this.logger.E("视频发送失败:", error);
    }

    _Video_Segment(url) {
      const seg = globalThis.segment;
      return typeof seg?.video === "function" ? seg.video(url) : null;
    }

    async _Notify(e) {
      await Pheme?.quote?.(e, Iris_Fail_Text);
    }

    async _Deliver(e, parsed) {
      const address = parsed?.videoUrl ?? "";
      if (!address) return false;
      const media = this._Video_Segment(address);
      if (!media) return false;
      let res;
      try {
        res = await e.reply(media);
      } catch (err) {
        this._Log_Send(err);
        return false;
      }
      if (res?.error?.length) {
        this._Log_Send(res.error[0]);
        return false;
      }
      return true;
    }

    async VideoParse(e) {
      if (!Switch_On()) return false;
      const raw = Unescape_Json_Text(String(e.msg ?? ""));
      if (raw.trimStart().startsWith("#")) return false;
      const link = Extract_Platform_Link(raw);
      if (!link) return false;
      try {
        const parsed = await Resolve_Link(link);
        const delivered = await this._Deliver(e, parsed);
        if (!delivered) await this._Notify(e);
      } catch (err) {
        this._Note("视频解析失败", err);
        await this._Notify(e);
      }
      return true;
    }
  }

  const IrisSource = { PluginClass: IrisCommands, rules: Iris_Rules, resolve: Resolve_Link };
  return IrisSource;
}

export default { Iris, Iris_Rules };
