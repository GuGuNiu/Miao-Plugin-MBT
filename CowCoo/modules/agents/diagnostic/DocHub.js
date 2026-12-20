import os from "node:os";
import path from "node:path";
import fsPromises from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ErrDoc } from "./ErrDoc.js";
import { Resolve_Hades } from "../../infra/Hades.js";

function markdownToHtml(md) {
    if (!md || typeof md !== 'string') return '<p>暂无分析内容</p>';

    let html = md
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    const codeBlocks = [];
    html = html.replace(/```([\s\S]*?)```/g, (_, code) => {
        const idx = codeBlocks.length;
        codeBlocks.push(code.trim());
        return `\x00CODEBLOCK${idx}\x00`;
    });

    const inlineCodes = [];
    html = html.replace(/`([^`]+)`/g, (_, code) => {
        const idx = inlineCodes.length;
        const trimmed = code.trim();
        inlineCodes.push(/^#[\u4e00-\u9fa5\w-]+$/.test(trimmed) ? `<span class="cmd-highlight">${trimmed}</span>` : `<code>${trimmed}</code>`);
        return `\x00INLINECODE${idx}\x00`;
    });

    html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/(#[\u4e00-\u9fa5\w-]+)/g, '<span class="cmd-highlight">$1</span>');
    html = html.replace(/\x00INLINECODE(\d+)\x00/g, (_, idx) => inlineCodes[Number(idx)]);

    const lines = html.split('\n');
    const out = [];
    let inUl = false;
    for (const line of lines) {
        if (/^\s*[-*]\s+/.test(line)) {
            if (!inUl) { out.push('<ul>'); inUl = true; }
            out.push('<li>' + line.replace(/^\s*[-*]\s+/, '') + '</li>');
        } else {
            if (inUl) { out.push('</ul>'); inUl = false; }
            out.push(line);
        }
    }
    if (inUl) out.push('</ul>');
    html = out.join('\n');

    html = html.split(/\n\n+/).map(block => {
        const trimmed = block.trim();
        if (!trimmed) return '';
        if (trimmed.match(/^<(h\d|ul|pre)/) || trimmed.startsWith('\x00CODEBLOCK')) return trimmed;
        return '<p>' + block.replace(/\n/g, '<br>') + '</p>';
    }).join('\n');

    html = html.replace(/\x00CODEBLOCK(\d+)\x00/g, (_, idx) => {
        return '<pre><code>' + codeBlocks[Number(idx)] + '</code></pre>';
    });

    return html;
}

const Timeline_Stages = Object.freeze([
    [/异常捕获/, 1],
    [/故障分类/, 2],
    [/指纹归组|调用栈解析/, 3],
    [/压力判定|云露分析/, 4],
    [/资产快照|报告渲染/, 5]
]);

function _timelineStage(label) {
    for (const [pattern, stage] of Timeline_Stages) if (pattern.test(label)) return stage;
    return 0;
}

export function compactTimeline(timeline) {
    const list = Array.isArray(timeline) ? timeline : [];
    if (list.length <= 5) return list.map((item, i) => ({ ...item, step: i + 1, no: String(i + 1).padStart(2, "0") }));
    const buckets = [];
    for (const item of list) {
        const stage = _timelineStage(item.label);
        const last = buckets[buckets.length - 1];
        if (last && (stage === 0 || last.stage === stage || stage < last.stage)) {
            if (!last.labels.includes(item.label)) last.labels.push(item.label);
            if (item.detail) last.detail = item.detail;
            last.at = item.at;
            last.elapsed = item.elapsed;
            continue;
        }
        buckets.push({ stage, labels: [item.label], detail: item.detail, at: item.at, elapsed: item.elapsed });
    }
    return buckets.map((bucket, i) => ({
        step: i + 1,
        no: String(i + 1).padStart(2, "0"),
        label: bucket.labels[bucket.labels.length - 1],
        detail: bucket.detail,
        at: bucket.at,
        elapsed: bucket.elapsed
    }));
}

export function DocHub(ctx = {}) {
    const {
        Ananke, Nomos, HadesEntry, getCore, Hades: HadesInjected = null,
        MiaoPluginMBT, Morpheus, Pheme, Version,
        HotModule = null, PoseidonSpear = null, Hermes = null, Cerberus = null
    } = ctx;

    const errDoc = ErrDoc(Nomos);

    let _oracleAgent = null;
    let _agentGen = -1;

    async function getOracleAgent() {
        const curGen = HotModule && HotModule.snapshot ? (() => {
            try { return HotModule.snapshot().agents?.gen ?? 0; } catch { return 0; }
        })() : 0;

        if (_oracleAgent && _agentGen === curGen) return _oracleAgent;

        const agentCtx = { Ananke, Nomos, HadesEntry, getCore, Hades: HadesInjected, MiaoPluginMBT, Hermes, Cerberus };
        agentCtx.fallbackConfig = async (Hades) => {
            const config = await Nomos.getOracleConfig(Hades);
            return config?.ai_config ? config : null;
        };

        if (HotModule) {
            const mod = await HotModule.load('agents');
        const fn = mod?.Agent ?? mod?.default?.Agent;
        _oracleAgent = fn ? fn(agentCtx) : null;
        } else {
            const { Agent } = await import("../Agents.js");
            _oracleAgent = Agent(agentCtx);
        }
        _agentGen = curGen;
        return _oracleAgent;
    }

    function _extractErrSource(err) {
        const line = err?.stack?.split('\n').find(l => l.trim().startsWith('at '));
        return line?.match(/:(\d+):\d+\)?$/)?.[1] ?? null;
    }

    function _resolveErrCode(err, diagType) {
        if (err?.code) return String(err.code);
        if (err?.status || err?.statusCode) return `HTTP_${err.status || err.statusCode}`;
        if (err?.errno) return `ERRNO_${err.errno}`;
        const msg = String(err?.message || "").toLowerCase();
        if (diagType === "STUDIO") {
            if (msg.includes("鉴权") || msg.includes("登录验证") || msg.includes("token") || msg.includes("jwt") || msg.includes("凭证")) return "ERR_STUDIO_AUTH";
            if (msg.includes("3322") || msg.includes("port") || msg.includes("端口") || msg.includes("eaddrinuse")) return "ERR_STUDIO_PORT";
            return "ERR_STUDIO_SERVICE";
        }
        if (diagType === "PANEL") {
            if (msg.includes("磁盘") || msg.includes("空间") || msg.includes("9.9")) return "ERR_PANEL_DISK";
            if (msg.includes("3323") || msg.includes("port") || msg.includes("端口")) return "ERR_PANEL_PORT";
            return "ERR_PANEL_MODE";
        }
        if (diagType === "FETCHER") {
            if (msg.includes("raw") && (msg.includes("全灭") || msg.includes("全部不通") || msg.includes("探测不通") || msg.includes("探测全部失败") || msg.includes("不可用"))) return "ERR_RAW_PROBE_DEAD";
            if (msg.includes("磁盘空间不足") || msg.includes("磁盘空间不太够") || msg.includes("磁盘可用空间不太够") || msg.includes("磁盘可用空间不够") || msg.includes("超过磁盘可用空间") || msg.includes("disk-overflow")) return "ERR_DISK_OVERFLOW";
            if (msg.includes("红线") || msg.includes("disk-floor")) return "ERR_DISK_FLOOR";
            if (msg.includes("断点") || msg.includes("分批") || msg.includes("batch")) return "ERR_FETCHER_BATCH";
            if (msg.includes("已存在") || msg.includes("装过了") || msg.includes("已经有东西了") || msg.includes("未找到") || msg.includes("没有找到")) return "ERR_FETCHER_CONFLICT";
            return "ERR_FETCHER_QUEUE";
        }
        if (diagType === "TAKEOVER") {
            if (msg.includes("锁") || msg.includes("另一个更新流程") || msg.includes("lock")) return "ERR_TAKEOVER_LOCK";
            return "ERR_TAKEOVER_PIPE";
        }
        if (diagType === "DEPS") return "ERR_DEPS_MISSING";
        if (diagType === "NETWORK") return "ERR_NETWORK_IO";
        if (diagType === "GIT") return "ERR_GIT_FAILED";
        if (diagType === "GITNOTICE") return "ERR_GITNOTICE";
        if (diagType === "FILESYSTEM") return "ERR_FS_IO";
        if (diagType === "RENDER") return "ERR_RENDER_ENGINE";
        if (diagType === "SCHEDULER") return "ERR_SCHED_MUTEX";
        if (diagType === "MEMORY") return "ERR_SYSTEM_MEMORY";
        if (diagType === "CONFIG") return "ERR_CONFIG_INVALID";
        if (diagType && diagType !== "UNKNOWN") return `ERR_${diagType}`;
        return "ERR_UNKNOWN";
    }

    function _extractErrType(err, diagType) {
        if (!err && !diagType) return null;
        const msg = (err?.message || "").toLowerCase();
        const name = err?.name || "";
        if (name === 'ReferenceError' || msg.includes('is not defined')) return "变量还没定义";
        if (name === 'TypeError') return "类型错误";
        if (name === 'SyntaxError') return "语法写错了";
        if (name === 'RangeError') return "数值超出范围";
        if (msg.includes('timeout') || msg.includes('etimedout')) return "请求超时";
        if (msg.includes('permission denied') || msg.includes('eacces') || msg.includes('eperm')) return "没有权限";
        if (diagType === "STUDIO") return msg.includes("鉴权") || msg.includes("登录验证") || msg.includes("token") ? "登录验证没通过" : "牛棚服务出错";
        if (diagType === "PANEL") return msg.includes("磁盘") ? "供图磁盘吃紧" : "图源被限制";
        if (diagType === "FETCHER") {
            if (msg.includes("raw") && (msg.includes("全灭") || msg.includes("全部不通") || msg.includes("探测不通") || msg.includes("探测全部失败") || msg.includes("不可用"))) return "行情探测没成功";
            if (msg.includes("磁盘空间不足") || msg.includes("磁盘空间不太够") || msg.includes("磁盘可用空间不太够") || msg.includes("磁盘可用空间不够") || msg.includes("超过磁盘可用空间") || msg.includes("disk-overflow")) return "磁盘空间超了";
            if (msg.includes("红线") || msg.includes("disk-floor")) return "磁盘空间快满了，下载先拦下了";
            if (msg.includes("分批") || msg.includes("断点")) return "分批下载断了";
            return "下载任务出了点问题";
        }
        if (diagType === "TAKEOVER") return "更新接管中断了";
        if (diagType === "DEPS") return "系统依赖没装齐";
        if (diagType === "NETWORK") return "网络不通";
        if (diagType === "GIT") return "Git 仓库出故障了";
        if (diagType === "GITNOTICE") return "仓库推送出故障了";
        if (diagType === "RENDER") return "渲染引擎出错";
        if (diagType === "FILESYSTEM") return "磁盘读写卡住了";
        if (diagType === "SCHEDULER") return "调度撞车了";
        if (diagType === "MEMORY") return "内存快不够用了";
        if (diagType === "CONFIG") return "配置文件坏了";
        return null;
    }

    function _decodePathText(raw) {
        const s = String(raw ?? "");
        if (!/%[0-9A-Fa-f]{2}/.test(s)) return s;
        try { return decodeURIComponent(s); } catch { return s; }
    }

    function _normalizePath(raw) {
        const s = _decodePathText(String(raw ?? "").replace(/^file:\/\//, "").replace(/\\/g, "/"));
        return s.replace(/^\/([A-Za-z]:)/, "$1");
    }

    function _decodeStackPaths(stack) {
        return String(stack ?? "").replace(/[^\s()]*[\\/][^\s()]*%[0-9A-Fa-f]{2}[^\s()]*/g, (token) => {
            try { return decodeURIComponent(token); } catch { return token; }
        });
    }

    function _shortPath(raw) {
        const p = _normalizePath(raw);
        const ops = _normalizePath(MiaoPluginMBT?.Paths?.OpsPath);
        const rel = (ops && p.startsWith(ops) ? p.slice(ops.length) : p).replace(/^\/+/, "");
        const segs = rel.split("/").filter(Boolean);
        if (!segs.length) return "未知";
        return segs.length > 4 ? `…/${segs.slice(-4).join("/")}` : rel;
    }

    function _parseStackFrames(stack) {
        const frames = [];
        const lines = String(stack ?? "").split("\n");
        for (const line of lines) {
            const t = line.trim();
            if (!t.startsWith("at ")) continue;
            const m = t.match(/^at\s+(?:(.+?)\s+\()?(.*?):(\d+):(\d+)\)?$/);
            if (!m) continue;
            const raw = m[2] ?? "";
            frames.push({
                idx: frames.length + 1,
                fn: (m[1] ?? "（匿名帧）").trim(),
                file: _shortPath(raw),
                line: Number(m[3]),
                col: Number(m[4]),
                vendor: /node_modules|node:internal|^node:/.test(raw),
                origin: frames.length === 0
            });
        }
        return frames;
    }

    function _runtimeStats() {
        const mem = process.memoryUsage();
        const toMB = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;
        const cpus = os.cpus();
        const up = process.uptime();
        return {
            pid: String(process.pid),
            node: process.version,
            platform: `${os.platform()}/${os.arch()}`,
            release: os.release(),
            cpu: `${cpus.length} 核`,
            load: os.platform() === "win32" ? "—" : os.loadavg().map((n) => n.toFixed(2)).join(" / "),
            rss: toMB(mem.rss),
            heap: toMB(mem.heapUsed),
            heapTotal: toMB(mem.heapTotal),
            external: toMB(mem.external),
            uptime: `${Math.floor(up / 60)} 分 ${Math.floor(up % 60)} 秒`,
            osUptime: `${Math.floor(os.uptime() / 3600)} 小时`,
            cwd: _shortPath(process.cwd())
        };
    }

    async function _resolveResRoot(deployed, logger) {
        const candidates = [];
        if (!deployed) {
            const poolUrl = await Nomos.getCRPRootPath(logger).catch(() => "");
            if (poolUrl) {
                try {
                    candidates.push(fileURLToPath(poolUrl));
                } catch {}
            }
        }
        candidates.push(path.join(MiaoPluginMBT.Paths.OpsPath, "resources"));
        for (const dir of candidates) {
            try {
                await fsPromises.access(path.join(dir, "fonts"));
                return dir;
            } catch {}
        }
        return "";
    }

    async function _resolveMascotPath(resRoot) {
        const roots = resRoot ? [resRoot] : [];
        roots.push(path.join(MiaoPluginMBT.Paths.OpsPath, "resources"));
        const subs = ["picture/cowcoos", "img/cowcoos", "img/icon/cowcoos"];
        for (const root of roots) {
            for (const sub of subs) {
                const file = path.join(root, ...sub.split("/"), "PM_Scientist.png");
                try {
                    await fsPromises.access(file);
                    return pathToFileURL(file).href;
                } catch {}
            }
        }
        return resRoot ? pathToFileURL(path.join(resRoot, "picture", "cowcoos", "PM_Scientist.png")).href : "";
    }

    function _parseContextRows(ctx) {
        const rows = [];
        const lines = String(ctx ?? "").split("\n");
        for (const line of lines) {
            const segs = line.split(" | ");
            for (const seg of segs) {
                const t = seg.trim();
                if (!t) continue;
                const i = t.indexOf(": ");
                if (i < 0) {
                    rows.push({ label: "原始上下文", value: t });
                    continue;
                }
                rows.push({ label: t.slice(0, i).trim(), value: t.slice(i + 2).trim() });
            }
        }
        return rows;
    }

    function _trimStack(stack, limit) {
        const s = String(stack ?? "");
        if (s.length <= limit) return s;
        const headLen = Math.floor(limit * 0.6);
        const tailLen = Math.floor(limit * 0.3);
        const head = s.slice(0, headLen);
        const tail = s.slice(s.length - tailLen);
        return `${head}\n… [已折叠 ${s.length - headLen - tailLen} 字符] …\n${tail}`;
    }


    const ORACLE_TIMEOUT_MS = 20000;
    const RENDER_TIMEOUT_MS = 18000;
    const breaker = { fails: 0, openAt: 0, threshold: 3, cooldownMs: 60000 };
    const renderPool = { active: 0, queue: [], limit: 2, depth: 8 };
    const deliverGuard = new Map();
    const counters = { reports: 0, throttled: 0, degraded: 0, renderFail: 0, oracleFail: 0, delivered: 0 };

    function _breakerOpen() {
        return breaker.openAt > 0 && Date.now() - breaker.openAt < breaker.cooldownMs;
    }

    function _breakerReset() {
        breaker.fails = 0;
        breaker.openAt = 0;
    }

    function _breakerTrip() {
        breaker.fails += 1;
        if (breaker.fails >= breaker.threshold) breaker.openAt = Date.now();
    }

    function _withTimeout(promise, ms) {
        let timer = null;
        const guard = new Promise((resolve) => {
            timer = setTimeout(() => resolve(null), ms);
        });
        return Promise.race([promise, guard]).finally(() => clearTimeout(timer));
    }

    function _acquireRender() {
        if (renderPool.active < renderPool.limit) {
            renderPool.active += 1;
            return Promise.resolve(true);
        }
        if (renderPool.queue.length >= renderPool.depth) return Promise.resolve(false);
        return new Promise((resolve) => renderPool.queue.push(resolve)).then(() => true);
    }

    function _releaseRender() {
        const next = renderPool.queue.shift();
        if (next) {
            next();
            return;
        }
        if (renderPool.active > 0) renderPool.active -= 1;
    }

    function _deliverAllowed(e, gapMs = 1200) {
        const key = String(e?.group_id ? "g:" + e.group_id : e?.user_id ? "u:" + e.user_id : "any");
        const now = Date.now();
        const last = deliverGuard.get(key) ?? 0;
        if (now - last < gapMs) return false;
        deliverGuard.set(key, now);
        if (deliverGuard.size > 200) deliverGuard.clear();
        return true;
    }

    const Severity_Label_Map = {
        SEV1: "严重异常",
        SEV2: "重要故障",
        SEV3: "一般异常",
        SEV4: "轻微提示"
    };
    const Nature_Label_Map = {
        transient: "临时波动",
        permanent: "需要修复",
        config: "配置问题",
        user: "操作提示",
        internal: "内部运行异常"
    };

    function _formatSeverityLabel(sev) {
        return Severity_Label_Map[String(sev || "").toUpperCase()] || "异常提醒";
    }

    function _formatNatureLabel(nature) {
        return Nature_Label_Map[String(nature || "").toLowerCase()] || "运行异常";
    }

    function _degradeMode(diagnosis) {
        if (errDoc.isSystemStressed()) return "text";
        return "poster";
    }

    function _verdict(opName, diagnosis) {
        const head = "操作 [" + opName + "] 没成功";
        const sevLabel = _formatSeverityLabel(diagnosis.severity);
        const natureLabel = _formatNatureLabel(diagnosis.nature);
        return head + "（" + sevLabel + " · " + natureLabel + "）";
    }

    function _plainSuggestion(text) {
        return String(text ?? "").replace(/^[-*+]\s+/, "").replace(/`/g, "").trim();
    }

    function _diagnose(opName, err, ctx = "") {
        const classification = errDoc.classify(err);
        const type = classification.type;
        const suggs = [...new Set(errDoc.getSuggestions(type))];
        const resolvedCode = _resolveErrCode(err, type);
        const safeMessage = errDoc.redact(err?.message || "");
        const safeCtx = errDoc.redact(ctx);

        const report = {
            summary: "操作 [" + opName + "] 没成功",
            contextInfo: safeCtx || "（没有更多上下文）",
            suggestions: suggs.join("\n"),
            suggestionList: suggs,
            stack: _decodeStackPaths(err?.stack) || "（调用栈没记录下来）",
            diagType: type,
            errName: err?.name || "Error",
            errCode: resolvedCode,
            errMessage: safeMessage,
            ctxRows: _parseContextRows(safeCtx),
            frames: _parseStackFrames(err?.stack),
            runtime: _runtimeStats(),
            severity: classification.severity,
            nature: classification.nature,
            category: classification.category,
            confidence: classification.confidence,
            undetermined: classification.undetermined,
            candidates: classification.candidates,
            suggestedProbe: classification.suggestedProbe,
            rulesVersion: classification.rulesVersion,
            evidence: classification.evidence,
            fingerprint: errDoc.fingerprint(err),
            stdout: "",
            stderr: ""
        };

        if (safeMessage) report.summary += "\n错误信息：" + safeMessage;
        if (err?.code) report.summary += " (Code: " + errDoc.redact(err.code) + ")";

        const scrub = (value) => (value ? (PoseidonSpear?.sanitize ? PoseidonSpear.sanitize(value) : value) : "");
        const stderr = errDoc.redact(scrub(err?.stderr));
        const stdout = errDoc.redact(scrub(err?.stdout));
        if (stdout) report.stdout = stdout.substring(0, 1200);
        if (stderr) report.stderr = stderr.substring(0, 1200);
        if (stdout || stderr) {
            report.contextInfo += "\n\n--- 进程输出 ---";
            const maxLen = 600;
            if (stdout.trim()) report.contextInfo += "\n[stdout]:\n" + stdout.substring(0, maxLen) + "...";
            if (stderr.trim()) report.contextInfo += "\n[stderr]:\n" + stderr.substring(0, maxLen) + "...";
        }

        return report;
    }

    async function _consultOracle(operationName, error, context, logger) {
        if (_breakerOpen()) return "云露分析暂时用不了，可以把这张报告图带到 GitHub 仓库 Miao-Plugin-MBT 开 issue 反馈。";
        try {
            const agent = await _withTimeout(getOracleAgent(), ORACLE_TIMEOUT_MS);
            if (!agent) {
                _breakerTrip();
                return "云露分析暂时用不了，可以把这张报告图带到 GitHub 仓库 Miao-Plugin-MBT 开 issue 反馈。";
            }
            const answer = await _withTimeout(
                Promise.resolve().then(() => agent.consult(operationName, error, context, logger)),
                ORACLE_TIMEOUT_MS
            );
            if (!answer || typeof answer !== "string") {
                _breakerTrip();
                return "云露分析暂时用不了，可以把这张报告图带到 GitHub 仓库 Miao-Plugin-MBT 开 issue 反馈。";
            }
            _breakerReset();
            return answer;
        } catch {
            _breakerTrip();
            return "云露分析暂时用不了，可以把这张报告图带到 GitHub 仓库 Miao-Plugin-MBT 开 issue 反馈。";
        }
    }

    async function _renderPoster(e, opName, err, diagnosis, aiSolution, timeline, Hades, errCode, mark) {
        const ticket = await _acquireRender();
        if (!ticket) return null;
        try {
            const context = await Nomos.getContext();
            const activeRepos = Nomos.ScanQueue(MiaoPluginMBT.Paths, MiaoPluginMBT.MBTConfig, context);
            const repoStatuses = (await Promise.all(activeRepos.map(async repo => {
                if (!(await Ananke.Audit(repo.path, true))) return null;
                return { num: repo.num, ...(await Nomos.getRepoStatus(repo.gitPath)) };
            }))).filter(Boolean);
            const primaryRepo = repoStatuses.find(r => r.num === 1) ?? repoStatuses[0];
            const activeRepoNums = new Set(repoStatuses.map(r => r.num));
            const shortSha = primaryRepo?.sha?.slice(0, 25) ?? '无';

            const coreStats = await (async () => {
                const corePath = path.join(MiaoPluginMBT.Paths.Target.Example, '咕咕牛图库管理器.js');
                const stats = await fsPromises.stat(corePath).catch(() => null);
                if (!stats) return { size: '无', mtime: '无' };
                const stamp = stats.mtime;
                const pad = (n) => String(n).padStart(2, "0");
                return {
                    size: stats.size < 1048576 ? (stats.size / 1024).toFixed(2) + " KB" : (stats.size / 1048576).toFixed(2) + " MB",
                    mtime: String(stamp.getFullYear()).slice(2) + "-" + pad(stamp.getMonth() + 1) + "-" + pad(stamp.getDate()) + " " + pad(stamp.getHours()) + ":" + pad(stamp.getMinutes())
                };
            })();

            const deployed = !!Nomos.isDeployed;
            const modulesRoot = deployed ? path.join(MiaoPluginMBT.Paths.OpsPath, "modules") : path.join(Nomos.ResPoolDir, "modules");
            const moduleCount = await (async () => {
                try {
                    const entries = await fsPromises.readdir(modulesRoot, { withFileTypes: true, recursive: true });
                    return entries.filter(entry => entry.isFile() && /\.(mjs|js)$/.test(entry.name)).length;
                } catch {
                    return 0;
                }
            })();

            const snap = {
                deployed,
                git: { sha: shortSha, branch: primaryRepo?.branch || '无' },
                repos: Array.from({ length: 5 }, (_, i) => ({ num: i + 2, active: activeRepoNums.has(i + 2) })),
                system: Nomos.getHostEnv(),
                core: { version: Version, ...coreStats, modules: moduleCount, active: activeRepoNums.has(1) }
            };
            const resRoot = await _resolveResRoot(deployed, Hades);
            const resUrl = resRoot ? pathToFileURL(resRoot).href + "/" : "";
            const mascotUrl = await _resolveMascotPath(resRoot);
            mark("资产快照", "主分支 " + snap.git.branch + " / " + activeRepoNums.size + " 个节点在线");
            const tplResult = await Morpheus.getTemplate('error_report.html');
            if (!tplResult.success) return null;

            const OpsName = (e?.msg?.startsWith('#') && !opName.startsWith('#')) ? "#" + opName : opName;
            const ViewProps = {
                operationName: OpsName,
                errMsg: diagnosis.errMessage || "原因还不清楚",
                errCode: errCode,
                errorSource: _extractErrSource(err),
                errType: _extractErrType(err, diagnosis.diagType),
                contextInfo: diagnosis.contextInfo,
                ctxRows: diagnosis.ctxRows,
                diagType: diagnosis.diagType,
                errName: diagnosis.errName,
                runtime: diagnosis.runtime,
                frames: diagnosis.frames,
                frameCount: diagnosis.frames.length,
                projectFrameCount: diagnosis.frames.filter(f => !f.vendor).length,
                stdout: diagnosis.stdout,
                stderr: diagnosis.stderr,
                timeline,
                aiSolutionText: aiSolution,
                aiSolutionHtml: markdownToHtml(aiSolution),
                verdict: _verdict(opName, diagnosis),
                severity: diagnosis.severity,
                severityLabel: _formatSeverityLabel(diagnosis.severity),
                severityClass: "sev-" + String(diagnosis.severity).slice(-1),
                nature: diagnosis.nature,
                natureLabel: _formatNatureLabel(diagnosis.nature),
                category: diagnosis.category,
                confidence: diagnosis.confidence.toFixed(2),
                confidenceRaw: diagnosis.confidence,
                rulesVersion: diagnosis.rulesVersion,
                fingerprint: diagnosis.fingerprint,
                undetermined: diagnosis.undetermined,
                candidates: diagnosis.candidates,
                stackTrace: diagnosis.stack ? _trimStack(diagnosis.stack, 3200) : null,
                snapshot: snap,
                Cow_Res_Path: resUrl,
                Mascot_Path: mascotUrl,
                error: err,
                timestamp: new Date().toLocaleString()
            };
            ViewProps.timeline = compactTimeline(timeline);

            const shot = await _withTimeout(Promise.resolve().then(() => Morpheus.shot("Error-Report", {
                htmlContent: tplResult.data,
                data: ViewProps,
                logger: Hades,
                width: 930,
                pageBoundingRect: { selector: "body" },
                Transparent_Background: true,
                MorpheusSignal: true
            })), RENDER_TIMEOUT_MS);
            return shot ?? null;
        } finally {
            _releaseRender();
        }
    }

    function _agentContext(diagnosis) {
        const parts = [diagnosis.contextInfo];
        const tops = diagnosis.suggestionList.slice(0, 5).map(_plainSuggestion).filter(Boolean);
        if (tops.length) parts.push("可以试的办法：\n" + tops.map((item, i) => (i + 1) + ". " + item).join("\n"));
        if (diagnosis.suggestedProbe) parts.push("还能再查：" + diagnosis.suggestedProbe);
        return parts.filter(Boolean).join("\n");
    }

    function _buildText(opName, err, diagnosis, aiSolution) {
        const lines = [
            "操作 [" + opName + "] 没成功",
            "结论：" + _verdict(opName, diagnosis),
            "错误：" + (diagnosis.errMessage || "原因还不清楚")
        ];
        const tops = diagnosis.suggestionList.slice(0, 3).map(_plainSuggestion);
        if (tops.length) {
            lines.push("可以试的办法：");
            for (const item of tops) lines.push(item);
        }
        if (diagnosis.suggestedProbe) lines.push("还能再查：" + diagnosis.suggestedProbe);
        if (aiSolution) lines.push("云露分析：" + aiSolution.slice(0, 1000));
        return lines.join("\n");
    }

    async function report(e, opName, err, ctxInfo = "", logger = null) {
        counters.reports += 1;
        const startedAt = Date.now();
        const Hades = Resolve_Hades(ctx, logger);
        let diagnosis = null;
        try {
            const baseCtx = e ? [
                (e.raw_message || e.msg) && "触发命令：" + (e.raw_message || e.msg),
                e.user_id && "发送者：" + e.user_id,
                e.group_id && "群组：" + e.group_id
            ].filter(Boolean).join(" | ") : "";
            ctxInfo = baseCtx ? (ctxInfo ? baseCtx + "\n附加信息：" + ctxInfo : baseCtx) : ctxInfo;

            await errDoc.loadConfig();
            diagnosis = _diagnose(opName, err, ctxInfo);
            const errCode = diagnosis.errCode;
            Hades.E(`诊断记录 [${opName}] code=${errCode} severity=${diagnosis.severity} nature=${diagnosis.nature} category=${diagnosis.category} confidence=${diagnosis.confidence.toFixed(2)} fingerprint=${diagnosis.fingerprint}`, err);

            if (!errDoc.shouldReport(opName, errCode, diagnosis.fingerprint)) {
                counters.throttled += 1;
                return { ok: false, reason: "throttled", diagType: diagnosis.diagType, errCode };
            }

            const timeline = [];
            const mark = (label, detail) => timeline.push({
                step: timeline.length + 1,
                no: String(timeline.length + 1).padStart(2, "0"),
                label,
                detail,
                at: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
                elapsed: (Date.now() - startedAt) + " ms"
            });
            mark("异常捕获", diagnosis.errName + " / " + diagnosis.diagType);
            mark("故障分类", _formatSeverityLabel(diagnosis.severity) + " · " + _formatNatureLabel(diagnosis.nature));
            mark("指纹归组", diagnosis.fingerprint);
            mark("调用栈解析", diagnosis.frames.length + " 帧");

            let aiSolution = "";
            if (errDoc.isSystemStressed()) {
                counters.degraded += 1;
                mark("云露分析", "机器负载高，这次跳过");
            } else if (_breakerOpen()) {
                mark("云露分析", "上次没成功，这轮先跳过");
            } else {
                aiSolution = await _consultOracle(opName, err, _agentContext(diagnosis), Hades);
                if (aiSolution.includes("不可用")) counters.oracleFail += 1;
                mark("云露分析", aiSolution.length + " 字");
            }

            let imgBuffer = null;
            const mode = _degradeMode(diagnosis);
            if (mode === "poster") {
                try {
                    imgBuffer = await _renderPoster(e, opName, err, diagnosis, aiSolution, timeline, Hades, errCode, mark);
                    if (!imgBuffer) {
                        counters.renderFail += 1;
                        mark("报告渲染", "图没生成出来，改成文字");
                    }
                } catch (renderErr) {
                    counters.renderFail += 1;
                    Hades.E("报告渲染失败:", renderErr);
                    imgBuffer = null;
                }
            } else {
                counters.degraded += 1;
                mark("报告渲染", "机器负载高，只发文字");
            }

            const deliverMode = imgBuffer ? "poster" : mode === "poster" ? "render-failed" : mode;
            const msg = _buildText(opName, err, diagnosis, aiSolution);

            if (!_deliverAllowed(e)) {
                counters.throttled += 1;
                return { ok: false, reason: "throttled", mode: deliverMode, diagType: diagnosis.diagType, errCode, severity: diagnosis.severity, confidence: diagnosis.confidence };
            }

            try {
                const deliveryResult = imgBuffer ? await Pheme.img(e, imgBuffer, msg, Hades) : await Pheme.send(e, msg);
                if (deliveryResult === false) throw new Error("消息接口返回失败");
                counters.delivered += 1;
            } catch (sendErr) {
                Hades.E("报告发送失败:", sendErr);
                const textResult = imgBuffer ? await Pheme.send(e, msg).catch(() => false) : false;
                if (textResult !== false) {
                    counters.delivered += 1;
                    return { ok: true, mode: "text", diagType: diagnosis.diagType, errCode, severity: diagnosis.severity, confidence: diagnosis.confidence };
                }
                Pheme.quote(e, "这次诊断报告没发出去，稍后再发一次 #咕咕牛诊断 试试。").catch(() => {});
                return { ok: false, reason: "delivery-failed", mode: deliverMode, diagType: diagnosis.diagType, errCode, severity: diagnosis.severity, confidence: diagnosis.confidence };
            }

            return { ok: true, mode: deliverMode, diagType: diagnosis.diagType, errCode, severity: diagnosis.severity, confidence: diagnosis.confidence };
        } catch (fatal) {
            Hades.E("诊断链路自身异常:", fatal);
            try {
                await Pheme.send(e, "操作 [" + opName + "] 没成功，诊断这次也没走完，稍后再发一次 #咕咕牛诊断 试试。");
            } catch {
                Pheme.quote(e, "操作 [" + opName + "] 没成功，诊断报告没能发出来。").catch(() => {});
            }
            return { ok: false, reason: "internal", diagType: diagnosis?.diagType ?? "UNKNOWN" };
        }
    }

    function _stats() {
        return {
            ...counters,
            breaker: { ...breaker, open: _breakerOpen() },
            render: { active: renderPool.active, queued: renderPool.queue.length },
            errDoc: errDoc.stats()
        };
    }

    const DocHub = {
        report,
        _diagnose,
        _consultOracle,
        _renderPoster,
        _extractErrSource,
        _extractErrType,
        _stats,
        classify: (err) => errDoc.classify(err),
        fingerprint: (err) => errDoc.fingerprint(err),
        _resetAgent: () => { _oracleAgent = null; _agentGen = -1; _breakerReset(); }
    };

    return { DocHub, ErrDoc: errDoc };
}

export default { DocHub };
