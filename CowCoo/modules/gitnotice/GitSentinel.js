import https from "node:https";
import http from "node:http";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { Resolve_Hades } from "../infra/Hades.js";
import {
  Build_Git_Mirror_Url,
  Build_Request_Headers,
  Note_Direct_Outcome,
  Note_Mirror_Outcome,
  Read_Host_Fides,
  Select_Mirror_Nodes,
  Solve_Waf_Fides,
  isGithubHost,
  isLoopbackHost,
  isWafChallenge,
  shouldPreferMirrors
} from "./MirrorRouter.js";

const Timeout_Default_Ms = 15000;
const UA_Default = "git/2.40.0";
const Agent_Protocol = "git/2.40.0";
const Accept_V2 = "application/x-git-upload-pack-advertisement";
const Upload_Pack_Result = "application/x-git-upload-pack-result";
const Upload_Pack_Request = "application/x-git-upload-pack-request";
const Ref_Prefix_List = ["refs/heads/", "refs/tags/", "HEAD"];
const Pull_Ref_Prefix_List = ["refs/pull/", "refs/merge-requests/"];
const Protocol_V2_Refused_Origin = new Set();

const Encode_Packet_Line = (text = "") => {
  const payload = text.endsWith("\n") ? text : `${text}\n`;
  const length = Buffer.byteLength(payload) + 4;
  return `${length.toString(16).padStart(4, "0")}${payload}`;
};

export function Build_Ls_Refs_Body(options = {}) {
  const { includePulls = true } = options;
  const prefixes = includePulls ? [...Ref_Prefix_List, ...Pull_Ref_Prefix_List] : Ref_Prefix_List;
  const capabilityBlock = ["command=ls-refs", `agent=${Agent_Protocol}`, "object-format=sha1"].map(Encode_Packet_Line).join("");
  const argumentBlock = ["peel", "symrefs", ...prefixes.map((prefix) => `ref-prefix ${prefix}`)].map(Encode_Packet_Line).join("");
  return `${capabilityBlock}0001${argumentBlock}0000`;
}

const Abort_Error = (signal = null) => {
  const error = new Error("GIT_SENTINEL_ABORTED");
  error.name = "AbortError";
  error.code = "ABORT_ERR";
  if (signal?.reason !== undefined) error.cause = signal.reason;
  return error;
};

const Timeout_Error = () => {
  const error = new Error("ETIMEDOUT");
  error.code = "ETIMEDOUT";
  return error;
};

const isAbortReason = (reason = null, signal = null) => {
  if (signal?.aborted) return true;
  if (reason?.code === "GIT_SENTINEL_ABORTED" || reason?.message === "GIT_SENTINEL_ABORTED") return true;
  return false;
};

const Throw_If_Aborted = (signal = null, reason = null) => {
  if (!signal?.aborted && !isAbortReason(reason, signal)) return;
  throw Abort_Error(signal);
};

const Ignore_Request_Error = () => {};

