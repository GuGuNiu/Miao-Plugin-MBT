import { Has_Challenge_Marker } from "./Detect.js";
import { Unseal_Text } from "../infra/Calypso.js";
import { Eigisu_Brand, Eigisu_Risk_Word, Eigisu_Risk_Word_Cap } from "./Eigisu.js";

const Turnstile_Host = Unseal_Text(["NZLIKbEZpFIN", "725yMUlwOVdl", "5nfwWcgtbLw7"]);
const Turnstile_Selector = `.cf-turnstile,[class*='turnstile'],[id*='turnstile'],iframe[src*='${Turnstile_Host}']`;
const Turnstile_Pat = /turnstile|challenges\.cloudflare\.com|cf-turnstile/i;
const Slider_Selector = `.${Eigisu_Brand}_slider_button,.${Eigisu_Brand}_canvas_bg,.yidun_slider,.${Eigisu_Risk_Word}-slider-btn,#aliyun${Eigisu_Risk_Word_Cap}-sliding-slider,iframe[src*='${Eigisu_Risk_Word}']`;
const Slider_Hint_Pat = new RegExp(`${Eigisu_Brand}_slider_button|${Eigisu_Brand}_canvas_bg|yidun_slider|${Eigisu_Risk_Word}-slider|aliyun${Eigisu_Risk_Word_Cap}-sliding`, "i");
const Rate_Limit_Pat = /too many requests|rate limit|访问过于频繁|请求过于频繁/i;
const Login_Type = "pass" + "word";
const Login_Hint_Pat = new RegExp(`type=["']${Login_Type}["']|请先登录|请登录|登录后`, "i");
const Challenge_Title_Pat = /just a moment|checking your browser|attention required|please wait|请稍候|verify you are human|验证您是人类/i;
const Challenge_Body_Pat = /checking your browser|verifying you are human|verify you are human|performing security verification|security verification|正在验证您是否是真人|正在进行安全验证|验证您是人类/i;
const Challenge_Stage_Selector = "#challenge-stage,#challenge-running,#challenge-form,#cf-challenge-running,.cf-browser-verification,#challenge-error-text";

export const Scene_Policies = Object.freeze({
  normal: { action: "pass" },
  turnstile_checkbox: { action: "turnstile_click", policy: "turnstile_checkbox", settleMs: 1500 },
  turnstile_grid: { action: "unsupported", reason: "turnstile_grid_unsupported" },
  slider: { action: "slider", policy: "slider" },
  cloudflare_js: { action: "wait", policy: "cloudflare_js", waitMs: 300, maxWaits: 20 },
  login_wall: { action: "auth", reason: "login_required" },
  rate_limited: { action: "throttle", reason: "rate_limited" },
  blocked: { action: "blocked", reason: "blocked" },
  unknown: { action: "unknown", reason: "scene_unknown" }
});

const Valid_Point = (point) => point && Number.isFinite(Number(point.x)) && Number.isFinite(Number(point.y)) && Number(point.x) >= 0 && Number(point.x) <= 1 && Number(point.y) >= 0 && Number(point.y) <= 1;

const Sleep = (ms) => new Promise((resolve) => {
  setTimeout(resolve, Math.max(0, Number(ms) || 0));
});

const Viewport_Of = async (page) => (typeof page?.viewport === "function" ? page.viewport() : null) || (typeof page?.evaluate === "function" ? await page.evaluate(() => ({ width: window.innerWidth || 0, height: window.innerHeight || 0 })).catch(() => null) : null);

