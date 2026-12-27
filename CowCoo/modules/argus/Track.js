export const Track_Type = Object.freeze({ Start: 0, Move: 1, End: 2, Down: 3 });

const Desktop_Slide_Profile = Object.freeze({
  width: 300.015625,
  height: 261.5234375,
  originX: [0.3, 0.8],
  originY: [0.85, 0.99],
  pressX: [0.1, 0.15],
  pressY: [0.88, 0.9],
  pressDurationMs: [800, 1400],
  dragDurationMs: [600, 1400],
  stepMs: [12, 22],
  jitter: 0.002,
  maxPoints: 150,
  minPoints: 20
});

const Human_Profile = Object.freeze({
  durationMs: [650, 1400],
  stepMs: [7, 13],
  wobble: [0.6, 1.6],
  tremor: [0.18, 0.42],
  drift: [1.2, 2.8],
  overshoot: [2.5, 7]
});

const Two_Click_Base = {
  width: 300.015625,
  height: 259.6015625,
  originX: [0.4, 0.6],
  originY: [0.9, 1.0],
  passtimeMs: [4500, 9000],
  moveRatio: [0.35, 0.55],
  releaseDelayMs: [80, 120],
  maxPoints: 150,
  minPoints: 20
};

export const Track_Profile_Map = Object.freeze({
  slide: Desktop_Slide_Profile,
  human: Human_Profile,
  match: Object.freeze({ ...Two_Click_Base, jitter: 0.05 }),
  winlinze: Object.freeze({ ...Two_Click_Base, jitter: 0.04 })
});

const Round4 = (value) => Math.round(value * 10000) / 10000;
const Clamp_Unit = (value) => Math.min(1, Math.max(0, value));

const Compress_Track_Points = (events = [], maxPoints = 150) => {
  if (events.length <= maxPoints) return events;
  const first = events[0];
  const rest = events.slice(1);
  const actions = rest.filter((point) => point[3] !== Track_Type.Move);
  const moves = rest.filter((point) => point[3] === Track_Type.Move);
  if (actions.length >= maxPoints - 1) return [first, ...actions.slice(-(maxPoints - 1))];
  const needed = maxPoints - actions.length - 1;
  const selected = moves.slice(-needed);
  return [first, ...selected, ...actions].sort((left, right) => left[0] - right[0]);
};

export function Build_Slide_Track(setLeft = 0, options = {}) {
  const profile = Track_Profile_Map.slide;
  const random = typeof options.random === "function" ? options.random : Math.random;
  const between = (low, high) => low + random() * (high - low);
  const startX = between(profile.originX[0], profile.originX[1]);
  const startY = between(profile.originY[0], profile.originY[1]);
  const pressX = between(profile.pressX[0], profile.pressX[1]);
  const pressY = between(profile.pressY[0], profile.pressY[1]);
  const targetX = pressX + Math.max(0, Number(setLeft) || 0) / profile.width;
  const pressDuration = Math.round(between(profile.pressDurationMs[0], profile.pressDurationMs[1]));
  const dragDuration = Math.round(between(profile.dragDurationMs[0], profile.dragDurationMs[1]));
  const events = [[0, Round4(startX), Round4(startY), Track_Type.Start]];
  let elapsed = 0;
  let cursorX = startX;
  let cursorY = startY;
  const Append_Segment = (toX, toY, durationMs, lastType) => {
    const steps = Math.max(3, Math.round(durationMs / between(profile.stepMs[0], profile.stepMs[1])));
    const stepMs = durationMs / steps;
    for (let index = 1; index <= steps; index += 1) {
      elapsed += stepMs;
      const progress = index / steps;
      const eased = 3 * progress * progress - 2 * progress * progress * progress;
      const x = Math.min(1, Math.max(0, cursorX + (toX - cursorX) * eased + between(-profile.jitter, profile.jitter)));
      const y = Math.min(1, Math.max(0, cursorY + (toY - cursorY) * eased + between(-profile.jitter, profile.jitter)));
      events.push([Math.round(elapsed), Round4(x), Round4(y), index === steps ? lastType : Track_Type.Move]);
    }
    cursorX = toX;
    cursorY = toY;
  };
  Append_Segment(pressX, pressY, pressDuration, Track_Type.Down);
  Append_Segment(targetX, pressY, dragDuration, Track_Type.End);
  const points = Compress_Track_Points(events, Math.max(profile.minPoints, Math.min(profile.maxPoints, Math.floor(Number(options.maxPoints) || profile.maxPoints))));
  const startedAt = Date.now();
  const durationMs = Math.max(1, Math.round(elapsed));
  return {
    track: { m: 1, w: profile.width, h: profile.height, s: startedAt, e: startedAt + durationMs, p: points },
    passtime: dragDuration
  };
}

