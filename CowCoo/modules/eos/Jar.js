import { Auth_Cookie_Pat } from "./Site.js";

export function CookieJar(seed = null) {
  const entries = new Map();

  const Read_Expiry = (segments) => {
    let maxAge = null;
    let expiresAt = null;
    for (const segment of segments) {
      const text = String(segment ?? "").trim();
      if (!text) continue;
      const equalAt = text.indexOf("=");
      const key = (equalAt < 0 ? text : text.slice(0, equalAt)).trim().toLowerCase();
      const value = equalAt < 0 ? "" : text.slice(equalAt + 1).trim();
      if (key === "max-age") {
        const seconds = Number(value);
        if (Number.isFinite(seconds)) maxAge = seconds;
      } else if (key === "expires") {
        const stamp = Date.parse(value);
        if (Number.isFinite(stamp)) expiresAt = stamp;
      }
    }
    if (maxAge !== null) return maxAge <= 0 ? 0 : Date.now() + maxAge * 1000;
    if (expiresAt !== null) return expiresAt;
    return Number.POSITIVE_INFINITY;
  };

  const Apply_One = (rawHeader) => {
    const text = String(rawHeader ?? "").trim();
    if (!text) return;
    const segments = text.split(";");
    const head = String(segments.shift() ?? "");
    const equalAt = head.indexOf("=");
    if (equalAt <= 0) return;
    const name = head.slice(0, equalAt).trim();
    const value = head.slice(equalAt + 1).trim();
    if (!name) return;
    if (!value) {
      entries.delete(name);
      return;
    }
    const expiresAt = Read_Expiry(segments);
    if (expiresAt <= Date.now()) {
      entries.delete(name);
      return;
    }
    entries.set(name, { value, expiresAt });
  };

  const Live_Value = (name) => {
    const entry = entries.get(name);
    if (!entry) return "";
    if (entry.expiresAt <= Date.now()) {
      entries.delete(name);
      return "";
    }
    return entry.value;
  };

  const setCookies = (requestUrl, setCookieHeaders) => {
    const list = Array.isArray(setCookieHeaders) ? setCookieHeaders : setCookieHeaders ? [setCookieHeaders] : [];
    for (const header of list) Apply_One(header);
  };

  const getHeader = () => {
    const parts = [];
    for (const name of Array.from(entries.keys())) {
      const value = Live_Value(name);
      if (!value) continue;
      parts.push(`${name}=${value}`);
    }
    return parts.join("; ");
  };

  const clear = () => {
    entries.clear();
  };

  const toJSON = () => {
    const result = {};
    for (const name of Array.from(entries.keys())) {
      const value = Live_Value(name);
      if (!value) continue;
      result[name] = value;
    }
    return result;
  };

  const load = (source = null) => {
    entries.clear();
    if (!source || typeof source !== "object") return;
    for (const name of Object.keys(source)) {
      const value = String(source[name] ?? "");
      if (!name || !value) continue;
      entries.set(name, { value, expiresAt: Number.POSITIVE_INFINITY });
    }
  };

  const hasAuth = () => {
    for (const name of Array.from(entries.keys())) {
      if (!Auth_Cookie_Pat.test(name)) continue;
      if (Live_Value(name)) return true;
    }
    return false;
  };

  load(seed);

  return {
    setCookies,
    getHeader,
    clear,
    toJSON,
    load,
    hasAuth,
    get size() {
      return toJSON().size === undefined ? Object.keys(toJSON()).length : Object.keys(toJSON()).length;
    }
  };
}
