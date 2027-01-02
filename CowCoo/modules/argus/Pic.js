const Pic_Alpha_Min = 24;
const Template_Alpha_Levels = Object.freeze([220, 128]);
const Pic_Diff_Threshold = 42;
const Gap_Min_Width = 18;
const Gap_Max_Width_Ratio = 0.42;
const Gap_Min_X_Ratio = 0.1;
const Template_Min_Score = 0.38;
const Edge_Min_Score = 0.32;
export const Gap_Confidence_Threshold = 0.5;
export const Gap_Y_Tolerance_Default = 2;
export const Gap_Y_Tolerance_Max = 4;

export function Normalize_Pic(pic) {
  const width = Math.floor(Number(pic?.width) || 0);
  const height = Math.floor(Number(pic?.height) || 0);
  if (width < 8 || height < 8 || !pic?.data) return null;
  const data = pic.data instanceof Uint8ClampedArray ? pic.data : new Uint8ClampedArray(pic.data);
  if (data.length !== width * height * 4) return null;
  return { width, height, data };
}

export function Gray_Of(pic) {
  const gray = new Float32Array(pic.width * pic.height);
  for (let index = 0; index < gray.length; index += 1) {
    const offset = index * 4;
    gray[index] = pic.data[offset] * 0.299 + pic.data[offset + 1] * 0.587 + pic.data[offset + 2] * 0.114;
  }
  return gray;
}

const Algo_Mode_Map = Object.freeze({ v1: "v1", v2: "v2" });
const Pyramid_Min_Bg_Width = 24;
const Pyramid_Min_Bg_Height = 24;
const Pyramid_Min_Tpl_Size = 12;
const Pyramid_Min_Grid = 64;
const Pyramid_Tight_Y_Max_Rows = 4;
const Pyramid_Tight_Y_Grid_Floor = 480;
const Pyramid_Min_Search_Width = 12;
const Pyramid_Nms_Spacing = 5;
const Pyramid_Top_K = 5;
const Pyramid_Refine_Radius = 3;
const Pyramid_L1_Max_Points = 144;
const Template_L0_Max_Points = 800;
const Sparse_Min_Points = 16;
const Variance_Floor = 1e-3;

function Resolve_Algo(options = {}) {
  const raw = options?.algo ?? globalThis?.MiaoPluginMBT?.MBTConfig?.ArgusSliderAlgo ?? "v2";
  const key = String(raw ?? "v2").trim().toLowerCase();
  return Algo_Mode_Map[key] ?? "v2";
}

export function Morph_Gradient(gray, width, height) {
  if (!gray || width <= 0 || height <= 0) return new Float32Array(0);
  const size = width * height;
  const hMax = new Float32Array(size);
  const hMin = new Float32Array(size);
  if (width === 1) {
    for (let y = 0; y < height; y += 1) {
      hMax[y] = gray[y];
      hMin[y] = gray[y];
    }
  } else {
    for (let y = 0; y < height; y += 1) {
      const row = y * width;
      const first = gray[row];
      const second = gray[row + 1];
      hMax[row] = first > second ? first : second;
      hMin[row] = first < second ? first : second;
      let prev = first;
      let cur = second;
      for (let x = 1; x < width - 1; x += 1) {
        const next = gray[row + x + 1];
        const midHi = prev > cur ? prev : cur;
        const midLo = prev < cur ? prev : cur;
        hMax[row + x] = midHi > next ? midHi : next;
        hMin[row + x] = midLo < next ? midLo : next;
        prev = cur;
        cur = next;
      }
      const tailA = gray[row + width - 2];
      const tailB = gray[row + width - 1];
      hMax[row + width - 1] = tailA > tailB ? tailA : tailB;
      hMin[row + width - 1] = tailA < tailB ? tailA : tailB;
    }
  }
  const out = new Float32Array(size);
  if (height === 1) {
    for (let x = 0; x < width; x += 1) out[x] = hMax[x] - hMin[x];
    return out;
  }
  for (let x = 0; x < width; x += 1) {
    const hi = hMax[x] > hMax[width + x] ? hMax[x] : hMax[width + x];
    const lo = hMin[x] < hMin[width + x] ? hMin[x] : hMin[width + x];
    out[x] = hi - lo;
  }
  for (let y = 1; y < height - 1; y += 1) {
    const rUp = (y - 1) * width;
    const rCur = y * width;
    const rDn = (y + 1) * width;
    for (let x = 0; x < width; x += 1) {
      const u1 = hMax[rUp + x];
      const c1 = hMax[rCur + x];
      const d1 = hMax[rDn + x];
      const m1 = u1 > c1 ? u1 : c1;
      const hi = m1 > d1 ? m1 : d1;
      const u2 = hMin[rUp + x];
      const c2 = hMin[rCur + x];
      const d2 = hMin[rDn + x];
      const m2 = u2 < c2 ? u2 : c2;
      const lo = m2 < d2 ? m2 : d2;
      out[rCur + x] = hi - lo;
    }
  }
  const lastRow = (height - 1) * width;
  const prevRow = (height - 2) * width;
  for (let x = 0; x < width; x += 1) {
    const hi = hMax[prevRow + x] > hMax[lastRow + x] ? hMax[prevRow + x] : hMax[lastRow + x];
    const lo = hMin[prevRow + x] < hMin[lastRow + x] ? hMin[prevRow + x] : hMin[lastRow + x];
    out[lastRow + x] = hi - lo;
  }
  return out;
}

export function Detect_Image_Mime(buffer) {
  if (!buffer || !buffer.length) return "";
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return "image/jpeg";
  if (buffer[0] === 0x89) return "image/png";
  if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[8] === 0x57 && buffer[9] === 0x45) return "image/webp";
  return "";
}

export function Find_Alpha_Bounds(picInput, minAlpha = Pic_Alpha_Min) {
  const pic = Normalize_Pic(picInput);
  if (!pic) return null;
  return Alpha_Bounds(pic, Math.max(0, Math.min(255, Number(minAlpha) || Pic_Alpha_Min)));
}

function Alpha_Bounds(pic, minAlpha = Pic_Alpha_Min) {
  let left = pic.width;
  let top = pic.height;
  let right = -1;
  let bottom = -1;
  let count = 0;
  for (let y = 0; y < pic.height; y += 1) {
    for (let x = 0; x < pic.width; x += 1) {
      const offset = (y * pic.width + x) * 4;
      if (pic.data[offset + 3] < minAlpha) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
      count += 1;
    }
  }
  if (right < left || bottom < top) return null;
  return { left, top, right, bottom, width: right - left + 1, height: bottom - top + 1, count };
}

