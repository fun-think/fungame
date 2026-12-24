import { asset } from "../asset";
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  DIR_COUNT,
  Unit,
  dirAngle,
  loadAnimAsset,
  type AnimAsset,
} from "../scene/animated";

interface LabModel {
  key: string;
  label: string;
  url: string;
  texture?: string;
  scale: number;
  run: string;
  idle: string;
  /** genuine per-direction run clips, ordered 0..7 (+Z, +Z+X, +X …) */
  run8?: string[];
  forward?: number;
}

const MODELS: LabModel[] = [
  {
    key: "hero",
    label: "主角 · RPG-Character",
    url: asset("/models/anim/hero.glb"),
    texture: asset("/models/anim/hero.png"),
    scale: 0.72,
    idle: "UnarmedIdle",
    run: "UnarmedRunForward",
    run8: [
      "UnarmedRunForward",
      "UnarmedRunForwardRight",
      "UnarmedRunRight",
      "UnarmedRunBackwardRight",
      "UnarmedRunBackward",
      "UnarmedRunBackwardLeft",
      "UnarmedRunLeft",
      "UnarmedRunForwardLeft",
    ],
    // the rig faces -Z after glTF conversion
    forward: Math.PI,
  },
  { key: "skeleton", label: "骷髅 · Skeleton", url: asset("/models/anim/skeleton.glb"), scale: 0.36, idle: "Skeleton_Idle", run: "Skeleton_Running", forward: Math.PI },
  { key: "slime", label: "史莱姆 · Slime", url: asset("/models/anim/slime.glb"), scale: 0.42, idle: "Slime_Idle", run: "Slime_Walk", forward: Math.PI },
  { key: "bat", label: "蝙蝠 · Bat", url: asset("/models/anim/bat.glb"), scale: 0.45, idle: "Bat_Flying", run: "Bat_Flying", forward: Math.PI },
  { key: "dragon", label: "巨龙 · Dragon", url: asset("/models/anim/dragon.glb"), scale: 0.4, idle: "Dragon_Flying", run: "Dragon_Flying", forward: Math.PI },
];

