// 主入口：场景、光照、拾取、相机、HUD 装配与渲染循环
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMaterials } from './tower/materials.js';
import { Model } from './tower/model.js';
import { buildTower } from './tower/parts.js';
import { STEPS, TimelineController } from './tower/timeline.js';
import { EXPLODE_STAGES, ExplodeController } from './tower/explode.js';
import { createHUD } from './ui/hud.js';

const DEG = Math.PI / 180;
const stageEl = document.getElementById('stage');
const labelLayer = document.getElementById('labels');
const hudRoot = document.getElementById('hud');
const tooltip = document.getElementById('tooltip');
const loading = document.getElementById('loading');

// ---------- 渲染器 ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.localClippingEnabled = true;
stageEl.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer({ element: labelLayer });
labelRenderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe4d8c4, 260, 800);
// 环境反射：让铁刹、鎏金件有金属光泽，木作也有一点柔和的间接光
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.5, 1800);
const HOME_TARGET = new THREE.Vector3(0, 31, 0);
const EXPLODE_LIFT = 24;    // 完全拆解时视点上移量
const EXPLODE_ZOOM = 0.85;  // 完全拆解时相机拉远比例
camera.position.set(64, 50, 100);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(HOME_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 2.5;
controls.maxDistance = 480;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.3;

// ---------- 天空 ----------
const skyMat = new THREE.ShaderMaterial({
  uniforms: {
    topColor: { value: new THREE.Color(0x6b90b8) },
    bottomColor: { value: new THREE.Color(0xe9dcc6) },
    offset: { value: 60 },
    exponent: { value: 0.55 },
  },
  vertexShader: `
    varying vec3 vWorldPosition;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPosition = wp.xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 topColor; uniform vec3 bottomColor; uniform float offset; uniform float exponent;
    varying vec3 vWorldPosition;
    void main() {
      float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
      gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
    }`,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat);
scene.add(sky);

// ---------- 光照 ----------
const sun = new THREE.DirectionalLight(0xfff0dd, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 85, bottom: -50, near: 20, far: 420 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
sun.target.position.set(0, 32, 0);
scene.add(sun, sun.target);

const hemi = new THREE.HemisphereLight(0xbccadb, 0x6f5b3f, 0.75);
scene.add(hemi);
const fill = new THREE.DirectionalLight(0xdfe8f5, 0.45);
fill.position.set(-70, 40, -90);
scene.add(fill);

// ---------- 模型 ----------
const mats = createMaterials();
const model = new Model({ stretch: 0.55 });
const { labels } = buildTower(model, mats);
model.finalize(scene);

const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 64), mats.unique('ground'));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.02;
ground.receiveShadow = true;
scene.add(ground);
const court = new THREE.Mesh(new THREE.PlaneGeometry(78, 78), mats.unique('stoneLight'));
court.rotation.x = -Math.PI / 2;
court.receiveShadow = true;
scene.add(court);

// ---------- 控制器 / 状态 ----------
const timeline = new TimelineController(model, STEPS);
const explode = new ExplodeController(model);
const state = {
  selected: null, hovered: null, detailOn: false,
  labelsOn: true, section: false, rotate: true,
  intro: null, fly: null, interacting: false,
};

// ---------- 相机飞行 ----------
function flyTo(target, dist, dur = 1.1) {
  const dir = camera.position.clone().sub(controls.target).normalize();
  state.fly = {
    t0: performance.now() / 1000, dur,
    fromT: controls.target.clone(), toT: target.clone(),
    fromP: camera.position.clone(), toP: target.clone().addScaledVector(dir, dist),
  };
}
const FOCUS_DIST = { 铺作: 9, 柱: 16, 梁枋: 18, 平坐: 40, 屋面: 48, 门窗: 40, 塔刹: 16, 台基: 70 };
function flyToComponent(c, dist) {
  flyTo(c.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), dist ?? FOCUS_DIST[c.category] ?? 24);
}
function viewPreset(name) {
  const e = model.e;
  const target = HOME_TARGET.clone();
  target.y += EXPLODE_LIFT * e;
  const zoom = 1 + EXPLODE_ZOOM * e;
  let az = 33, el = 13, dist = 118 * zoom;
  if (name === 'front') { az = 0; el = 4; dist = 125 * zoom; }
  if (name === 'top') { az = 0; el = 86; dist = 135 * zoom; }
  const dir = new THREE.Vector3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG));
  state.fly = {
    t0: performance.now() / 1000, dur: 1.2,
    fromT: controls.target.clone(), toT: target,
    fromP: camera.position.clone(), toP: target.clone().addScaledVector(dir, dist),
  };
}

