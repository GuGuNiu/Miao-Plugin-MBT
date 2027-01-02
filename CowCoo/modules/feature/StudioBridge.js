import os from "node:os"
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"

const Calypso_Key_Bytes = Buffer.from("CwClp#7vN4qR9!xM2zL8pT", "utf8")
const Calypso_Magic_Mask = 0xa7
const Calypso_Mix_Seed = 0x6d2b79f5

function Next_Word(stateRef) {
  let word = stateRef.value >>> 0
  word ^= word << 13
  word ^= word >>> 17
  word ^= word << 5
  stateRef.value = (word >>> 0) || 1
  return stateRef.value
}

function Init_State(seedByte, length) {
  const mixed = (((seedByte + 1) * 0x9e3779b1) ^ (length * 0x85ebca6b) ^ Calypso_Mix_Seed) >>> 0
  return { value: mixed || 1 }
}

function Build_Mask_And_Perm(length, seedByte) {
  const stateRef = Init_State(seedByte, length)
  const keyLen = Calypso_Key_Bytes.length
  const masks = new Uint8Array(length)
  for (let i = 0; i < length; i++) {
    const step = Next_Word(stateRef) & 0xff
    masks[i] = (step ^ Calypso_Key_Bytes[(i + seedByte) % keyLen]) & 0xff
  }
  const perm = new Int32Array(length)
  for (let i = 0; i < length; i++) perm[i] = i
  for (let i = length - 1; i > 0; i--) {
    const j = Next_Word(stateRef) % (i + 1)
    const swap = perm[i]
    perm[i] = perm[j]
    perm[j] = swap
  }
  return { masks, perm }
}

function Unseal_Text(sealed) {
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
  if (raw[1] !== ((seedByte ^ Calypso_Magic_Mask) & 0xff)) return ""
  const len = raw.length - 2
  if (len === 0) return ""
  const { masks, perm } = Build_Mask_And_Perm(len, seedByte)
  const plain = Buffer.allocUnsafe(len)
  for (let i = 0; i < len; i++) {
    const byteVal = raw[2 + perm[i]]
    const rot = ((i + seedByte) % 7) + 1
    const unrot = ((byteVal >>> rot) | (byteVal << (8 - rot))) & 0xff
    plain[i] = unrot ^ masks[i]
  }
  return plain.toString("utf8")
}

const Level_Map = {
  TRAC: "trace",
  DEBU: "debug",
  INFO: "info",
  WARN: "warn",
  MARK: "mark",
  ERRO: "error",
  FATA: "fatal",
}

