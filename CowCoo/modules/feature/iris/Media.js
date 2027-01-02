import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import fsPromises from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import path from "node:path";

export const Iris_Max_Send_Bytes = Math.floor(99.5 * 1024 * 1024);
export const Iris_Max_Send_S = 600;
export const Iris_Target_Ratio = 0.95;
export const Iris_Audio_Bps = 96000;
export const Iris_File_Prefix = "Iris-";
const Iris_Ua_TTL_Ms = 5 * 60 * 1000;
const Iris_Probe_Timeout_Ms = 20000;
const Iris_Cut_Timeout_Ms = 120000;
const Iris_Compress_Timeout_Ms = 600000;
const Iris_Range_Pad_Bytes = 64 * 1024;
const Iris_Tail_Probe_Max = 1024 * 1024;
const Iris_Range_Concurrency_Cap = 8;
const Iris_Range_Worker_Floor = 4;
const Iris_Temp_Expire_Ms = 24 * 60 * 60 * 1000;
const Iris_Temp_Sweep_Interval_Ms = 60 * 1000;
const Iris_Output_File_Reg = /^Iris-[0-9a-f]{12}\.mp4$/;
const Iris_Hw_Hevc_List = ["hevc_nvenc", "hevc_qsv", "hevc_amf", "hevc_videotoolbox"];
const Iris_Hevc_Encoders = new Set(["libx265", ...Iris_Hw_Hevc_List]);

export function Iris_Duration_S(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function Iris_Reason_Text(reason, stderr) {
  const tail = String(stderr ?? "").trim().split(/\r?\n/).filter(Boolean).slice(-1)[0] ?? "";
  if (reason === "timeout") return "处理超时";
  if (reason === "aborted") return "处理已取消";
  if (reason === "spawn") return "ffmpeg 没启动起来";
  return tail ? `ffmpeg 报错：${tail.slice(0, 120)}` : "ffmpeg 没有产出文件";
}

export function Iris_Parse_Probe(stdout) {
  let json = null;
  try {
    json = JSON.parse(String(stdout ?? ""));
  } catch {
    json = null;
  }
  const format = json?.format ?? {};
  const streams = Array.isArray(json?.streams) ? json.streams : [];
  const video = streams.find((stream) => stream?.codec_type === "video") ?? {};
  const audio = streams.find((stream) => stream?.codec_type === "audio") ?? {};
  return {
    durationS: Iris_Duration_S(format.duration),
    bytes: Number(format.size) || 0,
    bitRate: Number(format.bit_rate) || 0,
    videoBps: Number(video.bit_rate) || 0,
    audioBps: Number(audio.bit_rate) || 0,
    width: Number(video.width) || 0,
    height: Number(video.height) || 0,
    codecName: String(video.codec_name || "").toLowerCase(),
    hasVideo: Boolean(video && video.codec_type === "video"),
    hasAudio: Boolean(audio && audio.codec_type === "audio")
  };
}

export function Parse_Content_Range(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  const text = String(raw || "").trim();
  const match = /^bytes\s+(?:(\d+)-(\d+)|(\*))\s*\/\s*(\d+|\*)$/i.exec(text);
  if (!match) return null;
  const total = match[4] === "*" ? null : Number(match[4]);
  if (total !== null && (!Number.isSafeInteger(total) || total <= 0)) return null;
  if (match[3] === "*") return { start: null, end: null, total };
  const start = Number(match[1]);
  const end = Number(match[2]);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start) return null;
  if (total !== null && end >= total) return null;
  return { start, end, total };
}

export function Header_Value(headers, name) {
  if (!headers) return "";
  if (typeof headers.get === "function") return String(headers.get(name) ?? "");
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return Array.isArray(v) ? String(v[0] ?? "") : String(v ?? "");
  }
  return "";
}

export function Pick_Strong_Validator(headers) {
  const etag = Header_Value(headers, "etag").trim();
  if (etag && !/^W\//i.test(etag)) return { type: "etag", value: etag };
  const lm = Header_Value(headers, "last-modified").trim();
  if (lm && Number.isFinite(Date.parse(lm))) return { type: "last-modified", value: lm };
  return null;
}

export function Merge_Intervals(intervals = []) {
  const valid = [];
  for (const item of intervals) {
    if (!Array.isArray(item) || item.length < 2) continue;
    const start = Math.floor(Number(item[0]));
    const end = Math.floor(Number(item[1]));
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) continue;
    valid.push([Math.max(0, start), end]);
  }
  if (!valid.length) return [];
  valid.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [valid[0]];
  for (let i = 1; i < valid.length; i += 1) {
    const cur = valid[i];
    const last = merged[merged.length - 1];
    if (cur[0] <= last[1] + 1) last[1] = Math.max(last[1], cur[1]);
    else merged.push(cur);
  }
  return merged;
}

export function Intervals_Contain(coveredMerged = [], required = []) {
  if (!required.length) return true;
  if (!coveredMerged.length) return false;
  for (const [rStart, rEnd] of required) {
    if (rEnd < rStart) continue;
    let ok = false;
    for (const [cStart, cEnd] of coveredMerged) {
      if (cStart <= rStart && cEnd >= rEnd) {
        ok = true;
        break;
      }
      if (cStart > rStart) break;
    }
    if (!ok) return false;
  }
  return true;
}

export function Missing_Intervals(coveredMerged = [], start = 0, end = -1, padBytes = 0, totalSize = Infinity) {
  if (end < start) return [];
  const gaps = [];
  let cursor = start;
  for (const [cStart, cEnd] of coveredMerged) {
    if (cEnd < cursor) continue;
    if (cStart > end) break;
    if (cStart > cursor) gaps.push([cursor, Math.min(end, cStart - 1)]);
    cursor = Math.max(cursor, cEnd + 1);
    if (cursor > end) break;
  }
  if (cursor <= end) gaps.push([cursor, end]);
  if (!gaps.length || padBytes <= 0) return gaps;
  const maxEnd = Number.isFinite(totalSize) ? totalSize - 1 : Infinity;
  const padded = gaps.map(([gStart, gEnd]) => [gStart, Math.min(maxEnd, gEnd + padBytes)]);
  return Merge_Intervals(padded);
}

const Read_U64_Be = (buf, offset) => Number(buf.readBigUInt64BE(offset));

