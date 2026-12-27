const Avatar_Grid_Size = 8;
const Avatar_Canvas_Size = 64;

const Skin_Tone_List = ["#f7d7b8", "#efc59c", "#e2ab80", "#cb9166", "#ae7449", "#8d5b36", "#74482a"];
const Hair_Tone_List = ["#241a12", "#33231a", "#4a2f1b", "#6b4220", "#8f5c25", "#b9853c", "#d9bd77", "#3a3a3a", "#5c3a86", "#8d2f4f"];
const Eye_Tone_List = ["#1f2937", "#1e3a8a", "#0f766e", "#6d28d9", "#92400e", "#b91c1c", "#0e7490"];

const Hair_Shape_List = [
  ["########", "########", "#......#", "#......#"],
  ["########", "########", "##....##", "#......#"],
  ["########", "########", "#......#", "#......#", "#......#", "#......#"],
  ["..####..", "...##...", "...##...", "........"],
  ["########", "#......#", "........", "........"],
  ["########", "#######.", "#......#", "........"]
];

const Shadow_Ratio = 0.88;

function Hash_Seed(seed = "") {
  const text = String(seed ?? "");
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function Create_Seeded_Random(seed = 0) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function Shade_Color(hexColor = "#000000", ratio = 1) {
  const text = String(hexColor).replace("#", "");
  const channels = [0, 2, 4].map((offset) => {
    const value = Math.round(Number.parseInt(text.slice(offset, offset + 2), 16) * ratio);
    return Math.max(0, Math.min(255, Number.isFinite(value) ? value : 0)).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

function Pick_Tone(list = [], random = () => 0) {
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))] ?? list[0];
}

function Compose_Pixel_Grid(random = () => 0) {
  const skinTone = Pick_Tone(Skin_Tone_List, random);
  const hairTone = Pick_Tone(Hair_Tone_List, random);
  const eyeTone = Pick_Tone(Eye_Tone_List, random);
  const hairShape = Pick_Tone(Hair_Shape_List, random);
  const browTone = Shade_Color(hairTone, 0.78);
  const noseTone = Shade_Color(skinTone, 0.9);
  const mouthTone = Shade_Color(skinTone, 0.58);
  const grid = Array.from({ length: Avatar_Grid_Size }, () => Array(Avatar_Grid_Size).fill(skinTone));

  const paint = (x, y, color) => {
    if (x >= 0 && x < Avatar_Grid_Size && y >= 0 && y < Avatar_Grid_Size) {
      grid[y][x] = color;
    }
  };

  paint(3, 4, noseTone);
  paint(4, 4, noseTone);
  paint(3, 5, mouthTone);
  paint(4, 5, mouthTone);
  paint(1, 2, browTone);
  paint(2, 2, browTone);
  paint(5, 2, browTone);
  paint(6, 2, browTone);
  paint(1, 3, "#ffffff");
  paint(2, 3, eyeTone);
  paint(5, 3, eyeTone);
  paint(6, 3, "#ffffff");

  hairShape.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (cell === "#") {
        paint(x, y, hairTone);
      }
    });
  });

  for (let index = 0; index < Avatar_Grid_Size; index += 1) {
    paint(Avatar_Grid_Size - 1, index, Shade_Color(grid[index][Avatar_Grid_Size - 1], Shadow_Ratio));
    paint(index, Avatar_Grid_Size - 1, Shade_Color(grid[Avatar_Grid_Size - 1][index], Shadow_Ratio));
  }

  return grid;
}

function Render_Pixel_Svg(grid = []) {
  const runs = [];
  grid.forEach((row, y) => {
    let start = 0;
    while (start < Avatar_Grid_Size) {
      const color = row[start];
      let end = start + 1;
      while (end < Avatar_Grid_Size && row[end] === color) {
        end += 1;
      }
      runs.push(`<rect x="${start}" y="${y}" width="${end - start}" height="1" fill="${color}"/>`);
      start = end;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Avatar_Grid_Size} ${Avatar_Grid_Size}" width="${Avatar_Canvas_Size}" height="${Avatar_Canvas_Size}" shape-rendering="crispEdges">${runs.join("")}</svg>`;
}

export function Generate_Pixel_Avatar(seed = "") {
  const grid = Compose_Pixel_Grid(Create_Seeded_Random(Hash_Seed(seed)));
  return `data:image/svg+xml;base64,${Buffer.from(Render_Pixel_Svg(grid), "utf8").toString("base64")}`;
}

export function Generate_Bot_Avatar(seed = "") {
  const accents = ["#6366f1", "#3b82f6", "#0ea5e9", "#8b5cf6", "#14b8a6"];
  const accent = accents[Hash_Seed(seed) % accents.length] || accents[0];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${Avatar_Canvas_Size}" height="${Avatar_Canvas_Size}"><rect width="24" height="24" rx="12" fill="#f1f5f9"/><line x1="12" y1="4.5" x2="12" y2="7.5" stroke="${accent}" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="4" r="1.4" fill="${accent}"/><rect x="6" y="7.5" width="12" height="10" rx="3" fill="#ffffff" stroke="${accent}" stroke-width="1.6"/><circle cx="9.7" cy="12.2" r="1.35" fill="${accent}"/><circle cx="14.3" cy="12.2" r="1.35" fill="${accent}"/><rect x="9.5" y="14.8" width="5" height="1.4" rx="0.7" fill="#94a3b8"/><rect x="4" y="10.8" width="2" height="3.6" rx="1" fill="${accent}"/><rect x="18" y="10.8" width="2" height="3.6" rx="1" fill="${accent}"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

export default {
  Generate_Pixel_Avatar,
  Generate_Bot_Avatar
};
