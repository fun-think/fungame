import * as THREE from "three";

/** 蛇头整体尺寸(世界单位):扁、前窄后宽,像真蛇的头部 */
export const HEAD_LEN = 1.3;
export const HEAD_W = 0.92;
export const HEAD_H = 0.6;

/**
 * 蛇头几何:拿一个球体做变形 —— 整体压扁成横向椭圆,
 * 前半截横向和竖直都收窄,收出钝圆的吻部,于是看起来就是一条蛇的头。
 */
export function createHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 64, 40);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const front = Math.max(0, v.z); // 0 在中间,1 在最前端

    // 越靠前越窄:俯视是楔形,侧面下颌也收一点
    const taperX = 1 - 0.44 * Math.pow(front, 1.4);
    const taperY = 1 - 0.3 * Math.pow(front, 1.6);

    v.x *= (HEAD_W / 2) * taperX;
    v.y *= (HEAD_H / 2) * taperY;
    v.z *= HEAD_LEN / 2;

    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  geo.computeBoundingBox();
  // 底面贴到 y=0
  geo.translate(0, -(geo.boundingBox?.min.y ?? 0), 0);
  geo.computeBoundingBox();
  return geo;
}