// ---------- 时辰 ----------
const _sunColor = new THREE.Color();
function setSun(hour) {
  const az = (12 - hour) * 15 * DEG;
  const el = (10 + 55 * Math.sin((Math.PI * (hour - 6)) / 12)) * DEG;
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  sun.position.copy(dir).multiplyScalar(170).add(new THREE.Vector3(0, 32, 0));
  const k = Math.max(0, Math.sin(el));
  sun.color.set(0xffae66).lerp(_sunColor.set(0xfff4e6), Math.min(1, k * 1.5));
  sun.intensity = 0.8 + 2.6 * Math.min(1, k * 1.3);
  hemi.color.set(0xcfa582).lerp(_sunColor.set(0xbdd0e6), Math.min(1, k * 1.6));
  hemi.intensity = 0.7 + 0.4 * k;
  fill.intensity = 0.35 + 0.3 * k;
  const warm = 1 - Math.min(1, k * 1.8);
  skyMat.uniforms.topColor.value.set(0x4f80b4).lerp(_sunColor.set(0xc98a6a), warm * 0.8);
  skyMat.uniforms.bottomColor.value.set(0xe6d8c0).lerp(_sunColor.set(0xf4c08c), warm);
  scene.fog.color.copy(skyMat.uniforms.bottomColor.value);
  if (hud) hud.setHour(hour);
}

// ---------- HUD ----------
const hud = createHUD(hudRoot, {
  steps: STEPS,
  stages: EXPLODE_STAGES,
  on: {
    timeline(v) { cancelIntro(); timeline.set(v); hud.setTimeline(v); refreshDrawer(); },
    explode(v) { explode.set(v); hud.setExplode(v, explode.activeStages()); },
    sun: setSun,
    toggle(name, on) {
      if (name === 'rotate') { state.rotate = on; controls.autoRotate = on; }
      else if (name === 'section') setSection(on);
      else if (name === 'labels') state.labelsOn = on;
    },
    view: viewPreset,
    select(id) { const c = model.byId.get(id); if (c) select(c, true); },
    action(act) {
      if (act === 'focus' && state.selected) flyToComponent(state.selected);
      else if (act === 'detail') toggleDetail();
      else if (act === 'close') select(null);
    },
  },
});

// ---------- 剖视 ----------
const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
function setSection(on) {
  state.section = on;
  for (const m of mats.all) {
    m.clippingPlanes = on ? [clipPlane] : null;
    m.needsUpdate = true;
  }
  hud.setToggle('section', on);
}

// ---------- 标注 ----------
const labelObjs = labels.map((l) => {
  const el = document.createElement('div');
  el.className = 'lbl' + (l.cls ? ' ' + l.cls : '');
  el.textContent = l.text;
  const obj = new CSS2DObject(el);
  scene.add(obj);
  return { ...l, obj, comp: model.byId.get(l.comp) };
});
const selLabelEl = document.createElement('div');
selLabelEl.className = 'lbl sel hidden';
const selLabel = new CSS2DObject(selLabelEl);
scene.add(selLabel);
let detailLabels = [];

