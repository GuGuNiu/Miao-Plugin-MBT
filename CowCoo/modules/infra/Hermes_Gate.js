export const Header_Lookup_Of = (headers) => (name) => {
  const key = String(name || "").toLowerCase();
  for (const [raw, value] of Object.entries(headers || {})) {
    if (String(raw).toLowerCase() === key) return Array.isArray(value) ? value.join(", ") : String(value);
  }
  return null;
};

const Transport_Error_Of = (Res) => {
  const err = new Error(Res?.error?.message || "网络请求失败");
  if (Res?.error?.code) err.code = Res.error.code;
  if (Number.isFinite(Res?.status)) err.status = Res.status;
  if (Res?.error?.phase) err.phase = Res.error.phase;
  if (typeof Res?.error?.retriable === "boolean") err.retriable = Res.error.retriable;
  if (Number.isFinite(Res?.attempts)) err.attempts = Res.attempts;
  if (Res?.error) err.cause = Res.error;
  return err;
};

export function Require_Hermes(Hermes, Hades = null) {
  if (typeof Hermes?.request === "function") return Hermes;
  const err = new Error("网络请求核心未注入");
  err.code = "E_Hermes_Unavailable";
  Hades?.E?.("网络请求模块加载失败:", err);
  throw err;
}

export async function Hermes_Stream_Fetch(Hermes, Url, Opts = {}) {
  Require_Hermes(Hermes);
  const Res = await Hermes.request(Url, { ...Opts, retries: 0, streamRaw: true });
  if (!Res.success) throw Transport_Error_Of(Res);
  return {
    ok: Res.status >= 200 && Res.status < 300,
    status: Res.status,
    headers: { get: Header_Lookup_Of(Res.headers) },
    body: Res.stream,
    finalUrl: Res.finalUrl || Url
  };
}

export async function Hermes_Text_Fetch(Hermes, Url, Opts = {}) {
  Require_Hermes(Hermes);
  const Res = await Hermes.request(Url, { ...Opts, buffer: false });
  if (!Res.success) throw Transport_Error_Of(Res);
  return {
    ok: Res.status >= 200 && Res.status < 300,
    status: Res.status,
    headers: { get: Header_Lookup_Of(Res.headers) },
    finalUrl: Res.finalUrl || Url,
    text: async () => String(Res.body ?? ""),
    json: async () => JSON.parse(Res.body)
  };
}

export async function Hermes_Json_Fetch(Hermes, Url, Opts = {}) {
  Require_Hermes(Hermes);
  const Res = await Hermes.request(Url, { ...Opts, buffer: false });
  if (!Res.success) throw Transport_Error_Of(Res);
  return {
    ok: Res.status >= 200 && Res.status < 300,
    status: Res.status,
    headers: { get: Header_Lookup_Of(Res.headers) },
    finalUrl: Res.finalUrl || Url,
    json: async () => JSON.parse(Res.body),
    text: async () => String(Res.body ?? "")
  };
}

export function Stream_Fetcher_Of(Hermes) {
  Require_Hermes(Hermes);
  return (Url, Opts) => Hermes_Stream_Fetch(Hermes, Url, Opts);
}

export function Text_Fetcher_Of(Hermes) {
  Require_Hermes(Hermes);
  return (Url, Opts) => Hermes_Text_Fetch(Hermes, Url, Opts);
}

export function Json_Fetcher_Of(Hermes) {
  Require_Hermes(Hermes);
  return (Url, Opts) => Hermes_Json_Fetch(Hermes, Url, Opts);
}
