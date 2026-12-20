import path from "node:path";
import fs from "node:fs";

const Resolve_Ci_Behavior = (workflowName = "") => {
  const text = String(workflowName || "").toLowerCase();
  if (/release|publish|deploy|ship/.test(text)) return "发布";
  if (/build|compile|bundle|package/.test(text)) return "构建";
  if (/test|spec|e2e/.test(text)) return "测试";
  if (/check|verify|lint|scan|audit/.test(text)) return "检查";
  if (/integrat/.test(text)) return "集成";
  return "执行";
};

export const Event_Rule_Table = [
  {
    name: "release-rule",
    isMatch: (facts) => facts.eventType === "release",
    Resolve_Theme: () => ({
      badgeColor: "#f59e0b",
      badgeShadow: "#b45309",
      badgeLabel: "NEW RELEASE",
      cardBorder: "#fae8b4",
      cardShadow: "#eed38f",
      cardBg: "linear-gradient(180deg,#ffffff 0%,#fffdf5 100%)"
    }),
    Format_Headline: (facts) => facts.data?.title || `新版本发布 ${facts.data?.tag || ""}`,
    Format_Summary: (facts) => facts.data?.body || facts.data?.content || "还没有发布日志"
  },
  {
    name: "commit-rule",
    isMatch: (facts) => facts.eventType === "commit",
    Resolve_Theme: () => ({
      badgeColor: "#0077ff",
      badgeShadow: "#0056b8",
      badgeLabel: "代码推送",
      cardBorder: "#d1e2f8",
      cardShadow: "#c2d7f3",
      cardBg: "linear-gradient(180deg,#ffffff 0%,#f3f7fd 100%)"
    }),
    Format_Headline: (facts) => facts.data?.title || "代码更新提交",
    Format_Summary: (facts) => facts.data?.content || facts.data?.summary || ""
  },
  {
    name: "bot-pr-rule",
    isMatch: (facts) => facts.eventType === "bot_pr_digest",
    Resolve_Theme: () => ({
      badgeColor: "#6366f1",
      badgeShadow: "#4338ca",
      badgeLabel: "BOT PR",
      cardBorder: "#dcdcfd",
      cardShadow: "#c9c8f5",
      cardBg: "linear-gradient(180deg,#ffffff 0%,#f6f6ff 100%)"
    }),
    Format_Headline: (facts) => facts.data?.title || `机器人合并请求 ${facts.data?.count || 0} 个`,
    Format_Summary: (facts) => facts.data?.summary || ""
  },
  {
    name: "pull-request-rule",
    isMatch: (facts) => facts.eventType === "pull_request",
    Resolve_Theme: () => ({
      badgeColor: "#8b5cf6",
      badgeShadow: "#703ee8",
      badgeLabel: "合并请求",
      cardBorder: "#e4d8fb",
      cardShadow: "#d4c2f6",
      cardBg: "linear-gradient(180deg,#ffffff 0%,#f9f6fe 100%)"
    }),
    Format_Headline: (facts) => facts.data?.title || `合并请求 #${facts.data?.prId || ""}`,
    Format_Summary: (facts) =>
      facts.data?.sourceBranch || facts.data?.targetBranch
        ? `分支变更: ${facts.data?.sourceBranch || "branch"} ➔ ${facts.data?.targetBranch || "master"}`
        : facts.data?.summary || ""
  },
  {
    name: "ci-build-rule",
    isMatch: (facts) => facts.eventType === "build" || facts.eventType === "ci",
    Resolve_Theme: (facts) => {
      const statusText = String(facts.data?.status || "").toLowerCase();
      const isFailed = statusText === "failing" || statusText === "failed" || statusText === "failure";
      const isRunning = statusText === "running" || statusText === "pending" || statusText === "in_progress" || statusText === "queued";
      const behaviorLabel = Resolve_Ci_Behavior(facts.data?.workflowName);
      return {
        badgeColor: isFailed ? "#ef4444" : isRunning ? "#f59e0b" : "#10b981",
        badgeShadow: isFailed ? "#b91c1c" : isRunning ? "#b45309" : "#059669",
        badgeLabel: facts.eventType === "build" ? "构建任务" : `CI ${behaviorLabel}`,
        cardBorder: isFailed ? "#fecaca" : isRunning ? "#fde68a" : "#cbeede",
        cardShadow: isFailed ? "#fca5a5" : isRunning ? "#fcd34d" : "#b3e4cb",
        cardBg: isFailed ? "linear-gradient(180deg,#ffffff 0%,#fff5f5 100%)" : isRunning ? "linear-gradient(180deg,#ffffff 0%,#fffbeb 100%)" : "linear-gradient(180deg,#ffffff 0%,#f3fcf7 100%)"
      };
    },
    Format_Headline: (facts) => {
      const statusText = String(facts.data?.status || "").toLowerCase();
      const statusLabel = statusText === "failing" || statusText === "failed" || statusText === "failure" ? "失败" : statusText === "running" || statusText === "pending" || statusText === "in_progress" || statusText === "queued" ? "运行中" : "已通过";
      return `${facts.data?.workflowName || "流水线"} · ${statusLabel}`;
    },
    Format_Summary: (facts) => `运行耗时: ${facts.data?.duration || "1m"} · 触发提交: ${facts.data?.sha || "HEAD"}`
  },
  {
    name: "default-rule",
    isMatch: () => true,
    Resolve_Theme: () => ({
      badgeColor: "#64748b",
      badgeShadow: "#475569",
      badgeLabel: "GIT EVENT",
      cardBorder: "#e2e8f0",
      cardShadow: "#cbd5e1",
      cardBg: "linear-gradient(180deg,#ffffff 0%,#f8fafc 100%)"
    }),
    Format_Headline: (facts) => facts.data?.title || "Git 仓库动态",
    Format_Summary: (facts) => facts.data?.content || "动态更新"
  }
];

