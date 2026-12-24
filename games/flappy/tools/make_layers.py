#!/usr/bin/env python3
"""把 CC0 视差素材加工成本项目用的背景层。

来源（CC0 1.0，无需署名）：
  "Hills Scenery Background, seamless" — tigitalart, OpenGameArt
  https://opengameart.org/content/hills-scenery-background-seamless
  https://opengameart.org/sites/default/files/hills_scenery_background.zip

原始素材是扁平纯色剪影（灰紫 / 深灰 / 棕 + 米黄天空），配色偏 dusty，和本项目的
高饱和草地 + 蓝天不搭。所以这里只做三件事，不改变剪影形状：

1. 裁到内容带（只裁行，保留整幅宽度 → 水平无缝平铺性质不变）
2. 按亮度比例映射到项目调色板（保留剪影上可能的明暗细节，只换色相）
3. 空气透视：整体朝雾色 blend，越靠底部雾越浓，并且底部 alpha 渐隐，
   避免「一层矩形带」的硬边露出来

用法：
    python tools/make_layers.py <解包目录> [输出目录=public/bg]
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

# 与 src/scene/Environment3D.tsx 的 FOG_COLOR 保持一致
HAZE = "#d8ecf6"
# 目标宽度：脊线细节在这个宽度下足够（屏幕上纹理是过采样的）
TARGET_W = 1600

# 源文件, 输出, 目标基色, 平底雾量, 底部渐雾增量, 底部渐隐比例
LAYERS = [
    ("background_hills.png", "layer-hills.png", "#8fb4cf", 0.34, 0.28, 0.30),
    ("middle_part.png", "layer-mid.png", "#5fa392", 0.20, 0.22, 0.22),
    ("foreground.png", "layer-forest.png", "#2f8352", 0.10, 0.16, 0.16),
]


def smoothstep(a: float, b: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def hex_rgb(value: str) -> np.ndarray:
    return np.array([int(value[i : i + 2], 16) for i in (1, 3, 5)], dtype=np.float64)


def process(src: Path, dst: Path, tint: str, haze: float, haze_extra: float, fade: float):
    img = Image.open(src).convert("RGBA")
    a = np.asarray(img).astype(np.float64)
    h, w, _ = a.shape

    # 1) 裁到内容带（只裁行）
    opaque = a[:, :, 3] > 16
    rows = np.nonzero(opaque.mean(axis=1) > 0.02)[0]
    if rows.size == 0:
        raise SystemExit(f"{src.name}: 空层")
    top, bottom = int(rows.min()), int(rows.max()) + 1
    a = a[top:bottom]

    # 缩放到目标宽度（等比）
    scale = TARGET_W / w
    new_h = max(1, int(round(a.shape[0] * scale)))
    img = Image.fromarray(a.astype(np.uint8), "RGBA").resize(
        (TARGET_W, new_h), Image.LANCZOS
    )
    out = np.asarray(img).astype(np.float64)
    oh, ow, _ = out.shape
    rgb, alpha = out[:, :, :3], out[:, :, 3:4]

    # 2) 按亮度比例换色相（保留明暗细节）
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722])
    solid = alpha[:, :, 0] > 16
    ref = np.median(lum[solid]) if solid.any() else 1.0
    ratio = np.clip(lum / max(ref, 1e-6), 0.55, 1.45)[:, :, None]
    recolored = np.clip(hex_rgb(tint)[None, None, :] * ratio, 0, 255)

    # 3) 空气透视 + 底部渐雾 / 渐隐
    v = np.linspace(0.0, 1.0, oh)[:, None, None]  # 0=脊线, 1=带底
    mix = np.clip(haze + haze_extra * smoothstep(0.0, 1.0, v), 0, 0.92)
    rgb2 = recolored * (1 - mix) + hex_rgb(HAZE)[None, None, :] * mix

    # 底部 alpha 渐隐（保留原始 AA 边缘）
    fade_t = 1.0 - smoothstep(1.0 - fade, 1.0, v)
    alpha2 = alpha * fade_t

    result = np.dstack([rgb2, alpha2]).astype(np.uint8)
    Image.fromarray(result, "RGBA").save(dst, optimize=True)

    tile_w = float(ow) / float(oh)
    print(
        f"{dst.name:16s} {ow}x{oh}  aspect {tile_w:.2f}  "
        f"mean rgb {rgb2[solid].mean(axis=0).round(0)}  "
        f"opaque {(alpha2[:, :, 0] > 16).mean() * 100:.1f}% -> "
        f"height 1 单位时 tile 宽 {tile_w:.1f}"
    )


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    src_dir = Path(sys.argv[1])
    out_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("public/bg")
    out_dir.mkdir(parents=True, exist_ok=True)
    print(f"源: {src_dir}\n出: {out_dir}\n雾色 {HAZE}  目标宽 {TARGET_W}\n")
    for src_name, dst_name, tint, haze, haze_extra, fade in LAYERS:
        src = src_dir / src_name
        if not src.exists():
            raise SystemExit(f"缺少 {src}")
        process(src, out_dir / dst_name, tint, haze, haze_extra, fade)


if __name__ == "__main__":
    main()