const Parse_Container_Children = (buf, start, end) => {
  const out = [];
  let offset = start;
  while (offset + 8 <= end) {
    let size = buf.readUInt32BE(offset);
    const type = buf.toString("latin1", offset + 4, offset + 8);
    let header = 8;
    if (size === 1) {
      if (offset + 16 > end) break;
      size = Read_U64_Be(buf, offset + 8);
      header = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (!Number.isFinite(size) || size < header || offset + size > end) break;
    out.push({ type, start: offset, dataStart: offset + header, end: offset + size, size });
    offset += size;
  }
  return out;
};

const Parse_Mvhd = (buf, box) => {
  if (box.dataStart + 20 > box.end) return 0;
  const version = buf.readUInt8(box.dataStart);
  if (version === 1) {
    if (box.dataStart + 32 > box.end) return 0;
    const timescale = buf.readUInt32BE(box.dataStart + 20);
    const duration = Read_U64_Be(buf, box.dataStart + 24);
    return timescale > 0 && duration > 0 ? duration / timescale : 0;
  }
  const timescale = buf.readUInt32BE(box.dataStart + 12);
  const duration = buf.readUInt32BE(box.dataStart + 16);
  return timescale > 0 && duration > 0 ? duration / timescale : 0;
};

const Parse_Mdhd = (buf, box) => {
  if (box.dataStart + 20 > box.end) return 0;
  const version = buf.readUInt8(box.dataStart);
  if (version === 1) {
    if (box.dataStart + 24 > box.end) return 0;
    return buf.readUInt32BE(box.dataStart + 20);
  }
  return buf.readUInt32BE(box.dataStart + 12);
};

const Parse_Stts = (buf, box) => {
  if (box.dataStart + 8 > box.end) return [];
  const count = buf.readUInt32BE(box.dataStart + 4);
  const entries = [];
  let pos = box.dataStart + 8;
  for (let i = 0; i < count && pos + 8 <= box.end; i += 1, pos += 8) {
    entries.push({ sampleCount: buf.readUInt32BE(pos), sampleDelta: buf.readUInt32BE(pos + 4) });
  }
  return entries;
};

const Parse_Stsc = (buf, box) => {
  if (box.dataStart + 8 > box.end) return [];
  const count = buf.readUInt32BE(box.dataStart + 4);
  const entries = [];
  let pos = box.dataStart + 8;
  for (let i = 0; i < count && pos + 12 <= box.end; i += 1, pos += 12) {
    entries.push({
      firstChunk: buf.readUInt32BE(pos),
      samplesPerChunk: buf.readUInt32BE(pos + 4)
    });
  }
  return entries;
};

const Parse_Chunk_Offsets = (buf, box, is64) => {
  if (box.dataStart + 8 > box.end) return [];
  const count = buf.readUInt32BE(box.dataStart + 4);
  const offsets = [];
  let pos = box.dataStart + 8;
  const step = is64 ? 8 : 4;
  for (let i = 0; i < count && pos + step <= box.end; i += 1, pos += step) {
    offsets.push(is64 ? Read_U64_Be(buf, pos) : buf.readUInt32BE(pos));
  }
  return offsets;
};

const Parse_Stsz = (buf, box) => {
  if (box.dataStart + 12 > box.end) return { uniformSize: 0, sampleCount: 0, sizes: [] };
  const uniformSize = buf.readUInt32BE(box.dataStart + 4);
  const sampleCount = buf.readUInt32BE(box.dataStart + 8);
  if (uniformSize > 0) return { uniformSize, sampleCount, sizes: null };
  const sizes = [];
  let pos = box.dataStart + 12;
  for (let i = 0; i < sampleCount && pos + 4 <= box.end; i += 1, pos += 4) {
    sizes.push(buf.readUInt32BE(pos));
  }
  return { uniformSize: 0, sampleCount, sizes };
};

export function Parse_Moov_Buffer(moovBuf, moovFileStart, totalSize, targetSeconds = Iris_Max_Send_S) {
  const children = Parse_Container_Children(moovBuf, 0, moovBuf.length);
  const topBox = children.length === 1 && children[0].type === "moov" ? children[0] : null;
  const boxes = topBox ? Parse_Container_Children(moovBuf, topBox.dataStart, topBox.end) : children;
  const required = [[moovFileStart, moovFileStart + moovBuf.length - 1]];
  let durationS = 0;
  let outOfBounds = false;
  let chunkTotal = 0;
  for (const box of boxes) {
    if (box.type === "mvhd") durationS = Parse_Mvhd(moovBuf, box);
    if (box.type !== "trak") continue;
    const trakChildren = Parse_Container_Children(moovBuf, box.dataStart, box.end);
    const mdia = trakChildren.find((item) => item.type === "mdia");
    if (!mdia) continue;
    const mdiaChildren = Parse_Container_Children(moovBuf, mdia.dataStart, mdia.end);
    const mdhd = mdiaChildren.find((item) => item.type === "mdhd");
    const minf = mdiaChildren.find((item) => item.type === "minf");
    if (!minf) continue;
    const minfChildren = Parse_Container_Children(moovBuf, minf.dataStart, minf.end);
    const stbl = minfChildren.find((item) => item.type === "stbl");
    if (!stbl) continue;
    const stblChildren = Parse_Container_Children(moovBuf, stbl.dataStart, stbl.end);
    const timescale = mdhd ? Parse_Mdhd(moovBuf, mdhd) : 0;
    const sttsBox = stblChildren.find((item) => item.type === "stts");
    const stscBox = stblChildren.find((item) => item.type === "stsc");
    const stcoBox = stblChildren.find((item) => item.type === "stco");
    const co64Box = stblChildren.find((item) => item.type === "co64");
    const stszBox = stblChildren.find((item) => item.type === "stsz");
    const offsets = co64Box ? Parse_Chunk_Offsets(moovBuf, co64Box, true) : stcoBox ? Parse_Chunk_Offsets(moovBuf, stcoBox, false) : [];
    const stsz = stszBox ? Parse_Stsz(moovBuf, stszBox) : { uniformSize: 0, sampleCount: 0, sizes: null };
    if (!offsets.length) continue;
    let neededSamples = stsz.sampleCount || Infinity;
    if (sttsBox && timescale > 0 && targetSeconds > 0) {
      const targetTicks = timescale * targetSeconds;
      let ticks = 0;
      let samples = 0;
      for (const run of Parse_Stts(moovBuf, sttsBox)) {
        const runTicks = run.sampleCount * run.sampleDelta;
        if (ticks + runTicks >= targetTicks) {
          const remain = Math.max(0, targetTicks - ticks);
          samples += run.sampleDelta > 0 ? Math.ceil(remain / run.sampleDelta) : run.sampleCount;
          break;
        }
        ticks += runTicks;
        samples += run.sampleCount;
      }
      if (samples > 0) neededSamples = samples;
    }
    const stsc = stscBox ? Parse_Stsc(moovBuf, stscBox) : [];
    let sampleCursor = 0;
    for (let chunkIdx = 0; chunkIdx < offsets.length && sampleCursor < neededSamples; chunkIdx += 1) {
      const chunkNum = chunkIdx + 1;
      let spc = 1;
      for (let j = stsc.length - 1; j >= 0; j -= 1) {
        if (stsc[j].firstChunk <= chunkNum) {
          spc = Math.max(1, stsc[j].samplesPerChunk);
          break;
        }
      }
      let chunkBytes = 0;
      for (let s = 0; s < spc && sampleCursor + s < (stsz.sizes ? stsz.sizes.length : stsz.sampleCount || spc); s += 1) {
        chunkBytes += stsz.uniformSize > 0 ? stsz.uniformSize : (stsz.sizes?.[sampleCursor + s] ?? 0);
      }
      sampleCursor += spc;
      const offset = offsets[chunkIdx];
      const byteLen = Math.max(1, chunkBytes);
      if (!Number.isFinite(offset) || offset < 0 || offset + byteLen > totalSize) {
        outOfBounds = true;
        break;
      }
      chunkTotal += 1;
      required.push([offset, offset + byteLen - 1]);
    }
  }
  return {
    hasMoov: true,
    durationS,
    outOfBounds,
    chunkCount: chunkTotal,
    requiredIntervals: Merge_Intervals(required)
  };
}

export async function Inspect_Mp4_File(filePath, totalSize, coveredMerged, targetSeconds = Iris_Max_Send_S) {
  const fd = await fsPromises.open(filePath, "r");
  try {
    const readAt = async (offset, length) => {
      if (offset < 0 || offset + length > totalSize) return null;
      if (!Intervals_Contain(coveredMerged, [[offset, offset + length - 1]])) return null;
      const buf = Buffer.allocUnsafe(length);
      const { bytesRead } = await fd.read(buf, 0, length, offset);
      return bytesRead === length ? buf : null;
    };
    let cursor = 0;
    let ftypSeen = false;
    while (cursor + 8 <= totalSize) {
      const head = await readAt(cursor, Math.min(16, totalSize - cursor));
      if (!head || head.length < 8) break;
      let size = head.readUInt32BE(0);
      const type = head.toString("latin1", 4, 8);
      let header = 8;
      if (size === 1) {
        if (head.length < 16) break;
        size = Read_U64_Be(head, 8);
        header = 16;
      } else if (size === 0) {
        size = totalSize - cursor;
      }
      if (!Number.isFinite(size) || size < header || cursor + size > totalSize) break;
      if (type === "ftyp") ftypSeen = true;
      if (type === "moov") {
        if (size > 32 * 1024 * 1024) return { isMp4: true, hasMoov: true, moovCovered: false, samplesCovered: false, moovRange: [cursor, cursor + size - 1], outOfBounds: true, requiredIntervals: [] };
        const moovRange = [cursor, cursor + size - 1];
        if (!Intervals_Contain(coveredMerged, [moovRange])) {
          return { isMp4: true, hasMoov: true, moovCovered: false, samplesCovered: false, moovRange, outOfBounds: false, requiredIntervals: [moovRange] };
        }
        const moovBuf = await readAt(cursor, size);
        if (!moovBuf) return { isMp4: true, hasMoov: true, moovCovered: false, samplesCovered: false, moovRange, outOfBounds: false, requiredIntervals: [moovRange] };
        const parsed = Parse_Moov_Buffer(moovBuf, cursor, totalSize, targetSeconds);
        const samplesCovered = !parsed.outOfBounds && Intervals_Contain(coveredMerged, parsed.requiredIntervals);
        return {
          isMp4: true,
          hasMoov: true,
          moovCovered: true,
          moovRange,
          durationS: parsed.durationS,
          outOfBounds: parsed.outOfBounds,
          samplesCovered,
          requiredIntervals: parsed.requiredIntervals
        };
      }
      cursor += size;
    }
    return { isMp4: ftypSeen, hasMoov: false, moovCovered: false, samplesCovered: false, outOfBounds: false, requiredIntervals: [] };
  } finally {
    await fd.close();
  }
}

export async function Run_Process(bin, args, timeoutMs, onSpawn, signal = null) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve({ ok: false, reason: "aborted", stderr: "", stdout: "", stdoutBuf: Buffer.alloc(0), stderrBuf: Buffer.alloc(0) });
    const child = spawn(bin, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"], shell: false });
    onSpawn?.(child);
    const outChunks = [];
    const errChunks = [];
    let settled = false;
    const clearWatch = () => {
      clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onAbort);
    };
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearWatch();
      resolve(result);
    };
    const buildOutput = () => {
      const stdoutBuf = Buffer.concat(outChunks);
      const stderrBuf = Buffer.concat(errChunks);
      return { stdoutBuf, stderrBuf, stdout: stdoutBuf.toString("utf8"), stderr: stderrBuf.toString("utf8") };
    };
    const onAbort = () => {
      try {
        child.kill();
      } catch {}
      const out = buildOutput();
      finish({ ok: false, reason: "aborted", ...out });
    };
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
      const out = buildOutput();
      finish({ ok: false, reason: "timeout", ...out });
    }, Math.max(200, timeoutMs));
    timer.unref?.();
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
    child.stdout.on("data", (chunk) => outChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    child.stderr.on("data", (chunk) => errChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    child.on("error", (err) => finish({ ok: false, reason: "spawn", stdout: "", stderr: String(err?.message ?? err), stdoutBuf: Buffer.alloc(0), stderrBuf: Buffer.alloc(0) }));
    child.on("close", (code) => {
      const out = buildOutput();
      finish({ ok: code === 0, reason: code === 0 ? "" : "exit", code, ...out });
    });
  });
}

