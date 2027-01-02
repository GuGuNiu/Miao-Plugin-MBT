import { Solve_Slider_Page } from "./Slider.js";
import { Solve_Clicks_Page, Find_Eigisu_Region, Confirm_Eigisu_Answer } from "./Visual.js";
import { Normalize_Language, Eigisu_Brand, Eigisu_Init_Tessera, Eigisu_Type, Eigisu_Field, Eigisu_Risk_Word_Cap } from "./Eigisu.js";
import { Unseal_Text } from "../infra/Calypso.js";
import { Sleep, Load_Agent, Proof_Outcome, Normalize_Product, isPermanentReason, Read_Eigisu_Type } from "./Eigisu_Common.js";
import { Apply_Identity_To_Page, Resolve_Identity } from "./Identity.js";

const Eigisu_Sdk_Tessera = Unseal_Text(["XfpGMwJq0yMqEmQ6c", "TDMgddX4PyIWfP4zL", "pzGwGOoI8L--0SzNQ"]);
const Eigisu_Button_Selector = `.${Eigisu_Brand}_btn_click,.${Eigisu_Brand}_radar_tip,.${Eigisu_Brand}_btn`;

const Page_Poll_Ms = 150;
const Page_Slider_Timeout_Ms = 15000;
const Page_Click_Timeout_Ms = 20000;
const Page_Confirm_Wait_Ms = 300;
const Page_Max_Attempts = 3;
export const Page_Supported_Types = Object.freeze([Eigisu_Type.Ai, Eigisu_Type.Slide, Eigisu_Type.Nine, Eigisu_Type.Word, Eigisu_Type.Phrase]);
export const Page_Vision_Long_Tail_Types = Object.freeze([Eigisu_Type.Icon]);

const Normalize_Type = (value) => String(value ?? "").trim().toLowerCase();
export const Supported_Types_Of = (ctx = {}) => (ctx?.visionLongTail === true ? [...Page_Supported_Types, ...Page_Vision_Long_Tail_Types] : Page_Supported_Types);
const isUnlisted = (type, supportedTypes = Page_Supported_Types) => Boolean(type) && !supportedTypes.includes(type);

const Read_State = async (page) => {
  if (!page || typeof page.evaluate !== "function") return null;
  return await page
    .evaluate(() => {
      const state = window.__argusProofState || {};
      return {
        ready: Boolean(state.ready),
        done: Boolean(state.done),
        failed: Boolean(state.failed),
        retryable: Boolean(state.retryable),
        reason: String(state.reason || ""),
        proof: state.proof || null,
        round: Number(state.round) || 0,
        failCount: Number(state.failCount) || 0,
        challengeType: String(state.challengeType || "")
      };
    })
    .catch(() => null);
};

const Run_Action = async (page, type, region, deadline, ctx, signal) => {
  if (type === Eigisu_Type.Slide || !type) {
    const slider = await Solve_Slider_Page(page, {
      provider: "eigisu",
      signal,
      timeoutMs: Math.min(Page_Slider_Timeout_Ms, Math.max(3000, deadline - Date.now())),
      getAgent: ctx.getAgent || null,
      Agent: ctx.Agent || null,
      Hades: ctx.Hades || null
    });
    if (slider?.ok) return { ok: true };
    if (type === Eigisu_Type.Slide) return { ok: false, retryable: true, reason: slider?.reason || "slider_failed" };
    if (slider?.reason && slider.reason !== "no_slider") return { ok: false, retryable: true, reason: slider.reason };
  }
  const agent = await Load_Agent(ctx);
  if (!agent) return { ok: false, permanent: true, reason: "no_agent" };
  const clickType = [Eigisu_Type.Nine, Eigisu_Type.Word, Eigisu_Type.Phrase, Eigisu_Type.Icon].includes(type) ? type : Eigisu_Type.Generic;
  const click = await Solve_Clicks_Page(
    page,
    {
      type: clickType,
      region,
      signal,
      timeoutMs: Math.min(Page_Click_Timeout_Ms, Math.max(5000, deadline - Date.now()))
    },
    { Agent: agent, Hades: ctx.Hades || null }
  );
  if (click?.ok) return { ok: true };
  if (isPermanentReason(click?.reason)) return { ok: false, permanent: true, reason: click.reason };
  return { ok: false, retryable: true, reason: click?.reason || "visual_failed" };
};