export function Fetch_Stream(targetUrl, options = {}) {
  const { timeoutMs = Timeout_Default_Ms, headers = {}, proxyAgent = null, etag = "", lastModified = "", method = "GET", body = null, signal = null } = options;
  const requestMethod = method === "GET" ? "GET" : method;
  const timeoutValue = Number(timeoutMs);
  const deadlineAt = Number.isFinite(timeoutValue) && timeoutValue > 0 ? Date.now() + timeoutValue : 0;
  return new Promise((resolve, reject) => {
    let settled = false;
    let deadlineTimer = null;
    let request = null;
    let response = null;
    let bodyStream = null;
    let bodyDataListener = null;
    let bodyEndListener = null;

    const Release_Listeners = () => {
      request?.off("error", On_Error);
      response?.off("error", On_Error);
      if (bodyStream) {
        bodyStream.off("error", On_Error);
        if (bodyDataListener) bodyStream.off("data", bodyDataListener);
        if (bodyEndListener) bodyStream.off("end", bodyEndListener);
      }
      bodyDataListener = null;
      bodyEndListener = null;
    };

    const Destroy_Active = () => {
      Release_Listeners();
      const activeRequest = request;
      const activeResponse = response;
      const activeStream = bodyStream;
      const activeSocket = activeResponse?.socket || activeRequest?.socket;
      request = null;
      response = null;
      bodyStream = null;
      activeStream?.destroy();
      if (activeResponse && activeResponse !== activeStream) activeResponse.destroy();
      activeRequest?.once("error", Ignore_Request_Error);
      activeRequest?.destroy();
      activeSocket?.destroy();
    };

    const Settle = (callback, value) => {
      if (settled) return;
      settled = true;
      if (deadlineTimer) {
        clearTimeout(deadlineTimer);
        deadlineTimer = null;
      }
      signal?.removeEventListener("abort", On_Abort);
      Destroy_Active();
      callback(value);
    };

    const On_Abort = () => Settle(reject, Abort_Error(signal));
    const On_Timeout = () => Settle(reject, Timeout_Error());
    const On_Error = (error) => {
      if (signal?.aborted) return On_Abort();
      Settle(reject, error);
    };

    const Start_Request = (currentUrl) => {
      if (settled) return;
      if (signal?.aborted) return On_Abort();
      if (deadlineAt && Date.now() >= deadlineAt) return On_Timeout();
      try {
        const parsed = new URL(currentUrl);
        const client = parsed.protocol === "http:" ? http : https;
        const requestHeaders = {
          "User-Agent": UA_Default,
          Accept: "*/*",
          "Accept-Encoding": "gzip, deflate",
          ...headers
        };
        if (etag && requestMethod === "GET") requestHeaders["If-None-Match"] = etag;
        if (lastModified && requestMethod === "GET") requestHeaders["If-Modified-Since"] = lastModified;
        if (body && requestMethod !== "GET" && !requestHeaders["Content-Length"]) {
          requestHeaders["Content-Length"] = String(Buffer.byteLength(body));
        }
        const reqOptions = {
          protocol: parsed.protocol,
          hostname: parsed.hostname,
          port: parsed.port || (parsed.protocol === "http:" ? 80 : 443),
          path: `${parsed.pathname}${parsed.search}`,
          method: requestMethod,
          agent: proxyAgent,
          headers: requestHeaders
        };
        const activeRequest = client.request(reqOptions, (res) => {
          try {
            if (settled || request !== activeRequest) {
              res.destroy();
              return;
            }
            response = res;
            res.on("error", On_Error);
            const statusCode = res.statusCode || 0;
            if (statusCode === 304) {
              Settle(resolve, { notModified: true, statusCode: 304, etag, lastModified });
              return;
            }
            if (statusCode >= 300 && statusCode < 400 && res.headers.location) {
              const redirectUrl = new URL(res.headers.location, parsed.href).href;
              Destroy_Active();
              Start_Request(redirectUrl);
              return;
            }
            if (statusCode < 200 || statusCode >= 300) {
              Settle(reject, new Error(`HTTP_STATUS_${statusCode}`));
              return;
            }
            bodyStream = res;
            const encoding = res.headers["content-encoding"];
            if (encoding === "gzip") {
              bodyStream = res.pipe(zlib.createGunzip());
            } else if (encoding === "deflate") {
              bodyStream = res.pipe(zlib.createInflate());
            }
            const chunks = [];
            bodyDataListener = (chunk) => chunks.push(chunk);
            bodyEndListener = () => {
              try {
                const bodyText = Buffer.concat(chunks).toString("utf-8");
                const responseEtag = String(res.headers.etag || "").trim();
                const responseLastModified = String(res.headers["last-modified"] || "").trim();
                Settle(resolve, {
                  notModified: false,
                  statusCode,
                  rawOutput: bodyText,
                  etag: responseEtag || etag,
                  lastModified: responseLastModified || lastModified
                });
              } catch (error) {
                On_Error(error);
              }
            };
            bodyStream.on("data", bodyDataListener);
            bodyStream.on("end", bodyEndListener);
            bodyStream.on("error", On_Error);
          } catch (error) {
            On_Error(error);
          }
        });
        request = activeRequest;
        request.on("error", On_Error);
        if (body && requestMethod !== "GET") request.write(body);
        request.end();
      } catch (error) {
        On_Error(error);
      }
    };

    if (signal?.aborted) {
      On_Abort();
      return;
    }
    signal?.addEventListener("abort", On_Abort, { once: true });
    if (deadlineAt) deadlineTimer = setTimeout(On_Timeout, Math.max(0, deadlineAt - Date.now()));
    Start_Request(targetUrl);
  });
}

export function Supports_Protocol_V2(rawText = "") {
  return String(rawText || "").includes("version 2");
}

const Record_Pull_Ref = (pulls, refName, sha) => {
  const prMatch = refName.match(/^refs\/(?:pull|merge-requests)\/(\d+)\/(head|merge|MERGE)$/);
  if (!prMatch) return false;
  const prId = prMatch[1];
  const kind = prMatch[2].toLowerCase();
  const current = pulls.get(prId) || {};
  current[kind] = sha;
  pulls.set(prId, current);
  return true;
};

