import { Eigisu_Brand, Eigisu_Risk_Word, Eigisu_Risk_Word_Cap } from "./Eigisu.js";

export const Slider_Provider_Map = Object.freeze({
  eigisu: {
    slider: [`.${Eigisu_Brand}_slider_button`, `.${Eigisu_Brand}_slide_btn`],
    background: [`.${Eigisu_Brand}_canvas_bg`, `.${Eigisu_Brand}_bg`, `[class*='${Eigisu_Brand}_bg']`],
    slice: [`.${Eigisu_Brand}_canvas_slice`, `.${Eigisu_Brand}_slice_bg`, `[class*='${Eigisu_Brand}_slice_bg']`],
    fullBackground: [`.${Eigisu_Brand}_canvas_fullbg`],
    start: [`.${Eigisu_Brand}_btn_click`, `.${Eigisu_Brand}_radar_tip`],
    refresh: [`.${Eigisu_Brand}_refresh`, `.${Eigisu_Brand}_panel_refresh`],
    success: [`.${Eigisu_Brand}_success`, `.${Eigisu_Brand}_panel_success`, `.${Eigisu_Brand}_result_success`],
    failure: [`.${Eigisu_Brand}_fail`, `.${Eigisu_Brand}_panel_fail`, `.${Eigisu_Brand}_result_fail`]
  },
  yidun: {
    slider: [".yidun_slider"],
    background: [".yidun_bg-img"],
    slice: [".yidun_jigsaw"],
    fullBackground: [],
    start: [".yidun_tips__answer"],
    refresh: [".yidun_refresh", ".yidun_tips__refresh"],
    success: [".yidun_success", ".yidun_tips__success"],
    failure: [".yidun_fail", ".yidun_tips__fail"]
  },
  secsdk: {
    slider: [`.secsdk-${Eigisu_Risk_Word}-drag-icon`, `.${Eigisu_Risk_Word}-slider-btn`],
    background: [`.${Eigisu_Risk_Word}-bg`, `.${Eigisu_Risk_Word}_background`, `#${Eigisu_Risk_Word}-bg`],
    slice: [`.${Eigisu_Risk_Word}-puzzle`, `.${Eigisu_Risk_Word}_puzzle`, `#${Eigisu_Risk_Word}-puzzle`],
    fullBackground: [],
    start: [],
    refresh: [`.${Eigisu_Risk_Word}-refresh`, `.${Eigisu_Risk_Word}_refresh`],
    success: [`.${Eigisu_Risk_Word}-success`, `.${Eigisu_Risk_Word}_success`, ".verify-success"],
    failure: [`.${Eigisu_Risk_Word}-fail`, `.${Eigisu_Risk_Word}_fail`, ".verify-fail"]
  },
  aliyun: {
    slider: [`#aliyun${Eigisu_Risk_Word_Cap}-sliding-slider`],
    background: [],
    slice: [],
    fullBackground: [],
    track: [`#aliyun${Eigisu_Risk_Word_Cap}-sliding-body`, `#aliyun${Eigisu_Risk_Word_Cap}-sliding-wrapper`],
    start: [],
    refresh: [],
    success: [],
    failure: [],
    mode: "slide-to-end",
    successText: [/验证成功|验证通过|积分已到账|领取成功|每日积分已领取|今日积分已领取/i],
    failureText: [/验证失败|领取失败|请重新验证|稍后重试|请刷新|验证不通过/i]
  },
  generic: {
    slider: [".slider-btn", ".slider-button", ".drag-btn", ".verify-move-block", ".nc_iconfont.btn_slide", "[class*='slider'][class*='button']", "[class*='slide'][class*='btn']"],
    background: [".slider-bg", `.${Eigisu_Risk_Word}-bg`, ".verify-bg", ".puzzle-bg", "img[class*='background']", `img[class*='${Eigisu_Risk_Word}'][class*='bg']`, "canvas[class*='background']", `canvas[class*='${Eigisu_Risk_Word}']`],
    slice: [".slider-piece", ".puzzle-piece", ".verify-piece", "img[class*='slice']", "img[class*='puzzle']", "canvas[class*='slice']", "canvas[class*='puzzle']"],
    fullBackground: [".full-bg", "img[class*='fullbg']", "canvas[class*='fullbg']"],
    start: [],
    refresh: [`.${Eigisu_Risk_Word}-refresh`, `.refresh-${Eigisu_Risk_Word}`, `[class*='${Eigisu_Risk_Word}'][class*='refresh']`],
    success: [`.${Eigisu_Risk_Word}-success`, ".verify-success", ".slider-success", `[class*='${Eigisu_Risk_Word}'][class*='success']`],
    failure: [`.${Eigisu_Risk_Word}-fail`, ".verify-fail", ".slider-fail", `[class*='${Eigisu_Risk_Word}'][class*='fail']`]
  }
});

const Provider_Order = ["eigisu", "yidun", "secsdk", "aliyun", "generic"];

export function Resolve_Providers(provider = "auto", custom = {}) {
  const ids = provider === "auto" ? Provider_Order : [provider];
  return ids.map((id) => {
    const base = Slider_Provider_Map[id] || Slider_Provider_Map.generic;
    const resolved = {
      id,
      mode: custom.mode || base.mode || "gap",
      successText: custom.successText || base.successText || [],
      failureText: custom.failureText || base.failureText || []
    };
    for (const key of ["slider", "background", "slice", "fullBackground", "track", "start", "refresh", "success", "failure"]) {
      const extra = Array.isArray(custom[key]) ? custom[key] : [];
      resolved[key] = [...new Set([...extra, ...(base[key] || [])])];
    }
    return resolved;
  });
}

export default { Slider_Provider_Map, Resolve_Providers };
