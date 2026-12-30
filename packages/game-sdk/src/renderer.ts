import { WebGLRenderer } from "three";
import type { WebGLRendererParameters } from "three";
import { WebGPURenderer } from "three/webgpu";

export type RendererMode = "webgpu" | "webgl";

export type GameRenderer = WebGLRenderer | WebGPURenderer;

/** 判断渲染器是否真的运行在 WebGPU 后端上。 */
export function isWebGPURenderer(renderer: unknown): renderer is WebGPURenderer {
  if (!renderer) return false;
  const candidate = renderer as { isWebGPURenderer?: boolean; backend?: { isWebGPUBackend?: boolean } };
  return candidate.isWebGPURenderer === true && candidate.backend?.isWebGPUBackend === true;
}

let currentMode: RendererMode = "webgl";

/** 最近一次创建的渲染器后端模式（给不在 React 树里的材质工厂 / 资源加载代码用） */
export function getRendererMode(): RendererMode {
  return currentMode;
}

function setRendererMode(mode: RendererMode): void {
  currentMode = mode;
  if (typeof window !== "undefined") {
    (window as unknown as { __fungameRendererMode?: RendererMode }).__fungameRendererMode = mode;
  }
}

/** `?webgpu=0`（或 `?webgpu=false`）强制回退 WebGL，便于对比与排障 */
export function isWebGPUEnabledByUrl(): boolean {
  if (typeof window === "undefined") return true;
  const value = new URLSearchParams(window.location.search).get("webgpu");
  return value !== "0" && value !== "false";
}

async function hasWebGPUAdapter(): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  if (!gpu) return false;
  try {
    return (await gpu.requestAdapter()) != null;
  } catch {
    return false;
  }
}

export interface GameRendererOptions {
  /** WebGLRenderer 构造参数（antialias / alpha / powerPreference / preserveDrawingBuffer 等） */
  webgl?: WebGLRendererParameters;
  /** WebGPURenderer 覆盖项；不填时沿用 webgl 里的 antialias / alpha / powerPreference */
  webgpu?: {
    antialias?: boolean;
    alpha?: boolean;
    powerPreference?: "high-performance" | "low-power";
  };
  /** 强制关闭 WebGPU（默认 false） */
  disableWebGPU?: boolean;
  /** 渲染器创建完成后的统一初始化（色调映射、曝光、阴影等），WebGPU 与 WebGL 都会执行 */
  configure?: (renderer: GameRenderer, mode: RendererMode) => void;
  /** WebGPU 初始化失败回退 WebGL 时的回调 */
  onFallback?: (error: unknown) => void;
}

interface CanvasRendererDefaults {
  /** R3F 传入的 Canvas（HTMLCanvasElement 或 OffscreenCanvas） */
  canvas: any;
  powerPreference?: WebGLPowerPreference;
  antialias?: boolean;
  alpha?: boolean;
}

export type GameRendererFactory = (defaults: CanvasRendererDefaults) => Promise<GameRenderer>;

/** 创建可交给 R3F `<Canvas gl={...}>` 的异步渲染器工厂：优先使用真正的 WebGPU 后端（three/webgpu WebGPURenderer），环境不支持或初始化失… */
export function createGameRenderer(options: GameRendererOptions = {}): GameRendererFactory {
  return async (defaults) => {
    const canvas = defaults.canvas;
    const antialias = options.webgl?.antialias ?? defaults.antialias ?? true;    const alpha = options.webgl?.alpha ?? defaults.alpha ?? false;
    const powerPreference =
      options.webgl?.powerPreference ?? defaults.powerPreference ?? "high-performance";

    const wantWebGPU =
      options.disableWebGPU !== true && isWebGPUEnabledByUrl() && (await hasWebGPUAdapter());

    if (wantWebGPU) {
      try {
        const renderer = new WebGPURenderer({
          canvas: canvas as HTMLCanvasElement,
          antialias: options.webgpu?.antialias ?? antialias,
          alpha: options.webgpu?.alpha ?? alpha,
          powerPreference: (options.webgpu?.powerPreference ?? powerPreference) as
            | "high-performance"
            | "low-power",
        });
        await renderer.init();
        if (isWebGPURenderer(renderer as unknown)) {
          setRendererMode("webgpu");
          options.configure?.(renderer, "webgpu");
          return renderer;
        }
        // 只有 WebGLBackend 可用：销毁并走原生 WebGLRenderer，保持 WebGL 侧行为一致
        (renderer as unknown as { dispose(): void }).dispose();
        throw new Error("WebGPU backend unavailable, falling back to WebGLRenderer");
      } catch (error) {
        options.onFallback?.(error);
        console.warn("[fungame] WebGPU 初始化失败，回退 WebGLRenderer：", error);
      }
    }

    const gl = new WebGLRenderer({
      canvas: canvas as HTMLCanvasElement,
      antialias,
      alpha,
      powerPreference,
      preserveDrawingBuffer: options.webgl?.preserveDrawingBuffer,
      stencil: options.webgl?.stencil,
      depth: options.webgl?.depth,
      failIfMajorPerformanceCaveat: options.webgl?.failIfMajorPerformanceCaveat,
    });
    setRendererMode("webgl");
    options.configure?.(gl, "webgl");
    return gl;
  };
}

export interface RendererLimits {
  maxAnisotropy: number;
  maxTextureSize: number;
}

/** 同时兼容 WebGLRenderer 与 WebGPURenderer 的硬件上限查询 */
export function getRendererLimits(renderer: unknown): RendererLimits {
  if (isWebGPURenderer(renderer)) {
    const device = (renderer as unknown as { backend?: { device?: { limits?: { maxTextureDimension2D?: number } } } })
      .backend?.device;
    return {
      maxAnisotropy: 16,
      maxTextureSize: device?.limits?.maxTextureDimension2D ?? 8192,
    };
  }
  const gl = renderer as WebGLRenderer;
  return {
    maxAnisotropy: gl.capabilities?.getMaxAnisotropy?.() ?? 4,
    maxTextureSize: gl.capabilities?.maxTextureSize ?? 4096,
  };
}
