/* ==========================================================================
   掌眼 — 听音层
   翡翠鉴定的"敲击听音"是传统经验法。这里用 Web Audio 做模态合成：
   数个非谐波分音叠加，各自的衰减常数不同，模拟出"清越有余韵"与
   "沉闷无韵"的差别。不是录音，是实时合成的物理近似。
   ========================================================================== */

const AUDIO = (() => {
  let ctx = null;
  let master = null;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return ctx;
  }

  /* 音色档案：分音 [频率, 振幅, 衰减秒]，噪声量，整体包络 */
  const PROFILES = {
    clear: {          // A 货翡翠：清越、余韵长
      name: '清越',
      partials: [[2320, 0.5, 1.15], [3480, 0.28, 0.85], [4650, 0.14, 0.55], [1180, 0.18, 1.35]],
      noise: 0.30, noiseDecay: 0.05, body: 1.6
    },
    dull: {           // B 货：结构疏松，声闷
      name: '沉闷',
      partials: [[880, 0.42, 0.30], [1320, 0.16, 0.18], [620, 0.22, 0.34]],
      noise: 0.55, noiseDecay: 0.07, body: 1.0
    },
    glass: {          // 玻璃：脆而短
      name: '脆短',
      partials: [[3050, 0.55, 0.34], [4900, 0.26, 0.20], [2100, 0.2, 0.28]],
      noise: 0.22, noiseDecay: 0.03, body: 1.1
    },
    wood: {           // 软玉：声沉如叩木
      name: '沉',
      partials: [[540, 0.44, 0.52], [820, 0.18, 0.34], [360, 0.22, 0.62]],
      noise: 0.40, noiseDecay: 0.06, body: 1.0
    },
    mute: {           // 水沫子：发木、发散
      name: '木',
      partials: [[700, 0.36, 0.38], [1040, 0.14, 0.24], [480, 0.2, 0.44]],
      noise: 0.62, noiseDecay: 0.10, body: 1.0
    }
  };

  function noiseBuffer(dur) {
    const n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1);
    return buf;
  }

  function strike(kind) {
    const c = ensure();
    if (!c) return;
    if (c.state === 'suspended') c.resume();

    const p = PROFILES[kind] || PROFILES.clear;
    const t0 = c.currentTime + 0.01;

    // ── 分音 ──
    p.partials.forEach(([freq, amp, dec], i) => {
      const osc = c.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      // 轻微的音高下滑，模拟能量耗散的听感
      osc.frequency.exponentialRampToValueAtTime(freq * 0.985, t0 + dec);

      const g = c.createGain();
      const peak = amp * 0.34;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dec);

      osc.connect(g).connect(master);
      osc.start(t0);
      osc.stop(t0 + dec + 0.05);
    });

    // ── 起振瞬态（敲击的"哒"） ──
    if (p.noise > 0) {
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(p.noiseDecay + 0.02);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = kind === 'dull' || kind === 'mute' ? 1400 : 4200;
      bp.Q.value = 1.1;
      const g = c.createGain();
      g.gain.setValueAtTime(p.noise * 0.28, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + p.noiseDecay);
      src.connect(bp).connect(g).connect(master);
      src.start(t0);
      src.stop(t0 + p.noiseDecay + 0.05);
    }
  }

  /* 供界面绘制波形使用：把包络算成 0–1 的采样序列 */
  function envelope(kind, samples = 160, dur) {
    const p = PROFILES[kind] || PROFILES.clear;
    const span = dur || p.body || 1.6;
    const raw = [];
    for (let i = 0; i < samples; i++) {
      const t = (i / samples) * span;
      let v = 0;
      p.partials.forEach(([freq, amp, dec]) => {
        if (t < dec) v += amp * Math.exp(-t / (dec * 0.45));
      });
      if (t < p.noiseDecay) v += p.noise * 0.7 * (1 - t / p.noiseDecay);
      raw.push(v);
    }
    const max = Math.max.apply(null, raw) || 1;
    return raw.map(v => v / max);
  }

  return { strike, envelope, PROFILES };
})();
