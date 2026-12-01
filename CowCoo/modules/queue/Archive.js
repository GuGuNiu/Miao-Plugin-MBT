import { Resolve_Hades } from "../infra/Hades.js";

export function Archive(ctx = {}) {
  const { Ananke } = ctx;
  const Hades = Resolve_Hades(ctx);

  const FmtDt = (Iso) => {
    if (!Iso) return "N/A";
    return new Date(Iso).toLocaleString("zh-CN", {
      year: "2-digit",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  class Arc {
    constructor(filePath) {
      this.filePath = filePath;
      this.data = {};
    }

    async Load() {
      try {
        this.data = await Ananke.HydrateJson(this.filePath, {});
      } catch {
        this.data = {};
      }
      return this.data;
    }

    async Save() {
      try {
        return await Ananke.FlushJson(this.filePath, this.data);
      } catch (err) {
        Hades.W(`下载记录写入失败: ${err?.message ?? err}`);
        return false;
      }
    }

    Add(record) {
      this.data[record.alias] = {
        url: record.url,
        alias: record.alias,
        installPath: record.installPath,
        folderName: record.folderName,
        platform: record.platform || "unknown",
        ownerName: record.ownerName || "未知",
        installDate: record.installDate || new Date().toISOString(),
        lastUpdate: record.lastUpdate || new Date().toISOString(),
        depsManager: record.depsManager || null,
        gitArgs: record.gitArgs || [],
        mirrorPrefix: record.mirrorPrefix || null,
        usedAlgorithm: !!record.usedAlgorithm,
        transport: record.transport === "batch" ? "batch" : "clone",
        bound: record.bound || (record.transport === "batch" ? "bounded" : "unbounded"),
        branch: record.branch || null,
        sizeBytes: Number.isFinite(record.sizeBytes) ? record.sizeBytes : 0,
        description: record.description || ""
      };
      return this.Save();
    }

    Find(alias) {
      return this.data[alias] || null;
    }

    List() {
      return Object.values(this.data).map((r) => ({
        ...r,
        installDateDisplay: FmtDt(r.installDate),
        lastUpdateDisplay: FmtDt(r.lastUpdate)
      }));
    }
  }

  return { Arc, FmtDt };
}

export default { Archive };
