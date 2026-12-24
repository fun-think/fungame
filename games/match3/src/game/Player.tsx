import { useEffect, type RefObject } from "react";
import { Ecctrl, type EcctrlHandle } from "ecctrl";

interface PlayerProps {
  handleRef: RefObject<EcctrlHandle | null>;
}

const MOVE_KEYS = {
  forward: ["KeyW", "ArrowUp"],
  backward: ["KeyS", "ArrowDown"],
  leftward: ["KeyA", "ArrowLeft"],
  rightward: ["KeyD", "ArrowRight"],
} as const;

export function Player({ handleRef }: PlayerProps) {
  useEffect(() => {
    const pressed = new Set<string>();
    const has = (keys: readonly string[]) => keys.some((key) => pressed.has(key));

    const sync = () => {
      handleRef.current?.setMovement({
        forward: has(MOVE_KEYS.forward),
        backward: has(MOVE_KEYS.backward),
        leftward: has(MOVE_KEYS.leftward),
        rightward: has(MOVE_KEYS.rightward),
        run: pressed.has("ShiftLeft") || pressed.has("ShiftRight"),
        jump: pressed.has("Space"),
      });
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space") event.preventDefault();
      if (pressed.has(event.code)) return;
      pressed.add(event.code);
      sync();
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (!pressed.delete(event.code)) return;
      sync();
    };

    const onBlur = () => {
      pressed.clear();
      sync();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [handleRef]);

  return (
    <Ecctrl
      ref={handleRef}
      position={[0, 1.2, 6.5]}
      capsuleHalfHeight={0.45}
      capsuleRadius={0.35}
      maxWalkVel={3.5}
      maxRunVel={6}
      jumpVel={5}
    >
      <mesh castShadow>
        <capsuleGeometry args={[0.35, 0.9, 8, 16]} />
        <meshStandardMaterial color="#54a0ff" roughness={0.4} metalness={0.2} />
      </mesh>
    </Ecctrl>
  );
}