export async function Ensure_Sparse_Windows(filePath, execRunner = Run_Process) {
  if (process.platform !== "win32") return { supported: true, reason: "posix" };
  try {
    const fd = await fsPromises.open(filePath, "a");
    await fd.close();
  } catch (err) {
    return { supported: false, reason: String(err?.message ?? "open_failed") };
  }
  const setRes = await execRunner("fsutil", ["sparse", "setflag", filePath], 5000);
  if (!setRes.ok) return { supported: false, reason: "setflag_failed" };
  const queryRes = await execRunner("fsutil", ["sparse", "queryflag", filePath], 5000);
  if (!queryRes.ok) return { supported: false, reason: "queryflag_failed" };
  let decodedOut = "";
  let decodedErr = "";
  try {
    if (Buffer.isBuffer(queryRes.stdoutBuf)) decodedOut = new TextDecoder("gb18030").decode(queryRes.stdoutBuf);
    if (Buffer.isBuffer(queryRes.stderrBuf)) decodedErr = new TextDecoder("gb18030").decode(queryRes.stderrBuf);
  } catch {}
  const out = `${queryRes.stdout || ""}\n${queryRes.stderr || ""}\n${decodedOut}\n${decodedErr}`;
  if (/not set as sparse|没有被设为稀疏|未设为稀疏|不是稀疏|does not support/i.test(out)) {
    return { supported: false, reason: "queryflag_negative" };
  }
  if (/is set as sparse|此文件被设为稀疏|设为稀疏/i.test(out)) {
    return { supported: true, reason: "verified" };
  }
  return { supported: false, reason: "queryflag_unconfirmed" };
}

const Ffmpeg_Protocol_Whitelist = "file,pipe,http,https,tcp,tls";

export async function Probe_Local_Media(ffprobe, filePath, fallbackS = 0, onSpawn = null, signal = null, execRunner = Run_Process) {
  if (/^https?:\/\//i.test(String(filePath || ""))) {
    return { durationS: fallbackS, bytes: 0, bitRate: 0, videoBps: 0, audioBps: 0, width: 0, height: 0, codecName: "", probed: false, reason: "remote_forbidden" };
  }
  const args = ["-protocol_whitelist", Ffmpeg_Protocol_Whitelist, "-v", "error", "-print_format", "json", "-show_format", "-show_streams", filePath];
  const res = await execRunner(ffprobe, args, Iris_Probe_Timeout_Ms, onSpawn, signal);
  if (!res.ok) return { durationS: fallbackS, bytes: 0, bitRate: 0, videoBps: 0, audioBps: 0, width: 0, height: 0, codecName: "", probed: false, reason: res.reason };
  const parsed = Iris_Parse_Probe(res.stdout);
  let bytes = parsed.bytes;
  if (!bytes) {
    try {
      const stat = await fsPromises.stat(filePath);
      bytes = stat.size || 0;
    } catch {}
  }
  return { ...parsed, bytes, probed: true, reason: "" };
}

export function Iris_Cut_Args(inputFile, seconds = Iris_Max_Send_S, options = {}) {
  const args = [
    "-protocol_whitelist",
    Ffmpeg_Protocol_Whitelist,
    "-v",
    "error",
    "-y",
    "-ss",
    "0",
    "-i",
    inputFile,
    "-t",
    String(seconds),
    "-c",
    "copy",
    "-avoid_negative_ts",
    "make_non_negative"
  ];
  if (options.isHevc) args.push("-tag:v", "hvc1");
  args.push("-movflags", "+faststart", "-f", "mp4");
  return args;
}

