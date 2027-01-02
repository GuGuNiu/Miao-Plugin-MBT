import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Resolve_Event_Rule, Resolve_Provider_Rule, Create_Provider_Adapter, Load_Octocat_Icon } from "./Rules.js";
import { Generate_Pixel_Avatar, Generate_Bot_Avatar } from "./AvatarPainter.js";
import { Parse_Diff_Preview } from "./DiffPreview.js";
import { Resolve_Hades } from "../infra/Hades.js";

const Bot_Author_Pattern = /(?:^\[bot\]$|\[bot\]$|-bot$|^dependabot|^renovate|^github-actions|^pre-commit-ci|^greenkeeper|^snyk-bot|^allcontributors|^imgbot|^codefactor|^deepsource)/i;

function Is_Bot_Author(name = "") {
  return Bot_Author_Pattern.test(String(name ?? "").trim());
}

function Resolve_Fallback_Avatar(name = "") {
  return Is_Bot_Author(name) ? Generate_Bot_Avatar(name) : Generate_Pixel_Avatar(name);
}

const Max_Summary_Chars = 260;
const Max_Timeline_Commits = 15;
const Max_Commit_Files = 20;
const Max_Diff_Preview_Files = 2;
const Max_Branch_Label_Chars = 32;
const Max_Stacked_Branch_Chars = 255;
const Max_Timeline_Head_Chars = 28;
const Max_Pr_Source_Chars = 64;
const Max_File_Branch_Chars = 18;
const Max_Path_Dir_Segments = 5;
const Max_Actor_Stack = 6;
const Max_Meta_Branch_Pills = 2;
const Stacked_Branch_Threshold = 38;

const Res_Base_Url = pathToFileURL(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../resources") + path.sep
).href;

function Escape_Html(value = "") {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function Render_Pr_Pill(mergeMeta = {}) {
  if (!mergeMeta?.isPrMerge) return "";
  const sourceHtml = mergeMeta.sourceRef
    ? `<span title="${Escape_Html(mergeMeta.sourceRef)}" class="timeline-pr-src"><span>${Format_Pr_Source_Label(mergeMeta.sourceRef)}</span></span>`
    : "";
  return `<span class="timeline-pr-pill"><span class="timeline-pr-id">${Escape_Html(mergeMeta.prLabel)}</span>${sourceHtml}</span>`;
}

function Slice_Middle_Text(text = "", maxChars = Max_Branch_Label_Chars) {
  if (text.length <= maxChars) return text;
  if (maxChars <= 3) return `${text.slice(0, Math.max(1, maxChars - 1))}…`;
  const tailLength = Math.ceil((maxChars - 1) / 2);
  const headLength = maxChars - 1 - tailLength;
  return `${text.slice(0, headLength)}…${text.slice(-tailLength)}`;
}

function Cut_Branch_Label(branch = "", maxChars = Max_Branch_Label_Chars) {
  const label = String(branch ?? "").trim();
  if (label.length <= maxChars) return Escape_Html(label);
  if (label.includes("/")) {
    const segments = label.split("/").filter(Boolean);
    if (segments.length >= 3) {
      const collapsed = `${segments[0]}/…/${segments[segments.length - 1]}`;
      if (collapsed.length <= maxChars) return Escape_Html(collapsed);
      const prefixRoom = Math.min(segments[0].length, Math.max(4, Math.floor((maxChars - 3) * 0.4)));
      const tailRoom = Math.max(4, maxChars - prefixRoom - 3);
      return Escape_Html(`${segments[0].slice(0, prefixRoom)}/…/${segments[segments.length - 1].slice(-tailRoom)}`);
    }
    if (segments.length === 2 && segments[0].length + 5 <= maxChars) {
      const prefixLimit = Math.floor(maxChars * 0.45);
      if (segments[0].length <= prefixLimit) {
        const suffixLimit = maxChars - segments[0].length - 1;
        return Escape_Html(`${segments[0]}/${Slice_Middle_Text(segments[1], suffixLimit)}`);
      }
    }
  }
  return Escape_Html(Slice_Middle_Text(label, maxChars));
}

function Format_Pr_Source_Label(sourceRef = "") {
  const text = String(sourceRef ?? "").trim();
  if (!text) return "";
  if (text.includes(" → ")) {
    const [left = "", right = ""] = text.split(" → ");
    return `${Cut_Branch_Label(left, 28)} → ${Cut_Branch_Label(right, 28)}`;
  }
  return Cut_Branch_Label(text, Max_Pr_Source_Chars);
}

function Format_File_Branch(branchText = "") {
  const raw = String(branchText ?? "").trim();
  if (!raw) return "";
  if (!raw.includes(" / ")) {
    return Cut_Branch_Label(raw, Max_File_Branch_Chars);
  }
  const parts = raw.split(" / ").map((part) => part.trim()).filter(Boolean);
  if (parts.length <= 2 && raw.length <= 24) {
    return parts.map((part) => Cut_Branch_Label(part, 14)).join(" / ");
  }
  return `${Cut_Branch_Label(parts[0], 16)} +${parts.length - 1}`;
}

function Is_Primary_Branch(branch = "") {
  return /^(?:main|master)$/i.test(String(branch ?? "").trim());
}

const Release_Channel_Table = {
  release: { tone: "release", label: "正式发布" },
  preview: { tone: "preview", label: "预览发布" }
};

function Resolve_Release_Channel(branch = "") {
  const key = String(branch ?? "").trim().toLowerCase();
  return Release_Channel_Table[key] ?? null;
}

const Branch_Icon_Svg = `<svg class="ref-branch-icon" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="4.5" cy="3.5" r="1.5" stroke="currentColor" stroke-width="1.5"/><circle cx="4.5" cy="12.5" r="1.5" stroke="currentColor" stroke-width="1.5"/><circle cx="11.5" cy="5.5" r="1.5" stroke="currentColor" stroke-width="1.5"/><path d="M4.5 5v6M11.5 7c0 2.2-1.8 2.8-7 3.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;

const Release_Tag_Icon_Svg = `<svg class="release-channel-icon" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M8.1 2.1h4.2a1.6 1.6 0 0 1 1.6 1.6v4.2a1.6 1.6 0 0 1-.47 1.13l-4.2 4.2a1.6 1.6 0 0 1-2.26 0L2.77 8.03a1.6 1.6 0 0 1 0-2.26l4.2-4.2a1.6 1.6 0 0 1 1.13-.47Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="10.7" cy="5.3" r="1.1" fill="currentColor"/></svg>`;

function Render_Branch_Pill(branch = "", primaryOverride = null, maxChars = Max_Branch_Label_Chars, prefix = "") {
  const raw = String(branch || "main").trim() || "main";
  const primary = primaryOverride === null ? Is_Primary_Branch(raw) : primaryOverride;
  return `<span title="${Escape_Html(raw)}" class="ref-pill ${primary ? "ref-pill--base" : "ref-pill--child"}">${Branch_Icon_Svg}<span>${prefix ? Escape_Html(prefix) : ""}${Cut_Branch_Label(raw, maxChars)}</span></span>`;
}

function Render_Release_Channel_Pill(branch = "") {
  const channel = Resolve_Release_Channel(branch);
  if (!channel) return "";
  const raw = String(branch ?? "").trim();
  return `<span title="${Escape_Html(raw)}" class="release-channel-pill release-channel-pill--${channel.tone}">${Release_Tag_Icon_Svg}<span class="release-channel-label">${channel.label}</span></span>`;
}

const Event_Time_Label_Table = {
  release: "发布",
  commit: "提交",
  pull_request: "更新",
  pr: "更新",
  bot_pr_digest: "汇总",
  build: "运行",
  ci: "运行"
};

function Format_Event_Stamp(timestamp) {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(new Date(timestamp));
  const pick = (type) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    date: `${pick("year")}-${pick("month")}-${pick("day")}`,
    clock: `${pick("hour")}:${pick("minute")}`
  };
}

function Format_Event_Age(timestamp) {
  const diff = Date.now() - Number(timestamp);
  if (!(diff > 0) || diff < 60 * 1000) {
    return "刚刚";
  }
  const minutes = Math.floor(diff / (60 * 1000));
  if (minutes < 60) {
    return `${minutes} 分钟前`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} 小时前`;
  }
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days} 天前` : `${Math.floor(days / 30)} 个月前`;
}

function Resolve_Event_Time(eventType, data = {}) {
  const sourceTime = Number(data.publishedAt || data.committedAt || data.updatedAt || data.startedAt) || 0;
  const timestamp = sourceTime || Date.now();
  const stamp = Format_Event_Stamp(timestamp);
  return {
    verb: sourceTime || eventType === "release" ? Event_Time_Label_Table[eventType] ?? "更新" : "检测",
    date: stamp.date,
    clock: stamp.clock,
    ago: Format_Event_Age(timestamp)
  };
}

const Commit_Type_Alias_Table = {
  持续集成: "ci",
  紧急修复: "hotfix",
  热修: "hotfix",
  修复: "fix",
  修正: "fix",
  修补: "fix",
  新增: "feat",
  添加: "feat",
  特性: "feat",
  文档: "docs",
  样式: "style",
  格式: "style",
  重构: "refactor",
  性能: "perf",
  优化: "perf",
  测试: "test",
  构建: "build",
  打包: "build",
  编译: "build",
  部署: "deploy",
  发布: "deploy",
  上线: "deploy",
  回滚: "revert",
  回退: "revert",
  撤销: "revert",
  杂项: "chore",
  维护: "chore",
  清理: "chore"
};

const Commit_Gitmoji_Type_Map = {
  feat: [
    "✨", ":sparkles:", "🎉", ":tada:", "💥", ":boom:", "♿", ":wheelchair:",
    "🚸", ":children_crossing:", "🚩", ":triangular_flag_on_post:", "🛂", ":passport_control:",
    "👔", ":necktie:", "🧵", ":thread:", "🦺", ":safety_vest:", "✈", ":airplane:",
    "🌐", ":globe_with_meridians:", "📈", ":chart_with_upwards_trend:", "🥚", ":egg:"
  ],
  fix: ["🐛", ":bug:", "🔒", ":lock:", "🚨", ":rotating_light:", "🥅", ":goal_net:", "🩹", ":adhesive_bandage:"],
  hotfix: ["🚑", ":ambulance:"],
  perf: ["⚡", ":zap:"],
  style: ["🎨", ":art:", "💄", ":lipstick:", "📱", ":iphone:", "💫", ":dizzy:"],
  refactor: [
    "♻", ":recycle:", "🔥", ":fire:", "👽", ":alien:", "🚚", ":truck:",
    "🏗", ":building_construction:", "🏷", ":label:", "🗑", ":wastebasket:", "⚰", ":coffin:"
  ],
  docs: ["📝", ":memo:", "✏", ":pencil2:", "📄", ":page_facing_up:", "💡", ":bulb:", "💬", ":speech_balloon:"],
  test: [
    "✅", ":white_check_mark:", "🤡", ":clown_face:", "📸", ":camera_flash:",
    "⚗", ":alembic:", "🧪", ":test_tube:", "🩺", ":stethoscope:"
  ],
  build: [
    "⬆", ":arrow_up:", "⬇", ":arrow_down:", "📌", ":pushpin:", "➕", ":heavy_plus_sign:",
    "➖", ":heavy_minus_sign:", "📦", ":package:", "🧱", ":bricks:"
  ],
  ci: ["💚", ":green_heart:", "👷", ":construction_worker:"],
  deploy: ["🚀", ":rocket:"],
  chore: [
    "👥", ":busts_in_silhouette:", "🔐", ":closed_lock_with_key:", "🔖", ":bookmark:",
    "🚧", ":construction:", "🔧", ":wrench:", "🔨", ":hammer:", "💩", ":poop:",
    "🔀", ":twisted_rightwards_arrows:", "🍱", ":bento:", "🍻", ":beers:",
    "🔊", ":loud_sound:", "🔇", ":mute:", "🙈", ":see_no_evil:", "🌱", ":seedling:",
    "🧐", ":monocle_face:", "🧑‍💻", ":technologist:", "💸", ":money_with_wings:"
  ],
  revert: ["⏪", ":rewind:"]
};

const Commit_Gitmoji_Alias_Map = Object.fromEntries(
  Object.entries(Commit_Gitmoji_Type_Map).flatMap(([type, aliases]) => aliases.map((alias) => [alias, type]))
);

const Commit_Type_Leading = String.raw`^[\s【\[（(「『]*`;

const Commit_Type_Tail = String.raw`(?:[(（【\[]([^)）】\]]*)[)）】\]])?[!！]?[\]】）)」』]*[\s:：=＝\-—－·.、。|/]*`;

const Commit_Type_Reg = new RegExp(
  `${Commit_Type_Leading}(feat|fix|hotfix|ci|build|refactor|perf|docs|test|style|chore|revert|deploy)(?![A-Za-z0-9_])${Commit_Type_Tail}`,
  "i"
);

const Commit_Type_Alias_Keys = Object.keys(Commit_Type_Alias_Table).sort((left, right) => right.length - left.length);

const Commit_Type_Alias_Reg = new RegExp(`${Commit_Type_Leading}(${Commit_Type_Alias_Keys.join("|")})了?${Commit_Type_Tail}`);

const Commit_Type_Leading_Reg = new RegExp(Commit_Type_Leading);
const Commit_Type_Tail_Reg = new RegExp(`^${Commit_Type_Tail}`);
const Commit_Gitmoji_Shortcode_Reg = /^:[A-Za-z0-9_+-]+:/;
const Commit_Grapheme_Segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("und", { granularity: "grapheme" }) : null;

const Commit_Type_Resolver_List = [
  [Commit_Type_Reg, (matched) => matched[1].toLowerCase()],
  [Commit_Type_Alias_Reg, (matched) => Commit_Type_Alias_Table[matched[1]] ?? ""]
];

function Resolve_Gitmoji_Type(text = "") {
  const leadingLength = Commit_Type_Leading_Reg.exec(text)?.[0].length ?? 0;
  const prefix = text.slice(leadingLength);
  const shortcodeMatched = Commit_Gitmoji_Shortcode_Reg.exec(prefix);
  let token = shortcodeMatched?.[0] ?? "";
  if (!token && Commit_Grapheme_Segmenter) {
    token = Commit_Grapheme_Segmenter.segment(prefix)[Symbol.iterator]().next().value?.segment ?? "";
  }
  const lookupKey = token.startsWith(":") ? token.toLowerCase() : token.replace(/[\uFE0E\uFE0F]/g, "");
  const type = Commit_Gitmoji_Alias_Map[lookupKey] ?? "";
  if (!type) {
    return null;
  }
  const tailMatched = Commit_Type_Tail_Reg.exec(prefix.slice(token.length));
  const message = tailMatched ? text.slice(leadingLength + token.length + tailMatched[0].length).trim() : "";
  if (!message) {
    return null;
  }
  return { type, scope: (tailMatched[1] ?? "").trim(), message };
}

function Match_Commit_Type_Resolver(source = "") {
  for (const [pattern, resolveType] of Commit_Type_Resolver_List) {
    const matched = pattern.exec(source);
    if (!matched) {
      continue;
    }
    const message = source.slice(matched[0].length).trim();
    if (!message) {
      continue;
    }
    return {
      type: resolveType(matched),
      scope: (matched[2] ?? "").trim(),
      message
    };
  }
  return null;
}

export function Split_Commit_Type(text = "") {
  const source = String(text ?? "");
  const gitmojiParts = Resolve_Gitmoji_Type(source);
  if (gitmojiParts) {
    const matched = Commit_Type_Reg.exec(gitmojiParts.message);
    if (matched) {
      const message = gitmojiParts.message.slice(matched[0].length).trim();
      if (message) {
        return {
          type: matched[1].toLowerCase(),
          scope: (matched[2] ?? "").trim(),
          message
        };
      }
    }
    return gitmojiParts;
  }
  return Match_Commit_Type_Resolver(source) || { type: "", scope: "", message: source.trim() };
}

function Resolve_Badge_Tone(eventType = "", data = {}) {
  if (eventType === "release") {
    return "release";
  }
  if (eventType === "pull_request" || eventType === "pr" || eventType === "bot_pr_digest") {
    return data.merged ? "merge" : data.state === "closed" ? "closed" : "pr";
  }
  if (eventType === "build" || eventType === "ci") {
    return data.status === "failing" || data.status === "failed" ? "ci-fail" : "ci-pass";
  }
  return "push";
}

function Resolve_Header_Tone(eventType = "", data = {}) {
  if (eventType === "release") {
    return "release";
  }
  if (eventType === "pull_request" || eventType === "pr" || eventType === "bot_pr_digest") {
    return "pr";
  }
  if (eventType === "build" || eventType === "ci") {
    return data.status === "failing" || data.status === "failed" ? "ci-fail" : "ci-pass";
  }
  const { type } = Split_Commit_Type(data.title || data.content || "");
  return type === "fix" || type === "hotfix" ? "fix" : type === "feat" ? "feat" : "";
}

function Format_Byte_Size(bytes = 0) {
  const value = Number(bytes) || 0;
  return value >= 1024 * 1024 * 1024
    ? `${(value / 1024 / 1024 / 1024).toFixed(1)} GB`
    : value >= 1024 * 1024
      ? `${(value / 1024 / 1024).toFixed(1)} MB`
      : value >= 1024
        ? `${value >= 10240 ? (value / 1024).toFixed(0) : (value / 1024).toFixed(1)} KB`
        : value > 0
          ? `${value} B`
          : "";
}

function Format_Plain_Body(text = "") {
  const flattened = String(text ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:Co-Authored-By|Signed-off-by|Reviewed-by|Change-Id)\s*:.*$/gim, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/#{2,6}\s*/g, " ")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/(^|\s)[*_]([^*_]+)[*_]/g, "$1$2")
    .replace(/^\s*[-*+]\s+/gm, "· ")
    .replace(/^\s*>\s?/gm, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
  return flattened.length > Max_Summary_Chars ? `${flattened.slice(0, Max_Summary_Chars).trimEnd()}…` : flattened;
}

function Render_Markdown_Inline(text = "") {
  const codeSpans = [];
  let html = Escape_Html(text)
    .replace(/`([^`\n]+)`/g, (_, code) => {
      const slot = codeSpans.length;
      codeSpans.push(`<code class="md-code">${code}</code>`);
      return `\u0000${slot}\u0000`;
    })
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, '<a class="md-link" href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/__([^_]+)__/g, "<strong>$1</strong>")
    .replace(/~~([^~]+)~~/g, "<del>$1</del>")
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?![\w*])/g, "$1<em>$2</em>")
    .replace(/(^|[^_\w])_([^_\n]+)_(?![\w_])/g, "$1<em>$2</em>");
  return html.replace(/\u0000(\d+)\u0000/g, (_, slot) => codeSpans[Number(slot)] ?? "");
}

