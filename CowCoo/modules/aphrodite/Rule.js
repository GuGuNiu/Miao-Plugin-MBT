import { Unseal_Text } from "../infra/Calypso.js";
import { Escape_Reg } from "./Config.js";

const Alias_Cipher = ["Gb53sSbe", "Jk_-TUs"];

const Site_Prefix = () => `(?:${Escape_Reg(Unseal_Text(Alias_Cipher))}|图站)`;

const Random_Phrases = ["我要看妹子", "我要看写真", "来份妹子图"];

const Random_Pattern = Random_Phrases.map((phrase) => Escape_Reg(phrase)).join("|");

const Build_Spec = (name, source, parse) => ({ name, source, re: new RegExp(source), parse });

const Command_Spec_List = [
  Build_Spec("help", `^#?${Site_Prefix()}\\s*帮助$`, () => ({})),
  Build_Spec("search", `^#?${Site_Prefix()}\\s*(?:搜索|搜)\\s*(.*)$`, (m) => {
    const tokens = String(m[1] || "").trim().split(/\s+/).filter(Boolean);
    let page = 1;
    if (tokens.length > 1 && /^\d+$/.test(tokens[tokens.length - 1])) {
      page = Math.max(1, Number(tokens.pop()) || 1);
    }
    return { keyword: tokens.join(" "), page };
  }),
  Build_Spec("gallery", `^#?${Site_Prefix()}\\s*解析\\s*(.*)$`, (m) => {
    const tokens = String(m[1] || "").trim().split(/\s+/).filter(Boolean);
    const target = tokens[0] || "";
    const page = tokens[1] && /^\d+$/.test(tokens[1]) ? Math.max(1, Number(tokens[1]) || 1) : 1;
    const pageSize = tokens[2] && /^\d+$/.test(tokens[2]) ? Math.max(6, Math.min(36, Number(tokens[2]) || 12)) : 12;
    return { target, page, pageSize };
  }),
  Build_Spec("random", `^(?:#?(?:${Random_Pattern})|#?${Site_Prefix()}\\s*(?:${Random_Pattern}))$`, () => ({}))
];

export const Aphrodite_Rule_List = Command_Spec_List.map((spec) => ({ reg: spec.source, fnc: "Route" }));

const Site_Hash_Reg = new RegExp(`^#${Site_Prefix()}`);

export function isSiteHashCommand(text) {
  return Site_Hash_Reg.test(String(text ?? "").trim());
}

export function Parse_Command(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return null;
  for (const spec of Command_Spec_List) {
    const matched = spec.re.exec(text);
    if (matched) return { command: spec.name, ...spec.parse(matched) };
  }
  return null;
}

export function Require_Non_Empty_Target(target, actionLabel) {
  const clean = String(target || "").trim();
  if (!clean) {
    return {
      ok: false,
      message: `还差一部图集的编号或链接，先在${actionLabel}后面补上后再试。`
    };
  }
  return { ok: true, target: clean };
}
