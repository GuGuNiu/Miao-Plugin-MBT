import { Detect_Anti_Crawler, Has_Challenge_Marker } from "./Parser.js";
import { Http_Session } from "./Session.js";
import { Join_Url, Normalize_Domain, Space_Page_Path } from "./Site.js";

export const Full_Score = 100;
export const Degraded_Failures = 2;
export const Down_Failures = 5;
export const Penalty_Per_Failure = 15;
export const Max_Streak_Penalty = 60;

export function Score_Of(successCount = 0, failCount = 0, consecutiveFailures = 0) {
  const successes = Math.max(0, Number(successCount) || 0);
  const failures = Math.max(0, Number(failCount) || 0);
  const streak = Math.max(0, Number(consecutiveFailures) || 0);
  const attempts = successes + failures;
  if (attempts === 0) return { score: Full_Score, status: "unknown" };
  const raw = (successes * Full_Score) / attempts - Math.min(streak * Penalty_Per_Failure, Max_Streak_Penalty);
  const score = Math.max(0, Math.min(Full_Score, Math.round(raw)));
  const status = streak >= Down_Failures ? "down" : streak >= Degraded_Failures ? "degraded" : "healthy";
  return { score, status };
}

const Rank_Weight = (status = "") => {
  if (status === "healthy") return 0;
  if (status === "unknown") return 1;
  return 2;
};

export function Order_Domains(configured = [], rows = []) {
  const health = new Map();
  for (const row of rows || []) {
    const domain = Normalize_Domain(row?.domain || "");
    if (!domain) continue;
    health.set(domain, Score_Of(row.successCount, row.failureCount, row.consecutiveFailures));
  }
  const seen = new Set();
  const ranked = [];
  for (const raw of configured || []) {
    const domain = Normalize_Domain(raw);
    if (!domain || seen.has(domain)) continue;
    seen.add(domain);
    const state = health.get(domain) || { score: Full_Score, status: "unknown" };
    ranked.push({ domain, score: state.score, status: state.status });
  }
  ranked.sort((left, right) => Rank_Weight(left.status) - Rank_Weight(right.status) || right.score - left.score);
  return ranked.map((item) => item.domain);
}

export async function Probe_All(options = {}) {
  const { Hermes = null, domains = [], timeoutMs = 15000, concurrency = 4, signal = null } = options;
  const queue = [];
  for (const raw of domains || []) {
    const domain = Normalize_Domain(raw);
    if (domain && !queue.includes(domain)) queue.push(domain);
  }
  const results = [];
  const worker = async () => {
    while (queue.length) {
      const domain = queue.shift();
      const session = Http_Session({ Hermes, timeoutMs, signal });
      const startedMs = Date.now();
      let result = { domain, ok: false, status: 0, latencyMs: 0, error: "" };
      try {
        const response = await session.get(Join_Url(domain, Space_Page_Path));
        const latencyMs = Date.now() - startedMs;
        const challenge = Has_Challenge_Marker(response.text);
        const ok = response.ok === true && (response.status < 400 || challenge);
        const anti = response.ok === true && !ok ? Detect_Anti_Crawler(response.status, response.text, response.headers) : { signals: [] };
        result = { domain, ok, status: response.status, latencyMs, error: ok ? "" : String(response.error?.message || (anti.signals.length ? "站点拦截" : "站点不可达")) };
      } finally {
        session.close();
      }
      results.push(result);
    }
  };
  const limit = Math.max(1, Math.min(Number(concurrency) || 1, queue.length || 1));
  await Promise.all(Array.from({ length: limit }, () => worker()));
  return results;
}
