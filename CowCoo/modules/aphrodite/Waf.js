import { Classify_Risk } from "../argus/Risk.js";

export function Detect_Waf(status, html = "", headers = {}) {
  const verdict = Classify_Risk(status, html, headers);
  return { blocked: verdict.blocked, reason: verdict.reason, provider: verdict.provider || verdict.kind || "" };
}

export function Should_Fallback_Browser(scrapeResult) {
  if (!scrapeResult) return true;
  const imageCount = Array.isArray(scrapeResult.images) ? scrapeResult.images.length : Number(scrapeResult.imageCount) || 0;
  const videoCount = Array.isArray(scrapeResult.videos) ? scrapeResult.videos.length : Number(scrapeResult.videoCount) || 0;
  const pageCount = Math.max(1, Number(scrapeResult.pageCount) || 1);
  const title = String(scrapeResult.title || scrapeResult.rawTitle || "").trim();

  if (imageCount === 0 && videoCount === 0) return true;
  if (!title || /\b(?:404|not found|error)\b/i.test(title)) return true;
  if (pageCount > 1 && imageCount < pageCount * 3) return true;

  const hintMatch = /(\d{2,4})\s*[pP]\b/.exec(title);
  if (hintMatch) {
    const expected = Number(hintMatch[1]);
    if (Number.isFinite(expected) && expected > 0 && imageCount / expected < 0.7) {
      return true;
    }
  }
  return false;
}