const Build_Control_Points = (start, end, random) => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.01) return { first: { x: start.x, y: start.y }, second: { x: end.x, y: end.y } };
  const offsetBase = Math.min(0.2, Math.max(0.05, distance * 0.3));
  const angle1 = (random() * 2 - 1) * Math.PI;
  const angle2 = (random() * 2 - 1) * Math.PI;
  const offset1 = offsetBase * (0.5 + random() * 0.5);
  const offset2 = offsetBase * (0.5 + random() * 0.5);
  const first = {
    x: start.x + dx * (0.3 + random() * 0.4) + Math.cos(angle1) * offset1,
    y: start.y + dy * (0.3 + random() * 0.4) + Math.sin(angle1) * offset1
  };
  const second = {
    x: end.x - dx * (0.3 + random() * 0.4) + Math.cos(angle2) * offset2,
    y: end.y - dy * (0.3 + random() * 0.4) + Math.sin(angle2) * offset2
  };
  return { first, second };
};

const Build_Pixel_Control_Points = (start, end, random) => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 1) return { first: { x: start.x, y: start.y }, second: { x: end.x, y: end.y } };
  const length = Math.sqrt(dx * dx + dy * dy);
  const normalX = -dy / length;
  const normalY = dx / length;
  const spread = distance * (0.04 + random() * 0.08) * (random() < 0.5 ? -1 : 1);
  const first = { x: start.x + dx * (0.3 + random() * 0.2) + normalX * spread, y: start.y + dy * (0.3 + random() * 0.2) + normalY * spread };
  const second = { x: start.x + dx * (0.55 + random() * 0.2) - normalX * spread * 0.5, y: start.y + dy * (0.55 + random() * 0.2) - normalY * spread * 0.5 };
  return { first, second };
};

const Bezier_Point = (t, start, end, first, second) => {
  const mt = 1 - t;
  return {
    x: mt * mt * mt * start.x + 3 * mt * mt * t * first.x + 3 * mt * t * t * second.x + t * t * t * end.x,
    y: mt * mt * mt * start.y + 3 * mt * mt * t * first.y + 3 * mt * t * t * second.y + t * t * t * end.y
  };
};

const Build_Bezier_Points = (start, end, durationMs, options = {}) => {
  const random = typeof options.random === "function" ? options.random : Math.random;
  const baseTime = Number(options.baseTime) || 0;
  const minInterval = 17;
  const maxExtra = 10;
  const times = [];
  if (durationMs <= 0) times.push(baseTime);
  else {
    let cursor = 0;
    times.push(baseTime);
    while (durationMs - cursor >= minInterval) {
      const interval = minInterval + Math.floor(random() * (maxExtra + 1));
      const next = cursor + interval;
      if (durationMs - next < minInterval) break;
      times.push(baseTime + next);
      cursor = next;
    }
    times.push(baseTime + durationMs);
  }
  const control = Build_Control_Points(start, end, random);
  const total = Math.max(1, times[times.length - 1] - times[0]);
  const points = [[times[0], Round4(start.x), Round4(start.y), Track_Type.Move]];
  for (let index = 1; index < times.length - 1; index += 1) {
    const time = times[index];
    const progress = (time - times[0]) / total;
    const eased = 3 * progress * progress - 2 * progress * progress * progress;
    const point = Bezier_Point(eased, start, end, control.first, control.second);
    const x = Clamp_Unit(point.x + (random() * 2 - 1) * 0.002);
    const y = Clamp_Unit(point.y + (random() * 2 - 1) * 0.002);
    points.push([time, Round4(x), Round4(y), Track_Type.Move]);
  }
  points.push([times[times.length - 1], Round4(end.x), Round4(end.y), Track_Type.Move]);
  return points;
};

const Match_Cell_Center = (row, column) => ({
  x: (33.4 * column + 16.7) / 100,
  y: (33.4 * row + 16.7) / 100
});

const Winlinze_Cell_Center = (row, column, profile) => ({
  x: (20 * column + 3) / 100 + 20.5 / profile.width,
  y: (19 * row + 4) / 100 + 20.5 / profile.height
});

const Cell_Center_Of = (kind, cell) => {
  const profile = Track_Profile_Map[kind] || Track_Profile_Map.match;
  const row = Number(cell?.[0]) || 0;
  const column = Number(cell?.[1]) || 0;
  return kind === "winlinze" ? Winlinze_Cell_Center(row, column, profile) : Match_Cell_Center(row, column);
};

