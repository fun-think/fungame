import * as THREE from "three";

export type PickupKind = "ammo" | "health";

export interface PickupData {
  id: number;
  kind: PickupKind;
  pos: THREE.Vector3;
}

let nextId = 1;
let items: PickupData[] = [];
const listeners = new Set<() => void>();

export function spawnPickup(kind: PickupKind, pos: THREE.Vector3) {
  items = [...items, { id: nextId, kind, pos: pos.clone() }];
  nextId += 1;
  notify();
}

export function getPickups() {
  return items;
}

export function removePickup(id: number) {
  items = items.filter((item) => item.id !== id);
  notify();
}

export function clearPickups() {
  items = [];
  nextId = 1;
  notify();
}

export function subscribePickups(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify() {
  for (const listener of listeners) listener();
}
