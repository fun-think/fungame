/** 程序化几何与 Canvas 贴图：锯齿月刃、星弹、月牙斩痕、心形 / 星星拾取物、符文地面与粒子贴图。 */
import * as THREE from "three";

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

export function makeSoftCircleTexture(size = 64): THREE.CanvasTexture {
  const [c, ctx] = canvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.85)");
  g.addColorStop(0.7, "rgba(255,255,255,0.28)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function makeStarTexture(size = 64): THREE.CanvasTexture {
  const [c, ctx] = canvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, size / 2);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.3, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  ctx.translate(cx, cy);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? size * 0.46 : size * 0.1;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** 竞技场地面符文：同心割草环、放射刻度与星点（透明底，叠加混合）。 */
export function makeRuneTexture(): THREE.CanvasTexture {
  const S = 1024;
  const [c, ctx] = canvas(S, S);
  const cx = S / 2;
  const cy = S / 2;
  ctx.clearRect(0, 0, S, S);
  ctx.translate(cx, cy);
  const R = S / 2 - 6;
  const arena = R * (19.5 / 21.0);

  // soft outer glow near the boundary
  const glow = ctx.createRadialGradient(0, 0, arena * 0.6, 0, 0, arena * 1.02);
  glow.addColorStop(0, "rgba(120,255,200,0)");
  glow.addColorStop(0.82, "rgba(120,255,210,0.05)");
  glow.addColorStop(0.97, "rgba(140,255,215,0.22)");
  glow.addColorStop(1, "rgba(140,255,215,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, arena * 1.02, 0, Math.PI * 2);
  ctx.fill();

  // boundary ring (strong) + inner thin ring
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(150,255,205,0.72)";
  ctx.lineWidth = 5;
  ctx.shadowColor = "rgba(110,255,190,0.9)";
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(0, 0, arena, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = "rgba(110,240,255,0.3)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, arena * 0.955, 0, Math.PI * 2);
  ctx.stroke();

  // concentric mowed arcs at 1/3 and 2/3 radius
  const rings = [arena * 0.36, arena * 0.68];
  rings.forEach((r, ri) => {
    const segs = 48 + ri * 16;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2 / segs) * (i % 2 === 0 ? 0.56 : 0.3);
      ctx.strokeStyle = ri === 0 ? "rgba(140,255,190,0.22)" : "rgba(130,220,255,0.2)";
      ctx.lineWidth = ri === 0 ? 3 : 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, a0, a1);
      ctx.stroke();
    }
  });

  // radial mowing spokes + little flower glyphs around the rim
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const big = i % 3 === 0;
    const r0 = arena * (big ? 0.985 : 0.945);
    const r1 = arena * 1.0;
    ctx.strokeStyle = big ? "rgba(255,236,150,0.65)" : "rgba(140,255,210,0.35)";
    ctx.lineWidth = big ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
    if (big) {
      // 4-petal glyph just inside the ring
      const gr = arena * 0.9;
      const gx = Math.cos(a) * gr;
      const gy = Math.sin(a) * gr;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(a);
      ctx.fillStyle = "rgba(255,230,140,0.5)";
      for (let p = 0; p < 4; p++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.ellipse(7, 0, 7, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // center star motif
  ctx.save();
  ctx.strokeStyle = "rgba(255,230,150,0.42)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? arena * 0.075 : arena * 0.022;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** 锯齿月刃：16 齿圆锯平放在 XZ 平面，半径约 0.62。 */
export function makeSawBladeGeometry(): THREE.BufferGeometry {
  const teeth = 14;
  const shape = new THREE.Shape();
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.66 : 0.46;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else {
      // outer tip uses a smaller angle span so teeth look hooked
      const pa = ((i - 0.5) / (teeth * 2)) * Math.PI * 2;
      const pr = i % 2 === 0 ? 0.5 : 0.62;
      shape.quadraticCurveTo(Math.cos(pa) * pr, Math.sin(pa) * pr, x, y);
    }
  }
  shape.closePath();
  // center cutout
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.16, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1, curveSegments: 4 });
  g.rotateX(-Math.PI / 2);
  g.center();
  g.computeVertexNormals();
  return g;
}

/** 月牙斩痕（平放），半径 1，弧长约 150°。 */
export function makeCrescentGeometry(): THREE.BufferGeometry {
  const inner = 0.62;
  const outer = 1.0;
  const arc = Math.PI * 0.82;
  const shape = new THREE.Shape();
  const N = 18;
  for (let i = 0; i <= N; i++) {
    const a = -arc / 2 + (i / N) * arc;
    const r = outer - 0.1 * Math.pow(Math.abs(i / N - 0.5) * 2, 2);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = N; i >= 0; i--) {
    const t = i / N;
    const a = -arc / 2 + t * arc;
    const taper = Math.sin(t * Math.PI);
    const r = inner + (outer - inner) * 0.25 * taper;
    shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape, 12);
  g.rotateX(-Math.PI / 2);
  return g;
}

export function makeHeartGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const x = 0;
  const y = 0;
  s.moveTo(x, y + 0.28);
  s.bezierCurveTo(x + 0.1, y + 0.5, x + 0.46, y + 0.46, x + 0.46, y + 0.14);
  s.bezierCurveTo(x + 0.46, y - 0.16, x + 0.14, y - 0.34, x, y - 0.5);
  s.bezierCurveTo(x - 0.14, y - 0.34, x - 0.46, y - 0.16, x - 0.46, y + 0.14);
  s.bezierCurveTo(x - 0.46, y + 0.46, x - 0.1, y + 0.5, x, y + 0.28);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 10 });
  g.center();
  return g;
}

export function makeStarPickupGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? 0.5 : 0.22;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
  g.center();
  return g;
}

/** 地面或飘浮粒子用的圆环几何。 */
export function makeRingGeometry(inner = 0.82, outer = 1.0, segments = 64): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(inner, outer, segments);
  g.rotateX(-Math.PI / 2);
  return g;
}
