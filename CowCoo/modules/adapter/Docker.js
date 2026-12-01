import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import { Resolve_Hades } from "../infra/Hades.js";

const Shm_Min_Bytes = 512 * 1024 * 1024;
const Container_Mark_List = ["docker", "kubepods", "containerd", "libpod"];

function probePath(root, path) {
  return root === "/" ? path : `${root}${path}`;
}

function readTextSafe(path) {
  try {
    return fs.readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

function hasContainerMark(text) {
  if (!text) return false;
  const lower = text.toLowerCase();
  return Container_Mark_List.some((mark) => lower.includes(mark));
}

function hasEnvHint() {
  return Boolean(process.env.CONTAINER || process.env.container || process.env.KUBERNETES_SERVICE_HOST || process.env.KUBERNETES_PORT);
}

function hasCgroupV1Mark(root) {
  return hasContainerMark(readTextSafe(probePath(root, "/proc/1/cgroup")));
}

function hasCgroupV2Mark(root) {
  for (const source of ["/proc/self/mountinfo", "/proc/1/mountinfo"]) {
    const raw = readTextSafe(probePath(root, source));
    if (!raw) continue;
    for (const line of raw.split("\n")) {
      const sep = line.indexOf(" - ");
      if (sep < 0) continue;
      const head = line.slice(0, sep);
      const tail = line.slice(sep + 3).split(" ");
      if (tail[0] === "cgroup2" && hasContainerMark(head)) return true;
    }
  }
  return false;
}

function probeDockerEnv(root) {
  if (fs.existsSync(probePath(root, "/.dockerenv"))) return true;
  if (fs.existsSync(probePath(root, "/run/.containerenv"))) return true;
  if (hasEnvHint()) return true;
  if (hasCgroupV1Mark(root)) return true;
  return hasCgroupV2Mark(root);
}

export function Docker(ctx = {}) {
  const Hades = Resolve_Hades(ctx);

  let cachedDockerEnv = null;

  function isDockerEnv(opts = {}) {
    const { root = "/" } = opts;
    if (root !== "/") return probeDockerEnv(root);
    if (cachedDockerEnv !== null) return cachedDockerEnv;
    cachedDockerEnv = probeDockerEnv(root);
    return cachedDockerEnv;
  }

  async function getHostProfile(opts = {}) {
    const { root = "/" } = opts;
    const platform = os.platform();
    const release = os.release();
    let isDocker = false;
    let dockerenv = false;
    let containerenv = false;
    let cgroup = null;
    let kubernetes = false;
    let containerHint = null;
    const envHint = process.env.CONTAINER || process.env.container;
    const kubeHint = process.env.KUBERNETES_SERVICE_HOST || process.env.KUBERNETES_PORT;
    if (envHint) containerHint = envHint;
    if (kubeHint) kubernetes = true;
    if (platform === "linux") {
      dockerenv = fs.existsSync(probePath(root, "/.dockerenv"));
      containerenv = fs.existsSync(probePath(root, "/run/.containerenv"));
      isDocker = dockerenv || containerenv;
      try {
        const raw = await fsPromises.readFile(probePath(root, "/proc/1/cgroup"), "utf8");
        if (raw) {
          cgroup = raw.trim().slice(0, 800);
          const mark = raw.toLowerCase();
          if (Container_Mark_List.some((word) => mark.includes(word))) isDocker = true;
          if (mark.includes("kubepods") || mark.includes("kube")) kubernetes = true;
        }
      } catch (err) {
        Hades.D(`容器环境标记读取失败: ${err?.message ?? err}`);
      }
    }
    return {
      platform,
      release,
      isDocker,
      container: {
        dockerenv,
        containerenv,
        cgroup,
        kubernetes,
        hint: containerHint || null
      }
    };
  }

  function applyBrowserArgs(args, opts = {}) {
    if (opts.DSProcess === true) args.push("--single-process");
    return args;
  }

  function browserArgs(opts = {}) {
    const { args = [], DSProcess = false, shm = false } = opts;
    const merged = Array.isArray(args) ? [...args] : [];
    if (shm === true) merged.push("--disable-dev-shm-usage");
    if (DSProcess === true) merged.push("--single-process");
    return merged;
  }

  function shmCapacityBytes(opts = {}) {
    const { root = "/" } = opts;
    try {
      const stats = fs.statfsSync(probePath(root, "/dev/shm"));
      return stats.bsize * stats.blocks;
    } catch {
      return null;
    }
  }

  function needsDisableDevShm(opts = {}) {
    const capacity = shmCapacityBytes(opts);
    return capacity === null || capacity < Shm_Min_Bytes;
  }

  function getDefaultGateway(opts = {}) {
    const { root = "/" } = opts;
    const raw = readTextSafe(probePath(root, "/proc/net/route"));
    if (!raw) return null;
    for (const line of raw.split("\n").slice(1)) {
      const fields = line.trim().split(/\s+/);
      if (fields.length < 3 || fields[1] !== "00000000") continue;
      const hex = fields[2];
      if (hex === "00000000" || !/^[0-9A-Fa-f]{8}$/.test(hex)) continue;
      const bytes = [hex.slice(6, 8), hex.slice(4, 6), hex.slice(2, 4), hex.slice(0, 2)];
      return bytes.map((byte) => parseInt(byte, 16)).join(".");
    }
    return null;
  }

  function applyRuntimeTunings(opts = {}) {
    if (process.getuid?.() !== 0) return false;
    if (!isDockerEnv(opts)) return false;
    process.umask(0o022);
    return true;
  }

  return { isDockerEnv, getHostProfile, applyBrowserArgs, browserArgs, shmCapacityBytes, needsDisableDevShm, getDefaultGateway, applyRuntimeTunings };
}

export default { Docker };
