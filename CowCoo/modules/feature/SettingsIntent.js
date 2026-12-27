const Settings_Intent_Max_Length = 48;
const Settings_Intent_Body_Max_Length = 24;
const Settings_Prefix_Reg = /^#咕咕牛\s*设\s*置/i;
const Settings_Complexity_Reg = /[\r\n。！？!?，,；;]|https?:\/\/|www\./i;
const Settings_Key_Reg = /ai|彩蛋|横屏|净化等级|渲染精度|sr18|原图拦截|官方立绘|图源|图库|接管更新|解算器|解码器|B站解析|快手解析|抖音解析|视频解析/gi;
const Settings_Conflict_Value_Reg = /开启[\s\S]*关闭|关闭[\s\S]*开启/;

const Settings_Candidate_Values = [
  ["ai", ["开启", "关闭"]],
  ["彩蛋", ["开启", "关闭"]],
  ["横屏", ["开启", "关闭"]],
  ["净化等级", ["0", "1", "2"]],
  ["渲染精度", ["100", "200", "500"]],
  ["SR18", ["开启", "关闭"]],
  ["原图拦截", ["开启", "关闭"]],
  ["官方立绘", ["开启", "关闭"]],
  ["图源", ["M0", "M1", "M2", "M1+M0", "M2+M0"]],
  ["图库", ["M0", "M1", "M2"]],
  ["接管更新", ["开启", "关闭"]],
  ["解算器", ["开启", "关闭"]],
  ["视频解析", ["开启", "关闭"]],
  ["B站解析", ["开启", "关闭"]],
  ["快手解析", ["开启", "关闭"]],
  ["抖音解析", ["开启", "关闭"]]
];

const Settings_Command_Candidates = [
  "#咕咕牛设置",
  ...Settings_Candidate_Values.flatMap(([key, values]) => values.map((value) => `#咕咕牛设置${key}${value}`))
];

const Extract_Simple_Settings_Body = (rawMsg) => {
  const text = String(rawMsg ?? "").trim();
  if (!text || text.length > Settings_Intent_Max_Length || Settings_Complexity_Reg.test(text)) return null;
  const prefix = text.match(Settings_Prefix_Reg);
  if (!prefix) return null;
  const body = text.slice(prefix[0].length).trim();
  if (body.length > Settings_Intent_Body_Max_Length) return null;
  if (body && body.split(/\s+/).length > 2) return null;
  if ((body.match(Settings_Key_Reg) ?? []).length > 1) return null;
  if (Settings_Conflict_Value_Reg.test(body)) return null;
  return body;
};

export function SettingsIntent(ctx = {}) {
  const { AgentSource = null, HotModule = null, Ananke, Hermes, Cerberus, getCore = null } = ctx;
  const Settings_Of = () => (typeof ctx.SettingsSource === "function" ? ctx.SettingsSource() : ctx.SettingsSource) ?? null;
  let cachedAgent = null;
  let cachedAgentVersion = null;

  const Current_Agent_Version = () => {
    const snap = HotModule?.snapshot?.()?.agents;
    if (!snap) return null;
    return `${snap.gen ?? 0}:${snap.moiraiGen ?? 0}:${snap.reloadSeq ?? 0}:${snap.path ?? ""}`;
  };

  const Resolve_Agent = async () => {
    if (typeof AgentSource === "function") {
      try {
        return await AgentSource();
      } catch {
        return null;
      }
    }
    if (!HotModule?.load) return null;
    const version = Current_Agent_Version();
    if (cachedAgent && version && version === cachedAgentVersion) return cachedAgent;
    try {
      const mod = await HotModule.load("agents");
      const factory = mod?.Agent ?? mod?.default?.Agent;
      if (typeof factory !== "function") {
        cachedAgent = null;
        cachedAgentVersion = null;
        return null;
      }
      cachedAgent?.dispose?.();
      cachedAgent = factory({ Ananke, Hermes, Cerberus, getCore });
      cachedAgentVersion = Current_Agent_Version() || version;
      return cachedAgent;
    } catch {
      cachedAgent = null;
      cachedAgentVersion = null;
      return null;
    }
  };

  const Settings_Intent_Spec = {
    intentSpecVersion: "cowcoo.settings.v2",
    confidenceThreshold: 0.82,
    maxTokens: 192,
    writeIntents: new Set(["set"]),
    intentTimeoutMs: 4500,
    intentCacheTTL: 60000,
    candidateMinScore: 0.16,
    candidateLimit: 5,
    commandCandidates: Settings_Command_Candidates,
    prompt: {
      system: "你是咕咕牛设置指令纠错器。输入已经通过简单命令检查。你只处理多余空格、异常符号、字母误写、错别字和轻微不对版，不能发明设置项，不能根据上下文代替用户做决定。",
      outputSchema: {
        intent: "set | panel | none",
        confidence: "0 到 1 的数字",
        key: "set 时使用的设置项原名，panel/none 时为 null",
        value: "set 时使用的原始设置值，panel/none 时为 null"
      },
      extraRequirements: [
        "设置项仅允许 ai、彩蛋、横屏、净化等级、渲染精度、SR18、原图拦截、官方立绘、图源、图库、接管更新、解算器、视频解析、B站解析、快手解析、抖音解析。",
        "开关值仅输出开启或关闭；净化等级为0到2；渲染精度为100到500；图源为M0、M1、M2、M1+M0或M2+M0。",
        "只纠正指令本身的轻微差异，不删除自然语言内容，不执行设置之外的请求。",
        "无法可靠对应唯一设置项和值时输出none，置信度不得超过0.5。"
      ]
    },
    schema: {
      type: "object",
      required: ["intent", "confidence"],
      oneOf: [
        {
          properties: {
            intent: { const: "set" },
            confidence: { type: "number" },
            key: { type: "string" },
            value: { type: "string" }
          },
          required: ["intent", "confidence", "key", "value"]
        },
        {
          properties: {
            intent: { enum: ["panel", "none"] },
            confidence: { type: "number" }
          }
        }
      ]
    },
    validate(data) {
      if (data?.intent === "panel" || data?.intent === "none") return true;
      if (data?.intent !== "set") return false;
      return Settings_Of()?.Validate_Setting_Value(data?.key, data?.value) ?? false;
    }
  };

  const Resolve = async (e, rawMsg, rawLogger) => {
    if (!e?.isMaster) return false;
    const body = Extract_Simple_Settings_Body(rawMsg);
    const settings = Settings_Of();
    if (body === null || !settings) return false;
    const agent = await Resolve_Agent();
    if (!agent?.classifyIntent) return false;
    const res = await agent.classifyIntent(Settings_Intent_Spec, rawMsg, { logger: rawLogger });
    if (!res?.ok || !res.data || res.data.intent === "none") return false;
    if (res.data.intent === "panel") return body ? false : settings.MBTOpsDeck(e, "", rawLogger);
    if (res.data.intent !== "set" || !body) return false;
    return settings.MutateSubState(e, String(res.data.key).toLowerCase(), res.data.value, rawLogger);
  };

  return { Resolve };
}

export default { SettingsIntent };
