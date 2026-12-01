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

export default {
  Generate_Pixel_Avatar
};
