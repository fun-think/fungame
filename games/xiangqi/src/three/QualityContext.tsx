/** 画质上下文：软件渲染（SwiftShader / ?quality=low）时材质与灯光降级为 Lambert + 无环境反射，保证仍可实时交互与截图。 */
import { createContext, useContext } from "react";
import { HIGH, type QualityTier } from "../game/quality.ts";

export const QualityContext = createContext<QualityTier>(HIGH);
export const useQuality = (): QualityTier => useContext(QualityContext);
export const useCheapMaterial = (): boolean => useContext(QualityContext).kind === "software";
