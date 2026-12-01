import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Resolve_Hades } from "../infra/Hades.js";

const Asset_Rel = ["modules", "feature", "StudioBridge.js"];
const Target_Rel = ["plugins", "cowstudio-bridge", "index.js"];
const Legacy_Master_Entries = [
  { key: "masterQQ", entry: "CowStudio" },
  { key: "master", entry: "stdin:CowStudio" }
];

export function Channel(ctx = {}) {
  const { MiaoPluginMBT, report } = ctx;

  const YzRoot = () => MiaoPluginMBT?.Paths?.YzPath ?? null;
  const OpsRoot = () => MiaoPluginMBT?.Paths?.OpsPath ?? null;
  const siblingAsset = () => {
    try {
      return fileURLToPath(new URL("./StudioBridge.js", import.meta.url));
    } catch {
      return null;
    }
  };
  const assetFile = () => {
    const sibling = siblingAsset();
    if (sibling && fs.existsSync(sibling)) return sibling;
    const root = OpsRoot();
    return root ? path.join(root, ...Asset_Rel) : null;
  };
  const targetFile = () => {
    const root = YzRoot();
    return root ? path.join(root, ...Target_Rel) : null;
  };

  const readText = file => {
    try {
      return fs.readFileSync(file, "utf8");
    } catch {
      return null;
    }
  };

  const removeListEntry = (lines, key, entry) => {
    const idx = lines.findIndex(line => new RegExp(`^${key}\\s*:`).test(line));
    if (idx === -1) return null;
    const next = [...lines];
    const line = next[idx];
    const colon = line.indexOf(":");
    const value = line.slice(colon + 1).trim();
    const open = line.indexOf("[");
    if (open !== -1 && line.lastIndexOf("]") > open) {
      const close = line.lastIndexOf("]");
      const items = line
        .slice(open + 1, close)
        .split(",")
        .map(item => item.trim())
        .filter(Boolean);
      const kept = items.filter(item => item.replace(/^["']|["']$/g, "") !== entry);
      if (kept.length === items.length) return null;
      next[idx] = kept.length ? `${line.slice(0, open)}[${kept.join(", ")}]` : `${line.slice(0, colon + 1)} []`;
      return next;
    }
    let changed = false;
    if (value && value.replace(/^["']|["']$/g, "") === entry) {
      next[idx] = line.slice(0, colon + 1);
      changed = true;
    }
    let cursor = idx + 1;
    while (cursor < next.length) {
      const item = /^(\s+)-\s*(.*)$/.exec(next[cursor]);
      if (!item) break;
      const itemValue = item[2].trim().replace(/^["']|["']$/g, "");
      if (itemValue === entry) {
        next.splice(cursor, 1);
        changed = true;
        continue;
      }
      cursor += 1;
    }
    return changed ? next : null;
  };

  const revokeMaster = () => {
    const root = YzRoot();
    if (!root) return { ok: false, reason: "Yunzai 根目录未配置" };
    const file = path.join(root, "config", "config", "other.yaml");
    try {
      if (!fs.existsSync(file)) return { ok: true, changed: false };
      const content = fs.readFileSync(file, "utf8");
      let lines = content.split(/\r?\n/);
      let changed = false;
      for (const item of Legacy_Master_Entries) {
        const next = removeListEntry(lines, item.key, item.entry);
        if (next) {
          lines = next;
          changed = true;
        }
      }
      if (!changed) return { ok: true, changed: false };
      const newline = content.includes("\r\n") ? "\r\n" : "\n";
      fs.writeFileSync(file, lines.join(newline), "utf8");
      return { ok: true, changed: true };
    } catch (err) {
      return { ok: false, reason: err?.message ?? String(err) };
    }
  };

  const ensure = async logger => {
    const Hades = Resolve_Hades(ctx, logger);
    const asset = assetFile();
    const target = targetFile();
    if (!asset || !fs.existsSync(asset)) {
      const reason = `CowStudio 桥接文件不存在: ${asset ?? "Ops 目录未配置"}`;
      report?.({ code: "channel.missing", level: "warn", message: reason });
      return { ok: false, reason };
    }
    if (!target) {
      const reason = "Yunzai 根目录未配置，没法部署 CowStudio 桥接";
      report?.({ code: "channel.missing", level: "warn", message: reason });
      return { ok: false, reason };
    }
    const raw = fs.readFileSync(asset, "utf8");
    const revoke = revokeMaster();
    if (!revoke.ok) {
      const reason = `清理 CowStudio 桥接的旧主人条目失败: ${revoke.reason}`;
      report?.({ code: "channel.master-revoke-failed", level: "error", message: reason });
      Hades.E("CowStudio 桥接旧主人条目清理失败:", new Error(String(revoke.reason)));
    } else if (revoke.changed) {
      report?.({ code: "channel.master-revoked", level: "info", message: "CowStudio 桥接的旧主人条目已撤销，重启 Yunzai 后生效" });
    }
    const content = raw;
    const current = readText(target);
    let changed = false;
    if (current !== content) {
      try {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, content, "utf8");
        changed = true;
        report?.({ code: "channel.updated", level: "info", message: "CowStudio 桥接已更新，重启 Yunzai 后生效" });
      } catch (err) {
        const reason = `CowStudio 桥接文件写入失败: ${err?.message ?? err}`;
        report?.({ code: "channel.write-failed", level: "error", message: reason });
        Hades.E("CowStudio 桥接文件写入失败:", err);
        return { ok: false, reason };
      }
    }
    return { ok: true, changed, master: revoke };
  };

  const status = () => {
    const asset = assetFile();
    const target = targetFile();
    return {
      asset,
      target,
      present: !!asset && fs.existsSync(asset),
      installed: !!target && fs.existsSync(target)
    };
  };

  const ChannelSource = { ensure, revokeMaster, status, terminate: async () => {} };
  return ChannelSource;
}

export default { Channel };