export function Build_Board_Track(kind, cells, options = {}) {
  const profile = Track_Profile_Map[kind] || Track_Profile_Map.match;
  const random = typeof options.random === "function" ? options.random : Math.random;
  const between = (low, high) => low + random() * (high - low);
  const jitterPoint = (point) => ({
    x: Clamp_Unit(point.x + between(-profile.jitter, profile.jitter)),
    y: Clamp_Unit(point.y + between(-profile.jitter, profile.jitter))
  });
  const first = jitterPoint(Cell_Center_Of(kind, cells?.[0]));
  const second = jitterPoint(Cell_Center_Of(kind, cells?.[1]));
  const origin = { x: between(profile.originX[0], profile.originX[1]), y: between(profile.originY[0], profile.originY[1]) };
  const total = Math.round(between(profile.passtimeMs[0], profile.passtimeMs[1]));
  const release1 = Math.round(between(profile.releaseDelayMs[0], profile.releaseDelayMs[1]));
  const release2 = Math.round(between(profile.releaseDelayMs[0], profile.releaseDelayMs[1]));
  const move1 = Math.round(total * between(profile.moveRatio[0], profile.moveRatio[1]));
  const move2 = Math.max(1, total - move1 - release1 - release2);
  const events = [[0, Round4(origin.x), Round4(origin.y), Track_Type.Start]];
  const Append_Move = (from, to, durationMs) => {
    const segment = Build_Bezier_Points(from, to, durationMs, { random, baseTime: events[events.length - 1][0] });
    events.push(...segment.slice(1));
  };
  const Mark_Click = (point, releaseDelay) => {
    const last = events[events.length - 1];
    events[events.length - 1] = [last[0], last[1], last[2], Track_Type.Down];
    events.push([last[0] + releaseDelay, Round4(point.x), Round4(point.y), Track_Type.End]);
  };
  Append_Move(origin, first, move1);
  Mark_Click(first, release1);
  Append_Move(first, second, move2);
  Mark_Click(second, release2);
  const maxPoints = Math.max(profile.minPoints, Math.min(profile.maxPoints, Math.floor(Number(options.maxPoints) || profile.maxPoints)));
  const points = Compress_Track_Points(events, maxPoints);
  const startedAt = Date.now();
  const durationMs = Math.max(1, Math.round(events[events.length - 1][0]));
  return {
    track: { m: 1, w: profile.width, h: profile.height, s: startedAt, e: startedAt + durationMs, p: points },
    passtime: durationMs
  };
}

export function Build_Trajectory(distance, options = {}) {
  const target = Number(distance) || 0;
  const random = typeof options.random === "function" ? options.random : Math.random;
  const steps = Math.max(12, Math.min(36, Math.round(Math.abs(target) / 8) + 8));
  const durationMs = Math.max(420, Math.min(1400, Number(options.durationMs) || 560 + random() * 280));
  const points = [];
  for (let index = 0; index <= steps; index += 1) {
    const progress = index / steps;
    const eased = 1 - (1 - progress) ** 3;
    const x = index === steps ? target : target * eased;
    const y = index === 0 || index === steps ? 0 : Math.sin(progress * Math.PI) * (random() * 2.4 - 1.2);
    points.push({ x, y, delayMs: index === 0 ? 0 : durationMs / steps });
  }
  return points;
}

export function Build_Human_Trajectory(travel, options = {}) {
  const profile = Track_Profile_Map.human;
  const target = Math.max(1, Number(travel) || 0);
  const random = typeof options.random === "function" ? options.random : Math.random;
  const between = (low, high) => low + random() * (high - low);
  const durationMs = Math.max(420, Math.min(1600, Number(options.durationMs) || between(profile.durationMs[0], profile.durationMs[1])));
  const stepMs = Math.max(5, Math.min(16, Number(options.stepMs) || between(profile.stepMs[0], profile.stepMs[1])));
  const steps = Math.max(24, Math.round(durationMs / stepMs));
  const phase = Number.isFinite(options.phase) ? options.phase : between(0, Math.PI * 2);
  const wobble = Number.isFinite(options.wobble) ? options.wobble : between(profile.wobble[0], profile.wobble[1]);
  const tremor = Number.isFinite(options.tremor) ? options.tremor : between(profile.tremor[0], profile.tremor[1]);
  const drift = Number.isFinite(options.drift) ? options.drift : between(profile.drift[0], profile.drift[1]);
  const overshoot = Number.isFinite(options.overshoot) ? options.overshoot : between(profile.overshoot[0], profile.overshoot[1]);
  const points = [];
  for (let index = 1; index <= steps; index += 1) {
    const progress = index / steps;
    const eased = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
    let x = target * eased;
    x += Math.sin(progress * Math.PI * 2.1 + phase) * drift * Math.sin(Math.PI * progress);
    x += Math.sin(progress * steps * 0.55 + phase) * tremor;
    const y = Math.sin(progress * Math.PI * 1.3 + phase) * wobble + Math.sin(progress * steps * 0.55 + phase * 1.7) * tremor * 1.4 + Math.sin(progress * Math.PI * 4.1 + phase * 0.6) * wobble * 0.35;
    points.push({ x: Math.round(x), y: Math.round(y), delayMs: stepMs * between(0.7, 1.35) });
  }
  points.push({ x: Math.round(target + overshoot), y: 0, delayMs: stepMs });
  points.push({ x: Math.round(target + overshoot * 0.4), y: 0, delayMs: stepMs });
  points.push({ x: Math.round(target), y: 0, delayMs: stepMs });
  return points;
}

