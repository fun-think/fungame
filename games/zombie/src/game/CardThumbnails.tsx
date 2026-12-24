import { useEffect } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { CARD_ORDER, CARDS } from "./config";
import { normalizeModel } from "./Model";
import { useCardArt } from "./cardArt";

const THUMB_SIZE = 224;

/**
 * 把一个模型渲成透明底缩略图。
 *
 * 用一个一次性的 WebGLRenderer + toDataURL 就够了：卡片是静态的，
 * 不需要每帧重绘，也就不必把它塞进主场景。渲完立刻丢掉上下文。
 */
function renderThumb(gltfScene: THREE.Object3D, renderer: THREE.WebGLRenderer, rotationY: number) {
  const object = normalizeModel(gltfScene, 1);
  // 绕自身竖直轴转用一层 holder：normalizeModel 把模型「底边中心」对到了父节点原点，
  // 直接转 object 会绕偏心的几何原点甩出去。
  const holder = new THREE.Group();
  holder.rotation.y = rotationY;
  holder.add(object);
  holder.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(holder);
  const sphere = box.getBoundingSphere(new THREE.Sphere());

  const scene = new THREE.Scene();
  scene.add(holder);
  scene.add(new THREE.AmbientLight(0xffffff, 2.9));
  const key = new THREE.DirectionalLight(0xfff6dc, 3.1);
  key.position.set(-2.5, 5.5, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xcfe4ff, 1.9);
  rim.position.set(3.5, 1.5, -3.5);
  scene.add(rim);

  // 按包围球自动取景，高的植物和扁的炮塔在卡里看起来大小一致。
  // 0.9 是往里收一点：包围球对"扁而宽"的模型偏保守，照 1.0 取景会显得小。
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 200);
  const distance = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(15))) * 0.9;
  camera.position
    .copy(sphere.center)
    .addScaledVector(new THREE.Vector3(0, 0.45, 1).normalize(), distance);
  camera.lookAt(sphere.center);

  renderer.render(scene, camera);
  return renderer.domElement.toDataURL("image/png");
}

export function CardThumbnails() {
  const gltfs = useGLTF(CARD_ORDER.map((id) => CARDS[id].model));
  const setArt = useCardArt((state) => state.setArt);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
        premultipliedAlpha: false,
      });
      renderer.setSize(THUMB_SIZE, THUMB_SIZE, false);
      renderer.setClearAlpha(0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      try {
        CARD_ORDER.forEach((id, index) => {
          const gltf = gltfs[index];
          if (!gltf) return;
          try {
            // 炮塔在场上朝右（+X），缩略图跟着转，否则枪口正对镜头只剩一个黑团
            const rotationY = CARDS[id].role === "turret" ? Math.PI / 2 : 0;
            setArt(id, renderThumb(gltf.scene, renderer, rotationY));
          } catch {
            // 缩略图只是装饰，单个失败就让它退回纯文字卡片
          }
        });
      } finally {
        renderer.dispose();
        renderer.forceContextLoss();
      }
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [gltfs, setArt]);

  return null;
}
