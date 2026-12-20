import { Eigisu_Brand, Eigisu_Type, Eigisu_Field } from "./Eigisu.js";

const Proof_Field_Challenge = `${Eigisu_Brand}_challenge`;
const Proof_Field_Validate = `${Eigisu_Brand}_validate`;
const Proof_Field_Seccode = `${Eigisu_Brand}_seccode`;

export const Sleep = (ms, signal = null) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(Object.assign(new Error("aborted"), { code: "aborted" }));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener?.("abort", onAbort);
      resolve();
    }, Math.max(0, Number(ms) || 0));
    timer.unref?.();
    const onAbort = () => {
      clearTimeout(timer);
      reject(Object.assign(new Error("aborted"), { code: "aborted" }));
    };
    signal?.addEventListener?.("abort", onAbort, { once: true });
  });

export const Load_Agent = async (ctx = {}) => {
  if (ctx.Agent && typeof ctx.Agent.executeTask === "function") return ctx.Agent;
  if (typeof ctx.getAgent === "function") {
    try {
      const candidate = await Promise.resolve().then(() => ctx.getAgent());
      if (candidate && typeof candidate.executeTask === "function") return candidate;
    } catch {
      return null;
    }
  }
  return null;
};

export const Normalize_Proof = (version, raw = {}) => {
  if (!raw || typeof raw !== "object") return null;
  if (Number(version) === 4) {
    const proof = {
      lot_number: String(raw.lot_number ?? raw.lotNumber ?? ""),
      [Eigisu_Field.Output]: String(raw[Eigisu_Field.Output] ?? raw[Eigisu_Field.OutputCamel] ?? ""),
      pass_token: String(raw.pass_token ?? raw.passToken ?? ""),
      gen_time: String(raw.gen_time ?? raw.genTime ?? "")
    };
    return proof.lot_number && proof[Eigisu_Field.Output] && proof.pass_token && proof.gen_time ? proof : null;
  }
  const proof = {
    [Proof_Field_Challenge]: String(raw[Proof_Field_Challenge] ?? raw.challenge ?? ""),
    [Proof_Field_Validate]: String(raw[Proof_Field_Validate] ?? raw.validate ?? ""),
    [Proof_Field_Seccode]: String(raw[Proof_Field_Seccode] ?? raw.seccode ?? "")
  };
  return proof[Proof_Field_Challenge] && proof[Proof_Field_Validate] && proof[Proof_Field_Seccode] ? proof : null;
};

export const Proof_Outcome = (version, snapshot, startedAt) => {
  if (snapshot?.done) {
    const proof = Normalize_Proof(version, snapshot.proof);
    if (!proof) return { ok: false, code: "failed", reason: "proof_empty", engine: "proof", durationMs: Date.now() - startedAt };
    return { ok: true, code: "solved", reason: "solved", proof, engine: "proof", durationMs: Date.now() - startedAt };
  }
  if (snapshot?.failed && snapshot.retryable !== true) {
    const reason = snapshot.reason || "proof_failed";
    const code = reason === "proof_rejected" || reason === "proof_closed" ? "continue" : "failed";
    return { ok: false, code, reason, engine: "proof", durationMs: Date.now() - startedAt };
  }
  return null;
};

export const Normalize_Product = (value, fallback = "bind", allowed = ["float", "popup", "bind"]) => {
  const raw = String(value ?? "").trim().toLowerCase();
  return allowed.includes(raw) ? raw : fallback;
};

export const isPermanentReason = (reason) =>
  ["no_agent", "no_vision_provider", "no_model", "no_provider", "unsupported"].includes(String(reason || ""));

export const Read_Eigisu_Type = async (page) => {
  if (!page || typeof page.evaluate !== "function") return "";
  const selector = `[class*='${Eigisu_Brand}'], [id*='${Eigisu_Brand}']`;
  const text = await page
    .evaluate((sel) => {
      const nodes = Array.from(document.querySelectorAll(sel));
      return nodes.map((node) => node.innerText || node.textContent || "").join(" ").slice(0, 4000);
    }, selector)
    .catch(() => "");
  const lower = String(text || "").toLowerCase();
  const patterns = [
    [new RegExp(`${Eigisu_Type.ZhNine}|${Eigisu_Type.ZhNineShort}|${Eigisu_Type.Nine}`), Eigisu_Type.Nine],
    [new RegExp(`${Eigisu_Type.ZhSeq}|${Eigisu_Type.ZhPhrase}|${Eigisu_Type.Phrase}`), Eigisu_Type.Phrase],
    [new RegExp(`${Eigisu_Type.ZhWinlinze}|${Eigisu_Type.Winlinze}`), Eigisu_Type.Winlinze],
    [new RegExp(`${Eigisu_Type.ZhMatch}|${Eigisu_Type.Match}`), Eigisu_Type.Match],
    [new RegExp(`${Eigisu_Type.ZhWord}|${Eigisu_Type.Word}`), Eigisu_Type.Word],
    [new RegExp(`${Eigisu_Type.ZhIcon}|${Eigisu_Type.Icon}`), Eigisu_Type.Icon],
    [new RegExp(`${Eigisu_Type.ZhSlide}|${Eigisu_Type.ZhDrag}|${Eigisu_Type.Slide}`), Eigisu_Type.Slide]
  ];
  for (const [pattern, type] of patterns) {
    if (pattern.test(lower)) return type;
  }
  if (new RegExp(`${Eigisu_Type.ZhSeqClick}|${Eigisu_Type.ZhClick}|${Eigisu_Type.ZhTap}.*${Eigisu_Type.ZhChar}|${Eigisu_Type.Click}`).test(lower)) return Eigisu_Type.Click;
  return "";
};

export default {
  Sleep,
  Load_Agent,
  Normalize_Proof,
  Proof_Outcome,
  Normalize_Product,
  isPermanentReason,
  Read_Eigisu_Type
};
