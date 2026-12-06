import { Build_Weather_View, Weather_Image_Width } from "./WeatherView.js";

export async function Render_Weather_Card(ctx = {}, weatherData) {
  const { Morpheus, Hades } = ctx;
  if (typeof Morpheus?.shot !== "function") return { ok: false, reason: "renderer_unavailable" };
  try {
    const viewProps = Build_Weather_View(weatherData, { now: Date.now() });
    const result = await Morpheus.shot("auster-weather", {
      tplName: "tools/weather.html",
      data: viewProps,
      width: Weather_Image_Width,
      logger: Hades,
      pageBoundingRect: { selector: "body" },
      Transparent_Background: true,
      MorpheusSignal: true
    });
    const buffer = Buffer.isBuffer(result) ? result : result?.buffer;
    if (!result || result.ok === false || !buffer?.length) {
      return { ok: false, reason: "render_failed", result, viewProps };
    }
    return { ok: true, buffer, viewProps, result };
  } catch (error) {
    Hades?.error?.(`[Auster] 天气面板渲染失败: ${error?.stack || error}`);
    return { ok: false, reason: "render_failed", error };
  }
}

export default { Render_Weather_Card };
