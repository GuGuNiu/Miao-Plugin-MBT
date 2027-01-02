import net from "node:net";
import tls from "node:tls";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import fsPromises from "node:fs/promises";
import { spawn } from "node:child_process";
import * as dnsPromises from "node:dns/promises";

const Endpoint_Key_Bytes = Buffer.from("CwClp#7vN4qR9!xM2zL8pT", "utf8")
const Endpoint_Magic_Mask = 0xa7
const Endpoint_Mix_Seed = 0x6d2b79f5

function Next_Endpoint_Word(stateRef) {
  let word = stateRef.value >>> 0
  word ^= word << 13
  word ^= word >>> 17
  word ^= word << 5
  stateRef.value = (word >>> 0) || 1
  return stateRef.value
}

function Init_Endpoint_State(seedByte, length) {
  const mixed = (((seedByte + 1) * 0x9e3779b1) ^ (length * 0x85ebca6b) ^ Endpoint_Mix_Seed) >>> 0
  return { value: mixed || 1 }
}

function Build_Endpoint_Mask_And_Perm(length, seedByte) {
  const stateRef = Init_Endpoint_State(seedByte, length)
  const keyLen = Endpoint_Key_Bytes.length
  const masks = new Uint8Array(length)
  for (let i = 0; i < length; i++) {
    const step = Next_Endpoint_Word(stateRef) & 0xff
    masks[i] = (step ^ Endpoint_Key_Bytes[(i + seedByte) % keyLen]) & 0xff
  }
  const perm = new Int32Array(length)
  for (let i = 0; i < length; i++) perm[i] = i
  for (let i = length - 1; i > 0; i--) {
    const j = Next_Endpoint_Word(stateRef) % (i + 1)
    const swap = perm[i]
    perm[i] = perm[j]
    perm[j] = swap
  }
  return { masks, perm }
}

function Unseal_Endpoint_Text(sealed) {
  const token = Array.isArray(sealed) ? sealed.join("") : String(sealed ?? "")
  if (!token) return ""
  let raw
  try {
    raw = Buffer.from(token, "base64url")
  } catch {
    return ""
  }
  if (raw.length < 2) return ""
  const seedByte = raw[0]
  if (raw[1] !== ((seedByte ^ Endpoint_Magic_Mask) & 0xff)) return ""
  const len = raw.length - 2
  if (len === 0) return ""
  const { masks, perm } = Build_Endpoint_Mask_And_Perm(len, seedByte)
  const plain = Buffer.allocUnsafe(len)
  for (let i = 0; i < len; i++) {
    const byteVal = raw[2 + perm[i]]
    const rot = ((i + seedByte) % 7) + 1
    const unrot = ((byteVal >>> rot) | (byteVal << (8 - rot))) & 0xff
    plain[i] = unrot ^ masks[i]
  }
  return plain.toString("utf8")
}

const Ip_Check_Service_Hosts = [
  ["H7hQMTN2OM", "_ssyj1WEqh"],
  ["IIcFWFW", "TWzFuHA"],
  ["IYZC4TeHx", "xSjYzH3mL", "LrFCutMAQ"],
].map(Unseal_Endpoint_Text)
const Proxy_Probe_Host = Unseal_Endpoint_Text(["IoVAWGfq", "W5bn_8W5", "VUCLQw"])
const Socks_Probe_Host = Unseal_Endpoint_Text(["Xfp_J0", "uXjCoH"])

const Common_Proxy_Ports = [7897, 7890, 7891, 7892, 7893, 7899, 1080, 10808, 10809, 2080, 2081, 12334, 3066, 3067]
const Proxy_Default_Port_Map = { http: 80, https: 443, socks: 1080, socks5: 1080, socks5h: 1080, socks4: 1080 }
const Tun_Interface_Name_Pat = /^(utun\d*|tun\d*|tap\d*|wintun\d*|wg\d*|meta\d*|mihomo.*|clash.*|sing-?box.*|singtun\d*|hiddify.*|flclash.*|karing.*|nekoray.*|throne.*|nekobox.*|wireguard.*|tailscale.*|ipsec.*|feth.*)$/i

const Proxy_Software_Catalog = [
  {
    name: "clash",
    software: "Clash / Mihomo",
    aliases: [
      "clash",
      "cfw",
      "clashwin64",
      "clashlinux",
      "clashforwindows",
      "clashmeta",
      "clashverge",
      "clashvergeservice",
      "vergemihomo",
      "vergemihomoalpha",
      "mihomo",
      "mihomoalpha",
      "mihomoparty",
      "clashparty",
      "clashnyanpasu",
      "flclash",
      "flclashcore"
    ]
  },
  {
    name: "v2ray",
    software: "v2rayN / Xray",
    aliases: ["v2rayn", "v2rayncore", "v2ray", "v2raycore", "v2rayng", "xray", "xraycore", "qv2ray"]
  },
  { name: "sing-box", software: "sing-box", aliases: ["singbox"] },
  { name: "hiddify", software: "Hiddify", aliases: ["hiddify", "hiddifynext", "hiddifyng"] },
  { name: "karing", software: "Karing", aliases: ["karing"] },
  { name: "nekoray", software: "NekoBox / Throne", aliases: ["nekoray", "nekobox", "nekoboxcore", "throne"] },
  { name: "shadowrocket", software: "Shadowrocket", aliases: ["shadowrocket"] },
  { name: "surge", software: "Surge", aliases: ["surge", "surgecli"] },
  { name: "stash", software: "Stash", aliases: ["stash"] },
  {
    name: "shadowsocks",
    software: "Shadowsocks",
    aliases: ["shadowsocks", "shadowsocksr", "shadowsockslibev", "shadowsockswindows", "sslocal", "sswin"]
  },
  { name: "hysteria", software: "Hysteria", aliases: ["hysteria", "hysteria2", "hysteriaclient"] },
  { name: "tuic", software: "TUIC", aliases: ["tuic", "tuicclient"] },
  { name: "naive", software: "NaiveProxy", aliases: ["naive", "naiveproxy"] },
  { name: "trojan", software: "Trojan", aliases: ["trojan", "trojango", "trojanclient"] },
  { name: "gost", software: "Gost", aliases: ["gost"] },
  { name: "lantern", software: "Lantern", aliases: ["lantern"] },
  { name: "proxy", software: "Proxy", aliases: ["proxy", "proxyman", "mitmproxy", "mitmdump", "charles", "fiddler", "whistle"] }
]

function Normalize_Proc_Name(name) {
  const base = String(name || "").trim().replace(/^["']|["']$/g, "").split(/[\\/]/).pop() || ""
  return base.toLowerCase().replace(/\.(exe|app|bin|run)$/i, "").replace(/[^a-z0-9]/g, "")
}

function Edit_Distance_Within(left, right, max) {
  if (Math.abs(left.length - right.length) > max) return false
  let prev = Array.from({ length: right.length + 1 }, (_, i) => i)
  for (let i = 1; i <= left.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= right.length; j++) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1
      const val = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
      cur.push(val)
      if (val < best) best = val
    }
    if (best > max) return false
    prev = cur
  }
  return prev[right.length] <= max
}

function Is_Loopback_Host(host) {
  const text = String(host || "").trim().toLowerCase().replace(/^\[|\]$/g, "")
  return text === "localhost" || text === "::1" || text === "0.0.0.0" || /^127(?:\.\d{1,3}){3}$/.test(text)
}

