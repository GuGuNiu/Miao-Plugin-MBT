import { Unseal_Text } from "../infra/Calypso.js";
import { Eigisu_Brand, Eigisu_Field } from "./Eigisu.js";

const Notice_Text = "出现验证码了，咕咕牛帮你过掉了哈。";
const Create_Verification_Url = Unseal_Text(["XfqajdDptNeoFag5PVotj8u2z--QOmL05z_rQ", "7CMMFe87aqE0iFLjTXWMKeEHwj4z512911qvX", "G6ufSaB9MN4isJTgvSZIWlKh6jbA1Cg65Ullw"]);
const Verify_Verification_Url = Unseal_Text(["XfqajdDptNeoFag5PVotj8u2zw2QOmL05z_rQ", "7CMMFe87aqE2yNLjTXWMKeEHwj4z512911qvX", "G6EfSaP9MN4isJTgvSZIWlKh6jbA1Cg64lllw"]);
const UA_Cache_TTL_Ms = 5 * 60 * 1000;
const Proof_Field_Challenge = `${Eigisu_Brand}_challenge`;
const Proof_Field_Validate = `${Eigisu_Brand}_validate`;
const Proof_Field_Seccode = `${Eigisu_Brand}_seccode`;

export function ArgusCaller(ctx = {}) {
  const MiaoPluginMBT = ctx.MiaoPluginMBT || null;
  const DFC = ctx.DFC || {};
  const Pheme = ctx.Pheme || null;
  const pending = new Map();
  const sitePending = new Map();
  const siteCooldowns = new Map();
  const siteCooldownMs = 60 * 1000;
  const notified = new WeakSet();
  const uaPool = typeof ctx.UA_Pool === "function" ? ctx.UA_Pool : null;
  const uaState = { value: "", at: 0 };
  const Enabled_Provider = typeof ctx.enabled === "function" ? ctx.enabled : typeof ctx.enabled === "boolean" ? () => ctx.enabled : () => {
    const config = MiaoPluginMBT?.MBTConfig || {};
    return Boolean(config.Argus_Solve_Enabled === true || DFC.Argus_Solve_Enabled === true);
  };
  const Argus_Of = () => (typeof ctx.getArgus === "function" ? ctx.getArgus() : ctx.Argus) || null;
  const Is_Enabled = () => {
    try {
      return Boolean(Enabled_Provider());
    } catch {
      return false;
    }
  };
  const Pick_UA = async () => {
    if (uaState.value && Date.now() - uaState.at < UA_Cache_TTL_Ms) return uaState.value;
    if (!uaPool) return "";
    try {
      const picked = await uaPool("android");
      if (typeof picked === "string" && picked.trim()) {
        uaState.value = picked.trim();
        uaState.at = Date.now();
      }
    } catch {}
    return uaState.value;
  };
  const Notify = async (trigger = null) => {
    if (!trigger || typeof trigger !== "object" || typeof Pheme?.quote !== "function") return false;
    if (notified.has(trigger)) return false;
    notified.add(trigger);
    try {
      await Pheme.quote(trigger, Notice_Text);
      return true;
    } catch {
      return false;
    }
  };
  const Solve_With_Coalesce = async (key, ticket, argus) => {
    if (!key) return await argus.Solve(ticket);
    if (pending.has(key)) return await pending.get(key);
    const task = Promise.resolve().then(() => argus.Solve(ticket));
    pending.set(key, task);
    try {
      return await task;
    } finally {
      pending.delete(key);
    }
  };
  const Handle = async (options = {}) => {
    if (!Is_Enabled()) return { ok: false, code: "disabled", reason: "disabled", notified: false };
    const { trigger = null, ticket = {}, apply = null, key = "", challengeUrl = "" } = options;
    const argus = Argus_Of();
    if (typeof argus?.Solve !== "function") return { ok: false, code: "unsupported", reason: "no_network_tool", notified: false };
    let solved = null;
    try {
      solved = await Solve_With_Coalesce(String(key || ""), ticket, argus);
    } catch (err) {
      return { ok: false, code: "failed", reason: String(err?.code || err?.message || "solve_failed"), notified: false };
    }
    if (!solved?.ok) {
      if (challengeUrl) argus.Note_Challenge?.(challengeUrl, "argus_solve_failed");
      return { ...solved, notified: false };
    }
    let applied = { ok: true };
    if (typeof apply === "function") {
      try {
        applied = (await apply(solved)) ?? { ok: true };
      } catch (err) {
        applied = { ok: false, reason: String(err?.code || err?.message || "apply_failed") };
      }
    }
    if (!applied?.ok) {
      if (challengeUrl) argus.Note_Challenge?.(challengeUrl, "replay_challenged");
      return { ok: false, code: "failed", reason: String(applied?.reason || "replay_challenged"), solve: solved, applied, notified: false };
    }
    const didNotify = trigger ? await Notify(trigger) : false;
    return { ...solved, ok: true, applied, notified: didNotify };
  };
  const Handle_Mys_Req_Err = async (e, options = {}, reject = null) => {
    if (!Is_Enabled()) {
      reject?.();
      return undefined;
    }
    const { mysApi, type, data, res } = options || {};
    const retcode = Number(res?.retcode);
    if (!mysApi || !type || !res || ![1034, 10035].includes(retcode)) {
      reject?.();
      return undefined;
    }
    if (e?._cowcooArgusSolveFailed) return res;
    const game = e?.game || mysApi?.game || (e?.isSr || mysApi?.isSr ? "sr" : "gs");
    const challengeGame = game === "zzz" ? "8" : game === "sr" ? "6" : "2";
    const reqHeaders = { "x-rpc-challenge_game": challengeGame };
    const originalGetUrl = mysApi.getUrl;
    const device = String(mysApi.device || mysApi.device_id || mysApi.deviceId || "");
    let requestUA = "";
    mysApi.getUrl = function Get_Mys_Url(typeArg, dataArg = {}) {
      if (typeArg !== "createVerification" && typeArg !== "verifyVerification") {
        return typeof originalGetUrl === "function" ? originalGetUrl.call(this, typeArg, dataArg) : false;
      }
      const query = typeArg === "createVerification" ? "is_high=true" : "";
      const url = typeArg === "createVerification" ? `${Create_Verification_Url}?${query}` : Verify_Verification_Url;
      let body = "";
      if (typeArg === "verifyVerification") {
        const validate = dataArg[Proof_Field_Validate] || dataArg.validate || "";
        body = JSON.stringify({
          [Proof_Field_Challenge]: dataArg[Proof_Field_Challenge] || dataArg.challenge || "",
          [Proof_Field_Validate]: validate,
          [Proof_Field_Seccode]: dataArg[Proof_Field_Seccode] || dataArg.seccode || `${validate}|jordan`
        });
      }
      let headers = typeof this.getHeaders === "function" ? this.getHeaders(query, body) || {} : {};
      headers = {
        ...headers,
        "x-rpc-app_version": "2.73.1",
        "x-rpc-client_type": "5",
        "x-rpc-challenge_game": challengeGame
      };
      if (requestUA) headers["User-Agent"] = requestUA;
      if (device) headers["x-rpc-device_id"] = device;
      if (body) headers["Content-Type"] = "application/json";
      return { url, headers, body };
    };
    try {
      const flowKey = `${mysApi.uid || e?.uid || ""}|${device}|${game}`;
      if (Number(siteCooldowns.get(flowKey) || 0) > Date.now()) {
        e._cowcooArgusSolveFailed = true;
        return res;
      }
      let flow = sitePending.get(flowKey);
      if (!flow) {
        flow = (async () => {
          requestUA = await Pick_UA();
          const create = await mysApi.getData("createVerification", { headers: reqHeaders });
          if (!create || Number(create.retcode) !== 0 || !create.data?.gt || !create.data?.challenge) {
            return { ok: false, stage: "create", reject: true };
          }
          const solved = await Handle({
            trigger: null,
            ticket: {
              kind: "proof",
              provider: "eigisu",
              version: 3,
              params: {
                gt: create.data.gt,
                challenge: create.data.challenge,
                [Eigisu_Field.New]: create.data[Eigisu_Field.New] ?? true,
                offline: create.data.success === false || create.data.success === 0
              }
            },
            apply: null
          });
          if (solved?.code === "disabled") return { ok: false, stage: "disabled", reject: true };
          if (!solved?.ok) return { ok: false, stage: "solve", reason: solved?.reason || "solve_failed" };
          const proof = solved.proof || {};
          let submit = await mysApi.getData("verifyVerification", { ...proof, headers: reqHeaders });
          if ((!submit || Number(submit.retcode) !== 0) && proof[Proof_Field_Challenge] && proof[Proof_Field_Challenge] !== create.data.challenge) {
            submit = await mysApi.getData("verifyVerification", { ...proof, [Proof_Field_Challenge]: create.data.challenge, headers: reqHeaders });
          }
          if (!submit || Number(submit.retcode) !== 0) return { ok: false, stage: "verify", reason: "verify_failed" };
          return { ok: true, challenge: submit.data?.challenge || true };
        })();
        sitePending.set(flowKey, flow);
        flow.finally(() => {
          if (sitePending.get(flowKey) === flow) sitePending.delete(flowKey);
        }).catch(() => {});
      }
      const outcome = await flow;
      if (!outcome?.ok) {
        if (outcome?.reject) {
          reject?.();
          return undefined;
        }
        siteCooldowns.set(flowKey, Date.now() + siteCooldownMs);
        e._cowcooArgusSolveFailed = true;
        return res;
      }
      const challenge = outcome.challenge;
      const retried = await mysApi.getData(type, {
        ...(data || {}),
        headers: {
          ...(data?.headers || {}),
          ...(typeof challenge === "string" && challenge ? { "x-rpc-challenge": challenge } : {}),
          "x-rpc-challenge_game": challengeGame
        }
      });
      if (Number(retried?.retcode) === 0) {
        siteCooldowns.delete(flowKey);
        await Notify(e);
        return retried;
      }
      siteCooldowns.set(flowKey, Date.now() + siteCooldownMs);
      Argus_Of()?.Note_Challenge?.(new URL(Create_Verification_Url).hostname, "replay_challenged");
      e._cowcooArgusSolveFailed = true;
      return retried || res;
    } catch {
      e._cowcooArgusSolveFailed = true;
      return res;
    } finally {
      mysApi.getUrl = originalGetUrl;
    }
  };
  const Build_Caller_Plugin_Class = () => {
    class ArgusCallerController extends plugin {
      constructor() {
        super({
          name: "『咕咕牛』解码器",
          priority: -1150,
          handler: [{ key: "mys.req.err", fn: "OnMysReqErr" }]
        });
      }

      async OnMysReqErr(e, options, reject) {
        if (typeof Handle_Mys_Req_Err !== "function") return reject?.();
        return await Handle_Mys_Req_Err(e, options, reject);
      }
    }
    return ArgusCallerController;
  };

  return {
    Is_Enabled,
    Handle,
    Handle_Mys_Req_Err,
    Notice_Text,
    get PluginClass() {
      return Build_Caller_Plugin_Class();
    }
  };
}

export default { ArgusCaller };
