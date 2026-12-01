const MB_Bytes = 1024 ** 2;
const GB_Bytes = 1024 ** 3;
const Est_Time_Safety_Ratio = 1.1;
const Batch_Traffic_Ratio = 1.1;
const Clone_Traffic_Hi_Ratio = 2.9;
const Fast_Fallback_MBps = 1;
const Slow_Fallback_MBps = 0.5;
const L2_Speed_Upper_Factor = 1.5;
const Disk_Reserve_Bytes = 150 * MB_Bytes;
const Hours_Threshold_Minutes = 120;
const Batch_Size_Text = "50MB";
const Confirm_Text = "60 秒内发送「确认下载」，我就开始。";

const fmtBytes = (bytes, digits = 2) => {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes >= GB_Bytes) return `${parseFloat((bytes / GB_Bytes).toFixed(digits))}GB`;
  return `${Math.max(1, Math.round(bytes / MB_Bytes))}MB`;
};

const fmtSpeed = (mbps) => (Number.isFinite(mbps) && mbps > 0 ? `${parseFloat(mbps.toFixed(1))}MB/s` : "");

const fmtMinutes = (minutes) => {
  if (!Number.isFinite(minutes) || minutes <= 0) return "";
  return minutes < Hours_Threshold_Minutes ? `${Math.round(minutes)} 分钟` : `${parseFloat((minutes / 60).toFixed(1))} 小时`;
};

const minutesAt = (totalBytes, mbps) => Math.ceil((totalBytes * Est_Time_Safety_Ratio) / (mbps * MB_Bytes * 60));

const fmtRange = (fastMin, slowMin) => {
  const fast = fmtMinutes(fastMin);
  const slow = fmtMinutes(slowMin);
  if (!fast || !slow) return "";
  return fast.slice(-2) === slow.slice(-2) ? `${fast.replace(/ 分钟| 小时$/, "")}~${slow}` : `${fast}~${slow}`;
};

const fmtPct = (done, total) => (total > 0 ? Math.floor((done / total) * 100) : 0);

export function Aletheia(ctx = {}) {
  const resolveTraffic = (plan) => {
    if (plan.trafficBytes != null) {
      return typeof plan.trafficBytes === "object" ? `约 ${fmtBytes(plan.trafficBytes.lo, 1)}~${fmtBytes(plan.trafficBytes.hi, 0)}（竞速放大）` : `约 ${fmtBytes(plan.trafficBytes, 1)}`;
    }
    if (!plan.sizeBytes) return "";
    return plan.transport === "clone" ? `约 ${fmtBytes(plan.sizeBytes * Batch_Traffic_Ratio, 1)}~${fmtBytes(plan.sizeBytes * Clone_Traffic_Hi_Ratio, 0)}（竞速放大）` : `约 ${fmtBytes(plan.sizeBytes * Batch_Traffic_Ratio, 1)}`;
  };

  const resolveTime = (plan) => {
    if (!plan.sizeBytes) return { text: "", label: "" };
    if (plan.estRange?.fastMin > 0 && plan.estRange?.slowMin > 0) return { text: fmtRange(plan.estRange.fastMin, plan.estRange.slowMin), label: "视链路而定" };
    if (plan.estMBps > 0) return { text: fmtRange(minutesAt(plan.sizeBytes, plan.estMBps * L2_Speed_Upper_Factor), minutesAt(plan.sizeBytes, plan.estMBps)), label: `当前链路约 ${fmtSpeed(plan.estMBps)}` };
    return { text: fmtRange(minutesAt(plan.sizeBytes, Fast_Fallback_MBps), minutesAt(plan.sizeBytes, Slow_Fallback_MBps)), label: "视链路而定" };
  };

  const SayDownloadBrief = (plan = {}) => {
    const lines = [`📦 图库 [${plan.alias}] 部署简报`];
    if (plan.sizeBytes > 0) {
      const sizeText = plan.sizeSource === "L1" ? `${fmtBytes(plan.sizeBytes)}${plan.blobCount > 0 ? ` · ${plan.blobCount} 个文件` : ""}（实测快照）` : `约 ${fmtBytes(plan.sizeBytes)}（接口估算）`;
      lines.push(`体积：${sizeText}`);
    }
    lines.push(plan.transport === "clone" ? "方式：整仓克隆 · 中断后需从头重来" : `方式：分批下载 · 每批约 ${Batch_Size_Text} · 中断后可继续`);
    const traffic = resolveTraffic(plan);
    const time = resolveTime(plan);
    const flow = [traffic ? `流量：${traffic}` : "", time.text ? `耗时：约 ${time.text}${time.label ? `（${time.label}）` : ""}` : ""].filter(Boolean).join(" · ");
    if (flow) lines.push(flow);
    const need = plan.needBytes > 0 ? plan.needBytes : plan.sizeBytes > 0 ? plan.sizeBytes + Disk_Reserve_Bytes : 0;
    if (need > 0) lines.push(`磁盘：需要约 ${fmtBytes(need, 1)} 可用空间${plan.availGB != null ? `（当前可用 ${plan.availGB.toFixed(1)}GB）` : ""}`);
    lines.push("", Confirm_Text);
    return lines;
  };

  const SayBatchProgress = (pulse = {}) => {
    const done = pulse.doneBytes > 0 ? fmtBytes(pulse.doneBytes) : "";
    const total = pulse.totalBytes > 0 ? fmtBytes(pulse.totalBytes) : "";
    const part = [`第 ${pulse.batchIndex}/${pulse.batchTotal} 批`];
    if (done || total) part.push(`已 ${[done, total].filter(Boolean).join("/")}`);
    const speed = fmtSpeed(pulse.mbps);
    if (speed) part.push(`速度 ${speed}`);
    if (pulse.remainMinutes > 0) part.push(`预计剩余 约 ${fmtMinutes(pulse.remainMinutes)}`);
    return [`⏳ ${part.join(" · ")}`];
  };

  const SaySuspend = (state = {}) => {
    if (!(state.totalBytes > 0)) return ["这次先停在这儿。重新发送安装指令，会从断点接着下。"];
    return [`这次先停在这儿：已下载 ${fmtBytes(state.doneBytes, 1)}/${fmtBytes(state.totalBytes, 1)}（${fmtPct(state.doneBytes, state.totalBytes)}%）。`, "重新发送安装指令会从断点继续，已经下过的不会重下。"];
  };

  const SayFinish = (report = {}) => {
    const part = [];
    if (report.filesCount > 0) part.push(`${report.filesCount} 个文件`);
    if (report.elapsedMinutes > 0) part.push(`耗时 ${fmtMinutes(report.elapsedMinutes)}`);
    if (report.trafficBytes > 0) part.push(`流量 约 ${fmtBytes(report.trafficBytes, 1)}`);
    return [`✅ 图库 [${report.alias}] 部署完成`, ...(part.length > 0 ? [part.join(" · ")] : [])];
  };

  const FinishView = (report = {}) => ({
    filesCount: report.filesCount ?? 0,
    elapsedText: report.elapsedMinutes > 0 ? fmtMinutes(report.elapsedMinutes) : "N/A",
    trafficText: report.trafficBytes > 0 ? `约 ${fmtBytes(report.trafficBytes, 1)}` : "N/A"
  });

  return { SayDownloadBrief, SayBatchProgress, SaySuspend, SayFinish, FinishView };
}

export { Disk_Reserve_Bytes, fmtBytes };
export default Aletheia;
