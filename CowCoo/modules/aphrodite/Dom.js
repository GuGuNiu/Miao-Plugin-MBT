const Entity_Map = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " "
};

const Void_Tag_Set = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

export function Decode_Entities(text) {
  if (!text) return "";
  return String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    const lower = code.toLowerCase();
    if (Entity_Map[lower]) return Entity_Map[lower];
    if (lower.startsWith("#x")) {
      const num = parseInt(lower.slice(2), 16);
      return Number.isFinite(num) ? String.fromCodePoint(num) : match;
    }
    if (lower.startsWith("#")) {
      const num = parseInt(lower.slice(1), 10);
      return Number.isFinite(num) ? String.fromCodePoint(num) : match;
    }
    return match;
  });
}

export function Parse_Attributes(raw) {
  const attrs = {};
  if (!raw) return attrs;
  const re = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = re.exec(raw))) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[key] = Decode_Entities(val);
  }
  return attrs;
}

export function Has_Class(classAttr, targetClass) {
  if (!classAttr || !targetClass) return false;
  return String(classAttr).split(/\s+/).filter(Boolean).includes(targetClass);
}

export function Strip_Tags(html) {
  if (!html) return "";
  return Decode_Entities(String(html).replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<style\b[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

export function Find_Tag_Openings(html, tagName) {
  const items = [];
  if (!html || !tagName) return items;
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`<${escaped}(?=[\\s/>])([^>]*)>`, "gi");
  let match;
  while ((match = re.exec(html))) {
    items.push({
      start: match.index,
      contentStart: match.index + match[0].length,
      rawTag: match[0],
      attrs: Parse_Attributes(match[1])
    });
  }
  return items;
}

export function Extract_Tag_Blocks(html, tagName, options = {}) {
  if (!html || !tagName) return [];
  const { limit = 500 } = options;
  const target = tagName.toLowerCase();
  const tokenRe = new RegExp(`<(/?)${target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[\\s/>])([^>]*)>`, "gi");
  const isVoid = Void_Tag_Set.has(target);
  const blocks = [];
  const stack = [];
  let match;
  while ((match = tokenRe.exec(html))) {
    const isClosing = match[1] === "/";
    if (isVoid) {
      if (!isClosing) {
        blocks.push({
          attrs: Parse_Attributes(match[2]),
          innerHtml: "",
          outerHtml: match[0],
          start: match.index,
          end: match.index + match[0].length
        });
        if (blocks.length >= limit) break;
      }
      continue;
    }
    if (!isClosing) {
      const selfClosing = /\/\s*>$/.test(match[0]);
      if (selfClosing) {
        blocks.push({
          attrs: Parse_Attributes(match[2]),
          innerHtml: "",
          outerHtml: match[0],
          start: match.index,
          end: match.index + match[0].length
        });
        if (blocks.length >= limit) break;
        continue;
      }
      stack.push({
        start: match.index,
        contentStart: match.index + match[0].length,
        attrs: Parse_Attributes(match[2])
      });
    } else if (stack.length > 0) {
      const opened = stack.pop();
      blocks.push({
        depth: stack.length,
        attrs: opened.attrs,
        innerHtml: html.slice(opened.contentStart, match.index),
        outerHtml: html.slice(opened.start, match.index + match[0].length),
        start: opened.start,
        end: match.index + match[0].length
      });
      if (stack.length === 0 && blocks.length >= limit) break;
    }
  }
  blocks.sort((left, right) => left.start - right.start);
  return blocks.slice(0, limit);
}

export function Find_Element_By_Class(html, className, tagNames = ["div", "section", "p", "span", "input", "a", "button"]) {
  const hits = [];
  for (const tag of tagNames) {
    for (const block of Extract_Tag_Blocks(html, tag)) {
      if (Has_Class(block.attrs.class, className)) hits.push({ tag, ...block });
    }
  }
  return hits.sort((left, right) => left.start - right.start);
}

export function First_Tag_Text(html, tagName) {
  const blocks = Extract_Tag_Blocks(html, tagName, { limit: 1 });
  return blocks.length > 0 ? Strip_Tags(blocks[0].innerHtml) : "";
}