export function Resolve_Event_Rule(facts = {}) {
  for (const rule of Event_Rule_Table) {
    if (rule.isMatch(facts)) {
      return {
        name: rule.name,
        theme: rule.Resolve_Theme(facts),
        headline: rule.Format_Headline(facts),
        summary: rule.Format_Summary(facts)
      };
    }
  }
  return Event_Rule_Table[Event_Rule_Table.length - 1];
}

export const Provider_Rule_Table = [
  { provider: "github", label: "GitHub", codeIcon: "github.png", brandBg: "#181d28", border: "#2f384a" },
  { provider: "gitee", label: "Gitee 码云", codeIcon: "gitee.png", brandBg: "#c71d23", border: "#991b1b" },
  { provider: "gitea", label: "Gitea", codeIcon: "gitea.png", brandBg: "#609926", border: "#3f6212" },
  { provider: "gitlab", label: "GitLab", codeIcon: "gitlab.png", brandBg: "#fc6d26", border: "#c2410c" },
  { provider: "gitcode", label: "GitCode", codeIcon: "gitcode.png", brandBg: "#0084ff", border: "#0369a1" },
  { provider: "cnb", label: "CNB 腾讯", codeIcon: "cnb.png", brandBg: "#2563eb", border: "#1d4ed8" },
  { provider: "generic", label: "Git", codeIcon: "git.png", brandBg: "#f05032", border: "#c2410c" }
];

export function Resolve_Provider_Rule(providerName = "") {
  const norm = String(providerName || "").trim().toLowerCase();
  for (const rule of Provider_Rule_Table) {
    if (rule.provider === norm) return rule;
  }
  return Provider_Rule_Table[Provider_Rule_Table.length - 1];
}

export function Locate_Resource_Path(relativePath = "", resourcesRoot = "") {
  const root = resourcesRoot || process.cwd();
  const candidates = [
    path.join(root, "resources", relativePath),
    path.join(root, "CowCoo", "resources", relativePath),
    path.resolve(process.cwd(), "resources", relativePath),
    path.resolve(process.cwd(), "CowCoo", "resources", relativePath)
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export function Build_Provider_Fallback(rule) {
  const resolvedRule = typeof rule === "string" ? Resolve_Provider_Rule(rule) : rule;
  return `<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="${resolvedRule.brandBg}"/><text x="8" y="11" fill="#fff" font-size="8" font-weight="bold" text-anchor="middle">${resolvedRule.label[0]}</text></svg>`;
}

export function Create_Provider_Adapter(providerName, resourcesRoot) {
  const rule = Resolve_Provider_Rule(providerName);
  return {
    provider: rule.provider,
    label: rule.label,
    brandBg: rule.brandBg,
    border: rule.border,
    Resolve_Icon: () => Load_Provider_Icon(rule, resourcesRoot)
  };
}

const Cached_Icon_Map = new Map();

export function Load_Provider_Icon(rule, resourcesRoot = "") {
  const providerKey = typeof rule === "string" ? rule : rule.provider;
  const resolvedRule = typeof rule === "string" ? Resolve_Provider_Rule(rule) : rule;
  if (Cached_Icon_Map.has(providerKey)) {
    return Cached_Icon_Map.get(providerKey);
  }

  let markup = "";
  if (resolvedRule.codeIcon) {
    const pngPath = Locate_Resource_Path(path.join("picture", "code", resolvedRule.codeIcon), resourcesRoot);
    try {
      if (pngPath) {
        const base64 = fs.readFileSync(pngPath).toString("base64");
        markup = `<img class="provider-logo" src="data:image/png;base64,${base64}" alt="${resolvedRule.label}" style="width:100%;height:100%;object-fit:contain;display:block;">`;
      }
    } catch {}
  }

  if (!markup) {
    markup = Build_Provider_Fallback(resolvedRule);
  }

  Cached_Icon_Map.set(providerKey, markup);
  return markup;
}

let Cached_Octocat_Markup = "";

export function Load_Octocat_Icon(resourcesRoot = "") {
  if (Cached_Octocat_Markup) {
    return Cached_Octocat_Markup;
  }

  const pngPath = Locate_Resource_Path(path.join("picture", "code", "github.png"), resourcesRoot);
  try {
    if (pngPath) {
      const base64 = fs.readFileSync(pngPath).toString("base64");
      Cached_Octocat_Markup = `<img class="footer-octocat" src="data:image/png;base64,${base64}" alt="GitHub">`;
    }
  } catch {}

  return Cached_Octocat_Markup;
}

export default {
  Event_Rule_Table,
  Resolve_Event_Rule,
  Provider_Rule_Table,
  Resolve_Provider_Rule,
  Locate_Resource_Path,
  Build_Provider_Fallback,
  Load_Provider_Icon,
  Load_Octocat_Icon,
  Create_Provider_Adapter
};
