// 应县木塔塔身建模（1 unit = 1 m，真实比例）
// 全部尺寸由 SPEC 尺寸表驱动；铺作由 dougong.js 参数化生成
import * as THREE from 'three';
import { buildDougong } from './dougong.js';
import {
  octRoofGeometry, octRoofPoint, octPlateGeometry,
  octVertex, octSidePoint, sideAngle, APOTHEM, SIDE_RATIO, SIDE_NAMES,
} from './geometry.js';
import { fmt } from './cailfen.js';

const DEG = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const TILT = 0.7 * DEG;      // 侧脚
const DOWN = (dy) => new THREE.Vector3(0, -dy, 0);

export const CN = ['', '一', '二', '三', '四', '五'];
export const CATEGORY_ORDER = ['台基', '柱', '铺作', '梁枋', '平坐', '屋面', '门窗', '塔刹'];
export const STEP = { base: 0, column: 1, dougong: 2, beam: 3, roof: 4, door: 5, steeple: 6 };

export const COLOR = {
  dou: 0x8f6b47, gong: 0xa9855c, ang: 0x9a7549,
  wood: 0xa47c52, woodDark: 0x8b6541, beam: 0x9d7650, rafter: 0x8f6a45,
  brace: 0x8a6542, stone: 0xbdb6a8, floor: 0x9a7450, rail: 0x8b6440,
};
export const PAINT = { dou: 0xa8412d, gong: 0x5f7f68, ang: 0xa8412d, beam: 0x9b4a34 };

const TEXT = {
  base: {
    desc: '台基石砌，高约 4 m：下层方形，上层改为八角形，四面设阶。台基之上立全塔柱网，是木塔得以"站得稳"的第一道保障。',
    source: '台基高度依公开资料，平面尺寸为示意值。',
  },
  column: {
    desc: '柱身略有收分，柱脚微向内倾，谓之"侧脚"，使柱网在地震中越晃越紧。全塔柱网分内槽、外槽两圈，底层另加一圈副阶檐柱，形成"筒中套筒"的格局。',
    source: '柱径、柱高依陈明达《应县木塔》测绘数据折算，取整为示意值。',
  },
  dougong: {
    desc: '铺作即斗拱：栌斗坐于柱头，华栱逐跳外伸，下昂斜置以压低檐口，令栱、散斗层层承托，把出挑的屋檐荷载一级级传回柱头。应县木塔共用斗拱约 54 种，被誉为"斗拱博物馆"。点击"分解此铺作"可逐件拆开。',
    source: '形制与尺寸依《营造法式》材分制推算：1 材 = 15 分°，足材 = 21 分°，跳距 30 分°。',
  },
  beam: {
    desc: '柱间施阑额、普拍枋联缀柱网；内外柱间以乳栿相连；柱头之上以柱头枋、挑檐枋把各朵铺作串成整体。',
    source: '构件名称依《营造法式》，断面尺寸为示意值。',
  },
  brace: {
    desc: '暗层内立柱间加设交叉斜撑，把内外柱网箍成一个刚性"结构层"。明层柔、暗层刚，刚柔相济——这是木塔历经四十余次地震而不倒的关键，称为"叉柱造"。',
    source: '暗层做法依陈明达《应县木塔》及结构分析文献。',
  },
  pingzuo: {
    desc: '平坐即各层外挑的木构平台，周以栏杆，可凭栏远眺。平坐之下是暗层，之上铺楼面，构成明层。',
    source: '尺寸为示意值。',
  },
  roof: {
    desc: '八角腰檐，翼角起翘，椽上铺望板、苫背、瓦瓦。各层腰檐与平坐栏杆相间，形成"明五暗四"的重檐轮廓。',
    source: '举折、出檐为示意值。',
  },
  door: {
    desc: '各层外槽柱间装格扇门，格心作步步锦。一层塔身外周砌筑厚约 2.6 m 的土坯墙，底层因此格外稳固。',
    source: '墙体厚度见陈明达《应县木塔》。',
  },
  steeple: {
    desc: '五层顶作八角攒尖，上立铁刹。刹由刹座、覆钵、刹杆、相轮、宝盖、仰月、宝珠组成，通高约 10 m，兼作避雷之用。',
    source: '塔刹高度依公开资料，形制为示意。',
  },
};

// ---------- 单位几何体摆放工具（返回绝对坐标位姿矩阵） ----------
const boxAt = (w, h, d, x, y, z, ry = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(w, h, d));

const beam = (p0, p1, w, h) => {
  const d = new THREE.Vector3().subVectors(p1, p0);
  const len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(Z_AXIS, d.normalize());
  return new THREE.Matrix4().compose(
    new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5), q, new THREE.Vector3(w, h, len)
  );
};

// 柱：底在 (x, y0, z)，略向中心倾
const column = (x, z, y0, h, d) => {
  const a = Math.atan2(x, z);
  const q = new THREE.Quaternion().setFromAxisAngle(UP, a)
    .multiply(new THREE.Quaternion().setFromAxisAngle(X_AXIS, -TILT));
  return new THREE.Matrix4()
    .compose(new THREE.Vector3(x, y0, z), q, new THREE.Vector3(d, h, d))
    .multiply(new THREE.Matrix4().makeTranslation(0, 0.5, 0));
};

