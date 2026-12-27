// HUD：宣纸 / 墨 / 朱砂 风格界面。只做 DOM 与事件，状态由 main.js 持有
import { CATEGORY_ORDER } from '../tower/parts.js';

const STAGE_TAG = (story) => (story >= 6 ? '塔刹' : story === 0 ? '台基' : `${['', '一', '二', '三', '四', '五'][story]}层`);

export function createHUD(root, { steps, stages, on }) {
  root.innerHTML = `
    <header class="topbar">
      <div class="brand">
        <div class="seal">塔</div>
        <div>
          <h1>应县木塔 · 营造</h1>
          <p>佛宫寺释迦塔 · 辽清宁二年（1056）</p>
        </div>
      </div>
      <div class="chips">
        <span>通高 67.31 m</span><span>底层直径 30.27 m</span><span>明五暗四 · 实为九层</span><span>斗拱约 54 种</span>
      </div>
      <button class="tog" id="togglePanel">构件</button>
    </header>

    <aside class="panel left">
      <section class="card">
        <div class="card-head"><span class="num">一</span><h2>营造工序</h2><span class="meta" id="stepNow">1 / ${steps.length}</span></div>
        <input id="tl" type="range" min="0" max="${steps.length - 1}" step="0.01" value="0" />
        <div class="ticks" id="tlTicks"></div>
        <div class="step-card">
          <div class="k" id="stepKey"></div>
          <h3 id="stepTitle"></h3>
          <p id="stepDesc"></p>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><span class="num">二</span><h2>结构拆解</h2><span class="meta" id="exNow">整体</span></div>
        <input id="ex" type="range" min="0" max="1" step="0.005" value="0" />
        <div class="stages" id="exStages"></div>
      </section>

      <section class="card">
        <div class="card-head"><span class="num">三</span><h2>时辰</h2><span class="meta" id="hourLabel">15 时</span></div>
        <input id="sun" type="range" min="6" max="18" step="0.1" value="15" />
      </section>

      <section class="card row">
        <button class="tog on" data-tog="rotate">自动旋转</button>
        <button class="tog" data-tog="section">剖视</button>
        <button class="tog on" data-tog="labels">标注</button>
      </section>
      <section class="card row views">
        <button data-view="pan">全景</button>
        <button data-view="front">立面</button>
        <button data-view="top">俯视</button>
      </section>
    </aside>

    <aside class="panel right" id="rightPanel">
      <section class="card drawer">
        <div class="card-head"><h2>构件</h2><span class="meta" id="drawerCount"></span></div>
        <div class="list" id="drawer"></div>
      </section>
      <section class="card detail" id="detail"><div class="empty">点击场景中的构件，或从上方列表选择<br/>双击铺作可逐件分解</div></section>
    </aside>

    <div class="hint">拖拽旋转 · 滚轮缩放 · 右键平移 · 点击构件查看详情</div>
  `;

  const $ = (s) => root.querySelector(s);
  const tl = $('#tl'), ex = $('#ex'), sun = $('#sun');
  const ticks = $('#tlTicks'), exStages = $('#exStages');
  const drawer = $('#drawer'), detail = $('#detail'), rightPanel = $('#rightPanel');

  const setRange = (el, v) => {
    el.value = v;
    const p = ((v - el.min) / (el.max - el.min)) * 100;
    el.style.setProperty('--p', p + '%');
  };

  // ---- 工序 ----
  ticks.innerHTML = steps.map((s, i) => `<span data-i="${i}">${s.key}</span>`).join('');
  ticks.addEventListener('click', (e) => {
    const i = e.target.dataset.i;
    if (i != null) on.timeline(+i);
  });
  tl.addEventListener('input', () => { setRange(tl, +tl.value); on.timeline(+tl.value); });

  // ---- 拆解 ----
  exStages.innerHTML = `<span class="on" data-s="-1">整体</span>` + stages.map((s, i) => `<span data-s="${i}">${s}</span>`).join('');
  ex.addEventListener('input', () => { setRange(ex, +ex.value); on.explode(+ex.value); });
  exStages.addEventListener('click', (e) => {
    const s = e.target.dataset.s;
    if (s == null) return;
    const v = +s < 0 ? 0 : Math.min(1, (+s + 1.8) / 7);
    setRange(ex, v); on.explode(v);
  });

  // ---- 时辰 ----
  sun.addEventListener('input', () => { setRange(sun, +sun.value); on.sun(+sun.value); });

  // ---- 开关 ----
  const toggles = {};
  root.querySelectorAll('[data-tog]').forEach((b) => {
    toggles[b.dataset.tog] = b;
    b.addEventListener('click', () => {
      const onState = !b.classList.contains('on');
      b.classList.toggle('on', onState);
      on.toggle(b.dataset.tog, onState);
    });
  });
  $('#togglePanel').addEventListener('click', () => rightPanel.classList.toggle('open'));

  // ---- 视图 ----
  root.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => on.view(b.dataset.view)));

  // ---- 抽屉 ----
  const closedCats = new Set();
  let drawerKey = '';
  let selectedId = null;
  drawer.addEventListener('click', (e) => {
    const item = e.target.closest('.item');
    if (item) { on.select(item.dataset.id); return; }
    const sum = e.target.closest('summary');
    if (sum) {
      const cat = sum.dataset.cat;
      if (closedCats.has(cat)) closedCats.delete(cat); else closedCats.add(cat);
    }
  });

  // ---- 详情卡 ----
  detail.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b) on.action(b.dataset.act);
  });

  const api = {
    setTimeline(v) {
      setRange(tl, v);
      const i = Math.min(steps.length - 1, Math.floor(v + 1e-6));
      const s = steps[i];
      $('#stepNow').textContent = `${i + 1} / ${steps.length}`;
      $('#stepKey').textContent = `第${['一', '二', '三', '四', '五', '六', '七', '八'][i]}道工序 · ${s.key}`;
      $('#stepTitle').textContent = s.title;
      $('#stepDesc').textContent = s.desc;
      ticks.querySelectorAll('span').forEach((el, k) => el.classList.toggle('on', k <= i));
      api._step = i;
    },
    setExplode(v, active = []) {
      setRange(ex, v);
      const names = active.map((i) => stages[i]);
      $('#exNow').textContent = v < 0.03 ? '整体' : names.join(' · ') || '整体';
      exStages.querySelectorAll('span').forEach((el) => {
        const s = +el.dataset.s;
        el.classList.toggle('on', (s < 0 && v < 0.03) || active.includes(s));
      });
    },
    setHour(h) {
      setRange(sun, h);
      const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
      $('#hourLabel').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    },
    setToggle(name, onState) {
      const b = toggles[name];
      if (b) b.classList.toggle('on', onState);
    },
    // 构件抽屉：只列出当前已出现的构件
    setDrawer(components) {
      const key = api._step + '|' + components.length;
      if (key === drawerKey) return;
      drawerKey = key;
      const groups = new Map();
      for (const c of components) {
        if (!groups.has(c.category)) groups.set(c.category, []);
        groups.get(c.category).push(c);
      }
      let html = '';
      for (const cat of CATEGORY_ORDER) {
        const list = groups.get(cat);
        if (!list) continue;
        list.sort((a, b) => b.story - a.story || a.name.localeCompare(b.name, 'zh'));
        html += `<details ${closedCats.has(cat) ? '' : 'open'}><summary data-cat="${cat}">${cat}<em>${list.length}</em></summary>`;
        for (const c of list) {
          html += `<div class="item${c.id === selectedId ? ' sel' : ''}" data-id="${c.id}"><span>${c.name}</span><span class="tag">${STAGE_TAG(c.story)}</span></div>`;
        }
        html += `</details>`;
      }
      drawer.innerHTML = html;
      $('#drawerCount').textContent = `${components.length} 件`;
    },
    setSelected(id) {
      selectedId = id;
      drawer.querySelectorAll('.item').forEach((el) => el.classList.toggle('sel', el.dataset.id === id));
      const el = drawer.querySelector(`.item[data-id="${id}"]`);
      if (el) {
        const d = el.closest('details');
        if (d && !d.open) { d.open = true; closedCats.delete(d.querySelector('summary').dataset.cat); }
        el.scrollIntoView({ block: 'nearest' });
      }
    },
    setDetail(c) {
      if (!c) {
        detail.innerHTML = `<div class="empty">点击场景中的构件，或从上方列表选择<br/>双击铺作可逐件分解</div>`;
        return;
      }
      const facts = Object.entries(c.facts).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
      const isDG = c.category === '铺作';
      detail.innerHTML = `
        <div class="d-head"><h3>${c.name}</h3><span class="tag">${c.category}</span></div>
        <dl class="facts">${facts}</dl>
        <p>${c.desc}</p>
        <div class="src">考据：${c.source}</div>
        <div class="btns">
          <button data-act="focus">聚焦</button>
          ${isDG ? `<button class="primary" data-act="detail" id="btnDetail">${api._detailOn ? '合拢铺作' : '分解此铺作'}</button>` : ''}
          <button data-act="close">关闭</button>
        </div>`;
    },
    setDetailButton(onState) {
      const b = detail.querySelector('#btnDetail');
      if (b) { b.textContent = onState ? '合拢铺作' : '分解此铺作'; b.classList.toggle('primary', !onState); }
    },
  };

  api.setTimeline(0);
  api.setExplode(0);
  api.setHour(15);
  return api;
}