export function Parse_Packet_Lines(rawText = "") {
  const heads = new Map();
  const tags = new Map();
  const peeledTags = new Map();
  const pulls = new Map();
  let headSha = null;

  let offset = 0;
  const len = rawText.length;

  while (offset + 4 <= len) {
    const hexLength = rawText.slice(offset, offset + 4);
    offset += 4;
    if (hexLength === "0000") continue;
    const lineLength = Number.parseInt(hexLength, 16);
    if (!Number.isFinite(lineLength) || lineLength <= 4) continue;

    const contentLen = lineLength - 4;
    const line = rawText.slice(offset, offset + contentLen);
    offset += contentLen;

    if (line.startsWith("#")) continue;

    const nullIndex = line.indexOf("\0");
    const cleanLine = (nullIndex !== -1 ? line.slice(0, nullIndex) : line).trim();
    const parts = cleanLine.split(/\s+/);
    if (parts.length < 2) continue;

    const [sha, refName] = parts;
    if (!sha || !refName || sha.length < 7) continue;

    if (refName === "HEAD") {
      headSha = sha;
      continue;
    }

    if (refName.startsWith("refs/heads/")) {
      const branch = refName.slice(11);
      heads.set(branch, sha);
      continue;
    }

    if (refName.startsWith("refs/tags/")) {
      const isPeeled = refName.endsWith("^{}");
      const tag = refName.slice(10).replace(/\^{}$/, "");
      if (isPeeled) {
        peeledTags.set(tag, sha);
      } else {
        tags.set(tag, sha);
      }
      continue;
    }

    Record_Pull_Ref(pulls, refName, sha);
  }

  for (const [tag, peelSha] of peeledTags.entries()) {
    tags.set(tag, peelSha);
  }

  return { headSha, heads, tags, pulls };
}

export function Parse_Ls_Refs_Lines(rawText = "") {
  const heads = new Map();
  const tags = new Map();
  const peeledTags = new Map();
  const pulls = new Map();
  let headSha = null;

  let offset = 0;
  const len = rawText.length;

  while (offset + 4 <= len) {
    const hexLength = rawText.slice(offset, offset + 4);
    offset += 4;
    if (hexLength === "0000" || hexLength === "0001") continue;
    const lineLength = Number.parseInt(hexLength, 16);
    if (!Number.isFinite(lineLength) || lineLength <= 4) continue;

    const contentLen = lineLength - 4;
    const line = rawText.slice(offset, offset + contentLen);
    offset += contentLen;

    const cleanLine = line.replace(/\0/g, "").trim();
    if (!cleanLine) continue;

    const parts = cleanLine.split(/\s+/);
    if (parts.length < 2) continue;

    const [sha, refName, ...attributes] = parts;
    if (!sha || !refName || sha.length < 7) continue;

    if (refName === "HEAD") {
      headSha = sha;
      continue;
    }

    if (refName.startsWith("refs/heads/")) {
      const branch = refName.slice(11);
      heads.set(branch, sha);
      continue;
    }

    if (refName.startsWith("refs/tags/")) {
      const tag = refName.slice(10).replace(/\^{}$/, "");
      const peelAttribute = attributes.find((attribute) => attribute.startsWith("peeled:"));
      if (peelAttribute) {
        peeledTags.set(tag, peelAttribute.slice(7));
      } else {
        tags.set(tag, sha);
      }
      continue;
    }

    Record_Pull_Ref(pulls, refName, sha);
  }

  for (const [tag, peelSha] of peeledTags.entries()) {
    tags.set(tag, peelSha);
  }

  return { headSha, heads, tags, pulls };
}

