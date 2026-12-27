import path from "node:path";
import fs from "node:fs";
import { Resolve_Hades } from "../infra/Hades.js";

const Owner_Z_Reg = /^[zZ]([1-9][0-9]{4,14})$/;
const Owner_Prefix_Reg = /^(?:qq|uin|user|[1-9][0-9]{4,14})[:：]([1-9][0-9]{4,14})$/i;
const Owner_Id_Reg = /^[1-9][0-9]{4,14}$/;
const Send_Timeout_Ms = 15000;

const Send_With_Signal = (promise, signal = null, timeoutMs = Send_Timeout_Ms) => {
  const timeoutSignal = AbortSignal.timeout(Math.max(100, Number(timeoutMs) || Send_Timeout_Ms));
  const combined = signal && typeof AbortSignal.any === "function" ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
  if (combined.aborted) {
    return Promise.reject(combined.reason instanceof Error ? combined.reason : new Error("发送已取消"));
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      reject(combined.reason instanceof Error ? combined.reason : new Error("发送已取消"));
    };
    combined.addEventListener("abort", onAbort, { once: true });
    Promise.resolve(promise).then(
      (value) => {
        if (settled) return;
        settled = true;
        combined.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        combined.removeEventListener("abort", onAbort);
        reject(error);
      }
    );
  });
};

