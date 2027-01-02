import { Solve_Slider_Page } from "./Slider.js";
import { Solve_Clicks_Page } from "./Visual.js";
import { Solve_Eigisu_Protocol, Eigisu_Init_Tria, Eigisu_Type, Eigisu_Field, Eigisu_Brand, Eigisu_Protocol_Type_Map, Eigisu_Board_Type_Map } from "./Eigisu.js";
import { Solve_Eigisu_Tessera, Supported_Types_Of, Page_Vision_Long_Tail_Types } from "./Eigisu_Tessera.js";
import { Unseal_Text } from "../infra/Calypso.js";
import { Sleep, Load_Agent, Proof_Outcome } from "./Eigisu_Common.js";
import { Apply_Identity_To_Page, Resolve_Identity } from "./Identity.js";

const Eigisu_Sdk_Tria = Unseal_Text(["Xfr477ktXmFKwZ_PoSqYe", "ARDpCRh50gXJQCdwQK4V6", "OmI81IaKMullemZIJCXYU"]);

const Proof_Poll_Ms = 150;
const Proof_Slider_Timeout_Ms = 15000;
const Proof_Click_Timeout_Ms = 20000;
const Proof_Ready_Grace_Ms = 1200;
const Proof_Slider_Ready_Ms = 6000;
const Proof_Slider_Ready_Selectors = Object.freeze([`.${Eigisu_Brand}_slider_button`, `.${Eigisu_Brand}_canvas_bg`, `.${Eigisu_Brand}_canvas_slice`, `.${Eigisu_Brand}_canvas_fullbg`, `.${Eigisu_Brand}_panel_loading,.${Eigisu_Brand}_loading`]);
const Proof_Visual_Unsupported = ["no_agent", "no_vision_provider", "no_model", "no_provider", "magpie_unavailable", "unsupported"];
const Proof_Protocol_Retry_Reasons = new Set(["verify_fail", "verify_unknown", "verify_bad_response", "gap_not_found", "board_unsolved", "image_decode_failed", "pow_failed"]);
const Proof_Unlisted_Types = Object.freeze([Eigisu_Type.Icon, Eigisu_Type.SvgIcon, Eigisu_Type.SvgSeed, Eigisu_Type.Voice, Eigisu_Type.Canvas, Eigisu_Type.Space, Eigisu_Type.Pencil, Eigisu_Type.Invoice]);
const Proof_Vision_Long_Tail_Types = Object.freeze([Eigisu_Type.Icon]);

const Wait_Proof_Slider_Ready = async (page, timeoutMs = Proof_Slider_Ready_Ms, signal = null) => {
  if (typeof page?.frames !== "function") return true;
  const deadline = Date.now() + Math.max(0, Number(timeoutMs) || 0);
  for (;;) {
    if (signal?.aborted) return false;
    const ready = await page
      .evaluate((selectors) => {
        const visible = (selector, minWidth = 8, minHeight = 8) => {
          const node = document.querySelector(selector);
          if (!node) return false;
          const box = node.getBoundingClientRect();
          return box.width >= minWidth && box.height >= minHeight;
        };
        const painted = (selector) => {
          const node = document.querySelector(selector);
          if (!node || typeof node.getContext !== "function" || node.width < 8 || node.height < 8) return false;
          try {
            const context = node.getContext("2d");
            if (!context) return false;
            const bytes = context.getImageData(0, 0, node.width, node.height).data;
            for (let index = 3; index < bytes.length; index += 4) if (bytes[index] > 0) return true;
          } catch {
            return false;
          }
          return false;
        };
        const loading = document.querySelector(selectors[4]);
        let loadingVisible = false;
        if (loading) {
          const style = getComputedStyle(loading);
          const box = loading.getBoundingClientRect();
          loadingVisible = style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) > 0.05 && box.width >= 8 && box.height >= 8;
        }
        return Boolean(!loadingVisible && visible(selectors[0]) && visible(selectors[1], 100, 50) && visible(selectors[2], 100, 50) && document.querySelector(selectors[3]) && painted(selectors[1]) && painted(selectors[2]) && painted(selectors[3]));
      }, Proof_Slider_Ready_Selectors)
      .catch(() => false);
    if (ready === true) return true;
    if (Date.now() >= deadline) return false;
    await Sleep(100, signal).catch(() => {});
  }
};

