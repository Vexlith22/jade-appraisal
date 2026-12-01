/* ==========================================================================
   掌眼 — 绘制层
   玉器不使用照片，全部由程序化 SVG 生成：器形 + 玉质渐变 + 内部结构。
   放大镜内的"显微视野"亦为程序生成，对应各案例的真实结构特征。
   ========================================================================== */

const ART = (() => {

  /* ---- 伪随机：固定种子，保证每次渲染一致 ---- */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  const f = (n) => Math.round(n * 100) / 100;

  /* 压暗一个颜色：白玉这类浅色料，暗部若还用自身颜色就等于没画 */
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(((n >> 16) & 255) * amt);
    const g = Math.round(((n >> 8) & 255) * amt);
    const b = Math.round((n & 255) * amt);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  function circlePath(cx, cy, r) {
    return `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`;
  }
  function ellipsePath(cx, cy, rx, ry) {
    return `M${cx - rx},${cy}a${rx},${ry} 0 1,0 ${2 * rx},0a${rx},${ry} 0 1,0 ${-2 * rx},0Z`;
  }
  function roundRect(x, y, w, h, r) {
    return `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0,1 ${r},${r}v${h - 2 * r}` +
           `a${r},${r} 0 0,1 ${-r},${r}h${-(w - 2 * r)}a${r},${r} 0 0,1 ${-r},${-r}` +
           `v${-(h - 2 * r)}a${r},${r} 0 0,1 ${r},${-r}Z`;
  }

  const CICADA =
    'M200 56C216 56 228 64 231 78C248 84 262 100 264 122C266 148 258 158 258 178' +
    'C258 216 244 270 216 307L200 321L184 307C156 270 142 216 142 178' +
    'C142 158 134 148 136 122C138 100 152 84 169 78C172 64 184 56 200 56Z';

  /* ---- 器形定义 ----
     gradR：径向渐变的半径（相对 400×400 外框）。器形大小不同，
     必须按器形标定，否则渐变永远走不到深色那一档，玉色就会发白。
     fit：图形在 400×400 画布里只占一半左右，按器形放大填充率，
     否则容器再大，物件看着还是小。 */
  const SHAPES = {
    donut: () => ({
      outer: circlePath(200, 200, 112),
      hole: circlePath(200, 200, 33),
      spec: { cx: 158, cy: 150, rx: 66, ry: 52, rot: -24 },
      gradR: 41, fit: 1.36
    }),
    bangle: () => ({
      outer: ellipsePath(200, 200, 119, 111),
      hole: ellipsePath(200, 200, 85, 78),
      spec: { cx: 150, cy: 148, rx: 62, ry: 44, rot: -28 },
      tilt: -7,
      gradR: 42, fit: 1.26
    }),
    cabochon: () => ({
      outer: ellipsePath(200, 202, 103, 79),
      spec: { cx: 166, cy: 165, rx: 52, ry: 33, rot: -22 },
      gradR: 38, fit: 1.52
    }),
    pendant: () => ({
      outer: roundRect(134, 96, 132, 196, 15),
      hole: circlePath(200, 120, 5.4),
      spec: { cx: 170, cy: 150, rx: 40, ry: 62, rot: 8 },
      gradR: 47, fit: 1.3
    }),
    cicada: () => ({
      outer: CICADA,
      spec: { cx: 176, cy: 140, rx: 34, ry: 56, rot: -14 },
      gradR: 44, fit: 1.2
    })
  };

  /* 抖动网格：用来画"网"，比随机短线更像晶体边界的连通结构 */
  function netSegments(x0, y0, w, h, cols, rows, r, wobble) {
    const pts = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        pts.push([
          x0 + (i / cols) * w + (r() - 0.5) * wobble,
          y0 + (j / rows) * h + (r() - 0.5) * wobble
        ]);
      }
    }
    const at = (i, j) => pts[j * (cols + 1) + i];
    const segs = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        if (i < cols) segs.push([at(i, j), at(i + 1, j)]);
        if (j < rows) segs.push([at(i, j), at(i, j + 1)]);
      }
    }
    return segs;
  }

  /* ---- 内部结构（在 400×400 坐标内，随器形裁切） ---- */
  function texture(kind, c, R, scale = 1) {
    const r = rng(c.art.seed);
    const out = [];
    const S = (n) => f((200 + (r() - 0.5) * 300 * scale) );

    const px = () => 200 + (r() - 0.5) * 260;
    const py = () => 200 + (r() - 0.5) * 260;

    switch (kind) {
      case 'cotton': {
        for (let i = 0; i < 9; i++) {
          const cx = px(), cy = py(), rx = 14 + r() * 30, ry = rx * (0.5 + r() * 0.6);
          out.push(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}"
            fill="#ffffff" opacity="${f(0.16 + r() * 0.16)}"
            transform="rotate(${f(r() * 180)} ${f(cx)} ${f(cy)})" filter="url(#soft)"/>`);
        }
        for (let i = 0; i < 4; i++) {
          const cx = px(), cy = py(), rx = 18 + r() * 26;
          out.push(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(rx * 0.6)}"
            fill="#2E5147" opacity="${f(0.10 + r() * 0.10)}"
            transform="rotate(${f(r() * 180)} ${f(cx)} ${f(cy)})" filter="url(#soft)"/>`);
        }
        break;
      }
      case 'crackle': {
        // 酸蚀网纹：连通的网状沟渠，纹界圆钝（细，不能像裂纹）
        const segs = netSegments(-30, -30, 460, 460, 9, 9, r, 44);
        segs.forEach(([p, q]) => {
          const mx = (p[0] + q[0]) / 2 + (r() - 0.5) * 14;
          const my = (p[1] + q[1]) / 2 + (r() - 0.5) * 14;
          const d = `M${f(p[0])},${f(p[1])}Q${f(mx)},${f(my)} ${f(q[0])},${f(q[1])}`;
          const w = 0.7 + r() * 0.7;
          out.push(`<path d="${d}" fill="none" stroke="#f2fffa"
            stroke-opacity="${f(0.09 + r() * 0.09)}" stroke-width="${f(w)}" stroke-linecap="round"/>`);
          out.push(`<path d="${d}" fill="none" stroke="#0a1a14"
            stroke-opacity=".11" stroke-width="${f(w)}" stroke-linecap="round" transform="translate(0 1.4)"/>`);
        });
        break;
      }
      case 'dye': {
        // 染色：颜色沿裂隙呈丝网状
        for (let i = 0; i < 16; i++) {
          const x1 = px(), y1 = py();
          let d = `M${f(x1)},${f(y1)}`;
          let x = x1, y = y1;
          for (let k = 0; k < 3; k++) {
            x += (r() - 0.5) * 70; y += (r() - 0.5) * 70;
            d += `Q${f(x + 14)},${f(y - 14)} ${f(x)},${f(y)}`;
          }
          out.push(`<path d="${d}" fill="none" stroke="#0b3a22" stroke-opacity="${f(0.3 + r() * 0.3)}"
            stroke-width="${f(1.4 + r() * 2.4)}" stroke-linecap="round"/>`);
        }
        for (let i = 0; i < 5; i++) {
          const cx = px(), cy = py(), rr = 12 + r() * 22;
          out.push(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rr)}" ry="${f(rr * 0.7)}"
            fill="#0d2f1d" opacity="${f(0.12 + r() * 0.14)}" filter="url(#soft)"/>`);
        }
        break;
      }
      case 'snow': {
        for (let i = 0; i < 130; i++) {
          const cx = px(), cy = py(), rr = 1.2 + r() * 3.4;
          out.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(rr)}" fill="#ffffff"
            opacity="${f(0.22 + r() * 0.42)}"/>`);
        }
        for (let i = 0; i < 7; i++) {
          const cx = px(), cy = py(), rr = 16 + r() * 22;
          out.push(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rr)}" ry="${f(rr * 0.72)}"
            fill="#ffffff" opacity="${f(0.13 + r() * 0.12)}" filter="url(#soft)"/>`);
        }
        break;
      }
      case 'bubble': {
        for (let i = 0; i < 11; i++) {
          const cx = px(), cy = py(), rr = 2.6 + r() * 5.4;
          out.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(rr)}" fill="none"
            stroke="#ffffff" stroke-opacity="${f(0.4 + r() * 0.35)}" stroke-width="1.1"/>`);
          out.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(rr)}" fill="#001a0c" opacity=".1"/>`);
        }
        out.push(`<path d="M150,240 Q200,196 258,236 Q212,222 150,240Z" fill="#ffffff" opacity=".07"/>`);
        out.push(`<path d="M168,262 Q216,232 262,268 Q210,252 168,262Z" fill="#0a2a18" opacity=".10"/>`);
        break;
      }
      case 'fiber': {
        for (let i = 0; i < 180; i++) {
          const cx = px(), cy = py();
          const len = 5 + r() * 11, ang = r() * Math.PI * 2;
          out.push(`<path d="M${f(cx)},${f(cy)}L${f(cx + Math.cos(ang) * len)},${f(cy + Math.sin(ang) * len)}"
            stroke="#ffffff" stroke-opacity="${f(0.10 + r() * 0.16)}"
            stroke-width="${f(0.8 + r() * 0.7)}" stroke-linecap="round"/>`);
        }
        break;
      }
    }
    return out.join('');
  }

  /* ---- 主渲染 ---- */
  function render(c) {
    const a = c.art;
    const sh = SHAPES[a.shape]();
    const R = rng(a.seed);
    const uid = c.id;
    const scale = (a.small ? 0.78 : 1) * (sh.fit || 1);
    const tilt = sh.tilt || 0;

    const clipD = sh.hole ? sh.outer + sh.hole : sh.outer;
    const lum = 0.55 + (a.texture === 'fiber' ? 0.35 : 0);
    const edgeCol = shade(a.core, 0.5);   // 真正的暗部
    const deepCol = shade(a.core, 0.3);

    const defs = `
      <defs>
        <radialGradient id="body-${uid}" cx="36%" cy="28%" r="${sh.gradR || 41}%">
          <stop offset="0%"   stop-color="${a.hi}"  stop-opacity=".92"/>
          <stop offset="24%"  stop-color="${a.base}"/>
          <stop offset="62%"  stop-color="${a.base}"/>
          <stop offset="90%"  stop-color="${a.core}" stop-opacity=".95"/>
          <stop offset="100%" stop-color="${a.core}"/>
        </radialGradient>
        <radialGradient id="spec-${uid}" cx="50%" cy="50%" r="50%">
          <stop offset="0%"   stop-color="#ffffff" stop-opacity=".5"/>
          <stop offset="48%"  stop-color="#ffffff" stop-opacity=".14"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="spec2-${uid}" cx="50%" cy="50%" r="50%">
          <stop offset="0%"   stop-color="#ffffff" stop-opacity=".78"/>
          <stop offset="46%"  stop-color="#ffffff" stop-opacity=".22"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="band-${uid}" cx="50%" cy="50%" r="50%">
          <stop offset="0%"   stop-color="${a.hi}" stop-opacity=".22"/>
          <stop offset="100%" stop-color="${a.hi}" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="inner-${uid}" cx="50%" cy="50%" r="50%">
          <stop offset="58%"  stop-color="${edgeCol}" stop-opacity="0"/>
          <stop offset="100%" stop-color="${edgeCol}" stop-opacity=".55"/>
        </radialGradient>
        <radialGradient id="core-${uid}" cx="62%" cy="70%" r="52%">
          <stop offset="0%"   stop-color="${a.hi}" stop-opacity=".16"/>
          <stop offset="100%" stop-color="${a.hi}" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="rim-${uid}" x1="0.1" y1="0" x2="0.55" y2="1">
          <stop offset="0%"   stop-color="#ffffff" stop-opacity=".62"/>
          <stop offset="30%"  stop-color="#ffffff" stop-opacity=".10"/>
          <stop offset="66%"  stop-color="${edgeCol}" stop-opacity=".16"/>
          <stop offset="100%" stop-color="${edgeCol}" stop-opacity=".55"/>
        </linearGradient>
        <!-- 滤镜作用区必须放宽：默认只有外框 120%，模糊会被裁成硬边方形 -->
        <filter id="soft" x="-70%" y="-70%" width="240%" height="240%">
          <feGaussianBlur stdDeviation="9"/>
        </filter>
        <filter id="soft2" x="-70%" y="-70%" width="240%" height="240%">
          <feGaussianBlur stdDeviation="4"/>
        </filter>
        <filter id="glow-${uid}" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="12"/>
        </filter>
        <filter id="grain-${uid}" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="1.15" numOctaves="2"
                        seed="${a.seed}" stitchTiles="stitch"/>
          <feColorMatrix type="saturate" values="0"/>
        </filter>
        <clipPath id="clip-${uid}">
          <path d="${clipD}" clip-rule="evenodd"/>
        </clipPath>
      </defs>`;

    const textures = `<g clip-path="url(#clip-${uid})">${texture(a.texture, c, R)}</g>`;

    // 色带：打破"正圆对称"的塑料感
    const band = `<g clip-path="url(#clip-${uid})">
        <ellipse cx="${170 + R() * 60}" cy="${150 + R() * 40}" rx="${86 + R() * 30}" ry="${50 + R() * 26}"
                 fill="url(#band-${uid})" filter="url(#soft)"
                 transform="rotate(${-24 + R() * 48} 200 200)"/>
      </g>`;

    // 表面细颗粒：让它像石头，而不是塑料
    const grain = `<g clip-path="url(#clip-${uid})">
        <rect x="0" y="0" width="400" height="400" filter="url(#grain-${uid})"
              opacity=".11" style="mix-blend-mode:overlay"/>
      </g>`;

    // 紫外荧光（B 货注胶 / 染色残留）—— 只在紫外灯下可见
    const fluor = a.fluoresce
      ? `<g class="fluor" style="--f:${a.fluoresce}" clip-path="url(#clip-${uid})"
            filter="url(#glow-${uid})">
           <ellipse cx="200" cy="200" rx="110" ry="104" fill="#7f9cff" opacity=".55"/>
           <ellipse cx="176" cy="182" rx="58" ry="46" fill="#b9c8ff" opacity=".5"/>
           <ellipse cx="238" cy="232" rx="44" ry="38" fill="#9fb2ff" opacity=".45"/>
           <path d="${sh.outer}" fill="none" stroke="#cdd8ff" stroke-width="7" opacity=".6"/>
         </g>`
      : '';

    const cicadaDetail = a.shape === 'cicada' ? `
      <g clip-path="url(#clip-${uid})">
        <path d="M167,78C176,98 224,98 233,78" fill="none" stroke="${edgeCol}" stroke-width="2.6" stroke-opacity=".5" stroke-linecap="round"/>
        <circle cx="178" cy="72" r="7.6" fill="${edgeCol}" opacity=".55"/>
        <circle cx="222" cy="72" r="7.6" fill="${edgeCol}" opacity=".55"/>
        <path d="M200,102V310" stroke="${edgeCol}" stroke-width="2.2" stroke-opacity=".42" stroke-linecap="round"/>
        <path d="M186,122C175,182 176,248 190,292" fill="none" stroke="${edgeCol}" stroke-width="1.8" stroke-opacity=".3"/>
        <path d="M214,122C225,182 224,248 210,292" fill="none" stroke="${edgeCol}" stroke-width="1.8" stroke-opacity=".3"/>
        <path d="M164,98C180,116 220,116 236,98" fill="none" stroke="${edgeCol}" stroke-width="1.6" stroke-opacity=".34"/>
        <path d="M146,116L146,178" stroke="${edgeCol}" stroke-width="1.6" stroke-opacity=".26"/>
        <path d="M254,116L254,178" stroke="${edgeCol}" stroke-width="1.6" stroke-opacity=".26"/>
      </g>` : '';

    const pendantDetail = a.shape === 'pendant' ? `
      <g opacity=".55">
        <path d="M200,0V114" stroke="#6E7A86" stroke-width="1.4" stroke-opacity=".5"/>
        <path d="M200,104l-5,7 5,5 5-5z" fill="#8A6B3F" opacity=".75"/>
      </g>` : '';

    return `
      <svg viewBox="0 0 400 400" class="jade-svg" xmlns="http://www.w3.org/2000/svg">
        ${defs}
        <g transform="translate(200 200) scale(${scale}) rotate(${tilt}) translate(-200 -200)">
          ${pendantDetail}
          <path d="${clipD}" fill="url(#body-${uid})" fill-rule="evenodd"/>
          ${band}
          ${textures}
          ${cicadaDetail}
          <g clip-path="url(#clip-${uid})">
            <!-- 内缘与底部的暗部，做出厚度与钻孔的感觉 -->
            <path d="${sh.outer}" fill="none" stroke="${deepCol}" stroke-opacity=".5" stroke-width="20" filter="url(#soft2)"/>
            ${sh.hole ? `<path d="${sh.hole}" fill="none" stroke="${deepCol}" stroke-opacity=".6" stroke-width="16" filter="url(#soft2)"/>` : ''}
            <ellipse cx="200" cy="322" rx="120" ry="42" fill="${deepCol}" opacity=".34" filter="url(#soft)"/>
            <!-- 主高光 + 一点锐高光 -->
            <ellipse cx="${sh.spec.cx}" cy="${sh.spec.cy}" rx="${sh.spec.rx}" ry="${sh.spec.ry}"
                     fill="url(#spec-${uid})"
                     transform="rotate(${sh.spec.rot} ${sh.spec.cx} ${sh.spec.cy})"/>
            <ellipse cx="${sh.spec.cx + sh.spec.rx * 0.16}" cy="${sh.spec.cy - sh.spec.ry * 0.1}"
                     rx="${sh.spec.rx * 0.17}" ry="${sh.spec.ry * 0.17}"
                     fill="url(#spec2-${uid})" transform="rotate(${sh.spec.rot} ${sh.spec.cx} ${sh.spec.cy})"/>
            <path d="${sh.outer}" fill="url(#inner-${uid})" fill-opacity="${lum > 0.6 ? 0.26 : 0.44}"/>
            <path d="${sh.outer}" fill="url(#core-${uid})" fill-opacity=".34"/>
          </g>
          ${grain}
          <path d="${clipD}" fill="none" fill-rule="evenodd" stroke="url(#rim-${uid})" stroke-width="3.4"/>
          <path d="${clipD}" fill="none" fill-rule="evenodd" stroke="${a.hi}" stroke-opacity=".26" stroke-width="1"/>
          ${fluor}
        </g>
      </svg>`;
  }

  /* ---- 放大镜内的显微视野 ---- */
  function loupe(c) {
    const a = c.art;
    const r = rng(a.seed + 99);
    const px = () => 20 + r() * 160;
    const py = () => 20 + r() * 160;
    const g = [];
    g.push(`<rect width="200" height="200" fill="${a.base}"/>`);
    g.push(`<rect width="200" height="200" fill="url(#lg-${c.id})"/>`);

    switch (a.texture) {
      case 'cotton':
        for (let i = 0; i < 7; i++) {
          const cx = px(), cy = py(), rr = 14 + r() * 30;
          g.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rr}" ry="${rr * .6}" fill="#fff" opacity="${.16 + r() * .16}" filter="url(#lbs)"/>`);
        }
        // 翠性：片状解理反光
        for (let i = 0; i < 16; i++) {
          const cx = px(), cy = py(), w = 5 + r() * 13, h = 1.4 + r() * 1.6;
          g.push(`<ellipse cx="${cx}" cy="${cy}" rx="${w}" ry="${h}" fill="#ffffff" opacity="${.22 + r() * .4}"
            transform="rotate(${r() * 180} ${cx} ${cy})"/>`);
          g.push(`<ellipse cx="${cx}" cy="${cy}" rx="${w * .55}" ry="${h * 1.5}" fill="#eafff8" opacity=".5"
            transform="rotate(${r() * 180} ${cx} ${cy})"/>`);
        }
        break;

      case 'crackle':
        netSegments(-14, -14, 228, 228, 5, 5, r, 34).forEach(([p, q]) => {
          const mx = (p[0] + q[0]) / 2 + (r() - .5) * 16;
          const my = (p[1] + q[1]) / 2 + (r() - .5) * 16;
          const d = `M${p[0].toFixed(1)},${p[1].toFixed(1)}Q${mx.toFixed(1)},${my.toFixed(1)} ${q[0].toFixed(1)},${q[1].toFixed(1)}`;
          g.push(`<path d="${d}" fill="none" stroke="#0b2018" stroke-opacity=".42" stroke-width="${(2.6 + r() * 1.8).toFixed(1)}" stroke-linecap="round" filter="url(#lbs)"/>`);
          g.push(`<path d="${d}" fill="none" stroke="#eafff8" stroke-opacity=".42" stroke-width="${(1.2 + r() * .8).toFixed(1)}" stroke-linecap="round" transform="translate(0 -1.6)"/>`);
        });
        for (let i = 0; i < 7; i++) {
          const cx = px(), cy = py();
          g.push(`<ellipse cx="${cx}" cy="${cy}" rx="${6 + r() * 12}" ry="${5 + r() * 10}" fill="#08170f" opacity=".16" filter="url(#lbs)"/>`);
        }
        break;

      case 'dye':
        for (let i = 0; i < 12; i++) {
          const x1 = px(), y1 = py();
          let d = `M${x1},${y1}`, x = x1, y = y1;
          for (let k = 0; k < 3; k++) {
            x += (r() - .5) * 60; y += (r() - .5) * 60;
            d += `Q${x + 12},${y - 12} ${x},${y}`;
          }
          g.push(`<path d="${d}" fill="none" stroke="#0a3a20" stroke-opacity=".72" stroke-width="${2 + r() * 3}" stroke-linecap="round"/>`);
          g.push(`<path d="${d}" fill="none" stroke="#6dff9f" stroke-opacity=".2" stroke-width="${6 + r() * 4}" stroke-linecap="round" filter="url(#lbs)"/>`);
        }
        break;

      case 'snow':
        for (let i = 0; i < 170; i++) {
          const cx = px(), cy = py(), rr = 1.5 + r() * 4.6;
          g.push(`<circle cx="${cx}" cy="${cy}" r="${rr}" fill="#fff" opacity="${.35 + r() * .5}"/>`);
          g.push(`<circle cx="${cx}" cy="${cy}" r="${rr}" fill="none" stroke="#cfe6dd" stroke-opacity=".5" stroke-width=".8"/>`);
        }
        for (let i = 0; i < 5; i++) {
          const cx = px(), cy = py(), rr = 22 + r() * 26;
          g.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rr}" ry="${rr * .68}" fill="#fff" opacity=".24" filter="url(#lbs)"/>`);
        }
        break;

      case 'bubble':
        for (let i = 0; i < 8; i++) {
          const cx = px(), cy = py(), rr = 5 + r() * 13;
          g.push(`<circle cx="${cx}" cy="${cy}" r="${rr}" fill="#0d3b25" opacity=".35"/>`);
          g.push(`<circle cx="${cx}" cy="${cy}" r="${rr}" fill="none" stroke="#eafff2" stroke-opacity=".85" stroke-width="2.2"/>`);
          g.push(`<circle cx="${cx - rr * .32}" cy="${cy - rr * .32}" r="${rr * .26}" fill="#fff" opacity=".8"/>`);
        }
        g.push(`<path d="M8,150 Q70,110 130,146 Q180,172 196,132" fill="none" stroke="#ffffff" stroke-opacity=".3" stroke-width="7" stroke-linecap="round"/>`);
        g.push(`<path d="M8,158 Q70,118 130,154 Q180,180 196,140" fill="none" stroke="#04210f" stroke-opacity=".18" stroke-width="5" stroke-linecap="round"/>`);
        break;

      case 'fiber':
        for (let i = 0; i < 240; i++) {
          const cx = px(), cy = py(), len = 7 + r() * 15, ang = r() * Math.PI * 2;
          g.push(`<path d="M${cx},${cy}L${cx + Math.cos(ang) * len},${cy + Math.sin(ang) * len}" stroke="#ffffff" stroke-opacity="${.22 + r() * .34}" stroke-width="${1 + r() * 1.1}" stroke-linecap="round"/>`);
        }
        for (let i = 0; i < 40; i++) {
          const cx = px(), cy = py(), rr = 1.2 + r() * 2.4;
          g.push(`<circle cx="${cx}" cy="${cy}" r="${rr}" fill="#8d7f5e" opacity=".3"/>`);
        }
        break;
    }

    return `<svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="lg-${c.id}" cx="40%" cy="32%" r="78%">
          <stop offset="0%" stop-color="${a.hi}" stop-opacity=".5"/>
          <stop offset="100%" stop-color="${a.core}" stop-opacity=".45"/>
        </radialGradient>
        <filter id="lbs" x="-70%" y="-70%" width="240%" height="240%">
          <feGaussianBlur stdDeviation="6"/>
        </filter>
      </defs>
      ${g.join('')}
    </svg>`;
  }

  return { render, loupe };
})();
