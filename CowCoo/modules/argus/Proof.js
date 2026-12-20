import { Solve_Slider_Page } from "./Slider.js";
import { Solve_Clicks_Page } from "./Visual.js";
import { Solve_Eigisu_Protocol, Eigisu_Init_Tria, Eigisu_Type, Eigisu_Field } from "./Eigisu.js";
import { Solve_Eigisu_Tessera } from "./Eigisu_Tessera.js";
import { Unseal_Text } from "../infra/Calypso.js";
import { Sleep, Load_Agent, Proof_Outcome } from "./Eigisu_Common.js";

const Eigisu_Sdk_Tria = Unseal_Text(["Xfr477ktXmFKwZ_PoSqYe", "ARDpCRh50gXJQCdwQK4V6", "OmI81IaKMullemZIJCXYU"]);

const Proof_Poll_Ms = 150;
const Proof_Slider_Timeout_Ms = 15000;
const Proof_Click_Timeout_Ms = 20000;
const Proof_Ready_Grace_Ms = 1200;
const Proof_Visual_Unsupported = ["no_agent", "no_vision_provider", "no_model", "no_provider", "magpie_unavailable", "unsupported"];
const Proof_Unlisted_Types = Object.freeze([Eigisu_Type.Icon, Eigisu_Type.Match, Eigisu_Type.Winlinze, Eigisu_Type.SvgIcon, Eigisu_Type.SvgSeed, Eigisu_Type.Voice, Eigisu_Type.Canvas, Eigisu_Type.Space, Eigisu_Type.Pencil, Eigisu_Type.Invoice]);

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
    [Eigisu_Field.New]: params[Eigisu_Field.New] ?? true,
    offline: Boolean(params.offline)
  };
  try {
    return await Morpheus.withPage(
      async (page) => {
        if (typeof page?.setContent !== "function" || typeof page?.evaluate !== "function") {
          return { ok: false, code: "failed", reason: "no_page_surface", durationMs: Date.now() - startedAt };
        }
        await page.setContent("<!doctype html><html><head><meta charset=\"utf-8\"></head><body><div id=\"argus-proof-root\"></div></body></html>");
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
        let readySeenAt = 0;
        let visualUnsupported = "";
        while (Date.now() < deadline) {
          if (signal?.aborted) return { ok: false, code: "aborted", reason: "aborted", durationMs: Date.now() - startedAt };
          const snapshot = await page
            .evaluate(() => {
              const state = window.__argusProofState || {};
              return { ready: Boolean(state.ready), done: Boolean(state.done), failed: Boolean(state.failed), reason: String(state.reason || ""), proof: state.proof || null };
            })
            .catch(() => null);
          const settled = Proof_Outcome(version, snapshot, startedAt);
          if (settled) return settled;
          if (snapshot?.ready) {
            if (!readySeenAt) readySeenAt = Date.now();
            if (!clickAttempted) {
              try {
                const slider = await Solve_Slider_Page(page, { provider: "eigisu", signal, timeoutMs: Math.min(Proof_Slider_Timeout_Ms, Math.max(3000, deadline - Date.now())) });
                if (slider?.ok) {
                  const finalSnapshot = await page
                    .evaluate(() => {
                      const state = window.__argusProofState || {};
                      return { ready: Boolean(state.ready), done: Boolean(state.done), failed: Boolean(state.failed), reason: String(state.reason || ""), proof: state.proof || null };
                    })
                    .catch(() => null);
                  const finalOutcome = Proof_Outcome(version, finalSnapshot, startedAt);
                  if (finalOutcome) return finalOutcome;
                } else if (slider?.reason === "no_slider") {
                  clickAttempted = true;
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
                      return { ok: false, code: "continue", reason: visualReason, durationMs: Date.now() - startedAt };
                    }
                  } else {
                    visualUnsupported = "no_agent";
                  }
                } else if (slider?.reason && slider.reason !== "aborted") {
                  return { ok: false, code: slider.reason === "rejected" ? "failed" : "continue", reason: slider.reason, durationMs: Date.now() - startedAt };
                }
              } catch {}
            }
            if (visualUnsupported && Date.now() - readySeenAt > Proof_Ready_Grace_Ms) {
              return { ok: false, code: "unsupported", reason: "challenge_unsupported", detail: visualUnsupported, durationMs: Date.now() - startedAt };
            }
          }
          await Sleep(Proof_Poll_Ms, signal).catch(() => {});
        }
        return { ok: false, code: "failed", reason: "proof_timeout", durationMs: Date.now() - startedAt };
      },
      Hades || undefined,
      { priority: ticket.priority || "P3", kind: ticket.kindName || "argus_proof", deadlineMs: Math.max(5000, Number(deadlineMs) || 45000), signal, proxy: ticket.proxy }
    );
  } catch (err) {
    if (err?.name === "AbortError" || signal?.aborted) return { ok: false, code: "aborted", reason: "aborted", durationMs: Date.now() - startedAt };
    return { ok: false, code: "failed", reason: String(err?.code || err?.message || "browser_failed"), durationMs: Date.now() - startedAt };
  }
}

export async function Solve_Proof(ticket = {}, ctx = {}) {
  const { params = {}, deadlineMs = 45000, signal = null } = ticket;
  const isTessera = Number(ticket.version) === 4 || Boolean(params.challengeId || params[Eigisu_Field.Id]);
  if (!isTessera) return await Solve_Proof_Tria(ticket, ctx);
  const startedAt = Date.now();
  const budget = Math.max(5000, Number(deadlineMs) || 45000);
  const protocol = await Solve_Eigisu_Protocol({ ...ticket, params }, ctx);
  if (protocol?.ok) return protocol;
  if (["forbidden", "aborted", "continue"].includes(protocol?.code)) return protocol;
  const protocolType = String(protocol?.challengeType || "").toLowerCase();
  if (protocolType && Proof_Unlisted_Types.includes(protocolType)) return protocol;
  const remaining = budget - (Date.now() - startedAt);
  if (protocol?.code === "failed" && remaining < 6000) return protocol;
  if (signal?.aborted) return { ok: false, code: "aborted", reason: "aborted", engine: "proof", durationMs: Date.now() - startedAt };
  const pageOutcome = await Solve_Eigisu_Tessera(
    { ...ticket, deadlineMs: Math.max(5000, remaining), typeHint: protocolType || ticket.typeHint || "" },
    ctx
  );
  if (pageOutcome?.ok) return pageOutcome;
  if (["forbidden", "aborted", "continue"].includes(pageOutcome?.code)) return pageOutcome;
  if (protocol?.code === "failed") return { ...protocol, durationMs: Date.now() - startedAt, fallbackReason: String(pageOutcome?.reason || "") };
  return pageOutcome;
}

export default { Solve_Proof };
