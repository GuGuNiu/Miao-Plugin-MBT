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

export function Morph_Gradient(gray, width, height) {
  const expanded = new Float32Array(width * height);
  const shrunk = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let highest = -1;
      let lowest = 1e9;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = Math.min(height - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = Math.min(width - 1, Math.max(0, x + dx));
          const value = gray[ny * width + nx];
          if (value > highest) highest = value;
          if (value < lowest) lowest = value;
        }
      }
      const index = y * width + x;
      expanded[index] = highest;
      shrunk[index] = lowest;
    }
  }
  for (let index = 0; index < gray.length; index += 1) gray[index] = expanded[index] - shrunk[index];
  return gray;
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

export function Find_Gap_Template(backgroundInput, sliceInput, options = {}) {
  const background = Normalize_Pic(backgroundInput);
  const slice = Normalize_Pic(sliceInput);
  if (!background || !slice) return null;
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

export function Find_Gap_Gradient(backgroundInput, sliceInput, ypos = 0, options = {}) {
  const background = Normalize_Pic(backgroundInput);
  const slice = Normalize_Pic(sliceInput);
  if (!background || !slice || slice.width > background.width || slice.height > background.height) return null;
  const backgroundGray = Morph_Gradient(Gray_Of(background), background.width, background.height);
  const sliceGray = Gray_Of(slice);
  for (let index = 0; index < sliceGray.length; index += 1) {
    if (slice.data[index * 4 + 3] < Pic_Alpha_Min) sliceGray[index] = 0;
  }
  Morph_Gradient(sliceGray, slice.width, slice.height);
  const count = slice.width * slice.height;
  const maxX = background.width - slice.width;
  const maxY = background.height - slice.height;
  const alignedY = Number(ypos) > 0 && Number(ypos) <= maxY;
  const tolerance = Math.max(0, Math.floor(Number(options.yTolerance ?? Gap_Y_Tolerance_Default)));
  const Search = (yTolerance) => {
    const startY = alignedY ? Math.max(0, Math.floor(Number(ypos)) - yTolerance) : 0;
    const endY = alignedY ? Math.min(maxY, Math.floor(Number(ypos)) + yTolerance) : maxY;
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
            const a = sliceGray[sliceRow + column];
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

export function Find_Gap(options = {}) {
  const { background = null, slice = null, fullBackground = null, minX = null, minY = 0, maxY = null } = options;
  const search = { ...(minX === null ? {} : { minX }), minY, ...(maxY === null ? {} : { maxY }) };
  if (fullBackground) {
    const result = Find_Gap_Difference(background, fullBackground, search);
    if (result) return result;
  }
  if (slice) {
    const result = Find_Gap_Template(background, slice, search);
    if (result) return result;
  }
  return Find_Gap_Edge(background, search);
}

export default { Normalize_Pic, Gray_Of, Morph_Gradient, Detect_Image_Mime, Find_Alpha_Bounds, Find_Gap_Gradient, Find_Gap, Gap_Confidence_Threshold, Gap_Y_Tolerance_Default, Gap_Y_Tolerance_Max };