export function MasterMsg(ctx = {}) {
  const { common, yaml, getYzPath } = ctx;

  const flatten = (value, out = []) => {
    if (value === null || value === undefined) return out;
    if (Array.isArray(value)) {
      for (const item of value) flatten(item, out);
      return out;
    }
    if (typeof value === "object") {
      for (const item of Object.values(value)) flatten(item, out);
      return out;
    }
    const text = String(value).trim();
    text && out.push(text);
    return out;
  };

  const normalizeOwner = (raw) => {
    let id = String(raw ?? "").trim();
    if (!id) return "";
    const z = Owner_Z_Reg.exec(id);
    if (z) id = z[1];
    const prefixed = Owner_Prefix_Reg.exec(id);
    if (prefixed) id = prefixed[1];
    return Owner_Id_Reg.test(id) ? id : "";
  };

  const selfIds = (e) => {
    const ids = new Set();
    e?.self_id && ids.add(String(e.self_id));
    if (typeof Bot === "undefined") return ids;
    const uins = Bot.uin;
    typeof uins === "string" || typeof uins === "number"
      ? ids.add(String(uins))
      : uins && typeof uins[Symbol.iterator] === "function"
        ? Array.from(uins).forEach((uin) => ids.add(String(uin)))
        : null;
    for (const id of Object.keys(Bot.bots ?? {})) ids.add(String(id));
    return ids;
  };

  const yamlOwners = () => {
    try {
      const yzPath = typeof getYzPath === "function" ? getYzPath() : "";
      if (!yzPath) return [];
      const configPath = path.join(yzPath, "config", "config", "other.yaml");
      if (!fs.existsSync(configPath)) return [];
      const parser = typeof yaml?.parse === "function" ? yaml.parse : typeof yaml?.load === "function" ? yaml.load : null;
      const data = parser ? parser(fs.readFileSync(configPath, "utf-8")) : null;
      return [...flatten(data?.masterQQ), ...flatten(data?.master)];
    } catch {
      return [];
    }
  };

  const sleep = (ms, signal = null) =>
    new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason instanceof Error ? signal.reason : new Error("发送已取消"));
        return;
      }
      let timer = null;
      const onAbort = () => {
        if (timer) clearTimeout(timer);
        reject(signal?.reason instanceof Error ? signal.reason : new Error("发送已取消"));
      };
      if (signal) signal.addEventListener("abort", onAbort, { once: true });
      timer = setTimeout(() => {
        if (signal) signal.removeEventListener("abort", onAbort);
        resolve();
      }, ms);
    });

  const resolveOwners = (e = null) => {
    try {
      if (typeof Bot === "undefined") return [];
      const localSelfIds = selfIds(e);
      const sources = [flatten(Bot.getConfig?.("masterQQ")), flatten(Bot.getConfig?.("master")), flatten(Bot.master), yamlOwners()];
      for (const source of sources) {
        const owners = [];
        for (const raw of source) {
          const id = normalizeOwner(raw);
          if (!id || owners.includes(id) || localSelfIds.has(id)) continue;
          owners.push(id);
        }
        if (owners.length) return owners;
      }
      return [];
    } catch {
      return [];
    }
  };

  const isReady = () => {
    try {
      if (typeof Bot === "undefined") return false;
      if (typeof Bot.isReady === "boolean") return Bot.isReady;
      const uins = Bot.uin;
      if (typeof uins === "string" || typeof uins === "number") return !!uins;
      if (uins && typeof uins[Symbol.iterator] === "function") return Array.from(uins).length > 0;
      return Bot.bots && typeof Bot.bots === "object" ? Object.keys(Bot.bots).length > 0 : true;
    } catch {
      return false;
    }
  };

  const waitReady = async (waitMs, signal = null) => {
    if (isReady()) return true;
    if (!waitMs) return false;
    if (signal?.aborted) return false;
    const deadline = Date.now() + Math.max(0, Number(waitMs) || 0);
    if (typeof Bot !== "undefined" && typeof Bot.ready === "function") {
      try {
        await Promise.race([Bot.ready(), sleep(Math.max(1000, Number(waitMs) || 0), signal)]);
      } catch {}
    }
    while (!isReady() && Date.now() < deadline && !signal?.aborted) await sleep(250, signal).catch(() => {});
    return isReady();
  };

  const sendTo = async (owner, msg, signal = null) => {
    if (typeof Bot === "undefined") return { ok: false, reason: "bot_not_ready" };
    if (signal?.aborted) return { ok: false, reason: "cancelled", retriable: false };
    const user = typeof Bot.pickUser === "function" ? Bot.pickUser(owner) : null;
    try {
      if (user && typeof user.sendMsg === "function") {
        const result = await Send_With_Signal(user.sendMsg(msg), signal);
        return result === false ? { ok: false, reason: "send_rejected" } : { ok: true, reason: "" };
      }
      if (typeof Bot.sendMasterMsg === "function") {
        const result = await Send_With_Signal(Bot.sendMasterMsg(msg, [String(owner)], 0), signal);
        return result === false ? { ok: false, reason: "send_rejected" } : { ok: true, reason: "" };
      }
    } catch (err) {
      if (err?.name === "TimeoutError") return { ok: false, reason: "send_timeout", ambiguous: true, retriable: false };
      if (err?.name === "AbortError" || signal?.aborted) return { ok: false, reason: "send_aborted", ambiguous: true, retriable: false };
      return { ok: false, reason: err?.message || "send_error" };
    }
    return { ok: false, reason: "user_unavailable" };
  };

  async function oshirase(msg, e = null, delay = 0, options = {}) {
    const opts = options && typeof options === "object" ? options : {};
    const Hades = Resolve_Hades(ctx, opts.logger);
    const signal = opts.signal ?? null;
    const one = opts.one === true;
    const attempts = Math.max(1, Math.min(5, Number(opts.attempts) || 1));
    const waitMs = Math.max(0, Number(opts.waitMs) || 0);
    const at = Date.now();
    const owners = resolveOwners(e);

    if (signal?.aborted) {
      return { ok: false, target: null, used: 0, reason: "cancelled", retryable: false, tried: [], owners, at };
    }
    if (delay > 0) {
      try {
        await sleep(delay, signal);
      } catch {
        return { ok: false, target: null, used: 0, reason: "cancelled", retryable: false, tried: [], owners, at };
      }
    }

    if (!owners.length) {
      return { ok: false, target: null, used: 0, reason: "no_owner", retryable: false, tried: [], owners, at };
    }

    if (!(await waitReady(waitMs, signal))) {
      return { ok: false, target: null, used: 0, reason: signal?.aborted ? "cancelled" : "bot_not_ready", retryable: !signal?.aborted, tried: [], owners, at };
    }

    const tried = [];
    const delivered = [];
    let lastReason = "";
    let ambiguous = false;

    for (let round = 1; round <= attempts; round++) {
      if (signal?.aborted) break;
      for (const owner of owners) {
        if (delivered.includes(owner)) continue;
        if (signal?.aborted) break;
        let result = null;
        try {
          result = await sendTo(owner, msg, signal);
        } catch (err) {
          result = { ok: false, reason: err?.message || "send_error" };
        }
        tried.push({ id: owner, round, ok: !!result.ok, reason: result.ok ? "" : result.reason });
        if (result.ambiguous) ambiguous = true;
        if (result.ok) {
          delivered.push(owner);
          if (one) break;
        } else {
          lastReason = result.reason || lastReason;
        }
      }
      if (one && delivered.length) break;
      if (round < attempts && !signal?.aborted) await sleep(600, signal).catch(() => {});
    }

    const ok = delivered.length > 0;
    const target = delivered[0] ?? null;
    const reason = ok ? null : ambiguous ? "delivery_unknown" : lastReason || (signal?.aborted ? "cancelled" : "send_fail");
    const retryable = !ok && !ambiguous && !signal?.aborted && (reason === "bot_not_ready" || reason === "user_unavailable");

    return { ok, target, used: delivered.length, reason, ambiguous, retryable, tried, owners, at };
  }

  const status = (e = null) => {
    const owners = resolveOwners(e);
    return { ready: isReady(), owners, count: owners.length };
  };

  const MasterMsgSource = { oshirase, sendMasterMsg: oshirase, owners: resolveOwners, status };
  return MasterMsgSource;
}

export default { MasterMsg };
