/** 画质分档：桌面 GPU 全效；触屏设备去掉后处理并降低阴影分辨率；软件渲染（SwiftShader，用于 CI 截图）用最低档。 */
export interface QualityTier {
  kind: "high" | "mid" | "software";
  dpr: number | [number, number];
  shadows: boolean;
  post: boolean;
  multisampling: number;
  shadowMapSize: number;
}

export const HIGH: QualityTier = {
  kind: "high",
  dpr: [1, 1.75],
  shadows: true,
  post: true,
  multisampling: 4,
  shadowMapSize: 2048,
};
export const MID: QualityTier = {
  kind: "mid",
  dpr: [1, 1.5],
  shadows: true,
  post: false,
  multisampling: 0,
  shadowMapSize: 1024,
};
export const SOFTWARE: QualityTier = {
  kind: "software",
  dpr: 0.8,
  shadows: false,
  post: false,
  multisampling: 0,
  shadowMapSize: 512,
};

let cached: QualityTier | null = null;

export function detectQualityTier(): QualityTier {
  if (cached) return cached;
  if (typeof window === "undefined") return HIGH;
  let tier = HIGH;
  try {
    const params = new URLSearchParams(window.location.search);
    const forced = params.get("quality");
    if (forced === "low" || forced === "software") return (cached = SOFTWARE);
    if (forced === "mid") return (cached = MID);
    if (forced === "high") return (cached = HIGH);

    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") || canvas.getContext("webgl")) as WebGLRenderingContext | null;
    let renderer = "";
    if (gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      if (ext) renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? "");
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    const cores = navigator.hardwareConcurrency ?? 8;
    const software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
    if (software) tier = SOFTWARE;
    else if (coarse || cores <= 4) {
      // 手机 / 低核数设备：去掉 HDR 后处理，保留阴影与主体材质
      tier = params.get("post") === "1" ? { ...MID, post: true, multisampling: 2 } : MID;
    }
  } catch {
    tier = HIGH;
  }
  cached = tier;
  return tier;
}