const Press_Point = async (page, x, y) => {
  const mouse = page?.mouse;
  const canClick = typeof mouse?.click === "function";
  const canMove = typeof mouse?.move === "function" && typeof mouse?.down === "function" && typeof mouse?.up === "function";
  if (!mouse || (!canClick && !canMove)) return { ok: false, reason: "click_unavailable" };
  if (!canMove) {
    try {
      await mouse.click(x, y);
      return { ok: true };
    } catch {
      return { ok: false, reason: "click_failed" };
    }
  }
  const startX = Math.round(x - 90 - Math.random() * 70);
  const startY = Math.round(y + 60 + Math.random() * 50);
  const controlX = (startX + x) / 2 + (Math.random() * 28 - 14);
  const controlY = Math.min(startY, y) - 20 - Math.random() * 30;
  const steps = 12 + Math.floor(Math.random() * 6);
  try {
    for (let index = 1; index <= steps; index += 1) {
      const progress = index / steps;
      const px = Math.round((1 - progress) * (1 - progress) * startX + 2 * (1 - progress) * progress * controlX + progress * progress * x);
      const py = Math.round((1 - progress) * (1 - progress) * startY + 2 * (1 - progress) * progress * controlY + progress * progress * y);
      await mouse.move(px, py);
      await Sleep(8 + Math.random() * 18);
    }
    await Sleep(90 + Math.random() * 120);
    await mouse.down();
    await Sleep(35 + Math.random() * 35);
    await mouse.up();
    return { ok: true };
  } catch {
    return { ok: false, reason: "click_failed" };
  }
};

const Click_Normalized = async (page, point = {}) => {
  const viewport = await Viewport_Of(page);
  const width = Number(viewport?.width) || 0;
  const height = Number(viewport?.height) || 0;
  const hasMouse = typeof page?.mouse?.click === "function" || (typeof page?.mouse?.move === "function" && typeof page?.mouse?.down === "function" && typeof page?.mouse?.up === "function");
  if (width < 1 || height < 1 || !hasMouse) return { ok: false, reason: "click_unavailable" };
  const x = Math.round(Number(point.x) * width);
  const y = Math.round(Number(point.y) * height);
  const pressed = await Press_Point(page, x, y);
  return pressed.ok ? { ok: true, clicked: true, point: { x, y } } : { ok: false, reason: pressed.reason || "click_failed" };
};

const Turnstile_Click_Point = (region = null) => {
  if (!region || Number(region.width) < 8 || Number(region.height) < 8) return null;
  const x = Math.round(Number(region.x) + Math.min(34, Math.max(18, Number(region.width) * 0.11)));
  const y = Math.round(Number(region.y) + Number(region.height) / 2);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
};

const Observe_Scene = (observation = {}) => {
  if (!observation.hasAny) return "normal";
  if (observation.rateLimited) return "rate_limited";
  if (observation.login) return "login_wall";
  if (observation.blocked) return "blocked";
  if (observation.turnstile) return "turnstile_checkbox";
  if (observation.slider) return "slider";
  if (observation.cfChallenge) return "cloudflare_js";
  return "unknown";
};

