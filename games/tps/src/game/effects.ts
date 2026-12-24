import * as THREE from "three";

export type EffectKind = "impact" | "death" | "muzzle" | "explosion";

export interface EffectData {
  id: number;
  kind: EffectKind;
  from: [number, number, number];
  to: [number, number, number];
  color: string;
  life: number;
}

let nextId = 1;
let effects: EffectData[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function spawnEffect(
  kind: EffectKind,
  from: THREE.Vector3,
  to: THREE.Vector3,
  color: string,
  life: number,
) {
  effects = [
    ...effects,
    {
      id: nextId++,
      kind,
      from: [from.x, from.y, from.z],
      to: [to.x, to.y, to.z],
      color,
      life,
    },
  ];
  emit();
}

export function removeEffect(id: number) {
  const next = effects.filter((effect) => effect.id !== id);
  if (next.length !== effects.length) {
    effects = next;
    emit();
  }
}

export function getEffects() {
  return effects;
}

export function clearEffects() {
  if (effects.length === 0) return;
  effects = [];
  emit();
}

export function subscribeEffects(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
