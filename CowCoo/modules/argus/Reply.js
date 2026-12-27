export const Challenge_Codes = Object.freeze([1034, 10035, 5003]);
export const Auth_Expired_Codes = Object.freeze([-1, -100, -101, -10001, 1001, 10001, 10103]);

export function Classify_Reply(res, options = {}) {
  const { softRisk = false, retcodes, challengeCodes = Challenge_Codes } = options;
  const retcode = Number(res?.retcode);
  const base = { risk: false, auth: false, kind: "", retcode, challenge: false, reason: "" };
  if (!res || typeof res !== "object") return base;
  if (Auth_Expired_Codes.includes(retcode)) {
    return { ...base, auth: true, kind: "auth", reason: `米游社登录失效码 ${retcode}` };
  }
  const codeList = Array.isArray(retcodes) ? retcodes.map(Number) : Array.isArray(challengeCodes) ? challengeCodes.map(Number) : [...Challenge_Codes];
  if (codeList.includes(retcode)) {
    return { ...base, risk: true, kind: "retcode", challenge: true, reason: `米游社风控码 ${retcode}` };
  }
  const data = res.data && typeof res.data === "object" ? res.data : {};
  const isRiskFlag = data.is_risk === true || res.is_risk === true;
  const hasGtResult = (data.gt_result !== undefined && data.gt_result !== null) || (res.gt_result !== undefined && res.gt_result !== null);
  if (softRisk === true && retcode === 0 && (isRiskFlag || hasGtResult)) {
    return { ...base, risk: true, kind: isRiskFlag ? "soft_risk" : "gt_result", challenge: true, reason: isRiskFlag ? "米游社软风控" : "米游社验证结果" };
  }
  return base;
}

export default { Classify_Reply, Challenge_Codes, Auth_Expired_Codes };