export function Diff_Snapshot(previousSnapshot, currentSnapshot) {
  const changes = {
    hasChanges: false,
    commits: [],
    tags: [],
    pulls: []
  };

  if (!previousSnapshot) {
    return { ...changes, isInitial: true };
  }

  if (currentSnapshot?.notModified) {
    return changes;
  }

  const prevHeads = previousSnapshot.heads instanceof Map ? previousSnapshot.heads : new Map(Object.entries(previousSnapshot.heads || {}));
  const currHeads = currentSnapshot.heads instanceof Map ? currentSnapshot.heads : new Map(Object.entries(currentSnapshot.heads || {}));

  for (const [branch, newSha] of currHeads.entries()) {
    const oldSha = prevHeads.get(branch);
    if (!oldSha) {
      changes.commits.push({ branch, oldSha: null, newSha });
    } else if (oldSha !== newSha) {
      changes.commits.push({ branch, oldSha, newSha });
    }
  }

  const prevTags = previousSnapshot.tags instanceof Map ? previousSnapshot.tags : new Map(Object.entries(previousSnapshot.tags || {}));
  const currTags = currentSnapshot.tags instanceof Map ? currentSnapshot.tags : new Map(Object.entries(currentSnapshot.tags || {}));

  for (const [tag, sha] of currTags.entries()) {
    if (!prevTags.has(tag)) {
      changes.tags.push({ tag, sha });
    }
  }

  const prevPulls = previousSnapshot.pulls instanceof Map ? previousSnapshot.pulls : new Map(Object.entries(previousSnapshot.pulls || {}));
  const currPulls = currentSnapshot.pulls instanceof Map ? currentSnapshot.pulls : new Map(Object.entries(currentSnapshot.pulls || {}));

  for (const [prId, currData] of currPulls.entries()) {
    const prevData = prevPulls.get(prId);
    if (!prevData) {
      changes.pulls.push({ prId, action: "opened", headSha: currData.head || currData.merge });
    } else if (currData.head && prevData.head !== currData.head) {
      changes.pulls.push({ prId, action: "synchronize", oldSha: prevData.head, headSha: currData.head });
    }
  }

  changes.hasChanges = changes.commits.length > 0 || changes.tags.length > 0 || changes.pulls.length > 0;
  return changes;
}

export function Serialize_Snapshot(snapshot) {
  if (!snapshot) return null;
  return {
    headSha: snapshot.headSha,
    etag: snapshot.etag || "",
    lastModified: snapshot.lastModified || "",
    heads: Object.fromEntries(snapshot.heads instanceof Map ? snapshot.heads.entries() : Object.entries(snapshot.heads || {})),
    tags: Object.fromEntries(snapshot.tags instanceof Map ? snapshot.tags.entries() : Object.entries(snapshot.tags || {})),
    pulls: Object.fromEntries(snapshot.pulls instanceof Map ? snapshot.pulls.entries() : Object.entries(snapshot.pulls || {})),
    capturedAt: Date.now()
  };
}

const Fetch_Refs_V2 = async (baseUrl, options = {}) => {
  const { timeoutMs = Timeout_Default_Ms, includePulls = true, Hermes = null, fides = null, signal = null } = options;
  Throw_If_Aborted(signal);
  const requestBody = Build_Ls_Refs_Body({ includePulls });
  if (Hermes?.request && !isLoopbackHost(baseUrl)) {
    const reqHeaders = Build_Request_Headers(
      {
        "Git-Protocol": "version=2",
        "Content-Type": Upload_Pack_Request,
        Accept: Upload_Pack_Result
      },
      fides
    );
    const res = await Hermes.request(`${baseUrl}/git-upload-pack`, {
      method: "POST",
      body: requestBody,
      headers: reqHeaders,
      cookieJar: fides?.cookieJar?.size > 0 ? fides.cookieJar : null,
      timeout: timeoutMs,
      signal,
      buffer: true,
      retries: 0
    });
    Throw_If_Aborted(signal, res);
    if (!res?.success || res.status < 200 || res.status >= 300 || !res.body) return null;
    const rawOutput = Buffer.isBuffer(res.body) ? res.body.toString("utf-8") : String(res.body);
    return rawOutput ? Parse_Ls_Refs_Lines(rawOutput) : null;
  }
  const response = await Fetch_Stream(`${baseUrl}/git-upload-pack`, {
    timeoutMs,
    signal,
    method: "POST",
    body: requestBody,
    headers: {
      "Git-Protocol": "version=2",
      "Content-Type": Upload_Pack_Request,
      Accept: Upload_Pack_Result
    }
  });
  if (!response?.rawOutput) return null;
  return Parse_Ls_Refs_Lines(response.rawOutput);
};

function Decode_Response_Text(body) {
  if (Buffer.isBuffer(body)) return body.toString("utf-8");
  return String(body ?? "");
}

function Parse_Identity_Line(line = "") {
  const matched = /^[a-z]+\s+(.*?)\s*<[^>]*>(?:\s+(\d+))?/i.exec(String(line || ""));
  if (!matched) return { name: "", at: 0 };
  const timestamp = Number(matched[2]);
  return { name: String(matched[1] || "").trim(), at: Number.isFinite(timestamp) && timestamp > 0 ? timestamp * 1000 : 0 };
}

