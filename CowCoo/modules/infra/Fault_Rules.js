export const Fault_Decision_Rows = [
  [/\b403\b|\b429\b|HTTP_STATUS_4(?:03|29)|E_Http_Gitcode_Gate/i, "节点限流"],
  [/\b5\d\d\b|HTTP_STATUS_5\d\d|E_Http_Breaker_Open|RPC failed|index-pack failed|early EOF|remote end hung up|unexpected disconnect/i, "传输中断"],
  [/TLS|SSL_read|schannel|gnutls|handshake|SSL_ERROR|E_Http_Tls/i, "TLS 握手失败"],
  [/Could not resolve|Failed to connect|Connection refused|Connection was reset|network is unreachable|unable to access|Could not read from remote|E_Http_(?:Dns|Network|Proxy_Tunnel)/i, "打不开目标仓库"],
  [/timed out|timeout|E_Http_(?:Total|Connect|Header|Idle)_Timeout/i, "等待超时"]
];

export const Fault_Diag_Rows = [
  { regex: /early EOF/i, label: "early EOF (服务端提前断开/数据不完整)" },
  { regex: /index-pack failed/i, label: "index-pack failed (索引包损坏或内存不足)" },
  { regex: /unpack-objects failed/i, label: "unpack-objects failed (解包失败)" },
  { regex: /write error|No space left|磁盘已满/i, label: "磁盘空间不足" },
  { regex: /out of memory|memory exhausted/i, label: "内存不足" },
  { regex: /Authentication failed|401 Unauthorized/i, label: "登录验证失败 (Token 或权限不足)" },
  { regex: /403 Forbidden/i, label: "403 拒绝访问" },
  { regex: /RPC failed; curl \d+/i, label: "RPC/cURL 传输层错误" },
  { regex: /unexpected disconnect while reading sideband packet/i, label: "HTTP/2 数据包断开 (可以改用 HTTP/1.1)" },
  { regex: /schannel|gnutls|SSL\/TLS connection failed|SSL connect error/i, label: "TLS 握手失败 (schannel/gnutls/节点不可达)" },
  { regex: /SSL certificate problem/i, label: "SSL 证书验证失败" },
  { regex: /Could not resolve host/i, label: "DNS 解析失败" },
  { regex: /Connection refused/i, label: "连接被拒绝" },
  { regex: /timed out/i, label: "连接/读取超时" }
];

export function Fault_Verdict_Of(raw) {
  const text =
    typeof raw === "string"
      ? raw
      : raw && typeof raw === "object"
        ? [raw.status ? `HTTP ${raw.status}` : "", raw.code, raw.error?.code, raw.message, raw.error?.message].filter(Boolean).join(" ")
        : String(raw ?? "");
  if (!text) return null;
  for (const [pat, reason] of Fault_Decision_Rows) {
    if (pat.test(text)) return reason;
  }
  return null;
}

export function Fault_Diag_Of(raw) {
  for (const row of Fault_Diag_Rows) {
    if (row.regex.test(raw)) return row.label;
  }
  return null;
}

export default { Fault_Decision_Rows, Fault_Diag_Rows, Fault_Verdict_Of, Fault_Diag_Of };
