const Desktop_Gpu_List = Object.freeze([
  "ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 (0x00002882) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU (0x000028E0) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "ANGLE (Intel, Intel(R) UHD Graphics 770 (0x00004680) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "ANGLE (AMD, AMD Radeon 780M Graphics (0x00001900) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "ANGLE (AMD, AMD Radeon 680M Graphics (0x00001681) Direct3D11 vs_5_0 ps_5_0, D3D11)"
]);

const Android_Gpu_List = Object.freeze([
  "Adreno (TM) 740",
  "Adreno (TM) 750",
  "Mali-G715",
  "Mali-G720",
  "Mali-G620"
]);

export const Identity_Profile_Map = Object.freeze({
  windows: Object.freeze({
    platform: "windows",
    mobile: false,
    g8: "Win32",
    cores: Object.freeze([12, 16]),
    memories: Object.freeze([8, 16]),
    screens: Object.freeze([[1920, 1080], [1920, 1200], [2560, 1440], [2560, 1600]]),
    gpus: Desktop_Gpu_List
  }),
  android: Object.freeze({
    platform: "android",
    mobile: true,
    g8: "Linux armv8l",
    cores: Object.freeze([8]),
    memories: Object.freeze([4, 6, 8]),
    screens: Object.freeze([[1080, 2400], [1080, 2340], [1220, 2712], [1440, 3200]]),
    gpus: Android_Gpu_List
  })
});

export function Resolve_Identity(options = {}) {
  const { userAgent = "", platform = "" } = options;
  const ua = String(userAgent || "").trim();
  const hint = String(platform || "").trim().toLowerCase();
  const mobile = hint === "android" || hint === "ios" || /Android|Mobile/i.test(ua);
  const profile = Identity_Profile_Map[mobile ? "android" : "windows"];
  return { userAgent: ua, platform: profile.platform, mobile: profile.mobile, profile };
}

export function Identity_Headers(identity = null, headers = {}) {
  const result = { ...(headers || {}) };
  const ua = String(identity?.userAgent || "").trim();
  if (!ua) return result;
  for (const key of Object.keys(result)) {
    if (String(key).toLowerCase() === "user-agent") delete result[key];
  }
  result["User-Agent"] = ua;
  return result;
}

export function Normalize_Proof_User_Agent(value = "") {
  return String(value ?? "").trim().replace(/HeadlessChrome\//g, "Chrome/");
}

const Proof_Page_Patch = (ua) => {
  const patch = (target, key, value) => {
    try {
      Object.defineProperty(target, key, { configurable: true, enumerable: true, get: () => value });
    } catch {}
  };
  const current = String(navigator.userAgent || "").replace(/HeadlessChrome\//g, "Chrome/");
  const finalUa = ua ? String(ua) : current;
  const proto = Object.getPrototypeOf(navigator);
  for (const target of [proto, navigator]) {
    patch(target, "webdriver", undefined);
    patch(target, "userAgent", finalUa);
  }
};

export async function Apply_Identity_To_Page(page, identity = null) {
  if (!page || typeof page !== "object") return false;
  let ua = Normalize_Proof_User_Agent(identity?.userAgent);
  if (!ua && typeof page.browser === "function") {
    try {
      const browser = page.browser();
      if (browser && typeof browser.userAgent === "function") ua = Normalize_Proof_User_Agent(await browser.userAgent());
    } catch {}
  }
  let changed = false;
  if (ua && typeof page.setUserAgent === "function") {
    try {
      await page.setUserAgent(ua);
      changed = true;
    } catch {}
  }
  if (typeof page.evaluateOnNewDocument === "function") {
    try {
      await page.evaluateOnNewDocument(Proof_Page_Patch, ua);
      changed = true;
    } catch {}
  }
  if (typeof page.evaluate === "function") {
    try {
      await page.evaluate(Proof_Page_Patch, ua);
      changed = true;
    } catch {}
  }
  return changed;
}

export default { Identity_Profile_Map, Resolve_Identity, Identity_Headers, Normalize_Proof_User_Agent, Apply_Identity_To_Page };
