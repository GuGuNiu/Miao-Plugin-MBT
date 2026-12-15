const Rect = (name, x, y, width, height) => Object.freeze({ name, x, y, width, height });

export const Scene_Layout_Map = Object.freeze({
  Canvas: Rect("canvas", 0, 0, 640, 960),
  Horizon_Y: 856,
  Celestial_Horizon_Y: 316,
  Celestial_Rise_Px: 2.6,
  Sky_Band: Rect("sky", 0, 0, 640, 856),
  Ground_Band: Rect("ground", 0, 856, 640, 104),
  Visible_Bands: Object.freeze([
    Rect("head-band", 0, 0, 640, 90),
    Rect("sky-left", 0, 96, 148, 260),
    Rect("sky-right", 492, 96, 148, 260),
    Rect("foot-band", 0, 856, 640, 104)
  ]),
  Text_Zones: Object.freeze([
    Rect("head-left", 24, 18, 396, 56),
    Rect("head-right", 436, 18, 180, 56),
    Rect("footer-text", 136, 916, 368, 28)
  ]),
  Card_Zones: Object.freeze([
    Rect("hero-center", 152, 102, 336, 256),
    Rect("metric-strip", 24, 376, 592, 92),
    Rect("trend-band", 24, 492, 592, 358)
  ])
});
