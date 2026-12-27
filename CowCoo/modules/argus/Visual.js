import { Eigisu_Brand, Eigisu_Type } from "./Eigisu.js";
import { Build_Click_Path } from "./Track.js";

const Visual_Root_Selector = `[class*='${Eigisu_Brand}'], [id*='${Eigisu_Brand}']`;
const Visual_Default_Prompt = "这是浏览器页面截图。请定位 Cloudflare Turnstile 人机校验控件中的勾选框或需要点击的位置，不要点文字链接。只返回 JSON：{\"action\":\"click\",\"x\":0到1的归一化横坐标,\"y\":0到1的归一化纵坐标,\"confidence\":0到1}。找不到时返回 {\"action\":\"none\",\"confidence\":0}。";
const Visual_Classify_Prompt = "这是浏览器页面截图。请判断当前页面正在遇到什么风控场景。只返回 JSON：{\"scene\":\"normal|turnstile_checkbox|turnstile_grid|slider|cloudflare_js|login_wall|rate_limited|blocked|unknown\",\"confidence\":0到1,\"target\":{\"x\":0到1的归一化横坐标,\"y\":0到1的归一化纵坐标}可选,\"reason\":\"简短原因\"}。只有看到明确可点击的校验勾选框时才返回 turnstile_checkbox，并给出勾选框中心 target；不要编造坐标。";
const Visual_Scene_List = ["normal", "turnstile_checkbox", "turnstile_grid", "slider", "cloudflare_js", "login_wall", "rate_limited", "blocked", "unknown"];
const Visual_Clicks_Prompt = `这是验证码截图。请识别验证码要求并按顺序给出需要点击的所有位置，坐标相对于整张截图归一化到 0 到 1（左上角为 0,0，右下角为 1,1）。只返回 JSON：{\"clicks\":[[x,y],...],\"confidence\":0到1}。如果截图里是${Eigisu_Type.ZhSlider}题或没有需要点击的题目，返回 {\"clicks\":[],\"confidence\":0}。`;
const Visual_Eigisu_Prompts = Object.freeze({
  [Eigisu_Type.Generic]: Visual_Clicks_Prompt,
  [Eigisu_Type.Nine]: `这是${Eigisu_Type.ZhNine}验证码截图。请根据上方题目要求，在 3×3 ${Eigisu_Type.ZhNine}中找出所有匹配的格子（通常 1 到 3 个），按题目顺序点击每个匹配格子的中心。坐标相对于整张截图归一化到 0 到 1（左上角为 0,0，右下角为 1,1）。只返回 JSON：{\"clicks\":[[x,y],...],\"confidence\":0到1}。`,
  [Eigisu_Type.Word]: `这是${Eigisu_Type.ZhWord}验证码截图。请按上方题目给出的文字顺序，依次点击图中对应文字。坐标相对于整张截图归一化到 0 到 1（左上角为 0,0，右下角为 1,1）。只返回 JSON：{\"clicks\":[[x,y],...],\"confidence\":0到1}。`,
  [Eigisu_Type.Phrase]: `这是${Eigisu_Type.ZhPhrase}${Eigisu_Type.ZhClick}验证码截图。图中文字需要按能组成正确词语或句子的顺序点击；请按${Eigisu_Type.ZhPhrase}依次点击所有目标文字。坐标相对于整张截图归一化到 0 到 1（左上角为 0,0，右下角为 1,1）。只返回 JSON：{\"clicks\":[[x,y],...],\"confidence\":0到1}。`,
  [Eigisu_Type.Icon]: `这是${Eigisu_Type.ZhIcon}点选验证码截图。请按题目要求，依次点击图中对应的${Eigisu_Type.ZhIcon}。坐标相对于整张截图归一化到 0 到 1（左上角为 0,0，右下角为 1,1）。只返回 JSON：{\"clicks\":[[x,y],...],\"confidence\":0到1}。`,
  [Eigisu_Type.Click]: `这是${Eigisu_Type.ZhClick}验证码截图。请按题目要求依次点击图中对应文字或${Eigisu_Type.ZhIcon}。坐标相对于整张截图归一化到 0 到 1（左上角为 0,0，右下角为 1,1）。只返回 JSON：{\"clicks\":[[x,y],...],\"confidence\":0到1}。`
});
const Visual_Unsupported_Reasons = ["no_provider", "no_vision_provider", "no_model", "unsupported"];
const Visual_Prompt_Of = (type) => Visual_Eigisu_Prompts[String(type || Eigisu_Type.Generic).toLowerCase()] || Visual_Clicks_Prompt;