const radial = (x, z, k = 1) => {
  const l = Math.hypot(x, z) || 1;
  return new THREE.Vector3((x / l) * k, 0, (z / l) * k);
};
const yawQ = (a) => new THREE.Quaternion().setFromAxisAngle(UP, a);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lathe = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

// ---------- 尺寸表 ----------
export const SPEC = {
  base: { square: 42, lowerH: 3.0, upperR: 20.6, upperH: 1.0, stairW: 6.0 },
  stories: [
    { i: 1, y0: 4.0, colH: 7.6, rBody: 15.6, rInner: 8.4, colD: 0.62, fen: 0.0168, dg: { hua: 2, ang: 2 }, overhang: 2.0,
      fu: { colH: 4.8, r: 17.6, colD: 0.56, fen: 0.0168, dg: { hua: 1, ang: 1 }, overhang: 2.3, rise: 1.2 },
      wall: { t: 2.6, top: 11.3, door: { w: 3.4, h: 5.6 } } },
    { i: 2, y0: 17.2, colH: 6.2, rBody: 14.9, rInner: 8.0, colD: 0.50, fen: 0.015, dg: { hua: 1, ang: 1 }, overhang: 2.1 },
    { i: 3, y0: 27.4, colH: 5.6, rBody: 14.2, rInner: 7.7, colD: 0.50, fen: 0.015, dg: { hua: 1, ang: 1 }, overhang: 2.0 },
    { i: 4, y0: 36.7, colH: 5.3, rBody: 13.6, rInner: 7.4, colD: 0.48, fen: 0.014, dg: { hua: 1, ang: 0 }, overhang: 2.0 },
    { i: 5, y0: 45.4, colH: 5.4, rBody: 13.0, rInner: 7.1, colD: 0.48, fen: 0.014, dg: { hua: 1, ang: 0 }, overhang: 2.0, top: true },
  ],
};

function layout(S) {
  return S.stories.map((st, idx) => {
    const next = S.stories[idx + 1] || null;
    const colTop = st.y0 + 0.2 + st.colH;
    const dgBase = colTop + 0.17;
    const dg = buildDougong({ fen: st.fen, ...st.dg });
    const fangH = 15 * st.fen;
    const yOut = dgBase + dg.eaveY + fangH + 0.06;
    const rOut = st.rBody + dg.tiaoZ + st.overhang;
    const rIn = next ? next.rBody - 0.45 : 0.9;
    const yIn = next ? next.y0 - 0.4 - 0.12 : yOut + 6.6;
    let fu = null;
    if (st.fu) {
      const f = st.fu;
      const fColTop = st.y0 + 0.2 + f.colH;
      const fDgBase = fColTop + 0.17;
      const fDg = buildDougong({ fen: f.fen, ...f.dg });
      const fFangH = 15 * f.fen;
      const fyOut = fDgBase + fDg.eaveY + fFangH + 0.06;
      fu = { ...f, colTop: fColTop, dgBase: fDgBase, dg: fDg, fangH: fFangH,
        rOut: f.r + fDg.tiaoZ + f.overhang, yOut: fyOut, rIn: 17.0, yIn: fyOut + f.rise };
    }
    return { ...st, next, colTop, dgBase, dg, fangH, rOut, yOut, rIn, yIn, fu,
      anTop: next ? next.y0 - 0.4 : null,
      anBottom: dgBase + dg.fangY + fangH };
  });
}