function Find_Gap_Difference(backgroundInput, fullBackgroundInput, options = {}) {
  const background = Normalize_Pic(backgroundInput);
  const fullBackground = Normalize_Pic(fullBackgroundInput);
  if (!background || !fullBackground || background.width !== fullBackground.width || background.height !== fullBackground.height) return null;
  const minX = Math.max(0, Math.floor(options.minX ?? background.width * Gap_Min_X_Ratio));
  const columns = new Uint32Array(background.width);
  const rows = new Uint32Array(background.height);
  let total = 0;
  for (let y = 0; y < background.height; y += 1) {
    for (let x = minX; x < background.width; x += 1) {
      const offset = (y * background.width + x) * 4;
      const red = Math.abs(background.data[offset] - fullBackground.data[offset]);
      const green = Math.abs(background.data[offset + 1] - fullBackground.data[offset + 1]);
      const blue = Math.abs(background.data[offset + 2] - fullBackground.data[offset + 2]);
      const alpha = Math.abs(background.data[offset + 3] - fullBackground.data[offset + 3]);
      if ((red + green + blue) / 3 + alpha * 0.25 < Pic_Diff_Threshold) continue;
      columns[x] += 1;
      rows[y] += 1;
      total += 1;
    }
  }
  if (total < 24) return null;
  const threshold = Math.max(3, background.height * 0.045);
  let best = null;
  let start = -1;
  let score = 0;
  let gaps = 0;
  for (let x = minX; x <= background.width; x += 1) {
    const active = x < background.width && columns[x] >= threshold;
    if (active) {
      if (start < 0) start = x;
      score += columns[x];
      gaps = 0;
      continue;
    }
    if (start < 0) continue;
    gaps += 1;
    if (gaps <= 2 && x < background.width) continue;
    const end = x - gaps;
    const width = end - start + 1;
    if (width >= Gap_Min_Width && width <= background.width * Gap_Max_Width_Ratio && (!best || score > best.score)) best = { x: start, width, score };
    start = -1;
    score = 0;
    gaps = 0;
  }
  if (!best) return null;
  let top = background.height;
  let bottom = -1;
  for (let y = 0; y < background.height; y += 1) {
    if (rows[y] < Math.max(3, best.width * 0.15)) continue;
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const confidence = Math.min(1, best.score / Math.max(1, best.width * background.height * 0.18));
  return { x: best.x, y: Number.isFinite(top) ? top : 0, width: best.width, height: bottom >= top ? bottom - top + 1 : background.height, startX: 0, confidence, method: "difference" };
}

const Gradient_Edge_Floor_Min = 8;
const Gradient_Edge_Floor_Max = 65;
const Gradient_Sparse_Min_Count = 64;
const Gradient_L0_Max_Points = 480;
const Fusion_Agree_Tolerance_Px = 3;
const Fusion_Agree_Boost_Cap = 0.14;
const Fusion_Disagree_Check_Ceiling = 0.86;
const Fusion_Skip_Grad_Floor = 0.94;

function Compile_Sparse_Template(field, alphaData, left, top, width, height, srcWidth, bgWidth, minAlpha, edgeFloor = 0, alphaStride = 4, alphaOffset = 3, maxPoints = 0, borderTrim = 0) {
  const xs = [];
  const ys = [];
  const vals = [];
  const xStart = borderTrim;
  const yStart = borderTrim;
  const xEnd = width - borderTrim;
  const yEnd = height - borderTrim;
  for (let dy = yStart; dy < yEnd; dy += 1) {
    const rowBase = (top + dy) * srcWidth + left;
    for (let dx = xStart; dx < xEnd; dx += 1) {
      const idx = rowBase + dx;
      if (alphaData && alphaData[idx * alphaStride + alphaOffset] < minAlpha) continue;
      const val = field[idx];
      if (val < edgeFloor) continue;
      xs.push(dx);
      ys.push(dy);
      vals.push(val);
    }
  }
  const rawCount = vals.length;
  if (rawCount < Sparse_Min_Points) return null;
  const isSubsampled = maxPoints > 0 && rawCount > maxPoints;
  const count = isSubsampled ? maxPoints : rawCount;
  const step = isSubsampled ? rawCount / maxPoints : 1;
  let sumA = 0;
  for (let i = 0; i < count; i += 1) {
    const srcIdx = isSubsampled ? Math.floor(i * step) : i;
    sumA += vals[srcIdx];
  }
  const meanA = sumA / count;
  const offsets = new Int32Array(count);
  const normVals = new Float32Array(count);
  let varA = 0;
  for (let i = 0; i < count; i += 1) {
    const srcIdx = isSubsampled ? Math.floor(i * step) : i;
    const diff = vals[srcIdx] - meanA;
    offsets[i] = ys[srcIdx] * bgWidth + xs[srcIdx];
    normVals[i] = diff;
    varA += diff * diff;
  }
  if (varA <= Variance_Floor) return null;
  const isDenseRect = !isSubsampled && borderTrim === 0 && count === width * height;
  return { count, width, height, offsets, normVals, invNormA: 1 / Math.sqrt(varA), invCount: 1 / count, isDenseRect };
}

function Build_Integral_Pair(field, width, height) {
  const stride = width + 1;
  const sat1 = new Float64Array(stride * (height + 1));
  const sat2 = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y += 1) {
    const srcRow = y * width;
    const prevRow = y * stride;
    const curRow = (y + 1) * stride;
    let rowSum1 = 0;
    let rowSum2 = 0;
    for (let x = 0; x < width; x += 1) {
      const val = field[srcRow + x];
      rowSum1 += val;
      rowSum2 += val * val;
      sat1[curRow + x + 1] = sat1[prevRow + x + 1] + rowSum1;
      sat2[curRow + x + 1] = sat2[prevRow + x + 1] + rowSum2;
    }
  }
  return { sat1, sat2, stride };
}

function Score_Dense_Sat(bgField, bgWidth, tpl, sat, x, y) {
  const { sat1, sat2, stride } = sat;
  const y1 = y * stride;
  const y2 = (y + tpl.height) * stride;
  const x1 = x;
  const x2 = x + tpl.width;
  const sumB = sat1[y2 + x2] - sat1[y1 + x2] - sat1[y2 + x1] + sat1[y1 + x1];
  const sumB2 = sat2[y2 + x2] - sat2[y1 + x2] - sat2[y2 + x1] + sat2[y1 + x1];
  const varB = sumB2 - sumB * sumB * tpl.invCount;
  if (varB <= Variance_Floor) return 0;
  const base = y * bgWidth + x;
  const { count, offsets, normVals, invNormA } = tpl;
  let sumAB = 0;
  for (let k = 0; k < count; k += 1) sumAB += normVals[k] * bgField[base + offsets[k]];
  if (sumAB <= 0) return 0;
  return (sumAB * invNormA) / Math.sqrt(varB);
}