const Visual_Task_Spec = {
  id: "visual.action",
  mode: "text",
  responseType: "json",
  temperature: 0,
  maxTokens: 300,
  timeoutMs: 15000,
  systemPrompt: "",
  buildPrompt: (payload) => String(payload?.prompt || "")
};

const Visual_Duration = (startedAt) => Math.max(0, Date.now() - startedAt);
const Visual_Sleep = (ms) => new Promise((resolve) => {
  setTimeout(resolve, Math.max(0, Number(ms) || 0));
});
const Press_Page_Point = async (page, x, y) => {
  const mouse = page?.mouse;
  const canClick = typeof mouse?.click === "function";
  const canMove = typeof mouse?.move === "function" && typeof mouse?.down === "function" && typeof mouse?.up === "function";
  if (!mouse || (!canClick && !canMove)) return false;
  if (!canMove) {
    await mouse.click(x, y);
    return true;
  }
  const startX = Math.round(x - 90 - Math.random() * 60);
  const startY = Math.round(y + 60 + Math.random() * 40);
  const points = Build_Click_Path({ fromX: startX, fromY: startY, toX: x, toY: y, steps: 12, jitter: 0.8 });
  for (const point of points) {
    await mouse.move(point.x, point.y);
    await Visual_Sleep(10 + Math.random() * 16);
  }
  await Visual_Sleep(90 + Math.random() * 90);
  await mouse.down();
  await Visual_Sleep(35 + Math.random() * 30);
  await mouse.up();
  return true;
};
const Valid_Region = (region) => Boolean(region && Number.isFinite(Number(region.x)) && Number.isFinite(Number(region.y)) && Number(region.width) >= 8 && Number(region.height) >= 8 && Number(region.x) >= 0 && Number(region.y) >= 0);
const Viewport_Of = async (page) => (typeof page?.viewport === "function" ? page.viewport() : null) || (typeof page?.evaluate === "function" ? await page.evaluate(() => ({ width: window.innerWidth || 0, height: window.innerHeight || 0 })).catch(() => null) : null);
const Screenshot_For = async (page, region = null) => {
  const options = { type: "png", encoding: "base64" };
  if (Valid_Region(region)) {
    options.clip = { x: Math.max(0, Math.round(Number(region.x))), y: Math.max(0, Math.round(Number(region.y))), width: Math.max(8, Math.round(Number(region.width))), height: Math.max(8, Math.round(Number(region.height))) };
  }
  return await page.screenshot(options);
};

const Normalize_Visual_Data = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const action = String(raw.action || "none").toLowerCase();
  if (action === "none" || action === "wait") return { action, confidence: Math.max(0, Math.min(1, Number(raw.confidence) || 0)) };
  if (action !== "click") return null;
  const x = Number(raw.x);
  const y = Number(raw.y);
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return null;
  const confidence = Math.max(0, Math.min(1, Number.isFinite(Number(raw.confidence)) ? Number(raw.confidence) : 0.7));
  return { action: "click", x, y, confidence };
};