function Parse_Commit_Object(rawBuffer = null, sha = "") {
  if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) return null;
  const rawText = rawBuffer.toString("utf8");
  const splitIndex = rawText.indexOf("\n\n");
  const headerText = splitIndex >= 0 ? rawText.slice(0, splitIndex) : rawText;
  const message = splitIndex >= 0 ? rawText.slice(splitIndex + 2) : "";
  const parents = [];
  let authorName = "";
  let authorAt = 0;
  let committerAt = 0;
  for (const line of headerText.split("\n")) {
    if (line.startsWith("parent ")) {
      const parentSha = line.slice(7).trim();
      if (parentSha) parents.push(parentSha);
    } else if (line.startsWith("author ")) {
      const identity = Parse_Identity_Line(line);
      authorName = identity.name;
      authorAt = identity.at;
    } else if (line.startsWith("committer ")) {
      committerAt = Parse_Identity_Line(line).at;
    }
  }
  if (!authorName && !sha) return null;
  const title = String(message).split("\n")[0].trim();
  return {
    sha,
    parents,
    title,
    body: message,
    author: authorName,
    committedAt: authorAt || committerAt
  };
}

function Parse_Pack_Commits(pack = Buffer.alloc(0)) {
  if (!Buffer.isBuffer(pack) || pack.length < 32) return [];
  if (pack.subarray(0, 4).toString("latin1") !== "PACK") return [];
  const count = pack.readUInt32BE(8);
  let offset = 12;
  const commits = [];
  for (let index = 0; index < count; index += 1) {
    if (offset >= pack.length) break;
    let byte = pack[offset];
    offset += 1;
    const type = (byte >> 4) & 7;
    let size = byte & 15;
    let shift = 4;
    while (byte & 0x80) {
      if (offset >= pack.length) return commits;
      byte = pack[offset];
      offset += 1;
      size |= (byte & 0x7f) << shift;
      shift += 7;
    }
    if (type === 6) {
      let deltaByte = pack[offset];
      offset += 1;
      while (deltaByte & 0x80) {
        deltaByte = pack[offset];
        offset += 1;
      }
    } else if (type === 7) {
      offset += 20;
    }
    let inflated = null;
    try {
      inflated = zlib.inflateSync(pack.subarray(offset), { info: true });
    } catch {
      break;
    }
    offset += Number(inflated.engine?.bytesWritten) || 0;
    if (type !== 1) continue;
    const rawBuffer = inflated.buffer;
    const sha = crypto.createHash("sha1").update(`commit ${rawBuffer.length}\0`).update(rawBuffer).digest("hex");
    const commit = Parse_Commit_Object(rawBuffer, sha);
    if (commit) commits.push(commit);
  }
  return commits;
}

function Parse_Fetch_Response_Commits(rawBuffer = null) {
  if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length < 12) return [];
  const chunks = [];
  let offset = 0;
  while (offset + 4 <= rawBuffer.length) {
    const lengthHex = rawBuffer.subarray(offset, offset + 4).toString("latin1");
    offset += 4;
    if (lengthHex === "0000" || lengthHex === "0001" || lengthHex === "0002") continue;
    const length = Number.parseInt(lengthHex, 16);
    if (!Number.isFinite(length) || length < 4) break;
    const payload = rawBuffer.subarray(offset, offset + length - 4);
    offset += length - 4;
    if (payload.length === 0) continue;
    if (payload[0] === 1) chunks.push(payload.subarray(1));
  }
  return Parse_Pack_Commits(Buffer.concat(chunks));
}

function Order_Commits_By_Parents(commits = [], tipSha = "") {
  const list = Array.isArray(commits) ? commits : [];
  if (list.length === 0) return [];
  const bySha = new Map(list.map((commit) => [String(commit?.sha || "").toLowerCase(), commit]));
  const ordered = [];
  const visited = new Set();
  const visit = (sha, depth) => {
    const key = String(sha || "").trim().toLowerCase();
    if (!key || visited.has(key) || depth > 5000) return;
    visited.add(key);
    const commit = bySha.get(key);
    if (!commit) return;
    for (const parent of Array.isArray(commit.parents) ? commit.parents : []) visit(parent, depth + 1);
    ordered.push(commit);
  };
  visit(tipSha, 0);
  if (ordered.length === 0) {
    return list.slice().sort((left, right) => (Number(left.committedAt) || 0) - (Number(right.committedAt) || 0));
  }
  for (const commit of list) {
    const key = String(commit?.sha || "").toLowerCase();
    if (!visited.has(key)) ordered.push(commit);
  }
  return ordered;
}

