import * as THREE from "three";

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("当前环境不支持 Canvas 2D");
  }
  return { canvas, context };
}

function toTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 4;
  return texture;
}

// 跑道地面：深色沥青 + 细碎颗粒
export function makeAsphaltTexture() {
  const { canvas, context } = makeCanvas(256, 256);
  context.fillStyle = "#0b111d";
  context.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1800; i += 1) {
    const shade = 18 + Math.random() * 34;
    context.fillStyle = `rgba(${shade}, ${shade + 6}, ${shade + 16}, ${0.35 + Math.random() * 0.4})`;
    context.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  return toTexture(canvas, 4, 24);
}

// 建筑立面：随机点亮的窗户
export function makeWindowTexture() {
  const { canvas, context } = makeCanvas(128, 256);
  context.fillStyle = "#0a0f1c";
  context.fillRect(0, 0, 128, 256);

  const colors = ["#59f7ff", "#ff5bd1", "#ffd166", "#7c8dff"];
  for (let row = 0; row < 16; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const lit = Math.random() < 0.45;
      context.fillStyle = lit ? colors[Math.floor(Math.random() * colors.length)] : "#121a2b";
      context.globalAlpha = lit ? 0.75 + Math.random() * 0.25 : 0.9;
      context.fillRect(4 + col * 16, 6 + row * 15, 9, 8);
    }
  }
  context.globalAlpha = 1;

  return toTexture(canvas);
}

// 列车车身：车窗与灯带
export function makeTrainTexture() {
  const { canvas, context } = makeCanvas(256, 128);
  context.fillStyle = "#111b30";
  context.fillRect(0, 0, 256, 128);

  context.fillStyle = "#31f6ff";
  context.fillRect(0, 6, 256, 5);

  for (let i = 0; i < 5; i += 1) {
    context.fillStyle = "rgba(90, 240, 255, 0.9)";
    context.fillRect(14 + i * 48, 32, 36, 38);
    context.fillStyle = "#08111f";
    context.fillRect(18 + i * 48, 36, 28, 30);
  }

  context.fillStyle = "#ff3ea5";
  context.fillRect(0, 106, 256, 6);

  return toTexture(canvas);
}

// 警示斜纹，用于路障与横杆
export function makeHazardTexture(base: string, accent: string) {
  const { canvas, context } = makeCanvas(64, 64);
  context.fillStyle = base;
  context.fillRect(0, 0, 64, 64);

  context.strokeStyle = accent;
  context.lineWidth = 12;
  for (let i = -64; i < 128; i += 32) {
    context.beginPath();
    context.moveTo(i, 0);
    context.lineTo(i + 64, 64);
    context.stroke();
  }

  return toTexture(canvas);
}