function rebuildDetailLabels() {
  for (const d of detailLabels) { scene.remove(d.obj); d.obj.element.remove(); }
  detailLabels = [];
  const c = model.detail;
  if (!c) return;
  const seen = new Set();
  for (const sl of c.slots) {
    if (sl.kind !== 'i' || seen.has(sl.part)) continue;
    seen.add(sl.part);
    const el = document.createElement('div');
    el.className = 'lbl part hidden';
    el.textContent = sl.part;
    const obj = new CSS2DObject(el);
    scene.add(obj);
    detailLabels.push({ obj, slot: sl });
  }
}

const _lv = new THREE.Vector3();
function updateLabels() {
  for (const l of labelObjs) {
    const c = l.comp;
    const vis = state.labelsOn && c && c.a > 0.6 && !(l.cls === 'dim' && model.e < 0.05 && !state.section);
    l.obj.element.classList.toggle('hidden', !vis);
    if (!vis) continue;
    _lv.copy(l.local).multiply(c.scaleNow).add(c.pos);
    l.obj.position.copy(_lv);
  }
  const s = state.selected;
  const inDetail = !!model.detail && model.detailOn && model.detailF > 0.3;
  selLabelEl.classList.toggle('hidden', !s || s.a < 0.5 || inDetail);
  if (s) { selLabelEl.textContent = s.name; selLabel.position.copy(s.pos).add(new THREE.Vector3(0, 1.2, 0)); }
  const showParts = inDetail;
  if (showParts) {
    const parts = model.detailParts();
    for (const d of detailLabels) {
      const p = parts.find((x) => x.slot === d.slot);
      if (p) d.obj.position.copy(p.pos);
    }
  }
  for (const d of detailLabels) d.obj.element.classList.toggle('hidden', !showParts);
}

// ---------- 拾取 ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const pointerPx = { x: 0, y: 0 };
let pointerDirty = false, downPos = null;
const canvas = renderer.domElement;

function pick() {
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(model.pickables, false);
  for (const h of hits) {
    const isInst = !!h.object.isInstancedMesh;
    const id = isInst ? h.object.userData.owner[h.instanceId] : h.object.userData.owner;
    const c = model.byId.get(id);
    if (!c || c.a < 0.5) continue;
    return { c, h, isInst };
  }
  return null;
}

function showTooltip(text) {
  if (!text) { tooltip.style.display = 'none'; return; }
  tooltip.textContent = text;
  tooltip.style.display = 'block';
  tooltip.style.left = pointerPx.x + 'px';
  tooltip.style.top = pointerPx.y + 'px';
}

function doHover() {
  const r = pick();
  const c = r ? r.c : null;
  if (model.detail && r && r.c === model.detail && r.isInst) {
    model.setPartHighlight(r.h.object.userData.batch, r.h.instanceId, true);
    showTooltip(r.h.object.userData.part[r.h.instanceId] || c.name);
  } else {
    model.setPartHighlight(null, null, false);
    showTooltip(c ? c.name : null);
  }
  if (c !== state.hovered) {
    if (state.hovered && state.hovered !== state.selected) model.setHighlight(state.hovered, 0);
    state.hovered = c;
    if (c && c !== state.selected) model.setHighlight(c, 0.5);
    canvas.style.cursor = c ? 'pointer' : 'grab';
  }
}

function select(c, fly = true) {
  if (state.selected === c) { if (c && fly) flyToComponent(c); return; }
  if (state.selected) {
    model.setHighlight(state.selected, 0);
    if (model.detail === state.selected) { model.clearDetail(); model.setDetailIsolation(false); state.detailOn = false; rebuildDetailLabels(); }
  }
  state.selected = c;
  if (c) {
    model.setHighlight(c, 0.82);
    if (state.hovered && state.hovered !== c) model.setHighlight(state.hovered, 0);
    hud._detailOn = false;
    hud.setDetail(c);
    hud.setSelected(c.id);
    if (fly) flyToComponent(c);
  } else {
    hud.setDetail(null);
    hud.setSelected(null);
  }
}

