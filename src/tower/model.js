// 构件模型：把"构件（Component）"与"渲染批次（Batch）"解耦
//  - 批次：同一种单位几何体 + 材质 → 一个 InstancedMesh（一次绘制调用）
//  - 构件：逻辑单位（一根柱、一朵铺作、一面屋面），拥有若干 slot（实例或独立网格）
//  - 位置 = 锚点 + 拆解偏移 × 拆解因子 + 竖向拉伸；缩放 = 出现进度 × 拆解缩放
//    时间轴（出现进度 a）与拆解（e）完全独立，可任意组合
import * as THREE from 'three';

export const HL = new THREE.Color(0xe2553b);
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _q = new THREE.Quaternion();
const _inv = new THREE.Matrix4();
const easeOut = (k) => 1 - Math.pow(1 - k, 3);

export class Model {
  constructor({ stretch = 0.55 } = {}) {
    this.components = [];
    this.byId = new Map();
    this.batches = new Map();
    this.pickables = [];
    this.stretch = stretch;

    this.e = 0;             // 拆解因子（当前 / 目标）
    this.eTarget = 0;
    this.paint = 0;         // 彩绘因子
    this.paintTarget = 0;
    this.detail = null;     // 正在分解的铺作
    this.detailOn = false;
    this.detailF = 0;
    this.partHl = null;     // 分解模式下单独高亮的斗/栱
  }

  batch(name, geometry, material) {
    let b = this.batches.get(name);
    if (!b) {
      b = { name, geometry, material, items: [], mesh: null, dirty: false, colorDirty: false };
      this.batches.set(name, b);
    }
    return b;
  }

  component(def) {
    const c = {
      id: def.id,
      name: def.name,
      category: def.category,
      story: def.story ?? 0,
      step: def.step,
      order: def.order ?? 0,
      maxOrder: 0,
      explodeStage: def.explodeStage ?? 1,
      anchor: def.anchor.clone(),
      quaternion: def.quaternion ? def.quaternion.clone() : new THREE.Quaternion(),
      explodeOffset: def.explodeOffset ? def.explodeOffset.clone() : new THREE.Vector3(),
      explodeScale: def.explodeScale ? def.explodeScale.clone() : new THREE.Vector3(),
      facts: def.facts || {},
      desc: def.desc || '',
      source: def.source || '',
      slots: [],
      a: 0, target: 0, from: 0, t0: 0, dur: 0.6,
      hl: 0,
      painted: !!def.painted,
      dirty: true,
      pos: def.anchor.clone(),
      scaleNow: new THREE.Vector3(1, 1, 1),
      h: 0, hTarget: 0,   // 隐藏因子（铺作分解时隔离遮挡物）
    };
    this.components.push(c);
    this.byId.set(c.id, c);
    return c;
  }

  // 构件局部 → 绝对 的逆变换：R⁻¹ · T(-anchor)
  _localFrame(c) {
    _q.copy(c.quaternion).invert();
    return _inv.makeRotationFromQuaternion(_q)
      .multiply(_m2.makeTranslation(-c.anchor.x, -c.anchor.y, -c.anchor.z));
  }

  // 往构件添加一个实例：abs 为该实例的绝对位姿矩阵
  slot(c, batchName, abs, { color = 0xffffff, paint = null, part = '' } = {}) {
    const b = this.batches.get(batchName);
    const local = this._localFrame(c).multiply(abs);
    b.items.push({ c, local: local.clone(), color: new THREE.Color(color), paint: paint ? new THREE.Color(paint) : null, part });
    c.slots.push({ kind: 'i', batch: b, index: b.items.length - 1, part, off: null });
  }

  // 往构件添加一个独立网格（几何体需已是绝对坐标）
  mesh(c, object) {
    const local = this._localFrame(c).clone();
    object.matrixAutoUpdate = false;
    object.userData.local = local.clone();
    object.userData.owner = c.id;
    c.slots.push({ kind: 'm', mesh: object, part: object.name || '' });
    this.pickables.push(object);
  }

