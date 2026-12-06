const Intent_Text_Max = 240;
const Intent_Candidate_Limit = 5;
const Intent_Source_Limit = 128;
const Intent_Min_Score = 0.16;
const Intent_Punctuation_Reg = /[\p{P}\p{S}]+/gu;

const Compact_Text = (text) => String(text ?? "").replace(/\s+/g, "");

const Limit_Text = (text) => Array.from(String(text ?? "")).slice(0, Intent_Text_Max).join("");

const Normalize_Intent_Text = (rawText) =>
  Limit_Text(
    String(rawText ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(Intent_Punctuation_Reg, " ")
      .replace(/\s+/g, " ")
      .trim()
  );

const Build_Gram_Count = (text, size) => {
  const chars = Array.from(Compact_Text(text));
  const gramSize = Math.max(1, Math.min(size, chars.length));
  const counts = new Map();
  if (chars.length === 0) return counts;
  for (let index = 0; index <= chars.length - gramSize; index += 1) {
    const gram = chars.slice(index, index + gramSize).join("");
    counts.set(gram, (counts.get(gram) ?? 0) + 1);
  }
  return counts;
};

const Count_Intersection = (left, right) => {
  let total = 0;
  for (const [gram, count] of left) {
    total += Math.min(count, right.get(gram) ?? 0);
  }
  return total;
};

const Count_Total = (counts) => {
  let total = 0;
  for (const count of counts.values()) total += count;
  return total;
};

const Dice_Similarity = (left, right, size) => {
  const leftCounts = Build_Gram_Count(left, size);
  const rightCounts = Build_Gram_Count(right, size);
  const total = Count_Total(leftCounts) + Count_Total(rightCounts);
  if (total === 0) return 0;
  return (2 * Count_Intersection(leftCounts, rightCounts)) / total;
};

const Edit_Similarity = (left, right) => {
  const leftChars = Array.from(Compact_Text(left));
  const rightChars = Array.from(Compact_Text(right));
  if (leftChars.length === 0 || rightChars.length === 0) return 0;
  let previous = Array.from({ length: rightChars.length + 1 }, (_, index) => index);
  for (let leftIndex = 0; leftIndex < leftChars.length; leftIndex += 1) {
    const current = [leftIndex + 1];
    for (let rightIndex = 0; rightIndex < rightChars.length; rightIndex += 1) {
      const substitution = previous[rightIndex] + (leftChars[leftIndex] === rightChars[rightIndex] ? 0 : 1);
      current[rightIndex + 1] = Math.min(previous[rightIndex + 1] + 1, current[rightIndex] + 1, substitution);
    }
    previous = current;
  }
  return 1 - previous[rightChars.length] / Math.max(leftChars.length, rightChars.length);
};

const Score_Normalized_Text = (left, right) => {
  const leftCompact = Compact_Text(left);
  const rightCompact = Compact_Text(right);
  if (!leftCompact || !rightCompact) return 0;
  if (leftCompact === rightCompact) return 1;
  const bigramScore = Dice_Similarity(leftCompact, rightCompact, 2);
  const charScore = Dice_Similarity(leftCompact, rightCompact, 1);
  const editScore = Edit_Similarity(leftCompact, rightCompact);
  let score = bigramScore * 0.5 + charScore * 0.2 + editScore * 0.3;
  const shorter = leftCompact.length <= rightCompact.length ? leftCompact : rightCompact;
  const longer = leftCompact.length <= rightCompact.length ? rightCompact : leftCompact;
  if (shorter.length >= 4 && longer.includes(shorter)) {
    score = Math.max(score, 0.45 + (shorter.length / longer.length) * 0.45);
  }
  return Math.max(0, Math.min(1, score));
};

const Score_Intent_Text = (left, right) => Score_Normalized_Text(Normalize_Intent_Text(left), Normalize_Intent_Text(right));

const Rank_Intent_Commands = (rawText, commandCandidates = [], options = {}) => {
  const normalizedText = Normalize_Intent_Text(rawText);
  const numericLimit = Number(options.limit ?? Intent_Candidate_Limit);
  const limit = Number.isFinite(numericLimit) ? Math.max(1, Math.min(10, Math.floor(numericLimit))) : Intent_Candidate_Limit;
  const numericMinScore = Number(options.minScore ?? Intent_Min_Score);
  const minScore = Number.isFinite(numericMinScore) ? Math.max(0, Math.min(1, numericMinScore)) : Intent_Min_Score;
  if (!normalizedText || !Array.isArray(commandCandidates)) return { text: normalizedText, candidates: [] };

  const seen = new Set();
  const ranked = [];
  const sourceList = commandCandidates.slice(0, Intent_Source_Limit);
  for (let index = 0; index < sourceList.length; index += 1) {
    const item = sourceList[index];
    const intent = String(item?.intent ?? "").trim();
    const command = Limit_Text(String(item?.command ?? item?.text ?? "").trim());
    if (!intent || !command) continue;
    const normalizedCommand = Normalize_Intent_Text(command);
    const dedupeKey = `${intent}:${normalizedCommand}`;
    if (!normalizedCommand || seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    const score = Score_Normalized_Text(normalizedText, normalizedCommand);
    if (score < minScore) continue;
    ranked.push({ intent, command: command.replace(/\s+/g, " "), score, index });
  }

  ranked.sort((left, right) => right.score - left.score || left.index - right.index);
  return {
    text: normalizedText,
    candidates: ranked.slice(0, limit).map(({ intent, command, score }) => ({ intent, command, score: Math.round(score * 1000) / 1000 }))
  };
};

const Build_Match_Prompt = (rawText, matchResult = {}, basePrompt = "") => {
  const originalPrompt = String(basePrompt ?? "").trim() || `用户原始指令：${String(rawText ?? "").trim()}`;
  const sections = [
    "用户原始指令是唯一事实来源；本地相似指令仅用于纠正多余空格、异常符号、字母误写、错别字和轻微不对版，不得照抄候选中的股票、仓库、群号、开关或页码参数。",
    originalPrompt,
    `本地清洗文本：${matchResult.text || "（空）"}`
  ];
  const candidates = Array.isArray(matchResult.candidates) ? matchResult.candidates : [];
  if (candidates.length > 0) {
    sections.push("相似指令候选（按本地相似度降序）：");
    candidates.forEach((item, index) => {
      sections.push(`${index + 1}. intent=${item.intent} | similarity=${item.score} | command=${item.command}`);
    });
  } else {
    sections.push("相似指令候选：无");
  }
  sections.push("请按系统约定只返回 JSON；候选均不符合时依据原始指令判断，完全无关或无法判断时返回 none。");
  return sections.join("\n");
};

export { Normalize_Intent_Text, Score_Intent_Text, Rank_Intent_Commands, Build_Match_Prompt };
export default { Normalize_Intent_Text, Score_Intent_Text, Rank_Intent_Commands, Build_Match_Prompt };