export async function Fetch_Commit_Objects(repoUrl = "", options = {}) {
  const { want = "", have = "", deepen = 0, maxBytes = 4 * 1024 * 1024, Hermes = null, timeoutMs = Timeout_Default_Ms, signal = null } = options;
  const baseUrl = String(repoUrl || "").replace(/\/+$/, "");
  if (!baseUrl || !want || typeof Hermes?.request !== "function") return null;
  Throw_If_Aborted(signal);
  const argumentList = ["no-progress", `want ${want}`];
  if (have) argumentList.push(`have ${have}`);
  if (Number(deepen) > 0) argumentList.push(`deepen ${Math.floor(Number(deepen))}`);
  argumentList.push("filter tree:0");
  const requestBody = `${Encode_Packet_Line("command=fetch")}${Encode_Packet_Line(`agent=${Agent_Protocol}`)}0001${argumentList.map(Encode_Packet_Line).join("")}${Encode_Packet_Line("done")}0000`;
  const fides = Read_Host_Fides(baseUrl, Hermes);
  const reqHeaders = Build_Request_Headers(
    {
      "Git-Protocol": "version=2",
      "Content-Type": Upload_Pack_Request,
      Accept: Upload_Pack_Result
    },
    fides
  );
  const res = await Hermes.request(`${baseUrl}/git-upload-pack`, {
    method: "POST",
    body: requestBody,
    headers: reqHeaders,
    cookieJar: fides?.cookieJar?.size > 0 ? fides.cookieJar : null,
    timeout: timeoutMs,
    signal,
    buffer: true,
    max_body_bytes: maxBytes,
    retries: 0
  });
  Throw_If_Aborted(signal, res);
  if (!res?.success || res.status < 200 || res.status >= 300 || !res.body) return null;
  const rawBuffer = Buffer.isBuffer(res.body) ? res.body : Buffer.from(String(res.body), "utf8");
  const parsed = Parse_Fetch_Response_Commits(rawBuffer);
  if (parsed.length === 0) return null;
  const ordered = Order_Commits_By_Parents(parsed, want);
  return ordered.length > 0 ? ordered : null;
}

function isPacketRefsPayload(rawText = "") {
  const text = String(rawText || "");
  return text.includes("service=git-upload-pack") || /^[0-9a-f]{4}/i.test(text);
}

async function Probe_Via_Mirrors(options = {}) {
  const { baseUrl, DFC, Hermes, PoseidonSpear, timeoutMs, etag, lastModified, signal = null } = options;
  Throw_If_Aborted(signal);
  if (!Hermes?.request || !isGithubHost(baseUrl)) return { responseObj: null, notFound: false };
  const nodes = Select_Mirror_Nodes({ DFC, PoseidonSpear, requireRawCap: false }).slice(0, 6);
  let lastStatus = 0;

  for (const node of nodes) {
    Throw_If_Aborted(signal);
    const mirrorUrl = Build_Git_Mirror_Url(node, baseUrl, "/info/refs?service=git-upload-pack");
    if (!mirrorUrl) continue;
    const startedAt = Date.now();
    try {
      const res = await Hermes.request(mirrorUrl, { timeout: timeoutMs, buffer: true, retries: 0, etag, lastModified, signal });
      Throw_If_Aborted(signal, res);
      const elapsedMs = Date.now() - startedAt;
      const status = Number(res?.status) || 0;
      if (status === 304) {
        Note_Mirror_Outcome(node.name, true, elapsedMs, "", PoseidonSpear);
        return {
          responseObj: {
            notModified: true,
            etag: String(res?.headers?.etag || etag || "").trim(),
            lastModified: String(res?.headers?.["last-modified"] || lastModified || "").trim()
          },
          notFound: false
        };
      }
      if (res?.success && status >= 200 && status < 300 && res.body) {
        const rawText = Decode_Response_Text(res.body);
        if (!isWafChallenge(status, rawText, res.headers) && isPacketRefsPayload(rawText)) {
          Note_Mirror_Outcome(node.name, true, elapsedMs, "", PoseidonSpear);
          return {
            responseObj: {
              notModified: false,
              rawOutput: rawText,
              etag: String(res?.headers?.etag || etag || "").trim(),
              lastModified: String(res?.headers?.["last-modified"] || lastModified || "").trim()
            },
            notFound: false
          };
        }
        Note_Mirror_Outcome(node.name, false, elapsedMs, { status: 403 }, PoseidonSpear);
        continue;
      }
      if (status === 404) {
        lastStatus = 404;
        break;
      }
      Note_Mirror_Outcome(node.name, false, elapsedMs, res, PoseidonSpear);
    } catch (err) {
      Throw_If_Aborted(signal, err);
      Note_Mirror_Outcome(node.name, false, Date.now() - startedAt, err, PoseidonSpear);
    }
  }
  return { responseObj: null, notFound: lastStatus === 404 };
}

