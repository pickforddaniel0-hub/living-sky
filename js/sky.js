// ============ The living sky: one canvas, redrawn every frame ============
const Sky = (() => {
  const canvas = document.getElementById('sky');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1;

  // ---------- small helpers ----------
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (c1, c2, t) => c1.map((v, i) => v + (c2[i] - v) * t);
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- sky colours by sun elevation (-1 night … 1 noon) ----------
  // each key: [elevation, top, middle, bottom]
  const KEYS = [
    [-1.0, '#1f2b55', '#2f3f72', '#4b5c92'],
    [-0.12, '#36478a', '#7468a6', '#e09aa6'],
    [0.02, '#5b7fd0', '#f0a9a4', '#ffd08f'],
    [0.2, '#5b9cf2', '#a8cdf7', '#ffe6c7'],
    [0.6, '#3f8ff1', '#8fc3ff', '#dcedff'],
  ].map(([e, ...c]) => [e, ...c.map(hex)]);

  function skyColors(elev) {
    if (elev <= KEYS[0][0]) return KEYS[0].slice(1);
    for (let i = 1; i < KEYS.length; i++) {
      if (elev <= KEYS[i][0]) {
        const a = KEYS[i - 1], b = KEYS[i];
        const t = smooth(a[0], b[0], elev);
        return [1, 2, 3].map((k) => mix(a[k], b[k], t));
      }
    }
    return KEYS[KEYS.length - 1].slice(1);
  }

  // ---------- state: `cur` eases toward `target`, so every change is a smooth transition ----------
  const base = { elev: 0.6, sunX: 0.5, cloud: 0.2, rain: 0, snow: 0, storm: 0, fog: 0, wind: 10, dir: 1 };
  const cur = { ...base };
  let target = { ...base };

  function set(next, instant = false) {
    target = { ...target, ...next };
    if (instant) Object.assign(cur, target);
  }

  // ---------- stars ----------
  const stars = Array.from({ length: 240 }, () => ({
    x: Math.random(), y: Math.random() * 0.75, r: rand(0.4, 1.5), tw: rand(0, Math.PI * 2), sp: rand(0.6, 2.2),
  }));

  // ---------- clouds: built from soft puffs, pre-rendered to small canvases ----------
  const CLOUDS = 28;
  const clouds = Array.from({ length: CLOUDS }, (_, i) => makeCloud(i));

  function makeCloud(i) {
    const z = rand(0.35, 1);                     // depth: far clouds are smaller and slower
    const w = rand(220, 460) * z;
    const h = w * rand(0.36, 0.5);
    const puffs = [];
    const n = 9 + ((Math.random() * 6) | 0);
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1);
      const px = lerp(0.18, 0.82, t) * w + rand(-0.05, 0.05) * w;
      const arch = Math.sin(t * Math.PI);          // taller in the middle
      const r = (0.17 + arch * 0.17 + rand(-0.03, 0.04)) * w * 0.7;
      const py = h * 0.78 - arch * h * 0.32 - r * 0.35 + rand(-0.04, 0.04) * h;
      puffs.push([px, py, r]);
    }
    return {
      i, z, w, h, puffs,
      x: Math.random(), y: rand(0.02, 0.55) * (0.5 + z * 0.6),
      alpha: 0, img: null, tintKey: '',
    };
  }

  function renderCloud(c, top, bottom, glow) {
    const pad = 40;
    const cv = c.img || document.createElement('canvas');
    cv.width = Math.ceil(c.w + pad * 2);
    cv.height = Math.ceil(c.h + pad * 2);
    const g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    g.filter = `blur(${(3 + (1 - c.z) * 4).toFixed(1)}px)`;
    // 1) the shape, darker underneath
    for (const [x, y, r] of c.puffs) {
      const grd = g.createLinearGradient(0, y - r, 0, y + r);
      grd.addColorStop(0, rgb(top));
      grd.addColorStop(1, rgb(bottom));
      g.fillStyle = grd;
      g.beginPath(); g.arc(x + pad, y + pad, r, 0, Math.PI * 2); g.fill();
    }
    // 2) a soft highlight on the tops of the puffs
    g.globalCompositeOperation = 'source-atop';
    for (const [x, y, r] of c.puffs) {
      const hl = g.createRadialGradient(x + pad - r * 0.25, y + pad - r * 0.45, 0, x + pad, y + pad, r);
      hl.addColorStop(0, rgb(mix(top, [255, 255, 255], 0.6 * glow), 0.7 * glow));
      hl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hl;
      g.beginPath(); g.arc(x + pad, y + pad, r, 0, Math.PI * 2); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    g.filter = 'none';
    c.img = cv;
  }

  // ---------- rain & snow particles ----------
  const drops = Array.from({ length: 900 }, () => ({ x: Math.random(), y: Math.random(), z: rand(0.4, 1), s: rand(0.8, 1.2) }));
  const flakes = Array.from({ length: 520 }, () => ({ x: Math.random(), y: Math.random(), z: rand(0.3, 1), ph: rand(0, 6.28) }));

  // ---------- lightning ----------
  let flash = 0, nextFlash = 3, bolt = null;
  function makeBolt() {
    const pts = [[rand(0.15, 0.85) * W, -10]];
    let [x, y] = pts[0];
    const end = rand(0.45, 0.75) * H;
    while (y < end) {
      x += rand(-40, 40); y += rand(25, 55);
      pts.push([x, y]);
    }
    return { pts, life: 1 };
  }

  // ---------- fog banks ----------
  const fogBanks = Array.from({ length: 6 }, (_, i) => ({ x: Math.random(), y: 0.35 + i * 0.12, w: rand(0.8, 1.4), sp: rand(4, 10) }));

  // ---------- derived look (shared with the UI for readable text) ----------
  let look = { mid: [143, 195, 255], dark: false };

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.75);
    W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  addEventListener('resize', resize);
  resize();

  // ---------- the frame ----------
  let last = performance.now(), time = 0;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; time += dt;

    // ease every value toward the target (≈2 s transitions)
    const k = 1 - Math.exp(-dt * 1.6);
    for (const key in target) cur[key] += (target[key] - cur[key]) * k;

    const { elev, sunX, cloud, rain, snow, storm, fog, wind, dir } = cur;
    const light = smooth(-0.18, 0.25, elev);                     // 0 at night → 1 in daylight
    const golden = smooth(-0.15, 0.02, elev) * (1 - smooth(0.04, 0.3, elev)); // sunrise / sunset glow
    const gloom = clamp(smooth(0.45, 1, cloud) * 0.55 + rain * 0.45 + storm * 0.5 + fog * 0.35 + snow * 0.25);

    // ---- 1. sky gradient: clear-sky colours, then washed toward grey by the weather ----
    let [top, mid, bot] = skyColors(elev);
    const greyDay = snow > 0.3 ? ['#b9c6d6', '#d3dce6', '#eef2f6'] : ['#93a2b6', '#b5c0ce', '#d3dae3'];
    const greyNight = ['#262f42', '#343e53', '#465065'];
    const grey = [0, 1, 2].map((i) => mix(hex(greyNight[i]), hex(greyDay[i]), light));
    const stormDark = 1 - storm * 0.35;
    top = mix(top, grey[0].map((v) => v * stormDark), gloom);
    mid = mix(mid, grey[1].map((v) => v * stormDark), gloom);
    bot = mix(bot, grey[2].map((v) => v * stormDark), gloom * 0.9);

    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, rgb(top));
    sky.addColorStop(0.55, rgb(mid));
    sky.addColorStop(1, rgb(bot));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    const lum = (0.2126 * mid[0] + 0.7152 * mid[1] + 0.0722 * mid[2]) / 255;
    look = { mid, top, dark: lum < 0.6 };

    // ---- 2. stars (only at night, hidden by clouds) ----
    const starA = (1 - light) * (1 - gloom * 1.2);
    if (starA > 0.01) {
      ctx.fillStyle = '#fff';
      for (const s of stars) {
        const a = starA * (0.55 + 0.45 * Math.sin(time * s.sp + s.tw));
        if (a <= 0) continue;
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // ---- 3. sun or moon on an arc across the sky ----
    const horizon = H * 0.86;
    const arcX = W * lerp(0.1, 0.9, sunX);
    const veil = 1 - gloom * 0.9;
    if (elev > -0.2) {
      const y = horizon - Math.max(elev, -0.2) * H * 0.75;
      const sunCol = mix([255, 170, 90], [255, 246, 214], smooth(0, 0.35, elev));
      const r = Math.min(W, H) * 0.055;
      const glow = ctx.createRadialGradient(arcX, y, 0, arcX, y, r * (7 + golden * 6));
      glow.addColorStop(0, rgb(sunCol, 0.75 * veil));
      glow.addColorStop(0.25, rgb(sunCol, 0.25 * veil));
      glow.addColorStop(1, rgb(sunCol, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = rgb(mix(sunCol, [255, 255, 255], 0.5), veil * smooth(-0.2, -0.02, elev));
      ctx.beginPath(); ctx.arc(arcX, y, r, 0, 6.283); ctx.fill();
    }
    if (elev < 0.05) {
      const mx = W * lerp(0.15, 0.85, sunX);
      const my = horizon - smooth(0, 0.5, -elev) * H * 0.6 - H * 0.08;
      const r = Math.min(W, H) * 0.04;
      const a = smooth(0.02, -0.1, elev) * veil;
      const halo = ctx.createRadialGradient(mx, my, 0, mx, my, r * 6);
      halo.addColorStop(0, `rgba(220,228,255,${0.35 * a})`);
      halo.addColorStop(1, 'rgba(220,228,255,0)');
      ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgba(250,248,240,${a})`;
      ctx.beginPath(); ctx.arc(mx, my, r, 0, 6.283); ctx.fill();
      ctx.fillStyle = `rgba(200,205,225,${a * 0.5})`;
      for (const [dx, dy, rr] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.16], [-0.05, 0.35, 0.12]]) {
        ctx.beginPath(); ctx.arc(mx + dx * r, my + dy * r, rr * r, 0, 6.283); ctx.fill();
      }
    }

    // ---- 4. clouds: colour follows the light (white noon, pink sunset, grey storm, blue night) ----
    const cTop = mix(mix(hex('#8590b4'), hex('#ffffff'), light), hex('#ffe9dc'), golden * 0.7);
    const cBot = mix(mix(hex('#555f86'), hex('#d3deec'), light), hex('#e8a3a8'), golden * 0.8);
    const shade = 1 - gloom * 0.45 - storm * 0.2;
    const topC = cTop.map((v) => v * shade), botC = cBot.map((v) => v * (shade - 0.1));
    const tintKey = topC.concat(botC).map((v) => Math.round(v / 6)).join();

    const count = cloud * CLOUDS * 1.05 + (rain + snow + storm) * 6;
    const windDx = (wind * 1.4 + 6) * dir;
    for (const c of clouds) {
      if (c.tintKey !== tintKey) { renderCloud(c, topC, botC, 0.15 + 0.85 * light * shade); c.tintKey = tintKey; }
      const want = c.i < count ? clamp(count - c.i) : 0;
      c.alpha += (want - c.alpha) * k;
      c.x += (windDx * c.z * dt) / (W + c.w * 2);
      if (c.x > 1.05) c.x -= 1.1; else if (c.x < -0.05) c.x += 1.1;
      if (c.alpha < 0.01) continue;
      const scale = Math.max(1, W / 1400);
      const px = c.x * (W + c.w * scale * 2) - c.w * scale;
      ctx.globalAlpha = c.alpha * (0.75 + c.z * 0.25) * (0.6 + 0.4 * Math.max(light, gloom));
      ctx.drawImage(c.img, px, c.y * H, c.img.width * scale, c.img.height * scale);
    }
    ctx.globalAlpha = 1;

    // a grey ceiling when it's fully overcast
    const ceiling = smooth(0.65, 1, cloud) * 0.6 + storm * 0.3;
    if (ceiling > 0.01) {
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.6);
      g.addColorStop(0, rgb(mix(topC, grey[0], 0.4), ceiling));
      g.addColorStop(1, rgb(topC, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.6);
    }

    // ---- 5. lightning ----
    if (storm > 0.3) {
      nextFlash -= dt;
      if (nextFlash <= 0) {
        flash = 1;
        bolt = Math.random() < 0.7 ? makeBolt() : null;
        nextFlash = rand(2.5, 7);
      }
    }
    if (flash > 0) {
      ctx.fillStyle = `rgba(235,240,255,${flash * 0.45 * (0.6 + 0.4 * Math.sin(time * 60))})`;
      ctx.fillRect(0, 0, W, H);
      if (bolt) {
        ctx.save();
        ctx.strokeStyle = `rgba(255,255,255,${flash})`;
        ctx.shadowColor = '#bcd4ff'; ctx.shadowBlur = 24;
        ctx.lineWidth = 3; ctx.lineJoin = 'round';
        ctx.beginPath();
        bolt.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
        ctx.restore();
      }
      flash = Math.max(0, flash - dt * 2.6);
    }

    // ---- 6. rain ----
    const nDrops = Math.round(rain * drops.length * clamp(W / 1200, 0.45, 1));
    if (nDrops) {
      const slant = clamp(wind / 60, 0, 0.5) * dir;
      ctx.strokeStyle = light > 0.5 ? 'rgba(235,244,255,.55)' : 'rgba(190,205,235,.45)';
      ctx.lineCap = 'round';
      for (let i = 0; i < nDrops; i++) {
        const d = drops[i];
        const speed = (900 + 500 * d.z) * d.s;
        d.y += (speed * dt) / H;
        d.x += (speed * slant * dt) / W;
        if (d.y > 1.05) { d.y = -0.05; d.x = Math.random() * 1.2 - 0.1; }
        const x = d.x * W, y = d.y * H, len = 14 + 16 * d.z;
        ctx.lineWidth = 0.8 + d.z * 1.1;
        ctx.globalAlpha = 0.35 + d.z * 0.6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - slant * len, y - len); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // ---- 7. snow ----
    const nFlakes = Math.round(snow * flakes.length * clamp(W / 1200, 0.45, 1));
    if (nFlakes) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < nFlakes; i++) {
        const f = flakes[i];
        f.y += ((40 + 70 * f.z) * dt) / H;
        f.x += ((Math.sin(time * 0.9 + f.ph) * 18 + wind * 0.6 * dir) * f.z * dt) / W;
        if (f.y > 1.03) { f.y = -0.03; f.x = Math.random(); }
        if (f.x > 1.03) f.x -= 1.06; else if (f.x < -0.03) f.x += 1.06;
        ctx.globalAlpha = 0.45 + f.z * 0.55;
        ctx.beginPath(); ctx.arc(f.x * W, f.y * H, 1 + f.z * 2.6, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // ---- 8. fog ----
    if (fog > 0.01) {
      const fogC = mix(hex('#5b647a'), hex('#eef1f4'), light);
      for (const b of fogBanks) {
        b.x += (b.sp * dir * dt) / W;
        if (b.x > 1) b.x -= 1; else if (b.x < 0) b.x += 1;
        for (const off of [-1, 0]) {
          const cx = (b.x + off) * W * 1.5 + W * 0.5;
          const g = ctx.createRadialGradient(cx, b.y * H, 0, cx, b.y * H, b.w * W * 0.6);
          g.addColorStop(0, rgb(fogC, 0.5 * fog));
          g.addColorStop(1, rgb(fogC, 0));
          ctx.fillStyle = g;
          ctx.fillRect(0, b.y * H - H * 0.3, W, H * 0.6);
        }
      }
      const g = ctx.createLinearGradient(0, H * 0.45, 0, H);
      g.addColorStop(0, rgb(fogC, 0));
      g.addColorStop(1, rgb(fogC, 0.65 * fog));
      ctx.fillStyle = g; ctx.fillRect(0, H * 0.45, W, H * 0.55);
    }

    onFrame && onFrame(look);
    requestAnimationFrame(frame);
  }

  let onFrame = null;
  requestAnimationFrame(frame);

  return {
    set,
    get look() { return look; },
    onLook(fn) { onFrame = fn; },
  };
})();
