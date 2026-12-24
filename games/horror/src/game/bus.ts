import * as THREE from "three";

// 跨组件的轻量共享数据，避免每帧写 store 触发 React 重渲染。
export const bus = {
  playerPos: new THREE.Vector3(0, 0, 11.6),
  sprinting: false,
  flashlightOn: true,
};