// ---------- 建塔 ----------
export function buildTower(model, mats) {
  const labels = [];
  const ord = {};
  const nextOrder = (step) => (ord[step] = (ord[step] ?? -1) + 1);

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(0.47, 0.5, 1, 16);
  // 格扇：单位盒的 ±X 大面沿 z 向重复 7 次贴图
  const latticeBox = (() => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    const uv = g.attributes.uv;
    for (let f = 0; f < 2; f++) for (let i = 0; i < 4; i++) uv.setX(f * 4 + i, uv.getX(f * 4 + i) * 7);
    return g;
  })();

  model.batch('wood', unitBox, mats.shared.wood);
  model.batch('woodCyl', unitCyl, mats.shared.wood);
  model.batch('stone', unitBox, mats.shared.stone);
  model.batch('stoneCyl', unitCyl, mats.shared.stone);
  model.batch('wall', unitBox, mats.shared.wall);
  model.batch('lattice', latticeBox, mats.shared.lattice);

  const L = layout(SPEC);
  const S = SPEC;

  // ===== 台基 =====
  {
    const B = S.base;
    const c = model.component({
      id: 'base', name: '台基', category: '台基', story: 0, step: STEP.base, order: nextOrder(STEP.base),
      anchor: V(0, 0, 0), facts: { 形制: '下方案形 · 上层八角', 高: `${fmt(B.lowerH + B.upperH, 1)} m`, 边长: `${B.square} m`, 材质: '条石砌筑' },
      ...TEXT.base,
    });
    model.slot(c, 'stone', boxAt(B.square, B.lowerH, B.square, 0, B.lowerH / 2, 0), { color: COLOR.stone, part: '方形台明' });
    const upper = new THREE.Mesh(octPlateGeometry(B.upperR, B.upperH).translate(0, B.lowerH, 0), mats.unique('stone'));
    upper.castShadow = upper.receiveShadow = true;
    upper.name = '八角台面';
    model.mesh(c, upper);
    labels.push({ text: '台基', comp: 'base', local: V(B.square / 2 + 1.6, 1.6, 0) });

    const st = model.component({
      id: 'stairs', name: '台阶', category: '台基', story: 0, step: STEP.base, order: nextOrder(STEP.base),
      anchor: V(0, 0, 0), facts: { 位置: '南 · 北 · 东 · 西 四面', 踏步: '下 8 级 / 上 3 级', 宽: `${fmt(B.stairW, 1)} m` },
      desc: '四面设阶，下段为方形台明的踏跺，上段登上八角台面。',
      source: TEXT.base.source,
    });
    const apothem = B.upperR * APOTHEM;
    for (const a of [0, 90, 180, 270]) {
      const rad = a * DEG, sa = Math.sin(rad), ca = Math.cos(rad);
      for (let i = 0; i < 8; i++) {
        const h = (i + 1) * (B.lowerH / 8);
        const d = B.square / 2 + (7 - i) * 0.5 + 0.25;
        model.slot(st, 'stone', boxAt(B.stairW, h, 0.5, sa * d, h / 2, ca * d, rad), { color: COLOR.stone });
      }
      for (let j = 0; j < 3; j++) {
        const h = ((j + 1) / 3) * B.upperH;
        const d = apothem + (2 - j) * 0.45 + 0.225;
        model.slot(st, 'stone', boxAt(4, h, 0.45, sa * d, B.lowerH + h / 2, ca * d, rad), { color: COLOR.stone });
      }
    }
  }

  // ===== 各层 =====
  L.forEach((st) => {
    const i = st.i;
    const cn = CN[i];
    const rings = [];
    if (st.fu) rings.push({ key: 'fu', name: '副阶', r: st.fu.r, colH: st.fu.colH, colD: st.fu.colD, colTop: st.fu.colTop, dgBase: st.fu.dgBase, dg: st.fu.dg, fangH: st.fu.fangH, fen: st.fu.fen, ex: 7, sign: 1, bujian: true, colName: '副阶檐柱' });
    rings.push({ key: 'body', name: '外槽', r: st.rBody, colH: st.colH, colD: st.colD, colTop: st.colTop, dgBase: st.dgBase, dg: st.dg, fangH: st.fangH, fen: st.fen, ex: 3.5, sign: 1, bujian: true, colName: '外槽柱' });
    rings.push({ key: 'inner', name: '内槽', r: st.rInner, colH: st.colH, colD: st.colD, colTop: st.colTop, dgBase: st.dgBase, dg: st.dg, fangH: st.fangH, fen: st.fen, ex: -3.5, sign: -1, bujian: false, colName: '内槽柱' });

    for (const rg of rings) {
      // --- 柱 ---
      for (let k = 0; k < 8; k++) {
        const v = octVertex(rg.r, k);
        const c = model.component({
          id: `col-${i}-${rg.key}-${k}`, name: `${cn}层${rg.colName}（第 ${k + 1} 号）`, category: '柱', story: i,
          step: STEP.column, order: nextOrder(STEP.column), anchor: V(v.x, st.y0 + 0.2, v.z),
          explodeOffset: radial(v.x, v.z, rg.ex),
          facts: { 柱径: `${fmt(rg.colD * 100, 0)} cm`, 柱高: `${fmt(rg.colH, 1)} m`, 所在圈: `${rg.name}柱网`, 侧脚: '约 0.7%', 榫卯: '柱身凿卯口承阑额（燕尾榫）' },
          ...TEXT.column,
        });
        model.slot(c, 'stoneCyl', boxAt(rg.colD * 1.8, 0.22, rg.colD * 1.8, v.x, st.y0 + 0.11, v.z), { color: COLOR.stone, part: '柱础' });
        model.slot(c, 'woodCyl', column(v.x, v.z, st.y0 + 0.2, rg.colH, rg.colD), { color: COLOR.wood, part: '柱身' });
      }

      // --- 铺作：柱头 8 朵 + 补间 8 朵 ---
      const dgFrame = [];
      for (let k = 0; k < 8; k++) {
        const v = octVertex(rg.r, k);
        dgFrame.push({ at: v, a: Math.atan2(v.x, v.z), k, bujian: false });
      }
      if (rg.bujian) for (let k = 0; k < 8; k++) dgFrame.push({ at: octSidePoint(rg.r, k, 0.5), a: sideAngle(k), k, bujian: true });
      for (const f of dgFrame) {
        const dg = rg.dg;
        const where = f.bujian ? `${SIDE_NAMES[f.k]}面补间` : `第 ${f.k + 1} 号柱头`;
        const c = model.component({
          id: `dg-${i}-${rg.key}-${f.bujian ? 'b' : ''}${f.k}`, name: `${cn}层${rg.name}铺作（${where}）`, category: '铺作', story: i,
          step: STEP.dougong, order: nextOrder(STEP.dougong), anchor: V(f.at.x, rg.dgBase, f.at.z), quaternion: yawQ(f.a),
          explodeOffset: radial(f.at.x, f.at.z, 3 * rg.sign).setY(3.5), painted: true,
          facts: { 形制: `${dg.name}${dg.ang ? ' · 下昂' : ''}`, 材等: `${dg.grade}（材高 ${fmt(dg.fen * 1500, 0)} mm）`, 出跳: `${dg.jumps} 跳 · 跳距 ${fmt(30 * dg.fen)} m`, 构件数: `${dg.parts.length} 件`, 榫卯: '十字卡口榫 · 暗销 · 斗耳卡栱' },
          ...TEXT.dougong,
        });
        const frame = new THREE.Matrix4().compose(c.anchor, c.quaternion, V(1, 1, 1));
        for (const p of dg.parts) {
          const local = new THREE.Matrix4().compose(V(...p.pos), new THREE.Quaternion().setFromAxisAngle(X_AXIS, p.rx || 0), V(...p.size));
          model.slot(c, 'wood', frame.clone().multiply(local), { color: COLOR[p.tone], paint: PAINT[p.tone], part: p.name });
        }
      }

      // --- 阑额 / 普拍枋 ---
      for (let k = 0; k < 8; k++) {
        const v0 = octVertex(rg.r, k), v1 = octVertex(rg.r, k + 1);
        const m = octSidePoint(rg.r, k, 0.5);
        const c = model.component({
          id: `le-${i}-${rg.key}-${k}`, name: `${cn}层${rg.name}阑额 · 普拍枋（${SIDE_NAMES[k]}面）`, category: '梁枋', story: i,
          step: STEP.beam, order: nextOrder(STEP.beam), anchor: V(m.x, rg.colTop - 0.27, m.z),
          explodeOffset: radial(m.x, m.z, 2 * rg.sign).setY(1.5), painted: true,
          facts: { 阑额: `高 0.42 m · 厚 0.28 m`, 普拍枋: `高 0.16 m · 厚 0.32 m`, 位置: `${rg.name}柱网 · ${SIDE_NAMES[k]}面`, 榫卯: '燕尾榫入柱卯口' },
          ...TEXT.beam,
        });
        model.slot(c, 'wood', beam(V(v0.x, rg.colTop - 0.27, v0.z), V(v1.x, rg.colTop - 0.27, v1.z), 0.28, 0.42), { color: COLOR.beam, paint: PAINT.beam, part: '阑额' });
        model.slot(c, 'wood', beam(V(v0.x, rg.colTop + 0.08, v0.z), V(v1.x, rg.colTop + 0.08, v1.z), 0.32, 0.16), { color: COLOR.beam, paint: PAINT.beam, part: '普拍枋' });
      }

      // --- 柱头枋 / 挑檐枋 ---
      for (let k = 0; k < 8; k++) {
        const dg = rg.dg;
        const rT = rg.r + dg.tiaoZ;
        const a0 = octVertex(rg.r, k), a1 = octVertex(rg.r, k + 1);
        const b0 = octVertex(rT, k), b1 = octVertex(rT, k + 1);
        const m = octSidePoint(rg.r, k, 0.5);
        const yZ = rg.dgBase + dg.fangY + rg.fangH / 2;
        const yT = rg.dgBase + dg.eaveY + rg.fangH / 2;
        const c = model.component({
          id: `zf-${i}-${rg.key}-${k}`, name: `${cn}层${rg.name}柱头枋 · 挑檐枋（${SIDE_NAMES[k]}面）`, category: '梁枋', story: i,
          step: STEP.beam, order: nextOrder(STEP.beam), anchor: V(m.x, yZ, m.z),
          explodeOffset: radial(m.x, m.z, 2 * rg.sign).setY(2.5), painted: true,
          facts: { 柱头枋: `高 ${fmt(rg.fangH)} m · 位于柱头`, 挑檐枋: `高 ${fmt(rg.fangH)} m · 出跳 ${fmt(dg.tiaoZ)} m`, 作用: '串联各朵铺作，承檐椽' },
          ...TEXT.beam,
        });
        model.slot(c, 'wood', beam(V(a0.x, yZ, a0.z), V(a1.x, yZ, a1.z), 0.3, rg.fangH), { color: COLOR.beam, paint: PAINT.beam, part: '柱头枋' });
        model.slot(c, 'wood', beam(V(b0.x, yT, b0.z), V(b1.x, yT, b1.z), 0.3, rg.fangH), { color: COLOR.beam, paint: PAINT.beam, part: '挑檐枋' });
      }
    }

    // --- 乳栿：内外柱相连 ---
    for (let k = 0; k < 8; k++) {
      const vi = octVertex(st.rInner, k), vo = octVertex(st.rBody, k);
      const y = st.colTop - 0.55;
      const m = vi.clone().add(vo).multiplyScalar(0.5);
      const c = model.component({
        id: `ru-${i}-${k}`, name: `${cn}层乳栿（第 ${k + 1} 号）`, category: '梁枋', story: i,
        step: STEP.beam, order: nextOrder(STEP.beam), anchor: V(m.x, y, m.z),
        explodeOffset: radial(m.x, m.z, 1.5).setY(1.5),
        facts: { 断面: `0.36 × 0.60 m`, 长度: `${fmt(st.rBody - st.rInner, 1)} m`, 连接: '内槽柱 ↔ 外槽柱', 榫卯: '梁端作榫入柱' },
        ...TEXT.beam,
      });
      model.slot(c, 'wood', beam(V(vi.x, y, vi.z), V(vo.x, y, vo.z), 0.36, 0.6), { color: COLOR.beam, part: '乳栿' });
    }

    // --- 一层：副阶乳栿 + 土墙 ---
    if (st.wall) {
      const W = st.wall;
      for (let k = 0; k < 8; k++) {
        const vo = octVertex(st.fu.r, k), vi = octVertex(17.0, k);
        const y = st.fu.colTop - 0.4;
        const m = vo.clone().add(vi).multiplyScalar(0.5);
        const c = model.component({
          id: `ru-fu-${k}`, name: `一层副阶乳栿（第 ${k + 1} 号）`, category: '梁枋', story: 1,
          step: STEP.beam, order: nextOrder(STEP.beam), anchor: V(m.x, y, m.z),
          explodeOffset: radial(m.x, m.z, 1.5).setY(1.5),
          facts: { 断面: '0.30 × 0.45 m', 连接: '副阶檐柱 ↔ 塔身外墙' }, ...TEXT.beam,
        });
        model.slot(c, 'wood', beam(V(vo.x, y, vo.z), V(vi.x, y, vi.z), 0.3, 0.45), { color: COLOR.beam, part: '乳栿' });
      }
      const wc = model.component({
        id: 'wall-1', name: '一层外墙（土坯）', category: '门窗', story: 1, step: STEP.door, order: nextOrder(STEP.door),
        anchor: V(0, st.y0, 0), explodeScale: V(0.12, 0, 0.12),
        facts: { 厚度: `${fmt(W.t, 1)} m`, 高度: `${fmt(W.top - st.y0, 1)} m`, 材料: '土坯砌筑，外皮抹泥', 门: `南面辟门 · 宽 ${W.door.w} m` },
        ...TEXT.door,
      });
      const r = st.rBody, apo = r * APOTHEM;
      const len = SIDE_RATIO * r + W.t * Math.tan(22.5 * DEG);
      const H = W.top - st.y0;
      for (let k = 0; k < 8; k++) {
        const a = sideAngle(k), x = apo * Math.sin(a), z = apo * Math.cos(a);
        if (k === 7) {
          const side = (len - W.door.w) / 2;
          for (const sx of [-1, 1]) model.slot(wc, 'wall', boxAt(side, H, W.t, sx * (W.door.w / 2 + side / 2), st.y0 + H / 2, z), { color: 0xffffff, part: '土坯墙' });
          model.slot(wc, 'wall', boxAt(W.door.w, H - W.door.h, W.t, 0, st.y0 + W.door.h + (H - W.door.h) / 2, z), { color: 0xffffff, part: '门楣墙' });
        } else {
          model.slot(wc, 'wall', boxAt(len, H, W.t, x, st.y0 + H / 2, z, a), { color: 0xffffff, part: '土坯墙' });
        }
      }
    }

    // --- 格扇门（二层以上） ---
    if (i >= 2) {
      const hPanel = st.colH - 0.75;
      const ym = st.y0 + 0.15 + hPanel / 2;
      const c = model.component({
        id: `door-${i}`, name: `${cn}层格扇门`, category: '门窗', story: i, step: STEP.door, order: nextOrder(STEP.door),
        anchor: V(0, ym, 0), explodeScale: V(0.15, 0, 0.15),
        facts: { 位置: '外槽柱间 · 八面', 高: `${fmt(hPanel, 1)} m`, 格心: '步步锦', 裙板: '素面' }, ...TEXT.door,
      });
      for (let k = 0; k < 8; k++) {
        const v0 = octVertex(st.rBody, k), v1 = octVertex(st.rBody, k + 1);
        model.slot(c, 'lattice', beam(V(v0.x, ym, v0.z), V(v1.x, ym, v1.z), 0.12, hPanel), { color: 0xffffff, part: '格扇' });
      }
    }

    // --- 屋面 ---
    const roofCfg = [
      st.fu && { id: 'roof-fu', name: '一层副阶腰檐', story: 1, R: { rOut: st.fu.rOut, rIn: st.fu.rIn, yOut: st.fu.yOut, yIn: st.fu.yIn, lift: 0.45, p: 1.5, cornerFlare: 0.03 }, scale: V(0.35, 0.08, 0.35) },
      { id: `roof-${i}`, name: `${cn}层${st.top ? '攒尖顶' : '腰檐'}`, story: i, R: { rOut: st.rOut, rIn: st.rIn, yOut: st.yOut, yIn: st.yIn, lift: st.top ? 0.85 : 0.55, p: st.top ? 1.45 : 1.6, cornerFlare: 0.03 }, scale: V(0.3, st.top ? 0.12 : 0.08, 0.3) },
    ].filter(Boolean);
    for (const rc of roofCfg) {
      const R = rc.R;
      const c = model.component({
        id: rc.id, name: rc.name, category: '屋面', story: rc.story, step: STEP.roof, order: nextOrder(STEP.roof),
        anchor: V(0, R.yOut, 0), explodeOffset: V(0, 3, 0), explodeScale: rc.scale,
        facts: { 形制: '八角腰檐 · 翼角起翘', 檐口半径: `${fmt(R.rOut, 1)} m`, 檐口标高: `${fmt(R.yOut, 1)} m`, 举高: `${fmt(R.yIn - R.yOut, 1)} m`, 屋面: '筒瓦 · 望板 · 椽' },
        ...TEXT.roof,
      });
      const geo = octRoofGeometry(R, { thickness: 0.35 });
      const mesh = new THREE.Mesh(geo, mats.unique('tile'));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = '瓦面';
      model.mesh(c, mesh);
      // 椽：每面 9 根，分两段随举折弯曲
      for (let k = 0; k < 8; k++) {
        for (let j = 0; j < 9; j++) {
          const u = (j + 0.5) / 9;
          for (const [v0, v1] of [[-0.05, 0.42], [0.42, 0.82]]) {
            const p0 = octRoofPoint(R, k, u, v0).add(DOWN(0.45));
            const p1 = octRoofPoint(R, k, u, v1).add(DOWN(0.45));
            model.slot(c, 'wood', beam(p0, p1, 0.11, 0.13), { color: COLOR.rafter, part: '檐椽' });
          }
        }
        // 角梁：沿举折分两段，位于瓦面之下
        for (const [v0, v1] of [[-0.03, 0.45], [0.45, 0.85]]) {
          const p0 = octRoofPoint(R, k, 0, v0).add(DOWN(0.3));
          const p1 = octRoofPoint(R, k, 0, v1).add(DOWN(0.3));
          model.slot(c, 'wood', beam(p0, p1, 0.3, 0.3), { color: COLOR.woodDark, part: '角梁' });
        }
      }
      if (rc.id === 'roof-fu') labels.push({ text: '一层 · 副阶', comp: rc.id, local: V(R.rOut + 1.4, 0.5, 0) });
    }

    // --- 暗层 + 平坐（上一层楼面） ---
    if (st.next) {
      const nx = st.next;
      const j = nx.i;
      const yA = st.anBottom, yB = st.anTop;
      const hAn = yB - yA;
      const anName = `${cn}至${CN[j]}层间暗层`;
      // 暗层柱
      for (const [key, r] of [['out', nx.rBody], ['in', nx.rInner]]) {
        const c = model.component({
          id: `an-col-${i}-${key}`, name: `${anName}柱（${key === 'out' ? '外槽' : '内槽'}）`, category: '柱', story: i,
          step: STEP.column, order: nextOrder(STEP.column), anchor: V(0, yA, 0), explodeScale: V(0.25, 0, 0.25),
          facts: { 柱径: '42 cm', 柱高: `${fmt(hAn, 1)} m`, 位置: `第 ${i} 层屋面之上 · 第 ${j} 层楼面之下` }, ...TEXT.brace,
        });
        for (let k = 0; k < 8; k++) {
          const v = octVertex(r, k);
          model.slot(c, 'woodCyl', column(v.x, v.z, yA, hAn, 0.42), { color: COLOR.wood, part: '暗层柱' });
        }
        if (key === 'out') labels.push({ text: '暗层', comp: c.id, local: V(nx.rBody + 1.0, hAn * 0.5, 0), cls: 'dim' });
      }
      // 暗层径向梁
      {
        const y = yA + hAn * 0.6;
        const c = model.component({
          id: `an-beam-${i}`, name: `${anName}梁`, category: '梁枋', story: i, step: STEP.beam, order: nextOrder(STEP.beam),
          anchor: V(0, y, 0), explodeScale: V(0.3, 0, 0.3),
          facts: { 断面: '0.30 × 0.40 m', 数量: '8 根 · 八角放射' }, ...TEXT.brace,
        });
        for (let k = 0; k < 8; k++) {
          const vi = octVertex(nx.rInner, k), vo = octVertex(nx.rBody, k);
          model.slot(c, 'wood', beam(V(vi.x, y, vi.z), V(vo.x, y, vo.z), 0.3, 0.4), { color: COLOR.beam, part: '暗层梁' });
        }
      }
      // 外檐斜撑（每面交叉两根）
      {
        const c = model.component({
          id: `an-brace-out-${i}`, name: `${anName}外檐斜撑`, category: '梁枋', story: i, step: STEP.beam, order: nextOrder(STEP.beam),
          anchor: V(0, yA, 0), explodeScale: V(0.32, 0, 0.32),
          facts: { 断面: '0.20 × 0.22 m', 数量: '16 根 · 每面交叉', 作用: '约束外槽柱网侧移' }, ...TEXT.brace,
        });
        for (let k = 0; k < 8; k++) {
          const v0 = octVertex(nx.rBody, k), v1 = octVertex(nx.rBody, k + 1);
          model.slot(c, 'wood', beam(V(v0.x, yA + 0.2, v0.z), V(v1.x, yB - 0.2, v1.z), 0.2, 0.22), { color: COLOR.brace, part: '斜撑' });
          model.slot(c, 'wood', beam(V(v1.x, yA + 0.2, v1.z), V(v0.x, yB - 0.2, v0.z), 0.2, 0.22), { color: COLOR.brace, part: '斜撑' });
        }
      }
      // 径向斜撑（每个角部交叉两根）
      {
        const c = model.component({
          id: `an-brace-in-${i}`, name: `${anName}径向斜撑`, category: '梁枋', story: i, step: STEP.beam, order: nextOrder(STEP.beam),
          anchor: V(0, yA, 0), explodeScale: V(0.3, 0, 0.3),
          facts: { 断面: '0.18 × 0.20 m', 数量: '16 根 · 每角交叉', 作用: '连接内外两圈柱网，形成套筒' }, ...TEXT.brace,
        });
        for (let k = 0; k < 8; k++) {
          const vi = octVertex(nx.rInner, k), vo = octVertex(nx.rBody, k);
          model.slot(c, 'wood', beam(V(vi.x, yA + 0.2, vi.z), V(vo.x, yB - 0.2, vo.z), 0.18, 0.2), { color: COLOR.brace, part: '斜撑' });
          model.slot(c, 'wood', beam(V(vo.x, yA + 0.2, vo.z), V(vi.x, yB - 0.2, vi.z), 0.18, 0.2), { color: COLOR.brace, part: '斜撑' });
        }
      }
      // 平坐环板 + 下枋
      {
        const rOut = nx.rBody + 1.6, rHole = nx.rBody + 0.2;
        const c = model.component({
          id: `pingzuo-${j}`, name: `${CN[j]}层平坐`, category: '平坐', story: j, step: STEP.roof, order: nextOrder(STEP.roof),
          anchor: V(0, nx.y0 - 0.2, 0), explodeOffset: V(0, 2, 0), explodeScale: V(0.12, 0, 0.12),
          facts: { 外挑: `${fmt(1.6, 1)} m`, 板厚: '0.40 m', 外半径: `${fmt(rOut, 1)} m` }, ...TEXT.pingzuo,
        });
        const ring = new THREE.Mesh(octPlateGeometry(rOut, 0.4, rHole).translate(0, nx.y0 - 0.4, 0), mats.unique('wood'));
        ring.castShadow = ring.receiveShadow = true;
        ring.name = '平坐板';
        model.mesh(c, ring);
        const rb = rOut - 0.3, yb = nx.y0 - 0.4 - 0.3;
        for (let k = 0; k < 8; k++) {
          const v0 = octVertex(rb, k), v1 = octVertex(rb, k + 1);
          model.slot(c, 'wood', beam(V(v0.x, yb, v0.z), V(v1.x, yb, v1.z), 0.42, 0.6), { color: COLOR.woodDark, part: '平坐下枋' });
        }
        labels.push({ text: `${CN[j]}层`, comp: c.id, local: V(rOut + 1.3, 0.4, 0) });
      }
      // 楼板
      {
        const c = model.component({
          id: `floor-${j}`, name: `${CN[j]}层楼板`, category: '平坐', story: j, step: STEP.beam, order: nextOrder(STEP.beam),
          anchor: V(0, nx.y0 - 0.27, 0), explodeOffset: V(0, 0.5, 0),
          facts: { 板厚: '0.30 m', 半径: `${fmt(nx.rBody + 0.15, 1)} m` }, ...TEXT.pingzuo,
        });
        const slab = new THREE.Mesh(octPlateGeometry(nx.rBody + 0.15, 0.3).translate(0, nx.y0 - 0.42, 0), mats.unique('wood'));
        slab.castShadow = slab.receiveShadow = true;
        slab.name = '楼板';
        model.mesh(c, slab);
      }
      // 栏杆
      {
        const rRail = nx.rBody + 1.35;
        const c = model.component({
          id: `rail-${j}`, name: `${CN[j]}层平坐栏杆`, category: '平坐', story: j, step: STEP.roof, order: nextOrder(STEP.roof),
          anchor: V(0, nx.y0, 0), explodeOffset: V(0, 4, 0), explodeScale: V(0.1, 0, 0.1),
          facts: { 高: '1.15 m', 望柱: '14 cm 见方', 扶手: '寻杖 + 中枋 + 地栿' }, ...TEXT.pingzuo,
        });
        for (let k = 0; k < 8; k++) {
          const v0 = octVertex(rRail, k), v1 = octVertex(rRail, k + 1);
          const n = Math.max(1, Math.ceil(v0.distanceTo(v1) / 1.5));
          for (let q = 0; q < n; q++) {
            const p = octSidePoint(rRail, k, q / n);
            model.slot(c, 'wood', boxAt(0.14, 1.15, 0.14, p.x, nx.y0 + 0.575, p.z), { color: COLOR.rail, part: '望柱' });
          }
          model.slot(c, 'wood', beam(V(v0.x, nx.y0 + 1.12, v0.z), V(v1.x, nx.y0 + 1.12, v1.z), 0.12, 0.1), { color: COLOR.rail, part: '寻杖' });
          model.slot(c, 'wood', beam(V(v0.x, nx.y0 + 0.62, v0.z), V(v1.x, nx.y0 + 0.62, v1.z), 0.07, 0.06), { color: COLOR.rail, part: '中枋' });
          model.slot(c, 'wood', beam(V(v0.x, nx.y0 + 0.14, v0.z), V(v1.x, nx.y0 + 0.14, v1.z), 0.1, 0.08), { color: COLOR.rail, part: '地栿' });
        }
      }
    }
  });

  // ===== 塔刹 =====
  // 尺寸按 10 m 标准刹设计，再按 (67.31 − 刹底标高)/10 整体缩放，保证通高 67.31 m
  {
    const baseY = L[L.length - 1].yIn;
    const k = (67.31 - baseY) / 10;
    const sc = (geo) => geo.scale(k, k, k);
    const parts = [
      { id: 'steeple-base', name: '刹座', y: 0, dy: 3, geo: sc(new THREE.CylinderGeometry(1.35, 1.45, 1.2, 8, 1, false, Math.PI / 8).translate(0, 0.6, 0)), mat: 'stone', facts: { 形制: '八角砖座 · 高 1.2 m' } },
      { id: 'steeple-bo', name: '覆钵', y: 1.2, dy: 4.5, geo: sc(lathe([[0, 0], [1.05, 0], [1.1, 0.3], [0.95, 0.7], [0.62, 0.95], [0.36, 1.08], [0, 1.12]])), mat: 'iron', facts: { 形制: '覆钵 · 铁铸 · 高 1.1 m' } },
      { id: 'steeple-pole', name: '刹杆', y: 0, dy: 6, geo: sc(new THREE.CylinderGeometry(0.12, 0.14, 9.6, 12).translate(0, 4.8, 0)), mat: 'iron', facts: { 形制: '铁杆 · 贯通全刹 · 高 9.6 m' } },
      { id: 'steeple-rings', name: '相轮', y: 2.6, dy: 8, rings: true, mat: 'iron', facts: { 形制: '七重相轮 · 直径递减', 直径: '1.9 m → 1.1 m' } },
      { id: 'steeple-gai', name: '宝盖', y: 6.4, dy: 11, geo: sc(lathe([[0, 0.3], [0.6, 0.24], [1.1, 0.12], [1.45, 0.16], [1.55, 0.34]])), mat: 'brass', facts: { 形制: '宝盖 · 鎏金', 直径: '3.1 m' } },
      { id: 'steeple-yue', name: '仰月', y: 7.3, dy: 13.5, geo: sc(new THREE.TorusGeometry(0.62, 0.11, 10, 32, Math.PI).rotateZ(Math.PI)), mat: 'brass', facts: { 形制: '新月形 · 鎏金' } },
      { id: 'steeple-zhu', name: '宝珠', y: 8.8, dy: 16, geo: sc(new THREE.SphereGeometry(0.6, 24, 16)), mat: 'brass', facts: { 形制: '鎏金宝珠 · 径 1.2 m' } },
    ];
    for (const p of parts) {
      const c = model.component({
        id: p.id, name: `塔刹 · ${p.name}`, category: '塔刹', story: 6, step: STEP.steeple, order: nextOrder(STEP.steeple),
        anchor: V(0, baseY + p.y * k, 0), explodeOffset: V(0, p.dy * k, 0), facts: p.facts, ...TEXT.steeple,
      });
      if (p.rings) {
        for (let q = 0; q < 7; q++) {
          const r = 0.95 - q * 0.07;
          const geo = sc(new THREE.CylinderGeometry(r, r, 0.18, 28).translate(0, q * 0.55, 0));
          const m = new THREE.Mesh(geo, mats.unique('iron'));
          m.castShadow = m.receiveShadow = true;
          model.mesh(c, m);
        }
      } else {
        const m = new THREE.Mesh(p.geo, mats.unique(p.mat));
        m.castShadow = m.receiveShadow = true;
        m.name = p.name;
        model.mesh(c, m);
      }
      // 几何体建在构件局部原点，这里平移到绝对标高
      for (const sl of c.slots) if (sl.kind === 'm') sl.mesh.geometry.translate(0, baseY + p.y * k, 0);
      if (p.id === 'steeple-gai') labels.push({ text: '塔刹', comp: p.id, local: V(2.2 * k, 0.3, 0) });
    }
  }

  // 拆解层级：数值越小越先剥离
  const STAGE_BY_CAT = { 塔刹: 0, 屋面: 1, 平坐: 2, 门窗: 2, 铺作: 3, 梁枋: 4, 柱: 5, 台基: 5 };
  for (const c of model.components) {
    c.maxOrder = ord[c.step] ?? 0;
    c.explodeStage = STAGE_BY_CAT[c.category] ?? 1;
  }
  return { labels, layout: L };
}
