const Rect = (name, x, y, width, height) => Object.freeze({ name, x, y, width, height });

export const Scene_Layout_Map = Object.freeze({
  Canvas: Rect("canvas", 0, 0, 1280, 720),
  Horizon_Y: 650,
  Sky_Band: Rect("sky", 0, 0, 1280, 650),
  Ground_Band: Rect("ground", 0, 650, 1280, 70),
  Visible_Bands: Object.freeze([
    Rect("head-band", 0, 0, 1280, 163),
    Rect("foot-band", 0, 634, 1280, 86)
  ]),
  Text_Zones: Object.freeze([
    Rect("head-text", 112, 24, 440, 82),
    Rect("tag-left", 30, 116, 240, 40),
    Rect("tag-right", 486, 116, 240, 40),
    Rect("footer-text", 470, 640, 340, 32)
  ]),
  Card_Zones: Object.freeze([
    Rect("head-mascot", 36, 33, 66, 66),
    Rect("head-telemetry", 1105, 30, 139, 71),
    Rect("now-card", 36, 163, 430, 201),
    Rect("metric-grid", 36, 390, 430, 244),
    Rect("chart-card", 492, 163, 752, 471)
  ])
});
