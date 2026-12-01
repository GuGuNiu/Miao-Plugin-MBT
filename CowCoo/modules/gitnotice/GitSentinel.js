import https from "node:https";
import http from "node:http";
import zlib from "node:zlib";
import { Resolve_Hades } from "../infra/Hades.js";
import {
  Build_Git_Mirror_Url,
  Build_Request_Headers,
  Note_Direct_Outcome,
  Note_Mirror_Outcome,
  Read_Host_Session,
  Select_Mirror_Nodes,
  Solve_Waf_Session,
  isGithubHost,
  isLoopbackHost,
  isWafChallenge,
  shouldPreferMirrors
} from "./MirrorRouter.js";

const Timeout_Default_Ms = 15000;
const UA_Default = "git/2.40.0 (CowCoo-GitSentinel/5.0.1)";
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

const isAbortReason = (reason = null) =>
  reason?.name === "AbortError" ||
  reason?.code === "ABORT_ERR" ||
  reason?.code === "ERR_ABORTED" ||
  reason?.code === "E_Http_Aborted" ||
  reason?.error?.name === "AbortError" ||
  reason?.error?.code === "ABORT_ERR" ||
  reason?.error?.code === "ERR_ABORTED" ||
  reason?.error?.code === "E_Http_Aborted";

const Throw_If_Aborted = (signal = null, reason = null) => {
  if (!signal?.aborted && !isAbortReason(reason)) return;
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
  const { timeoutMs = Timeout_Default_Ms, includePulls = true, Hermes = null, session = null, signal = null } = options;
  Throw_If_Aborted(signal);
  const requestBody = Build_Ls_Refs_Body({ includePulls });
  if (Hermes?.request && !isLoopbackHost(baseUrl)) {
    const reqHeaders = Build_Request_Headers(
      {
        "Git-Protocol": "version=2",
        "Content-Type": Upload_Pack_Request,
        Accept: Upload_Pack_Result
      },
      session
    );
    const res = await Hermes.request(`${baseUrl}/git-upload-pack`, {
      method: "POST",
      body: requestBody,
      headers: reqHeaders,
      cookieJar: session?.cookieJar?.size > 0 ? session.cookieJar : null,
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
  const session = Read_Host_Session(baseUrl, Hermes);
  const requestDirect = async (activeSession, useV2) => {
    Throw_If_Aborted(signal);
    const reqHeaders = Build_Request_Headers(useV2 ? { "Git-Protocol": "version=2", Accept: Accept_V2 } : {}, activeSession);
    const reqOpts = { timeout: timeoutMs, buffer: true, retries: 0, etag, lastModified, headers: reqHeaders, signal };
    if (activeSession?.cookieJar?.size > 0) reqOpts.cookieJar = activeSession.cookieJar;
    try {
      const result = await Hermes.request(target, reqOpts);
      Throw_If_Aborted(signal, result);
      return result;
    } catch (err) {
      Throw_If_Aborted(signal, err);
      return null;
    }
  };

  let res = await requestDirect(session?.cookieJar?.size > 0 ? session : null, v2Allowed);
  let status = Number(res?.status) || 0;
  let rawText = res?.body ? Decode_Response_Text(res.body) : "";
  if (res && isWafChallenge(status, rawText, res.headers) && Morpheus?.withPage) {
    Throw_If_Aborted(signal);
    const solved = await Solve_Waf_Session({ targetUrl: baseUrl.replace(/\.git$/i, ""), Hermes, Morpheus, Hades });
    Throw_If_Aborted(signal);
    if (solved.ok && solved.session?.cookieJar) {
      res = await requestDirect(solved.session, v2Allowed);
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
      session,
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
      session,
      status
    };
  }

  if (status === 0 || status >= 500) Note_Direct_Outcome(baseUrl, false);
  return {
    responseObj: null,
    viaHermes: true,
    session,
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
  let directSession = null;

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
        directSession = directAttempt.session;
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
      parsed = await Fetch_Refs_V2(baseUrl, { timeoutMs, includePulls, Hermes: viaHermes ? Hermes : null, session: directSession, signal });
    } catch (err) {
      Throw_If_Aborted(signal, err);
    }
  }

  if (!parsed) {
    if (v2Capable) {
      Throw_If_Aborted(signal);
      Protocol_V2_Refused_Origin.add(origin);
      Hades?.D?.("仓库服务端未回传增量引用清单，后续按全量报文检查连通性");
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
  Probe_Repo_Refs
};