const Read_Proof_State = async (page) =>
  await page
    .evaluate(() => {
      const state = window.__argusProofState || {};
      return { ready: Boolean(state.ready), done: Boolean(state.done), failed: Boolean(state.failed), reason: String(state.reason || ""), proof: state.proof || null };
    })
    .catch(() => null);

async function Solve_Proof_Tria(ticket = {}, ctx = {}) {
  const { params = {}, version = 3, deadlineMs = 45000, signal = null } = ticket;
  const Morpheus = ctx.Morpheus || null;
  const Hades = ctx.Hades || null;
  const startedAt = Date.now();
  const sdkUrl = String(ticket.sdkUrl || Eigisu_Sdk_Tria);
  if (!params.gt || !params.challenge) return { ok: false, code: "unsupported", reason: "challenge_incomplete", durationMs: 0 };
  if (typeof Morpheus?.withPage !== "function") return { ok: false, code: "unsupported", reason: "no_browser", durationMs: 0 };
  const baseConfig = {
    gt: String(params.gt),
    challenge: String(params.challenge),
    product: "bind",
    hideRefresh: true,
    https: true,
    [Eigisu_Field.New]: params[Eigisu_Field.New] ?? true,
    offline: Boolean(params.offline)
  };
  const identity = Resolve_Identity({ userAgent: ticket.userAgent || params.userAgent || ctx.userAgent || "", platform: ticket.platform || params.platform || "" });
  try {
    return await Morpheus.withPage(
      async (page) => {
        if (typeof page?.setContent !== "function" || typeof page?.evaluate !== "function") {
          return { ok: false, code: "failed", reason: "no_page_surface", durationMs: Date.now() - startedAt };
        }
        await page.setContent("<!doctype html><html><head><meta charset=\"utf-8\"></head><body><div id=\"argus-proof-root\"></div></body></html>");
        await Apply_Identity_To_Page(page, identity);
        if (typeof page.addScriptTag !== "function") {
          return { ok: false, code: "unsupported", reason: "no_script_surface", durationMs: Date.now() - startedAt };
        }
        try {
          await page.addScriptTag({ url: sdkUrl });
        } catch {
          return { ok: false, code: "failed", reason: "sdk_unavailable", durationMs: Date.now() - startedAt };
        }
        const prepared = await page
          .evaluate(
            (cfg, initName) => {
              const state = { ready: false, done: false, failed: false, reason: "", proof: null };
              window.__argusProofState = state;
              const initialize = window[initName];
              if (typeof initialize !== "function") {
                state.failed = true;
                state.reason = "sdk_unavailable";
                return { ok: false, reason: state.reason };
              }
              const fail = (reason) => {
                if (state.done) return;
                state.failed = true;
                state.reason = String(reason || "proof_failed");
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
              };
              try {
                initialize(cfg, (instance) => {
                  state.instance = instance;
                  try {
                    instance.onError?.(() => fail("sdk_error"));
                    instance.onClose?.(() => fail("proof_closed"));
                    instance.onFail?.(() => fail("proof_rejected"));
                    instance.onSuccess?.(() => finish(instance));
                    instance.onReady?.(() => {
                      state.ready = true;
                      try {
                        instance.verify?.();
                      } catch {
                        fail("sdk_error");
                      }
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
            Eigisu_Init_Tria
          )
          .catch(() => ({ ok: false, reason: "sdk_unavailable" }));
        if (!prepared?.ok) {
          return {
            ok: false,
            code: prepared?.reason === "sdk_unavailable" ? "unsupported" : "failed",
            reason: prepared?.reason || "sdk_unavailable",
            durationMs: Date.now() - startedAt
          };
        }
        const deadline = startedAt + Math.max(5000, Number(deadlineMs) || 45000);
        let clickAttempted = false;
        let solveType = Eigisu_Type.Slide;
        let readySeenAt = 0;
        let visualUnsupported = "";
        while (Date.now() < deadline) {
          if (signal?.aborted) return { ok: false, code: "aborted", reason: "aborted", durationMs: Date.now() - startedAt };
          const snapshot = await Read_Proof_State(page);
          const settled = Proof_Outcome(version, snapshot, startedAt);
          if (settled) return { ...settled, challengeType: solveType };
          if (snapshot?.ready) {
            if (!readySeenAt) readySeenAt = Date.now();
            if (!clickAttempted) {
              try {
                await Wait_Proof_Slider_Ready(page, Math.min(Proof_Slider_Ready_Ms, Math.max(0, deadline - Date.now())), signal);
                const slider = await Solve_Slider_Page(page, { provider: "eigisu", signal, timeoutMs: Math.min(Proof_Slider_Timeout_Ms, Math.max(3000, deadline - Date.now())), getAgent: ctx.getAgent || null, Agent: ctx.Agent || null, Hades, ...(ctx.algo ? { algo: ctx.algo } : {}) });
                if (slider?.ok) clickAttempted = true;
                const afterSlider = await Read_Proof_State(page);
                const afterOutcome = Proof_Outcome(version, afterSlider, startedAt);
                if (afterOutcome) return { ...afterOutcome, challengeType: solveType };
                if (!slider?.ok && slider?.reason === "no_slider") {
                  clickAttempted = true;
                  solveType = Eigisu_Type.Generic;
                  const resolvedAgent = await Load_Agent(ctx);
                  if (resolvedAgent) {
                    await Sleep(300, signal).catch(() => {});
                    const clickOutcome = await Solve_Clicks_Page(
                      page,
                      { signal, prompt: ctx.clickPrompt || "", timeoutMs: Math.min(Proof_Click_Timeout_Ms, Math.max(5000, deadline - Date.now())) },
                      { Agent: resolvedAgent, Hades }
                    );
                    if (clickOutcome?.ok) continue;
                    const visualReason = String(clickOutcome?.reason || "visual_click_failed");
                    if (Proof_Visual_Unsupported.includes(visualReason) || Proof_Visual_Unsupported.includes(clickOutcome?.code)) {
                      visualUnsupported = visualReason;
                    } else {
                      return { ok: false, code: "continue", reason: visualReason, challengeType: solveType, durationMs: Date.now() - startedAt };
                    }
                  } else {
                    visualUnsupported = "no_agent";
                  }
                } else if (!slider?.ok && slider?.reason && slider.reason !== "aborted") {
                  return { ok: false, code: slider.reason === "rejected" ? "failed" : "continue", reason: slider.reason, challengeType: solveType, durationMs: Date.now() - startedAt };
                }
              } catch {}
            }
            if (visualUnsupported && Date.now() - readySeenAt > Proof_Ready_Grace_Ms) {
              return { ok: false, code: "unsupported", reason: "challenge_unsupported", challengeType: solveType, detail: visualUnsupported, durationMs: Date.now() - startedAt };
            }
          }
          await Sleep(Proof_Poll_Ms, signal).catch(() => {});
        }
        return { ok: false, code: "failed", reason: "proof_timeout", challengeType: solveType, durationMs: Date.now() - startedAt };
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
    if (err?.name === "AbortError" || signal?.aborted) return { ok: false, code: "aborted", reason: "aborted", durationMs: Date.now() - startedAt };
    return { ok: false, code: "failed", reason: String(err?.code || err?.message || "browser_failed"), durationMs: Date.now() - startedAt };
  }
}

const Protocol_Path_Map = Object.freeze({
  [Eigisu_Type.Ai]: "protoIdle",
  [Eigisu_Type.Slide]: "protoGap"
});

const Proof_Unlisted_Of = (visionLongTail) =>
  visionLongTail === true ? Proof_Unlisted_Types.filter((type) => !Proof_Vision_Long_Tail_Types.includes(type)) : Proof_Unlisted_Types;

export function Build_Proof_Capabilities(options = {}) {
  const { visionLongTail = false } = options;
  const isTailOpen = visionLongTail === true;
  const basePageTypes = Supported_Types_Of({ visionLongTail: false });
  const currentPageTypes = Supported_Types_Of({ visionLongTail: isTailOpen });
  const candidateTypes = [...new Set([...Object.keys(Eigisu_Protocol_Type_Map), ...Supported_Types_Of({ visionLongTail: true })])];
  const tesseraItems = candidateTypes.map((type) => {
    const kind = Eigisu_Protocol_Type_Map[type] || "";
    const isProtocol = Boolean(kind);
    const isBoard = Boolean(kind && Eigisu_Board_Type_Map[kind]);
    const isPage = currentPageTypes.includes(type);
    const isTailOnly = Page_Vision_Long_Tail_Types.includes(type) && !isProtocol && !basePageTypes.includes(type);
    const status = isProtocol ? "ready" : isTailOnly && !isTailOpen ? "off" : isPage ? "vision" : "unsupported";
    const path = isProtocol
      ? Protocol_Path_Map[type] || (isBoard ? "protoBoard" : "none")
      : isPage
        ? "pageVision"
        : isTailOnly
          ? "tailOff"
          : "none";
    return { type, status, path };
  });
  const otherTypes = Proof_Unlisted_Types.filter((type) => !candidateTypes.includes(type));
  if (otherTypes.length > 0) tesseraItems.push({ type: "other", status: "unsupported", path: "none", types: otherTypes });
  return {
    visionLongTail: isTailOpen,
    groups: [
      {
        key: "tria",
        items: [
          { type: Eigisu_Type.Slide, status: "ready", path: "triaGap" },
          { type: Eigisu_Type.Generic, status: "vision", path: "triaVision" }
        ]
      },
      { key: "tessera", items: tesseraItems }
    ]
  };
}

export async function Solve_Proof(ticket = {}, ctx = {}) {
  const { params = {}, deadlineMs = 45000, signal = null } = ticket;
  const isTessera = Number(ticket.version) === 4 || Boolean(params.challengeId || params[Eigisu_Field.Id]);
  if (!isTessera) {
    const tria = await Solve_Proof_Tria(ticket, ctx);
    return { ...tria, challengeType: tria?.challengeType || Eigisu_Type.Slide };
  }
  const startedAt = Date.now();
  const budget = Math.max(5000, Number(deadlineMs) || 45000);
  let protocol = await Solve_Eigisu_Protocol({ ...ticket, params }, ctx);
  if (protocol?.ok) return protocol;
  if (["forbidden", "aborted", "continue"].includes(protocol?.code)) return protocol;
  if (protocol?.code === "failed" && Proof_Protocol_Retry_Reasons.has(String(protocol?.reason || "")) && Date.now() - startedAt < budget - 6000 && !signal?.aborted) {
    const retried = await Solve_Eigisu_Protocol({ ...ticket, params }, ctx);
    if (retried?.ok) return retried;
    if (["forbidden", "aborted", "continue"].includes(retried?.code)) return retried;
    if (retried?.code) protocol = retried;
  }
  const protocolType = String(protocol?.challengeType || ticket.riskType || params.riskType || params.risk_type || "").toLowerCase();
  const unlistedTypes = Proof_Unlisted_Of(ctx.visionLongTail);
  if (protocolType && unlistedTypes.includes(protocolType)) return protocol;
  const remaining = budget - (Date.now() - startedAt);
  if (protocol?.code === "failed" && remaining < 6000) return protocol;
  if (signal?.aborted) return { ok: false, code: "aborted", reason: "aborted", engine: "proof", durationMs: Date.now() - startedAt };
  const pageOutcome = await Solve_Eigisu_Tessera(
    { ...ticket, deadlineMs: Math.max(5000, remaining), typeHint: protocolType || ticket.typeHint || "" },
    ctx
  );
  if (pageOutcome?.ok) return { ...pageOutcome, challengeType: pageOutcome.challengeType || protocolType };
  if (["forbidden", "aborted", "continue"].includes(pageOutcome?.code)) return pageOutcome;
  if (protocol?.code === "failed") return { ...protocol, durationMs: Date.now() - startedAt, fallbackReason: String(pageOutcome?.reason || "") };
  return { ...pageOutcome, challengeType: pageOutcome?.challengeType || protocolType };
}

export default { Solve_Proof };