const Normalize_Clicks_Data = (raw, maxClicks = 9) => {
  if (!raw || typeof raw !== "object") return null;
  const list = Array.isArray(raw.clicks) ? raw.clicks : Array.isArray(raw.points) ? raw.points : null;
  if (!list || list.length === 0) return null;
  const limit = Math.max(1, Math.min(9, Math.floor(Number(maxClicks) || 9)));
  const clicks = [];
  for (const item of list.slice(0, limit)) {
    const x = Number(Array.isArray(item) ? item[0] : item?.x);
    const y = Number(Array.isArray(item) ? item[1] : item?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return null;
    clicks.push([x, y]);
  }
  if (clicks.length === 0) return null;
  const confidence = Math.max(0, Math.min(1, Number.isFinite(Number(raw.confidence)) ? Number(raw.confidence) : 0.7));
  return { clicks, confidence };
};

export async function Find_Eigisu_Region(page) {
  if (!page || typeof page.evaluate !== "function") return null;
  const selectors = [`.${Eigisu_Brand}_panel`, `.${Eigisu_Brand}_box`, `.${Eigisu_Brand}_window`, `.${Eigisu_Brand}_holder`, `[class*='${Eigisu_Brand}_panel']`, `[class*='${Eigisu_Brand}_box']`];
  const rect = await page
    .evaluate((selectors) => {
      const seen = new Set();
      let best = null;
      for (const selector of selectors) {
        for (const element of document.querySelectorAll(selector)) {
          if (seen.has(element)) continue;
          seen.add(element);
          const style = getComputedStyle(element);
          if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) continue;
          const box = element.getBoundingClientRect();
          if (box.width < 120 || box.height < 80) continue;
          const area = box.width * box.height;
          if (!best || area > best.area) best = { x: box.left, y: box.top, width: box.width, height: box.height, area };
        }
      }
      return best ? { x: Math.max(0, best.x), y: Math.max(0, best.y), width: best.width, height: best.height } : null;
    }, selectors)
    .catch(() => null);
  return Valid_Region(rect) ? rect : null;
}

export async function Confirm_Eigisu_Answer(page, region = null) {
  if (!page || typeof page.evaluate !== "function") return false;
  const rect = Valid_Region(region) ? region : null;
  const clicked = await page
    .evaluate((clip, rootSelector, brandToken) => {
      const labels = /^(确定|确认|提交|完成|Confirm|Submit|Verify)$/i;
      const inside = (element) => {
        if (!clip) return true;
        const box = element.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        return x >= clip.x && y >= clip.y && x <= clip.x + clip.width && y <= clip.y + clip.height;
      };
      const roots = clip ? [document.body] : Array.from(document.querySelectorAll(rootSelector));
      const candidates = [];
      for (const root of roots) {
        for (const element of root.querySelectorAll("button,[role='button'],a,div,span")) {
          if (!inside(element)) continue;
          const text = String(element.textContent || "").trim();
          if (!labels.test(text)) continue;
          const style = getComputedStyle(element);
          if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) continue;
          const box = element.getBoundingClientRect();
          if (box.width < 8 || box.height < 8) continue;
          candidates.push(element);
        }
      }
      const target = candidates.find((element) => element.tagName.toLowerCase() === "button" || element.getAttribute("role") === "button" || String(element.className || "").includes(brandToken)) || candidates[0];
      if (!target) return false;
      target.click();
      return true;
    }, rect, Visual_Root_Selector, Eigisu_Brand)
    .catch(() => false);
  return clicked === true;
}