export function Iris_Compress_Args(inputFile, seconds, targetBytes, options = {}) {
  const total = Math.floor((targetBytes * 8) / Math.max(seconds, 1));
  const audio = Math.min(Iris_Audio_Bps, Math.floor(total * 0.2));
  const video = Math.max(80000, total - audio);
  const maxrate = Math.round(video * 1.08);
  const bufsize = Math.round(video * 2);
  const encoder = String(options.encoder || "libx264").toLowerCase();
  const args = ["-protocol_whitelist", Ffmpeg_Protocol_Whitelist, "-v", "error", "-y", "-i", inputFile, "-t", String(seconds), "-pix_fmt", "yuv420p"];
  if (encoder === "libx265") {
    let x265Params = "pools=1:frame-threads=1";
    if (options.pass === 1 || options.pass === 2) x265Params = `${x265Params}:pass=${options.pass}:stats=${options.passLog || "x265.log"}`;
    args.push("-c:v", "libx265", "-b:v", String(video), "-maxrate", String(maxrate), "-bufsize", String(bufsize), "-x265-params", x265Params, "-tag:v", "hvc1");
  } else if (encoder === "hevc_nvenc") {
    args.push("-c:v", "hevc_nvenc", "-rc", "vbr", "-multipass", options.multipass || "fullres", "-b:v", String(video), "-maxrate", String(maxrate), "-bufsize", String(bufsize), "-tag:v", "hvc1");
  } else if (encoder === "hevc_amf") {
    args.push("-c:v", "hevc_amf", "-rc", "vbr_peak", "-b:v", String(video), "-maxrate", String(maxrate), "-bufsize", String(bufsize), "-tag:v", "hvc1");
  } else if (encoder === "hevc_qsv") {
    args.push("-c:v", "hevc_qsv", "-look_ahead", "1", "-b:v", String(video), "-maxrate", String(maxrate), "-bufsize", String(bufsize), "-tag:v", "hvc1");
  } else if (encoder === "hevc_videotoolbox") {
    args.push("-c:v", "hevc_videotoolbox", "-b:v", String(video), "-maxrate", String(maxrate), "-bufsize", String(bufsize), "-tag:v", "hvc1");
  } else {
    args.push("-c:v", "libx264", "-preset", "ultrafast", "-threads", "2", "-b:v", String(video), "-maxrate", String(maxrate), "-bufsize", String(bufsize));
    if (options.pass === 1 || options.pass === 2) {
      args.push("-pass", String(options.pass));
      if (options.passLog) args.push("-passlogfile", options.passLog);
    }
  }
  if (Iris_Hevc_Encoders.has(encoder) && !args.includes("-tag:v")) args.push("-tag:v", "hvc1");
  args.push("-c:a", "aac", "-b:a", String(audio), "-movflags", "+faststart", "-f", "mp4");
  return args;
}

export async function Sweep_Expired_Temp_Dirs(parentDir, maxAgeMs = Iris_Temp_Expire_Ms, nowMs = Date.now()) {
  if (!parentDir) return 0;
  let realParent = "";
  try {
    realParent = await fsPromises.realpath(parentDir);
  } catch {
    return 0;
  }
  let removed = 0;
  try {
    const entries = await fsPromises.readdir(realParent, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      if (!entry.isDirectory() && !Iris_Output_File_Reg.test(entry.name)) continue;
      if (!entry.name.startsWith(Iris_File_Prefix)) continue;
      const fullPath = path.join(realParent, entry.name);
      try {
        const stat = await fsPromises.lstat(fullPath);
        if (stat.isSymbolicLink()) continue;
        const isDirectory = stat.isDirectory();
        const isOutputFile = stat.isFile() && Iris_Output_File_Reg.test(entry.name);
        if (!isDirectory && !isOutputFile) continue;
        if (nowMs - stat.mtimeMs > maxAgeMs) {
          await fsPromises.rm(fullPath, { recursive: isDirectory, force: true });
          removed += 1;
        }
      } catch {}
    }
  } catch {}
  return removed;
}

const Drain_Stream_To_File = async (stream, filePath, signal) => {
  const fd = await fsPromises.open(filePath, "w");
  let written = 0;
  const onAbort = () => {
    try {
      stream.destroy(new Error("aborted"));
    } catch {}
  };
  if (signal?.aborted) {
    await fd.close().catch(() => {});
    throw Object.assign(new Error("处理已取消"), { code: "iris_media_aborted" });
  }
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    for await (const chunk of stream) {
      if (signal?.aborted) throw Object.assign(new Error("处理已取消"), { code: "iris_media_aborted" });
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      await fd.write(buf, 0, buf.length, written);
      written += buf.length;
    }
    if (stream.complete === false) throw Object.assign(new Error("视频下载中断，数据不完整"), { code: "iris_media_download" });
    return written;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    await fd.close().catch(() => {});
  }
};