function Stage({
  asset,
  model,
  clip,
  mode,
  paused,
}: {
  asset: AnimAsset;
  model: LabModel;
  clip: string;
  mode: "single" | "dirs";
  paused: boolean;
}) {
  const units = useMemo(() => {
    if (mode === "single") {
      const u = new Unit(asset, asset.clips, { scale: model.scale, forward: model.forward });
      u.play(clip || model.idle, 0);
      return [u];
    }
    const base = asset.clips.find((c) => c.name === model.run);
    const list: Unit[] = [];
    for (let d = 0; d < DIR_COUNT; d++) {
      const u = new Unit(asset, asset.clips, { scale: model.scale * 0.8, forward: model.forward });
      if (model.run8) {
        // gait demo: body stays camera-facing, legs pick the directional clip
        u.facing.rotation.y = -(model.forward ?? 0);
        const action = u.mixer.clipAction(asset.clips.find((c) => c.name === model.run8![d])!);
        action.play();
        action.time = 0.35;
        u.mixer.update(0);
        action.paused = paused;
        u.current = model.run8[d];
      } else {
        // single-gait rigs: the body itself faces the 8 sectors
        u.root.rotation.y = dirAngle(d) - (model.forward ?? 0);
        const action = u.mixer.clipAction(base!);
        action.play();
        action.time = 0.3;
        u.mixer.update(0);
        action.paused = paused;
        u.current = model.run;
      }
      list.push(u);
    }
    return list;
  }, [asset, model, clip, mode, paused]);

  useEffect(() => {
    return () => {
      units.forEach((u) => u.dispose());
    };
  }, [units]);

  useFrame((_, dt) => {
    if (paused) return;
    for (const u of units) u.update(Math.min(dt, 0.05));
  });

  return (
    <group>
      {units.map((u, i) => {
        const x = mode === "dirs" ? (i - 3.5) * 1.85 : 0;
        const a = dirAngle(i);
        return (
          <group key={i} position={[x, 0, 0]}>
            <primitive object={u.root} />
            {mode === "dirs" && (
              <group rotation={[0, a, 0]}>
                <mesh position={[0, 0.03, 0.78]}>
                  <boxGeometry args={[0.05, 0.02, 0.42]} />
                  <meshBasicMaterial color="#3fe9ff" />
                </mesh>
                <mesh position={[0, 0.03, 1.06]} rotation={[Math.PI / 2, 0, 0]}>
                  <coneGeometry args={[0.1, 0.24, 4]} />
                  <meshBasicMaterial color="#ff3ea5" />
                </mesh>
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}

export function Lab() {
  const [assets, setAssets] = useState<Record<string, AnimAsset>>({});
  const [modelKey, setModelKey] = useState("hero");
  const [clip, setClip] = useState("UnarmedIdle");
  const [mode, setMode] = useState<"single" | "dirs">("single");
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    Promise.all(
      MODELS.map(async (m) => {
        const asset = await loadAnimAsset(m.url, m.key);
        if (m.texture) {
          const tex = await new THREE.TextureLoader().loadAsync(m.texture);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.magFilter = THREE.NearestFilter;
          tex.minFilter = THREE.NearestFilter;
          tex.flipY = false;
          asset.scene.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh) return;
            const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
            mat.map = tex;
            mat.needsUpdate = true;
            mesh.material = mat;
          });
        }
        return [m.key, asset] as const;
      }),
    )
      .then((entries) => setAssets(Object.fromEntries(entries)))
      .catch((err) => setError(String(err)));
  }, []);

  const model = MODELS.find((m) => m.key === modelKey)!;
  const asset = assets[modelKey];
  const clips = asset ? asset.clips.map((c) => c.name) : [];

  return (
    <div className="lab">
      <div className="lab-canvas">
        {asset && (
          <Canvas camera={{ position: [0, 2.8, 10], fov: 40 }} dpr={[1, 2]}>
            <color attach="background" args={["#0a0f1c"]} />
            <ambientLight intensity={0.6} />
            <hemisphereLight args={["#6ea8ff", "#0a0c14", 0.8]} />
            <directionalLight position={[4, 8, 5]} intensity={2.2} color="#ffffff" />
            <directionalLight position={[-5, 4, -3]} intensity={1.0} color="#7a9bff" />
            <gridHelper args={[24, 24, "#1c3550", "#122033"]} />
            <axesHelper args={[2]} />
            <Stage asset={asset} model={model} clip={clip} mode={mode} paused={paused} />
          </Canvas>
        )}
      </div>

      <div className="lab-ui">
        <div className="lab-title">ANIMATION LAB</div>
        <div className="lab-row">
          {MODELS.map((m) => (
            <button
              key={m.key}
              className={m.key === modelKey ? "lab-btn on" : "lab-btn"}
              onClick={() => {
                setModelKey(m.key);
                setClip(m.key === modelKey ? clip : m.idle);
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="lab-row">
          <button className={mode === "single" ? "lab-btn on" : "lab-btn"} onClick={() => setMode("single")}>
            单动作
          </button>
          <button className={mode === "dirs" ? "lab-btn on" : "lab-btn"} onClick={() => setMode("dirs")}>
            8 方向
          </button>
          <button className="lab-btn" onClick={() => setPaused((p) => !p)}>
            {paused ? "播放" : "暂停"}
          </button>
          {asset && (
            <span className="lab-meta">
              {asset.clips.length} clips · height {asset.height.toFixed(2)} · foot {asset.footY.toFixed(2)}
            </span>
          )}
        </div>
        {mode === "single" && (
          <div className="lab-clips">
            {clips.map((name) => (
              <button
                key={name}
                className={name === clip ? "lab-chip on" : "lab-chip"}
                onClick={() => setClip(name)}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        {error && <div className="lab-error">{error}</div>}
      </div>
    </div>
  );
}