export async function Solve_Clicks_Page(page, options = {}, ctx = {}) {
  const startedAt = Date.now();
  if (!page || typeof page.screenshot !== "function") return { ok: false, code: "unsupported", reason: "no_page_surface", engine: "visual_clicks", durationMs: 0 };
  const region = Valid_Region(options.region) ? options.region : null;
  let image = "";
  try {
    image = await Screenshot_For(page, region);
  } catch {
    return { ok: false, code: "failed", reason: "screenshot_failed", engine: "visual_clicks", durationMs: 0 };
  }
  const imageUrl = /^data:image\//i.test(image) ? image : `data:image/png;base64,${image}`;
  const prompt = String(options.prompt || Visual_Prompt_Of(options.type));
  const maxClicks = Number(options.maxClicks) || 9;
  const agent = ctx.Agent || (typeof ctx.getAgent === "function" ? await Promise.resolve().then(() => ctx.getAgent()).catch(() => null) : null);
  if (!agent || typeof agent.executeTask !== "function") return { ok: false, code: "unsupported", reason: "no_agent", engine: "visual_clicks", durationMs: Visual_Duration(startedAt) };
  const messages = [
    { role: "system", content: "你是验证码视觉点击定位器。只输出 JSON，不要解释，不要输出 Markdown。" },
    { role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: imageUrl } }] }
  ];
  let result = null;
  try {
    result = await agent.executeTask({ ...Visual_Task_Spec, id: "visual.clicks", maxTokens: 500 }, { text: prompt, kind: "visual_clicks" }, {
      messages,
      responseType: "json",
      requireImage: true,
      timeoutMs: Number(options.timeoutMs) || 20000,
      gatewayMaxAttempts: 3,
      skipBreaker: true,
      signal: options.signal || null,
      logger: ctx.Hades || null
    });
  } catch (err) {
    return { ok: false, code: "failed", reason: String(err?.code || err?.message || "visual_clicks_failed"), engine: "visual_clicks", durationMs: Visual_Duration(startedAt) };
  }
  if (!result?.ok) {
    const reason = String(result?.reason || "visual_clicks_failed");
    return { ok: false, code: Visual_Unsupported_Reasons.includes(reason) ? "unsupported" : "failed", reason, engine: "visual_clicks", durationMs: Visual_Duration(startedAt) };
  }
  const data = Normalize_Clicks_Data(result.data, maxClicks);
  if (!data) return { ok: false, code: "failed", reason: "visual_invalid_data", engine: "visual_clicks", durationMs: Visual_Duration(startedAt) };
  let width = 0;
  let height = 0;
  if (!region) {
    const viewport = await Viewport_Of(page);
    width = Number(viewport?.width) || 0;
    height = Number(viewport?.height) || 0;
    if (width < 1 || height < 1) return { ok: false, code: "failed", reason: "viewport_unavailable", engine: "visual_clicks", durationMs: Visual_Duration(startedAt) };
  }
  const points = data.clicks.map(([x, y]) =>
    region
      ? { x: Math.round(Number(region.x) + x * Number(region.width)), y: Math.round(Number(region.y) + y * Number(region.height)) }
      : { x: Math.round(x * width), y: Math.round(y * height) }
  );
  let clicked = 0;
  for (let index = 0; index < points.length; index += 1) {
    if (options.signal?.aborted) return { ok: false, code: "aborted", reason: "aborted", engine: "visual_clicks", durationMs: Visual_Duration(startedAt) };
    try {
      const pressed = await Press_Page_Point(page, points[index].x, points[index].y);
      if (!pressed) return { ok: false, code: "failed", reason: "click_failed", engine: "visual_clicks", durationMs: Visual_Duration(startedAt) };
    } catch {
      return { ok: false, code: "failed", reason: "click_failed", engine: "visual_clicks", durationMs: Visual_Duration(startedAt) };
    }
    clicked += 1;
    if (index < points.length - 1) await Visual_Sleep(380 + Math.random() * 240);
  }
  return { ok: true, code: "solved", reason: "solved", clicks: data.clicks, points, clicked, confidence: data.confidence, provider: result.provider || "magpie", engine: "visual_clicks", durationMs: Visual_Duration(startedAt) };
}

