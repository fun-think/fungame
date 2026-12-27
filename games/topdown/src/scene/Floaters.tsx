import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { world } from "../game/instance";

const POOL = 56;
const CW = 256;
const CH = 128;

interface Slot {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  key: string;
}

/**
 * 伤害飘字：用 Canvas 贴图 Sprite 池渲染世界的 floaters（暴击金色加大、普通白色）。
 */
export function Floaters() {
  const slots = useMemo<Slot[]>(
    () =>
      Array.from({ length: POOL }, () => {
        const canvas = document.createElement("canvas");
        canvas.width = CW;
        canvas.height = CH;
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        const material = new THREE.SpriteMaterial({
          map: texture,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        });
        const sprite = new THREE.Sprite(material);
        sprite.visible = false;
        sprite.renderOrder = 20;
        sprite.frustumCulled = false;
        return { sprite, canvas, texture, key: "" };
      }),
    [],
  );

  useFrame(() => {
    const list = world.floaters;
    for (let i = 0; i < POOL; i++) {
      const slot = slots[i];
      const f = list[i];
      if (!f) {
        slot.sprite.visible = false;
        continue;
      }
      const key = `${f.text}|${f.crit ? 1 : 0}`;
      if (slot.key !== key) {
        slot.key = key;
        const ctx = slot.canvas.getContext("2d")!;
        ctx.clearRect(0, 0, CW, CH);
        ctx.font = `900 ${f.crit ? 80 : 60}px "Rajdhani", "Arial Black", system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.lineWidth = f.crit ? 14 : 10;
        ctx.strokeStyle = "rgba(4, 6, 16, 0.88)";
        ctx.strokeText(f.text, CW / 2, CH / 2);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, CW / 2, CH / 2);
        if (f.crit) {
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#fff6c8";
          ctx.strokeText(f.text, CW / 2, CH / 2);
        }
        slot.texture.needsUpdate = true;
      }
      const k = Math.max(0, f.life / f.maxLife);
      const age = f.maxLife - f.life;
      const pop = age < 0.07 ? 0.65 + (age / 0.07) * 0.45 : 1;
      const w = f.size * 2.4 * pop;
      slot.sprite.position.set(f.x, f.y, f.z);
      slot.sprite.scale.set(w, w * (CH / CW), 1);
      const mat = slot.sprite.material as THREE.SpriteMaterial;
      mat.opacity = Math.min(1, k * 2.4);
      slot.sprite.visible = true;
    }
  });

  return (
    <group>
      {slots.map((s, i) => (
        <primitive key={i} object={s.sprite} />
      ))}
    </group>
  );
}
