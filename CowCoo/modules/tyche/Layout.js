const Gap_Default_Px = 3;
const Min_Value = 1e-6;

const Sum_Value = (itemList = []) => itemList.reduce((total, item) => total + Math.max(Number(item.value) || 0, 0), 0);

const Worst_Ratio = (rowList = [], side = 1) => {
  const sum = Sum_Value(rowList);
  if (sum <= 0 || side <= 0) return Infinity;
  let max = 0;
  let min = Infinity;
  for (const item of rowList) {
    const area = Math.max(Number(item.value) || 0, Min_Value);
    if (area > max) max = area;
    if (area < min) min = area;
  }
  const sideSquared = side * side;
  const sumSquared = sum * sum;
  return Math.max((sideSquared * max) / sumSquared, sumSquared / (sideSquared * min));
};

const Layout_Row = (rowList = [], rect, out) => {
  const rowSum = Sum_Value(rowList);
  if (rowSum <= 0) return;
  const horizontal = rect.w >= rect.h;
  const side = horizontal ? rect.h : rect.w;
  const stripDepth = rowSum / side;
  let cursor = horizontal ? rect.y : rect.x;

  for (const item of rowList) {
    const area = Math.max(Number(item.value) || 0, Min_Value);
    const extent = area / stripDepth;
    if (horizontal) {
      out.push({ ...item, x: rect.x, y: cursor, w: stripDepth, h: extent });
      cursor += extent;
    } else {
      out.push({ ...item, x: cursor, y: rect.y, w: extent, h: stripDepth });
      cursor += extent;
    }
  }

  if (horizontal) {
    rect.x += stripDepth;
    rect.w -= stripDepth;
  } else {
    rect.y += stripDepth;
    rect.h -= stripDepth;
  }
};

export class Layout {
  constructor(options = {}) {
    const { gap = Gap_Default_Px } = options;
    this._Gap = Math.max(0, Number(gap) || 0);
  }

  get gap() {
    return this._Gap;
  }

  Squarify(itemList = [], rect = { x: 0, y: 0, w: 1, h: 1 }) {
    const clean = itemList
      .map((item, index) => ({ ...item, order: index, value: Math.max(Number(item.value) || 0, Min_Value) }))
      .sort((left, right) => right.value - left.value);
    const out = [];
    if (clean.length === 0) return out;
    const box = { x: rect.x, y: rect.y, w: Math.max(rect.w, Min_Value), h: Math.max(rect.h, Min_Value) };
    const totalValue = Sum_Value(clean);
    const areaScale = totalValue > 0 ? (box.w * box.h) / totalValue : 1;
    const pending = clean.map((item) => ({ ...item, value: item.value * areaScale }));

    while (pending.length > 0) {
      if (pending.length === 1) {
        out.push({ ...pending[0], x: box.x, y: box.y, w: box.w, h: box.h });
        pending.length = 0;
        break;
      }
      const side = Math.min(box.w, box.h);
      let row = [pending[0]];
      let best = Worst_Ratio(row, side);
      let index = 1;
      while (index < pending.length) {
        const candidate = [...row, pending[index]];
        const ratio = Worst_Ratio(candidate, side);
        if (ratio > best) break;
        row = candidate;
        best = ratio;
        index += 1;
      }
      Layout_Row(row, box, out);
      pending.splice(0, row.length);
      if (box.w <= Min_Value || box.h <= Min_Value) {
        for (const rest of pending) out.push({ ...rest, x: box.x, y: box.y, w: Math.max(box.w, 0), h: Math.max(box.h, 0) });
        break;
      }
    }

    return out;
  }

  Inset(blockList = [], gap = this._Gap) {
    if (gap <= 0) return blockList;
    return blockList.map((block) => {
      const width = Math.max(block.w - gap * 2, 1);
      const height = Math.max(block.h - gap * 2, 1);
      return { ...block, x: block.x + gap, y: block.y + gap, w: width, h: height };
    });
  }
}

export { Gap_Default_Px };

export default { Layout, Gap_Default_Px };