export function Create_Router(options = {}) {
  const {
    VisualClick = null,
    VisualClassify = null,
    Slider = null,
    Wait = (ms) => new Promise((resolve) => {
      const timer = setTimeout(resolve, Math.max(0, Number(ms) || 0));
      timer.unref?.();
    }),
    MaxRounds = 4,
    ClassifyConfidence = 0.5,
    OnTrace = null
  } = options;

  const tracePush = (trace, entry) => {
    trace.push(entry);
    if (typeof OnTrace === "function") {
      try {
        OnTrace(entry);
      } catch {}
    }
  };

  const Observe = async (page) => {
    let html = "";
    try {
      html = String((await page?.content?.()) || "");
    } catch {
      html = "";
    }
    let dom = {};
    try {
      dom = (await page?.evaluate?.((loginType, stageSelector, turnstileSelector, sliderSelector) => {
        const visible = (el) => {
          if (!el) return false;
          const rect = el.getBoundingClientRect();
          return rect.width >= 4 && rect.height >= 4 && rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth;
        };
        const candidates = [];
        for (const el of document.querySelectorAll(turnstileSelector)) {
          if (!visible(el)) continue;
          const rect = el.getBoundingClientRect();
          candidates.push({ tag: String(el.tagName || "").toLowerCase(), src: String(el.src || ""), rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } });
        }
        candidates.sort((left, right) => right.rect.width * right.rect.height - left.rect.width * left.rect.height);
        const wrapper = candidates[0] || null;
        const frame = candidates.find((item) => item.tag === "iframe" && item.rect.width >= 100 && item.rect.height >= 24) || null;
        const slider = document.querySelector(sliderSelector);
        const login = [...document.querySelectorAll("input")].find((el) => el.type === loginType);
        return {
          turnstile: Boolean(wrapper),
          turnstileRegion: wrapper ? wrapper.rect : null,
          clickRegion: frame ? frame.rect : wrapper ? wrapper.rect : null,
          challengeStage: Boolean(document.querySelector(stageSelector)),
          slider: visible(slider),
          login: visible(login),
          title: String(document.title || ""),
          text: String(document.body?.innerText || "").slice(0, 2000)
        };
      }, Login_Type, Challenge_Stage_Selector, Turnstile_Selector, Slider_Selector)) || {};
    } catch {
      dom = {};
    }
    if (!dom || typeof dom !== "object") dom = {};
    const titleText = String(dom.title || "");
    const bodyText = String(dom.text || "");
    const marker = html ? Has_Challenge_Marker(html) : false;
    const activeChallenge = Boolean(marker || dom.challengeStage === true || Challenge_Title_Pat.test(titleText) || Challenge_Body_Pat.test(bodyText));
    const turnstile = activeChallenge && (dom.turnstile === true || Turnstile_Pat.test(`${html}\n${bodyText}`));
    const slider = dom.slider === true || Slider_Hint_Pat.test(`${html}\n${bodyText}`);
    const cfChallenge = activeChallenge && !turnstile && !slider;
    const rateLimited = Rate_Limit_Pat.test(`${bodyText}\n${html.slice(0, 4000)}`);
    const login = dom.login === true || Login_Hint_Pat.test(bodyText);
    const hasAny = Boolean(turnstile || slider || cfChallenge || rateLimited || login);
    return {
      url: typeof page?.url === "function" ? page.url() : "",
      html,
      dom,
      title: String(dom.title || ""),
      turnstile,
      slider,
      cfChallenge,
      rateLimited,
      login,
      hasAny,
      activeChallenge,
      region: dom.turnstileRegion || null,
      clickRegion: dom.clickRegion || null
    };
  };

  const Decide = (observation = {}, state = {}) => {
    const tried = new Set(Array.isArray(state.tried) ? state.tried : []);
    const classified = state.classified || null;
    if (classified) {
      const scene = String(classified.scene || "unknown");
      if (scene === "normal") {
        return observation.hasAny ? { ...Scene_Policies.unknown, scene: "unknown" } : { ...Scene_Policies.normal, scene: "normal" };
      }
      const policy = Scene_Policies[scene] || Scene_Policies.unknown;
      if (["auth", "throttle", "blocked", "unsupported", "unknown"].includes(policy.action)) return { ...policy, scene };
      if (tried.has(`classified:${scene}`)) return { ...Scene_Policies.unknown, scene };
      return { ...policy, scene, target: classified.target || null, classified: true };
    }
    if (!observation.hasAny) return { ...Scene_Policies.normal, scene: "normal" };
    if (observation.rateLimited) return { ...Scene_Policies.rate_limited, scene: "rate_limited" };
    if (observation.login) return { ...Scene_Policies.login_wall, scene: "login_wall" };
    if (observation.blocked) return { ...Scene_Policies.blocked, scene: "blocked" };
    if (observation.turnstile) {
      if (!tried.has("turnstile_click") && !tried.has("visual_click") && (observation.clickRegion || observation.region)) {
        return { ...Scene_Policies.turnstile_checkbox, scene: "turnstile_checkbox", geometry: true };
      }
      if (!tried.has("visual_click")) return { ...Scene_Policies.turnstile_checkbox, action: "visual_click", scene: "turnstile_checkbox", policy: "turnstile_checkbox" };
      return { action: "visual_classify", policy: "fallback" };
    }
    if (observation.slider) {
      if (!tried.has("slider")) return { ...Scene_Policies.slider, scene: "slider" };
      return { action: "visual_classify", policy: "fallback" };
    }
    if (observation.cfChallenge) {
      if (!tried.has("wait")) return { ...Scene_Policies.cloudflare_js, scene: "cloudflare_js" };
      return { action: "visual_classify", policy: "fallback" };
    }
    return { action: "visual_classify", policy: "fallback" };
  };

  const Handle_Page = async (page, pageOptions = {}) => {
    const rounds = Math.max(1, Math.min(8, Number(pageOptions.maxRounds) || Number(MaxRounds) || 4));
    const threshold = Number.isFinite(Number(pageOptions.confidenceThreshold)) ? Number(pageOptions.confidenceThreshold) : ClassifyConfidence;
    const trace = [];
    let classified = null;
    let tried = [];
    const Mark_Tried = (decision) => {
      if (classified && decision.classified) tried.push(`classified:${String(decision.scene || "")}`);
    };
    const Classify = async (observation, round) => {
      if (typeof VisualClassify !== "function") return { done: true, result: { ok: false, action: "unsupported", reason: "no_visual_classify", trace } };
      const cls = await Promise.resolve()
        .then(() => VisualClassify(page, { ...pageOptions, region: observation.region || pageOptions.region, signal: pageOptions.signal }))
        .catch(() => ({ ok: false, code: "failed", reason: "classify_error" }));
      tracePush(trace, { round, action: "visual_classify", ok: Boolean(cls?.ok), scene: String(cls?.scene || ""), confidence: Number(cls?.confidence) || 0, provider: cls?.provider || "", reason: cls?.reason || "" });
      if (!cls?.ok || String(cls.scene || "unknown") === "unknown" || (Number(cls.confidence) || 0) < threshold) {
        return { done: true, result: { ok: false, action: "unknown", reason: "classify_low_confidence", scene: String(cls?.scene || "unknown"), confidence: Number(cls?.confidence) || 0, trace } };
      }
      if (String(cls.scene) === "normal") {
        return { done: true, result: { ok: false, action: "unknown", reason: "classify_conflict", scene: "normal", confidence: Number(cls.confidence) || 0, trace } };
      }
      return { done: false, classified: cls };
    };
    const Settle_And_Check = async (settleMs) => {
      const budget = Math.max(0, Number(settleMs) || 0);
      const stepMs = 250;
      const steps = Math.max(1, Math.ceil(budget / stepMs));
      for (let index = 0; index < steps; index += 1) {
        await Wait(stepMs);
        const check = await Observe(page);
        if (!check.hasAny) return true;
      }
      if (classified) {
        await Wait(1000);
        const recheck = await Observe(page);
        if (!recheck.hasAny) return true;
      }
      return false;
    };
    for (let round = 1; round <= rounds; round += 1) {
      const observation = await Observe(page);
      if (!observation.hasAny) return { ok: true, action: "pass", scene: "normal", trace };
      let decision = Decide(observation, { classified, tried });
      if (decision.action === "visual_classify") {
        const outcome = await Classify(observation, round);
        if (outcome.done) return outcome.result;
        classified = outcome.classified;
        tried = [];
        decision = Decide(observation, { classified, tried });
      }
      if (decision.action === "pass") return { ok: true, action: "pass", scene: decision.scene || "normal", trace };
      if (["auth", "throttle", "blocked", "unsupported", "unknown"].includes(decision.action)) {
        return { ok: false, action: decision.action, reason: decision.reason || decision.action, scene: decision.scene || "", trace };
      }
      if (decision.action === "wait") {
        const waitMs = Math.max(50, Number(pageOptions.waitMs) || Number(decision.waitMs) || 300);
        const maxWaits = Math.max(1, Math.min(30, Number(pageOptions.maxWaits) || Number(decision.maxWaits) || 20));
        let passed = false;
        for (let waited = 0; waited < maxWaits; waited += 1) {
          tracePush(trace, { round, action: "wait", policy: decision.policy || "cloudflare_js", waited: waited + 1 });
          await Wait(waitMs);
          const check = await Observe(page);
          if (!check.hasAny) {
            passed = true;
            break;
          }
        }
        Mark_Tried(decision);
        tried.push("wait");
        if (passed) return { ok: true, action: "wait", scene: decision.scene || "cloudflare_js", trace };
        continue;
      }
      if (decision.action === "slider") {
        Mark_Tried(decision);
        if (typeof Slider !== "function") {
          tried.push("slider");
          continue;
        }
        const outcome = await Promise.resolve()
          .then(() => Slider(page, { ...pageOptions, signal: pageOptions.signal }))
          .catch(() => ({ ok: false, reason: "slider_failed" }));
        tracePush(trace, { round, action: "slider", policy: "slider", ok: Boolean(outcome?.ok), reason: outcome?.reason || "" });
        if (outcome?.ok) return { ok: true, action: "slider", scene: "slider", trace };
        tried.push("slider");
        continue;
      }
      if (decision.action === "turnstile_click") {
        let outcome = null;
        if (Valid_Point(decision.target)) {
          outcome = await Click_Normalized(page, decision.target);
        } else {
          const region = observation.clickRegion || observation.region || null;
          const point = Turnstile_Click_Point(region);
          if (point) {
            const viewport = await Viewport_Of(page);
            const inView = viewport && point.x >= 0 && point.y >= 0 && point.x <= Number(viewport.width) && point.y <= Number(viewport.height);
            if (!inView) outcome = { ok: false, reason: "click_out_of_view" };
            else {
              const pressed = await Press_Point(page, point.x, point.y);
              outcome = pressed.ok ? { ok: true, clicked: true, point, mode: "geometry" } : pressed;
            }
          } else if (typeof VisualClick === "function") {
            outcome = await Promise.resolve()
              .then(() => VisualClick(page, { ...pageOptions, region: observation.region || pageOptions.region, signal: pageOptions.signal }))
              .catch(() => ({ ok: false, reason: "visual_click_failed" }));
          } else {
            outcome = { ok: false, reason: "no_click_target" };
          }
        }
        tracePush(trace, { round, action: "turnstile_click", policy: decision.policy || "turnstile_checkbox", ok: Boolean(outcome?.ok), clicked: Boolean(outcome?.clicked), mode: outcome?.mode || "", reason: outcome?.reason || "" });
        Mark_Tried(decision);
        tried.push("turnstile_click");
        if (outcome?.ok) {
          const settled = await Settle_And_Check(Number(pageOptions.settleMs) || Number(decision.settleMs) || 1500);
          if (settled) return { ok: true, action: "turnstile_click", scene: decision.scene || "turnstile_checkbox", trace };
        }
        continue;
      }
      if (decision.action === "visual_click") {
        if (typeof VisualClick !== "function" && !Valid_Point(decision.target)) {
          tried.push("visual_click");
          continue;
        }
        let outcome = null;
        if (Valid_Point(decision.target)) {
          outcome = await Click_Normalized(page, decision.target);
        } else {
          outcome = await Promise.resolve()
            .then(() => VisualClick(page, { ...pageOptions, region: observation.region || pageOptions.region, signal: pageOptions.signal }))
            .catch(() => ({ ok: false, reason: "visual_click_failed" }));
        }
        tracePush(trace, { round, action: "visual_click", policy: decision.policy || "visual_click", ok: Boolean(outcome?.ok), clicked: Boolean(outcome?.clicked), reason: outcome?.reason || "" });
        tried.push("visual_click");
        if (outcome?.ok) {
          const settled = await Settle_And_Check(Number(pageOptions.settleMs) || 1500);
          if (settled) return { ok: true, action: "visual_click", scene: decision.scene || "turnstile_checkbox", trace };
        }
        continue;
      }
      tried.push(String(decision.action || "unknown"));
    }
    const finalObservation = await Observe(page);
    if (!finalObservation.hasAny) return { ok: true, action: "pass", scene: "normal", trace };
    return { ok: false, action: "failed", reason: "router_exhausted", trace };
  };

  const Decide_Scene = (scene, extra = {}) => ({ ...(Scene_Policies[String(scene || "unknown")] || Scene_Policies.unknown), scene: String(scene || "unknown"), ...extra });

  return { Observe, Decide, Decide_Scene, Handle_Page, Scene_Policies };
}

export default { Create_Router, Scene_Policies };