export function Build_Click_Path(options = {}) {
  const { fromX = 0, fromY = 0, toX = 0, toY = 0, steps = 12, random = Math.random, jitter = 0 } = options;
  const start = { x: Number(fromX) || 0, y: Number(fromY) || 0 };
  const end = { x: Number(toX) || 0, y: Number(toY) || 0 };
  const control = Build_Pixel_Control_Points(start, end, random);
  const total = Math.max(1, Math.floor(Number(steps) || 12));
  const points = [];
  for (let index = 1; index <= total; index += 1) {
    if (index === total) {
      points.push({ x: Math.round(end.x), y: Math.round(end.y) });
      continue;
    }
    const progress = index / total;
    const eased = progress * progress * (3 - 2 * progress);
    const point = Bezier_Point(eased, start, end, control.first, control.second);
    points.push({ x: Math.round(point.x + (random() * 2 - 1) * jitter), y: Math.round(point.y + (random() * 2 - 1) * jitter) });
  }
  return points;
}

export function Check_Track(track = {}, criteria = {}) {
  const points = Array.isArray(track?.p) ? track.p : [];
  const failures = [];
  if (points.length < 2) failures.push("too_few_points");
  const firstPoint = points[0] || null;
  const lastPoint = points[points.length - 1] || null;
  let stepMinMs = Number.POSITIVE_INFINITY;
  let stepMaxMs = 0;
  let monotonic = true;
  let actions = 0;
  let downs = 0;
  let ends = 0;
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    if (point?.[3] === Track_Type.Down) downs += 1;
    if (point?.[3] === Track_Type.End) ends += 1;
    if (point?.[3] !== Track_Type.Move) actions += 1;
    if (index === 0) continue;
    const delta = Number(point?.[0]) - Number(points[index - 1]?.[0]);
    if (!Number.isFinite(delta) || delta < 0) monotonic = false;
    stepMinMs = Math.min(stepMinMs, delta);
    stepMaxMs = Math.max(stepMaxMs, delta);
  }
  const spanMs = firstPoint && lastPoint ? Number(lastPoint[0]) - Number(firstPoint[0]) : 0;
  const durationMs = Number.isFinite(Number(track?.e) - Number(track?.s)) && Number(track?.e) > Number(track?.s) ? Number(track.e) - Number(track.s) : spanMs;
  if (!monotonic) failures.push("timeline_not_monotonic");
  if (criteria.minPoints !== undefined && points.length < criteria.minPoints) failures.push("too_few_points");
  if (criteria.maxPoints !== undefined && points.length > criteria.maxPoints) failures.push("too_many_points");
  if (criteria.minDurationMs !== undefined && durationMs < criteria.minDurationMs) failures.push("duration_too_short");
  if (criteria.maxDurationMs !== undefined && durationMs > criteria.maxDurationMs) failures.push("duration_too_long");
  if (criteria.requireClick && (downs === 0 || ends === 0)) failures.push("missing_click");
  if (criteria.requireAction && actions === 0) failures.push("missing_action");
  return {
    ok: failures.length === 0,
    failures,
    metrics: {
      pointCount: points.length,
      actionCount: actions,
      downCount: downs,
      endCount: ends,
      durationMs: Math.round(durationMs),
      stepMinMs: Number.isFinite(stepMinMs) ? stepMinMs : 0,
      stepMaxMs,
      monotonic,
      firstPoint,
      lastPoint
    }
  };
}

export default { Track_Type, Track_Profile_Map, Build_Slide_Track, Build_Board_Track, Build_Trajectory, Build_Human_Trajectory, Build_Click_Path, Check_Track };