async function Probe_Via_Hermes_Direct(options = {}) {
  const { baseUrl, target, Hermes, Morpheus, Hades, timeoutMs, etag, lastModified, v2Allowed, signal = null } = options;
  Throw_If_Aborted(signal);
  const fides = Read_Host_Fides(baseUrl, Hermes);
  const requestDirect = async (activeFides, useV2) => {
    Throw_If_Aborted(signal);
    const reqHeaders = Build_Request_Headers(useV2 ? { "Git-Protocol": "version=2", Accept: Accept_V2 } : {}, activeFides);
    const reqOpts = { timeout: timeoutMs, buffer: true, retries: 0, etag, lastModified, headers: reqHeaders, signal };
    if (activeFides?.cookieJar?.size > 0) reqOpts.cookieJar = activeFides.cookieJar;
    try {
      const result = await Hermes.request(target, reqOpts);
      Throw_If_Aborted(signal, result);
      return result;
    } catch (err) {
      Throw_If_Aborted(signal, err);
      return null;
    }
  };

  let res = await requestDirect(fides?.cookieJar?.size > 0 ? fides : null, v2Allowed);
  let status = Number(res?.status) || 0;
  let rawText = res?.body ? Decode_Response_Text(res.body) : "";
  if (res && isWafChallenge(status, rawText, res.headers) && Morpheus?.withPage) {
    Throw_If_Aborted(signal);
    const solved = await Solve_Waf_Fides({ targetUrl: baseUrl.replace(/\.git$/i, ""), Hermes, Morpheus, Hades });
    Throw_If_Aborted(signal);
    if (solved.ok && solved.fides?.cookieJar) {
      res = await requestDirect(solved.fides, v2Allowed);
      status = Number(res?.status) || 0;
      rawText = res?.body ? Decode_Response_Text(res.body) : "";
    }
  }

  if (status === 304) {
    Note_Direct_Outcome(baseUrl, true);
    return {
      responseObj: {
        notModified: true,
        etag: String(res?.headers?.etag || etag || "").trim(),
        lastModified: String(res?.headers?.["last-modified"] || lastModified || "").trim()
      },
      viaHermes: true,
      fides,
      status
    };
  }

  if (res?.success && status >= 200 && status < 300 && rawText && !isWafChallenge(status, rawText, res.headers)) {
    Note_Direct_Outcome(baseUrl, true);
    return {
      responseObj: {
        notModified: false,
        rawOutput: rawText,
        etag: String(res?.headers?.etag || etag || "").trim(),
        lastModified: String(res?.headers?.["last-modified"] || lastModified || "").trim()
      },
      viaHermes: true,
      fides,
      status
    };
  }

  if (status === 0 || status >= 500) Note_Direct_Outcome(baseUrl, false);
  return {
    responseObj: null,
    viaHermes: true,
    fides,
    status,
    error: status > 0 ? new Error(`HTTP_STATUS_${status}`) : new Error(res?.error?.message || "GIT_SENTINEL_ALL_NODES_UNREACHABLE")
  };
}