function Score_Sparse(bgField, bgWidth, tpl, x, y) {
  const base = y * bgWidth + x;
  const { count, offsets, normVals, invNormA, invCount } = tpl;
  let sumB = 0;
  let sumB2 = 0;
  let sumAB = 0;
  for (let k = 0; k < count; k += 1) {
    const val = bgField[base + offsets[k]];
    sumB += val;
    sumB2 += val * val;
    sumAB += normVals[k] * val;
  }
  const varB = sumB2 - sumB * sumB * invCount;
  if (sumAB <= 0 || varB <= Variance_Floor) return 0;
  return (sumAB * invNormA) / Math.sqrt(varB);
}

function Downsample_Field_2x(field, width, height) {
  const w2 = Math.floor(width / 2);
  const h2 = Math.floor(height / 2);
  const out = new Float32Array(w2 * h2);
  for (let y2 = 0; y2 < h2; y2 += 1) {
    const r0 = y2 * 2 * width;
    const r1 = r0 + width;
    const outRow = y2 * w2;
    for (let x2 = 0; x2 < w2; x2 += 1) {
      const x0 = x2 * 2;
      out[outRow + x2] = 0.25 * (field[r0 + x0] + field[r0 + x0 + 1] + field[r1 + x0] + field[r1 + x0 + 1]);
    }
  }
  return { field: out, width: w2, height: h2 };
}

function Downsample_Slice_2x(field, alphaData, left, top, width, height, srcWidth, minAlpha, isErodeMask = false) {
  const w2 = Math.floor(width / 2);
  const h2 = Math.floor(height / 2);
  const outField = new Float32Array(w2 * h2);
  const outAlpha = new Uint8Array(w2 * h2);
  const minCount = isErodeMask ? 4 : 1;
  let kept = 0;
  for (let y2 = 0; y2 < h2; y2 += 1) {
    const sy0 = top + y2 * 2;
    const outRow = y2 * w2;
    for (let x2 = 0; x2 < w2; x2 += 1) {
      const sx0 = left + x2 * 2;
      let sum = 0;
      let cnt = 0;
      let maxA = 0;
      for (let dy = 0; dy < 2; dy += 1) {
        const row = (sy0 + dy) * srcWidth + sx0;
        for (let dx = 0; dx < 2; dx += 1) {
          const idx = row + dx;
          const alpha = alphaData ? alphaData[idx * 4 + 3] : 255;
          if (alpha < minAlpha) continue;
          sum += field[idx];
          cnt += 1;
          if (alpha > maxA) maxA = alpha;
        }
      }
      if (cnt >= minCount) {
        outField[outRow + x2] = sum / cnt;
        outAlpha[outRow + x2] = maxA;
        kept += 1;
      }
    }
  }
  if (isErodeMask && kept < Sparse_Min_Points) {
    return Downsample_Slice_2x(field, alphaData, left, top, width, height, srcWidth, minAlpha, false);
  }
  return { field: outField, alpha: outAlpha, width: w2, height: h2 };
}

function Parabolic_Subpixel_X(best, minX, maxX, scoreAt) {
  if (!best) return null;
  let deltaX = 0;
  if (best.x > minX && best.x < maxX) {
    const sLeft = scoreAt(best.x - 1, best.y);
    const sRight = scoreAt(best.x + 1, best.y);
    const denom = 2 * (sLeft - 2 * best.score + sRight);
    if (Number.isFinite(denom) && denom < -1e-9) {
      const rawDelta = (sLeft - sRight) / denom;
      if (Number.isFinite(rawDelta)) deltaX = Math.max(-0.5, Math.min(0.5, rawDelta));
    }
  }
  const subpixelX = best.x + deltaX;
  return { ...best, subpixelX, roundedX: Math.round(subpixelX) };
}

function Search_Range_Level0(bgField, bgWidth, tpl, sat, minX, maxX, minY, maxY) {
  let bestX = -1;
  let bestY = -1;
  let bestScore = 0;
  const { count, offsets, normVals, invNormA, invCount, width: tplW, height: tplH, isDenseRect } = tpl;
  if (sat && isDenseRect) {
    const { sat1, sat2, stride } = sat;
    for (let y = minY; y <= maxY; y += 1) {
      const y1 = y * stride;
      const y2 = (y + tplH) * stride;
      const rowBase = y * bgWidth;
      for (let x = minX; x <= maxX; x += 1) {
        const x2 = x + tplW;
        const sumB = sat1[y2 + x2] - sat1[y1 + x2] - sat1[y2 + x] + sat1[y1 + x];
        const sumB2 = sat2[y2 + x2] - sat2[y1 + x2] - sat2[y2 + x] + sat2[y1 + x];
        const varB = sumB2 - sumB * sumB * invCount;
        if (varB <= Variance_Floor) continue;
        const base = rowBase + x;
        let sumAB = 0;
        for (let k = 0; k < count; k += 1) sumAB += normVals[k] * bgField[base + offsets[k]];
        if (sumAB <= 0) continue;
        const score = (sumAB * invNormA) / Math.sqrt(varB);
        if (score > bestScore) {
          bestScore = score;
          bestX = x;
          bestY = y;
        }
      }
    }
    return bestX >= 0 ? { x: bestX, y: bestY, score: bestScore } : null;
  }
  for (let y = minY; y <= maxY; y += 1) {
    const rowBase = y * bgWidth;
    for (let x = minX; x <= maxX; x += 1) {
      const base = rowBase + x;
      let sumB = 0;
      let sumB2 = 0;
      let sumAB = 0;
      for (let k = 0; k < count; k += 1) {
        const val = bgField[base + offsets[k]];
        sumB += val;
        sumB2 += val * val;
        sumAB += normVals[k] * val;
      }
      const varB = sumB2 - sumB * sumB * invCount;
      if (sumAB <= 0 || varB <= Variance_Floor) continue;
      const score = (sumAB * invNormA) / Math.sqrt(varB);
      if (score > bestScore) {
        bestScore = score;
        bestX = x;
        bestY = y;
      }
    }
  }
  return bestX >= 0 ? { x: bestX, y: bestY, score: bestScore } : null;
}

