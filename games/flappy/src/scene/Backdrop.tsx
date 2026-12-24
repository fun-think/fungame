import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { SceneRefs } from "./refs";
import { BACKDROP_LAYERS, type LayerCfg } from "./backdropLayers";

/**
 * 视差背景的渲染实现。层配置在 backdropLayers.ts。
 * 宽度不写死：需要覆盖多宽由当前相机与画幅在运行时反解（见 useCoverage），
 * 所以窗口比例变化、相机微调都不会露边。
 */

/**
 * 把屏幕四角的视线打到 z=Z 平面上，得到该深度可见的世界 x 范围。
 * 相机会随小鸟轻微上下浮动，但偏航角不变，因此对 x 范围影响可忽略；
 * 仍然留 8% 余量并按整份贴图向上取整。
 */
function useCoverage(cfg: LayerCfg, tileW: number) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);

  return useMemo(() => {
    if (!(tileW > 0) || width <= 0 || height <= 0) {
      return { count: 1, centerX: 0, planeW: tileW };
    }
    camera.updateMatrixWorld();
    const near = new THREE.Vector3();
    let minX = Infinity;
    let maxX = -Infinity;
    for (const nx of [-1, 1]) {
      for (const ny of [-1, 1]) {
        near.set(nx, ny, -1).unproject(camera).sub(camera.position).normalize();
        if (Math.abs(near.z) < 1e-6) continue;
        const t = (cfg.z - camera.position.z) / near.z;
        if (t <= 0) continue;
        const x = camera.position.x + near.x * t;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
      }
    }
    if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
      return { count: 1, centerX: 0, planeW: tileW };
    }
    const need = (maxX - minX) * 1.08;
    const count = Math.max(1, Math.ceil(need / tileW));
    return {
      count,
      centerX: (minX + maxX) / 2,
      planeW: tileW * count,
    };
  }, [camera, width, height, cfg.z, tileW]);
}

function BackdropLayer({ cfg, refs }: { cfg: LayerCfg; refs: SceneRefs }) {
  const [tex, setTex] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let alive = true;
    const loader = new THREE.TextureLoader();
    loader.load(cfg.url, (t) => {
      if (!alive) {
        t.dispose();
        return;
      }
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      setTex(t);
    });
    return () => {
      alive = false;
    };
  }, [cfg.url]);

  const img = tex ? (tex.image as { width?: number; height?: number } | undefined) : undefined;
  const aspect = img?.width && img?.height ? img.width / img.height : 1;
  const tileW = cfg.height * aspect;
  const { count, centerX, planeW } = useCoverage(cfg, tileW);

  // 份数随窗口比例变化，贴图 repeat 要同步
  useEffect(() => {
    if (tex) tex.repeat.set(count, 1);
  }, [tex, count]);

  // 开发期把覆盖范围打出来：露边时一眼能看出是哪层、差多少
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    console.info(
      `[Backdrop] ${cfg.url} z=${cfg.z} 份数=${count} 宽=${planeW.toFixed(0)}m ` +
        `中心x=${centerX.toFixed(0)} 覆盖 x[${(centerX - planeW / 2).toFixed(0)}..${(centerX + planeW / 2).toFixed(0)}]`,
    );
  }, [cfg.url, cfg.z, count, planeW, centerX]);

  // 把贴图登记给主循环滚动
  useEffect(() => {
    if (!tex) return;
    const entry = { tex, tileW, factor: cfg.factor };
    refs.backdrop.push(entry);
    return () => {
      const i = refs.backdrop.indexOf(entry);
      if (i >= 0) refs.backdrop.splice(i, 1);
      tex.dispose();
    };
  }, [tex, tileW, cfg.factor, refs]);

  if (!tex) return null;

  return (
    <mesh
      position={[centerX, cfg.height / 2, cfg.z]}
      renderOrder={cfg.renderOrder}
      frustumCulled={false}
    >
      <planeGeometry args={[planeW, cfg.height]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} fog={false} />
    </mesh>
  );
}

/** 纯贴图视差背景：三层竖直平面，按各自系数卷动贴图 offset，几何体不动。 */
export function Backdrop({ refs }: { refs: SceneRefs }) {
  return (
    <>
      {BACKDROP_LAYERS.map((cfg) => (
        <BackdropLayer key={cfg.url} cfg={cfg} refs={refs} />
      ))}
    </>
  );
}
