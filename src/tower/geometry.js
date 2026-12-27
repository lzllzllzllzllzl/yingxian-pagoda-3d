// 八角几何工具：平面八角坐标、腰檐/攒尖屋面、八角台板与环板
import * as THREE from 'three';

// 八角柱位方位角：自 +Z（南）向 +X（东）计量，使每面正对南/东南/东……
export const VERTEX_ANGLES = Array.from({ length: 8 }, (_, k) => Math.PI / 8 + (k * Math.PI) / 4);
export const APOTHEM = Math.cos(Math.PI / 8);          // 内距 / 外接半径
export const SIDE_RATIO = 2 * Math.sin(Math.PI / 8);   // 边长 / 外接半径
export const SIDE_NAMES = ['东南', '东', '东北', '北', '西北', '西', '西南', '南'];

export function sideAngle(k) {
  return ((k + 1) * Math.PI) / 4; // 第 k 面中点方位角
}

export function octVertex(r, k) {
  const a = VERTEX_ANGLES[k % 8];
  return new THREE.Vector3(r * Math.sin(a), 0, r * Math.cos(a));
}

// 第 k 面（顶点 k → k+1）上参数 u 处的点，所在八边形外接半径为 r
export function octSidePoint(r, k, u) {
  const a0 = VERTEX_ANGLES[k % 8];
  const a1 = VERTEX_ANGLES[(k + 1) % 8];
  const x0 = r * Math.sin(a0), z0 = r * Math.cos(a0);
  const x1 = r * Math.sin(a1), z1 = r * Math.cos(a1);
  return new THREE.Vector3(x0 + (x1 - x0) * u, 0, z0 + (z1 - z0) * u);
}

/**
 * 屋面参数：R = { rOut, rIn, yOut, yIn, lift, p, cornerFlare }
 *  - rOut/yOut：檐口外沿（v = 0）；rIn/yIn：内侧上沿（v = 1）
 *  - lift：翼角起翘高度；p：举折曲线指数（>1 呈凹曲面）；cornerFlare：翼角外伸比例
 */
export function octRoofPoint(R, k, u, v) {
  const w = Math.pow(Math.abs(2 * u - 1), 2.4);          // 翼角权重：角部 1，面中 0
  const r = R.rOut + (R.rIn - R.rOut) * v;
  const pt = octSidePoint(r, k, u);
  const flare = 1 + (R.cornerFlare ?? 0.03) * w * Math.max(0, 1 - v);
  const y = R.yOut + (R.yIn - R.yOut) * Math.pow(Math.max(v, 0), R.p ?? 1.6)
          + (R.lift ?? 0.55) * w * Math.pow(Math.max(0, 1 - v), 2);
  return new THREE.Vector3(pt.x * flare, y, pt.z * flare);
}

/**
 * 八角屋面几何：上表面 + 下表面（厚 thickness）+ 檐口封边
 */
export function octRoofGeometry(R, { thickness = 0.35, uSeg = 8, vSeg = 10 } = {}) {
  const pos = [], uv = [], idx = [];
  const rows = vSeg + 1, cols = uSeg + 1;
  const slopeLen = Math.hypot(R.rOut - R.rIn, R.yIn - R.yOut);
  const sideLen = SIDE_RATIO * R.rOut;
  const per = rows * cols;

  const pushSurf = (dy) => {
    for (let k = 0; k < 8; k++) {
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const u = i / uSeg, v = j / vSeg;
          const p = octRoofPoint(R, k, u, v);
          pos.push(p.x, p.y + dy, p.z);
          uv.push((u * sideLen) / 1.6, (v * slopeLen) / 1.6);
        }
      }
    }
  };
  pushSurf(0);
  const topCount = pos.length / 3;
  pushSurf(-thickness);

  for (let layer = 0; layer < 2; layer++) {
    const base = layer * topCount;
    for (let k = 0; k < 8; k++) {
      for (let j = 0; j < vSeg; j++) {
        for (let i = 0; i < uSeg; i++) {
          const a = base + k * per + j * cols + i;
          const b = a + 1, c = a + cols, d = c + 1;
          if (layer === 0) idx.push(a, b, c, b, d, c);   // 上表面法线朝上
          else idx.push(a, c, b, b, c, d);               // 下表面反向
        }
      }
    }
  }
  // 檐口封边（复用檐口一行顶点，朝外）
  for (let k = 0; k < 8; k++) {
    for (let i = 0; i < uSeg; i++) {
      const a = k * per + i, b = a + 1;
      const a2 = a + topCount, b2 = b + topCount;
      idx.push(a, b2, b, a, a2, b2);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * 八角台板（可带八角孔 → 环板）。生成后位于 XZ 平面，厚度自 y=0 向上。
 */
export function octPlateGeometry(r, thickness, rHole = 0, rotate = Math.PI / 8) {
  const makePath = (radius, cls) => {
    const path = new cls();
    for (let k = 0; k < 8; k++) {
      const a = rotate + (k * Math.PI) / 4;
      const x = radius * Math.cos(a), y = radius * Math.sin(a);
      if (k === 0) path.moveTo(x, y); else path.lineTo(x, y);
    }
    path.closePath();
    return path;
  };
  const shape = makePath(r, THREE.Shape);
  if (rHole > 0) shape.holes.push(makePath(rHole, THREE.Path));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  // 形状坐标 (x, y) → 世界 (x, -y→z 镜像)，顶点方位角仍落在 VERTEX_ANGLES 上
  g.rotateX(-Math.PI / 2);
  return g;
}