function Search_Pyramid_2x(params) {
  const { bgField0, bgWidth, bgHeight, sliceField0, sliceAlpha0, left, top, tplW, tplH, sliceSrcW, minAlpha, edgeFloor, isErodeMask = false, tpl0, sat0, minX, maxX, minY, maxY } = params;
  const searchW = maxX - minX + 1;
  const searchH = maxY - minY + 1;
  const gridCount = searchW * searchH;
  const isTightSmall = searchH <= Pyramid_Tight_Y_Max_Rows && gridCount <= Pyramid_Tight_Y_Grid_Floor;
  const isPyramidReady = !isTightSmall && bgWidth >= Pyramid_Min_Bg_Width && bgHeight >= Pyramid_Min_Bg_Height && tplW >= Pyramid_Min_Tpl_Size && tplH >= Pyramid_Min_Tpl_Size && gridCount > Pyramid_Min_Grid && searchW >= Pyramid_Min_Search_Width;
  if (!isPyramidReady) return Search_Range_Level0(bgField0, bgWidth, tpl0, sat0, minX, maxX, minY, maxY);
  const bg1 = Downsample_Field_2x(bgField0, bgWidth, bgHeight);
  const slice1 = Downsample_Slice_2x(sliceField0, sliceAlpha0, left, top, tplW, tplH, sliceSrcW, minAlpha, isErodeMask);
  const l1Trim = isErodeMask && slice1.width >= 10 && slice1.height >= 10 ? 1 : 0;
  const l1EdgeFloor = edgeFloor > 0 ? edgeFloor * 0.5 : 0;
  const tpl1 = Compile_Sparse_Template(slice1.field, slice1.alpha, 0, 0, slice1.width, slice1.height, slice1.width, bg1.width, minAlpha, l1EdgeFloor, 1, 0, Pyramid_L1_Max_Points, l1Trim)
    || Compile_Sparse_Template(slice1.field, slice1.alpha, 0, 0, slice1.width, slice1.height, slice1.width, bg1.width, minAlpha, 0, 1, 0, Pyramid_L1_Max_Points, l1Trim)
    || (l1Trim > 0 ? Compile_Sparse_Template(slice1.field, slice1.alpha, 0, 0, slice1.width, slice1.height, slice1.width, bg1.width, minAlpha, 0, 1, 0, Pyramid_L1_Max_Points, 0) : null);
  if (!tpl1) return Search_Range_Level0(bgField0, bgWidth, tpl0, sat0, minX, maxX, minY, maxY);
  const minX1 = Math.max(0, Math.floor(minX / 2));
  const maxX1 = Math.min(bg1.width - slice1.width, Math.ceil(maxX / 2));
  const minY1 = Math.max(0, Math.floor(minY / 2));
  const maxY1 = Math.min(bg1.height - slice1.height, Math.ceil(maxY / 2));
  if (maxX1 < minX1 || maxY1 < minY1) return Search_Range_Level0(bgField0, bgWidth, tpl0, sat0, minX, maxX, minY, maxY);
  const sat1 = tpl1.isDenseRect ? Build_Integral_Pair(bg1.field, bg1.width, bg1.height) : null;
  const searchW1 = maxX1 - minX1 + 1;
  const searchH1 = maxY1 - minY1 + 1;
  const scores1 = new Float32Array(searchW1 * searchH1);
  const bgField1 = bg1.field;
  const bgW1 = bg1.width;
  const { count: cnt1, offsets: off1, normVals: nv1, invNormA: invA1, invCount: invC1, width: tplW1, height: tplH1, isDenseRect: isDense1 } = tpl1;
  if (sat1 && isDense1) {
    const { sat1: s1, sat2: s2, stride: st1 } = sat1;
    for (let y1 = minY1; y1 <= maxY1; y1 += 1) {
      const scoreRow = (y1 - minY1) * searchW1;
      const sy1 = y1 * st1;
      const sy2 = (y1 + tplH1) * st1;
      const rowBase = y1 * bgW1;
      for (let x1 = minX1; x1 <= maxX1; x1 += 1) {
        const sx2 = x1 + tplW1;
        const sumB = s1[sy2 + sx2] - s1[sy1 + sx2] - s1[sy2 + x1] + s1[sy1 + x1];
        const sumB2 = s2[sy2 + sx2] - s2[sy1 + sx2] - s2[sy2 + x1] + s2[sy1 + x1];
        const varB = sumB2 - sumB * sumB * invC1;
        if (varB <= Variance_Floor) continue;
        const base = rowBase + x1;
        let sumAB = 0;
        for (let k = 0; k < cnt1; k += 1) sumAB += nv1[k] * bgField1[base + off1[k]];
        if (sumAB > 0) scores1[scoreRow + (x1 - minX1)] = (sumAB * invA1) / Math.sqrt(varB);
      }
    }
  } else {
    for (let y1 = minY1; y1 <= maxY1; y1 += 1) {
      const scoreRow = (y1 - minY1) * searchW1;
      const rowBase = y1 * bgW1;
      for (let x1 = minX1; x1 <= maxX1; x1 += 1) {
        const base = rowBase + x1;
        let sumB = 0;
        let sumB2 = 0;
        let sumAB = 0;
        for (let k = 0; k < cnt1; k += 1) {
          const val = bgField1[base + off1[k]];
          sumB += val;
          sumB2 += val * val;
          sumAB += nv1[k] * val;
        }
        const varB = sumB2 - sumB * sumB * invC1;
        if (sumAB > 0 && varB > Variance_Floor) {
          scores1[scoreRow + (x1 - minX1)] = (sumAB * invA1) / Math.sqrt(varB);
        }
      }
    }
  }
  const peaks = [];
  const suppressRadius = Pyramid_Nms_Spacing - 1;
  for (let k = 0; k < Pyramid_Top_K; k += 1) {
    let bestIdx = -1;
    let bestVal = 0;
    for (let idx = 0; idx < scores1.length; idx += 1) {
      if (scores1[idx] > bestVal) {
        bestVal = scores1[idx];
        bestIdx = idx;
      }
    }
    if (bestIdx < 0) break;
    const px1 = minX1 + (bestIdx % searchW1);
    const py1 = minY1 + Math.floor(bestIdx / searchW1);
    peaks.push({ x1: px1, y1: py1, score: bestVal });
    const sy0 = Math.max(minY1, py1 - suppressRadius);
    const sy1 = Math.min(maxY1, py1 + suppressRadius);
    const sx0 = Math.max(minX1, px1 - suppressRadius);
    const sx1 = Math.min(maxX1, px1 + suppressRadius);
    for (let y = sy0; y <= sy1; y += 1) {
      const rowOffset = (y - minY1) * searchW1;
      for (let x = sx0; x <= sx1; x += 1) scores1[rowOffset + (x - minX1)] = -1;
    }
  }
  if (peaks.length === 0) return Search_Range_Level0(bgField0, bgWidth, tpl0, sat0, minX, maxX, minY, maxY);
  let best = null;
  for (let pIdx = 0; pIdx < peaks.length; pIdx += 1) {
    const peak = peaks[pIdx];
    const radius = pIdx === 0 ? Pyramid_Refine_Radius : Math.max(2, Pyramid_Refine_Radius - 1);
    const cx = peak.x1 * 2;
    const cy = peak.y1 * 2;
    const rx0 = Math.max(minX, cx - radius);
    const rx1 = Math.min(maxX, cx + radius);
    const ry0 = Math.max(minY, cy - radius);
    const ry1 = Math.min(maxY, cy + radius);
    const localBest = Search_Range_Level0(bgField0, bgWidth, tpl0, sat0, rx0, rx1, ry0, ry1);
    if (localBest && (!best || localBest.score > best.score)) best = localBest;
  }
  return best;
}

