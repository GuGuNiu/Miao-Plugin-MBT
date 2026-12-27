export const Evidence_Level = Object.freeze({
  Live_Pass: "live-pass",
  Offline_Verified: "offline-verified",
  Manual: "manual",
  Unverified: "unverified"
});

export function Normalize_Evidence(value, fallback = Evidence_Level.Unverified) {
  const text = String(value || "").trim().toLowerCase();
  return Object.values(Evidence_Level).includes(text) ? text : fallback;
}

export default { Evidence_Level, Normalize_Evidence };