const Prefix_Reg =
  /^(?:\x1b\[[0-9;]*m)*\[(\d{2}:\d{2}:\d{2}\.\d{3})\](?:\x1b\[[0-9;]*m)*\[(TRAC|DEBU|INFO|WARN|MARK|ERRO|FATA)\](?:\x1b\[[0-9;]*m)* ?/

const Send_Msg_Reg = /^发送(?![^：]*失败)[^：]*消息：/
const QQ_Adapter_Set = new Set(["OneBotv11", "OPQBot", "Milky"])

const Log_Queue = []
const Log_Ring = []
const Msg_Queue = []
const Msg_Ring = []
const Client_Set = new Set()
let flushPending = false
let msgFlushPending = false

const safe = fn => {
  try {
    return fn()
  } catch {
    return undefined
  }
}

const Cow_Identity = "CowStudio"
const Cow_Nickname = "CowStudio 控制台"
const Stdin_Whitelist = [
  /^#咕咕牛(登录|重启Studio|停止Studio|重启工作站|停止工作站|重置鉴权|状态|更新|重启)$/,
  /^#(下载|更新|重置)咕咕牛$/,
  /^#咕咕牛(设置|进阶设置|面板)$/,
  /^#咕咕牛(封禁|解禁)\s*\S+$/,
  /^#咕咕牛(启用|禁用)$/,
  /^#咕咕牛(?:解算|解码)统计$/,
  /^#咕咕牛设置(开启|关闭|[0-9]+)$/,
  /^#咕咕牛设置(ai|彩蛋|横屏|净化等级|渲染精度|SR18|原图拦截|官方立绘|图源|图库|接管更新|解算器|解码器|视频解析(?:总开关|B站|快手|抖音)?|(?:B站|快手|抖音)(?:视频)?解析)(开启|关闭|[0-9]+(?:\+[0-9]+)?)$/,
]
const Stdin_Denied_Notice = "CowStudio 控制台只认咕咕牛的管理命令，这条不在其中"

const tokenMatches = supplied => {
  const expected = process.env.COWSTUDIO_BRIDGE_TOKEN ?? ""
  if (!expected || typeof supplied !== "string" || !supplied) return false
  const a = crypto.createHash("sha256").update(supplied).digest()
  const b = crypto.createHash("sha256").update(expected).digest()
  return crypto.timingSafeEqual(a, b)
}

const tokenFromHeaders = req => {
  const direct = req?.headers?.["x-cowstudio-token"]
  if (typeof direct === "string" && direct.trim()) return direct.trim()
  const authHeader = req?.headers?.authorization
  if (typeof authHeader === "string") {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim())
    if (match?.[1]) return match[1].trim()
  }
  const wsProto = req?.headers?.["sec-websocket-protocol"]
  if (typeof wsProto === "string" && wsProto.trim()) {
    for (const part of wsProto.split(",")) {
      const candidate = part.trim()
      if (candidate && candidate !== "cowstudio") return candidate
    }
  }
  return null
}

let queryTokenWarned = false

const tokenFromUrl = req => {
  try {
    return new URL(req?.url ?? "ws://cowstudio", `ws://${req?.headers?.host ?? "cowstudio"}`).searchParams.get("token")
  } catch {
    return null
  }
}

const parseEntry = text => {
  const match = Prefix_Reg.exec(text)
  if (!match) return { t: Date.now(), level: "raw", text: text.replace(/\n+$/, "") }
  return {
    t: Date.now(),
    time: match[1],
    level: Level_Map[match[2]],
    text: text.slice(match[0].length).replace(/\n+$/, ""),
  }
}

const flush = () => {
  flushPending = false
  if (!Log_Queue.length) return
  const overflow = Log_Queue.overflow || 0
  Log_Queue.overflow = 0
  const entries = []
  if (overflow)
    entries.push({ t: Date.now(), level: "warn", text: `CowStudio 桥接日志积压: 已丢弃 ${overflow} 条` })
  for (const text of Log_Queue.splice(0)) {
    const entry = parseEntry(text)
    if (entry.level === "raw") {
      const plain = entry.text.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").trim()
      if (!plain || plain === ">" || plain === "$" || plain === "#") continue
    }
    if (entry.text.length > 8000) entry.text = `${entry.text.slice(0, 8000)}…`
    entries.push(entry)
  }
  if (!entries.length) return
  Log_Ring.push(...entries)
  if (Log_Ring.length > 300) Log_Ring.splice(0, Log_Ring.length - 300)
  if (Client_Set.size) {
    const data = JSON.stringify({ type: "log", entries })
    for (const conn of Client_Set) safe(() => conn.send(data))
  }
}

const enqueue = text => {
  if (Log_Queue.length >= 2000) {
    Log_Queue.splice(0, Log_Queue.length - 1500)
    Log_Queue.overflow = (Log_Queue.overflow || 0) + 500
  }
  Log_Queue.push(text)
  if (!flushPending) {
    flushPending = true
    const timer = setTimeout(flush, 50)
    timer.unref()
  }
}

const Patch_Mark = Symbol.for("Yz.CowCoo.MBT.StudioBridge.StreamPatch.v1")
const Restore_Mark = Symbol.for("Yz.CowCoo.MBT.StudioBridge.Restore.v1")
const Patched_Streams = []

for (const stream of [process.stdout, process.stderr]) {
  if (!stream || typeof stream.write !== "function") continue
  if (stream[Patch_Mark]) continue
  const original = stream.write.bind(stream)
  stream[Patch_Mark] = true
  Patched_Streams.push({ stream, original })
  stream.write = (chunk, ...rest) => {
    const text =
      typeof chunk === "string" ? chunk : Buffer.isBuffer(chunk) ? chunk.toString("utf8") : ""
    if (text) enqueue(text)
    return original(chunk, ...rest)
  }
}

const restoreStreams = () => {
  for (const item of Patched_Streams) {
    if (!item.stream || typeof item.original !== "function") continue
    if (!item.stream[Patch_Mark]) continue
    item.stream[Patch_Mark] = false
    item.stream.write = item.original
  }
  Patched_Streams.length = 0
}

globalThis[Restore_Mark] = restoreStreams

const Avatar_Url_Sealed = ["lTIR7YlDkTvjeLs", "lN-aAaZC46F7_cH", "PsuZeMxvr2J7A"]
const Avatar_Url_Prefix = Unseal_Text(Avatar_Url_Sealed)

const avatarOf = (adapterId, uid) =>
  QQ_Adapter_Set.has(adapterId) && /^\d{5,11}$/.test(uid) ? `${Avatar_Url_Prefix}${uid}&s=40` : undefined

const segsOf = data => {
  const segs = []
  const arr = Array.isArray(data.message) ? data.message : []
  for (const seg of arr.slice(0, 12)) {
    if (!seg || typeof seg.type !== "string") continue
    switch (seg.type) {
      case "text":
        if (String(seg.text ?? "").trim()) segs.push({ t: "text", x: String(seg.text).slice(0, 400) })
        break
      case "at":
        segs.push({ t: "at", x: String(seg.qq ?? "") })
        break
      case "image":
        segs.push({ t: "img", x: String(seg.url || ""), n: seg.file ? String(seg.file).slice(0, 60) : undefined })
        break
      case "face":
        segs.push({ t: "face", x: String(seg.id ?? "") })
        break
      case "reply":
      case "forward":
      case "record":
      case "video":
      case "json":
      case "xml":
        segs.push({ t: seg.type })
        break
      case "file":
        segs.push({ t: "file", n: seg.name ? String(seg.name).slice(0, 60) : undefined })
        break
      default:
        segs.push({ t: seg.type })
    }
  }
  if (!segs.length && typeof data.raw_message === "string" && data.raw_message.trim())
    segs.push({ t: "text", x: data.raw_message.slice(0, 400) })
  return segs
}

const flushMsgs = () => {
  msgFlushPending = false
  if (!Msg_Queue.length) return
  const msgs = Msg_Queue.splice(0)
  Msg_Ring.push(...msgs)
  if (Msg_Ring.length > 200) Msg_Ring.splice(0, Msg_Ring.length - 200)
  if (!Client_Set.size) return
  const data = JSON.stringify({ type: "msg", msgs })
  for (const conn of Client_Set) safe(() => conn.send(data))
}

const pushMsg = msg => {
  if (!msg) return
  Msg_Queue.push(msg)
  if (Msg_Queue.length > 500) Msg_Queue.splice(0, Msg_Queue.length - 400)
  if (!msgFlushPending) {
    msgFlushPending = true
    const timer = setTimeout(flushMsgs, 50)
    timer.unref()
  }
}

let logHost = null
try {
  const mod = await import("../../lib/util.js")
  if (mod?.default && typeof mod.default.makeLog === "function") logHost = mod.default
} catch {}
if (!logHost && typeof Bot?.makeLog === "function") logHost = Bot

if (logHost) {
  const originalMakeLog = logHost.makeLog
  logHost.makeLog = function (level, msg, id, force) {
    const result = originalMakeLog.call(logHost, level, msg, id, force)
    try {
      if (typeof msg === "string" && typeof id === "string" && Send_Msg_Reg.test(msg)) {
        const at = id.indexOf(" => ")
        if (at > 0) {
          const selfId = id.slice(0, at).trim()
          pushMsg({
            t: Date.now(),
            kind: "outgoing",
            dir: "out",
            selfId,
            target: id.slice(at + 4).trim(),
            adapter: safe(() => Bot[selfId]?.adapter?.id) || "",
            segs: [{ t: "text", x: msg.slice(msg.indexOf("：") + 1).slice(0, 300) }],
          })
        }
      }
    } catch {}
    return result
  }
}

try {
  Bot.on("message", data => {
    try {
      const adapterId = safe(() => data.bot?.adapter?.id) || ""
      const uid = String(data.user_id ?? "")
      const kind =
        data.message_type === "group" || data.message_type === "private" ? data.message_type : "unknown"
      pushMsg({
        t: Date.now(),
        kind,
        dir: "in",
        selfId: String(data.self_id ?? ""),
        adapter: adapterId,
        adapterName: safe(() => data.bot?.adapter?.name) || adapterId,
        userId: uid,
        userName: safe(() => (data.sender?.card || data.sender?.nickname) ?? "") || undefined,
        groupId: kind === "group" ? String(data.group_id ?? "") : undefined,
        groupName: kind === "group" ? safe(() => data.group_name) || undefined : undefined,
        avatar: avatarOf(adapterId, uid),
        segs: segsOf(data),
      })
    } catch {}
  })
  Bot.on("connect", data => {
    pushMsg({ t: Date.now(), kind: "system", dir: "in", text: "账户上线", selfId: String(data?.self_id ?? "") })
    broadcastSnapshot()
  })
  Bot.on("system", data => {
    if (data?.notice_type !== "offline") return
    pushMsg({ t: Date.now(), kind: "system", dir: "in", text: "账户掉线", selfId: String(data?.self_id ?? "") })
    broadcastSnapshot()
  })
} catch {}

const snapshot = () => {
  const accounts = []
  for (const uin of Bot.uin) {
    const bot = safe(() => Bot[uin])
    if (!bot) continue
    accounts.push({
      uin: String(uin),
      nickname: safe(() => bot.nickname),
      avatar: safe(() => bot.avatar),
      adapter: safe(() => (bot.adapter ? { id: bot.adapter.id, name: bot.adapter.name } : undefined)),
      version: safe(() => (bot.version ? { id: bot.version.id, name: bot.version.name } : undefined)),
      online: safe(() => (bot.ws ? bot.ws.readyState === 1 : true)) ?? true,
      startTime: safe(() => bot.stat?.start_time),
      friends: safe(() => bot.fl?.size),
      groups: safe(() => bot.gl?.size),
    })
  }
  const stdinEnabled = safe(() => typeof Bot.stdin?.adapter?.message === "function") === true
  if (stdinEnabled && !Bot.uin.includes("stdin"))
    accounts.unshift({
      uin: "stdin",
      nickname: "标准输入",
      adapter: { id: "stdin", name: "标准输入" },
      online: true,
      startTime: safe(() => Bot.stat?.start_time),
    })
  return {
    type: "snapshot",
    t: Date.now(),
    accounts,
    adapters: (Bot.adapter || []).map(a => ({ id: a.id, name: a.name, path: a.path })),
    stdin: { enabled: stdinEnabled },
    status: {
      online: safe(() => Bot.stat?.online),
      startTime: safe(() => Bot.stat?.start_time),
      uptime: process.uptime(),
      rss: process.memoryUsage().rss,
      node: process.version,
      pid: process.pid,
    },
  }
}

const broadcastSnapshot = () => {
  if (!Client_Set.size) return
  const data = JSON.stringify(snapshot())
  for (const conn of Client_Set) safe(() => conn.send(data))
}

const injectStdin = text => {
  if (typeof text !== "string" || !text.trim()) return
  const bot = safe(() => Bot["stdin"])
  if (!bot || typeof bot.adapter?.message !== "function") return
  if (!Stdin_Whitelist.some(re => re.test(text.trim()))) {
    safe(() => Bot.makeLog("warn", `${Stdin_Denied_Notice}: ${text.slice(0, 120)}`, Cow_Identity))
    return
  }
  const data = {
    bot,
    self_id: "stdin",
    user_id: Cow_Identity,
    post_type: "message",
    message_type: "private",
    sender: { user_id: Cow_Identity, nickname: Cow_Nickname },
    message: [{ type: "text", text }],
    raw_message: text,
  }
  safe(() => Bot.makeLog("info", `CowStudio 控制台: ${text}`, Cow_Identity))
  safe(() => Bot.em("message.private", data))
}

let lastRuntime = null
let lastCpu = process.cpuUsage()
let lastCpuAt = Date.now()
const runtimeTimer = setInterval(() => {
  if (!Client_Set.size) return
  try {
    const now = Date.now()
    const delta = process.cpuUsage(lastCpu)
    const dt = Math.max(1, now - lastCpuAt)
    lastCpu = process.cpuUsage()
    lastCpuAt = now
    const cores = os.cpus()?.length || 1
    const mem = process.memoryUsage()
    const cpuCore = ((delta.user + delta.system) / 1000 / dt) * 100
    lastRuntime = {
      t: now,
      cpu: Math.round((cpuCore / cores) * 10) / 10,
      cpuCore: Math.round(cpuCore * 10) / 10,
      sysMem: { total: os.totalmem(), free: os.freemem() },
      proc: {
        rss: mem.rss,
        heapUsed: mem.heapUsed,
        heapTotal: mem.heapTotal,
        external: mem.external,
        arrayBuffers: mem.arrayBuffers,
      },
      node: process.version,
      uptime: process.uptime(),
    }
    const data = JSON.stringify({ type: "runtime", stats: lastRuntime })
    for (const conn of Client_Set) safe(() => conn.send(data))
  } catch {}
}, 2000)
runtimeTimer.unref()

const wsRegistry = safe(() => Bot.wsf) ?? safe(() => globalThis.wsf) ?? null

if (wsRegistry && typeof wsRegistry === "object") {
  ;(wsRegistry["cowstudio"] ??= []).push((conn, req) => {
    const headerToken = safe(() => tokenFromHeaders(req))
    const queryToken = headerToken ? null : safe(() => tokenFromUrl(req))
    if (queryToken && !queryTokenWarned) {
      queryTokenWarned = true
      safe(() => Bot.makeLog?.("warn", "CowStudio 连接仍在使用 URL 参数携带令牌，建议改为请求头或子协议传递", Cow_Identity))
    }
    const supplied = headerToken ?? queryToken
    if (!tokenMatches(supplied)) {
      safe(() => Bot.makeLog?.("warn", "CowStudio 连接校验失败: 令牌对不上，已拒绝连接", Cow_Identity))
      safe(() => conn.close(4001, "unauthorized"))
      return
    }
    Client_Set.add(conn)
    safe(() => conn.send(JSON.stringify({ type: "log", entries: [...Log_Ring] })))
    safe(() => conn.send(JSON.stringify(snapshot())))
    if (lastRuntime) safe(() => conn.send(JSON.stringify({ type: "runtime", stats: lastRuntime })))
    if (Msg_Ring.length) safe(() => conn.send(JSON.stringify({ type: "msg", msgs: [...Msg_Ring] })))
    conn.on("message", data => {
      try {
        const msg = JSON.parse(String(data))
        if (msg.type === "stdin") injectStdin(msg.text)
      } catch {}
    })
    conn.on("close", () => Client_Set.delete(conn))
    conn.on("error", () => Client_Set.delete(conn))
  })
} else {
  Bot.makeLog?.("warn", "当前宿主没有 WebSocket 注册表，CowStudio 实时连接用不了", "CowStudio")
}

Bot.on?.("online", broadcastSnapshot)
const snapTimer = setInterval(broadcastSnapshot, 10000)
snapTimer.unref()