function Select_Template_Bounds(slice) {
  let bounds = null;
  let sampleAlpha = Pic_Alpha_Min;
  for (const alpha of Template_Alpha_Levels) {
    const candidate = Alpha_Bounds(slice, alpha);
    if (candidate && candidate.width >= 8 && candidate.height >= 8 && candidate.count >= 20) {
      bounds = candidate;
      sampleAlpha = alpha;
      break;
    }
  }
  if (!bounds) {
    bounds = Alpha_Bounds(slice);
    sampleAlpha = Pic_Alpha_Min;
  }
  return { bounds, sampleAlpha };
}

function Template_Samples(slice, bounds, gray, minAlpha = Pic_Alpha_Min) {
  const samples = [];
  const stride = bounds.count > 2400 ? 2 : 1;
  for (let y = bounds.top; y <= bounds.bottom; y += stride) {
    for (let x = bounds.left; x <= bounds.right; x += stride) {
      const index = y * slice.width + x;
      if (slice.data[index * 4 + 3] < minAlpha) continue;
      samples.push({ x: x - bounds.left, y: y - bounds.top, value: gray[index] });
    }
  }
  return samples;
}

function Find_Gap_Template_Legacy(background, slice, options = {}) {
  const { bounds, sampleAlpha } = Select_Template_Bounds(slice);
  if (!bounds || bounds.width < 8 || bounds.height < 8 || bounds.width > background.width || bounds.height > background.height) return null;
  const isFullCanvas = slice.width === background.width && slice.height === background.height;
  const isOpaqueCanvas = isFullCanvas && bounds.count >= background.width * background.height * 0.96;
  if (isOpaqueCanvas) return null;
  const backgroundGray = Gray_Of(background);
  const sliceGray = Gray_Of(slice);
  const samples = Template_Samples(slice, bounds, sliceGray, sampleAlpha);
  if (samples.length < 20) return null;
  const count = samples.length;
  const sumA = samples.reduce((sum, sample) => sum + sample.value, 0);
  const sumA2 = samples.reduce((sum, sample) => sum + sample.value * sample.value, 0);
  const minX = Math.max(0, Math.floor(options.minX ?? background.width * Gap_Min_X_Ratio));
  const maxX = background.width - bounds.width;
  const minYOption = Math.max(0, Math.floor(options.minY ?? 0));
  const maxYOption = Math.min(background.height - bounds.height, Math.floor(options.maxY ?? background.height - bounds.height));
  const minY = isFullCanvas ? bounds.top : minYOption + bounds.top;
  const maxY = isFullCanvas ? bounds.top : Math.max(minY, maxYOption + bounds.top);
  let best = null;
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      let sumB = 0;
      let sumB2 = 0;
      let sumAB = 0;
      for (const sample of samples) {
        const value = backgroundGray[(y + sample.y) * background.width + x + sample.x];
        sumB += value;
        sumB2 += value * value;
        sumAB += sample.value * value;
      }
      const cross = sumAB - (sumA * sumB) / count;
      const varianceA = sumA2 - (sumA * sumA) / count;
      const varianceB = sumB2 - (sumB * sumB) / count;
      if (cross <= 0 || varianceA <= 1 || varianceB <= 1) continue;
      const score = cross / Math.sqrt(varianceA * varianceB);
      if (!best || score > best.score) best = { x, y, score };
    }
  }
  if (!best || best.score < Template_Min_Score) return null;
  return {
    x: best.x - bounds.left,
    y: best.y - bounds.top,
    width: bounds.width,
    height: bounds.height,
    startX: isFullCanvas ? bounds.left : 0,
    distance: best.x - bounds.left,
    confidence: Math.max(0, Math.min(1, best.score)),
    method: "template"
  };
}

function Find_Gap_Template_V2(background, slice, options = {}) {
  const { bounds, sampleAlpha } = Select_Template_Bounds(slice);
  if (!bounds || bounds.width < 8 || bounds.height < 8 || bounds.width > background.width || bounds.height > background.height) return null;
  const isFullCanvas = slice.width === background.width && slice.height === background.height;
  const isOpaqueCanvas = isFullCanvas && bounds.count >= background.width * background.height * 0.96;
  if (isOpaqueCanvas) return null;
  const backgroundGray = options.__bgGray ?? Gray_Of(background);
  const sliceGray = options.__sliceGray ?? Gray_Of(slice);
  const tpl0 = Compile_Sparse_Template(sliceGray, slice.data, bounds.left, bounds.top, bounds.width, bounds.height, slice.width, background.width, sampleAlpha, 0, 4, 3, Template_L0_Max_Points);
  if (!tpl0 || tpl0.count < 20) return null;
  const minX = Math.max(0, Math.floor(options.minX ?? background.width * Gap_Min_X_Ratio));
  const maxX = background.width - bounds.width;
  if (maxX < minX) return null;
  const minYOption = Math.max(0, Math.floor(options.minY ?? 0));
  const maxYOption = Math.min(background.height - bounds.height, Math.floor(options.maxY ?? background.height - bounds.height));
  const minY = isFullCanvas ? bounds.top : minYOption + bounds.top;
  const maxY = isFullCanvas ? bounds.top : Math.max(minY, maxYOption + bounds.top);
  const sat0 = tpl0.isDenseRect ? Build_Integral_Pair(backgroundGray, background.width, background.height) : null;
  const best = Search_Pyramid_2x({
    bgField0: backgroundGray,
    bgWidth: background.width,
    bgHeight: background.height,
    sliceField0: sliceGray,
    sliceAlpha0: slice.data,
    left: bounds.left,
    top: bounds.top,
    tplW: bounds.width,
    tplH: bounds.height,
    sliceSrcW: slice.width,
    minAlpha: sampleAlpha,
    edgeFloor: 0,
    isErodeMask: true,
    tpl0,
    sat0,
    minX,
    maxX,
    minY,
    maxY
  });
  if (!best || best.score < Template_Min_Score) return null;
  const scoreAt = sat0 && tpl0.isDenseRect
    ? (x, y) => Score_Dense_Sat(backgroundGray, background.width, tpl0, sat0, x, y)
    : (x, y) => Score_Sparse(backgroundGray, background.width, tpl0, x, y);
  const refined = Parabolic_Subpixel_X(best, minX, maxX, scoreAt);
  return {
    x: refined.roundedX - bounds.left,
    y: refined.y - bounds.top,
    width: bounds.width,
    height: bounds.height,
    startX: isFullCanvas ? bounds.left : 0,
    distance: refined.roundedX - bounds.left,
    subpixelX: Math.round((refined.subpixelX - bounds.left) * 1000) / 1000,
    confidence: Math.max(0, Math.min(1, refined.score)),
    method: "template"
  };
}

export function Find_Gap_Template(backgroundInput, sliceInput, options = {}) {
  const { algo = undefined } = options;
  const background = Normalize_Pic(backgroundInput);
  const slice = Normalize_Pic(sliceInput);
  if (!background || !slice) return null;
  if (Resolve_Algo({ algo }) === "v1") return Find_Gap_Template_Legacy(background, slice, options);
  return Find_Gap_Template_V2(background, slice, options);
}