export async function Solve_Visual(ticket = {}, ctx = {}) {
  const startedAt = Date.now();
  const params = ticket.params && typeof ticket.params === "object" ? ticket.params : {};
  const image = String(params.image || "").trim();
  if (!image) return { ok: false, code: "unsupported", reason: "image_missing", engine: "visual", durationMs: 0 };
  const agent = ctx.Agent || (typeof ctx.getAgent === "function" ? await Promise.resolve().then(() => ctx.getAgent()).catch(() => null) : null);
  if (!agent || typeof agent.executeTask !== "function") return { ok: false, code: "unsupported", reason: "no_agent", engine: "visual", durationMs: 0 };
  const imageUrl = /^data:image\//i.test(image) ? image : `data:image/png;base64,${image}`;
  const prompt = String(params.prompt || Visual_Default_Prompt);
  const messages = [
    { role: "system", content: "你是浏览器验证码视觉定位器。只输出 JSON，不要解释，不要输出 Markdown。" },
    { role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: imageUrl } }] }
  ];
  let result = null;
  try {
    result = await agent.executeTask(Visual_Task_Spec, { text: prompt, kind: String(params.kind || "turnstile") }, {
      messages,
      responseType: "json",
      requireImage: true,
      timeoutMs: Number(ticket.deadlineMs) || 15000,
      cacheKey: String(ticket.cacheKey || ""),
      signal: ticket.signal || null,
      logger: ctx.Hades || null
    });
  } catch (err) {
    return { ok: false, code: "failed", reason: String(err?.code || err?.message || "visual_failed"), engine: "visual", durationMs: Visual_Duration(startedAt) };
  }
  if (!result?.ok) {
    const reason = String(result?.reason || "visual_failed");
    const unsupported = ["no_provider", "no_vision_provider", "no_model", "magpie_unavailable"].includes(reason);
    return { ok: false, code: unsupported ? "unsupported" : "failed", reason, engine: "visual", durationMs: Visual_Duration(startedAt) };
  }
  const data = Normalize_Visual_Data(result.data);
  if (!data) return { ok: false, code: "failed", reason: "visual_invalid_data", engine: "visual", durationMs: Visual_Duration(startedAt) };
  return { ok: true, code: "solved", reason: "solved", data, provider: result.provider || "magpie", engine: "visual", durationMs: Visual_Duration(startedAt) };
}

export async function Classify_Page(page, options = {}, ctx = {}) {
  const startedAt = Date.now();
  if (!page || typeof page.screenshot !== "function") return { ok: false, code: "unsupported", reason: "no_page_surface", engine: "visual_classify", durationMs: 0 };
  const region = Valid_Region(options.region) ? options.region : null;
  let image = "";
  try {
    image = await Screenshot_For(page, region);
  } catch {
    return { ok: false, code: "failed", reason: "screenshot_failed", engine: "visual_classify", durationMs: 0 };
  }
  const imageUrl = /^data:image\//i.test(image) ? image : `data:image/png;base64,${image}`;
  const prompt = String(options.prompt || Visual_Classify_Prompt);
  const agent = ctx.Agent || (typeof ctx.getAgent === "function" ? await Promise.resolve().then(() => ctx.getAgent()).catch(() => null) : null);
  if (!agent || typeof agent.executeTask !== "function") return { ok: false, code: "unsupported", reason: "no_agent", engine: "visual_classify", durationMs: Visual_Duration(startedAt) };
  const messages = [
    { role: "system", content: "你是浏览器风控场景识别器。只输出 JSON，不要解释，不要输出 Markdown。" },
    { role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: imageUrl } }] }
  ];
  let result = null;
  try {
    result = await agent.executeTask({ ...Visual_Task_Spec, id: "visual.classify", mode: "text", responseType: "json", maxTokens: 400 }, { text: prompt }, {
      messages,
      responseType: "json",
      requireImage: true,
      timeoutMs: Number(options.timeoutMs) || 15000,
      signal: options.signal || null,
      logger: ctx.Hades || null
    });
  } catch (err) {
    return { ok: false, code: "failed", reason: String(err?.code || err?.message || "visual_classify_failed"), engine: "visual_classify", durationMs: Visual_Duration(startedAt) };
  }
  if (!result?.ok) {
    const reason = String(result?.reason || "visual_classify_failed");
    const unsupported = ["no_provider", "no_vision_provider", "no_model", "magpie_unavailable"].includes(reason);
    return { ok: false, code: unsupported ? "unsupported" : "failed", reason, engine: "visual_classify", durationMs: Visual_Duration(startedAt) };
  }
  const raw = result.data && typeof result.data === "object" ? result.data : null;
  const scene = String(raw?.scene || "unknown").toLowerCase();
  if (!raw || !Visual_Scene_List.includes(scene)) return { ok: false, code: "failed", reason: "classify_invalid_data", engine: "visual_classify", durationMs: Visual_Duration(startedAt) };
  const confidence = Math.max(0, Math.min(1, Number.isFinite(Number(raw.confidence)) ? Number(raw.confidence) : 0));
  const rawTarget = raw.target && typeof raw.target === "object" ? raw.target : null;
  const tx = Number(rawTarget?.x);
  const ty = Number(rawTarget?.y);
  let target = Number.isFinite(tx) && Number.isFinite(ty) && tx >= 0 && tx <= 1 && ty >= 0 && ty <= 1 ? { x: tx, y: ty } : null;
  if (target && region) {
    const viewport = await Viewport_Of(page);
    const width = Number(viewport?.width) || 0;
    const height = Number(viewport?.height) || 0;
    if (width > 0 && height > 0) {
      target = {
        x: Math.max(0, Math.min(1, (Number(region.x) + target.x * Number(region.width)) / width)),
        y: Math.max(0, Math.min(1, (Number(region.y) + target.y * Number(region.height)) / height))
      };
    }
  }
  return { ok: true, code: "classified", scene, confidence, target, reason: String(raw.reason || ""), provider: result.provider || "magpie", engine: "visual_classify", durationMs: Visual_Duration(startedAt) };
}