export async function Solve_Eigisu_Tessera(ticket = {}, ctx = {}) {
  const { params = {}, deadlineMs = 45000, signal = null } = ticket;
  const startedAt = Date.now();
  const challengeId = String(params.challengeId ?? params[Eigisu_Field.Id] ?? ticket.challengeId ?? "").trim();
  if (!challengeId) return { ok: false, code: "unsupported", reason: "challenge_incomplete", engine: "proof", durationMs: 0 };
  const Morpheus = ctx.Morpheus || null;
  const Hades = ctx.Hades || null;
  if (typeof Morpheus?.withPage !== "function") return { ok: false, code: "unsupported", reason: "no_browser", engine: "proof", durationMs: 0 };
  const supportedTypes = Supported_Types_Of(ctx);
  const identity = Resolve_Identity({ userAgent: ticket.userAgent || params.userAgent || ctx.userAgent || "", platform: ticket.platform || params.platform || "" });
  const product = Normalize_Product(params.product ?? ticket.product, "bind", ["float", "popup", "bind"]);
  const language = Normalize_Language(params.language ?? params.lang ?? ticket.lang ?? "zh");
  const riskType = Normalize_Type(params.riskType ?? params.risk_type ?? ticket.riskType ?? "");
  const baseConfig = {
    challengeId,
    product,
    language,
    https: true,
    ...(riskType ? { riskType } : {}),
    ...(params.userInfo !== undefined ? { userInfo: params.userInfo } : {})
  };
  const initialType = Normalize_Type(ticket.typeHint ?? params.challengeType ?? params[Eigisu_Field.Type] ?? riskType);
  if (isUnlisted(initialType, supportedTypes)) {
    return { ok: false, code: "unsupported", reason: `challenge_type_${initialType}`, challengeType: initialType, engine: "proof", durationMs: 0 };
  }
  const deadline = startedAt + Math.max(5000, Number(deadlineMs) || 45000);
  try {
    return await Morpheus.withPage(
      async (page) => {
        if (typeof page?.setContent !== "function" || typeof page?.evaluate !== "function") {
          return { ok: false, code: "failed", reason: "no_page_surface", engine: "proof", durationMs: Date.now() - startedAt };
        }
        await page.setContent("<!doctype html><html><head><meta charset=\"utf-8\"></head><body><div id=\"argus-proof-root\"></div></body></html>");
        await Apply_Identity_To_Page(page, identity);
        if (typeof page.addScriptTag !== "function") {
          return { ok: false, code: "unsupported", reason: "no_script_surface", engine: "proof", durationMs: Date.now() - startedAt };
        }
        try {
          await page.addScriptTag({ url: Eigisu_Sdk_Tessera });
        } catch {
          return { ok: false, code: "failed", reason: "sdk_unavailable", engine: "proof", durationMs: Date.now() - startedAt };
        }
        const prepared = await page
          .evaluate(
            (cfg, productMode, initName, buttonSelector) => {
              const state = { ready: false, done: false, failed: false, retryable: false, reason: "", proof: null, round: 0, failCount: 0, challengeType: "" };
              window.__argusProofState = state;
              const initialize = window[initName];
              if (typeof initialize !== "function") {
                state.failed = true;
                state.reason = "sdk_unavailable";
                return { ok: false, reason: state.reason };
              }
              const fail = (reason, retryable = false) => {
                if (state.done) return;
                state.failed = true;
                state.retryable = retryable;
                state.reason = String(reason || "proof_failed");
                if (retryable) state.failCount += 1;
              };
              const finish = (instance) => {
                if (state.done) return;
                let raw = null;
                try {
                  raw = instance.getValidate();
                } catch {
                  raw = null;
                }
                if (!raw) {
                  fail("proof_empty");
                  return;
                }
                state.proof = raw;
                state.done = true;
                state.failed = false;
                state.retryable = false;
              };
              const open = (instance) => {
                try {
                  if (productMode === "bind") {
                    instance["show" + Eigisu_Risk_Word_Cap]?.();
                    return;
                  }
                  instance.appendTo?.("#argus-proof-root");
                  const clickStart = () => {
                    const button = document.querySelector(buttonSelector);
                    if (!button) return false;
                    button.click();
                    return true;
                  };
                  if (!clickStart()) setTimeout(clickStart, 120);
                } catch {
                  fail("sdk_error");
                }
              };
              try {
                initialize(cfg, (instance) => {
                  state.instance = instance;
                  try {
                    instance.onError?.(() => fail("sdk_error"));
                    instance.onClose?.(() => fail("proof_closed"));
                    instance.onFail?.((failObj) => {
                      if (state.done) return;
                      const type = String(failObj?.[Eigisu_Field.Type] || "").toLowerCase();
                      if (type) state.challengeType = type;
                      fail("proof_rejected", true);
                    });
                    instance.onSuccess?.(() => finish(instance));
                    instance.onReady?.(() => {
                      if (state.done) return;
                      state.ready = true;
                      state.round += 1;
                      state.failed = false;
                      state.retryable = false;
                      state.reason = "";
                      open(instance);
                    });
                    instance.onNextReady?.(() => {
                      if (state.done) return;
                      state.ready = true;
                      state.round += 1;
                      state.failed = false;
                      state.retryable = false;
                      state.reason = "";
                    });
                  } catch {
                    fail("sdk_error");
                  }
                });
              } catch {
                fail("sdk_error");
              }
              return { ok: true };
            },
            baseConfig,
            product,
            Eigisu_Init_Tessera,
            Eigisu_Button_Selector
          )
          .catch(() => ({ ok: false, reason: "sdk_unavailable" }));
        if (!prepared?.ok) {
          return {
            ok: false,
            code: prepared?.reason === "sdk_unavailable" ? "unsupported" : "failed",
            reason: prepared?.reason || "sdk_unavailable",
            engine: "proof",
            durationMs: Date.now() - startedAt
          };
        }
        let currentType = initialType;
        let lastRound = 0;
        let lastActionRound = 0;
        let attempts = 0;
        let lastFailCount = 0;
        while (Date.now() < deadline) {
          if (signal?.aborted) return { ok: false, code: "aborted", reason: "aborted", engine: "proof", durationMs: Date.now() - startedAt };
          const snapshot = await Read_State(page);
          const settled = Proof_Outcome(4, snapshot, startedAt);
          if (settled) return settled;
          if (!snapshot) {
            await Sleep(Page_Poll_Ms, signal).catch(() => {});
            continue;
          }
          if (snapshot.failed && snapshot.retryable && !snapshot.ready) {
            return { ok: false, code: "failed", reason: snapshot.reason || "proof_rejected", engine: "proof", durationMs: Date.now() - startedAt };
          }
          if (snapshot.challengeType) {
            const explicitType = Normalize_Type(snapshot.challengeType);
            if (explicitType) currentType = explicitType;
          }
          if (isUnlisted(currentType, supportedTypes)) {
            return { ok: false, code: "unsupported", reason: `challenge_type_${currentType}`, challengeType: currentType, engine: "proof", durationMs: Date.now() - startedAt };
          }
          if (snapshot.ready && snapshot.round !== lastRound) {
            lastRound = snapshot.round;
            lastActionRound = 0;
            attempts = 0;
            currentType = snapshot.round > 1 ? "" : initialType;
            if (snapshot.challengeType) currentType = Normalize_Type(snapshot.challengeType);
            if (!currentType) currentType = Normalize_Type(await Read_Eigisu_Type(page));
            if (isUnlisted(currentType, supportedTypes)) {
              return { ok: false, code: "unsupported", reason: `challenge_type_${currentType}`, challengeType: currentType, engine: "proof", durationMs: Date.now() - startedAt };
            }
            lastFailCount = snapshot.failCount;
          }
          if (snapshot.ready && snapshot.round === lastRound && snapshot.round !== lastActionRound) {
            if (currentType === Eigisu_Type.Ai || currentType === Eigisu_Type.Fullpage) {
              await Sleep(Page_Poll_Ms, signal).catch(() => {});
              continue;
            }
            if (attempts >= Page_Max_Attempts) {
              return { ok: false, code: "continue", reason: "visual_attempts_exhausted", engine: "proof", durationMs: Date.now() - startedAt };
            }
            lastActionRound = snapshot.round;
            attempts += 1;
            const region = await Find_Eigisu_Region(page);
            const action = await Run_Action(page, currentType, region, deadline, { ...ctx, Hades }, signal);
            const afterAction = await Read_State(page);
            if (afterAction?.round !== snapshot.round) {
              lastActionRound = 0;
              continue;
            }
            if (action?.permanent) {
              return {
                ok: false,
                code: "unsupported",
                reason: "challenge_unsupported",
                detail: action.reason,
                engine: "proof",
                durationMs: Date.now() - startedAt
              };
            }
            if (action?.ok) {
              await Sleep(Page_Confirm_Wait_Ms, signal).catch(() => {});
              const check = await Read_State(page);
              if (check && !check.done && check.round === snapshot.round && check.failCount === snapshot.failCount) {
                await Confirm_Eigisu_Answer(page, region);
                await Sleep(Page_Confirm_Wait_Ms, signal).catch(() => {});
              }
              lastActionRound = 0;
              continue;
            }
            lastActionRound = 0;
            await Sleep(250, signal).catch(() => {});
            continue;
          }
          if (snapshot.failed && snapshot.retryable && snapshot.failCount !== lastFailCount) {
            lastFailCount = snapshot.failCount;
            lastActionRound = 0;
          }
          await Sleep(Page_Poll_Ms, signal).catch(() => {});
        }
        return { ok: false, code: "failed", reason: "proof_timeout", engine: "proof", durationMs: Date.now() - startedAt };
      },
      Hades || undefined,
      {
        lane: "argus-utility",
        isolation: !ticket.proxy || ticket.proxy.direct === true ? "warm-page" : "context",
        netGuard: ticket.netGuard !== false,
        priority: ticket.priority || "P3",
        kind: ticket.kindName || "argus_proof",
        deadlineMs: Math.max(5000, Number(deadlineMs) || 45000),
        signal,
        proxy: ticket.proxy
      }
    );
  } catch (err) {
    if (err?.name === "AbortError" || signal?.aborted) {
      return { ok: false, code: "aborted", reason: "aborted", engine: "proof", durationMs: Date.now() - startedAt };
    }
    return { ok: false, code: "failed", reason: String(err?.code || err?.message || "browser_failed"), engine: "proof", durationMs: Date.now() - startedAt };
  }
}

export default { Solve_Eigisu_Tessera };
