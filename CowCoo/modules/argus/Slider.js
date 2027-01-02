import { Resolve_Providers } from "./Providers.js";
import { Find_Gap, Find_Alpha_Bounds, Gap_Confidence_Threshold } from "./Pic.js";
import { Build_Trajectory, Build_Human_Trajectory } from "./Track.js";
import { Confirm_Gap_Page } from "./Visual.js";

const Slider_Nav_Timeout_Ms = 20000;
const Slider_Settle_Ms = 1400;
const Slider_Retry_Ms = 900;
const Slider_Max_Attempts = 2;
const Slider_State_Poll_Ms = 250;
const Slider_State_Timeout_Ms = 6000;
const Slice_Core_Alpha = 220;
const Slice_Mid_Alpha = 128;

const Sleep = (ms) => new Promise((resolve) => {
  setTimeout(resolve, Math.max(0, Number(ms) || 0));
});

function Throw_If_Aborted(signal) {
  if (!signal?.aborted) return;
  const err = new Error("拖拽处理已取消");
  err.name = "AbortError";
  throw err;
}

function Frames_Of(page) {
  if (typeof page?.frames === "function") return page.frames();
  if (typeof page?.mainFrame === "function") return [page.mainFrame()];
  return [page];
}

async function Visible_Element(frame, selectors, visible = true) {
  if (!frame || !Array.isArray(selectors) || selectors.length === 0 || typeof frame.$$ !== "function") return null;
  const elements = await frame.$$(selectors.join(",")).catch(() => []);
  for (const element of elements) {
    if (!visible) return element;
    const box = await element.boundingBox().catch(() => null);
    if (box && box.width >= 2 && box.height >= 2) return element;
  }
  return null;
}

async function Locate_In_Frame(frame, provider) {
  const slider = await Visible_Element(frame, provider.slider);
  if (!slider) return null;
  const sliderBox = await slider.boundingBox().catch(() => null);
  if (!sliderBox || sliderBox.width < 8 || sliderBox.height < 8) return null;
  if (provider.mode === "slide-to-end") {
    const track = await Visible_Element(frame, provider.track);
    if (!track) return null;
    const trackBox = await track.boundingBox().catch(() => null);
    if (!trackBox || trackBox.width < sliderBox.width + 40) return null;
    return { frame, provider, slider, track, background: null, slice: null, fullBackground: null };
  }
  const background = await Visible_Element(frame, provider.background);
  if (!background) return null;
  const backgroundBox = await background.boundingBox().catch(() => null);
  if (!backgroundBox || backgroundBox.width < 100 || backgroundBox.height < 50) return null;
  if (sliderBox.width > backgroundBox.width * 1.5 || sliderBox.height > backgroundBox.height * 1.5) return null;
  let slice = await Visible_Element(frame, provider.slice);
  if (slice) {
    const sliceBox = await slice.boundingBox().catch(() => null);
    if (!sliceBox || sliceBox.width < 8 || sliceBox.height < 8) slice = null;
  }
  const fullBackground = await Visible_Element(frame, provider.fullBackground, false);
  return { frame, provider, slider, background, slice, fullBackground };
}

async function Locate_Context(page, providers) {
  const frames = Frames_Of(page);
  for (const provider of providers) {
    for (const frame of frames) {
      const context = await Locate_In_Frame(frame, provider).catch(() => null);
      if (context) return context;
    }
  }
  return null;
}

async function Click_Start(page, providers) {
  const frames = Frames_Of(page);
  for (const provider of providers) {
    for (const frame of frames) {
      const element = await Visible_Element(frame, provider.start).catch(() => null);
      if (!element) continue;
      await element.click().catch(() => {});
      await Sleep(1000);
      return true;
    }
  }
  return false;
}

async function Click_Refresh(context) {
  const element = await Visible_Element(context.frame, context.provider.refresh).catch(() => null);
  if (!element) return false;
  await element.click().catch(() => false);
  await Sleep(Slider_Retry_Ms);
  return true;
}

