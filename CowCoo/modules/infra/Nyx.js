import net from "node:net";
import tls from "node:tls";
import os from "node:os";
import path from "node:path";
import fsPromises from "node:fs/promises";
import { spawn } from "node:child_process";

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

export function Nyx(ctx = {}) {
  class Nyx {
    static Proxy_Pro = [
      ["clash", ["clashverge", "clashforwindows"], ["cfw", "clash-win64", "clash-linux", "clash-meta", "mihomo"], 0.75],
      ["v2ray", ["v2rayn", "v2ray-core"], ["v2rayn-core", "v2rayng"], 0.75],
      ["sing-box", ["singbox"], [], 0.8],
      ["naive", ["naiveproxy"], [], 0.8],
      ["hysteria", ["hysteria2"], [], 0.8],
      ["shadowsocks", ["shadowsocksr", "ss-local"], [], 0.75],
      ["trojan", ["trojan-go"], [], 0.8],
      ["nekoray", ["nekobox"], [], 0.8],
      ["tuic", [], [], 0.85],
      ["proxy", ["vpn"], [], 0.7]
    ].map(([name, aliases, secondary, threshold]) => {
      const _nor = (s) => s.toLowerCase().replace(/[\s\-_.]/g, "");
      return { name, aliases, secondary, threshold, _n: _nor(name), _a: aliases.map(_nor), _s: secondary.map(_nor) };
    });

    static #bigramsReady = false;

    static _bigramSet(s) {
      return new Set(Array.from({ length: s.length - 1 }, (_, i) => (s.charCodeAt(i) << 16) | s.charCodeAt(i + 1)));
    }

    static _ensureBigrams() {
      if (this.#bigramsReady) return;
      for (const e of this.Proxy_Pro) {
        e._bg = this._bigramSet(e._n);
        e._bgLen = e._n.length - 1;
      }
      this.#bigramsReady = true;
    }

    static _nor(str) {
      return str.toLowerCase().replace(/[\s\-_.]/g, "");
    }

    static _diceBigram(s1, entry, threshold) {
      const { _bg, _bgLen } = entry;
      const s1Len = s1.length;
      const s1BgTotal = s1Len - 1;
      if (s1BgTotal <= 0 || _bgLen <= 0) return s1 === entry._n ? 1 : 0;

      const needed = Math.ceil((threshold * (s1BgTotal + _bgLen)) / 2);
      let overlap = 0,
        remaining = s1BgTotal;

      for (let i = 0; i < s1BgTotal; i++) {
        const bg = (s1.charCodeAt(i) << 16) | s1.charCodeAt(i + 1);
        if (_bg.has(bg)) overlap++;
        remaining--;
        if (overlap + remaining < needed) return 0;
      }

      return (2 * overlap) / (s1BgTotal + _bgLen);
    }

    static _bitap(text, pattern, k = 1) {
      const m = pattern.length;
      if (m === 0) return text.length <= k ? 1 : 0;
      if (m > 31) return null;

      const mask = {};
      for (let i = 0; i < m; i++) {
        const c = pattern[i];
        mask[c] = (mask[c] || 0) | (1 << i);
      }

      let R = Array.from({ length: k + 1 }, () => ~1);
      let best = 0;

      for (let i = 0; i < text.length; i++) {
        const charMask = mask[text[i]] || 0;
        let prev = R[0];
        R[0] = ((R[0] << 1) | 1) & charMask;

        for (let d = 1; d <= k; d++) {
          const tmp = R[d];
          R[d] = (((R[d] << 1) | 1) & charMask) | (prev << 1) | prev | (R[d - 1] << 1);
          prev = tmp;
        }

        if ((R[k] & (1 << (m - 1))) !== 0) {
          best = Math.max(best, 1 - k / Math.max(m, text.length));
        }
      }

      return best;
    }

    static _againstMatrix(procName, entry) {
      const s1 = this._nor(procName);
      const { _n, _a, _s } = entry;

      if (s1 === _n || s1.includes(_n)) return { matched: true, pattern: entry.name, score: 1.0, level: "primary" };

      for (const alias of _a) {
        if (s1 === alias || s1.includes(alias)) return { matched: true, pattern: entry.name, score: 0.95, level: "alias" };
      }

      for (const sec of _s) {
        if (s1 === sec || s1.includes(sec)) return { matched: true, pattern: entry.name, score: 0.9, level: "secondary" };
      }

      this._ensureBigrams();

      if (s1.length <= 8) {
        const bitapScore = this._bitap(s1, _n, 2);
        if (bitapScore !== null && bitapScore >= entry.threshold) {
          return { matched: true, pattern: entry.name, score: bitapScore, level: "fuzzy" };
        }
      }

      const score = this._diceBigram(s1, entry, entry.threshold);
      if (score >= entry.threshold) return { matched: true, pattern: entry.name, score, level: "fuzzy" };

      return null;
    }

    static fuzzyMatch(procName) {
      for (const entry of this.Proxy_Pro) {
        const result = this._againstMatrix(procName, entry);
        if (result) return result;
      }
      return { matched: false, pattern: null, score: 0, level: null };
    }

    static async scan(agentGates = [], nativeIP = null, envData = null) {
      const candidates = await this._buildDiscoveryPool(agentGates);

      if (candidates.size === 0) {
        return [];
      }

      const sniffPromises = Array.from(candidates.values()).map(async (candidate, idx) => {
        const result = await this._evaluateCandidate(candidate, nativeIP, envData);
        return result;
      });

      const results = (await Promise.all(sniffPromises)).filter(Boolean);


      results.sort((a, b) => {
        if (a.verified !== b.verified) return a.verified ? -1 : 1;
        if (a.protocol === "socks5" && b.protocol !== "socks5") return -1;
        if (b.protocol === "socks5" && a.protocol !== "socks5") return 1;
        return b.score - a.score;
      });

      return results;
    }

    static async _buildDiscoveryPool(agentGates) {
      const pool = new Map();

      const addPort = (port, score, source) => {
        if (!port || isNaN(port)) return;
        const p = parseInt(port, 10);
        if (!pool.has(p)) pool.set(p, { port: p, score: 0, sources: new Set() });
        const entry = pool.get(p);
        entry.score = Math.min(100, entry.score + score);
        entry.sources.add(source);
      };

      try {
        const processPorts = await this._scanSystemProcesses();
        processPorts.forEach((p) => addPort(p, 60, "os_process"));
      } catch {}

      if (Array.isArray(agentGates)) {
        agentGates.forEach((p) => addPort(p, 40, "common_port"));
      }

      return pool;
    }

    static async _evaluateCandidate(candidate, nativeIP = null, envData = null) {
      let protocol = null;
      let verified = false;
      let tunVerified = false;
      let isDirectMode = false;

      const s5Handshake = await this._sniffSocks5(candidate.port);

      if (s5Handshake === "handshake") {
        protocol = "socks5";
        tunVerified = await this._probeS5Tun(candidate.port);
        verified = tunVerified;

        if (tunVerified && nativeIP) {
          const proxyCheck = await this._probeS5RealIP(candidate.port, nativeIP);
          if (proxyCheck) {
            isDirectMode = proxyCheck.isDirect;

            const puppV4 = envData?.network?.browser?.v4?.ip;
            if (isDirectMode && puppV4 && puppV4 !== nativeIP) {
              isDirectMode = false;
            }

            if (isDirectMode) {
              tunVerified = false;
              verified = false;
              protocol = "socks5_direct";
              candidate.modeDesc = "直连模式";
            }
          }
        }

        if (!tunVerified && protocol !== "socks5_direct") {
          return candidate.score >= 60
            ? {
                host: "127.0.0.1",
                port: candidate.port,
                protocol: "socks5_idle",
                source: "handshake_only",
                verified: false,
                tunVerified: false,
                score: candidate.score,
                modeDesc: "仅握手"
              }
            : null;
        }

        if (protocol === "socks5_direct") {
          return candidate.score >= 60
            ? {
                host: "127.0.0.1",
                port: candidate.port,
                protocol: "socks5_direct",
                source: "direct_mode_detected",
                verified: false,
                tunVerified: false,
                isDirectMode: true,
                score: candidate.score,
                modeDesc: candidate.modeDesc || "直连模式"
              }
            : null;
        }
      } else {
        const httpResult = await this._sniffHttp(candidate.port);
        if (httpResult) {
          protocol = "http";
          verified = true;
          candidate.modeDesc = "HTTP代理";
        }
      }

      if (verified) {
        return {
          host: "127.0.0.1",
          port: candidate.port,
          protocol,
          source: [...candidate.sources].join("+"),
          verified: true,
          tunVerified: true,
          score: candidate.score,
          modeDesc: candidate.modeDesc || "代理有效"
        };
      }

      if (candidate.score >= 60) {
        return {
          host: "127.0.0.1",
          port: candidate.port,
          protocol: "unknown",
          source: "os_process_unverified",
          verified: false,
          tunVerified: false,
          score: candidate.score,
          modeDesc: "未验证"
        };
      }

      return null;
    }

    static _sniffSocks5(port) {
      return new Promise((resolve) => {
        const socket = new net.Socket();
        socket.setTimeout(1500);
        let resolved = false;
        const finish = (res) => {
          if (!resolved) {
            resolved = true;
            socket.destroy();
            resolve(res);
          }
        };

        socket.on("connect", () => socket.write(Buffer.from([0x05, 0x01, 0x00])));
        socket.on("data", (data) => {
          if (data.length >= 2 && data[0] === 0x05 && [0x00, 0x02, 0xff].includes(data[1])) {
            finish("handshake");
          } else {
            finish(false);
          }
        });
        socket.on("error", () => finish(false));
        socket.on("timeout", () => finish(false));
        socket.on("close", () => finish(false));
        socket.connect(port, "127.0.0.1");
      });
    }

    static _probeS5Tun(port, probeHost = Socks_Probe_Host, probePort = 80, timeout = 3000) {
      return new Promise((resolve) => {
        const socket = new net.Socket();
        socket.setTimeout(timeout);
        let step = 0;
        let resolved = false;
        const finish = (res) => {
          if (!resolved) {
            resolved = true;
            socket.destroy();
            resolve(res);
          }
        };

        const hostBuf = Buffer.from(probeHost);
        socket.on("connect", () => {
          socket.write(Buffer.from([0x05, 0x01, 0x00]));
        });

        socket.on("data", (data) => {
          if (step === 0) {
            if (data[0] === 0x05 && data[1] === 0x00) {
              step = 1;
              const ipParts = probeHost.split(".").map(Number);
              const connectReq = Buffer.from([0x05, 0x01, 0x00, 0x01, ...ipParts, (probePort >> 8) & 0xff, probePort & 0xff]);
              socket.write(connectReq);
            } else {
              finish(false);
            }
          } else if (step === 1) {
            if (data[0] === 0x05 && data[1] === 0x00) {
              finish(true);
            } else {
              finish(false);
            }
          }
        });

        socket.on("error", () => finish(false));
        socket.on("timeout", () => finish(false));
        socket.connect(port, "127.0.0.1");
      });
    }

    static async _probeS5RealIP(port, nativeIP, timeout = 5000) {
      const ipCheckServices = [
        { host: Ip_Check_Service_Hosts[0], path: "/?format=json", field: "ip" },
        { host: Ip_Check_Service_Hosts[1], path: "/json/", field: "ip" },
        { host: Ip_Check_Service_Hosts[2], path: "/api/json/", field: "ipAddress" }
      ];

      for (const service of ipCheckServices) {
        try {
          const proxyIP = await this._getIPViaSocks5(port, service.host, service.path, timeout);
          if (proxyIP) {
            const isDirect = proxyIP === nativeIP;
            return {
              proxyIP,
              nativeIP,
              isDirect,
              service: service.host
            };
          }
        } catch {}
      }
      return null;
    }

    static _getIPViaSocks5(proxyPort, targetHost, targetPath, timeout = 5000) {
      return new Promise((resolve, reject) => {
        const socket = new net.Socket();
        socket.setTimeout(timeout);
        let step = 0;
        let resolved = false;
        let responseBuffer = Buffer.alloc(0);

        const finish = (res) => {
          if (!resolved) {
            resolved = true;
            socket.destroy();
            resolve(res);
          }
        };

        const fail = (err) => {
          if (!resolved) {
            resolved = true;
            socket.destroy();
            reject(err);
          }
        };

        socket.on("connect", () => {
          socket.write(Buffer.from([0x05, 0x01, 0x00]));
        });

        socket.on("data", (data) => {
          if (step === 0) {
            if (data[0] === 0x05 && data[1] === 0x00) {
              step = 1;
              const hostBuf = Buffer.from(targetHost);
              const connectReq = Buffer.concat([Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuf.length]), hostBuf, Buffer.from([(443 >> 8) & 0xff, 443 & 0xff])]);
              socket.write(connectReq);
            } else {
              fail(new Error("SOCKS5 认证失败"));
            }
          } else if (step === 1) {
            if (data[0] === 0x05 && data[1] === 0x00) {
              step = 2;
              const tlsSocket = tls.connect(
                {
                  socket: socket,
                  servername: targetHost,
                  rejectUnauthorized: false
                },
                () => {
                  tlsSocket.write(`GET ${targetPath} HTTP/1.1\r\nHost: ${targetHost}\r\nUser-Agent: Mozilla/5.0\r\nConnection: close\r\n\r\n`);
                }
              );

              tlsSocket.on("data", (chunk) => {
                responseBuffer = Buffer.concat([responseBuffer, chunk]);
              });

              tlsSocket.on("end", () => {
                try {
                  const response = responseBuffer.toString();
                  const bodyMatch = response.match(/\r\n\r\n([\s\S]+)/);
                  if (bodyMatch) {
                    const body = JSON.parse(bodyMatch[1]);
                    const ip = body.ip || body.ipAddress;
                    if (ip) finish(ip);
                    else fail(new Error("响应里没有 IP"));
                  } else {
                    fail(new Error("HTTP 响应格式不对"));
                  }
                } catch (e) {
                  fail(e);
                }
              });

              tlsSocket.on("error", fail);
            } else {
              fail(new Error("SOCKS5 连接失败"));
            }
          }
        });

        socket.on("error", fail);
        socket.on("timeout", () => fail(new Error("连接超时")));
        socket.connect(proxyPort, "127.0.0.1");
      });
    }

    static _sniffHttp(port) {
      return new Promise((resolve) => {
        const socket = new net.Socket();
        socket.setTimeout(1500);
        let resolved = false;
        const finish = (res) => {
          if (!resolved) {
            resolved = true;
            socket.destroy();
            resolve(res);
          }
        };

        socket.on("connect", () => {
          socket.write(`CONNECT ${Proxy_Probe_Host}:80 HTTP/1.1\r\nHost: ${Proxy_Probe_Host}:80\r\n\r\n`);
        });
        socket.on("data", (data) => {
          const str = data.toString();
          if (/HTTP\/1\.[01] (200|403|407|502|503)/.test(str)) {
            finish(true);
          } else {
            finish(false);
          }
        });
        socket.on("error", () => finish(false));
        socket.on("timeout", () => finish(false));
        socket.on("close", () => finish(false));
        socket.connect(port, "127.0.0.1");
      });
    }

    static async _scanSystemProcesses() {
      const platform = os.platform();
      const ports = new Set();

      if (platform === "win32") {
        try {
          const netstatOut = await this._execFile("netstat", ["-ano", "-p", "tcp"]);
          const lines = netstatOut.split("\n");
          const pidMap = new Map();

          for (const line of lines) {
            const parts = line.trim().split(/\s+/);
            if (parts.length > 4 && parts[3] === "LISTENING") {
              const localAddr = parts[1];
              const pid = parts[4];
              const port = parseInt(localAddr.split(":").pop());
              if (localAddr.includes("127.0.0.1") || localAddr.includes("0.0.0.0") || localAddr.startsWith("[")) {
                pidMap.set(pid, port);
              }
            }
          }

          if (pidMap.size > 0) {
            const tasklistOut = await this._execFile("tasklist", ["/FO", "CSV", "/NH"]);
            const taskLines = tasklistOut.split("\r\n");
            for (const line of taskLines) {
              const parts = line.split(",");
              if (parts.length < 2) continue;
              const procName = parts[0].replace(/"/g, "").toLowerCase();
              const pid = parts[1].replace(/"/g, "");

              const matchResult = this.fuzzyMatch(procName, 0.75);
              if (matchResult.matched) {
                if (pidMap.has(pid)) ports.add(pidMap.get(pid));
              }
            }
          }
        } catch (e) {}
      } else if (platform === "linux") {
        try {
          const tcpContent = await fsPromises.readFile("/proc/net/tcp", "utf-8");
          const inodes = new Map();
          const lines = tcpContent.split("\n").slice(1);
          for (const line of lines) {
            const parts = line.trim().split(/\s+/);
            if (parts.length < 10) continue;
            if (parts[3] !== "0A") continue;
            const port = parseInt(parts[1].split(":")[1], 16);
            const inode = parts[9];
            inodes.set(inode, port);
          }

          const pids = await fsPromises.readdir("/proc");
          let loopCount = 0;

          for (const pid of pids) {
            if (!/^\d+$/.test(pid)) continue;

            if (++loopCount % 50 === 0) await new Promise((r) => setImmediate(r));

            try {
              const commPath = `/proc/${pid}/comm`;
              const comm = (await fsPromises.readFile(commPath, "utf-8")).trim().toLowerCase();
              const matchResult = this.fuzzyMatch(comm, 0.75);
              if (!matchResult.matched) continue;
              const fdDir = `/proc/${pid}/fd`;
              const fds = await fsPromises.readdir(fdDir);
              for (const fd of fds) {
                try {
                  const link = await fsPromises.readlink(path.join(fdDir, fd));
                  const match = link.match(/socket:\[(\d+)\]/);
                  if (match) {
                    const inode = match[1];
                    if (inodes.has(inode)) ports.add(inodes.get(inode));
                  }
                } catch {}
              }
            } catch {}
          }
        } catch (e) {}
      }
      return ports;
    }

    static _execFile(cmd, args) {
      return new Promise((resolve, reject) => {
        const cp = spawn(cmd, args, { windowsHide: true });
        let out = "";
        cp.stdout.on("data", (d) => (out += d));
        cp.on("close", () => resolve(out));
        cp.on("error", reject);
      });
    }
  }

  return Nyx;
}

export default { Nyx };