function Find_Gap_Edge(backgroundInput, options = {}) {
  const background = Normalize_Pic(backgroundInput);
  if (!background) return null;
  const gray = Gray_Of(background);
  const energy = new Float32Array(background.width);
  const rowEnergy = new Float32Array(background.height);
  for (let y = 1; y < background.height - 1; y += 1) {
    for (let x = 1; x < background.width - 1; x += 1) {
      const topLeft = gray[(y - 1) * background.width + x - 1];
      const top = gray[(y - 1) * background.width + x];
      const topRight = gray[(y - 1) * background.width + x + 1];
      const left = gray[y * background.width + x - 1];
      const right = gray[y * background.width + x + 1];
      const bottomLeft = gray[(y + 1) * background.width + x - 1];
      const bottom = gray[(y + 1) * background.width + x];
      const bottomRight = gray[(y + 1) * background.width + x + 1];
      const gradientX = -topLeft - 2 * left - bottomLeft + topRight + 2 * right + bottomRight;
      const gradientY = -topLeft - 2 * top - topRight + bottomLeft + 2 * bottom + bottomRight;
      const magnitude = Math.sqrt(gradientX * gradientX + gradientY * gradientY);
      energy[x] += magnitude;
      rowEnergy[y] += magnitude;
    }
  }
  const smoothed = energy.map((value, index) => {
    const previous = energy[Math.max(0, index - 1)];
    const next = energy[Math.min(energy.length - 1, index + 1)];
    return (previous + value * 2 + next) / 4;
  });
  const minX = Math.max(2, Math.floor(options.minX ?? background.width * Gap_Min_X_Ratio));
  const maxX = background.width - Gap_Min_Width;
  const candidates = [];
  for (let x = minX; x <= maxX; x += 1) {
    if (smoothed[x] < smoothed[x - 1] || smoothed[x] < smoothed[x + 1]) continue;
    candidates.push({ x, value: smoothed[x] });
  }
  candidates.sort((left, right) => right.value - left.value);
  const peaks = [];
  for (const candidate of candidates) {
    if (peaks.some((peak) => Math.abs(peak.x - candidate.x) < 12)) continue;
    peaks.push(candidate);
    if (peaks.length >= 18) break;
  }
  const mean = smoothed.reduce((sum, value) => sum + value, 0) / smoothed.length;
  let best = null;
  for (const left of peaks) {
    for (const right of peaks) {
      const width = right.x - left.x;
      if (width < Gap_Min_Width || width > background.width * Gap_Max_Width_Ratio) continue;
      const score = (left.value + right.value) / Math.max(1, mean * 2) + Math.min(1, width / 60);
      if (!best || score > best.score) best = { x: left.x, width, score };
    }
  }
  if (!best || best.score < 1.15) return null;
  const confidence = Math.max(0, Math.min(1, (best.score - 1) / 2));
  if (confidence < Edge_Min_Score) return null;
  let top = background.height;
  let bottom = -1;
  for (let y = 1; y < background.height - 1; y += 1) {
    if (rowEnergy[y] < mean * background.height * 0.5) continue;
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return { x: best.x, y: bottom >= top ? top : 0, width: best.width, height: bottom >= top ? bottom - top + 1 : background.height, startX: 0, confidence, method: "edge" };
}

function Find_Gap_Gradient_Legacy(background, slice, ypos = 0, options = {}) {
  const { yTolerance = Gap_Y_Tolerance_Default } = options;
  const backgroundGray = Morph_Gradient(Gray_Of(background), background.width, background.height);
  const sliceGray = Gray_Of(slice);
  for (let index = 0; index < sliceGray.length; index += 1) {
    if (slice.data[index * 4 + 3] < Pic_Alpha_Min) sliceGray[index] = 0;
  }
  const sliceGrad = Morph_Gradient(sliceGray, slice.width, slice.height);
  const count = slice.width * slice.height;
  const maxX = background.width - slice.width;
  const maxY = background.height - slice.height;
  const alignedY = Number(ypos) > 0 && Number(ypos) <= maxY;
  const tolerance = Math.max(0, Math.floor(Number(yTolerance)));
  const Search = (tol) => {
    const startY = alignedY ? Math.max(0, Math.floor(Number(ypos)) - tol) : 0;
    const endY = alignedY ? Math.min(maxY, Math.floor(Number(ypos)) + tol) : maxY;
    let best = null;
    for (let y = startY; y <= endY; y += 1) {
      for (let x = 0; x <= maxX; x += 1) {
        let sumA = 0;
        let sumA2 = 0;
        let sumB = 0;
        let sumB2 = 0;
        let sumAB = 0;
        for (let row = 0; row < slice.height; row += 1) {
          const sliceRow = row * slice.width;
          const backgroundRow = (y + row) * background.width + x;
          for (let column = 0; column < slice.width; column += 1) {
            const a = sliceGrad[sliceRow + column];
            const b = backgroundGray[backgroundRow + column];
            sumA += a;
            sumA2 += a * a;
            sumB += b;
            sumB2 += b * b;
            sumAB += a * b;
          }
        }
        const cross = sumAB - (sumA * sumB) / count;
        const varianceA = sumA2 - (sumA * sumA) / count;
        const varianceB = sumB2 - (sumB * sumB) / count;
        if (cross <= 0 || varianceA <= 1 || varianceB <= 1) continue;
        const score = cross / Math.sqrt(varianceA * varianceB);
        if (!best || score > best.score) best = { x, y, score };
      }
    }
    return best;
  };
  let best = Search(tolerance);
  if (best && best.score < Gap_Confidence_Threshold && tolerance < Gap_Y_Tolerance_Max) best = Search(Gap_Y_Tolerance_Max) || best;
  if (!best) return null;
  return { x: best.x, y: best.y, score: best.score, confidence: Math.max(0, Math.min(1, best.score)), method: "gradient" };
}

function Find_Gap_Gradient_V2(background, slice, ypos = 0, options = {}) {
  const { yTolerance = Gap_Y_Tolerance_Default, minX: minXOption = 0, minY: minYOption = null, maxY: maxYOption = null, __bgGray = null, __sliceGray = null } = options;
  const rawBgGray = __bgGray ?? Gray_Of(background);
  const sliceGray = __sliceGray ? new Float32Array(__sliceGray) : Gray_Of(slice);
  let opaqueCount = 0;
  for (let index = 0; index < sliceGray.length; index += 1) {
    if (slice.data[index * 4 + 3] < Pic_Alpha_Min) sliceGray[index] = 0;
    else opaqueCount += 1;
  }
  if (opaqueCount < Sparse_Min_Points) return null;
  const sliceGrad = Morph_Gradient(sliceGray, slice.width, slice.height);
  let sumGrad = 0;
  for (let i = 0; i < sliceGrad.length; i += 1) {
    if (slice.data[i * 4 + 3] >= Pic_Alpha_Min) sumGrad += sliceGrad[i];
  }
  const meanGrad = sumGrad / opaqueCount;
  const edgeFloor = opaqueCount > 400 ? Math.min(Gradient_Edge_Floor_Max, Math.max(Gradient_Edge_Floor_Min, meanGrad * 1.35)) : 0;
  let usedEdgeFloor = edgeFloor;
  let tpl0 = edgeFloor > 0
    ? Compile_Sparse_Template(sliceGrad, slice.data, 0, 0, slice.width, slice.height, slice.width, background.width, Pic_Alpha_Min, edgeFloor, 4, 3, Gradient_L0_Max_Points)
    : null;
  if (!tpl0 || tpl0.count < Gradient_Sparse_Min_Count) {
    const midFloor = opaqueCount > 400 ? Math.max(Gradient_Edge_Floor_Min, meanGrad * 0.8) : 0;
    usedEdgeFloor = midFloor;
    tpl0 = midFloor > 0
      ? Compile_Sparse_Template(sliceGrad, slice.data, 0, 0, slice.width, slice.height, slice.width, background.width, Pic_Alpha_Min, midFloor, 4, 3, Gradient_L0_Max_Points)
      : null;
  }
  if (!tpl0 || tpl0.count < Gradient_Sparse_Min_Count) {
    usedEdgeFloor = 0;
    tpl0 = Compile_Sparse_Template(sliceGrad, slice.data, 0, 0, slice.width, slice.height, slice.width, background.width, Pic_Alpha_Min, 0, 4, 3, Gradient_L0_Max_Points);
  }
  if (!tpl0) return null;
  const maxX = background.width - slice.width;
  const minX = Math.max(0, Math.min(maxX, Math.floor(minXOption ?? 0)));
  if (maxX < minX) return null;
  const maxYLimit = background.height - slice.height;
  const isAlignedY = Number(ypos) > 0 && Number(ypos) <= maxYLimit;
  const tolerance = Math.max(0, Math.floor(Number(yTolerance)));
  const bandMinY = isAlignedY
    ? Math.max(0, Math.floor(Number(ypos)) - Math.max(tolerance, Gap_Y_Tolerance_Max))
    : Math.max(0, Math.floor(minYOption ?? 0));
  const bandMaxY = isAlignedY
    ? Math.min(maxYLimit, Math.floor(Number(ypos)) + Math.max(tolerance, Gap_Y_Tolerance_Max))
    : Math.min(maxYLimit, Math.floor(maxYOption ?? maxYLimit));
  const roiPadTop = bandMinY > 0 ? 1 : 0;
  const roiTop = bandMinY - roiPadTop;
  const roiBottom = Math.min(background.height, bandMaxY + slice.height + 1);
  const roiHeight = roiBottom - roiTop;
  const useRoi = roiHeight > 0 && roiHeight < background.height * 0.75;
  const bgGrad = useRoi
    ? Morph_Gradient(rawBgGray.subarray(roiTop * background.width, roiBottom * background.width), background.width, roiHeight)
    : Morph_Gradient(rawBgGray, background.width, background.height);
  const yOffset = useRoi ? roiTop : 0;
  const effectiveBgHeight = useRoi ? roiHeight : background.height;
  const sat0 = tpl0.isDenseRect ? Build_Integral_Pair(bgGrad, background.width, effectiveBgHeight) : null;
  const Run_Search = (startY, endY) => {
    const localStartY = Math.max(0, startY - yOffset);
    const localEndY = Math.min(effectiveBgHeight - slice.height, endY - yOffset);
    if (localEndY < localStartY) return null;
    const hit = Search_Pyramid_2x({
      bgField0: bgGrad,
      bgWidth: background.width,
      bgHeight: effectiveBgHeight,
      sliceField0: sliceGrad,
      sliceAlpha0: slice.data,
      left: 0,
      top: 0,
      tplW: slice.width,
      tplH: slice.height,
      sliceSrcW: slice.width,
      minAlpha: Pic_Alpha_Min,
      edgeFloor: usedEdgeFloor,
      tpl0,
      sat0,
      minX,
      maxX,
      minY: localStartY,
      maxY: localEndY
    });
    if (!hit) return null;
    return { ...hit, y: hit.y + yOffset };
  };
  let best = null;
  if (isAlignedY) {
    const startY = Math.max(0, Math.floor(Number(ypos)) - tolerance);
    const endY = Math.min(maxYLimit, Math.floor(Number(ypos)) + tolerance);
    best = Run_Search(startY, endY);
    if ((!best || best.score < Gap_Confidence_Threshold) && tolerance < Gap_Y_Tolerance_Max) {
      const wideStartY = Math.max(0, Math.floor(Number(ypos)) - Gap_Y_Tolerance_Max);
      const wideEndY = Math.min(maxYLimit, Math.floor(Number(ypos)) + Gap_Y_Tolerance_Max);
      const wideBest = Run_Search(wideStartY, wideEndY);
      if (wideBest && (!best || wideBest.score > best.score)) best = wideBest;
    }
  } else {
    best = bandMaxY >= bandMinY ? Run_Search(bandMinY, bandMaxY) : null;
  }
  if (!best) return null;
  const bestLocal = { ...best, y: best.y - yOffset };
  const scoreAt = sat0 && tpl0.isDenseRect
    ? (x, y) => Score_Dense_Sat(bgGrad, background.width, tpl0, sat0, x, y)
    : (x, y) => Score_Sparse(bgGrad, background.width, tpl0, x, y);
  const refined = Parabolic_Subpixel_X(bestLocal, minX, maxX, scoreAt);
  return {
    x: refined.roundedX,
    y: refined.y + yOffset,
    score: refined.score,
    subpixelX: Math.round(refined.subpixelX * 1000) / 1000,
    confidence: Math.max(0, Math.min(1, refined.score)),
    method: "gradient"
  };
}

export function Find_Gap_Gradient(backgroundInput, sliceInput, ypos = 0, options = {}) {
  const { algo = undefined } = options;
  const background = Normalize_Pic(backgroundInput);
  const slice = Normalize_Pic(sliceInput);
  if (!background || !slice || slice.width > background.width || slice.height > background.height) return null;
  if (Resolve_Algo({ algo }) === "v1") return Find_Gap_Gradient_Legacy(background, slice, ypos, options);
  return Find_Gap_Gradient_V2(background, slice, ypos, options);
}

export function Find_Gap(options = {}) {
  const { background = null, slice = null, fullBackground = null, minX = null, minY = 0, maxY = null, algo = undefined } = options;
  const resolvedAlgo = Resolve_Algo({ algo });
  const search = { ...(minX === null ? {} : { minX }), minY, ...(maxY === null ? {} : { maxY }), algo: resolvedAlgo };
  if (fullBackground) {
    const result = Find_Gap_Difference(background, fullBackground, search);
    if (result) return result;
  }
  if (resolvedAlgo === "v1") {
    if (slice) {
      const result = Find_Gap_Template(background, slice, search);
      if (result) return result;
    }
    return Find_Gap_Edge(background, search);
  }
  if (slice) {
    const bgNorm = Normalize_Pic(background);
    const sliceNorm = Normalize_Pic(slice);
    const isFullCanvas = Boolean(bgNorm && sliceNorm && sliceNorm.width === bgNorm.width && sliceNorm.height === bgNorm.height);
    const sharedBgGray = bgNorm ? Gray_Of(bgNorm) : null;
    const sharedSliceGray = sliceNorm ? Gray_Of(sliceNorm) : null;
    const sharedOpts = {
      ...search,
      ...(sharedBgGray ? { __bgGray: sharedBgGray } : {}),
      ...(sharedSliceGray ? { __sliceGray: sharedSliceGray } : {})
    };
    const tplResult = bgNorm && sliceNorm ? Find_Gap_Template_V2(bgNorm, sliceNorm, sharedOpts) : null;
    if (isFullCanvas) {
      if (tplResult) return tplResult;
      return Find_Gap_Edge(background, search);
    }
    if (tplResult && tplResult.confidence >= Fusion_Skip_Grad_Floor) return tplResult;
    const gradMinX = minX === null && bgNorm ? Math.floor(bgNorm.width * Gap_Min_X_Ratio) : minX;
    const gradSearch = { ...sharedOpts, ...(gradMinX === null ? {} : { minX: gradMinX }) };
    if (tplResult && tplResult.confidence >= Gap_Confidence_Threshold) {
      const gradResult = tplResult.confidence >= Fusion_Disagree_Check_Ceiling
        ? (tplResult.y > 0
          ? Find_Gap_Gradient_V2(bgNorm, sliceNorm, tplResult.y, { ...gradSearch, yTolerance: Gap_Y_Tolerance_Max })
          : Find_Gap_Gradient_V2(bgNorm, sliceNorm, 0, { ...gradSearch, minY: 0, maxY: Math.min(bgNorm.height - sliceNorm.height, Gap_Y_Tolerance_Max) }))
        : Find_Gap_Gradient_V2(bgNorm, sliceNorm, 0, gradSearch);
      if (gradResult) {
        const tplX = Number.isFinite(tplResult.subpixelX) ? tplResult.subpixelX : tplResult.x;
        const gradX = Number.isFinite(gradResult.subpixelX) ? gradResult.subpixelX : gradResult.x;
        if (Math.abs(gradX - tplX) <= Fusion_Agree_Tolerance_Px) {
          const wTpl = Math.max(0.05, tplResult.confidence);
          const wGrad = Math.max(0.05, gradResult.confidence);
          const fusedSubX = (tplX * wTpl + gradX * wGrad) / (wTpl + wGrad);
          const fusedX = Math.round(fusedSubX);
          const boost = Math.min(Fusion_Agree_Boost_Cap, Math.min(tplResult.confidence, gradResult.confidence) * 0.25);
          const boostedConfidence = Math.min(1, Math.max(tplResult.confidence, gradResult.confidence) + boost);
          return {
            ...tplResult,
            x: fusedX,
            distance: fusedX,
            subpixelX: Math.round(fusedSubX * 1000) / 1000,
            confidence: boostedConfidence
          };
        }
        if (tplResult.confidence < Fusion_Disagree_Check_Ceiling && gradResult.confidence >= Gap_Confidence_Threshold && gradResult.confidence > tplResult.confidence) {
          return { ...gradResult, width: tplResult.width, height: tplResult.height, startX: 0, distance: gradResult.x };
        }
      }
      return tplResult;
    }
    const gradResult = bgNorm && sliceNorm ? Find_Gap_Gradient_V2(bgNorm, sliceNorm, 0, gradSearch) : null;
    if (tplResult && gradResult) {
      const tplX = Number.isFinite(tplResult.subpixelX) ? tplResult.subpixelX : tplResult.x;
      const gradX = Number.isFinite(gradResult.subpixelX) ? gradResult.subpixelX : gradResult.x;
      if (Math.abs(gradX - tplX) <= Fusion_Agree_Tolerance_Px) {
        const wTpl = Math.max(0.05, tplResult.confidence);
        const wGrad = Math.max(0.05, gradResult.confidence);
        const fusedSubX = (tplX * wTpl + gradX * wGrad) / (wTpl + wGrad);
        const fusedX = Math.round(fusedSubX);
        const boost = Math.min(Fusion_Agree_Boost_Cap, Math.min(tplResult.confidence, gradResult.confidence) * 0.25);
        const boostedConfidence = Math.min(1, Math.max(tplResult.confidence, gradResult.confidence) + boost);
        return {
          ...tplResult,
          x: fusedX,
          distance: fusedX,
          subpixelX: Math.round(fusedSubX * 1000) / 1000,
          confidence: boostedConfidence
        };
      }
      if (gradResult.confidence >= Gap_Confidence_Threshold && gradResult.confidence > tplResult.confidence) {
        return { ...gradResult, width: tplResult.width, height: tplResult.height, startX: 0, distance: gradResult.x };
      }
      return tplResult.confidence >= gradResult.confidence
        ? tplResult
        : { ...gradResult, width: tplResult.width, height: tplResult.height, startX: 0, distance: gradResult.x };
    }
    if (tplResult) {
      const edgeResult = Find_Gap_Edge(background, search);
      return edgeResult && edgeResult.confidence > tplResult.confidence ? edgeResult : tplResult;
    }
    if (gradResult && gradResult.confidence >= Gap_Confidence_Threshold) {
      const bounds = sliceNorm ? Find_Alpha_Bounds(sliceNorm) : null;
      return { ...gradResult, width: bounds?.width ?? sliceNorm?.width ?? 0, height: bounds?.height ?? sliceNorm?.height ?? 0, startX: 0, distance: gradResult.x };
    }
    const edgeResult = Find_Gap_Edge(background, search);
    if (edgeResult && (!gradResult || edgeResult.confidence >= gradResult.confidence)) return edgeResult;
    if (gradResult && gradResult.confidence >= Edge_Min_Score) {
      const bounds = sliceNorm ? Find_Alpha_Bounds(sliceNorm) : null;
      return { ...gradResult, width: bounds?.width ?? sliceNorm?.width ?? 0, height: bounds?.height ?? sliceNorm?.height ?? 0, startX: 0, distance: gradResult.x };
    }
    return null;
  }
  return Find_Gap_Edge(background, search);
}

export default { Normalize_Pic, Gray_Of, Morph_Gradient, Detect_Image_Mime, Find_Alpha_Bounds, Find_Gap_Gradient, Find_Gap, Gap_Confidence_Threshold, Gap_Y_Tolerance_Default, Gap_Y_Tolerance_Max };
