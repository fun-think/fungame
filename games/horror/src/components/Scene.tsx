import * as THREE from "three";
import {
  Bloom,
  ChromaticAberration,
  EffectComposer,
  Noise,
  Vignette,
} from "@react-three/postprocessing";
import Ghost from "./Ghost";
import Level from "./Level";
import Pickups from "./Pickups";
import Player from "./Player";

const ABERRATION = new THREE.Vector2(0.00055, 0.00085);

export default function Scene() {
  return (
    <>
      <color attach="background" args={["#030507"]} />
      <fogExp2 attach="fog" args={["#04070b", 0.062]} />
      <ambientLight intensity={0.07} color="#4a5b68" />
      <hemisphereLight args={["#223039", "#020202", 0.16]} />
      <Level />
      <Pickups />
      <Ghost />
      <Player />
      <EffectComposer multisampling={0}>
        <Bloom
          intensity={0.72}
          luminanceThreshold={0.55}
          luminanceSmoothing={0.25}
          mipmapBlur
        />
        <ChromaticAberration offset={ABERRATION} />
        <Vignette offset={0.3} darkness={0.92} />
        <Noise opacity={0.055} premultiply />
      </EffectComposer>
    </>
  );
}
