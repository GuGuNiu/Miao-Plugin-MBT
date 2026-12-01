import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Resolve_Hades } from "../infra/Hades.js";

const Seed_Bytes = 32;
const Seed_Hex_Length = Seed_Bytes * 2;
const Default_TTL_Days = 7;
const Max_TTL_Days = 365;
const Issuer = "Miao-Plugin-MBT";
const Scope = "studio";
const Token_Type = "JWT";
const Algorithm = "HS256";
const Seed_File_Mode = 0o600;

const B64Url = {
  encode(buffer) {
    return Buffer.from(buffer).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  decode(text) {
    const normalized = String(text ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
    return Buffer.from(normalized + padding, "base64");
  },
  encodeJson(value) {
    return B64Url.encode(Buffer.from(JSON.stringify(value), "utf8"));
  },
  decodeJson(text) {
    const raw = B64Url.decode(text).toString("utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(`文件内容格式不对，这里应该是 JSON 对象，形如 {"alg":"HS256","typ":"JWT"}`);
    return parsed;
  }
};

const isHexSeed = value => typeof value === "string" && value.length === Seed_Hex_Length && /^[0-9a-f]+$/i.test(value);

const sha256Hex = value => crypto.createHash("sha256").update(value).digest("hex");

const fingerprintOf = seed => sha256Hex(String(seed).toLowerCase()).slice(0, 16);

const Signature_Length = 43;

const splitToken = token => {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  if (parts.some(part => !part)) return null;
  return { header: parts[0], payload: parts[1], signature: parts[2] };
};

const safeEqualText = (left, right) => {
  const a = Buffer.from(String(left), "utf8");
  const b = Buffer.from(String(right), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

export function Auth(ctx = {}) {
  const { MiaoPluginMBT, DFC } = ctx;

  const state = {
    seed: null,
    control: null,
    source: "none",
    createdAt: 0,
    lastIssuedAt: 0,
    lastIssueExp: 0,
    writeFailed: false,
    warned: new Set(),
    regId: `Auth:${Date.now().toString(36)}`
  };

  const warnOnce = (key, text) => {
    if (state.warned.has(key)) return;
    state.warned.add(key);
    Resolve_Hades(ctx).W(text);
  };

  const Config = () => MiaoPluginMBT?.MBTConfig ?? DFC ?? {};

  const SeedPath = () => {
    const explicit = MiaoPluginMBT?.Paths?.StudioAuthPath;
    if (explicit) return explicit;
    const root = MiaoPluginMBT?.CowCooRepoRoot;
    return root ? path.join(root, "CowCoo", "StudioAuth.json") : null;
  };

  const TTLDays = () => {
    const cfg = Config();
    const raw = Number(cfg.StudioAuthTTLDays ?? cfg.StudioAuthTtlDays ?? DFC?.StudioAuthTTLDays ?? DFC?.StudioAuthTtlDays ?? Default_TTL_Days);
    return !Number.isFinite(raw) || raw <= 0 ? Default_TTL_Days : Math.min(Math.max(Math.floor(raw), 1), Max_TTL_Days);
  };

  const readSeedFile = async () => {
    const file = SeedPath();
    if (!file) return { ok: false, reason: "登录密钥没有存放位置（配置里的登录密钥目录还没填）" };
    if (!fs.existsSync(file)) return { ok: false, reason: "密钥文件没找到", missing: true };
    try {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
      if (!isHexSeed(parsed?.seed)) return { ok: false, reason: "密钥文件损坏（里面的密钥不是 64 位十六进制）", corrupt: true };
      return {
        ok: true,
        seed: String(parsed.seed).toLowerCase(),
        control: isHexSeed(parsed?.control) ? String(parsed.control).toLowerCase() : "",
        createdAt: Number(parsed?.createdAt) || 0
      };
    } catch (err) {
      return { ok: false, reason: `密钥文件读不了：${err?.message ?? err}`, corrupt: true };
    }
  };

  const writeSeedFile = async (seed, control) => {
    const file = SeedPath();
    if (!file) return { ok: false, reason: "登录密钥没有存放位置" };
    const payload = {
      version: 2,
      alg: Algorithm,
      seed,
      control: control ?? null,
      createdAt: Date.now()
    };
    try {
      await fs.promises.mkdir(path.dirname(file), { recursive: true });
      await fs.promises.writeFile(file, JSON.stringify(payload, null, 2), { encoding: "utf8", mode: Seed_File_Mode });
      await fs.promises.chmod(file, Seed_File_Mode).catch(() => {});
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: `保存密钥文件的时候出了点问题：${err?.message ?? err}` };
    }
  };

  const newControl = () => crypto.randomBytes(Seed_Bytes).toString("hex");

  const ensureSeed = async (options = {}) => {
    if (state.seed && !options.force) {
      if (!state.control) state.control = newControl();
      return {
        ok: true,
        seed: state.seed,
        reused: true,
        fingerprint: fingerprintOf(state.seed)
      };
    }

    if (!options.force) {
      const existing = await readSeedFile();
      if (existing.ok) {
        state.seed = existing.seed;
        state.createdAt = existing.createdAt;
        state.source = "file";
        state.writeFailed = false;
        if (existing.control) {
          state.control = existing.control;
        } else {
          state.control = newControl();
          await writeSeedFile(state.seed, state.control);
        }
        return { ok: true, seed: state.seed, reused: true, fingerprint: fingerprintOf(state.seed) };
      }
      if (existing.corrupt) warnOnce("seed:corrupt", `CowStudio 密钥文件损坏，将重新生成: ${existing.reason}`);
    }

    const seed = crypto.randomBytes(Seed_Bytes).toString("hex");
    const control = newControl();
    const written = await writeSeedFile(seed, control);
    state.seed = seed;
    state.control = control;
    state.createdAt = Date.now();
    state.source = written.ok ? "generated" : "memory";
    state.writeFailed = !written.ok;
    if (!written.ok) {
      warnOnce("seed:write", `CowStudio 密钥文件写不进去，本次进程内可用，重启后凭证失效: ${written.reason}`);
    } else {
      state.warned.delete("seed:write");
    }
    return { ok: true, seed, reused: false, persisted: written.ok, fingerprint: fingerprintOf(seed) };
  };

  const sign = (signingInput, seed) =>
    B64Url.encode(crypto.createHmac("sha256", Buffer.from(seed, "hex")).update(signingInput).digest());

  const issue = (options = {}) => {
    if (!state.seed) return { ok: false, reason: "登录密钥还没准备好，先启动一次登录" };
    const days = Number.isFinite(Number(options.TTLDays)) && Number(options.TTLDays) > 0
      ? Math.min(Math.max(Math.floor(Number(options.TTLDays)), 1), Max_TTL_Days)
      : TTLDays();
    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: Issuer,
      sub: String(options.subject ?? "master"),
      scope: String(options.scope ?? Scope),
      iat: now,
      exp: now + days * 24 * 60 * 60,
      jti: crypto.randomBytes(8).toString("hex"),
      sid: fingerprintOf(state.seed)
    };
    const header = { alg: Algorithm, typ: Token_Type };
    const signingInput = `${B64Url.encodeJson(header)}.${B64Url.encodeJson(payload)}`;
    const token = `${signingInput}.${sign(signingInput, state.seed)}`;
    state.lastIssuedAt = now;
    state.lastIssueExp = payload.exp;
    return { ok: true, token, payload, exp: payload.exp, TTLDays: days };
  };

  const verify = token => {
    if (!state.seed) return { ok: false, reason: "seed-missing" };
    const parts = splitToken(token);
    if (!parts) return { ok: false, reason: "bad-shape" };
    if (parts.signature.length !== Signature_Length) return { ok: false, reason: "bad-shape" };

    let header = null;
    let payload = null;
    try {
      header = B64Url.decodeJson(parts.header);
      payload = B64Url.decodeJson(parts.payload);
    } catch {
      return { ok: false, reason: "bad-shape" };
    }
    if (header?.alg !== Algorithm || header?.typ !== Token_Type) return { ok: false, reason: "bad-alg" };

    const expected = sign(`${parts.header}.${parts.payload}`, state.seed);
    if (!safeEqualText(expected, parts.signature)) return { ok: false, reason: "bad-signature" };

    if (payload?.iss !== Issuer) return { ok: false, reason: "bad-issuer" };
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload?.exp !== "number" || payload.exp <= now) return { ok: false, reason: "expired" };
    if (payload?.scope !== Scope) return { ok: false, reason: "bad-scope" };
    return { ok: true, payload };
  };

  const runtimeEnv = () => ({
    COWSTUDIO_AUTH_SEED: state.seed ?? "",
    COWSTUDIO_CONTROL_TOKEN: state.control ?? "",
    COWSTUDIO_AUTH_TTL_DAYS: String(TTLDays()),
    COWSTUDIO_AUTH_ISSUER: Issuer,
    COWSTUDIO_AUTH_SCOPE: Scope
  });

  const requiredKeys = () => ["COWSTUDIO_AUTH_SEED", "COWSTUDIO_AUTH_ISSUER", "COWSTUDIO_AUTH_SCOPE"];

  const fingerprint = () => (state.seed ? fingerprintOf(state.seed) : "");

  const controlToken = () => state.control ?? "";

  const rotate = async () => {
    const result = await ensureSeed({ force: true });
    if (!result.ok) return result;
    return result;
  };

  const seedRemoved = () => {
    const file = SeedPath();
    if (!file) return false;
    try {
      if (fs.existsSync(file)) fs.unlinkSync(file);
      return true;
    } catch {
      return false;
    }
  };

  const snapshot = () => ({
    enabled: !!state.seed,
    source: state.source,
    fingerprint: fingerprint(),
    TTLDays: TTLDays(),
    persisted: !state.writeFailed && state.source !== "memory",
    controlReady: !!state.control,
    createdAt: state.createdAt,
    lastIssuedAt: state.lastIssuedAt,
    lastIssueExp: state.lastIssueExp,
    seedPath: SeedPath() ?? ""
  });

  const terminate = async () => {
    state.seed = null;
    state.control = null;
    state.source = "none";
    state.warned.clear();
  };

  const AuthSource = {
    ensureSeed,
    issue,
    verify,
    rotate,
    fingerprint,
    controlToken,
    runtimeEnv,
    requiredKeys,
    snapshot,
    seedRemoved,
    terminate,
    describe() {
      if (!state.seed) return "未启用";
      return `已启用（指纹 ${fingerprint()} / ${TTLDays()} 天）`;
    },
    get seedPath() {
      return SeedPath();
    }
  };

  if (ctx.Hestia?.registerStrong) {
    ctx.Hestia.registerStrong("Auth", state.regId, AuthSource, () => {
      return terminate().catch(() => {});
    });
  }

  return AuthSource;
}

export default { Auth };