export async function Probe_Repo_Refs(repoUrl, options = {}) {
  const {
    Hermes = null,
    DFC = null,
    PoseidonSpear = null,
    Proteus = null,
    Morpheus = null,
    Hades: HadesInjected = null,
    timeoutMs = Timeout_Default_Ms,
    etag = "",
    lastModified = "",
    includePulls = true,
    signal = null
  } = options;
  Throw_If_Aborted(signal);
  const Hades = Resolve_Hades(options, HadesInjected);
  const baseUrl = repoUrl.replace(/\/+$/, "");
  const target = `${baseUrl}/info/refs?service=git-upload-pack`;
  const origin = baseUrl.replace(/^https?:\/\//, "").split("/")[0] || baseUrl;
  const v2Allowed = !Protocol_V2_Refused_Origin.has(origin);
  const loopback = isLoopbackHost(baseUrl);
  const isGithub = isGithubHost(baseUrl);

  let responseObj = null;
  let lastError = null;
  let viaHermes = false;
  let directFides = null;

  if (!loopback && Hermes?.request) {
    Throw_If_Aborted(signal);
    let preferMirrors = false;
    if (isGithub) {
      preferMirrors = await shouldPreferMirrors({ targetUrl: baseUrl, DFC, PoseidonSpear, Proteus, Hermes });
      Throw_If_Aborted(signal);
    }
    if (preferMirrors) {
      const mirrorAttempt = await Probe_Via_Mirrors({ baseUrl, DFC, Hermes, PoseidonSpear, timeoutMs, etag, lastModified, signal });
      if (mirrorAttempt.responseObj) {
        responseObj = mirrorAttempt.responseObj;
      } else if (mirrorAttempt.notFound) {
        lastError = new Error("HTTP_STATUS_404");
      }
    }

    if (!responseObj && !lastError) {
      const directAttempt = await Probe_Via_Hermes_Direct({ baseUrl, target, Hermes, Morpheus, Hades, timeoutMs, etag, lastModified, v2Allowed, signal });
      if (directAttempt.responseObj) {
        responseObj = directAttempt.responseObj;
        viaHermes = true;
        directFides = directAttempt.fides;
      } else {
        lastError = directAttempt.error;
        if (!preferMirrors && isGithub && directAttempt.status !== 404) {
          const mirrorAttempt = await Probe_Via_Mirrors({ baseUrl, DFC, Hermes, PoseidonSpear, timeoutMs, etag, lastModified, signal });
          if (mirrorAttempt.responseObj) {
            responseObj = mirrorAttempt.responseObj;
          } else if (mirrorAttempt.notFound) {
            lastError = new Error("HTTP_STATUS_404");
          }
        }
        if (!responseObj && directAttempt.status === 0) {
          try {
            responseObj = await Fetch_Stream(target, {
              timeoutMs,
              signal,
              etag,
              lastModified,
              headers: v2Allowed ? { "Git-Protocol": "version=2", Accept: Accept_V2 } : {}
            });
          } catch (err) {
            Throw_If_Aborted(signal, err);
            lastError = err;
          }
        }
      }
    }
  } else {
    try {
      responseObj = await Fetch_Stream(target, {
        timeoutMs,
        signal,
        etag,
        lastModified,
        headers: v2Allowed ? { "Git-Protocol": "version=2", Accept: Accept_V2 } : {}
      });
    } catch (err) {
      Throw_If_Aborted(signal, err);
      lastError = err;
    }

    if (!responseObj && isGithub) {
      const mirrorAttempt = await Probe_Via_Mirrors({ baseUrl, DFC, Hermes, PoseidonSpear, timeoutMs, etag, lastModified, signal });
      if (mirrorAttempt.responseObj) responseObj = mirrorAttempt.responseObj;
    }
  }

  if (!responseObj) {
    throw lastError || new Error("GIT_SENTINEL_ALL_NODES_UNREACHABLE");
  }

  if (responseObj.notModified) {
    return { notModified: true, etag: responseObj.etag, lastModified: responseObj.lastModified };
  }

  let parsed = null;
  const v2Capable = v2Allowed && Supports_Protocol_V2(responseObj.rawOutput);

  if (v2Capable) {
    try {
      parsed = await Fetch_Refs_V2(baseUrl, { timeoutMs, includePulls, Hermes: viaHermes ? Hermes : null, fides: directFides, signal });
    } catch (err) {
      Throw_If_Aborted(signal, err);
    }
  }

  if (!parsed) {
    if (v2Capable) {
      Throw_If_Aborted(signal);
      Protocol_V2_Refused_Origin.add(origin);

      if (viaHermes && Hermes?.request) {
        const retryDirect = await Probe_Via_Hermes_Direct({ baseUrl, target, Hermes, Morpheus, Hades, timeoutMs, etag: "", lastModified: "", v2Allowed: false, signal });
        parsed = retryDirect.responseObj?.rawOutput ? Parse_Packet_Lines(retryDirect.responseObj.rawOutput) : null;
      } else {
        try {
          const retryResponse = await Fetch_Stream(target, { timeoutMs, signal });
          parsed = retryResponse?.rawOutput ? Parse_Packet_Lines(retryResponse.rawOutput) : null;
        } catch (err) {
          Throw_If_Aborted(signal, err);
        }
      }
      if (!parsed) {
        throw lastError || new Error("GIT_SENTINEL_ALL_NODES_UNREACHABLE");
      }
    } else {
      parsed = Parse_Packet_Lines(responseObj.rawOutput);
    }
  }

  parsed.etag = responseObj.etag;
  parsed.lastModified = responseObj.lastModified;
  return parsed;
}

export default {
  Build_Ls_Refs_Body,
  Fetch_Stream,
  Supports_Protocol_V2,
  Parse_Packet_Lines,
  Parse_Ls_Refs_Lines,
  Diff_Snapshot,
  Serialize_Snapshot,
  Probe_Repo_Refs,
  Fetch_Commit_Objects
};
