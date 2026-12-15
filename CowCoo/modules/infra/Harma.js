import { parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';

const Img_Re = /\.(webp|png|jpg|jpeg|bmp)$/i;
const Skip_Dirs = new Set(['.git', 'node_modules', '.github', 'dist', 'build', '.idea', '.vscode', '__macosx']);

const DirNames = Array.isArray(workerData?.dirNames) && workerData.dirNames.length > 0
    ? workerData.dirNames
    : ["gs-character", "sr-character", "zzz-character", "waves-character"];

const MaxConcurrency = Math.min(workerData?.concurrency || 32, 64);

const Max_Concurrency_Limit = 64;

const ioState = { limit: MaxConcurrency, inflight: 0, completed: 0, failed: 0 };

const ioWaiters = [];

const acquireIo = () => {
    if (ioState.inflight < ioState.limit) {
        ioState.inflight += 1;
        return Promise.resolve();
    }
    return new Promise((resolve) => ioWaiters.push(resolve));
};

const releaseIo = () => {
    const next = ioWaiters.shift();
    if (next) {
        next();
        return;
    }
    ioState.inflight = Math.max(0, ioState.inflight - 1);
};

const withIoPermit = async (fn) => {
    await acquireIo();
    try {
        return await fn();
    } finally {
        releaseIo();
    }
};

async function dispatchPool(items, limit, fn) {
    if (items.length === 0) return [];
    const results = new Array(items.length);
    let cursor = 0;
    const pool = Math.min(limit, items.length);
    const agents = new Array(pool).fill(0).map(async () => {
        while (true) {
            const idx = cursor++;
            if (idx >= items.length) break;
            try {
                results[idx] = await fn(items[idx], idx);
            } catch (err) {
                results[idx] = { __error: err };
            }
        }
    });
    await Promise.all(agents);
    return results;
}

async function probeCREDir(dirPath) {
    const stats = { images: 0, size: 0 };
    try {
        const files = await withIoPermit(() => fs.readdir(dirPath, { withFileTypes: true }));
        const imgFiles = files.filter(f => f.isFile() && Img_Re.test(f.name));
        if (imgFiles.length === 0) return stats;
        stats.images = imgFiles.length;
        const sizes = await dispatchPool(imgFiles, MaxConcurrency, async (f) => {
            try { return (await withIoPermit(() => fs.stat(path.join(dirPath, f.name)))).size; } catch { return 0; }
        });
        stats.size = sizes.reduce((sum, s) => sum + (s || 0), 0);
    } catch {}
    return stats;
}

async function probeGameDir(gamePath) {
    const gameStats = { roles: 0, images: 0, size: 0 };
    try {
        const entries = await withIoPermit(() => fs.readdir(gamePath, { withFileTypes: true }));
        const validDirs = entries.filter(e => e.isDirectory() && !e.name.startsWith('.') && !Skip_Dirs.has(e.name.toLowerCase()));
        gameStats.roles = validDirs.length;
        if (validDirs.length === 0) return gameStats;
        const charStats = await dispatchPool(validDirs, MaxConcurrency, (d) => probeCREDir(path.join(gamePath, d.name)));
        for (const cs of charStats) {
            gameStats.images += cs.images;
            gameStats.size += cs.size;
        }
    } catch {}
    return gameStats;
}

async function probeRepo(repoPath) {
    const result = {
        summary: { size: 0, gitSize: 0, filesSize: 0 },
        games: {}
    };
    const gameResults = await dispatchPool(DirNames, DirNames.length, async (dirName) => {
        const stats = await probeGameDir(path.join(repoPath, dirName));
        return { dirName, stats };
    });
    for (const { dirName, stats } of gameResults) {
        result.games[dirName] = stats;
        result.summary.filesSize += stats.size;
    }
    result.summary.size = result.summary.filesSize;
    return result;
}

async function syncBatch(payload) {
    let success = 0, fail = 0;
    const results = await dispatchPool(payload, MaxConcurrency, async ({ src, dest }) => {
        try {
            await withIoPermit(() => fs.mkdir(path.dirname(dest), { recursive: true }));
            await withIoPermit(() => fs.copyFile(src, dest));
            return true;
        } catch {
            return false;
        }
    });
    for (const ok of results) {
        if (ok) success++; else fail++;
    }
    return { success, fail };
}

async function scanStats(payload) {
    const repos = Array.isArray(payload) ? payload : (payload?.repos || []);
    const results = {};
    const repoResults = await dispatchPool(repos, Math.min(repos.length, 4), async (repo) => {
        const stats = await probeRepo(repo.path);
        return { name: repo.name, stats };
    });
    for (const { name, stats } of repoResults) {
        results[name] = stats;
    }
    return results;
}

const Beat_IntervalMs = 2000;

const startBeat = (id) => {
    const timer = setInterval(() => {
        parentPort.postMessage({ type: "PROGRESS", id });
    }, Beat_IntervalMs);
    timer.unref?.();
    return timer;
};

async function walkMeasure(root) {
    const stats = { size: 0, files: 0, dirs: 0 };
    const pending = [root];
    while (pending.length > 0) {
        const batch = pending.splice(0, 16);
        const listed = await dispatchPool(batch, batch.length, async (dir) => {
            const entries = await withIoPermit(() => fs.readdir(dir, { withFileTypes: true })).catch(() => []);
            const subDirs = [];
            const files = [];
            for (const e of entries) {
                if (e.isDirectory()) subDirs.push(path.join(dir, e.name));
                else if (e.isFile()) files.push(path.join(dir, e.name));
            }
            return { subDirs, files };
        });
        const statJobs = [];
        for (const { subDirs, files } of listed) {
            stats.dirs += subDirs.length;
            pending.push(...subDirs);
            statJobs.push(...files);
        }
        const sizes = await dispatchPool(statJobs, MaxConcurrency, (f) => withIoPermit(() => fs.stat(f)).then((s) => s.size).catch(() => 0));
        stats.files += statJobs.length;
        for (const s of sizes) stats.size += typeof s === "number" ? s : 0;
    }
    return stats;
}

async function measureDir(payload) {
    const targets = Array.isArray(payload) ? payload : Array.isArray(payload?.targets) ? payload.targets : [];
    if (targets.length === 0) return {};
    const measured = await dispatchPool(targets, Math.min(targets.length, 8), async ({ key, dir }) => {
        const stats = await walkMeasure(dir);
        return { key, ...stats };
    });
    const results = {};
    for (const item of measured) {
        if (item?.key) results[item.key] = { size: item.size || 0, files: item.files || 0, dirs: item.dirs || 0 };
    }
    return results;
}

async function hashBatch(payload) {
    const files = Array.isArray(payload) ? payload : (Array.isArray(payload?.files) ? payload.files : []);
    const digests = await dispatchPool(files, MaxConcurrency, async (file) => {
        const buf = await withIoPermit(() => fs.readFile(file)).catch(() => null);
        return { file, digest: buf ? crypto.createHash('md5').update(buf).digest('hex') : null };
    });
    const hashes = {};
    for (const item of digests) {
        if (item?.file && item?.digest) hashes[item.file] = item.digest;
    }
    return { hashes };
}

const _dispatch = {
    SYNC_BATCH: syncBatch,
    SCAN_STATS: scanStats,
    MEASURE_DIR: measureDir,
    HASH_BATCH: hashBatch
};

parentPort.on('message', async (msg) => {
    const { type, id, payload } = msg;
    if (type === 'SET_LIMITS') {
        const next = Math.floor(Number(payload?.concurrency));
        if (Number.isFinite(next) && next >= 1) ioState.limit = Math.min(next, Max_Concurrency_Limit);
        parentPort.postMessage({ type: 'DONE', id, result: { concurrency: ioState.limit, inflight: ioState.inflight } });
        return;
    }
    if (type === 'STATS') {
        parentPort.postMessage({
            type: 'DONE',
            id,
            result: { concurrency: ioState.limit, inflight: ioState.inflight, waiting: ioWaiters.length, completed: ioState.completed, failed: ioState.failed }
        });
        return;
    }
    const beat = startBeat(id);
    try {
        const fn = _dispatch[type];
        if (!fn) {
            ioState.failed += 1;
            parentPort.postMessage({ type: 'ERROR', id, error: `未知任务类型: ${type}` });
            return;
        }
        const result = await fn(payload);
        ioState.completed += 1;
        parentPort.postMessage({ type: 'DONE', id, result });
    } catch (err) {
        ioState.failed += 1;
        parentPort.postMessage({ type: 'ERROR', id, error: err.message });
    } finally {
        clearInterval(beat);
    }
});