function toggleDetail() {
  const c = state.selected;
  if (!c || c.category !== '铺作') return;
  if (model.detail === c && model.detailOn) {
    model.clearDetail();
    model.setDetailIsolation(false);
    state.detailOn = false;
  } else {
    if (model.detail && model.detail !== c) model.clearDetail();
    model.setDetail(c);
    model.setDetailIsolation(true);
    state.detailOn = true;
    flyToComponent(c, 7.5);
  }
  rebuildDetailLabels();
  hud.setDetailButton(state.detailOn);
}

function refreshDrawer() {
  hud.setDrawer(model.components.filter((c) => c.target === 1));
}

canvas.addEventListener('pointermove', (e) => {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  pointerPx.x = e.clientX; pointerPx.y = e.clientY;
  pointerDirty = true;
});
canvas.addEventListener('pointerleave', () => { tooltip.style.display = 'none'; });
canvas.addEventListener('pointerdown', (e) => { downPos = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 6) {
    pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    const r = pick();
    select(r ? r.c : null, !!r);
  }
  downPos = null;
});
canvas.addEventListener('dblclick', () => { if (state.selected && state.selected.category === '铺作') toggleDetail(); });

let resumeTimer = null;
controls.addEventListener('start', () => {
  state.interacting = true;
  state.fly = null;
  controls.autoRotate = false;
  clearTimeout(resumeTimer);
});
controls.addEventListener('end', () => {
  state.interacting = false;
  resumeTimer = setTimeout(() => { controls.autoRotate = state.rotate; }, 6000);
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (model.detail && model.detailOn) toggleDetail(); else select(null);
  }
});

// ---------- 开场：自下而上营造 ----------
function startIntro() {
  state.intro = { t0: performance.now() / 1000 + 0.8, dur: 12, from: 0, to: STEPS.length - 1 };
}
function cancelIntro() { state.intro = null; }

// ---------- 主循环 ----------
const clock = new THREE.Clock();
let lastE = 0, lastStep = -1;
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  const now = performance.now() / 1000;

  if (state.intro) {
    const k = (now - state.intro.t0) / state.intro.dur;
    if (k >= 1) { state.intro = null; timeline.set(STEPS.length - 1); hud.setTimeline(STEPS.length - 1); refreshDrawer(); }
    else if (k > 0) {
      const v = state.intro.from + (state.intro.to - state.intro.from) * easeInOut(k);
      timeline.set(v); hud.setTimeline(v);
    }
  }

  if (state.fly) {
    const f = state.fly;
    const k = Math.min(1, (now - f.t0) / f.dur);
    const s = easeInOut(k);
    controls.target.lerpVectors(f.fromT, f.toT, s);
    camera.position.lerpVectors(f.fromP, f.toP, s);
    if (k >= 1) state.fly = null;
  }

  const e = model.e;
  if (Math.abs(e - lastE) > 1e-5) {
    const d = e - lastE;
    controls.target.y += EXPLODE_LIFT * d;
    camera.position.y += EXPLODE_LIFT * d;
    camera.position.sub(controls.target).multiplyScalar(1 + EXPLODE_ZOOM * d).add(controls.target);
    lastE = e;
    hud.setExplode(explode.value, explode.activeStages());
  }

  model.update(dt, now);

  if (pointerDirty && !state.interacting) { pointerDirty = false; doHover(); }
  if (timeline.stepIndex() !== lastStep) { lastStep = timeline.stepIndex(); refreshDrawer(); }
  updateLabels();

  controls.update();
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  labelRenderer.setSize(window.innerWidth, window.innerHeight);
});

setSun(15);
refreshDrawer();
loop();
requestAnimationFrame(() => loading.classList.add('hide'));
startIntro();
// 调试 / 自动化入口
window.__app = { model, timeline, explode, hud, select, toggleDetail, viewPreset, setSection, flyToComponent, STEPS, THREE, camera, controls };
