const Build_Failure = (code = "", message = "", status = 0, headers = {}) => ({ ok: false, status, text: "", headers, error: { code, message } });

export function HTTP_Fides(options = {}) {
  const { Hermes = null, jar = null, timeoutMs = 20000, signal = null, userAgent = "", getUserAgent = null } = options;
  let closed = false;

  const Send = async (method = "GET", url = "", body = null, extraHeaders = {}) => {
    if (closed) return Build_Failure("E_Http_Closed", "请求会话已经关闭");
    if (typeof Hermes?.request !== "function") return Build_Failure("E_Hermes_Unavailable", "网络请求模块加载失败");
    if (signal?.aborted) return Build_Failure("E_Http_Aborted", "请求已取消");
    const headers = { ...extraHeaders };
    const activeUserAgent = typeof getUserAgent === "function" ? getUserAgent() : userAgent;
    if (activeUserAgent && !Object.keys(headers).some((key) => key.toLowerCase() === "user-agent")) {
      headers["User-Agent"] = activeUserAgent;
    }
    const request = {
      method,
      headers,
      timeout: timeoutMs,
      retries: 0,
      followRedirects: true,
      allowPrivate: false,
      buffer: false,
      signal
    };
    if (body !== null) request.body = body;
    if (jar) request.cookieJar = jar;
    try {
      const response = await Hermes.request(url, request);
      if (response?.success !== true) {
        return Build_Failure(String(response?.error?.code || "E_Http_Failed"), String(response?.error?.message || "请求失败"), Number(response?.status) || 0, response?.headers || {});
      }
      return { ok: true, status: Number(response.status) || 0, text: String(response.body ?? ""), headers: response.headers || {}, error: null };
    } catch (error) {
      return Build_Failure("E_Http_Thrown", String(error?.message || "请求失败"));
    }
  };

  return {
    get: async (url = "") => await Send("GET", url),
    post: async (url = "", body = "", headers = {}) => await Send("POST", url, body, { "Content-Type": "application/x-www-form-urlencoded", ...headers }),
    cookies: () => (typeof jar?.toJSON === "function" ? jar.toJSON() : {}),
    close: () => {
      closed = true;
    }
  };
}