function Is_Fake_Ip_Address(ip) {
  const parts = String(ip || "").split(".").map(Number)
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false
  return parts[0] === 198 && (parts[1] === 18 || parts[1] === 19)
}

function Join_No_Proxy(...parts) {
  return parts
    .map((part) => String(part || "").trim())
    .filter(Boolean)
    .join(",")
}

function Parse_Proxy_Endpoint(value, schemeHint = "http") {
  const text = String(value || "").trim()
  if (!text) return []
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    try {
      const url = new URL(text)
      const scheme = String(url.protocol || "").replace(/:$/, "").toLowerCase() || schemeHint
      const host = String(url.hostname || "").replace(/^\[|\]$/g, "")
      const port = Number(url.port || Proxy_Default_Port_Map[scheme] || 0)
      if (!host || !Number.isInteger(port) || port <= 0 || port > 65535) return []
      const auth = url.username || url.password ? `${decodeURIComponent(url.username)}${url.password ? `:${decodeURIComponent(url.password)}` : ""}` : null
      return [{ scheme, host, port, auth, raw: text }]
    } catch {
      return []
    }
  }
  const at = text.lastIndexOf("@")
  const auth = at > 0 ? text.slice(0, at) : null
  const hostPart = (at > 0 ? text.slice(at + 1) : text).trim()
  let host = ""
  let portText = ""
  const v6 = hostPart.match(/^\[([^\]]+)\]:(\d+)$/)
  if (v6) {
    host = v6[1]
    portText = v6[2]
  } else {
    const idx = hostPart.lastIndexOf(":")
    if (idx <= 0) return []
    host = hostPart.slice(0, idx).trim()
    portText = hostPart.slice(idx + 1).trim()
  }
  const port = Number(portText)
  if (!host || !Number.isInteger(port) || port <= 0 || port > 65535) return []
  return [{ scheme: String(schemeHint || "http").toLowerCase(), host, port, auth, raw: text }]
}

function Parse_Proxy_String(value) {
  const text = String(value || "").trim()
  if (!text) return []
  if (text.includes(";")) {
    const entries = []
    for (const part of text.split(";")) {
      const piece = part.trim()
      if (!piece) continue
      const eq = piece.indexOf("=")
      const scheme = eq > 0 ? piece.slice(0, eq).trim().toLowerCase() : "http"
      const rest = eq > 0 ? piece.slice(eq + 1).trim() : piece
      entries.push(...Parse_Proxy_Endpoint(rest, scheme))
    }
    return entries
  }
  const eq = text.indexOf("=")
  if (eq > 0) return Parse_Proxy_Endpoint(text.slice(eq + 1).trim(), text.slice(0, eq).trim().toLowerCase())
  return Parse_Proxy_Endpoint(text, "http")
}

function Build_Proxy_Result(entries, source, raw, noProxy = "") {
  const unique = []
  const seen = new Set()
  for (const entry of entries || []) {
    if (!entry || !entry.host || !Number.isFinite(entry.port)) continue
    const key = `${entry.scheme}|${entry.host}|${entry.port}`
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(entry)
  }
  if (unique.length === 0) return null
  const pick = (schemes) => unique.find((entry) => schemes.includes(entry.scheme))
  const primary = pick(["https", "http"]) || pick(["socks5", "socks", "socks5h"]) || unique[0]
  const ports = Array.from(new Set(unique.map((entry) => entry.port)))
  return { ...primary, entries: unique, ports, source, raw: raw ?? primary.raw ?? null, noProxy: String(noProxy || "") }
}

function Resolve_Env_Proxy(env) {
  const entries = []
  let raw = null
  for (const key of ["all_proxy", "ALL_PROXY", "https_proxy", "HTTPS_PROXY", "http_proxy", "HTTP_PROXY"]) {
    const value = env?.[key]
    if (!value) continue
    if (!raw) raw = value
    entries.push(...Parse_Proxy_String(value))
  }
  const noProxy = String(env?.NO_PROXY ?? env?.no_proxy ?? "").trim()
  return Build_Proxy_Result(entries, "env", raw, noProxy)
}