export async function Solve_Visual_Page(page, options = {}, ctx = {}) {
  if (!page || typeof page.screenshot !== "function") return { ok: false, code: "unsupported", reason: "no_page_surface", engine: "visual", durationMs: 0 };
  const region = Valid_Region(options.region) ? options.region : null;
  let image = "";
  try {
    image = await Screenshot_For(page, region);
  } catch {
    return { ok: false, code: "failed", reason: "screenshot_failed", engine: "visual", durationMs: 0 };
  }
  const outcome = await Solve_Visual(
    {
      ...options,
      kind: "visual",
      params: { ...(options.params || {}), image, prompt: options.prompt || Visual_Default_Prompt, kind: options.challengeKind || "turnstile" }
    },
    ctx
  );
  if (!outcome.ok || outcome.data?.action !== "click") return outcome;
  let x = 0;
  let y = 0;
  if (region) {
    x = Math.round(Number(region.x) + outcome.data.x * Number(region.width));
    y = Math.round(Number(region.y) + outcome.data.y * Number(region.height));
  } else {
    const viewport = await Viewport_Of(page);
    const width = Number(viewport?.width) || 0;
    const height = Number(viewport?.height) || 0;
    if (width < 1 || height < 1) return { ...outcome, ok: false, code: "failed", reason: "viewport_unavailable" };
    x = Math.round(outcome.data.x * width);
    y = Math.round(outcome.data.y * height);
  }
  try {
    const pressed = await Press_Page_Point(page, x, y);
    if (!pressed) return { ...outcome, ok: false, code: "failed", reason: "click_failed" };
  } catch {
    return { ...outcome, ok: false, code: "failed", reason: "click_failed" };
  }
  return { ...outcome, clicked: true, point: { x, y }, durationMs: outcome.durationMs };
}

const Gap_Arbitrate_Prompt = (candidate = {}) => {
  const x = Number(candidate?.x);
  const y = Number(candidate?.y);
  const hint = Number.isFinite(x) && Number.isFinite(y) ? `候选缺口中心约在归一化坐标 x=${x.toFixed(3)}, y=${y.toFixed(3)}（左上角为 0,0，右下角为 1,1）。` : "";
  return `这是滑块验证码背景截图。${hint}请确认缺口位置，给出缺口中心的归一化坐标。只返回 JSON：{"x":0到1,"y":0到1,"confidence":0到1}。`;
};