const Drain_Stream_Buffer = async (stream, signal) => {
  const chunks = [];
  const onAbort = () => {
    try {
      stream.destroy(new Error("aborted"));
    } catch {}
  };
  if (signal?.aborted) throw Object.assign(new Error("处理已取消"), { code: "iris_media_aborted" });
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    for await (const chunk of stream) {
      if (signal?.aborted) throw Object.assign(new Error("处理已取消"), { code: "iris_media_aborted" });
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    if (stream.complete === false) throw Object.assign(new Error("视频下载中断，数据不完整"), { code: "iris_media_download" });
    return Buffer.concat(chunks);
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
};

export function IrisMedia(ctx = {}) {
  let hermesRef = ctx.Hermes || null;
  let disposed = false;
  let generation = 0;
  let encodeBusy = Promise.resolve();
  let encodeLastS = 0;
  let lastSweepAt = 0;
  let mediaUa = "";
  let mediaUaAt = 0;
  let httpAgent = null;
  let httpsAgent = null;
  const activeControllers = new Set();
  const activeChildren = new Set();
  const activeWorkDirs = new Set();
  const encoderCache = new Map();
  const sparseFn = typeof ctx.ensureSparse === "function" ? ctx.ensureSparse : Ensure_Sparse_Windows;
  const execFn = typeof ctx.runProcess === "function" ? ctx.runProcess : Run_Process;
  const uaSource = typeof ctx.UA_Pool === "function" ? ctx.UA_Pool : null;

  const Pick_Ua = async () => {
    if (mediaUa && Date.now() - mediaUaAt < Iris_Ua_TTL_Ms) return mediaUa;
    if (!uaSource) return "";
    try {
      const picked = await uaSource("windows");
      if (typeof picked === "string" && picked.trim()) {
        mediaUa = picked.trim();
        mediaUaAt = Date.now();
      }
    } catch {}
    return mediaUa;
  };

  const Get_Agent = (url) => {
    if (!url || !/^https?:/i.test(url)) return null;
    if (url.startsWith("https:")) {
      if (!httpsAgent) httpsAgent = new https.Agent({ keepAlive: true, keepAliveMsecs: 1000, maxSockets: Iris_Range_Concurrency_Cap, maxTotalSockets: Iris_Range_Concurrency_Cap, maxFreeSockets: 4 });
      return httpsAgent;
    }
    if (!httpAgent) httpAgent = new http.Agent({ keepAlive: true, keepAliveMsecs: 1000, maxSockets: Iris_Range_Concurrency_Cap, maxTotalSockets: Iris_Range_Concurrency_Cap, maxFreeSockets: 4 });
    return httpAgent;
  };

  const Track_Child = (child) => {
    if (!child?.pid) return;
    activeChildren.add(child);
    const drop = () => activeChildren.delete(child);
    child.once("close", drop);
    child.once("error", drop);
  };

  const Traffic_Of = (url) => {
    const snap = hermesRef?.getTrafficSnapshot?.(url, "download");
    return {
      rateBps: Math.max(32 * 1024, Number(snap?.conservativeRateBps) || 32 * 1024),
      chunkBytes: Math.min(4 * 1024 * 1024, Math.max(256 * 1024, Number(snap?.chunkBytes) || 256 * 1024)),
      concurrency: Math.min(Iris_Range_Concurrency_Cap, Math.max(1, Number(snap?.concurrency) || 1)),
      chunkTimeoutMs: Math.min(120000, Math.max(15000, Number(snap?.chunkTimeoutMs) || 23000))
    };
  };

  const Fetch_Stream = async (url, headers = {}, signal = null, timeoutMs = 23000) => {
    const client = hermesRef;
    if (!client?.request) throw Object.assign(new Error("网络模块还没准备好"), { code: "iris_media_network" });
    const ua = await Pick_Ua();
    const opts = {
      method: "GET",
      headers: ua ? { "User-Agent": ua, ...headers } : { ...headers },
      streamRaw: true,
      skipGate: true,
      retries: 1,
      idleTimeout: Math.min(timeoutMs, 120000),
      agent: Get_Agent(url)
    };
    if (signal) opts.signal = signal;
    const res = await client.request(url, opts);
    if (!res?.success || !res?.stream) {
      throw Object.assign(new Error(res?.error?.message || "视频下载请求失败"), { code: "iris_media_download", status: res?.status || 0 });
    }
    return res;
  };

  const Download_Full_Direct = async (targetPath, url, existingRes, signal, timeoutMs) => {
    const res = existingRes || (await Fetch_Stream(url, {}, signal, timeoutMs));
    if (res.status < 200 || res.status >= 300) {
      res.stream.resume?.();
      throw Object.assign(new Error(`视频源返回状态 ${res.status}`), { code: "iris_media_download" });
    }
    const bytesWritten = await Drain_Stream_To_File(res.stream, targetPath, signal);
    return { filePath: targetPath, mode: existingRes ? "full_200_reuse" : "full_direct", bytesWritten, totalBytes: bytesWritten };
  };

  const Prepare_Local_Source = async ({ url, taskDir, durationS = 0, overS = false, signal, deadlineAt }) => {
    const remainingMs = () => Math.max(1000, deadlineAt - Date.now());
    const traffic = Traffic_Of(url);
    const fullPath = path.join(taskDir, "source-full.mp4");
    const partPath = path.join(taskDir, "source-part.mp4");
    const initEnd = traffic.chunkBytes - 1;
    const initRes = await Fetch_Stream(url, { Range: `bytes=0-${initEnd}` }, signal, Math.min(traffic.chunkTimeoutMs, remainingMs()));
    if (initRes.status === 200) {
      return Download_Full_Direct(fullPath, url, initRes, signal, Math.min(60000, remainingMs()));
    }
    if (initRes.status !== 206) {
      initRes.stream.resume?.();
      return Download_Full_Direct(fullPath, url, null, signal, Math.min(60000, remainingMs()));
    }
    const initRange = Parse_Content_Range(Header_Value(initRes.headers, "content-range"));
    const validator = Pick_Strong_Validator(initRes.headers);
    if (!initRange || initRange.start !== 0 || initRange.end === null || !initRange.total) {
      initRes.stream.resume?.();
      return Download_Full_Direct(fullPath, url, null, signal, Math.min(60000, remainingMs()));
    }
    const total = initRange.total;
    if (initRange.end + 1 >= total) {
      const headBuf = await Drain_Stream_Buffer(initRes.stream, signal);
      await fsPromises.writeFile(fullPath, headBuf);
      return { filePath: fullPath, mode: "single_206", bytesWritten: headBuf.length, totalBytes: total };
    }
    if (!validator) {
      initRes.stream.resume?.();
      return Download_Full_Direct(fullPath, url, null, signal, Math.min(60000, remainingMs()));
    }
    const headBuf = await Drain_Stream_Buffer(initRes.stream, signal);
    let canSparse = false;
    if (overS) {
      await fsPromises.writeFile(partPath, Buffer.alloc(0));
      const sparseCheck = await sparseFn(partPath, (bin, args, ms) => execFn(bin, args, ms, Track_Child, signal));
      canSparse = Boolean(sparseCheck?.supported);
    }
    if (!overS || !canSparse) {
      await fsPromises.rm(partPath, { force: true }).catch(() => {});
      const fd = await fsPromises.open(fullPath, "w");
      let cursor = headBuf.length;
      try {
        await fd.write(headBuf, 0, headBuf.length, 0);
        while (cursor < total) {
          if (signal?.aborted || Date.now() >= deadlineAt) throw Object.assign(new Error("下载超时"), { code: "iris_media_download" });
          const snap = Traffic_Of(url);
          const reqEnd = Math.min(total - 1, cursor + snap.chunkBytes - 1);
          const chunkRes = await Fetch_Stream(
            url,
            { Range: `bytes=${cursor}-${reqEnd}`, "If-Range": validator.value },
            signal,
            Math.min(snap.chunkTimeoutMs, remainingMs())
          );
          if (chunkRes.status === 200) {
            await fd.close().catch(() => {});
            await fsPromises.rm(fullPath, { force: true }).catch(() => {});
            return Download_Full_Direct(fullPath, url, chunkRes, signal, Math.min(60000, remainingMs()));
          }
          const cr = Parse_Content_Range(Header_Value(chunkRes.headers, "content-range"));
          if (chunkRes.status !== 206 || !cr || cr.start !== cursor || cr.total !== total) {
            chunkRes.stream.resume?.();
            await fd.close().catch(() => {});
            await fsPromises.rm(fullPath, { force: true }).catch(() => {});
            return Download_Full_Direct(fullPath, url, null, signal, Math.min(60000, remainingMs()));
          }
          const buf = await Drain_Stream_Buffer(chunkRes.stream, signal);
          await fd.write(buf, 0, buf.length, cursor);
          cursor += buf.length;
        }
      } finally {
        await fd.close().catch(() => {});
      }
      return { filePath: fullPath, mode: "sequential_range", bytesWritten: cursor, totalBytes: total };
    }

    const fd = await fsPromises.open(partPath, "r+");
    let covered = [[0, headBuf.length - 1]];
    await fd.write(headBuf, 0, headBuf.length, 0);
    let fallbackRes200 = null;
    let fallbackFullNeeded = false;

    const Pull_Ranges = async (rawIntervals) => {
      const mergedGaps = [];
      for (const [s, e] of Merge_Intervals(rawIntervals)) {
        for (const g of Missing_Intervals(covered, s, Math.min(total - 1, e), Iris_Range_Pad_Bytes, total)) mergedGaps.push(g);
      }
      const normalized = Merge_Intervals(mergedGaps);
      if (!normalized.length) return true;
      const snap = Traffic_Of(url);
      const chunks = [];
      for (const [gStart, gEnd] of normalized) {
        for (let p = gStart; p <= gEnd; p += snap.chunkBytes) {
          chunks.push([p, Math.min(gEnd, p + snap.chunkBytes - 1)]);
        }
      }
      let nextIndex = 0;
      const workerCount = Math.min(Iris_Range_Concurrency_Cap, Math.max(Iris_Range_Worker_Floor, snap.concurrency), chunks.length);
      const localCtrl = new AbortController();
      const combined = signal ? AbortSignal.any([signal, localCtrl.signal]) : localCtrl.signal;
      const runWorker = async () => {
        while (!fallbackRes200 && !fallbackFullNeeded && !combined.aborted) {
          const idx = nextIndex;
          nextIndex += 1;
          if (idx >= chunks.length) break;
          const [rStart, rEnd] = chunks[idx];
          const cRes = await Fetch_Stream(
            url,
            { Range: `bytes=${rStart}-${rEnd}`, "If-Range": validator.value },
            combined,
            Math.min(Traffic_Of(url).chunkTimeoutMs, remainingMs())
          );
          if (cRes.status === 200) {
            if (!fallbackRes200) {
              fallbackRes200 = cRes;
              localCtrl.abort();
            } else {
              cRes.stream.resume?.();
            }
            return;
          }
          const cr = Parse_Content_Range(Header_Value(cRes.headers, "content-range"));
          if (cRes.status !== 206 || !cr || cr.start !== rStart || cr.total !== total) {
            cRes.stream.resume?.();
            fallbackFullNeeded = true;
            localCtrl.abort();
            return;
          }
          const buf = await Drain_Stream_Buffer(cRes.stream, combined);
          await fd.write(buf, 0, buf.length, rStart);
          covered = Merge_Intervals([...covered, [rStart, rStart + buf.length - 1]]);
        }
      };
      await Promise.all(Array.from({ length: workerCount }, () => runWorker())).catch((err) => {
        if (!fallbackRes200 && !fallbackFullNeeded) throw err;
      });
      return !fallbackRes200 && !fallbackFullNeeded;
    };

    try {
      const tailTarget = Math.min(Iris_Tail_Probe_Max, traffic.chunkBytes * Iris_Range_Worker_Floor);
      const tailLen = Math.min(tailTarget, Math.max(0, total - headBuf.length));
      if (tailLen > 0) {
        const okTail = await Pull_Ranges([[total - tailLen, total - 1]]);
        if (!okTail) {
          await fd.close().catch(() => {});
          await fsPromises.rm(partPath, { force: true }).catch(() => {});
          return Download_Full_Direct(fullPath, url, fallbackRes200, signal, Math.min(60000, remainingMs()));
        }
      }
      const prefixTarget = Math.min(
        total - 1,
        Math.ceil((total * Iris_Max_Send_S) / Math.max(durationS || Iris_Max_Send_S * 1.5, Iris_Max_Send_S) * 1.05) + Iris_Range_Pad_Bytes
      );
      const okPrefix = await Pull_Ranges([[0, prefixTarget]]);
      if (!okPrefix) {
        await fd.close().catch(() => {});
        await fsPromises.rm(partPath, { force: true }).catch(() => {});
        return Download_Full_Direct(fullPath, url, fallbackRes200, signal, Math.min(60000, remainingMs()));
      }
      await fd.sync().catch(() => {});
    } finally {
      await fd.close().catch(() => {});
    }

    const inspect = await Inspect_Mp4_File(partPath, total, covered, Iris_Max_Send_S);
    if (inspect.isMp4 && (!inspect.moovCovered || !inspect.samplesCovered) && !inspect.outOfBounds) {
      const fdMore = await fsPromises.open(partPath, "r+");
      try {
        const pullFn = async (reqs) => {
          const mergedGaps = [];
          for (const [s, e] of Merge_Intervals(reqs)) {
            for (const g of Missing_Intervals(covered, s, Math.min(total - 1, e), Iris_Range_Pad_Bytes, total)) mergedGaps.push(g);
          }
          for (const [gStart, gEnd] of Merge_Intervals(mergedGaps)) {
            for (let p = gStart; p <= gEnd; p += traffic.chunkBytes) {
              const rEnd = Math.min(gEnd, p + traffic.chunkBytes - 1);
              const cRes = await Fetch_Stream(
                url,
                { Range: `bytes=${p}-${rEnd}`, "If-Range": validator.value },
                signal,
                Math.min(Traffic_Of(url).chunkTimeoutMs, remainingMs())
              );
              if (cRes.status === 200) {
                fallbackRes200 = cRes;
                return false;
              }
              const cr = Parse_Content_Range(Header_Value(cRes.headers, "content-range"));
              if (cRes.status !== 206 || !cr || cr.start !== p || cr.total !== total) {
                cRes.stream.resume?.();
                fallbackFullNeeded = true;
                return false;
              }
              const buf = await Drain_Stream_Buffer(cRes.stream, signal);
              await fdMore.write(buf, 0, buf.length, p);
              covered = Merge_Intervals([...covered, [p, p + buf.length - 1]]);
            }
          }
          return true;
        };
        const gaps = inspect.requiredIntervals.length
          ? inspect.requiredIntervals
          : [[Math.max(0, total - 4 * 1024 * 1024), total - 1]];
        await pullFn(gaps);
        await fdMore.sync().catch(() => {});
      } finally {
        await fdMore.close().catch(() => {});
      }
      if (fallbackRes200 || fallbackFullNeeded) {
        await fsPromises.rm(partPath, { force: true }).catch(() => {});
        return Download_Full_Direct(fullPath, url, fallbackRes200, signal, Math.min(60000, remainingMs()));
      }
    }

    const finalInspect = await Inspect_Mp4_File(partPath, total, covered, Iris_Max_Send_S);
    if (!finalInspect.isMp4 || !finalInspect.moovCovered || !finalInspect.samplesCovered || finalInspect.outOfBounds) {
      await fsPromises.rm(partPath, { force: true }).catch(() => {});
      return Download_Full_Direct(fullPath, url, null, signal, Math.min(60000, remainingMs()));
    }
    return {
      filePath: partPath,
      mode: "sparse_range",
      bytesWritten: total,
      totalBytes: total,
      durationHintS: finalInspect.durationS || durationS,
      covered,
      validator,
      url
    };
  };

  const Test_Encoder = async (bin, encoderName, signal) => {
    if (encoderCache.has(encoderName)) return encoderCache.get(encoderName);
    const args = ["-v", "error", "-f", "lavfi", "-i", "color=c=black:s=16x16:d=0.1", "-t", "0.1", "-pix_fmt", "yuv420p", "-c:v", encoderName, "-f", "null", "-"];
    const res = await execFn(bin, args, 1500, Track_Child, signal);
    const ok = Boolean(res.ok);
    encoderCache.set(encoderName, ok);
    return ok;
  };

  const Build_Encoder_Chain = async (bin, probeInfo, signal) => {
    const isHevc = /hevc|h265/i.test(probeInfo.codecName || "");
    const is1080 = Math.max(probeInfo.width || 0, probeInfo.height || 0) >= 1080;
    const chain = [];
    if (isHevc || is1080) {
      for (const hw of Iris_Hw_Hevc_List) {
        if (signal?.aborted) break;
        if (await Test_Encoder(bin, hw, signal)) {
          chain.push(hw);
          break;
        }
      }
      if (!chain.length && isHevc && (await Test_Encoder(bin, "libx265", signal))) {
        chain.push("libx265");
      }
    }
    chain.push("libx264");
    return chain;
  };

  const Produce = async ({ bin, ffprobe, url, workDir, fallbackS = 0, signal = null, deadlineMs = Iris_Compress_Timeout_Ms, removeFn = null }) => {
    const startGen = generation;
    if (disposed || signal?.aborted) throw Object.assign(new Error("处理已取消"), { code: "iris_media_aborted" });
    const sweepNow = Date.now();
    if (sweepNow - lastSweepAt >= Iris_Temp_Sweep_Interval_Ms) {
      lastSweepAt = sweepNow;
      await Sweep_Expired_Temp_Dirs(workDir).catch(() => {});
    }
    const taskDir = path.join(workDir, `${Iris_File_Prefix}${randomBytes(6).toString("hex")}`);
    await fsPromises.mkdir(taskDir, { recursive: true });
    activeWorkDirs.add(taskDir);
    const taskCtrl = new AbortController();
    activeControllers.add(taskCtrl);
    const combinedSignal = signal ? AbortSignal.any([signal, taskCtrl.signal]) : taskCtrl.signal;
    const deadlineAt = Date.now() + Math.max(5000, deadlineMs);
    const cleanupTaskDir = async () => {
      activeControllers.delete(taskCtrl);
      activeWorkDirs.delete(taskDir);
      if (removeFn) {
        await removeFn(taskDir).catch(() => {});
      }
      await fsPromises.rm(taskDir, { recursive: true, force: true }).catch(() => {});
    };
    let outFinal = "";

    try {
      const localInit = await Prepare_Local_Source({
        url,
        taskDir,
        durationS: fallbackS,
        overS: !fallbackS || fallbackS > Iris_Max_Send_S,
        signal: combinedSignal,
        deadlineAt
      });
      if (disposed || startGen !== generation) throw Object.assign(new Error("处理已取消"), { code: "iris_media_aborted" });

      let sourceFile = localInit.filePath;
      let probe = await Probe_Local_Media(ffprobe, sourceFile, fallbackS, Track_Child, combinedSignal, execFn);
      if (!probe.probed && localInit.mode === "sparse_range") {
        await fsPromises.rm(sourceFile, { force: true }).catch(() => {});
        const fullRes = await Download_Full_Direct(path.join(taskDir, "source-full.mp4"), url, null, combinedSignal, Math.max(5000, deadlineAt - Date.now()));
        sourceFile = fullRes.filePath;
        probe = await Probe_Local_Media(ffprobe, sourceFile, fallbackS, Track_Child, combinedSignal, execFn);
      }
      if (!probe.probed) throw Object.assign(new Error("视频文件探测不了"), { code: "iris_media_probe" });
      if (!probe.hasVideo) throw Object.assign(new Error("这个文件里没有视频画面"), { code: "iris_media_novideo" });

      const durationS = probe.durationS || fallbackS;
      const knownBytes = probe.bytes || localInit.totalBytes || 0;
      if (!durationS) throw Object.assign(new Error("探测视频时长失败"), { code: "iris_media_probe" });
      const overS = durationS > Iris_Max_Send_S;
      const overBytes = knownBytes > Iris_Max_Send_Bytes;
      if (!overS && knownBytes > 0 && !overBytes) {
        await cleanupTaskDir();
        return { file: "", taskDir: "", durationS, stage: "direct", bytes: knownBytes, originalBytes: knownBytes };
      }

      outFinal = path.join(workDir, `${Iris_File_Prefix}${randomBytes(6).toString("hex")}.mp4`);
      let currentFile = sourceFile;
      let currentS = durationS;
      let stage = "source";

      if (overS) {
        const cutTemp = path.join(taskDir, "cut.mp4");
        const isHevcSrc = /hevc|h265/i.test(probe.codecName || "");
        const cutRes = await execFn(
          bin,
          [...Iris_Cut_Args(currentFile, Iris_Max_Send_S, { isHevc: isHevcSrc }), cutTemp],
          Math.min(Iris_Cut_Timeout_Ms, Math.max(5000, deadlineAt - Date.now())),
          Track_Child,
          combinedSignal
        );
        if (!cutRes.ok || !existsSync(cutTemp)) {
          if (localInit.mode === "sparse_range") {
            await fsPromises.rm(cutTemp, { force: true }).catch(() => {});
            const fullPath = path.join(taskDir, "source-full.mp4");
            await Download_Full_Direct(fullPath, url, null, combinedSignal, Math.max(5000, deadlineAt - Date.now()));
            const cutRetry = await execFn(
              bin,
              [...Iris_Cut_Args(fullPath, Iris_Max_Send_S, { isHevc: isHevcSrc }), cutTemp],
              Math.min(Iris_Cut_Timeout_Ms, Math.max(5000, deadlineAt - Date.now())),
              Track_Child,
              combinedSignal
            );
            if (!cutRetry.ok || !existsSync(cutTemp)) throw Object.assign(new Error(Iris_Reason_Text(cutRetry.reason, cutRetry.stderr)), { code: "iris_media_cut" });
          } else {
            throw Object.assign(new Error(Iris_Reason_Text(cutRes.reason, cutRes.stderr)), { code: "iris_media_cut" });
          }
        }
        const cutProbe = await Probe_Local_Media(ffprobe, cutTemp, Iris_Max_Send_S, Track_Child, combinedSignal, execFn);
        if (localInit.mode === "sparse_range" && durationS > Iris_Max_Send_S && (!cutProbe.probed || cutProbe.durationS < Iris_Max_Send_S * 0.85)) {
          await fsPromises.rm(cutTemp, { force: true }).catch(() => {});
          await fsPromises.rm(currentFile, { force: true }).catch(() => {});
          const fullPath = path.join(taskDir, "source-full.mp4");
          const fullRes = await Download_Full_Direct(fullPath, url, null, combinedSignal, Math.max(5000, deadlineAt - Date.now()));
          currentFile = fullRes.filePath;
          const retryCut = await execFn(
            bin,
            [...Iris_Cut_Args(currentFile, Iris_Max_Send_S, { isHevc: isHevcSrc }), cutTemp],
            Math.min(Iris_Cut_Timeout_Ms, Math.max(5000, deadlineAt - Date.now())),
            Track_Child,
            combinedSignal
          );
          if (!retryCut.ok || !existsSync(cutTemp)) throw Object.assign(new Error(Iris_Reason_Text(retryCut.reason, retryCut.stderr)), { code: "iris_media_cut" });
          const fullCutProbe = await Probe_Local_Media(ffprobe, cutTemp, Iris_Max_Send_S, Track_Child, combinedSignal, execFn);
          if (!fullCutProbe.probed || !fullCutProbe.bytes) throw Object.assign(new Error("切片产物读取失败"), { code: "iris_media_cut" });
          currentFile = cutTemp;
          currentS = Math.min(Iris_Max_Send_S, fullCutProbe.durationS || Iris_Max_Send_S);
          probe = fullCutProbe;
        } else {
          if (!cutProbe.probed || !cutProbe.bytes) throw Object.assign(new Error("切片产物读取失败"), { code: "iris_media_cut" });
          currentFile = cutTemp;
          currentS = Math.min(Iris_Max_Send_S, cutProbe.durationS || Iris_Max_Send_S);
          probe = cutProbe;
        }
        stage = "cut";
      }

      const localBytes = probe.bytes || 0;
      if (localBytes <= Iris_Max_Send_Bytes && localBytes > 0) {
        if (disposed || startGen !== generation) throw Object.assign(new Error("处理已取消"), { code: "iris_media_aborted" });
        await fsPromises.rename(currentFile, outFinal).catch(async () => {
          await fsPromises.copyFile(currentFile, outFinal);
        });
        await cleanupTaskDir();
        return { file: outFinal, durationS: currentS, stage, bytes: localBytes, originalBytes: knownBytes, encodeS: 0 };
      }

      const runEncodeMutex = async (fn) => {
        const prev = encodeBusy;
        let release;
        encodeBusy = new Promise((resolve) => {
          release = resolve;
        });
        await prev.catch(() => {});
        try {
          return await fn();
        } finally {
          release();
        }
      };

      const encodedResult = await runEncodeMutex(async () => {
        const targetBytes = Math.floor(Iris_Max_Send_Bytes * Iris_Target_Ratio);
        const chain = await Build_Encoder_Chain(bin, probe, combinedSignal);
        const encodeStarted = Date.now();
        for (const encoder of chain) {
          if (disposed || startGen !== generation || combinedSignal.aborted || Date.now() >= deadlineAt) break;
          const tryOut = path.join(taskDir, `enc-${encoder}.mp4`);
          const res = await execFn(
            bin,
            [...Iris_Compress_Args(currentFile, currentS, targetBytes, { encoder }), tryOut],
            Math.min(Iris_Compress_Timeout_Ms, Math.max(5000, deadlineAt - Date.now())),
            Track_Child,
            combinedSignal
          );
          if (res.ok && existsSync(tryOut)) {
            const verify = await Probe_Local_Media(ffprobe, tryOut, currentS, Track_Child, combinedSignal, execFn);
            if (verify.probed && verify.bytes > 0 && verify.bytes <= Iris_Max_Send_Bytes && verify.durationS <= Iris_Max_Send_S + 2) {
              encodeLastS = (Date.now() - encodeStarted) / 1000;
              await fsPromises.rename(tryOut, outFinal).catch(async () => {
                await fsPromises.copyFile(tryOut, outFinal);
              });
              return { bytes: verify.bytes, durationS: verify.durationS || currentS, encoder };
            }
          }
          await fsPromises.rm(tryOut, { force: true }).catch(() => {});
        }
        throw Object.assign(new Error("视频压缩失败或产物仍然超出上限"), { code: "iris_media_compress" });
      });

      if (disposed || startGen !== generation) {
        await fsPromises.rm(outFinal, { force: true }).catch(() => {});
        throw Object.assign(new Error("处理已取消"), { code: "iris_media_aborted" });
      }
      await cleanupTaskDir();
      return {
        file: outFinal,
        durationS: encodedResult.durationS,
        stage: "compress",
        encoder: encodedResult.encoder,
        bytes: encodedResult.bytes,
        originalBytes: knownBytes,
        encodeS: encodeLastS
      };
    } catch (err) {
      if (outFinal) await fsPromises.rm(outFinal, { force: true }).catch(() => {});
      await cleanupTaskDir();
      throw err;
    }
  };

  const Lightweight_Inspect = async ({ url, durationS = 0, knownBytes = 0, signal = null }) => {
    if (durationS > 0 && durationS <= Iris_Max_Send_S && knownBytes > 0 && knownBytes <= Iris_Max_Send_Bytes) {
      return { needLocal: false, durationS, bytes: knownBytes };
    }
    if (durationS > Iris_Max_Send_S || knownBytes > Iris_Max_Send_Bytes) {
      return { needLocal: true, durationS, bytes: knownBytes };
    }
    const ctrl = new AbortController();
    activeControllers.add(ctrl);
    const sig = signal ? AbortSignal.any([signal, ctrl.signal]) : ctrl.signal;
    try {
      const headRes = await Fetch_Stream(url, { Range: "bytes=0-131071" }, sig, 15000);
      const lenHdr = Number(Header_Value(headRes.headers, "content-length") || 0);
      const cr = Parse_Content_Range(Header_Value(headRes.headers, "content-range"));
      const totalBytes = headRes.status === 206 && cr?.total ? cr.total : headRes.status === 200 ? lenHdr : knownBytes;
      let resolvedS = durationS;
      if (!resolvedS) {
        const chunks = [];
        let got = 0;
        let headBuf = Buffer.alloc(0);
        let foundMoov = null;
        for await (const chunk of headRes.stream) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          chunks.push(buf);
          got += buf.length;
          headBuf = Buffer.concat(chunks, got);
          const topBoxes = Parse_Container_Children(headBuf, 0, headBuf.length);
          foundMoov = topBoxes.find((box) => box.type === "moov") ?? null;
          if (foundMoov || got >= 131072) {
            headRes.stream.destroy?.();
            break;
          }
        }
        if (!foundMoov) {
          const topBoxes = Parse_Container_Children(headBuf, 0, headBuf.length);
          foundMoov = topBoxes.find((box) => box.type === "moov") ?? null;
        }
        if (foundMoov) {
          const parsedMoov = Parse_Moov_Buffer(headBuf.subarray(foundMoov.start, foundMoov.end), foundMoov.start, totalBytes || headBuf.length);
          if (parsedMoov.durationS > 0) resolvedS = parsedMoov.durationS;
        }
      } else {
        headRes.stream.destroy?.();
      }
      if (resolvedS > 0 && totalBytes > 0) {
        return {
          needLocal: resolvedS > Iris_Max_Send_S || totalBytes > Iris_Max_Send_Bytes,
          durationS: resolvedS,
          bytes: totalBytes
        };
      }
      return { needLocal: true, durationS: resolvedS, bytes: totalBytes };
    } catch {
      return { needLocal: true, durationS, bytes: knownBytes };
    } finally {
      activeControllers.delete(ctrl);
    }
  };

  const Set_Hermes = (next) => {
    hermesRef = next || hermesRef;
  };

  const Dispose = async () => {
    disposed = true;
    generation += 1;
    for (const ctrl of Array.from(activeControllers)) {
      try {
        ctrl.abort("iris_media_dispose");
      } catch {}
    }
    activeControllers.clear();
    for (const child of Array.from(activeChildren)) {
      try {
        child.kill();
      } catch {}
    }
    activeChildren.clear();
    for (const dir of Array.from(activeWorkDirs)) {
      await fsPromises.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
    activeWorkDirs.clear();
    if (httpAgent) {
      try {
        httpAgent.destroy();
      } catch {}
      httpAgent = null;
    }
    if (httpsAgent) {
      try {
        httpsAgent.destroy();
      } catch {}
      httpsAgent = null;
    }
  };

  return {
    Produce,
    Lightweight_Inspect,
    Probe_Local: (ffprobe, filePath, fallbackS, signal) => Probe_Local_Media(ffprobe, filePath, fallbackS, Track_Child, signal, execFn),
    Set_Hermes,
    Dispose
  };
}

export default {
  IrisMedia,
  Iris_Duration_S,
  Iris_Reason_Text,
  Iris_Parse_Probe,
  Iris_Cut_Args,
  Iris_Compress_Args,
  Probe_Local_Media,
  Parse_Content_Range,
  Pick_Strong_Validator,
  Merge_Intervals,
  Intervals_Contain,
  Missing_Intervals,
  Parse_Moov_Buffer,
  Inspect_Mp4_File,
  Ensure_Sparse_Windows,
  Sweep_Expired_Temp_Dirs,
  Iris_Max_Send_Bytes,
  Iris_Max_Send_S,
  Iris_Target_Ratio,
  Iris_Audio_Bps,
  Iris_File_Prefix
};