function Parse_Clash_Config_Text(text) {
  const ports = []
  let inTun = false
  let tunEnabled = false
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "")
    const trimmed = line.trim()
    if (!trimmed) continue
    if (!/^\s/.test(line)) {
      inTun = /^tun\s*:\s*$/.test(trimmed)
      const match = line.match(/^(mixed-port|port|socks-port)\s*:\s*["']?(\d{1,5})/)
      if (match) ports.push(Number(match[2]))
      continue
    }
    if (inTun && /^enable\s*:\s*["']?(true|yes|1)["']?/i.test(trimmed)) tunEnabled = true
  }
  return { ports, tunEnabled }
}

function Parse_Verge_Config_Text(text) {
  const ports = []
  let tunEnabled = false
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trimEnd()
    if (/^enable_tun_mode\s*:\s*["']?(true|yes|1)["']?/i.test(line)) tunEnabled = true
    const match = line.match(/^verge_(mixed_port|socks_port|port)\s*:\s*["']?(\d{1,5})/i)
    if (match) ports.push(Number(match[2]))
  }
  return { ports, tunEnabled }
}

function Parse_Json_Config_Text(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    return { ports: [], tunEnabled: false }
  }
  const ports = []
  let tunEnabled = false
  const lists = [data?.inbounds, data?.Inbound].filter(Array.isArray)
  for (const list of lists) {
    for (const item of list) {
      if (!item || typeof item !== "object") continue
      const type = String(item.type ?? item.protocol ?? "").toLowerCase()
      if (type === "tun") {
        if (item.enable !== false) tunEnabled = true
        continue
      }
      if (!["mixed", "http", "socks", "socks5"].includes(type)) continue
      const listen = String(item.listen ?? item.listen_addr ?? item.Listen ?? "127.0.0.1").trim().toLowerCase()
      if (listen && !["127.0.0.1", "localhost", "::1"].includes(listen) && !listen.startsWith("127.")) continue
      const port = Number(item.listen_port ?? item.port ?? item.LocalPort ?? item.local_port)
      if (Number.isInteger(port) && port > 0 && port <= 65535) ports.push(port)
    }
  }
  return { ports, tunEnabled }
}

function Build_Config_Files() {
  const home = os.homedir()
  const platform = process.platform
  const xdgConfig = process.env.XDG_CONFIG_HOME || path.join(home, ".config")
  const xdgData = process.env.XDG_DATA_HOME || path.join(home, ".local", "share")
  const files = new Map()
  const add = (file, kind, software) => {
    if (file && !files.has(file)) files.set(file, { file, kind, software })
  }
  const clientDirs = []
  if (platform === "win32") {
    const appData = process.env.APPDATA || path.join(home, "AppData", "Roaming")
    clientDirs.push(path.join(appData, "io.github.clash-verge-rev.clash-verge-rev"))
    clientDirs.push(path.join(appData, "mihomo-party"))
    clientDirs.push(path.join(appData, "clash-nyanpasu"))
    clientDirs.push(path.join(appData, "sing-box"))
  } else if (platform === "darwin") {
    clientDirs.push(path.join(home, "Library", "Application Support", "io.github.clash-verge-rev.clash-verge-rev"))
    clientDirs.push(path.join(home, "Library", "Application Support", "sing-box"))
  } else {
    clientDirs.push(path.join(xdgData, "io.github.clash-verge-rev.clash-verge-rev"))
    clientDirs.push(path.join(xdgConfig, "sing-box"))
  }
  for (const dir of clientDirs) {
    const software = dir.includes("clash-verge") ? "Clash Verge" : dir.includes("mihomo-party") ? "Mihomo Party" : dir.includes("clash-nyanpasu") ? "Clash Nyanpasu" : dir.includes("sing-box") ? "sing-box" : "Proxy"
    add(path.join(dir, "config.yaml"), "clash", software)
    add(path.join(dir, "verge.yaml"), "verge", software)
    add(path.join(dir, "config.json"), "json", software)
  }
  for (const dir of [path.join(xdgConfig, "clash"), path.join(xdgConfig, "mihomo"), "/etc/clash", "/etc/mihomo"]) {
    add(path.join(dir, "config.yaml"), "clash", dir.includes("mihomo") ? "Mihomo" : "Clash")
  }
  add(path.join(xdgConfig, "sing-box", "config.json"), "json", "sing-box")
  add("/etc/sing-box/config.json", "json", "sing-box")
  return [...files.values()]
}

function Strip_Quotes(value) {
  return String(value || "").trim().replace(/^['"]|['"]$/g, "")
}

function Parse_Gsettings_Port(value) {
  const match = String(value || "").match(/(\d+)/)
  return match ? Number(match[1]) : 0
}

function Format_Host_For_Endpoint(host) {
  const text = Strip_Quotes(host)
  if (!text) return ""
  return text.includes(":") && !text.startsWith("[") ? `[${text}]` : text
}

function Pac_ShExp_Match(text, pattern) {
  const escaped = String(pattern)
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".")
  try {
    return new RegExp(`^${escaped}$`).test(String(text))
  } catch {
    return false
  }
}

function Evaluate_Pac_Result(code, host) {
  const source = String(code || "")
  if (!source) return null
  const sandbox = {
    shExpMatch: Pac_ShExp_Match,
    dnsDomainIs: (target, domain) => String(target).toLowerCase().endsWith(String(domain).toLowerCase()),
    isPlainHostName: (target) => !String(target).includes("."),
    localHostOrDomainIs: (target, hostdom) => String(target) === String(hostdom) || String(hostdom).startsWith(`${String(target)}.`),
    isInNet: () => false,
    dnsResolve: () => null,
    myIpAddress: () => "127.0.0.1",
    dnsDomainLevels: (target) => String(target).split(".").length - 1,
    weekdayRange: () => true,
    dateRange: () => true,
    timeRange: () => true,
    alert: () => {}
  }
  try {
    const script = new vm.Script(`${source}\n;typeof FindProxyForURL === "function" ? FindProxyForURL(${JSON.stringify(`https://${host}/`)}, ${JSON.stringify(host)}) : null;`)
    const result = script.runInNewContext(sandbox, { timeout: 200 })
    if (typeof result === "string" && result.trim()) return result.trim()
  } catch {}
  const fallback = source.match(/(?:PROXY|HTTPS?|SOCKS5?|SOCKS4)\s+[a-zA-Z0-9.\-\[\]]+:\d+/i)
  return fallback ? fallback[0] : null
}

function Parse_Pac_Result(resultText) {
  const entries = []
  for (const part of String(resultText || "").split(";")) {
    const match = part.trim().match(/^(PROXY|HTTPS?|SOCKS5?|SOCKS4)\s+(\S+)/i)
    if (!match) continue
    const scheme = /^SOCKS/i.test(match[1]) ? "socks5" : /^HTTPS/i.test(match[1]) ? "https" : "http"
    entries.push(...Parse_Proxy_Endpoint(match[2], scheme))
  }
  return entries
}

export function Nyx(ctx = {}) {
  let insecureTlsWarned = false
  const allowInsecureTls = () => (ctx?.getMBT?.()?.MBTConfig?.NyxAllowInsecureTls ?? ctx?.MiaoPluginMBT?.MBTConfig?.NyxAllowInsecureTls ?? globalThis?.MiaoPluginMBT?.MBTConfig?.NyxAllowInsecureTls) === true
  class Nyx {
    static Proxy_Pro = Proxy_Software_Catalog.map((entry) => ({ ...entry }))

    static #CatalogReady = false

    static _EnsureCatalog() {
      if (this.#CatalogReady) return
      for (const entry of this.Proxy_Pro) entry._aliasSet = new Set(entry.aliases)
      this.#CatalogReady = true
    }

    static _MatchSoftware(procName) {
      this._EnsureCatalog()
      const normalized = Normalize_Proc_Name(procName)
      if (!normalized) return { matched: false, pattern: null, software: null, score: 0, level: null }
      for (const entry of this.Proxy_Pro) {
        if (entry._aliasSet.has(normalized)) {
          return { matched: true, pattern: entry.name, software: entry.software, score: 1, level: "primary" }
        }
      }
      for (const entry of this.Proxy_Pro) {
        for (const alias of entry.aliases) {
          if (alias.length < 8 || Math.abs(alias.length - normalized.length) > 1) continue
          if (Edit_Distance_Within(normalized, alias, 1)) {
            return { matched: true, pattern: entry.name, software: entry.software, score: 0.85, level: "fuzzy" }
          }
        }
      }
      return { matched: false, pattern: null, software: null, score: 0, level: null }
    }

    static fuzzyMatch(procName) {
      return this._MatchSoftware(procName)
    }

    static identify(procName) {
      return this._MatchSoftware(procName)
    }

    static async scan(agentGates = [], nativeIP = null, envData = null, options = {}) {
      if (options?.isDocker || options?.signal?.aborted) return []
      const candidates = await this._buildDiscoveryPool(agentGates, envData, options)
      if (candidates.size === 0) return []
      const timeoutMs = Number(options?.probeTimeoutMs) > 0 ? Number(options.probeTimeoutMs) : 700
      const results = (
        await Promise.all(
          Array.from(candidates.values()).map(async (candidate) => {
            if (options?.signal?.aborted) return null
            return this._evaluateCandidate(candidate, timeoutMs)
          })
        )
      ).filter(Boolean)
      if (results.length === 0) return []
      if (nativeIP) {
        const egressTimeout = Number(options?.egressTimeoutMs) > 0 ? Number(options.egressTimeoutMs) : 2500
        await this._AnnotateDirectMode(results, nativeIP, envData, egressTimeout)
      }
      results.sort((a, b) => {
        if (a.verified !== b.verified) return a.verified ? -1 : 1
        if (a.isDirectMode !== b.isDirectMode) return a.isDirectMode ? 1 : -1
        if (a.protocol === "socks5" && b.protocol !== "socks5") return -1
        if (b.protocol === "socks5" && a.protocol !== "socks5") return 1
        return b.score - a.score
      })
      return results
    }

    static async _buildDiscoveryPool(agentGates = [], envData = null, options = {}) {
      const pool = new Map()
      const add = (port, score, source, software = null) => {
        const value = Number(port)
        if (!Number.isInteger(value) || value <= 0 || value > 65535) return
        let entry = pool.get(value)
        if (!entry) {
          entry = { port: value, score: 0, sources: new Set(), software: null }
          pool.set(value, entry)
        }
        entry.score = Math.min(100, entry.score + score)
        entry.sources.add(source)
        if (software && !entry.software) entry.software = software
      }
      const addProxy = (proxy, score, source) => {
        if (!proxy) return
        const entries = Array.isArray(proxy.entries) && proxy.entries.length > 0 ? proxy.entries : proxy.host && proxy.port ? [proxy] : []
        for (const entry of entries) {
          if (!entry) continue
          if (!Is_Loopback_Host(entry.host || "127.0.0.1")) continue
          add(entry.port, score, source)
        }
      }
      const envProxy = Resolve_Env_Proxy(process.env)
      for (const entry of envProxy?.entries || []) {
        if (Is_Loopback_Host(entry.host)) add(entry.port, 95, "env_proxy")
      }
      if (envData?.network && Object.hasOwn(envData.network, "proxy")) {
        addProxy(envData.network.proxy, 95, "system_proxy")
      } else if (!options.skipSystemProxy) {
        try {
          const sys = await this.resolveSystemProxy({ env: process.env, platform: process.platform, signal: options.signal })
          addProxy(sys, 95, "system_proxy")
        } catch {}
      }
      if (!options.skipConfig) {
        try {
          const cfg = await this._CollectClientConfig()
          for (const item of cfg.ports) add(item.port, 85, "config", item.software)
        } catch {}
      }
      const hasAuthoritative = pool.size > 0
      if (!options.skipProcess && (!hasAuthoritative || options.scanProcess === true)) {
        try {
          const procs = await this._scanSystemProcesses()
          for (const item of procs.values()) add(item.port, 90, "os_process", item.software)
        } catch {}
      }
      const defaults = Array.isArray(agentGates) && agentGates.length > 0 ? agentGates : options.skipDefaultPorts ? [] : Common_Proxy_Ports
      for (const port of defaults) add(port, 40, "common_port")
      return pool
    }

    static async _evaluateCandidate(candidate, timeoutMs = 700) {
      const probe = await this._ProbeProtocol(candidate.port, timeoutMs)
      if (!probe) return null
      const protocol = probe.protocol
      const verified = probe.verified
      const labels = { socks5: "SOCKS5 代理", http: "HTTP 代理", mixed: "混合代理" }
      return {
        host: "127.0.0.1",
        port: candidate.port,
        protocol,
        protocols: probe.protocols,
        mixed: probe.mixed,
        software: candidate.software || null,
        source: [...candidate.sources].join("+"),
        verified,
        tunVerified: verified,
        authRequired: probe.authRequired,
        isDirectMode: false,
        score: Math.min(100, candidate.score + (verified ? 20 : 0) + (probe.mixed ? 10 : 0)),
        modeDesc: labels[probe.mixed ? "mixed" : protocol] || "代理"
      }
    }

    static async _ProbeProtocol(port, timeout = 700) {
      const [socks, http] = await Promise.all([this._ProbeSocks5(port, timeout), this._ProbeHTTP(port, timeout)])
      if (!socks && !http) return null
      const protocols = []
      if (socks) protocols.push("socks5")
      if (http) protocols.push("http")
      const verified = Boolean(socks?.verified || http?.verified)
      const authRequired = Boolean((socks?.authRequired || http?.authRequired) && !verified)
      const mixed = Boolean(socks && http)
      return { protocol: socks ? "socks5" : "http", protocols, mixed, verified, authRequired }
    }

    static _ProbeSocks5(port, timeout = 700) {
      return new Promise((resolve) => {
        const socket = new net.Socket()
        let settled = false
        let buffer = Buffer.alloc(0)
        let phase = 0
        let timer = null
        const finish = (res) => {
          if (settled) return
          settled = true
          if (timer) clearTimeout(timer)
          socket.destroy()
          resolve(res)
        }
        timer = setTimeout(() => finish(null), timeout)
        timer.unref?.()
        socket.on("connect", () => socket.write(Buffer.from([0x05, 0x02, 0x00, 0x02])))
        socket.on("data", (chunk) => {
          buffer = Buffer.concat([buffer, chunk])
          if (phase === 0) {
            if (buffer.length < 2) return
            if (buffer[0] !== 0x05) return finish(null)
            const method = buffer[1]
            if (method === 0x02 || method === 0xff) return finish({ matched: true, verified: false, authRequired: true, reply: method })
            if (method !== 0x00) return finish(null)
            buffer = buffer.subarray(2)
            phase = 1
            const host = Socks_Probe_Host
            const portBuf = Buffer.from([0x01, 0xbb])
            let request
            if (net.isIPv4(host)) {
              request = Buffer.concat([Buffer.from([0x05, 0x01, 0x00, 0x01]), Buffer.from(host.split(".").map(Number)), portBuf])
            } else {
              const hostBuf = Buffer.from(host)
              request = Buffer.concat([Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuf.length]), hostBuf, portBuf])
            }
            socket.write(request)
          }
          if (phase === 1 && buffer.length >= 2) {
            if (buffer[0] !== 0x05) return finish(null)
            return finish({ matched: true, verified: buffer[1] === 0x00, authRequired: false, reply: buffer[1] })
          }
          return undefined
        })
        socket.on("error", () => finish(null))
        socket.on("timeout", () => finish(null))
        socket.on("close", () => finish(null))
        socket.connect(port, "127.0.0.1")
      })
    }

    static _ProbeHTTP(port, timeout = 700) {
      return new Promise((resolve) => {
        const socket = new net.Socket()
        let settled = false
        let buffer = ""
        let timer = null
        const finish = (res) => {
          if (settled) return
          settled = true
          if (timer) clearTimeout(timer)
          socket.destroy()
          resolve(res)
        }
        timer = setTimeout(() => finish(null), timeout)
        timer.unref?.()
        socket.on("connect", () => {
          socket.write(`CONNECT ${Proxy_Probe_Host}:443 HTTP/1.1\r\nHost: ${Proxy_Probe_Host}:443\r\nProxy-Connection: keep-alive\r\n\r\n`)
        })
        socket.on("data", (chunk) => {
          buffer += chunk.toString("latin1")
          if (buffer.length > 8192) return finish(null)
          const lineEnd = buffer.indexOf("\r\n")
          if (lineEnd === -1) return
          const statusMatch = buffer.slice(0, lineEnd).match(/^HTTP\/1\.[01]\s+(\d{3})\b/i)
          if (!statusMatch) return finish(null)
          const status = Number(statusMatch[1])
          if (status >= 200 && status < 300) return finish({ matched: true, verified: true, authRequired: false, status })
          if (status === 407) return finish({ matched: true, verified: false, authRequired: true, status })
          if ([403, 502, 503].includes(status)) {
            const headerEnd = buffer.indexOf("\r\n\r\n")
            if (headerEnd < 0 && buffer.length < 4096) return
            const headerText = headerEnd >= 0 ? buffer.slice(0, headerEnd) : buffer
            if (/(?:^|\r\n)(?:proxy-agent|proxy-connection|via)\s*:/i.test(headerText)) {
              return finish({ matched: true, verified: false, authRequired: false, status })
            }
            return finish(null)
          }
          return finish(null)
        })
        socket.on("error", () => finish(null))
        socket.on("timeout", () => finish(null))
        socket.on("close", () => finish(null))
        socket.connect(port, "127.0.0.1")
      })
    }

    static async _AnnotateDirectMode(results, nativeIP, envData, timeout = 2500) {
      const verified = results.filter((item) => item.verified)
      await Promise.all(
        verified.map(async (item) => {
          try {
            const check = await this._ProbeRealIP(item.port, item.protocol, nativeIP, timeout)
            if (!check) return
            let isDirect = check.isDirect
            const puppV4 = envData?.network?.browser?.v4?.ip
            if (isDirect && puppV4 && puppV4 !== nativeIP) isDirect = false
            if (!isDirect) return
            item.isDirectMode = true
            item.tunVerified = false
            item.verified = false
            item.modeDesc = "直连模式"
            item.egressIp = check.proxyIP
          } catch {}
        })
      )
    }

    static _decodeChunkedBody(raw) {
      let idx = 0
      const parts = []
      while (idx < raw.length) {
        const crlf = raw.indexOf("\r\n", idx)
        if (crlf === -1) break
        const sizeHex = raw.slice(idx, crlf).split(";")[0].trim()
        const size = parseInt(sizeHex, 16)
        if (!Number.isFinite(size) || size <= 0) break
        const start = crlf + 2
        parts.push(raw.slice(start, start + size))
        idx = start + size + 2
      }
      return parts.join("")
    }

    static _GetIPViaTunnel(proxyPort, protocol, service, timeout = 2500, signal = null) {
      return new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(new Error("探针已取消"))
        const socket = new net.Socket()
        let settled = false
        let phase = 0
        let buffer = Buffer.alloc(0)
        let tlsSocket = null
        let timer = null
        const cleanup = () => {
          if (timer) {
            clearTimeout(timer)
            timer = null
          }
          if (signal && onAbort) signal.removeEventListener("abort", onAbort)
          if (tlsSocket && !tlsSocket.destroyed) tlsSocket.destroy()
          if (!socket.destroyed) socket.destroy()
        }
        const finish = (val) => {
          if (settled) return
          settled = true
          cleanup()
          resolve(val)
        }
        const fail = (err) => {
          if (settled) return
          settled = true
          cleanup()
          reject(err)
        }
        const onAbort = () => fail(new Error("探针已取消"))
        if (signal) signal.addEventListener("abort", onAbort, { once: true })
        timer = setTimeout(() => fail(new Error("连接超时")), timeout)
        timer.unref?.()
        const startTunnel = () => {
          phase = 2
          socket.removeAllListeners("data")
          const insecureTls = allowInsecureTls()
          if (insecureTls && !insecureTlsWarned) {
            insecureTlsWarned = true
            ctx?.Hades?.W?.("TLS 证书校验已降级为跳过模式 (NyxAllowInsecureTls)")
          }
          tlsSocket = tls.connect({ socket, servername: service.host, rejectUnauthorized: !insecureTls }, () => {
            tlsSocket.write(`GET ${service.path} HTTP/1.1\r\nHost: ${service.host}\r\nUser-Agent: Mozilla/5.0\r\nConnection: close\r\n\r\n`)
          })
          tlsSocket.setTimeout(timeout)
          tlsSocket.on("timeout", () => fail(new Error("TLS 响应超时")))
          tlsSocket.on("error", fail)
          tlsSocket.on("close", () => fail(new Error("TLS 连接提前关闭")))
          const chunks = []
          tlsSocket.on("data", (chunk) => chunks.push(chunk))
          tlsSocket.on("end", () => {
            try {
              const response = Buffer.concat(chunks).toString()
              const sep = response.indexOf("\r\n\r\n")
              if (sep === -1) throw new Error("HTTP 响应格式不对")
              const headerText = response.slice(0, sep)
              let bodyText = response.slice(sep + 4)
              if (/transfer-encoding\s*:\s*chunked/i.test(headerText)) {
                const decoded = this._decodeChunkedBody(bodyText)
                if (decoded) bodyText = decoded
              }
              const jsonStart = bodyText.indexOf("{")
              const jsonEnd = bodyText.lastIndexOf("}")
              if (jsonStart !== -1 && jsonEnd >= jsonStart) bodyText = bodyText.slice(jsonStart, jsonEnd + 1)
              const body = JSON.parse(bodyText)
              const ip = body.ip || body.ipAddress || body.query
              if (ip) finish(ip)
              else fail(new Error("响应里没有 IP"))
            } catch (err) {
              fail(err)
            }
          })
        }
        socket.on("connect", () => {
          if (protocol === "socks5") socket.write(Buffer.from([0x05, 0x01, 0x00]))
          else socket.write(`CONNECT ${service.host}:443 HTTP/1.1\r\nHost: ${service.host}:443\r\nProxy-Connection: keep-alive\r\n\r\n`)
        })
        socket.on("data", (chunk) => {
          if (phase >= 2) return
          buffer = Buffer.concat([buffer, chunk])
          if (protocol === "socks5") {
            if (phase === 0) {
              if (buffer.length < 2) return
              if (buffer[0] !== 0x05 || buffer[1] !== 0x00) return fail(new Error("SOCKS5 认证失败"))
              buffer = buffer.subarray(2)
              phase = 1
              const hostBuf = Buffer.from(service.host)
              const request = Buffer.concat([Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuf.length]), hostBuf, Buffer.from([0x01, 0xbb])])
              socket.write(request)
            }
            if (phase === 1) {
              if (buffer.length < 2) return
              if (buffer[0] !== 0x05 || buffer[1] !== 0x00) return fail(new Error("SOCKS5 连接失败"))
              buffer = buffer.subarray(2)
              startTunnel()
            }
            return
          }
          if (phase === 0) {
            const text = buffer.toString("latin1")
            const headEnd = text.indexOf("\r\n\r\n")
            if (headEnd === -1) {
              if (buffer.length > 8192) fail(new Error("HTTP 响应格式不对"))
              return
            }
            const statusLine = text.slice(0, text.indexOf("\r\n"))
            if (!/^HTTP\/1\.[01]\s+2\d\d\b/i.test(statusLine)) return fail(new Error("代理拒绝建立隧道"))
            startTunnel()
          }
        })
        socket.on("error", fail)
        socket.on("timeout", () => fail(new Error("连接超时")))
        socket.on("close", () => {
          if (phase < 2) fail(new Error("连接关闭"))
        })
        socket.connect(proxyPort, "127.0.0.1")
      })
    }

    static async _ProbeRealIP(port, protocol, nativeIP, timeout = 2500) {
      const services = [
        { host: Ip_Check_Service_Hosts[0], path: "/?format=json" },
        { host: Ip_Check_Service_Hosts[1], path: "/json/" },
        { host: Ip_Check_Service_Hosts[2], path: "/api/json/" }
      ]
      const ctrl = new AbortController()
      const probes = services.map(async (service) => {
        const proxyIP = await this._GetIPViaTunnel(port, protocol, service, timeout, ctrl.signal)
        if (!proxyIP) throw new Error("未拿到代理出口 IP")
        return { proxyIP, nativeIP, isDirect: proxyIP === nativeIP, service: service.host, protocol }
      })
      try {
        return await Promise.any(probes)
      } catch {
        return null
      } finally {
        if (!ctrl.signal.aborted) ctrl.abort()
        await Promise.allSettled(probes)
      }
    }

    static async _scanSystemProcesses() {
      const found = new Map()
      const addPort = (port, software, processName) => {
        if (!Number.isInteger(port) || port <= 0 || port > 65535) return
        const existing = found.get(port)
        if (!existing) found.set(port, { port, software, process: processName })
        else if (!existing.software && software) existing.software = software
      }
      const platform = os.platform()
      if (platform === "win32") {
        try {
          const netstatOut = await this._execFile("netstat", ["-ano", "-p", "tcp"], 1500)
          const pidMap = new Map()
          for (const line of netstatOut.split(/\r?\n/)) {
            const parts = line.trim().split(/\s+/)
            if (parts.length < 5) continue
            const localAddr = parts[1] || ""
            const remoteAddr = parts[2] || ""
            const state = String(parts[3] || "").toUpperCase()
            const pid = parts[parts.length - 1] || ""
            if (!/^\d+$/.test(pid)) continue
            if (!(state === "LISTENING" || state === "监听" || /:(0|\*)$/.test(remoteAddr))) continue
            if (!(localAddr.startsWith("127.") || localAddr.startsWith("0.0.0.0:") || localAddr.startsWith("[::]") || localAddr.startsWith("[::1]"))) continue
            const port = parseInt(localAddr.slice(localAddr.lastIndexOf(":") + 1), 10)
            if (!Number.isInteger(port) || port <= 0) continue
            let set = pidMap.get(pid)
            if (!set) {
              set = new Set()
              pidMap.set(pid, set)
            }
            set.add(port)
          }
          if (pidMap.size === 0) return found
          const psOut = await this._execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", 'Get-Process | ForEach-Object { "$($_.Id),$($_.ProcessName)" }'], 1500).catch(() => "")
          const listed = /^\d+,/m.test(psOut)
          for (const line of psOut.split(/\r?\n/)) {
            const match = line.trim().match(/^(\d+),(.+)$/)
            if (!match || !pidMap.has(match[1])) continue
            const procName = match[2].trim()
            const hit = this._MatchSoftware(procName)
            if (!hit.matched) continue
            for (const port of pidMap.get(match[1])) addPort(port, hit.software, procName)
          }
          if (!listed) {
            const taskOut = await this._execFile("tasklist", ["/FO", "CSV", "/NH"], 2000).catch(() => "")
            for (const line of taskOut.split(/\r?\n/)) {
              const match = line.match(/^"([^"]+)","(\d+)"/)
              if (!match || !pidMap.has(match[2])) continue
              const procName = match[1]
              const hit = this._MatchSoftware(procName)
              if (!hit.matched) continue
              for (const port of pidMap.get(match[2])) addPort(port, hit.software, procName)
            }
          }
        } catch {}
        return found
      }
      if (platform === "linux") {
        try {
          const inodes = new Map()
          const readTcp = async (file) => {
            try {
              const content = await fsPromises.readFile(file, "utf8")
              for (const line of content.split("\n").slice(1)) {
                const parts = line.trim().split(/\s+/)
                if (parts.length < 10 || parts[3] !== "0A") continue
                const port = parseInt(parts[1]?.split(":")[1], 16)
                const inode = parts[9]
                if (!Number.isFinite(port) || !inode) continue
                let set = inodes.get(inode)
                if (!set) {
                  set = new Set()
                  inodes.set(inode, set)
                }
                set.add(port)
              }
            } catch {}
          }
          await Promise.all([readTcp("/proc/net/tcp"), readTcp("/proc/net/tcp6")])
          if (inodes.size === 0) return found
          const pids = await fsPromises.readdir("/proc")
          let loopCount = 0
          for (const pid of pids) {
            if (!/^\d+$/.test(pid)) continue
            if (++loopCount % 50 === 0) await new Promise((r) => setImmediate(r))
            try {
              const dir = `/proc/${pid}`
              const comm = (await fsPromises.readFile(`${dir}/comm`, "utf8")).trim()
              let procName = comm
              let hit = this._MatchSoftware(procName)
              if (!hit.matched && comm.length >= 15) {
                try {
                  const cmdline = await fsPromises.readFile(`${dir}/cmdline`, "utf8")
                  const first = cmdline.split("\0").find(Boolean)
                  if (first) {
                    procName = path.basename(first)
                    hit = this._MatchSoftware(procName)
                  }
                } catch {}
              }
              if (!hit.matched) continue
              const fdDir = `${dir}/fd`
              let fds = []
              try {
                fds = await fsPromises.readdir(fdDir)
              } catch {
                continue
              }
              for (const fd of fds) {
                try {
                  const link = await fsPromises.readlink(path.join(fdDir, fd))
                  const match = link.match(/socket:\[(\d+)\]/)
                  if (match && inodes.has(match[1])) {
                    for (const port of inodes.get(match[1])) addPort(port, hit.software, procName)
                  }
                } catch {}
              }
            } catch {}
          }
        } catch {}
        return found
      }
      if (platform === "darwin") {
        try {
          const [lsofOut, psOut] = await Promise.all([
            this._execFile("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-Fpcn"], 2000),
            this._execFile("ps", ["-ax", "-o", "pid=,comm="], 1500)
          ])
          const psNames = new Map()
          for (const line of psOut.split(/\r?\n/)) {
            const match = line.trim().match(/^(\d+)\s+(.+)$/)
            if (match) psNames.set(match[1], path.basename(match[2].trim()))
          }
          const pidMap = new Map()
          const lsofNames = new Map()
          let currentPid = null
          for (const line of lsofOut.split(/\r?\n/)) {
            if (line.startsWith("p")) currentPid = line.slice(1).trim()
            else if (line.startsWith("c") && currentPid) lsofNames.set(currentPid, line.slice(1).trim())
            else if (line.startsWith("n") && currentPid) {
              const address = line.slice(1).trim()
              const portMatch = address.match(/:(\d+)$/)
              if (!portMatch) continue
              const host = address.slice(0, -portMatch[0].length)
              if (!(host === "*" || host === "::1" || host === "::" || host === "localhost" || host.startsWith("127.") || host.startsWith("[::"))) continue
              let set = pidMap.get(currentPid)
              if (!set) {
                set = new Set()
                pidMap.set(currentPid, set)
              }
              set.add(Number(portMatch[1]))
            }
          }
          for (const [pid, ports] of pidMap) {
            const procName = psNames.get(pid) || lsofNames.get(pid) || ""
            const hit = this._MatchSoftware(procName)
            if (!hit.matched) continue
            for (const port of ports) addPort(port, hit.software, procName)
          }
        } catch {}
      }
      return found
    }

    static async _CollectClientConfig() {
      const ports = new Map()
      let tunEnabled = false
      for (const item of Build_Config_Files()) {
        let text = ""
        try {
          text = await fsPromises.readFile(item.file, "utf8")
        } catch {
          continue
        }
        if (!text) continue
        let parsed = { ports: [], tunEnabled: false }
        if (item.kind === "clash") parsed = Parse_Clash_Config_Text(text)
        else if (item.kind === "verge") parsed = Parse_Verge_Config_Text(text)
        else if (item.kind === "json") parsed = Parse_Json_Config_Text(text)
        if (parsed.tunEnabled) tunEnabled = true
        for (const port of parsed.ports) {
          if (!ports.has(port)) ports.set(port, item.software || "Proxy")
        }
      }
      return {
        ports: [...ports.entries()].map(([port, software]) => ({ port, software })),
        tunEnabled
      }
    }

    static async detectTunnel(options = {}) {
      const interfaces = options.interfaces ?? os.networkInterfaces()
      const skipConfig = options.skipConfig === true
      let configured = false
      if (!skipConfig) {
        try {
          configured = (await this._CollectClientConfig()).tunEnabled
        } catch {}
      }
      let interfaceName = null
      let interfaceIp = null
      for (const [name, addrs] of Object.entries(interfaces || {})) {
        if (!Tun_Interface_Name_Pat.test(name)) continue
        const ipv4 = (addrs || []).find((addr) => {
          if (!addr || addr.internal) return false
          const family = addr.family === "IPv4" || addr.family === 4
          return family && !String(addr.address || "").startsWith("169.254.")
        })
        if (!ipv4) continue
        interfaceName = name
        interfaceIp = ipv4.address
        break
      }
      let fakeIp = interfaceIp ? Is_Fake_Ip_Address(interfaceIp) : false
      let lookupIp = null
      const lookup = options.lookup ?? dnsPromises.lookup
      try {
        let timer = null
        const answer = await Promise.race([
          lookup(Proxy_Probe_Host),
          new Promise((resolve) => {
            timer = setTimeout(() => resolve(null), 350)
            timer.unref?.()
          })
        ])
        if (timer) clearTimeout(timer)
        const address = typeof answer === "string" ? answer : answer?.address
        if (address && net.isIPv4(address)) {
          lookupIp = address
          if (Is_Fake_Ip_Address(address)) fakeIp = true
          if (interfaceIp && address !== interfaceIp && address.split(".").slice(0, 3).join(".") === interfaceIp.split(".").slice(0, 3).join(".")) fakeIp = true
        }
      } catch {}
      const active = Boolean(interfaceName || fakeIp)
      return {
        active,
        interface: interfaceName,
        address: interfaceIp,
        fakeIp,
        lookupIp,
        configured,
        source: interfaceName ? "interface" : fakeIp ? "fake_ip" : null
      }
    }

    static async _ResolvePac(pacUrl, noProxy = "", options = {}) {
      const { request = null, timeoutMs = 1200, signal = null } = options
      let code = ""
      if (/^file:/i.test(pacUrl)) {
        try {
          code = await fsPromises.readFile(new URL(pacUrl), "utf8")
        } catch {
          return null
        }
      } else if (/^https?:/i.test(pacUrl)) {
        if (signal?.aborted) return null
        if (typeof request === "function") {
          try {
            const res = await request(pacUrl, { timeout: timeoutMs, allowPrivate: true, skipRoute: true, skipSense: true, retries: 0, signal })
            if (res?.success && res.body) code = res.body
          } catch {}
        }
        if (!code) {
          let timer = null
          try {
            const ctrl = new AbortController()
            timer = setTimeout(() => ctrl.abort(), timeoutMs)
            const res = await fetch(pacUrl, { signal: ctrl.signal, redirect: "follow" })
            if (res.ok) code = await res.text()
          } catch {} finally {
            if (timer) clearTimeout(timer)
          }
        }
      }
      if (!code) return null
      for (const host of [Proxy_Probe_Host, Ip_Check_Service_Hosts[0], Ip_Check_Service_Hosts[1]]) {
        const evaluated = Evaluate_Pac_Result(code, host)
        if (!evaluated) continue
        const entries = Parse_Pac_Result(evaluated)
        if (!entries.length) continue
        const result = Build_Proxy_Result(entries, "pac", evaluated, noProxy)
        if (result) return result
      }
      return null
    }

    static async resolveSystemProxy(options = {}) {
      const { env = process.env, platform = process.platform, request = null, timeoutMs = 1200, signal = null } = options
      if (signal?.aborted) return null
      const envResult = Resolve_Env_Proxy(env)
      if (envResult) return envResult
      const envNoProxy = String(env?.NO_PROXY ?? env?.no_proxy ?? "").trim()
      const runTool = (cmd, args, ms = 1500) => this._execFile(cmd, args, ms).catch(() => "")
      if (platform === "win32") {
        const regOut = await runTool("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings"])
        let enabled = false
        const enableMatch = regOut.match(/ProxyEnable\s+REG_DWORD\s+0x([0-9a-f]+)/i)
        if (enableMatch) enabled = parseInt(enableMatch[1], 16) !== 0
        const overrideMatch = regOut.match(/ProxyOverride\s+REG_SZ\s+([^\r\n]+)/i)
        const osNoProxy = overrideMatch ? overrideMatch[1].trim() : ""
        const noProxy = Join_No_Proxy(envNoProxy, osNoProxy)
        const serverMatch = regOut.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i)
        if (enabled && serverMatch) {
          const value = serverMatch[1].trim()
          const result = Build_Proxy_Result(Parse_Proxy_String(value), "winreg", value, noProxy)
          if (result) return result
        }
        const pacMatch = regOut.match(/AutoConfigURL\s+REG_SZ\s+([^\r\n]+)/i)
        if (pacMatch) {
          const pacResult = await this._ResolvePac(pacMatch[1].trim(), noProxy, { request, timeoutMs, signal })
          if (pacResult) return pacResult
        }
        const winhttpOut = await runTool("netsh", ["winhttp", "show", "proxy"], 1500)
        for (const line of winhttpOut.split(/\r?\n/)) {
          if (/bypass|绕过|例外|direct access|直接访问|直接存取|no proxy/i.test(line)) continue
          const match = line.match(/(?:^|[\s:=：])((?:\[[0-9a-f:]+\]|[a-zA-Z0-9.-]+):\d{1,5})\s*$/i)
          if (!match) continue
          const entries = Parse_Proxy_String(match[1])
          if (!entries.length) continue
          const result = Build_Proxy_Result(entries, "winhttp", match[1].trim(), noProxy)
          if (result) return result
        }
        return null
      }
      if (platform === "darwin") {
        const out = await runTool("scutil", ["--proxy"], 1500)
        const map = {}
        for (const line of out.split(/\r?\n/)) {
          const match = line.match(/^\s*([A-Za-z0-9_]+)\s*:\s*(.*?)\s*$/)
          if (match) map[match[1]] = match[2]
        }
        const entries = []
        if (map.HTTPEnable === "1" && map.HTTPProxy && map.HTTPPort) entries.push(...Parse_Proxy_Endpoint(`${map.HTTPProxy}:${map.HTTPPort}`, "http"))
        if (map.HTTPSEnable === "1" && map.HTTPSProxy && map.HTTPSPort) entries.push(...Parse_Proxy_Endpoint(`${map.HTTPSProxy}:${map.HTTPSPort}`, "https"))
        if (map.SOCKSEnable === "1" && map.SOCKSProxy && map.SOCKSPort) entries.push(...Parse_Proxy_Endpoint(`${map.SOCKSProxy}:${map.SOCKSPort}`, "socks5"))
        const exceptions = []
        let inExceptions = false
        for (const line of out.split(/\r?\n/)) {
          if (/ExceptionsList\s*:\s*<array>\s*\{/.test(line)) {
            inExceptions = true
            continue
          }
          if (!inExceptions) continue
          if (/^\s*\}\s*$/.test(line)) {
            inExceptions = false
            continue
          }
          const item = line.match(/^\s*\d+\s*:\s*(.+?)\s*$/)
          if (item) exceptions.push(item[1])
        }
        const noProxy = Join_No_Proxy(envNoProxy, exceptions.join(","))
        const result = Build_Proxy_Result(entries, "darwin", entries.map((entry) => entry.raw).join(";"), noProxy)
        if (result) return result
        if (map.ProxyAutoConfigEnable === "1" && map.ProxyAutoConfigURLString) {
          return this._ResolvePac(map.ProxyAutoConfigURLString, noProxy, { request, timeoutMs, signal })
        }
        return null
      }
      if (platform === "linux") {
        const parseEnvText = (text, nullSep = false) => {
          const list = nullSep ? text.split("\0") : text.split(/\r?\n/)
          let entries = []
          let raw = null
          let parsedNoProxy = ""
          for (const line of list) {
            const trimmed = String(line || "").trim().replace(/^export\s+/i, "")
            if (!trimmed || trimmed.startsWith("#")) continue
            const idx = trimmed.indexOf("=")
            if (idx <= 0) continue
            const key = trimmed.slice(0, idx).trim().toLowerCase()
            const val = trimmed.slice(idx + 1).trim().replace(/^["']+|["']+$/g, "")
            if (!val) continue
            if (key === "no_proxy") {
              parsedNoProxy = Join_No_Proxy(parsedNoProxy, val)
              continue
            }
            if (!["http_proxy", "https_proxy", "all_proxy"].includes(key)) continue
            if (!raw) raw = val
            entries = entries.concat(Parse_Proxy_String(val))
          }
          return { entries, raw, noProxy: parsedNoProxy }
        }
        let entries = []
        let raw = null
        let fileNoProxy = ""
        for (const file of [
          { path: "/etc/environment", nullSep: false },
          { path: "/etc/profile", nullSep: false },
          { path: "/proc/1/environ", nullSep: true }
        ]) {
          try {
            const content = await fsPromises.readFile(file.path, "utf8")
            if (!content) continue
            const parsed = parseEnvText(content, file.nullSep)
            if (parsed.noProxy) fileNoProxy = Join_No_Proxy(fileNoProxy, parsed.noProxy)
            if (parsed.entries.length > 0) {
              entries = entries.concat(parsed.entries)
              if (!raw && parsed.raw) raw = parsed.raw
            }
          } catch {}
        }
        const linuxResult = Build_Proxy_Result(entries, "linux", raw, Join_No_Proxy(envNoProxy, fileNoProxy))
        if (linuxResult) return linuxResult
        const gsettings = (schema, key) => runTool("gsettings", ["get", schema, key], 1000)
        try {
          const mode = Strip_Quotes(await gsettings("org.gnome.system.proxy", "mode"))
          if (mode === "manual" || mode === "auto") {
            const ignoreRaw = await gsettings("org.gnome.system.proxy", "ignore-hosts")
            const ignored = []
            const ignoreMatch = String(ignoreRaw || "").matchAll(/['"]([^'"]*)['"]/g)
            for (const item of ignoreMatch) ignored.push(item[1])
            const noProxy = Join_No_Proxy(envNoProxy, ignored.join(","))
            if (mode === "auto") {
              const autoUrl = Strip_Quotes(await gsettings("org.gnome.system.proxy", "autoconfig-url"))
              if (autoUrl) {
                const pacResult = await this._ResolvePac(autoUrl, noProxy, { request, timeoutMs, signal })
                if (pacResult) return pacResult
              }
            }
            if (mode === "manual") {
              const [httpHostRaw, httpPortRaw, httpsHostRaw, httpsPortRaw, socksHostRaw, socksPortRaw] = await Promise.all([
                gsettings("org.gnome.system.proxy.http", "host"),
                gsettings("org.gnome.system.proxy.http", "port"),
                gsettings("org.gnome.system.proxy.https", "host"),
                gsettings("org.gnome.system.proxy.https", "port"),
                gsettings("org.gnome.system.proxy.socks", "host"),
                gsettings("org.gnome.system.proxy.socks", "port")
              ])
              const gnomeEntries = []
              const addGnome = (hostRaw, portRaw, scheme) => {
                const host = Format_Host_For_Endpoint(hostRaw)
                const port = Parse_Gsettings_Port(portRaw)
                if (host && port) gnomeEntries.push(...Parse_Proxy_Endpoint(`${host}:${port}`, scheme))
              }
              addGnome(httpHostRaw, httpPortRaw, "http")
              addGnome(httpsHostRaw, httpsPortRaw, "https")
              addGnome(socksHostRaw, socksPortRaw, "socks5")
              const gnomeResult = Build_Proxy_Result(gnomeEntries, "gnome", null, noProxy)
              if (gnomeResult) return gnomeResult
            }
          }
        } catch {}
        try {
          const rc = await fsPromises.readFile(path.join(os.homedir(), ".config", "kioslaverc"), "utf8")
          let inSection = false
          const kv = {}
          for (const rawLine of rc.split(/\r?\n/)) {
            const line = rawLine.trim()
            if (line.startsWith("[")) {
              inSection = /^\[Proxy Settings\]$/i.test(line)
              continue
            }
            if (!inSection) continue
            const idx = line.indexOf("=")
            if (idx > 0) kv[line.slice(0, idx).trim()] = line.slice(idx + 1).trim()
          }
          if (kv.ProxyType === "1") {
            const parseKde = (value) => {
              const text = String(value || "").trim()
              if (!text) return []
              const spaced = text.match(/^([a-z][a-z0-9+.-]*:\/\/\S+?)[\s,]+(\d+)$/i)
              if (spaced) return Parse_Proxy_Endpoint(`${spaced[1]}:${spaced[2]}`, "http")
              if (text.includes("://")) return Parse_Proxy_Endpoint(text, "http")
              const pair = text.match(/^(\S+)[\s:]+(\d+)$/)
              return pair ? Parse_Proxy_Endpoint(`${pair[1]}:${pair[2]}`, "http") : []
            }
            const kdeEntries = [...parseKde(kv.httpProxy), ...parseKde(kv.httpsProxy), ...parseKde(kv.socksProxy)]
            const kdeResult = Build_Proxy_Result(kdeEntries, "kde", kv.httpProxy || kv.socksProxy || null, Join_No_Proxy(envNoProxy, kv.NoProxyFor || ""))
            if (kdeResult) return kdeResult
          }
        } catch {}
        return null
      }
      return null
    }

    static _execFile(cmd, args, timeoutMs = 1500) {
      return new Promise((resolve, reject) => {
        let settled = false
        let cp = null
        let timer = null
        const done = (err, res) => {
          if (settled) return
          settled = true
          if (timer) clearTimeout(timer)
          if (err) reject(err)
          else resolve(res)
        }
        try {
          cp = spawn(cmd, args, { windowsHide: true })
        } catch (err) {
          return done(err)
        }
        let out = ""
        timer = setTimeout(() => {
          try {
            cp.kill()
          } catch {}
          done(null, out)
        }, timeoutMs)
        timer.unref?.()
        cp.stdout?.on("data", (d) => (out += d))
        cp.on("close", () => done(null, out))
        cp.on("error", (err) => done(err))
      })
    }
  }

  return Nyx
}

export default { Nyx };