async function Read_Pic(element, frame) {
  if (!element || !frame) return null;
  let raw = await element.evaluate(async (sourceElement) => {
    const encode = (bytes) => {
      let binary = "";
      for (let index = 0; index < bytes.length; index += 32768) binary += String.fromCharCode(...bytes.subarray(index, index + 32768));
      return btoa(binary);
    };
    const read = (source, width, height) => {
      if (!source || width < 8 || height < 8) return null;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return null;
      context.drawImage(source, 0, 0, width, height);
      return { width, height, data: encode(context.getImageData(0, 0, width, height).data) };
    };
    try {
      if (sourceElement instanceof HTMLCanvasElement) return read(sourceElement, sourceElement.width, sourceElement.height);
      if (sourceElement instanceof HTMLImageElement) {
        await sourceElement.decode().catch(() => {});
        return read(sourceElement, sourceElement.naturalWidth, sourceElement.naturalHeight);
      }
      const backgroundImage = getComputedStyle(sourceElement).backgroundImage;
      const match = /url\(\s*["']?(.*?)["']?\s*\)/i.exec(backgroundImage);
      if (!match || !match[1]) return null;
      const image = new Image();
      image.src = match[1];
      await image.decode();
      return read(image, image.naturalWidth, image.naturalHeight);
    } catch {
      return null;
    }
  }).catch(() => null);
  if (!raw && typeof element.screenshot === "function") {
    const shot = await element.screenshot({ encoding: "base64" }).catch(() => null);
    if (shot) {
      const base64 = Buffer.isBuffer(shot) ? shot.toString("base64") : String(shot);
      raw = await frame.evaluate(async (data) => {
        try {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const context = canvas.getContext("2d", { willReadFrequently: true });
          context.drawImage(image, 0, 0);
          const bytes = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let binary = "";
          for (let index = 0; index < bytes.length; index += 32768) binary += String.fromCharCode(...bytes.subarray(index, index + 32768));
          return { width: canvas.width, height: canvas.height, data: btoa(binary) };
        } catch {
          return null;
        }
      }, base64).catch(() => null);
    }
  }
  if (!raw?.data || !raw.width || !raw.height) return null;
  return { width: raw.width, height: raw.height, data: new Uint8ClampedArray(Buffer.from(raw.data, "base64")) };
}

async function Read_Context_Pics(context) {
  const background = await Read_Pic(context.background, context.frame);
  if (!background) return null;
  const slice = context.slice ? await Read_Pic(context.slice, context.frame) : null;
  const fullBackground = context.fullBackground ? await Read_Pic(context.fullBackground, context.frame) : null;
  return { background, slice, fullBackground };
}

async function Distance_Of(context, gap, distanceOffset = 0) {
  const backgroundBox = await context.background.boundingBox().catch(() => null);
  if (!backgroundBox || !gap || backgroundBox.width <= 0) return 0;
  const scale = backgroundBox.width / context.pics.background.width;
  if (Number.isFinite(gap.distance)) {
    let sliceOffset = 0;
    if (context.slice) {
      const sliceBox = await context.slice.boundingBox().catch(() => null);
      if (sliceBox) sliceOffset = sliceBox.x - backgroundBox.x;
    }
    return Math.max(0, gap.distance * scale - sliceOffset + Number(distanceOffset || 0));
  }
  let startOffset = Number(gap.startX) > 0 ? Number(gap.startX) * scale : 0;
  let sliceWidth = 0;
  let centerAligned = false;
  if (!startOffset && context.pics.slice) {
    const coreBounds = [Slice_Core_Alpha, Slice_Mid_Alpha].map((alpha) => Find_Alpha_Bounds(context.pics.slice, alpha)).find((bounds) => bounds && bounds.width >= 8 && bounds.height >= 8) || Find_Alpha_Bounds(context.pics.slice);
    const sameCanvas = context.pics.slice.width === context.pics.background.width && context.pics.slice.height === context.pics.background.height;
    if (sameCanvas && coreBounds && coreBounds.count < context.pics.background.width * context.pics.background.height * 0.96) {
      startOffset = coreBounds.left * scale;
      sliceWidth = coreBounds.width * scale;
      centerAligned = true;
    }
  }
  if (centerAligned) {
    const gapCenter = (Number(gap.x) + (Number(gap.width) || 0) / 2) * scale;
    const sliceCenter = startOffset + sliceWidth / 2;
    return Math.max(0, gapCenter - sliceCenter + Number(distanceOffset || 0));
  }
  if (!startOffset && context.slice) {
    const sliceBox = await context.slice.boundingBox().catch(() => null);
    if (sliceBox) startOffset = sliceBox.x - backgroundBox.x;
  }
  return Math.max(0, gap.x * scale - startOffset + Number(distanceOffset || 0));
}

async function Drag_Slider(page, context, distance, signal) {
  const box = await context.slider.boundingBox();
  if (!box) throw new Error("拖拽按钮不可见");
  const startX = Math.round(box.x + box.width / 2);
  const startY = Math.round(box.y + box.height / 2);
  const travel = Math.max(1, Math.round(distance));
  const human = context.provider.mode === "slide-to-end";
  const points = human ? Build_Human_Trajectory(travel) : Build_Trajectory(travel);
  if (!human) {
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    try {
      for (const point of points) {
        Throw_If_Aborted(signal);
        await page.mouse.move(startX + point.x, startY + point.y);
        if (point.delayMs > 0) await Sleep(point.delayMs);
      }
    } finally {
      await page.mouse.up().catch(() => {});
    }
    return;
  }
  await page.mouse.move(startX, startY);
  await Sleep(120 + Math.random() * 140);
  await page.mouse.down();
  try {
    await Sleep(90 + Math.random() * 120);
    for (const point of points) {
      Throw_If_Aborted(signal);
      await page.mouse.move(startX + point.x, startY + point.y);
      if (point.delayMs > 0) await Sleep(point.delayMs);
    }
    await Sleep(80 + Math.random() * 100);
  } finally {
    await page.mouse.up().catch(() => {});
  }
}

async function Read_State(page, providers, context = null) {
  const frames = Frames_Of(page);
  for (const provider of providers) {
    for (const frame of frames) {
      if (await Visible_Element(frame, provider.success).catch(() => null)) return "success";
      if (await Visible_Element(frame, provider.failure).catch(() => null)) return "failure";
    }
  }
  const textFrame = context?.frame || frames[0];
  const text = await textFrame?.evaluate?.(() => document.body?.innerText || "").catch(() => "");
  if (!text) return "pending";
  for (const provider of providers) {
    if (Array.isArray(provider.failureText) && provider.failureText.some((pattern) => pattern.test(text))) return "failure";
  }
  if (/验证失败|校验失败|请重试|再试一次|try again|verification failed/i.test(text)) return "failure";
  for (const provider of providers) {
    if (Array.isArray(provider.successText) && provider.successText.some((pattern) => pattern.test(text))) return "success";
  }
  return "pending";
}

async function Check_State(page, providers, context = null, timeoutMs = Slider_State_Timeout_Ms) {
  const deadline = Date.now() + Math.max(0, Number(timeoutMs) || 0);
  const sliderGone = async () => {
    if (!context?.slider) return false;
    const box = await context.slider.boundingBox().catch(() => null);
    return !box || box.width < 2 || box.height < 2;
  };
  let state = await Read_State(page, providers, context);
  while (state === "pending" && Date.now() < deadline) {
    if (await sliderGone()) return "success";
    await Sleep(Slider_State_Poll_Ms);
    state = await Read_State(page, providers, context);
  }
  if (state === "pending" && await sliderGone()) return "success";
  return state;
}

function Result(ok, values = {}) {
  return { ok, ...values };
}

export async function Solve_Slider_Page(page, options = {}) {
  const {
    provider = "auto",
    selectors = {},
    maxAttempts = Slider_Max_Attempts,
    timeoutMs = 30000,
    signal = null,
    autoStart = true,
    verify = null,
    distanceOffset = 0,
    settleMs = Slider_Settle_Ms,
    getAgent = null,
    Agent = null,
    Hades: Hades_Opt = null,
    algo = undefined
  } = options;
  const startedAt = Date.now();
  const providers = Resolve_Providers(provider, selectors);
  const attemptsLimit = Math.max(1, Math.min(3, Math.floor(Number(maxAttempts) || Slider_Max_Attempts)));
  const deadlineAt = startedAt + Math.max(3000, Number(timeoutMs) || 30000);
  let lastReason = "solve_failed";
  let priorReason = "";
  for (let attempt = 1; attempt <= attemptsLimit && Date.now() < deadlineAt; attempt += 1) {
    Throw_If_Aborted(signal);
    let context = await Locate_Context(page, providers);
    if (!context && autoStart && attempt === 1) {
      await Click_Start(page, providers);
      context = await Locate_Context(page, providers);
    }
    if (!context) return Result(false, { reason: "no_slider", provider: "", attempts: attempt - 1, durationMs: Date.now() - startedAt });
    if (context.provider.mode === "slide-to-end") {
      const sliderBox = await context.slider.boundingBox().catch(() => null);
      const trackBox = await context.track.boundingBox().catch(() => null);
      const distance = sliderBox && trackBox ? Math.max(0, trackBox.x + trackBox.width - (sliderBox.x + sliderBox.width)) : 0;
      if (distance < 2) {
        lastReason = "gap_not_found";
      } else {
        await Drag_Slider(page, context, distance, signal);
        const state = typeof verify === "function" ? (await verify(page, context) ? "success" : "failure") : await Check_State(page, [context.provider, ...providers], context);
        if (state === "success") {
          return Result(true, { reason: "solved", provider: context.provider.id, attempts: attempt, distance: Math.round(distance * 100) / 100, confidence: 1, method: "slide-to-end", durationMs: Date.now() - startedAt });
        }
        lastReason = state === "failure" ? "rejected" : "unconfirmed";
        if (state === "failure") priorReason = "rejected";
        else if (state === "pending") priorReason = "unconfirmed";
        if (state === "pending") {
          const remaining = await Locate_Context(page, [context.provider]);
          if (!remaining) return Result(true, { reason: "solved", provider: context.provider.id, attempts: attempt, distance: Math.round(distance * 100) / 100, confidence: 1, method: "slide-to-end", durationMs: Date.now() - startedAt });
        }
      }
    } else {
      const pics = await Read_Context_Pics(context);
      if (!pics) {
        lastReason = "image_unreadable";
      } else {
        context.pics = pics;
        const gap = Find_Gap(algo ? { ...pics, algo } : pics);
        let resolvedGap = gap;
        if (gap && gap.confidence < Gap_Confidence_Threshold && (Agent || typeof getAgent === "function")) {
          const backgroundBox = await context.background.boundingBox().catch(() => null);
          const gapWidth = Math.max(1, Number(gap.width) || Number(pics.slice?.width) || 0);
          const confirmed = await Confirm_Gap_Page(
            page,
            {
              region: backgroundBox,
              candidate: { x: (Number(gap.x) + gapWidth / 2) / pics.background.width, y: (Number(gap.y) + Number(gap.height || 0) / 2) / pics.background.height },
              gapRatio: gapWidth / pics.background.width,
              signal,
              timeoutMs: Math.min(15000, Math.max(1000, deadlineAt - Date.now()))
            },
            { Agent, getAgent, Hades: Hades_Opt }
          ).catch(() => null);
          if (confirmed?.ok && confirmed.confidence >= Gap_Confidence_Threshold) {
            const centerX = Number(confirmed.point.x) * pics.background.width;
            const left = Math.round(centerX - gapWidth / 2);
            resolvedGap = {
              x: Math.max(0, Math.min(pics.background.width - gapWidth, left)),
              y: Math.round(Number(confirmed.point.y) * pics.background.height),
              width: gapWidth,
              height: Number(gap.height) || Number(pics.slice?.height) || 0,
              startX: Number(gap.startX) || 0,
              confidence: confirmed.confidence,
              method: "visual_gap",
              arbitrated: true
            };
          }
        }
        const distance = await Distance_Of(context, resolvedGap, distanceOffset);
        if (!resolvedGap || distance < 2) {
          lastReason = "gap_not_found";
        } else {
          await Drag_Slider(page, context, distance, signal);
          await Sleep(settleMs);
          const state = typeof verify === "function" ? (await verify(page, context) ? "success" : "failure") : await Check_State(page, [context.provider, ...providers], context);
          if (state === "success") {
            return Result(true, { reason: "solved", provider: context.provider.id, attempts: attempt, distance: Math.round(distance * 100) / 100, confidence: Math.round(resolvedGap.confidence * 1000) / 1000, method: resolvedGap.method, durationMs: Date.now() - startedAt });
          }
          lastReason = state === "failure" ? "rejected" : "unconfirmed";
          if (state === "failure") priorReason = "rejected";
          else if (state === "pending") priorReason = "unconfirmed";
          if (state === "pending") {
            const remaining = await Locate_Context(page, [context.provider]);
            if (!remaining) return Result(true, { reason: "solved", provider: context.provider.id, attempts: attempt, distance: Math.round(distance * 100) / 100, confidence: Math.round(resolvedGap.confidence * 1000) / 1000, method: resolvedGap.method, durationMs: Date.now() - startedAt });
          }
        }
      }
    }
    if (attempt < attemptsLimit) await Click_Refresh(context);
  }
  const finalReason = lastReason === "gap_not_found" && priorReason ? priorReason : lastReason;
  return Result(false, { reason: finalReason, provider: "", attempts: attemptsLimit, durationMs: Date.now() - startedAt });
}

export async function Solve_Slider(options = {}) {
  const {
    pageUrl = "",
    Morpheus = null,
    Hades = null,
    preparePage = null,
    onSolvedPage = null,
    priority = "P2",
    kind = "argus_slider",
    deadlineMs = 45000,
    signal = null,
    proxy = undefined,
    proxyKey = undefined,
    isolation = "context",
    netGuard = true,
    blockAssets = undefined,
    ...solveOptions
  } = options;
  let targetUrl = null;
  if (pageUrl) {
    try {
      targetUrl = new URL(String(pageUrl));
      if (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:") return Result(false, { reason: "invalid_url" });
    } catch {
      return Result(false, { reason: "invalid_url" });
    }
  }
  if (typeof Morpheus?.withPage !== "function") return Result(false, { reason: "no_browser" });
  const startedAt = Date.now();
  try {
    return await Morpheus.withPage(async (page) => {
      if (typeof preparePage === "function") await preparePage(page);
      if (targetUrl) {
        const navigationTimeout = Math.max(3000, Math.min(Slider_Nav_Timeout_Ms, Number(solveOptions.timeoutMs) || Slider_Nav_Timeout_Ms));
        page.setDefaultNavigationTimeout?.(navigationTimeout);
        await page.goto(targetUrl.href, { waitUntil: "domcontentloaded", timeout: navigationTimeout });
      }
      const outcome = await Solve_Slider_Page(page, { ...solveOptions, signal });
      if (outcome?.ok && typeof onSolvedPage === "function") await onSolvedPage(page, page.url?.() || targetUrl?.href || "").catch(() => {});
      return outcome;
    }, Hades || undefined, {
      lane: "argus-interactive",
      isolation,
      netGuard: netGuard !== false,
      ...(proxyKey ? { proxyKey } : {}),
      ...(blockAssets ? { blockAssets } : {}),
      priority,
      kind,
      deadlineMs,
      signal,
      proxy
    });
  } catch (err) {
    if (err?.name === "AbortError" || signal?.aborted) return Result(false, { reason: "aborted", durationMs: Date.now() - startedAt });
    return Result(false, { reason: String(err?.code || "browser_failed"), durationMs: Date.now() - startedAt });
  }
}

export default { Solve_Slider, Solve_Slider_Page };
