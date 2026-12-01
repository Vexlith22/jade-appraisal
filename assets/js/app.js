/* ==========================================================================
   掌眼 — 交互层
   ========================================================================== */

(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const NUM = ['壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖', '拾'];

  /* 工具元信息 */
  const TOOL_META = {
    loupe: { name: '放大镜 10×', short: '放大镜' },
    uv: { name: '紫外灯 365nm', short: '紫外灯' },
    torch: { name: '强光手电', short: '强光手电' },
    scale: { name: '静水天平', short: '静水天平' },
    sound: { name: '敲击听音', short: '听音' }
  };

  const state = {
    index: 0,               // 当前是第几桩（按游玩位次，不是案卷原始序号）
    order: CASES.map((_, i) => i),  // 本局的鉴定顺序
    activeTool: null,
    used: new Set(),
    results: [],
    locked: false
  };

  /* 当前这一桩的案卷 */
  function currentCase() {
    return CASES[state.order[state.index]];
  }

  /* 洗牌：并避开"相邻两桩同类"（比如连着两件处理货），让节奏有起伏 */
  function shuffleOrder() {
    const kind = (c) =>
      c.truth === 'A' ? 'real'
      : c.truth === 'FAKE' ? 'fake'
      : c.truth === 'OTHER' ? 'other'
      : 'treated';

    let fallback = null;
    for (let attempt = 0; attempt < 80; attempt++) {
      const arr = CASES.map((_, i) => i);
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      if (!fallback) fallback = arr.slice();
      const ok = arr.every((ci, k) => k === 0 || kind(CASES[ci]) !== kind(CASES[arr[k - 1]]));
      if (ok) { state.order = arr; return; }
    }
    state.order = fallback;
  }

  const el = {};

  /* ══════════════ 初始化 ══════════════ */
  function init() {
    el.specimen = $('#specimen');
    el.svgBox = $('#specimen-svg');
    el.loupe = $('#loupe');
    el.loupeInner = $('#loupe-inner');
    el.torchCursor = $('#torch-cursor');
    el.clueList = $('#clue-list');
    el.clueCount = $('#clue-count');
    el.verdictBtn = $('#btn-verdict');
    el.rail = $('#case-rail');

    buildRail();
    buildHowto();
    buildCredits();
    bindEvents();
  }

  /* ══════════════ 屏幕 ══════════════ */
  function showScreen(id) {
    $$('.screen').forEach(s => s.classList.toggle('is-active', s.id === id));
  }

  /* 转场：幕布压下 → 换屏 → 幕布提起 */
  let veiling = false;
  function transitionTo(id, after) {
    const veil = $('#veil');
    if (!veil || veiling) return;
    veiling = true;
    veil.classList.remove('is-open');
    veil.classList.add('is-cover');
    setTimeout(() => {
      showScreen(id);
      try { if (after) after(); } catch (e) { /* 换屏出错也不能把幕布卡住 */ }
      veil.classList.remove('is-cover');
      veil.classList.add('is-open');
      setTimeout(() => {
        veil.classList.remove('is-open');
        veiling = false;
      }, 720);
    }, 480);
  }

  /* ══════════════ 弹层 ══════════════ */
  let lastFocus = null;
  function openModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    lastFocus = document.activeElement;
    m.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    // 聚焦对话框本体，而不是第一个选项——避免"看起来已经选中了"
    const card = m.querySelector('.modal-card');
    if (card) {
      card.setAttribute('tabindex', '-1');
      setTimeout(() => card.focus({ preventScroll: true }), 60);
    }
  }
  function closeModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.remove('is-open');
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function anyModalOpen() {
    return $$('.modal.is-open').length > 0;
  }

  /* ══════════════ 案卷导航 ══════════════ */
  function buildRail() {
    el.rail.innerHTML = CASES.map((_, i) => {
      const c = CASES[state.order[i]];
      return `<li class="rail-item" title="${c.name}">
        <b>${NUM[i]}</b><span>${c.name}</span><i></i>
      </li>`;
    }).join('');
  }

  function paintRail() {
    $$('.rail-item', el.rail).forEach((li, i) => {
      li.classList.remove('current', 'done', 'wrong');
      const r = state.results[i];
      if (r) li.classList.add(r.correct ? 'done' : 'wrong');
      if (i === state.index) li.classList.add('current');
    });
  }

  /* ══════════════ 说明 / 资料 ══════════════ */
  function buildHowto() {
    const box = $('#howto-grid');
    box.innerHTML = HOWTO.map(h => `
      <div class="howto-item">
        <div class="howto-head">
          <svg viewBox="0 0 24 24"><use href="#${h.icon}"/></svg>
          <b>${h.name}</b>
        </div>
        <ul>${h.items.map(t => `<li>${t}</li>`).join('')}</ul>
      </div>`).join('');
  }

  function buildCredits() {
    const box = $('#credits-body');
    box.innerHTML = `
      <h4>依据</h4>
      ${CREDITS.standards.map(([k, v]) => `<div class="std"><b>${k}</b><span>${v}</span></div>`).join('')}
      <h4>主要物理参数</h4>
      ${CREDITS.data.map(([k, v]) => `<div class="data-row"><b>${k}</b><span>${v}</span></div>`).join('')}
      <p style="margin-top:16px">${CREDITS.method}</p>
      <h4>边界与分寸</h4>
      <ul>${CREDITS.limits.map(t => `<li>${t}</li>`).join('')}</ul>`;
  }

  /* ══════════════ 载入案例 ══════════════ */
  function loadCase(i) {
    state.index = i;
    state.activeTool = null;
    state.used = new Set();
    state.locked = false;

    const c = currentCase();

    // 委托单
    $('#case-index').textContent = NUM[i];
    $('#case-state').textContent = '待验';
    $('#case-name').textContent = c.name;
    $('#brief-source').textContent = c.source;
    $('#brief-shape').textContent = c.shapeName;
    $('#brief-size').textContent = c.size;
    $('#brief-cert').textContent = c.cert;
    $('#brief-ask').textContent = c.ask;
    $('#brief-claim').textContent = c.claim;

    // 进度
    $('#case-counter').textContent = `${NUM[i]} / 陆`;
    $('#progress-fill').style.width = `${(i / CASES.length) * 100}%`;

    // 玉器
    el.svgBox.innerHTML = ART.render(c);
    el.loupeInner.innerHTML = ART.loupe(c);
    el.specimen.className = 'specimen';
    el.specimen.style.removeProperty('--mx');
    el.specimen.style.removeProperty('--my');
    // 重新触发入场动画
    el.specimen.style.animation = 'none';
    void el.specimen.offsetWidth;
    el.specimen.style.animation = '';

    // 记录清空
    const hint = $('#stage-hint');
    if (hint) hint.classList.remove('is-hidden');
    el.clueList.innerHTML = `<div class="notes-empty">
      <div class="ne-seal" aria-hidden="true"><span>待</span><span>验</span></div>
      <p>尚未查验</p>
      <p class="dim">拿起任意一件工具，在器身上操作</p></div>`;
    updateClueCount();

    // 工具复位
    $$('.tool').forEach(t => t.classList.remove('is-active', 'is-used'));
    $$('.vchip').forEach(v => v.classList.remove('on'));
    el.verdictBtn.disabled = true;

    paintRail();
  }

  /* ══════════════ 工具 ══════════════ */
  function armTool(key) {
    if (state.locked) return;
    if (state.activeTool === key) { disarm(); return; }

    state.activeTool = key;
    $$('.tool').forEach(t => t.classList.toggle('is-active', t.dataset.tool === key));

    el.specimen.className = 'specimen';
    el.specimen.classList.add('mode-' + key);

    if (key === 'sound') el.specimen.classList.add('is-sound');
    if (key === 'uv') {
      // 紫外灯是开关，点亮即记录
      el.specimen.classList.add('is-uv');
      recordTool('uv');
    }
    if (key === 'torch') {
      // 先把光斑摆在器身正中，第一次移动前不会出现在奇怪的位置
      const box = el.specimen.getBoundingClientRect();
      const cx = box.width / 2, cy = box.height / 2;
      el.specimen.style.setProperty('--mx', cx + 'px');
      el.specimen.style.setProperty('--my', cy + 'px');
      el.torchCursor.style.left = cx + 'px';
      el.torchCursor.style.top = cy + 'px';
      el.specimen.classList.add('is-torch');
    }
  }

  function disarm() {
    state.activeTool = null;
    $$('.tool').forEach(t => t.classList.remove('is-active'));
    el.specimen.className = 'specimen';
  }

  /* 指针位置（相对器身，0–1） */
  function pointerFrac(ev) {
    const r = el.specimen.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)),
      w: r.width,
      h: r.height
    };
  }

  function onPointerMove(ev) {
    const k = state.activeTool;
    if (k !== 'loupe' && k !== 'torch') return;
    const p = pointerFrac(ev);

    if (k === 'loupe') {
      el.specimen.classList.add('is-loupe');
      const s = el.specimen.getBoundingClientRect();
      // 放大镜以指针为圆心跟随（容器左上角为原点）
      const lx = Math.min(s.width - 26, Math.max(26, ev.clientX - s.left));
      const ly = Math.min(s.height - 26, Math.max(26, ev.clientY - s.top));
      el.loupe.style.transform = `translate(${lx}px, ${ly}px) translate(-50%, -50%)`;

      // 显微视野随指针平移
      const bx = Math.min(100, Math.max(0, ((2.4 * p.x - 0.5) / 1.4) * 100));
      const by = Math.min(100, Math.max(0, ((2.4 * p.y - 0.5) / 1.4) * 100));
      el.loupeInner.style.backgroundPosition = `${bx}% ${by}%`;
    }

    if (k === 'torch') {
      const s = el.specimen.getBoundingClientRect();
      el.specimen.style.setProperty('--mx', (ev.clientX - s.left) + 'px');
      el.specimen.style.setProperty('--my', (ev.clientY - s.top) + 'px');
      el.torchCursor.style.left = (ev.clientX - s.left) + 'px';
      el.torchCursor.style.top = (ev.clientY - s.top) + 'px';
    }
  }

  function onPointerLeave() {
    el.specimen.classList.remove('is-loupe');
  }

  /* 点击器身 = 执行一次查验 */
  function onSpecimenClick(ev) {
    const k = state.activeTool;
    if (state.locked) return;
    if (!k) {
      toast('先取一件工具');
      return;
    }
    if (k === 'uv') return; // 已由开关触发

    if (k === 'sound') {
      strike(ev);
      recordTool('sound');
      return;
    }
    if (k === 'scale') {
      if (!state.used.has('scale')) {
        el.specimen.classList.add('is-weighing');
        setTimeout(() => el.specimen.classList.remove('is-weighing'), 1400);
      }
      recordTool('scale');
      return;
    }
    if (k === 'loupe') {
      const box = el.specimen.getBoundingClientRect();
      const flash = document.createElement('div');
      flash.className = 'ripple';
      flash.style.left = (ev.clientX - box.left) + 'px';
      flash.style.top = (ev.clientY - box.top) + 'px';
      flash.style.animationDuration = '.7s';
      el.specimen.appendChild(flash);
      setTimeout(() => flash.remove(), 750);
      recordTool('loupe');
      return;
    }
    if (k === 'torch') {
      recordTool('torch');
    }
  }

  function strike(ev) {
    const c = currentCase();
    const kind = (c.tools.sound && c.tools.sound.kind) || 'clear';
    AUDIO.strike(kind);

    const r = el.specimen.getBoundingClientRect();
    const rip = document.createElement('div');
    rip.className = 'ripple';
    rip.style.left = (ev.clientX - r.left) + 'px';
    rip.style.top = (ev.clientY - r.top) + 'px';
    el.specimen.appendChild(rip);
    setTimeout(() => rip.remove(), 950);
  }

  /* ══════════════ 记录一条查验 ══════════════ */
  function recordTool(key) {
    if (state.used.has(key)) return;
    state.used.add(key);

    const c = currentCase();
    const d = c.tools[key];
    if (!d) return;

    const dur = (AUDIO.PROFILES[d.kind] || AUDIO.PROFILES.clear).body || 1.6;

    const card = document.createElement('article');
    card.className = 'clue' + (d.warn ? ' warn' : '');
    card.innerHTML = `
      <div class="clue-head">
        <span class="clue-title">${d.title}</span>
        <span class="clue-tool">${TOOL_META[key].name}</span>
      </div>
      ${key === 'scale' ? readoutHTML(d) : ''}
      ${key === 'sound' ? `<canvas class="wave"></canvas><div class="wave-meta"><span>0.0s</span><span>${dur.toFixed(1)}s</span></div>` : ''}
      ${d.lines.map(l => `<p>${l}</p>`).join('')}
      <div class="tags">${(d.tags || []).map(t => `<span class="tag">${t}</span>`).join('')}</div>
      ${d.footnote ? `<p class="clue-foot">${d.footnote}</p>` : ''}`;

    // 移除空状态
    const empty = el.clueList.querySelector('.notes-empty');
    if (empty) empty.remove();
    const hint = $('#stage-hint');
    if (hint) hint.classList.add('is-hidden');

    el.clueList.appendChild(card);
    el.clueList.scrollTop = el.clueList.scrollHeight;

    // 工具标记为已用
    const btn = $(`.tool[data-tool="${key}"]`);
    if (btn) btn.classList.add('is-used');
    const chip = $(`.vchip[data-k="${key}"]`);
    if (chip) chip.classList.add('on');

    if (key === 'scale') animateReadout(card, d);
    if (key === 'sound') {
      const cv = card.querySelector('.wave');
      requestAnimationFrame(() => drawWave(cv, d.kind || 'clear'));
    }

    updateClueCount();
    el.verdictBtn.disabled = false;
  }

  function readoutHTML(d) {
    return `
      <div class="readout">
        <div class="readout-item">
          <small>密度 DENSITY</small>
          <b data-count="${d.density}">0.00</b><i>g/cm³</i>
        </div>
        <div class="readout-item">
          <small>折射率 R.I.</small>
          <b data-count="${d.ri}" data-dec="2">0.00</b>
        </div>
      </div>
      <div class="formula">ρ = m ÷ (m − m′) × 0.9982</div>`;
  }

  function animateReadout(card, d) {
    const a = card.querySelector('[data-count]');
    const b = card.querySelectorAll('[data-count]')[1];
    countTo(a, d.density, 2, 900);
    countTo(b, d.ri, 2, 1100);
  }

  function countTo(node, target, dec, dur) {
    if (!node) return;
    let done = false;
    const finish = () => { if (!done) { done = true; node.textContent = target.toFixed(dec); } };
    const t0 = performance.now();
    function tick(now) {
      if (done) return;
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      node.textContent = (target * e).toFixed(dec);
      if (p < 1) requestAnimationFrame(tick);
      else finish();
    }
    requestAnimationFrame(tick);
    // 兜底：页面在后台或 rAF 被节流时，保证最终读数正确
    setTimeout(finish, dur + 200);
  }

  function drawWave(cv, kind) {
    if (!cv || !cv.clientWidth) return;
    const dur = (AUDIO.PROFILES[kind] || AUDIO.PROFILES.clear).body || 1.6;
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const env = AUDIO.envelope(kind, 220, dur);
    const mid = h / 2;

    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(143,191,176,.9)');
    grad.addColorStop(.55, 'rgba(143,191,176,.5)');
    grad.addColorStop(1, 'rgba(143,191,176,.05)');

    ctx.beginPath();
    ctx.moveTo(0, mid);
    env.forEach((v, i) => {
      const x = (i / (env.length - 1)) * w;
      ctx.lineTo(x, mid - v * (h * 0.46));
    });
    for (let i = env.length - 1; i >= 0; i--) {
      const x = (i / (env.length - 1)) * w;
      ctx.lineTo(x, mid + env[i] * (h * 0.46));
    }
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.globalAlpha = .55;
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.beginPath();
    env.forEach((v, i) => {
      const x = (i / (env.length - 1)) * w;
      const y = mid - v * (h * 0.46);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.strokeStyle = 'rgba(207,219,213,.75)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 中线
    ctx.beginPath();
    ctx.moveTo(0, mid);
    ctx.lineTo(w, mid);
    ctx.strokeStyle = 'rgba(207,219,213,.1)';
    ctx.stroke();
  }

  function updateClueCount() {
    el.clueCount.textContent = `${state.used.size} / 5`;
  }

  /* ══════════════ 结论 ══════════════ */
  function openVerdict() {
    if (state.locked) return;
    if (state.used.size === 0) { toast('先去查验'); return; }
    const box = $('#verdict-options');
    box.innerHTML = VERDICTS.map(v => `
      <button class="verdict-opt" data-v="${v.id}">
        <span class="verdict-mark">${v.mark}</span>
        <span><b>${v.label}</b><small>${v.sub}</small></span>
      </button>`).join('');
    openModal('modal-verdict');
  }

  function submitVerdict(id) {
    const c = currentCase();
    const correct = id === c.truth;
    state.locked = true;
    state.results[state.index] = {
      chosen: id,
      correct,
      tools: state.used.size
    };
    closeModal('modal-verdict');
    showReveal(c, id, correct);
    paintRail();
    const st = $('#case-state');
    if (st) st.textContent = correct ? '已验' : '存疑';
  }

  function showReveal(c, chosenId, correct) {
    const truth = VERDICTS.find(v => v.id === c.truth);
    const chosen = VERDICTS.find(v => v.id === chosenId);

    const mark = $('#reveal-mark');
    mark.textContent = truth.mark;
    mark.className = 'reveal-mark ' + (correct ? 'ok' : 'no');

    $('#reveal-verdict').textContent = '鉴定结论 · ' + truth.label.toUpperCase();
    $('#reveal-title').textContent = c.reveal.summary;

    const statusLine = correct
      ? `<p class="reveal-status ok">判断正确 — 你用了 ${state.used.size} 件工具。</p>`
      : `<p class="reveal-status no">判断有误 — 你选的是「${chosen.label} · ${chosen.sub}」。</p>`;

    $('#reveal-body').innerHTML = `
      ${statusLine}
      <p class="reveal-because">${c.reveal.because}</p>
      ${c.reveal.points.map(([k, v]) => `
        <p class="point"><span class="point-k">${k}</span><span class="point-v">${v}</span></p>`).join('')}`;

    $('#reveal-note').innerHTML = `
      <span class="tagline">掌眼笔记 · ${c.reveal.note.tag}</span>
      <h5>${c.reveal.note.title}</h5>
      <p>${c.reveal.note.body}</p>`;

    const btn = $('#btn-reveal-next');
    btn.textContent = state.index + 1 >= CASES.length ? '查看鉴定结果' : '下一桩委托';

    openModal('modal-reveal');
  }

  function nextCase() {
    closeModal('modal-reveal');
    if (state.index + 1 >= CASES.length) {
      finish();
      return;
    }
    setTimeout(() => loadCase(state.index + 1), 240);
  }

  /* ══════════════ 结业 ══════════════ */
  function finish() {
    const results = state.results;
    const correctCount = results.filter(r => r && r.correct).length;
    const toolsTotal = results.reduce((s, r) => s + (r ? r.tools : 0), 0);
    const correctTools = results.filter(r => r && r.correct).map(r => r.tools);
    const avg = correctTools.length ? correctTools.reduce((a, b) => a + b, 0) / correctTools.length : 0;

    const rank = RANKS.find(r => correctCount >= r.min) || RANKS[RANKS.length - 1];

    $('#final-rank').textContent = rank.name;
    $('#final-detail').textContent = rank.desc;
    $('#stat-correct').textContent = `${correctCount} / ${CASES.length}`;
    $('#stat-tools').textContent = toolsTotal;

    let eye = '—';
    if (correctTools.length === 0) eye = '未成';
    else if (avg <= 1.5) eye = '一眼定乾坤';
    else if (avg <= 3) eye = '按部就班';
    else eye = '反复求证';
    $('#stat-eye').textContent = eye;

    $('#final-cards').innerHTML = state.order.map((ci, i) => {
      const c = CASES[ci];
      const r = results[i] || { correct: false };
      return `<div class="note-card ${r.correct ? '' : 'wrong'}">
        <span class="nc-tag">${r.correct ? '已验' : '存疑'} · ${c.reveal.note.tag}</span>
        <h5>${c.reveal.note.title}</h5>
        <p>${c.reveal.note.body}</p>
      </div>`;
    }).join('');

    showScreen('screen-final');
    setTimeout(() => $('#screen-final').scrollTop = 0, 30);
  }

  /* ══════════════ 提示 ══════════════ */
  let toastTimer = null;
  function toast(msg) {
    let t = $('#toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.className = 'toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-show'), 1600);
  }

  /* ══════════════ 事件绑定 ══════════════ */
  function bindEvents() {
    $('#btn-start').addEventListener('click', () => {
      AUDIO.strike('clear');
      shuffleOrder();
      buildRail();          // 案卷顺序变了，左侧导航的提示文字要跟着重建
      transitionTo('screen-desk', () => {
        loadCase(0);
        const desk = $('#screen-desk');
        desk.classList.add('is-entering');
        setTimeout(() => desk.classList.remove('is-entering'), 1000);
      });
    });
    $('#btn-brief').addEventListener('click', () => openModal('modal-brief'));
    $('#btn-brief-close').addEventListener('click', () => closeModal('modal-brief'));

    $('#btn-credits').addEventListener('click', () => openModal('modal-credits'));
    $('#btn-credits-close').addEventListener('click', () => closeModal('modal-credits'));
    $('#btn-again').addEventListener('click', resetAll);
    $('#btn-reset').addEventListener('click', () => {
      if (window.confirm('重新开始？当前进度会清空。')) resetAll();
    });

    // 工具
    $$('.tool').forEach(btn => {
      btn.addEventListener('click', () => armTool(btn.dataset.tool));
    });

    // 器身
    el.specimen.addEventListener('pointermove', onPointerMove);
    el.specimen.addEventListener('pointerleave', onPointerLeave);
    el.specimen.addEventListener('click', onSpecimenClick);

    // 结论
    el.verdictBtn.addEventListener('click', openVerdict);
    $('#btn-verdict-cancel').addEventListener('click', () => closeModal('modal-verdict'));
    $('#verdict-options').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-v]');
      if (btn) submitVerdict(btn.dataset.v);
    });
    $('#btn-reveal-next').addEventListener('click', nextCase);

    // 弹层遮罩点击关闭
    $$('.modal').forEach(m => {
      m.addEventListener('click', (e) => {
        if (e.target === m && m.id !== 'modal-reveal' && m.id !== 'modal-verdict') {
          closeModal(m.id);
        }
      });
    });

    // 键盘
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && anyModalOpen()) {
        const m = $$('.modal.is-open').pop();
        if (m && m.id !== 'modal-reveal') closeModal(m.id);
        return;
      }
      if (anyModalOpen()) return;

      const idx = ['1', '2', '3', '4', '5'].indexOf(e.key);
      if (idx > -1 && $('#screen-desk').classList.contains('is-active')) {
        armTool(Object.keys(TOOL_META)[idx]);
      }
      if (e.key === 'Enter' && !el.verdictBtn.disabled && $('#screen-desk').classList.contains('is-active')) {
        openVerdict();
      }
    });
  }

  function resetAll() {
    state.index = 0;
    state.activeTool = null;
    state.used = new Set();
    state.results = [];
    state.locked = false;
    shuffleOrder();
    $$('.modal').forEach(m => m.classList.remove('is-open'));
    document.body.style.overflow = '';
    $('#progress-fill').style.width = '0%';
    $('#case-counter').textContent = '壹 / 陆';
    buildRail();
    transitionTo('screen-intro');
  }

  /* 启动 */
  function boot() {
    init();
    // 支持直接跳转：#c3 打开案卷 c3（方便演示与自查）
    const m = /^#c(\d)$/.exec(location.hash || '');
    if (m) {
      const ci = CASES.findIndex(x => x.id === 'c' + m[1]);
      const pos = state.order.indexOf(ci);
      if (ci >= 0 && pos >= 0) {
        showScreen('screen-desk');
        loadCase(pos);
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