function Render_Markdown_Body(text = "", maxChars = Max_Summary_Chars) {
  const cleaned = String(text ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/^\s*(?:Co-Authored-By|Signed-off-by|Reviewed-by|Change-Id)\s*:.*$/gim, "")
    .replace(/!\[([^\]]*)\]\([^)\n]*\)/g, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!cleaned) return "";

  let budget = maxChars;
  const keptLines = [];
  for (const line of cleaned.split("\n")) {
    const plainLength = line.replace(/^\s*(?:#{1,6}|[-*+]|\d+[.)]|>)\s+/, "").replace(/[*_`~]/g, "").length;
    if (plainLength <= budget) {
      keptLines.push(line);
      budget -= plainLength;
    } else {
      keptLines.push(`${line.slice(0, Math.max(budget, 1)).trimEnd()}…`);
      if (keptLines.filter((item) => /^\s*```/.test(item)).length % 2 === 1) keptLines.push("```");
      break;
    }
  }

  const lines = keptLines.join("\n").trim().split("\n");
  const isSpecialLine = (line) => /^\s*(?:```|#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>)/.test(line);
  const blocks = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }
    if (/^\s*```/.test(line)) {
      const codeLines = [];
      index += 1;
      while (index < lines.length && !/^\s*```/.test(lines[index])) {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push(`<pre class="md-pre"><code>${Escape_Html(codeLines.join("\n"))}</code></pre>`);
      continue;
    }
    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(line);
    if (headingMatch) {
      blocks.push(`<div class="md-h">${Render_Markdown_Inline(headingMatch[2])}</div>`);
      index += 1;
      continue;
    }
    const ulMatch = /^\s*[-*+]\s+(.+)$/.exec(line);
    if (ulMatch) {
      const items = [];
      while (index < lines.length) {
        const itemMatch = /^\s*[-*+]\s+(.+)$/.exec(lines[index]);
        if (!itemMatch) break;
        const taskMatch = /^\[([ xX])\]\s+([\s\S]+)$/.exec(itemMatch[1]);
        const prefix = taskMatch ? `<span class="md-check">${taskMatch[1].toLowerCase() === "x" ? "✓" : "○"}</span>` : "";
        items.push(`<li${taskMatch ? ' class="md-task"' : ""}>${prefix}${Render_Markdown_Inline(taskMatch ? taskMatch[2] : itemMatch[1])}</li>`);
        index += 1;
      }
      blocks.push(`<ul class="md-ul">${items.join("")}</ul>`);
      continue;
    }
    if (/^\s*\d+[.)]\s+(.+)$/.test(line)) {
      const items = [];
      while (index < lines.length) {
        const itemMatch = /^\s*\d+[.)]\s+(.+)$/.exec(lines[index]);
        if (!itemMatch) break;
        items.push(`<li>${Render_Markdown_Inline(itemMatch[1])}</li>`);
        index += 1;
      }
      blocks.push(`<ol class="md-ol">${items.join("")}</ol>`);
      continue;
    }
    if (/^\s*>/.test(line)) {
      const quoteLines = [];
      while (index < lines.length) {
        const quoteMatch = /^\s*>\s?(.*)$/.exec(lines[index]);
        if (!quoteMatch) break;
        quoteLines.push(Render_Markdown_Inline(quoteMatch[1]));
        index += 1;
      }
      blocks.push(`<blockquote class="md-quote">${quoteLines.join("<br>")}</blockquote>`);
      continue;
    }
    const paraLines = [];
    while (index < lines.length && lines[index].trim() && !isSpecialLine(lines[index])) {
      paraLines.push(Render_Markdown_Inline(lines[index].trim()));
      index += 1;
    }
    if (paraLines.length === 0) {
      paraLines.push(Render_Markdown_Inline(line.trim()));
      index += 1;
    }
    blocks.push(`<div class="md-p">${paraLines.join("<br>")}</div>`);
  }
  return blocks.join("");
}

function Render_Actor_Html(label, name, avatarImage) {
  const isBot = Is_Bot_Author(name);
  const displayName = isBot ? String(name ?? "").replace(/(?:\[bot\]|-bot)$/i, "").trim() || name : name;
  const botBadgeHtml = isBot ? `<span class="timeline-author-bot">BOT</span>` : "";
  const avatarSource = avatarImage?.base64 || Resolve_Fallback_Avatar(name);
  const pixelStyle = avatarSource.startsWith("data:image/svg+xml") && !isBot ? "image-rendering:pixelated;" : "";
  return `<div class="actor-info"><img src="${avatarSource}" style="width:26px;height:26px;border-radius:50%;object-fit:cover;border:1.5px solid #e2e8f0;background:#f8fafc;${pixelStyle}">${Escape_Html(label)}: <span class="actor-name">${Escape_Html(displayName)}</span>${botBadgeHtml}</div>`;
}

function Collect_Card_Authors(groups = [], fallback = {}) {
  const seen = new Map();
  const orderedGroups = (Array.isArray(groups) ? groups.filter(Boolean) : []).slice().reverse();
  for (const group of orderedGroups) {
    const commits = Array.isArray(group.commits) && group.commits.length > 0
      ? group.commits
      : [{ author: group.author, avatarImage: group.avatarImage }];
    for (let index = commits.length - 1; index >= 0; index -= 1) {
      const commit = commits[index] || {};
      const name = String(commit.author || "").trim();
      if (!name || seen.has(name)) continue;
      seen.set(name, commit.avatarImage?.base64 || Resolve_Fallback_Avatar(name));
    }
  }
  if (seen.size === 0) {
    const name = String(fallback.author || "").trim();
    if (name) seen.set(name, fallback.avatarImage?.base64 || Resolve_Fallback_Avatar(name));
  }
  return [...seen.entries()];
}

function Render_Actor_Stack(entries = [], options = {}) {
  const { multiCommit = false } = options;
  const list = (Array.isArray(entries) ? entries : []).filter((entry) => Array.isArray(entry) && entry[0]);
  if (list.length === 0) return "";
  if (multiCommit && list.length === 1) return "";
  const shown = list.slice(0, Max_Actor_Stack);
  const rest = list.length - shown.length;
  const avatars = shown
    .map(([name, source], index) => {
      const pixelStyle = String(source || "").startsWith("data:image/svg+xml") && !Is_Bot_Author(name) ? "image-rendering:pixelated;" : "";
      return `<img class="actor-stack-avatar" src="${source}" alt="${Escape_Html(name)}" title="${Escape_Html(name)}" style="z-index:${shown.length - index};${pixelStyle}">`;
    })
    .join("");
  const moreHtml = rest > 0 ? `<span class="actor-stack-more">+${rest}</span>` : "";
  const namesHtml = list.length <= 2
    ? `<span class="actor-stack-names">${list.map(([name]) => {
        const isBot = Is_Bot_Author(name);
        const displayName = isBot ? name.replace(/(?:\[bot\]|-bot)$/i, "").trim() || name : name;
        return isBot ? `${Escape_Html(displayName)}<span class="timeline-author-bot">BOT</span>` : Escape_Html(displayName);
      }).join("、")}</span>`
    : "";
  const tailLabel = list.length > 1 ? "参与提交" : "提交";
  return `<div class="actor-stack-info"><span class="actor-stack-label">由</span><span class="actor-stack">${avatars}${moreHtml}</span>${namesHtml}<span class="actor-stack-label">${tailLabel}</span></div>`;
}
function Render_Status_Pill(kind, label, withDot = false) {
  const dotHtml = withDot ? `<i class="status-dot"></i>` : "";
  return `<span class="status-pill status-pill--${Escape_Html(kind)}">${dotHtml}${Escape_Html(label)}</span>`;
}

function Render_Badge_Pair(type, scope) {
  if (!type) {
    return "";
  }
  const typeHtml = `<span class="commit-type commit-type--${Escape_Html(type)}">${Escape_Html(type.toUpperCase())}</span>`;
  return scope
    ? `<span class="commit-badge-pair">${typeHtml}<span class="commit-scope">${Escape_Html(scope)}</span></span>`
    : typeHtml;
}

function Asset_Extension(name = "") {
  const segments = String(name).toLowerCase().split(".");
  if (segments.length < 2) {
    return "FILE";
  }
  const tail = segments[segments.length - 1];
  const previous = segments[segments.length - 2];
  return (previous === "tar" ? `tar.${tail}` : tail).toUpperCase();
}

function Render_Asset_Rows(assets = []) {
  const list = Array.isArray(assets) ? assets : [];
  return list
    .map((asset) => {
      const name = typeof asset === "string" ? asset : asset?.name ?? "";
      const size = typeof asset === "string" ? 0 : Number(asset?.size) || 0;
      const downloadCount = typeof asset === "string" ? 0 : Number(asset?.downloadCount) || 0;
      const metaParts = [Format_Byte_Size(size), downloadCount > 0 ? `${downloadCount.toLocaleString("en-US")} 次下载` : ""].filter(Boolean);
      return `<div class="asset-shelf-item">
              <span class="asset-ext">${Escape_Html(Asset_Extension(name))}</span>
              <span class="asset-name">${Escape_Html(name)}</span>
              <span class="asset-meta">${Escape_Html(metaParts.join(" · "))}</span>
            </div>`;
    })
    .join("");
}

function Render_Gallery_Overflow(overflowCount = 0) {
  return Number(overflowCount) > 0
    ? `<div style="font-size:11px;font-weight:700;color:#64748b;text-align:center;padding:2px 0 12px;">另有 ${Number(overflowCount)} 张配图未展示</div>`
    : "";
}

function Render_Ci_Badge(ciBadge) {
  if (!ciBadge?.status || ciBadge.status === "unknown") {
    return "";
  }
  const detail = String(ciBadge.text ?? "").trim();
  const kind = ciBadge.isPassing ? "pass" : ciBadge.isFailing ? "fail" : "warn";
  const verb = ciBadge.isPassing ? "CI 通过" : ciBadge.isFailing ? "CI 失败" : "CI 运行中";
  const label = /\d/.test(detail) && detail.length <= 12 ? detail : verb;
  return Render_Status_Pill(kind, label, true);
}

function Render_Diff_Compact(additions = 0, deletions = 0, changedFiles = 0, apiFilesCapped = false) {
  const addedCount = Number(additions) || 0;
  const deletedCount = Number(deletions) || 0;
  const fileCount = Number(changedFiles) || 0;
  if (addedCount <= 0 && deletedCount <= 0 && fileCount <= 0) {
    return "";
  }
  const total = addedCount + deletedCount;
  const addPercent = total > 0 ? Math.round((addedCount / total) * 100) : 0;
  const numbersHtml =
    total > 0
      ? `<span class="diff-add">+${addedCount}</span><span class="diff-del">-${deletedCount}</span><div class="diff-compact-bar"><div class="diff-bar-add" style="width: ${addPercent}%;"></div><div class="diff-bar-del" style="width: ${100 - addPercent}%;"></div></div>`
      : "";
  const fileSuffix = apiFilesCapped ? "+" : "";
  return `<div class="diff-compact">
        <span class="diff-compact-label">DIFF</span>
        ${numbersHtml}
        <span class="diff-compact-files">${fileCount > 0 ? `${fileCount}${fileSuffix} 个文件` : "文件数未知"}</span>
      </div>`;
}

function shouldStack_Meta_Bar(branches = []) {
  const list = (Array.isArray(branches) ? branches : []).map((branch) => String(branch ?? "").trim()).filter(Boolean);
  if (list.length === 0) return false;
  const maxChars = list.reduce((max, item) => Math.max(max, item.length), 0);
  const totalChars = list.reduce((sum, item) => sum + item.length, 0);
  return maxChars > 34 || totalChars > Stacked_Branch_Threshold;
}

function Render_Meta_Bar(leftHtml = "", rightHtml = "", stacked = false) {
  if (!leftHtml && !rightHtml) {
    return "";
  }
  const barClass = stacked && leftHtml && rightHtml ? "git-meta-bar git-meta-bar--stacked" : "git-meta-bar";
  const left = leftHtml ? `<div class="ref-flow-pill">${leftHtml}</div>` : "";
  return `<div class="${barClass}">${left}${rightHtml}</div>`;
}

function Resolve_File_Op(status = "") {
  const text = String(status ?? "").trim().toLowerCase();
  if (text === "added" || text === "a" || text === "add") return "A";
  if (text === "removed" || text === "deleted" || text === "d" || text === "delete") return "D";
  if (text === "renamed" || text === "r" || text === "rename") return "R";
  if (text === "copied" || text === "c" || text === "copy") return "C";
  if (text === "changed" || text === "t" || text === "typechange") return "T";
  return "M";
}

function Shorten_File_Path(pathText = "") {
  const text = String(pathText ?? "");
  const segments = text.split("/").filter(Boolean);
  if (segments.length <= Max_Path_Dir_Segments + 1) {
    return text;
  }
  return `.../${segments.slice(-(Max_Path_Dir_Segments + 1)).join("/")}`;
}

function Render_Shelf_Head(title = "", countText = "") {
  return `<div class="shelf-head">
    <i class="shelf-dot"></i>
    <span class="shelf-title">${title}</span>
    <span class="shelf-rail"></span>
    <span class="shelf-slash">/</span>
    ${countText ? `<span class="file-shelf-count">${countText}</span>` : ""}
  </div>`;
}

function Render_Diff_Preview(file = {}) {
  const preview = Parse_Diff_Preview(file.patch ?? file.diff ?? "");
  if (preview.rows.length === 0) return "";

  const rows = preview.rows
    .map((row) => {
      if (row.type === "hunk") {
        return `<div class="code-diff-hunk">${Escape_Html(row.text)}</div>`;
      }
      return `<div class="code-diff-line code-diff-line--${row.type}">
        <span class="code-diff-num">${row.oldNumber ?? ""}</span>
        <span class="code-diff-num">${row.newNumber ?? ""}</span>
        <span class="code-diff-sign">${row.sign}</span>
        <code class="code-diff-text">${Escape_Html(row.text)}</code>
      </div>`;
    })
    .join("");
  const omitted = [];
  if (preview.omittedLines > 0) omitted.push(`${preview.omittedLines} 行`);
  if (preview.omittedHunks > 0) omitted.push(`${preview.omittedHunks} 个代码块`);
  const overflowText = [
    omitted.length > 0 ? `其余 ${omitted.join("、")}未展开` : "",
    preview.truncatedContent ? "部分超长行已截断" : ""
  ].filter(Boolean).join("；");
  const omittedHtml = overflowText ? `<div class="code-diff-overflow">${overflowText}</div>` : "";
  return `<div class="code-diff-preview" aria-label="代码差异预览">${rows}${omittedHtml}</div>`;
}

function Render_File_Shelf(files = [], title = "变更文件", totalCount = 0, apiFilesCapped = false, options = {}) {
  const source = Array.isArray(files) ? files.filter(Boolean) : [];
  const list = source.slice(0, Max_Commit_Files);
  if (list.length === 0) {
    return "";
  }
  const total = Number(totalCount) > source.length ? Number(totalCount) : source.length;
  const showDiffPreview = options.diffPreview === true && apiFilesCapped !== true && total >= 1 && total <= Max_Diff_Preview_Files && list.length === total;
  const rows = list
    .map((file) => {
      const status = Resolve_File_Op(file.status ?? file.state ?? "M");
      const additions = Number(file.additions) || 0;
      const deletions = Number(file.deletions) || 0;
      const pathText = String(file.path ?? file.filename ?? "");
      const diffHtml = showDiffPreview ? Render_Diff_Preview(file) : "";
      return `<div class="file-shelf-item">
        <span class="file-op file-op--${status}">${status}</span>
        <span class="file-path" title="${Escape_Html(pathText)}">${Escape_Html(Shorten_File_Path(pathText))}</span>
        ${additions > 0 ? `<span class="file-stat" style="color:#16a34a;">+${additions}</span>` : ""}
        ${deletions > 0 ? `<span class="file-stat" style="color:#dc2626;">-${deletions}</span>` : ""}
        ${diffHtml}
      </div>`;
    })
    .join("");
  const totalSuffix = apiFilesCapped ? "+" : "";
  const countText = total > list.length ? `已显示 ${list.length} / 共 ${total}${totalSuffix}` : `${list.length} 个文件`;
  const overflowCount = Math.max(0, total - list.length);
  const overflowHtml = overflowCount > 0 ? `<div class="file-shelf-overflow">还有 ${overflowCount}${totalSuffix} 个文件</div>` : "";
  return `<div class="file-shelf shelf-section">
        ${Render_Shelf_Head(Escape_Html(title), countText)}
        <div class="shelf-card">
          <div class="file-shelf-list">${rows}</div>
          ${overflowHtml}
        </div>
      </div>`;
}

function Render_Actor_Trail(author, avatarImage, merger, mergerAvatarImage, mergedAt, merged = false) {
  const avatarOf = (image, name, waiting) =>
    waiting
      ? `<span class="trail-avatar trail-avatar-empty"></span>`
      : `<img class="trail-avatar" src="${image?.base64 || Generate_Pixel_Avatar(name)}">`;
  const nodeHtml = (role, name, image, waiting) =>
    `<div class="trail-node">${avatarOf(image, name, waiting)}<span class="trail-meta"><span class="trail-name${waiting ? " trail-name-wait" : ""}">${Escape_Html(name)}</span><span class="trail-sub"><span class="trail-role">${Escape_Html(role)}</span></span></span></div>`;
  const mergeNode =
    merger && merger !== author
      ? nodeHtml("合并人", merger, mergerAvatarImage, false)
      : merged
        ? nodeHtml("合并人", "已合并", null, true)
        : nodeHtml("合并人", "等待合并", null, true);
  return `<div class="actor-trail">
        ${nodeHtml("提议人", author, avatarImage, false)}
        <div class="trail-edge${merged ? " trail-edge-done" : ""}"></div>
        ${mergeNode}
      </div>`;
}

const Github_Pr_Merge_Reg = /^Merge pull request #(\d+)\s+from\s+([^\s]+)(?:\s+(.*))?$/i;
const Gitee_Pr_Merge_Reg = /^Merge pull request !(\d+)(?:\s+from\s+([^\s]+))?(?:\s+(.*))?$/i;
const Branch_Merge_Reg = /^Merge branch\s+'([^']+)'\s+into\s+'([^']+)'$/i;

function Parse_Merge_Commit_Meta(title = "", content = "") {
  const rawTitle = String(title ?? "").trim();
  const rawContent = String(content ?? "").replace(/\r\n/g, "\n").trim();
  const contentLines = rawContent ? rawContent.split("\n").map((line) => line.trim()).filter(Boolean) : [];
  const prMatch = Github_Pr_Merge_Reg.exec(rawTitle) || Gitee_Pr_Merge_Reg.exec(rawTitle);
  if (prMatch) {
    const prNumber = prMatch[1];
    const sourceRef = String(prMatch[2] || "").trim();
    const inlineTail = String(prMatch[3] || "").trim();
    const promotedTitle = inlineTail || contentLines[0] || "";
    const remainingBody = inlineTail ? rawContent : contentLines.slice(1).join("\n").trim();
    return {
      isPrMerge: true,
      prLabel: `PR #${prNumber}`,
      sourceRef,
      displayTitle: promotedTitle || (sourceRef ? `合并 ${sourceRef}` : `合并 PR #${prNumber}`),
      body: remainingBody
    };
  }
  const branchMatch = Branch_Merge_Reg.exec(rawTitle);
  if (branchMatch) {
    return {
      isPrMerge: true,
      prLabel: "MERGE",
      sourceRef: `${branchMatch[1]} → ${branchMatch[2]}`,
      displayTitle: contentLines[0] || rawTitle,
      body: contentLines.slice(1).join("\n").trim()
    };
  }
  const isDuplicateBody = Boolean(rawContent && rawContent === rawTitle);
  return {
    isPrMerge: false,
    prLabel: "",
    sourceRef: "",
    displayTitle: rawTitle,
    body: isDuplicateBody ? "" : rawContent
  };
}

function Build_Timeline_Rows(commits = [], groupSha = "") {
  const list = Array.isArray(commits) ? commits.filter(Boolean) : [];
  if (list.length === 0) return [];
  const hasMergeNode = list.some((commit) => Array.isArray(commit.parents) && commit.parents.length > 1);
  if (!hasMergeNode) {
    return list.map((commit) => ({ commit, isPrChild: false })).reverse();
  }

  const shaKey = (value) => String(value || "").trim().toLowerCase();
  const bySha = new Map();
  const indexBySha = new Map();
  list.forEach((commit, index) => {
    const key = shaKey(commit.sha);
    if (!key) return;
    bySha.set(key, commit);
    indexBySha.set(key, index);
  });

  const Resolve_Commit = (rawSha) => {
    const key = shaKey(rawSha);
    if (!key) return null;
    if (bySha.has(key)) return bySha.get(key);
    if (key.length < 7) return null;
    for (const [candidateKey, commit] of bySha.entries()) {
      if (candidateKey.startsWith(key) || key.startsWith(candidateKey)) return commit;
    }
    return null;
  };

  const headCommit = Resolve_Commit(groupSha) || list[list.length - 1];
  const mainlineDesc = [];
  const mainlineSet = new Set();
  let cursor = headCommit;
  while (cursor) {
    const key = shaKey(cursor.sha);
    if (!key || mainlineSet.has(key)) break;
    mainlineSet.add(key);
    mainlineDesc.push(cursor);
    const firstParent = Array.isArray(cursor.parents) ? cursor.parents[0] : "";
    cursor = Resolve_Commit(firstParent);
  }
  const mainline = mainlineDesc;
  const assigned = new Set(mainline.map((commit) => shaKey(commit.sha)));
  const rows = [];

  for (const mainCommit of mainline) {
    rows.push({ commit: mainCommit, isPrChild: false });
    const extraParents = Array.isArray(mainCommit.parents) ? mainCommit.parents.slice(1) : [];
    if (extraParents.length === 0) continue;
    const collected = [];
    const queue = [...extraParents];
    const queued = new Set();
    while (queue.length > 0) {
      const parentSha = queue.shift();
      const node = Resolve_Commit(parentSha);
      if (!node) continue;
      const nodeKey = shaKey(node.sha);
      if (!nodeKey || assigned.has(nodeKey) || queued.has(nodeKey)) continue;
      queued.add(nodeKey);
      collected.push(node);
      for (const nextParent of Array.isArray(node.parents) ? node.parents : []) {
        queue.push(nextParent);
      }
    }
    for (const key of queued) assigned.add(key);
    collected.sort((left, right) => (indexBySha.get(shaKey(right.sha)) ?? 0) - (indexBySha.get(shaKey(left.sha)) ?? 0));
    for (const childCommit of collected) {
      rows.push({ commit: childCommit, isPrChild: true });
    }
  }

  const unassigned = list.filter((commit) => !assigned.has(shaKey(commit.sha)));
  if (unassigned.length > 0) {
    return [...rows, ...unassigned.map((commit) => ({ commit, isPrChild: false })).reverse()];
  }
  return rows;
}

function Render_Timeline_Diff(group = {}) {
  const fileCount = Number(group.changedFiles) || 0;
  const additions = Number(group.additions) || 0;
  const deletions = Number(group.deletions) || 0;
  if (fileCount <= 0 && additions <= 0 && deletions <= 0) return "";
  const parts = [];
  if (additions > 0 || deletions > 0) {
    parts.push(`<span class="diff-add">+${additions}</span>`);
    parts.push(`<span class="diff-del">-${deletions}</span>`);
  }
  if (fileCount > 0) {
    if (parts.length > 0) {
      parts.push(`<span class="timeline-diff-sep">/</span>`);
    }
    parts.push(`<span class="timeline-diff-files">${fileCount} 个文件</span>`);
  }
  return `<span class="timeline-diff">${parts.join("")}</span>`;
}

function Is_Same_Sha(left = "", right = "") {
  const a = String(left || "").trim().toLowerCase();
  const b = String(right || "").trim().toLowerCase();
  if (!a || !b) {
    return false;
  }
  return a === b || a.startsWith(b) || b.startsWith(a);
}

function Resolve_Group_Head_Sha(group = {}) {
  const commits = Array.isArray(group.commits) && group.commits.length > 0
    ? group.commits
    : [{ sha: group.sha || group.fullSha }];
  const wanted = String(group.fullSha || group.sha || "");
  const matched = commits.find((commit) => Is_Same_Sha(commit?.sha, wanted));
  return String(matched?.sha || commits[commits.length - 1]?.sha || "");
}

function Render_Commit_Timeline(groups = [], totalCommits = 0, showDescriptions = false, countApproximate = false) {
  const list = Array.isArray(groups) ? groups.filter(Boolean) : [];
  if (list.length === 0) return "";
  const hasPrimary = list.some((group) => Is_Primary_Branch(group.branch));
  const uniqueBranchCount = new Set(list.map((group) => String(group.branch || "main"))).size;
  const multiGroup = uniqueBranchCount > 1;
  const displayList = list.slice().reverse();
  const primaryHeadSha = Resolve_Group_Head_Sha(displayList[0] || {});
  const records = displayList.flatMap((group, groupIndex) => {
    const commits = Array.isArray(group.commits) && group.commits.length > 0
      ? group.commits
      : [{ sha: group.sha || group.fullSha, title: group.title, content: group.content, author: group.author, committedAt: group.committedAt }];
    const orderedRows = Build_Timeline_Rows(commits, group.fullSha || group.sha);
    return orderedRows.map(({ commit, isPrChild }) => ({ group, groupIndex, commit, isPrChild }));
  });
  const visible = records.slice(0, Max_Timeline_Commits);
  const hiddenCount = Math.max(0, Number(totalCommits) - visible.length);
  const rowHasPrLine = visible.map(({ group, commit }) => {
    const rawTitle = String(commit.title || group.title || "代码更新提交");
    return Boolean(Render_Pr_Pill(Parse_Merge_Commit_Meta(rawTitle, commit.content || "")));
  });
  let previousGroupIndex = -1;
  let latestAssigned = false;
  const rows = visible.map(({ group, groupIndex, commit, isPrChild }, rowIndex) => {
    const startsGroup = groupIndex !== previousGroupIndex;
    previousGroupIndex = groupIndex;
    const releaseChannel = Resolve_Release_Channel(group.branch);
    const isReleaseGroup = Boolean(releaseChannel);
    const isBranchChild = isReleaseGroup ? false : hasPrimary ? !Is_Primary_Branch(group.branch) : groupIndex !== 0;
    const child = isBranchChild || isPrChild;
    const nested = isBranchChild && isPrChild;
    const rawTitle = String(commit.title || group.title || "代码更新提交");
    const mergeMeta = Parse_Merge_Commit_Meta(rawTitle, commit.content || "");
    const parts = Split_Commit_Type(mergeMeta.displayTitle);
    const oldSha = Escape_Html(String(group.oldSha || "").slice(0, 8));
    const newSha = Escape_Html(String(group.fullSha || group.sha || "").slice(0, 8));
    const shaPillText = startsGroup && oldSha && newSha
      ? `${oldSha} → ${newSha}`
      : Escape_Html(String(commit.sha || group.sha || "HEAD").slice(0, 8));
    const diffHtml = startsGroup && multiGroup ? Render_Timeline_Diff(group) : "";
    const branchPrefix = Is_Primary_Branch(group.branch) ? "主分支：" : "分支：";
    const branchHtml = startsGroup && (multiGroup || isReleaseGroup)
      ? isReleaseGroup
        ? `<div class="timeline-release-head timeline-release-head--${releaseChannel.tone}">${Render_Release_Channel_Pill(group.branch)}${Render_Ci_Badge(group.ciBadge)}</div>`
        : `<div class="timeline-branch-head">${Render_Branch_Pill(group.branch, null, Max_Stacked_Branch_Chars, branchPrefix)}${Render_Ci_Badge(group.ciBadge)}</div>`
      : "";
    const prBadgeHtml = Render_Pr_Pill(mergeMeta);
    const stamp = Number(commit.committedAt) > 0 ? Format_Event_Stamp(commit.committedAt) : null;
    const authorName = String(commit.author || "").trim();
    const authorIsBot = Is_Bot_Author(authorName);
    const displayAuthorName = authorIsBot ? authorName.replace(/(?:\[bot\]|-bot)$/i, "").trim() || authorName : authorName;
    const authorAvatar = authorName ? commit.avatarImage?.base64 || Resolve_Fallback_Avatar(authorName) : "";
    const botBadgeHtml = authorIsBot ? `<span class="timeline-author-bot">BOT</span>` : "";
    const avatarClass = `timeline-author-avatar${authorAvatar.startsWith("data:image/svg+xml") && !authorIsBot ? " is-pixel" : ""}`;
    const authorHtml = authorName
      ? mergeMeta.isPrMerge
        ? `<span class="timeline-author"><img class="${avatarClass}" src="${authorAvatar}"><span class="timeline-author-name">${Escape_Html(displayAuthorName)}</span>${botBadgeHtml}<span class="timeline-author-tail">${stamp ? "合并于" : "合并"}</span></span>`
        : `<span class="timeline-author"><span class="timeline-author-lead">由</span><img class="${avatarClass}" src="${authorAvatar}"><span class="timeline-author-name">${Escape_Html(displayAuthorName)}</span>${botBadgeHtml}<span class="timeline-author-tail">${stamp ? "提交于" : "提交"}</span></span>`
      : "";
    const timeHtml = stamp ? `<span>${stamp.date} ${stamp.clock}</span>` : "";
    const body = showDescriptions ? Render_Markdown_Body(mergeMeta.body) : "";
    const isLastRow = rowIndex === visible.length - 1;
    const isHeadRow = !latestAssigned && groupIndex === 0 && Is_Same_Sha(commit.sha, primaryHeadSha);
    if (isHeadRow) latestAssigned = true;
    const nodeClasses = [
      "timeline-node",
      child ? "timeline-node--child" : "",
      nested ? "timeline-node--nested" : "",
      isReleaseGroup ? `timeline-node--release timeline-node--release-${releaseChannel.tone}` : "",
      branchHtml ? "timeline-node--has-head" : "",
      mergeMeta.isPrMerge ? "timeline-node--pr" : "",
      prBadgeHtml ? "timeline-node--pr-line" : "",
      rowHasPrLine[rowIndex + 1] === true ? "timeline-node--link-long" : ""
    ].filter(Boolean).join(" ");
    const entryClasses = [
      "timeline-entry",
      mergeMeta.isPrMerge ? "timeline-entry--pr" : "",
      isReleaseGroup ? `timeline-entry--release timeline-entry--release-${releaseChannel.tone}` : "",
      isHeadRow ? "timeline-entry--head" : "timeline-entry--past",
      prBadgeHtml ? "timeline-entry--pr-line" : ""
    ].filter(Boolean).join(" ");
    const titleBadgeHtml = isReleaseGroup ? "" : Render_Badge_Pair(parts.type, parts.scope);
    const titleMessage = isReleaseGroup
      ? String(parts.message || mergeMeta.displayTitle).replace(/^release\s+(?=\S)/i, "").trim()
      : parts.message || mergeMeta.displayTitle;
    const prLineHtml = prBadgeHtml ? `<div class="timeline-pr-line">${prBadgeHtml}</div>` : "";
    const latestHtml = isHeadRow ? `<span class="timeline-latest">最新</span>` : "";
    const spineHtml = isLastRow ? "" : `<i class="timeline-axis-link"></i>`;
    return `<div class="${nodeClasses}">
      ${spineHtml}
      ${branchHtml}
      <div class="${entryClasses}">
        ${latestHtml}
        ${prLineHtml}
        <div class="timeline-commit-title">${titleBadgeHtml}<span>${Escape_Html(titleMessage || mergeMeta.displayTitle)}</span></div>
        <div class="timeline-commit-meta"><span class="commit-sha">${shaPillText}</span>${authorHtml}${timeHtml}${diffHtml}</div>
        ${body ? `<div class="timeline-commit-body md-body">${body}</div>` : ""}
      </div>
    </div>`;
  }).join("");
  const isTruncated = countApproximate || list.some((group) => Boolean(group.commitsTruncated));
  return `<div class="commit-timeline">${rows}${hiddenCount > 0 ? `<div class="timeline-overflow">${isTruncated ? "更多提交" : `还有 ${hiddenCount} 条提交`}</div>` : ""}</div>`;
}

const Label_Palette_List = [
  { background: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe" },
  { background: "#f5f3ff", color: "#6d28d9", border: "#ddd6fe" },
  { background: "#fefce8", color: "#b45309", border: "#fde68a" },
  { background: "#ecfdf5", color: "#047857", border: "#a7f3d0" }
];

function Render_Label_Chips(labels = []) {
  const list = Array.isArray(labels) ? labels : [];
  if (list.length === 0) {
    return "";
  }
  const chips = list
    .map((label, index) => {
      const palette = Label_Palette_List[index % Label_Palette_List.length];
      return `<span class="git-label" style="background:${palette.background};color:${palette.color};border-color:${palette.border};">${Escape_Html(label)}</span>`;
    })
    .join("");
  return `<div class="git-labels">${chips}</div>`;
}

function Format_Card_Inner_Html(eventRule, data, eventType) {
  const { theme, headline } = eventRule;
  const summary = Format_Plain_Body(eventRule.summary);

  if (eventType === "release") {
    const heroImgHtml = data.heroImage?.base64
      ? `<div class="hero-banner-box">
           <img src="${data.heroImage.base64}">
         </div>`
      : "";

    const galleryHtml =
      data.gallery?.length > 0
        ? `<div class="gallery-grid">
             ${data.gallery
               .map((img, index) => {
                 const isLonelyLast = index === data.gallery.length - 1 && data.gallery.length % 2 === 1;
                 return `<div class="gallery-card"${isLonelyLast ? ` style="grid-column:span 2;"` : ""}>
                      <img src="${img.base64}">
                    </div>`;
               })
               .join("")}
           </div>
           ${Render_Gallery_Overflow(data.overflowCount)}`
        : "";

    const assetItems = data.assets?.length
      ? `<div class="assets-card shelf-section">
           ${Render_Shelf_Head("发布产物", `${data.assets.length} 个产物`)}
           <div class="shelf-card">
             <div class="asset-shelf-list">
               ${Render_Asset_Rows(data.assets)}
             </div>
           </div>
         </div>`
      : "";

    const isPre = data.prerelease === true || /-(?:alpha|beta|rc|pre|dev)/i.test(String(data.tag ?? ""));
    const metaLeft = [
      Render_Branch_Pill(data.branch || "main", true),
      `<span class="ref-state-tag">TAG ${Escape_Html(data.tag || "latest")}</span>`
    ].join("");

    return `
      <section class="event-card event-card--release">
        <div class="card-top-row">
          <div class="card-top-left">
            <span class="event-badge event-badge--release">${theme.badgeLabel}</span>
            <span class="tag-identifier">${Escape_Html(data.tag || "vLatest")}</span>
          </div>
          <div class="card-top-right">
            ${Render_Status_Pill(isPre ? "warn" : "pass", isPre ? "Pre-release" : "Latest")}
            ${Render_Actor_Html("发布人", data.author || "maintainer", data.avatarImage)}
          </div>
        </div>
        <div class="headline-text">${Escape_Html(headline)}</div>
        ${summary ? `<div class="summary-box">${Escape_Html(summary)}</div>` : ""}
        ${heroImgHtml}
        ${galleryHtml}
        ${assetItems}
        ${Render_Meta_Bar(metaLeft, "")}
      </section>
    `;
  }

  if (eventType === "build" || eventType === "ci") {
    const failing = data.status === "failing" || data.status === "failed";
    const running = !failing && (data.status === "running" || data.status === "pending");
    const tone = failing ? "ci-fail" : running ? "ci-run" : "ci-pass";
    const steps = Array.isArray(data.steps) ? data.steps : [];
    const glyphOf = (state) => (state === "pass" ? "✔" : state === "fail" ? "✖" : state === "run" ? "●" : "•");
    const stepsHtml = steps
      .map((step) => {
        const state = String(step?.state ?? "skip");
        return `<span class="ci-step ci-step--${Escape_Html(state)}">${glyphOf(state)} ${Escape_Html(step?.name ?? "")}</span>`;
      })
      .join("");
    const doneCount = steps.filter((step) => step?.state === "pass" || step?.state === "fail").length;
    const panelHtml = stepsHtml
      ? `<div class="ci-panel">
          <div class="ci-head">
            <span class="ci-workflow-name">${doneCount}/${steps.length} 步骤完成</span>
            ${data.duration ? `<span class="ci-duration">${Escape_Html(data.duration)}</span>` : ""}
          </div>
          <div class="ci-steps">${stepsHtml}</div>
        </div>`
      : "";
    const metaLeft = [
      Render_Branch_Pill(data.branch || "main", true),
      `<span class="ref-state-tag">WORKFLOW</span>`
    ].join("");
    const metaRight = data.sha
      ? `<div class="diff-compact"><span class="diff-compact-label">SHA</span><span class="diff-compact-files">${Escape_Html(data.sha.slice(0, 8))}</span></div>`
      : "";

    return `
      <section class="event-card event-card--${tone}">
        <div class="card-top-row">
          <div class="card-top-left">
            <span class="event-badge event-badge--${tone}">${theme.badgeLabel}</span>
            <span class="tag-identifier">运行任务编号 #${Escape_Html(data.runId || data.sha?.slice(0, 6) || "0")}</span>
          </div>
          <div class="card-top-right">
            ${Render_Status_Pill(failing ? "fail" : running ? "warn" : "pass", failing ? "失败" : running ? "运行中" : "通过", true)}
          </div>
        </div>
        <div class="headline-text">${Escape_Html(headline)}</div>
        ${panelHtml}
        ${Render_Meta_Bar(metaLeft, metaRight)}
      </section>
    `;
  }

  if (eventType === "bot_pr_digest") {
    const items = Array.isArray(data.items) ? data.items : [];
    const mergedCount = items.filter((item) => item?.merged).length;
    const openCount = items.length - mergedCount;
    const rowCount = data.count ?? items.length;
    const rowHtml = items
      .map((item) => {
        const statePill = item?.merged ? Render_Status_Pill("merged", "已合并") : item?.state === "closed" ? Render_Status_Pill("fail", "已关闭") : Render_Status_Pill("warn", "待评审");
        const typeHtml = Render_Badge_Pair(item?.type, item?.scope);
        return `<div class="commit-item bot-digest-item"><div class="commit-main"><span class="tag-identifier">#${Escape_Html(item?.prId ?? "")}</span><span class="commit-msg">${typeHtml} ${Escape_Html(item?.title ?? "")}</span></div>${statePill}</div>`;
      })
      .join("");
    const overflowCount = Math.max(0, Number(data.overflowCount) || 0);
    const overflowHtml = overflowCount > 0 ? `<div class="bot-digest-overflow">还有 ${overflowCount} 个合并请求</div>` : "";
    const authorList = [...new Set(items.map((item) => item?.author).filter(Boolean))];
    const actorHtml = Render_Actor_Trail(authorList.join("、") || "bot", null, "", null, "", false);
    return `
      <section class="event-card event-card--bot">
        <div class="card-top-row">
          <div class="card-top-left">
            <span class="event-badge event-badge--bot">${theme.badgeLabel}</span>
            <span class="tag-identifier">PR ×${rowCount}</span>
          </div>
          <div class="card-top-right">
            ${openCount > 0 ? Render_Status_Pill("warn", `待评审 ${openCount}`) : ""}
            ${mergedCount > 0 ? Render_Status_Pill("merged", `已合并 ${mergedCount}`) : ""}
          </div>
        </div>
        <div class="pr-body">
          <div class="pr-panel">
            <div class="headline-text">${Escape_Html(headline)}</div>
            <div class="commit-list bot-digest-list">${rowHtml}${overflowHtml}</div>
          </div>
        </div>
        ${actorHtml}
      </section>
    `;
  }

  if (eventType === "pull_request" || eventType === "pr") {
    const badgeTone = Resolve_Badge_Tone(eventType, data);
    const closed = data.state === "closed" && !data.merged;
    const statePill = data.merged
      ? Render_Status_Pill("merged", "已合并")
      : closed
        ? Render_Status_Pill("fail", "已关闭")
        : Render_Status_Pill("warn", "待评审");
    const cardClass = data.merged ? "event-card event-card--merge" : "event-card event-card--pr";
    const isDegradedSummary = !summary
      || summary.startsWith("分支变更")
      || /^变更\s+\d+\s*个文件/.test(summary)
      || /^状态[:：]\s*(?:open|closed|merged|opened|synchronize)$/i.test(summary)
      || /^目标分支有变动/.test(summary);
    const summaryHtml = isDegradedSummary ? "" : `<div class="summary-box">${Escape_Html(summary)}</div>`;
    const prParts = Split_Commit_Type(headline);
    const prBadgeHtml = Render_Badge_Pair(prParts.type, prParts.scope);
    const prHeadlineHtml = prBadgeHtml
      ? `<div class="headline-text headline-text--flex">${prBadgeHtml}<span class="headline-main">${Escape_Html(prParts.message)}</span></div>`
      : `<div class="headline-text">${Escape_Html(prParts.message)}</div>`;
    const sourceBranch = data.sourceBranch || "";
    const targetBranch = data.targetBranch || "";
    const prStacked = shouldStack_Meta_Bar([sourceBranch, targetBranch]);
    const prBranchLimit = prStacked ? Max_Stacked_Branch_Chars : Max_Branch_Label_Chars;
    const refPills = [
      sourceBranch ? `<span title="${Escape_Html(sourceBranch)}" class="ref-pill ref-pill--head">${Branch_Icon_Svg}<span>${Cut_Branch_Label(sourceBranch, prBranchLimit)}</span></span>` : "",
      sourceBranch && targetBranch ? `<span class="ref-arrow">-&gt;</span>` : "",
      targetBranch ? `<span title="${Escape_Html(targetBranch)}" class="ref-pill ref-pill--base">${Branch_Icon_Svg}<span>${Cut_Branch_Label(targetBranch, prBranchLimit)}</span></span>` : ""
    ].filter(Boolean).join("");
    const rawPrSha = String(data.fullSha || data.sha || "").trim();
    const prSha = rawPrSha && rawPrSha.toUpperCase() !== "HEAD" ? rawPrSha.slice(0, 16) : "";
    return `
      <section class="${cardClass}">
        <div class="card-top-row">
          <div class="card-top-left">
            <span class="event-badge event-badge--${badgeTone}">${theme.badgeLabel}</span>
            <span class="tag-identifier">PR #${Escape_Html(data.prId || "0")}</span>
            ${prSha ? `<span class="tag-identifier">当前SHA: ${Escape_Html(prSha)}</span>` : ""}
          </div>
          <div class="card-top-right">
            ${statePill}
            ${Render_Ci_Badge(data.ciBadge)}
          </div>
        </div>
        <div class="pr-body">
          <div class="pr-panel">
            ${prHeadlineHtml}
            ${Render_Label_Chips(data.labels)}
            ${Render_File_Shelf(data.files, "变更文件", data.changedFiles, data.apiFilesCapped)}
            ${Render_Meta_Bar(refPills, Render_Diff_Compact(data.additions, data.deletions, data.changedFiles, data.apiFilesCapped), prStacked)}
            ${summaryHtml}
          </div>
        </div>
        ${Render_Actor_Trail(data.author || "contributor", data.avatarImage, data.merger || "", data.mergerAvatarImage, data.mergedAt, data.merged)}
      </section>
    `;
  }

  const commitCount = Number(data.commitCount) || 1;
  const groups = Array.isArray(data.groups) ? data.groups.filter(Boolean) : [];
  if (groups.length > 0) {
    const onlyGroup = groups.length === 1 ? groups[0] : null;
    const uniqueBranches = [...new Set(groups.map((group) => String(group.branch || "main")))];
    const hasBranchHeads = uniqueBranches.length > 1;
    const oldShort = Escape_Html(String(onlyGroup?.oldSha || data.oldSha || "").slice(0, 8));
    const newShort = Escape_Html(String(onlyGroup?.fullSha || onlyGroup?.sha || data.fullSha || data.sha || "").slice(0, 8));
    const timelineStacked = hasBranchHeads ? false : shouldStack_Meta_Bar([onlyGroup?.branch || uniqueBranches[0] || "main"]);
    const timelinePillLimit = timelineStacked ? Max_Stacked_Branch_Chars : Max_Branch_Label_Chars;
    const timelineMetaBranch = onlyGroup?.branch || uniqueBranches[0] || "main";
    const timelineMetaBranchHtml = Resolve_Release_Channel(timelineMetaBranch)
      ? Render_Release_Channel_Pill(timelineMetaBranch)
      : Render_Branch_Pill(timelineMetaBranch, null, timelinePillLimit);
    const timelineMetaLeftHtml = (
      hasBranchHeads
        ? [`<span class="ref-state-tag">${data.commitCountApproximate === true ? "≈" : ""}${commitCount} COMMITS</span>`]
        : [
            timelineMetaBranchHtml,
            oldShort && newShort ? `<span class="ref-state-tag">${oldShort} ➔ ${newShort}</span>` : "",
            `<span class="ref-state-tag">${commitCount} COMMIT${commitCount > 1 ? "S" : ""}</span>`
          ].filter(Boolean)
    ).join("");
    const timelineCountLabel = `${data.commitCountApproximate === true ? "约 " : ""}${commitCount} 条提交`;
    return `
      <section class="event-card event-card--push">
        <div class="card-top-row">
          <div class="card-top-left">
            <span class="event-badge event-badge--push">${theme.badgeLabel}</span>
            ${onlyGroup && (data.fullSha || data.sha) ? `<span class="tag-identifier">当前SHA: ${Escape_Html(String(data.fullSha || data.sha).slice(0, 16))}</span>` : ""}
          </div>
          <div class="card-top-right">
            ${Render_Ci_Badge(data.ciBadge)}
            ${Render_Actor_Stack(Collect_Card_Authors(groups, { author: data.author, avatarImage: data.avatarImage }), { multiCommit: commitCount > 1 })}
          </div>
        </div>
        <div class="shelf-section">
          ${Render_Shelf_Head("提交记录", timelineCountLabel)}
          ${Render_Commit_Timeline(groups, commitCount, data.showDescriptions === true, data.commitCountApproximate === true)}
        </div>
        ${Render_Meta_Bar(timelineMetaLeftHtml, Render_Diff_Compact(data.additions, data.deletions, data.changedFiles || data.fileTotal, data.apiFilesCapped), timelineStacked)}
        ${Render_File_Shelf(data.files, "变更文件", data.fileTotal || data.changedFiles, data.apiFilesCapped)}
      </section>
    `;
  }
  const singleMergeMeta = Parse_Merge_Commit_Meta(headline, eventRule.summary);
  const commitParts = Split_Commit_Type(singleMergeMeta.displayTitle);
  const singleBody = Render_Markdown_Body(singleMergeMeta.body);
  const singlePrPill = singleMergeMeta.isPrMerge ? `${Render_Pr_Pill(singleMergeMeta)} ` : "";
  const singleBranch = data.branch || "main";
  const singleStacked = shouldStack_Meta_Bar([singleBranch]);
  const metaLeft = [
    Render_Branch_Pill(singleBranch, null, singleStacked ? Max_Stacked_Branch_Chars : Max_Branch_Label_Chars),
    data.compareStatus === "behind" ? `<span class="ref-state-tag">FORCE RESET</span>` : "",
    `<span class="ref-state-tag">${commitCount} COMMIT${commitCount > 1 ? "S" : ""}</span>`
  ].filter(Boolean).join("");

  return `
    <section class="event-card event-card--push">
      <div class="card-top-row">
        <div class="card-top-left">
          <span class="event-badge event-badge--push">${theme.badgeLabel}</span>
          <span class="tag-identifier">当前SHA: ${Escape_Html(data.fullSha || data.sha ? String(data.fullSha || data.sha).slice(0, 16) : "HEAD")}</span>
        </div>
        <div class="card-top-right">
          ${Render_Ci_Badge(data.ciBadge)}
          ${Render_Actor_Stack(Collect_Card_Authors([], { author: data.author || "committer", avatarImage: data.avatarImage }))}
        </div>
      </div>
      <div class="headline-text headline-text--flex">${singlePrPill}${Render_Badge_Pair(commitParts.type, commitParts.scope)}<span class="headline-main">${Escape_Html(commitParts.message || singleMergeMeta.displayTitle)}</span></div>
      ${singleBody ? `<div class="summary-box md-body">${singleBody}</div>` : ""}
      ${Render_Meta_Bar(metaLeft, Render_Diff_Compact(data.additions, data.deletions, data.changedFiles, data.apiFilesCapped), singleStacked)}
      ${Render_File_Shelf(data.files, "变更文件", data.changedFiles, data.apiFilesCapped, {
        diffPreview: eventType === "commit" && commitCount === 1 && !singleMergeMeta.isPrMerge && data.compareStatus !== "behind" && data.commitCountApproximate !== true
      })}
    </section>
  `;
}

function Locate_Template_Path(resourcesRoot) {
  const candidates = [
    path.join(resourcesRoot, "resources/html/push/git_notice.html"),
    path.join(resourcesRoot, "CowCoo/resources/html/push/git_notice.html"),
    path.resolve(process.cwd(), "CowCoo/resources/html/push/git_notice.html"),
    path.resolve(process.cwd(), "resources/html/push/git_notice.html")
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function Split_Repo_Name(repoName = "") {
  const normalized = String(repoName ?? "").trim();
  const segments = normalized.split("/").filter(Boolean);
  return segments.length < 2
    ? { repo: normalized || "未命名仓库", owner: "未知所有者" }
    : { repo: segments[segments.length - 1], owner: segments.slice(0, -1).join("/") };
}

function Build_Card_Template_Data(eventData = {}, options = {}) {
  const { resourcesRoot = "" } = options;
  const { provider = "github", repoName = "owner/repo", eventType = "commit", data = {} } = eventData;

  const eventRule = Resolve_Event_Rule({ eventType, data });
  const providerAdapter = Create_Provider_Adapter(provider, resourcesRoot);
  const providerSvg = providerAdapter.Resolve_Icon();
  const repoDisplay = Split_Repo_Name(repoName);

  const bodyContentHtml = Format_Card_Inner_Html(eventRule, data, eventType);
  const eventTime = Resolve_Event_Time(eventType, data);
  const eventTone = Resolve_Header_Tone(eventType, data);

  return {
    eventRule,
    providerAdapter,
    data: {
      RepoName: repoDisplay.repo,
      OwnerName: repoDisplay.owner,
      EventTimeVerb: eventTime.verb,
      EventTimeDate: eventTime.date,
      EventTimeClock: eventTime.clock,
      EventTimeAgo: eventTime.ago,
      EventTone: eventTone,
      BadgeLabel: eventRule.theme.badgeLabel,
      ProviderLabel: providerAdapter.label,
      ProviderSvg: providerSvg,
      OctocatIcon: Load_Octocat_Icon(resourcesRoot),
      CardContentHtml: bodyContentHtml
    }
  };
}

export function Generate_Card_Html(eventData = {}, options = {}) {
  const { resourcesRoot = "" } = options;
  const { repoName = "owner/repo" } = eventData;
  const { eventRule, providerAdapter, data } = Build_Card_Template_Data(eventData, { resourcesRoot });

  const templatePath = Locate_Template_Path(resourcesRoot);
  if (templatePath) {
    try {
      const templateRaw = fs.readFileSync(templatePath, "utf-8");
      return templateRaw
        .replaceAll("{{Cow_Res_Path}}", Res_Base_Url)
        .replaceAll("{{RepoName}}", Escape_Html(data.RepoName))
        .replaceAll("{{OwnerName}}", Escape_Html(data.OwnerName))
        .replaceAll("{{EventTimeVerb}}", data.EventTimeVerb)
        .replaceAll("{{EventTimeDate}}", data.EventTimeDate)
        .replaceAll("{{EventTimeClock}}", data.EventTimeClock)
        .replaceAll("{{EventTimeAgo}}", data.EventTimeAgo)
        .replaceAll("{{EventTone}}", data.EventTone)
        .replaceAll("{{@ProviderSvg}}", data.ProviderSvg)
        .replaceAll("{{@OctocatIcon}}", data.OctocatIcon)
        .replaceAll("{{@CardContentHtml}}", data.CardContentHtml);
    } catch {
      return Build_Fallback_Card_Html(eventRule, providerAdapter, data.ProviderSvg, repoName, data.CardContentHtml);
    }
  }

  return Build_Fallback_Card_Html(eventRule, providerAdapter, data.ProviderSvg, repoName, data.CardContentHtml);
}

function Build_Fallback_Card_Html(eventRule, providerAdapter, providerSvg, repoName, bodyContentHtml) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: transparent; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; width: 760px; padding: 12px; }
    .main-wrapper { border-radius: 32px; padding: 5px; background: repeating-linear-gradient(-45deg, #dde5f6 0px, #dde5f6 8px, #eef2fc 8px, #eef2fc 16px); border: 2.5px solid #c5d5ef; box-shadow: 0 8px 0 #dbe4f3, inset 0 1px 0 #ffffff; }
    .container { background-color: #fcfdff; border-radius: 26px; padding: 24px; border: 2px solid #ffffff; box-shadow: inset 0 0 0 1.5px #e8eef9; }
    .header { display: flex; align-items: center; justify-content: space-between; padding-bottom: 16px; border-bottom: 2px dashed #dbe4f3; margin-bottom: 18px; }
  </style>
</head>
<body style="{{RenderMatrix}}">
  <div class="main-wrapper">
    <div class="container">
      <div class="header">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="width:46px;height:46px;border-radius:12px;background:#ffffff;border:1.5px solid #dbe4f3;display:flex;align-items:center;justify-content:center;padding:8px;">
            ${providerSvg}
          </div>
          <div>
            <div style="font-size:18px;font-weight:800;color:#0f172a;">${Escape_Html(repoName)}</div>
            <div style="font-size:12px;color:#64748b;">平台：${Escape_Html(providerAdapter?.label ?? "")}</div>
          </div>
        </div>
        <div style="background:${Escape_Html(eventRule?.theme?.badgeColor ?? "#3b82f6")};color:#ffffff;font-size:11px;font-weight:800;padding:4px 10px;border-radius:6px;">
          ${Escape_Html(eventRule?.theme?.badgeLabel ?? "")}
        </div>
      </div>
      ${bodyContentHtml}
    </div>
  </div>
</body>
</html>`;
}

export async function Render_Event_Card(eventData = {}, options = {}) {
  const { Morpheus = null, Hades: HadesInjected = null, segment = null, resourcesRoot = "", MiaoPluginMBT = null, signal = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);

  if (!Morpheus?.shot) {
    Hades?.W?.("画报渲染器未就绪，跳过推送卡片渲染");
    return null;
  }
  if (signal?.aborted) {
    const err = new Error("渲染已取消");
    err.name = "AbortError";
    err.code = "ABORT_ERR";
    throw err;
  }

  const card = Build_Card_Template_Data(eventData, { resourcesRoot });
  try {
    let img = await Morpheus.shot("Git-Notice", {
      tplName: "push/git_notice.html",
      data: card.data,
      width: 760,
      pageBoundingRect: { selector: "body" },
      Transparent_Background: true,
      logger: Hades,
      signal
    });
    if (!img && resourcesRoot && !signal?.aborted) {
      const templatePath = Locate_Template_Path(resourcesRoot);
      if (templatePath) {
        img = await Morpheus.shot("Git-Notice", {
          tplFile: templatePath,
          data: card.data,
          width: 760,
          pageBoundingRect: { selector: "body" },
          Transparent_Background: true,
          logger: Hades,
          signal
        });
      }
    }
    if (!img) return null;
    if (typeof MiaoPluginMBT?.ToImgSeg === "function") return MiaoPluginMBT.ToImgSeg(img);
    if (Buffer.isBuffer(img) && typeof segment?.image === "function") return segment.image(`base64://${img.toString("base64")}`);
    return img || null;
  } catch (err) {
    if (err?.name === "AbortError" || signal?.aborted) throw err;
    Hades?.E?.("画报渲染失败:", err);
    return null;
  }
}

export async function Render_Help_Panel(options = {}) {
  const { Morpheus = null, Hades: HadesInjected = null, width = 920, checkInterval = 15 } = options;
  const Hades = Resolve_Hades(options, HadesInjected);

  if (!Morpheus?.shot) {
    Hades?.W?.("画报渲染器未就绪，跳过推送手册渲染");
    return null;
  }

  try {
    return await Morpheus.shot("Git-Push-Help", {
      tplName: "help/push_help.html",
      data: { width, checkInterval },
      width,
      pageBoundingRect: { selector: "body" },
      Transparent_Background: true,
      logger: Hades
    });
  } catch (err) {
    Hades?.E?.("推送手册渲染失败:", err);
    return null;
  }
}

const Event_Switch_Board = [
  { kind: "commit", name: "代码提交", short: "commit", alias: "commit · 提交", tone: "mint", note: "有新提交进来，提交信息和变更文件会推给你" },
  { kind: "release", name: "新版本", short: "release", alias: "release · 发布 · 版本", tone: "amber", note: "仓库打上新的版本号，更新日志会推给你" },
  { kind: "pull_request", name: "合并请求", short: "pr", alias: "pr · pull · 合并", tone: "sky", note: "有人开合并请求或者被合进去，详情会推给你" },
  { kind: "build", name: "构建结果", short: "build", alias: "build · 构建", tone: "violet", note: "构建跑完，结果和耗时都会推给你" },
  { kind: "ci", name: "持续集成", short: "ci", alias: "ci · 持续集成 · 流水线", tone: "cyan", note: "流水线跑完或者状态变化，结果会推给你" }
];

function Format_Switch_Stamp() {
  const { date, clock } = Format_Event_Stamp(Date.now());
  return `${date.slice(5)} ${clock}`;
}

export function Build_Event_Switch_Data(options = {}) {
  const { switches = {}, checkInterval = 15 } = options;
  const events = Event_Switch_Board.map((item) => ({ ...item, enabled: switches?.[item.kind] !== false }));
  const totalCount = events.length;
  const openCount = events.filter((item) => item.enabled).length;
  const closedCount = totalCount - openCount;
  const summaryTone = !closedCount ? "all" : openCount ? "part" : "none";
  const summaryText = summaryTone === "all" ? "全部开启" : summaryTone === "none" ? "全部关闭" : `已关 ${closedCount} 类`;
  return {
    stamp: Format_Switch_Stamp(),
    checkInterval,
    openCount,
    totalCount,
    summaryTone,
    summaryText,
    events
  };
}

export async function Render_Event_Switch_Panel(options = {}) {
  const { Morpheus = null, Hades: HadesInjected = null, width = 660 } = options;
  const Hades = Resolve_Hades(options, HadesInjected);

  if (!Morpheus?.shot) {
    Hades?.W?.("画报渲染器未就绪，跳过事件开关图渲染");
    return null;
  }

  try {
    return await Morpheus.shot("Git-Event-Switch", {
      tplName: "push/git_event_switch.html",
      data: Build_Event_Switch_Data(options),
      width,
      pageBoundingRect: { selector: "body" },
      Transparent_Background: true,
      logger: Hades
    });
  } catch (err) {
    Hades?.E?.("事件开关渲染失败:", err);
    return null;
  }
}

const Compact_Board_Threshold = 7;
const Board_Page_Size = 50;
const Visible_Groups_Card = 6;
const Visible_Groups_Compact = 4;

function Format_Last_Poll(timestamp) {
  const numeric = Number(timestamp);
  if (!(numeric > 0)) return "";
  const { date, clock } = Format_Event_Stamp(numeric);
  return `${date.slice(5)} ${clock}`;
}

function Format_Last_Poll_Full(timestamp) {
  const numeric = Number(timestamp);
  if (!(numeric > 0)) return "";
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).formatToParts(new Date(numeric));
  const pick = (type) => parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}:${pick("second")}`;
}

export function Build_Target_Board_Data(options = {}) {
  const {
    targetBoard = {},
    checkInterval = 15,
    runtimeMap = null,
    page = 1,
    pageSize = Board_Page_Size
  } = options;
  const rawRepos = Array.isArray(targetBoard?.repos) ? targetBoard.repos : [];
  const switches = targetBoard?.eventSwitches ?? {};
  const masterNotify = targetBoard?.masterNotify !== false;
  const autoCheck = targetBoard?.autoCheck !== false;
  const eventSwitches = Event_Switch_Board.map((item) => ({
    kind: item.kind,
    short: item.short,
    label: item.name,
    enabled: switches?.[item.kind] !== false
  }));

  const isCompactLayout = rawRepos.length >= Compact_Board_Threshold;
  const layoutMode = isCompactLayout ? "compact" : "cards";
  const maxVisibleGroups = isCompactLayout ? Visible_Groups_Compact : Visible_Groups_Card;

  const groupSet = new Set();
  const allRepos = rawRepos.map((repo, index) => {
    const groups = Array.isArray(repo?.groups) ? repo.groups.map(String).filter(Boolean) : [];
    for (const gid of groups) groupSet.add(gid);

    const visibleGroups = groups.slice(0, maxVisibleGroups);
    const groupOverflow = Math.max(0, groups.length - visibleGroups.length);

    const providerRule = Resolve_Provider_Rule(repo?.provider);
    const repoKey = String(repo?.key || repo?.repoName || "");
    const repoName = String(repo?.repoName || repoKey);
    const alias = String(repo?.alias || "").trim();
    const split = Split_Repo_Name(repoName);
    const displayName = alias || (split.owner === "未知所有者" ? split.repo : repoName);
    const subKey = alias && alias !== repoName ? repoName : "";

    const notifyMaster = repo?.notifyMaster ?? "default";
    const isMasterEffective = notifyMaster === "default" ? masterNotify : notifyMaster === true;
    const masterText =
      notifyMaster === "default"
        ? masterNotify
          ? "跟随全局 · 开启"
          : "跟随全局 · 关闭"
        : notifyMaster
          ? "单独开启"
          : "单独关闭";
    const masterShortText = isMasterEffective ? "主人通知 开" : "主人通知 关";

    const isNobodyReceiving = !groups.length && !isMasterEffective;
    const runtime = runtimeMap instanceof Map ? runtimeMap.get(repoKey) : runtimeMap?.[repoKey];
    const failCount = Number(runtime?.failCount) || 0;

    return {
      indexLabel: String(index + 1).padStart(2, "0"),
      key: repoKey,
      displayName,
      subKey,
      url: String(repo?.url || ""),
      provider: providerRule.provider,
      providerLabel: providerRule.label,
      codeIcon: providerRule.codeIcon,
      groups,
      visibleGroups,
      groupOverflow,
      masterEffective: isMasterEffective,
      masterText,
      masterShortText,
      pullWatch: repo?.pullWatch !== false,
      nobodyReceives: isNobodyReceiving,
      lastSuccessText: Format_Last_Poll(runtime?.lastSuccessAt),
      lastSuccessFullText: Format_Last_Poll_Full(runtime?.lastSuccessAt),
      failCount
    };
  });

  const safePageSize = Math.max(1, Number(pageSize) || Board_Page_Size);
  const totalPages = Math.max(1, Math.ceil(allRepos.length / safePageSize));
  const requestedPage = Number(page) || 1;
  const currentPage = Math.min(totalPages, Math.max(1, requestedPage));
  const startIndex = (currentPage - 1) * safePageSize;
  const repos = allRepos.slice(startIndex, startIndex + safePageSize);
  const warnCount = allRepos.filter((item) => item.nobodyReceives || item.failCount > 0).length;

  return {
    autoCheck,
    checkInterval,
    masterNotify,
    repoCount: allRepos.length,
    groupCount: groupSet.size,
    warnCount,
    layoutMode,
    isCompactLayout,
    currentPage,
    totalPages,
    isPaged: totalPages > 1,
    pageRepoCount: repos.length,
    nextPage: currentPage < totalPages ? currentPage + 1 : 0,
    eventSwitches,
    repos
  };
}

export async function Render_Target_Board_Panel(options = {}) {
  const { Morpheus = null, Hades: HadesInjected = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);

  if (!Morpheus?.shot) {
    Hades?.W?.("画报渲染器未就绪，跳过推送列表图渲染");
    return null;
  }

  try {
    const data = Build_Target_Board_Data(options);
    const width = options.width ?? (data.isCompactLayout ? 800 : 680);
    return await Morpheus.shot("Git-Push-List", {
      tplName: "push/git_push_list.html",
      data,
      width,
      pageBoundingRect: { selector: "body" },
      Transparent_Background: true,
      logger: Hades
    });
  } catch (err) {
    Hades?.E?.("推送列表渲染失败:", err);
    return null;
  }
}

export default {
  Generate_Card_Html,
  Render_Event_Card,
  Render_Help_Panel,
  Render_Event_Switch_Panel,
  Render_Target_Board_Panel
};