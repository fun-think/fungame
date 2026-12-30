/** 运行时 Canvas 贴图与几何：柔光圆、星芒、光柱、按键标签、五角星音符。 */
import * as THREE from "three";

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

function toTex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 柔边圆形光晕（粒子 / 尘埃 / 星芒底） */
export function makeGlowTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,0.85)");
  grad.addColorStop(0.55, "rgba(255,255,255,0.32)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return toTex(c, false);
}

/** 四角星芒（命中火花 / 星拍） */
export function makeSparkTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 40);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.6)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(64, 2);
  g.quadraticCurveTo(72, 56, 126, 64);
  g.quadraticCurveTo(72, 72, 64, 126);
  g.quadraticCurveTo(56, 72, 2, 64);
  g.quadraticCurveTo(56, 56, 64, 2);
  g.fill();
  return toTex(c, false);
}

/** 垂直光柱渐变（底部亮 → 顶部透明） */
export function makeBeamTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(32, 128);
  const grad = g.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0, "rgba(255,255,255,0.95)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 128);
  // 横向柔边
  const side = g.createLinearGradient(0, 0, 32, 0);
  side.addColorStop(0, "rgba(0,0,0,1)");
  side.addColorStop(0.28, "rgba(0,0,0,0)");
  side.addColorStop(0.72, "rgba(0,0,0,0)");
  side.addColorStop(1, "rgba(0,0,0,1)");
  g.globalCompositeOperation = "destination-out";
  g.fillStyle = side;
  g.fillRect(0, 0, 32, 128);
  return toTex(c, false);
}

/** 圆环（冲击环） */
export function makeRingTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 34, 64, 64, 62);
  grad.addColorStop(0, "rgba(255,255,255,0)");
  grad.addColorStop(0.55, "rgba(255,255,255,0.25)");
  grad.addColorStop(0.82, "rgba(255,255,255,0.95)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return toTex(c, false);
}

/** 按键帽标签（D / F / J / K） */
export function makeKeyLabel(text: string, color: string): THREE.CanvasTexture {
  const [c, g] = canvas(128, 128);
  g.clearRect(0, 0, 128, 128);
  const r = 24;
  g.beginPath();
  g.roundRect(14, 14, 100, 100, r);
  g.fillStyle = "rgba(10, 6, 28, 0.82)";
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = color;
  g.stroke();
  g.font = "900 64px 'Segoe UI', 'Microsoft YaHei', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#ffffff";
  g.fillText(text, 64, 68);
  return toTex(c);
}

/** 音符 / 星拍共用的五角星形状 */
export function starShape(outer: number, inner: number): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

export function makeStarGeometry(outer = 0.5, inner = 0.23, depth = 0.12): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(starShape(outer, inner), {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.center();
  return geo;
}