  finalize(scene) {
    for (const b of this.batches.values()) {
      if (!b.items.length) continue;
      const mesh = new THREE.InstancedMesh(b.geometry, b.material, b.items.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      b.items.forEach((it, i) => {
        mesh.setMatrixAt(i, it.local);
        mesh.setColorAt(i, it.color);
      });
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (mesh.instanceColor) mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.userData.batch = b;
      mesh.userData.owner = b.items.map((it) => it.c.id);
      mesh.userData.part = b.items.map((it) => it.part);
      mesh.name = 'batch:' + b.name;
      b.mesh = mesh;
      scene.add(mesh);
      this.pickables.push(mesh);
    }
    // 独立网格（屋面、台板、塔刹等）加入场景
    for (const c of this.components) {
      for (const sl of c.slots) {
        if (sl.kind === 'm' && !sl.mesh.parent) {
          sl.mesh.castShadow = true;
          sl.mesh.receiveShadow = true;
          scene.add(sl.mesh);
        }
      }
    }
  }

  // ---------- 状态设置 ----------
  setExplode(x) { this.eTarget = THREE.MathUtils.clamp(x, 0, 1); }
  setPaint(on) { this.paintTarget = on ? 1 : 0; }

  setHighlight(c, level) {
    if (!c || c.hl === level) return;
    c.hl = level;
    this.applyColors(c);
  }

  setDetail(c) {
    if (!c || !c.slots.some((s) => s.kind === 'i')) return false;
    this.detail = c;
    this.detailOn = true;
    for (const s of c.slots) {
      if (s.kind !== 'i') continue;
      const t = new THREE.Vector3().setFromMatrixPosition(s.batch.items[s.index].local);
      const d = t.clone();
      d.y *= 0.55;
      if (d.length() < 0.12) d.set(0, -0.4, 0);
      d.normalize().multiplyScalar(1.1);
      s.off = d;
    }
    c.dirty = true;
    return true;
  }

  clearDetail() { if (this.detail) this.detailOn = false; }

  setHidden(c, on) {
    const t = on ? 1 : 0;
    if (c.hTarget !== t) { c.hTarget = t; }
  }

  // 铺作分解时隐藏遮挡物（屋面、柱头枋/挑檐枋），合拢时恢复
  setDetailIsolation(on) {
    for (const c of this.components) {
      if (c.category === '屋面' || c.id.startsWith('zf-')) this.setHidden(c, on);
    }
  }

  setPartHighlight(batch, index, on) {
    const prev = this.partHl;
    if (prev && (!on || prev.batch !== batch || prev.index !== index)) {
      const it = prev.batch.items[prev.index];
      this._baseColor(_c, it);
      prev.batch.mesh.setColorAt(prev.index, _c);
      prev.batch.colorDirty = true;
      this.partHl = null;
    }
    if (on && batch && index != null) {
      batch.mesh.setColorAt(index, HL);
      batch.colorDirty = true;
      this.partHl = { batch, index };
    }
  }

  // ---------- 颜色 ----------
  _baseColor(out, it) {
    out.copy(it.color);
    if (it.paint) out.lerp(it.paint, this.paint);
    if (it.c.hl > 0) out.lerp(HL, it.c.hl);
    return out;
  }

  applyColors(c) {
    for (const s of c.slots) {
      if (s.kind === 'i') {
        const it = s.batch.items[s.index];
        this._baseColor(_c, it);
        if (this.partHl && this.partHl.batch === s.batch && this.partHl.index === s.index) _c.copy(HL);
        s.batch.mesh.setColorAt(s.index, _c);
        s.batch.colorDirty = true;
      } else {
        const mat = s.mesh.material;
        if (mat.emissive) {
          mat.emissive.copy(HL).multiplyScalar(0.5 * c.hl);
          mat.emissiveIntensity = 1;
        }
      }
    }
  }

  // ---------- 每帧更新 ----------
  update(dt, now) {
    let global = false;
    if (Math.abs(this.e - this.eTarget) > 1e-4) {
      this.e += (this.eTarget - this.e) * Math.min(1, dt * 5);
      if (Math.abs(this.e - this.eTarget) < 1e-3) this.e = this.eTarget;
      global = true;
    }
    if (Math.abs(this.paint - this.paintTarget) > 1e-4) {
      this.paint += (this.paintTarget - this.paint) * Math.min(1, dt * 3);
      if (Math.abs(this.paint - this.paintTarget) < 1e-3) this.paint = this.paintTarget;
      for (const c of this.components) if (c.painted) this.applyColors(c);
    }
    if (this.detail) {
      const target = this.detailOn ? 1 : 0;
      if (Math.abs(this.detailF - target) > 1e-3) {
        this.detailF += (target - this.detailF) * Math.min(1, dt * 6);
        this.detail.dirty = true;
        if (!this.detailOn && this.detailF < 0.02) {
          this.detailF = 0;
          this.detail = null;
          this.detailOn = false;
        }
      } else if (this.detailF !== target) {
        this.detailF = target;
        this.detail.dirty = true;
      }
    }
    for (const c of this.components) {
      if (Math.abs(c.h - c.hTarget) > 1e-3) {
        c.h += (c.hTarget - c.h) * Math.min(1, dt * 7);
        if (Math.abs(c.h - c.hTarget) < 1e-3) c.h = c.hTarget;
        c.dirty = true;
      }
      if (c.a !== c.target && now >= c.t0) {
        const k = Math.min(1, (now - c.t0) / c.dur);
        c.a = c.from + (c.target - c.from) * easeOut(k);
        if (k >= 1) c.a = c.target;
        c.dirty = true;
      }
      if (c.dirty || global) {
        this.write(c);
        c.dirty = false;
      }
    }
    for (const b of this.batches.values()) {
      if (!b.mesh) continue;
      if (b.dirty) {
        b.mesh.instanceMatrix.needsUpdate = true;
        b.mesh.boundingSphere = null;
        b.dirty = false;
      }
      if (b.colorDirty) {
        b.mesh.instanceColor.needsUpdate = true;
        b.colorDirty = false;
      }
    }
  }

  // 分阶段拆解因子：6 个层级（塔刹 → 屋面 → 平坐/装修 → 铺作 → 梁枋 → 柱网）依次剥离
  stageFactor(c, e = this.e) {
    return THREE.MathUtils.clamp((e * 7 - c.explodeStage - 0.3) / 1.5, 0, 1);
  }

  write(c) {
    const e = this.e;
    const f = this.stageFactor(c, e);
    const a = c.a;
    const p = c.anchor, o = c.explodeOffset, es = c.explodeScale;
    _p.set(p.x + o.x * f, p.y + p.y * this.stretch * e + o.y * f, p.z + o.z * f);
    _p.y -= (1 - a) * 1.5;
    c.pos.copy(_p);
    const s = Math.max(a * (1 - c.h), 1e-4);
    _s.set(s * (1 + es.x * f), s * (1 + es.y * f), s * (1 + es.z * f));
    c.scaleNow.copy(_s);
    _m.compose(_p, c.quaternion, _s);
    const det = c === this.detail ? this.detailF : 0;
    for (const sl of c.slots) {
      if (sl.kind === 'i') {
        const local = sl.batch.items[sl.index].local;
        if (det > 0 && sl.off) {
          _m2.makeTranslation(sl.off.x * det, sl.off.y * det, sl.off.z * det).multiply(local);
          sl.batch.mesh.setMatrixAt(sl.index, _m2.premultiply(_m));
        } else {
          sl.batch.mesh.setMatrixAt(sl.index, _m2.multiplyMatrices(_m, local));
        }
        sl.batch.dirty = true;
      } else {
        sl.mesh.visible = a * (1 - c.h) > 1e-3;
        sl.mesh.matrix.multiplyMatrices(_m, sl.mesh.userData.local);
        sl.mesh.matrixWorldNeedsUpdate = true;
      }
    }
  }

  // 分解中的铺作各零件的世界位置（用于 3D 标注）
  detailParts() {
    const c = this.detail;
    if (!c || this.detailF < 0.05) return [];
    const out = [];
    const s = 1 + c.explodeScale.x * this.stageFactor(c);
    for (const sl of c.slots) {
      if (sl.kind !== 'i' || !sl.off) continue;
      const t = new THREE.Vector3().setFromMatrixPosition(sl.batch.items[sl.index].local);
      t.addScaledVector(sl.off, this.detailF).multiplyScalar(s).applyQuaternion(c.quaternion).add(c.pos);
      out.push({ name: sl.part, pos: t, slot: sl });
    }
    return out;
  }
}
