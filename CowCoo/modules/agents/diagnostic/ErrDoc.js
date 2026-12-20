import v8 from "node:v8";

const Default_Tuning = Object.freeze({
    debounceMs: 5000,
    memoryThresholdGb: 1.2,
    memoryStressRatio: 0.85,
    minScore: 1,
    minConfidence: 0.55,
    capacity: 12,
    refillPerSec: 1,
    historyLimit: 240,
    maxScanChars: 8000,
    maxCandidates: 3
});

const Severity_Set = new Set(["SEV1", "SEV2", "SEV3", "SEV4"]);
const Nature_Set = new Set(["transient", "permanent", "config", "user", "internal"]);
const Category_Set = new Set([
    "network_io", "git_protocol", "filesystem_io", "config_invalid", "render_engine",
    "worker_abort", "scheduler_mutex", "memory_pressure", "community_repo", "studio_service",
    "fetcher_pipeline", "panel_mode", "takeover_pipe", "deps_missing", "lifecycle_state",
    "redis_io", "internal_bug", "undetermined"
]);

const Redactor_List = Object.freeze([
    [
        /bearer\s+[a-z0-9._-]{8,}/gi,
        "Bearer <redacted>"
    ],
    [
        /\b(?:sk|pk|ghp|gho|ghs|glpat|xox[abprs])[-_][a-z0-9_-]{8,}/gi,
        "<redacted-token>"
    ],
    [
        /((?:password|passwd|pwd|secret|token|apikey|api_key|api-key|authorization|cookie)\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi,
        "$1<redacted>"
    ],
    [
        /(https?:\/\/)[^:\s\/@]+:[^@\s]+@/gi,
        "$1<redacted>@"
    ],
    [
        /\b[a-z0-9+/_-]{48,}={0,2}\b/gi,
        "<redacted-blob>"
    ],
    [
        /\b[\w.+-]+@[\w-]+\.[a-z]{2,}\b/gi,
        "<mail>"
    ]
]);

function redact(value) {
    const text = String(value ?? "");
    if (!text) return "";
    let output = text;
    for (const [pattern, replacement] of Redactor_List) output = output.replace(pattern, replacement);
    return output;
}

function fnv1a(value) {
    let hash = 0x811c9dc5;
    for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
}

function normalizeVolatile(value) {
    return String(value ?? "")
        .replace(/0x[0-9a-f]+/gi, "<addr>")
        .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>")
        .replace(/\d+/g, "<n>")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
}

function positiveNumber(value, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function validateConfig(raw) {
    const errors = [];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        errors.push("根节点要写成对象");
        return { ok: false, errors };
    }
    if (raw.schema_version !== undefined && !Number.isInteger(raw.schema_version)) {
        errors.push("schema_version 要填整数");
    }
    if (raw.rules_version !== undefined && typeof raw.rules_version !== "string") {
        errors.push("rules_version 要填字符串");
    }
    const diagnosis = raw.diagnosis;
    if (!diagnosis || typeof diagnosis !== "object") {
        errors.push("diagnosis 缺失，或写得不是对象");
        return { ok: false, errors };
    }
    const rules = diagnosis.rules;
    if (!rules || typeof rules !== "object") {
        errors.push("diagnosis.rules 缺失，或写得不是对象");
        return { ok: false, errors };
    }
    for (const type of Object.keys(rules)) {
        const rule = rules[type];
        if (!rule || typeof rule !== "object") {
            errors.push(type + ": 规则要写成对象");
            continue;
        }
        if (!Array.isArray(rule.keywords) || rule.keywords.length === 0) {
            errors.push(type + ": keywords 要填非空数组");
        }
        if (!Array.isArray(rule.suggestions) || rule.suggestions.length === 0) {
            errors.push(type + ": suggestions 要填非空数组");
        }
        if (rule.severity !== undefined && !Severity_Set.has(rule.severity)) {
            errors.push(type + ": severity 填的值不认识");
        }
        if (rule.nature !== undefined && !Nature_Set.has(rule.nature)) {
            errors.push(type + ": nature 填的值不认识");
        }
        if (rule.category !== undefined && !Category_Set.has(rule.category)) {
            errors.push(type + ": category 填的值不认识");
        }
        if (rule.weight !== undefined && !(Number(rule.weight) > 0)) {
            errors.push(type + ": weight 要填正数");
        }
        if (rule.patterns !== undefined) {
            if (!Array.isArray(rule.patterns)) {
                errors.push(type + ": patterns 要填数组");
            } else {
                for (const pattern of rule.patterns) {
                    if (typeof pattern !== "string") {
                        errors.push(type + ": patterns 里的每一项都要是文字");
                        continue;
                    }
                    try {
                        new RegExp(pattern, "i");
                    } catch {
                        errors.push(type + ": 正则语法不对 " + pattern);
                    }
                }
            }
        }
    }
    return { ok: errors.length === 0, errors };
}

export function ErrDoc(Nomos) {
    const state = {
        config: null,
        compiled: null,
        lastError: null,
        loadedAt: 0,
        buckets: new Map(),
        history: new Map(),
        stats: { classified: 0, undetermined: 0, reports: 0, throttled: 0, reloads: 0, rejected: 0 }
    };

    function tuning() {
        return state.compiled?.tuning ?? Default_Tuning;
    }

    function compile(raw) {
        const diagnosis = raw?.diagnosis ?? {};
        const fallback = Default_Tuning;
        const settings = {
            debounceMs: positiveNumber(diagnosis.debounce_ms, fallback.debounceMs),
            memoryThresholdGb: positiveNumber(diagnosis.memory_threshold_gb, fallback.memoryThresholdGb),
            memoryStressRatio: positiveNumber(diagnosis.memory_stress_ratio, fallback.memoryStressRatio),
            minScore: positiveNumber(diagnosis.min_score, fallback.minScore),
            minConfidence: positiveNumber(diagnosis.min_confidence, fallback.minConfidence),
            capacity: positiveNumber(diagnosis.rate?.capacity, fallback.capacity),
            refillPerSec: positiveNumber(diagnosis.rate?.refill_per_sec, fallback.refillPerSec),
            historyLimit: positiveNumber(diagnosis.history_limit, fallback.historyLimit),
            maxScanChars: positiveNumber(diagnosis.max_scan_chars, fallback.maxScanChars),
            maxCandidates: fallback.maxCandidates
        };

        const rules = [];
        for (const [type, rule] of Object.entries(diagnosis.rules ?? {})) {
            const keywords = (Array.isArray(rule?.keywords) ? rule.keywords : [])
                .filter(item => typeof item === "string" && item.trim())
                .map(item => item.trim().toLowerCase());
            if (keywords.length === 0) continue;

            const patterns = [];
            for (const item of Array.isArray(rule?.patterns) ? rule.patterns : []) {
                if (typeof item !== "string") continue;
                try {
                    patterns.push(new RegExp(item, "i"));
                } catch {
                    continue;
                }
            }

            const suggestions = (Array.isArray(rule?.suggestions) ? rule.suggestions : [])
                .filter(item => typeof item === "string" && item.trim());

            rules.push(Object.freeze({
                type,
                order: rules.length,
                weight: positiveNumber(rule?.weight, 1),
                severity: Severity_Set.has(rule?.severity) ? rule.severity : "SEV2",
                nature: Nature_Set.has(rule?.nature) ? rule.nature : "internal",
                category: Category_Set.has(rule?.category) ? rule.category : "internal_bug",
                keywords: Object.freeze(keywords),
                patterns: Object.freeze(patterns),
                codes: Object.freeze((Array.isArray(rule?.codes) ? rule.codes : []).map(item => String(item).toUpperCase())),
                suggestions: Object.freeze(suggestions),
                probe: typeof rule?.probe === "string" && rule.probe.trim() ? rule.probe.trim() : null
            }));
        }

        return Object.freeze({
            schemaVersion: Number.isInteger(raw?.schema_version) ? raw.schema_version : 1,
            version: typeof raw?.rules_version === "string" ? raw.rules_version : "unversioned",
            tuning: Object.freeze(settings),
            rules: Object.freeze(rules),
            common: Object.freeze((Array.isArray(diagnosis.common_suggestions) ? diagnosis.common_suggestions : [])
                .filter(item => typeof item === "string" && item.trim()))
        });
    }

    function applyConfig(raw) {
        const verdict = validateConfig(raw);
        if (!verdict.ok) {
            state.lastError = verdict.errors;
            state.stats.rejected += 1;
            return state.compiled;
        }
        state.config = raw;
        state.compiled = compile(raw);
        state.lastError = null;
        state.loadedAt = Date.now();
        state.stats.reloads += 1;
        return state.compiled;
    }

    async function loadConfig(force = false) {
        if (state.compiled && !force) return state.config;
        try {
            const raw = await Nomos.getDiagnosisConfig();
            applyConfig(raw);
        } catch (err) {
            state.lastError = [String(err?.message ?? err)];
        }
        return state.config;
    }

    async function reload() {
        return loadConfig(true);
    }

    function scoreRules(err) {
        const compiled = state.compiled;
        if (!compiled || compiled.rules.length === 0) return [];

        const message = String(err?.message ?? "");
        const stderr = String(err?.stderr ?? "");
        const text = (message + " " + stderr).slice(0, compiled.tuning.maxScanChars).toLowerCase();
        const code = err?.code === undefined || err?.code === null ? "" : String(err.code).toUpperCase();

        const scored = [];
        for (const rule of compiled.rules) {
            let score = 0;
            const evidence = [];
            for (const keyword of rule.keywords) {
                if (text.includes(keyword)) {
                    score += rule.weight;
                    evidence.push({ field: "keyword", value: keyword });
                }
            }
            for (const pattern of rule.patterns) {
                if (pattern.test(text)) {
                    score += rule.weight * 1.5;
                    evidence.push({ field: "pattern", value: pattern.source });
                }
            }
            if (code && rule.codes.includes(code)) {
                score += rule.weight * 2;
                evidence.push({ field: "code", value: code });
            }
            if (score > 0) {
                scored.push({ type: rule.type, score, specificity: evidence.length, evidence, rule });
            }
        }

        scored.sort((left, right) => {
            if (right.score !== left.score) return right.score - left.score;
            if (right.specificity !== left.specificity) return right.specificity - left.specificity;
            return left.rule.order - right.rule.order;
        });
        return scored;
    }

    function classify(err, options = {}) {
        const compiled = state.compiled;
        const settings = tuning();
        const scored = scoreRules(err);
        state.stats.classified += 1;

        const top = scored[0] ?? null;
        const runnerUp = scored[1] ?? null;
        const minScore = positiveNumber(options.minScore, settings.minScore);
        const minConfidence = positiveNumber(options.minConfidence, settings.minConfidence);

        let confidence = 0;
        if (top) {
            const absolute = top.score / (top.score + 2);
            const margin = (top.score - (runnerUp?.score ?? 0)) / top.score;
            confidence = Math.max(0, Math.min(1, absolute * 0.5 + margin * 0.5));
        }

        const undetermined = !top || top.score < minScore || confidence < minConfidence;
        if (undetermined) state.stats.undetermined += 1;

        const rule = top?.rule ?? null;
        const ceiling = (top?.score ?? 0) + 2;
        return {
            type: top?.type ?? "UNKNOWN",
            category: rule?.category ?? "undetermined",
            severity: rule?.severity ?? "SEV3",
            nature: rule?.nature ?? "internal",
            confidence: Number(confidence.toFixed(4)),
            undetermined,
            rulesVersion: compiled?.version ?? "unversioned",
            suggestedProbe: rule?.probe ?? null,
            evidence: top?.evidence ?? [],
            candidates: scored.slice(0, settings.maxCandidates).map(item => ({
                type: item.type,
                score: item.score,
                confidence: Number((item.score / ceiling).toFixed(4)),
                evidence: item.evidence
            })),
            failedPredicates: undetermined ? ["insufficient_signal"] : []
        };
    }

    function diagnose(err) {
        return classify(err).type;
    }

    function fingerprint(err) {
        const message = normalizeVolatile(err?.message ?? "");
        const code = err?.code === undefined || err?.code === null ? "" : String(err.code);
        const frames = [];
        for (const line of String(err?.stack ?? "").split("\n")) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("at ")) continue;
            if (/node_modules|node:internal/.test(trimmed)) continue;
            frames.push(normalizeVolatile(trimmed));
            if (frames.length === 3) break;
        }
        return "fp_" + fnv1a([message, code, frames.join("|")].join("#"));
    }

    function take(key) {
        const settings = tuning();
        const now = Date.now();
        const entry = state.buckets.get(key) ?? { tokens: settings.capacity, at: now };
        const refilled = Math.max(0, ((now - entry.at) / 1000) * settings.refillPerSec);
        entry.tokens = Math.min(settings.capacity, entry.tokens + refilled);
        entry.at = now;
        if (entry.tokens < 1) {
            state.buckets.set(key, entry);
            return false;
        }
        entry.tokens -= 1;
        state.buckets.set(key, entry);
        return true;
    }

    function shouldReport(opName, errCode, fingerprintValue) {
        const settings = tuning();
        const key = fingerprintValue ? "fp:" + fingerprintValue : opName + ":" + errCode;
        const now = Date.now();
        const last = state.history.get(key);
        if (last !== undefined && now - last < settings.debounceMs) {
            state.stats.throttled += 1;
            return false;
        }
        if (!take("global")) {
            state.stats.throttled += 1;
            return false;
        }
        state.history.set(key, now);
        if (state.history.size > settings.historyLimit) {
            const stale = now - settings.debounceMs * 4;
            for (const [entryKey, at] of state.history) {
                if (at < stale) state.history.delete(entryKey);
            }
            if (state.history.size > settings.historyLimit) state.history.clear();
        }
        state.stats.reports += 1;
        return true;
    }

    function getSuggestions(type) {
        const compiled = state.compiled;
        if (!compiled) return [];
        const rule = compiled.rules.find(item => item.type === type);
        return [...(rule?.suggestions ?? []), ...compiled.common];
    }

    function isSystemStressed() {
        const settings = tuning();
        const usage = process.memoryUsage();
        const heapLimit = v8.getHeapStatistics().heap_size_limit || 0;
        const heapRatio = heapLimit > 0 ? usage.heapUsed / heapLimit : 0;
        const rssLimit = settings.memoryThresholdGb * 1024 * 1024 * 1024;
        return heapRatio >= settings.memoryStressRatio || usage.rss > rssLimit;
    }

    function snapshot() {
        return {
            version: state.compiled?.version ?? "unversioned",
            schemaVersion: state.compiled?.schemaVersion ?? 1,
            ruleCount: state.compiled?.rules.length ?? 0,
            dimensions: (state.compiled?.rules ?? []).map(item => item.type),
            loadedAt: state.loadedAt,
            lastError: state.lastError
        };
    }

    function stats() {
        return { ...state.stats, policy: snapshot() };
    }

    return {
        loadConfig,
        reload,
        shouldReport,
        diagnose,
        classify,
        fingerprint,
        getSuggestions,
        isSystemStressed,
        validateConfig,
        redact,
        snapshot,
        stats
    };
}

export default { ErrDoc };