const Normalize_Gap_Data = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const x = Number(raw.x);
  const y = Number(raw.y);
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return null;
  const confidence = Math.max(0, Math.min(1, Number.isFinite(Number(raw.confidence)) ? Number(raw.confidence) : 0.7));
  return { x, y, confidence };
};

const Confirm_Gap_With_Image = async (imageUrl, options = {}, ctx = {}) => {
  const startedAt = Date.now();
  const { candidate = {}, signal = null, timeoutMs = 15000, Hades: Hades_Opt = null, prompt = "" } = options;
  const agent = ctx.Agent || (typeof ctx.getAgent === "function" ? await Promise.resolve().then(() => ctx.getAgent()).catch(() => null) : null);
  if (!agent || typeof agent.executeTask !== "function") return { ok: false, code: "unsupported", reason: "no_agent", engine: "visual_gap", durationMs: Visual_Duration(startedAt) };
  const text = String(prompt || Gap_Arbitrate_Prompt(candidate));
  const messages = [
    { role: "system", content: "你是验证码缺口位置校验器。只输出 JSON，不要解释，不要输出 Markdown。" },
    { role: "user", content: [{ type: "text", text }, { type: "image_url", image_url: { url: imageUrl } }] }
  ];
  let result = null;
  try {
    result = await agent.executeTask({ ...Visual_Task_Spec, id: "visual.gap", maxTokens: 200 }, { text, kind: "visual_gap" }, {
      messages,
      responseType: "json",
      requireImage: true,
      timeoutMs: Number(timeoutMs) || 15000,
      gatewayMaxAttempts: 3,
      skipBreaker: true,
      signal,
      logger: Hades_Opt
    });
  } catch (err) {
    return { ok: false, code: "failed", reason: String(err?.code || err?.message || "visual_gap_failed"), engine: "visual_gap", durationMs: Visual_Duration(startedAt) };
  }
  if (!result?.ok) {
    const reason = String(result?.reason || "visual_gap_failed");
    return { ok: false, code: Visual_Unsupported_Reasons.includes(reason) ? "unsupported" : "failed", reason, engine: "visual_gap", durationMs: Visual_Duration(startedAt) };
  }
  const data = Normalize_Gap_Data(result.data);
  if (!data) return { ok: false, code: "failed", reason: "visual_invalid_data", engine: "visual_gap", durationMs: Visual_Duration(startedAt) };
  return { ok: true, code: "confirmed", reason: "confirmed", point: { x: data.x, y: data.y }, confidence: data.confidence, provider: result.provider || "magpie", engine: "visual_gap", durationMs: Visual_Duration(startedAt) };
};

export async function Confirm_Gap_Image(options = {}, ctx = {}) {
  const { image = "" } = options;
  if (!image) return { ok: false, code: "unsupported", reason: "image_missing", engine: "visual_gap", durationMs: 0 };
  const imageUrl = /^data:image\//i.test(image) ? image : `data:image/png;base64,${image}`;
  return await Confirm_Gap_With_Image(imageUrl, options, ctx);
}

export async function Confirm_Gap_Page(page, options = {}, ctx = {}) {
  const { region = null, ...rest } = options;
  if (!page || typeof page.screenshot !== "function") return { ok: false, code: "unsupported", reason: "no_page_surface", engine: "visual_gap", durationMs: 0 };
  const rect = Valid_Region(region) ? region : null;
  let image = "";
  try {
    image = await Screenshot_For(page, rect);
  } catch {
    return { ok: false, code: "failed", reason: "screenshot_failed", engine: "visual_gap", durationMs: 0 };
  }
  return await Confirm_Gap_Image({ ...rest, image }, ctx);
}

export default { Solve_Visual, Solve_Visual_Page, Solve_Clicks_Page, Classify_Page, Confirm_Gap_Image, Confirm_Gap_Page, Find_Eigisu_Region, Confirm_Eigisu_Answer, Visual_Eigisu_Prompts, Visual_Scene_List };
