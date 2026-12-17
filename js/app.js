// ============ Living Sky: the app ============
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

const state = {
  place: null,
  data: null,
  unit: localStorage.getItem('ls-unit') || 'C',
  shownTemp: null,
};

// ---------- units & formatting ----------
const toUnit = (c) => (state.unit === 'F' ? c * 9 / 5 + 32 : c);
const deg = (c) => `${Math.round(toUnit(c))}°`;
const speed = (kmh) => (state.unit === 'F' ? [Math.round(kmh * 0.621), 'mph'] : [Math.round(kmh), 'km/h']);
const pad2 = (n) => String(n).padStart(2, '0');
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// The city's own clock, as a Date read with UTC getters (see Weather.localMs)
function cityNow() {
  const off = state.data ? state.data.utc_offset_seconds * 1000 : 0;
  const d = new Date(Date.now() + off);
  if (params.has('hour')) {                         // ?hour=18 previews any time of day
    const h = parseFloat(params.get('hour'));
    d.setUTCHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0);
  }
  return d;
}
const hhmm = (d) => `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;

// ---------- scenes you can preview with ?scene=… ----------
const SCENES = { clear: [0, 5], partly: [2, 45], cloudy: [3, 95], fog: [45, 80], drizzle: [53, 85], rain: [63, 100], snow: [73, 100], storm: [95, 100] };

function currentWeather() {
  const c = state.data.current;
  const s = SCENES[params.get('scene')];
  return s ? { ...c, weather_code: s[0], cloud_cover: s[1] } : c;
}

// ---------- the sky follows the real sun ----------
function updateSky(instant = false) {
  const d = state.data;
  if (!d) return;
  const c = currentWeather();
  const now = cityNow().getTime();
  const day = 86400000;
  let sr = Weather.localMs(d.daily.sunrise[0]);
  let ss = Weather.localMs(d.daily.sunset[0]);

  let elev, sunX;
  if (now >= sr && now <= ss) {                     // daytime: the sun climbs and sets
    const p = (now - sr) / (ss - sr);
    elev = Math.sin(Math.PI * p) * 0.95;
    sunX = p;
  } else {                                          // night: the moon takes over
    const start = now > ss ? ss : ss - day;
    const end = now > ss ? sr + day : sr;
    const q = (now - start) / (end - start);
    elev = -Math.sin(Math.PI * q) * 0.95;
    sunX = q;
  }

  const w = Weather.describe(c.weather_code);
  let cloud = c.cloud_cover / 100;
  if (w.kind === 'partly') cloud = Math.max(cloud, 0.35);
  if (['cloudy', 'rain', 'drizzle', 'snow', 'storm', 'fog'].includes(w.kind)) cloud = Math.max(cloud, 0.8);
  if (w.kind === 'clear') cloud = Math.min(cloud, 0.25);

  const rad = (c.wind_direction_10m * Math.PI) / 180;
  let dir = -Math.sin(rad);                         // wind blowing from the west pushes clouds east
  if (Math.abs(dir) < 0.35) dir = dir < 0 ? -0.35 : 0.35;

  Sky.set({
    elev, sunX, cloud, wind: c.wind_speed_10m, dir,
    rain: ['rain', 'drizzle', 'storm'].includes(w.kind) ? Math.max(w.intensity, 0.3) : 0,
    snow: w.kind === 'snow' ? Math.max(w.intensity, 0.35) : 0,
    storm: w.kind === 'storm' ? 1 : 0,
    fog: w.kind === 'fog' ? 1 : 0,
  }, instant);
}

// Text turns light when the sky gets dark, so it's always readable
let wasDark = null;
Sky.onLook((look) => {
  if (look.dark === wasDark) return;
  wasDark = look.dark;
  const r = document.documentElement.style;
  if (look.dark) {
    r.setProperty('--ink', '#f4f7ff');
    r.setProperty('--ink-soft', 'rgba(244,247,255,.7)');
    r.setProperty('--glass', 'rgba(255,255,255,.14)');
    r.setProperty('--glass-strong', 'rgba(255,255,255,.24)');
    r.setProperty('--edge', 'rgba(255,255,255,.22)');
    r.setProperty('--rain', '#a8d4ff');
  } else {
    ['--ink', '--ink-soft', '--glass', '--glass-strong', '--edge', '--rain'].forEach((v) => r.removeProperty(v));
  }
  document.querySelector('meta[name=theme-color]').content = `rgb(${look.top.map((v) => v | 0)})`;
});

// ---------- render ----------
function countTo(el, to) {
  const from = state.shownTemp ?? to;
  const t0 = performance.now();
  const tick = (t) => {
    const k = Math.min(1, (t - t0) / 900);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = Math.round(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  state.shownTemp = to;
}

function render() {
  const d = state.data, c = currentWeather(), place = state.place;
  const w = Weather.describe(c.weather_code);
  const n = cityNow().getTime();
  const isDay = n >= Weather.localMs(d.daily.sunrise[0]) && n <= Weather.localMs(d.daily.sunset[0]);

  $('city').textContent = place.name;
  $('region').textContent = place.region || '';
  document.title = `${Math.round(toUnit(c.temperature_2m))}° ${place.name} · Living Sky`;

  countTo($('temp'), Math.round(toUnit(c.temperature_2m)));
  $('condIco').innerHTML = Icons.get(w.kind, isDay);
  $('condText').textContent = w.text;
  $('hiLo').textContent = `H ${deg(d.daily.temperature_2m_max[0])}  ·  L ${deg(d.daily.temperature_2m_min[0])}`;
  $('unitBtn').textContent = `°${state.unit}`;
  renderClock();
  renderHours();
  renderDays();
  renderDetails();
  $('main').classList.remove('loading');
}

function renderClock() {
  if (!state.data) return;
  const n = cityNow();
  $('clock').textContent = `${DAYS_LONG[n.getUTCDay()]} · ${hhmm(n)} local time`;
}

function renderHours() {
  const h = state.data.hourly;
  const now = cityNow();
  const nowKey = `${now.toISOString().slice(0, 13)}:00`;
  let start = h.time.indexOf(nowKey);
  if (start < 0) start = 0;

  const items = [];
  for (let i = start; i < Math.min(start + 24, h.time.length); i++) items.push(i);

  const temps = items.map((i) => toUnit(h.temperature_2m[i]));
  const lo = Math.min(...temps), hi = Math.max(...temps);
  const yOf = (t) => 56 - ((t - lo) / (hi - lo || 1)) * 26;
  const COL = 68;

  const box = $('hours');
  box.querySelectorAll('.hour').forEach((n) => n.remove());
  items.forEach((i, k) => {
    const w = Weather.describe(h.weather_code[i]);
    const t = new Date(Weather.localMs(h.time[i]));
    const p = h.precipitation_probability[i];
    const el = document.createElement('div');
    el.className = 'hour' + (k === 0 ? ' now' : '');
    el.style.setProperty('--y', `${yOf(temps[k]) - 28}px`);
    el.innerHTML = `
      <span class="t">${Math.round(temps[k])}°</span>
      <div class="ico">${Icons.get(w.kind, h.is_day[i])}</div>
      <span class="p">${p >= 20 ? p + '%' : ''}</span>
      <span class="h">${k === 0 ? 'Now' : pad2(t.getUTCHours())}</span>`;
    box.appendChild(el);
  });

  // a smooth curve through the temperatures (Catmull-Rom → Bézier)
  const pts = temps.map((t, k) => [k * COL + COL / 2, yOf(t)]);
  let path = `M${pts[0][0]},${pts[0][1]}`;
  for (let k = 0; k < pts.length - 1; k++) {
    const p0 = pts[k - 1] || pts[k], p1 = pts[k], p2 = pts[k + 1], p3 = pts[k + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    path += ` C${c1},${c2},${p2}`;
  }
  const width = pts.length * COL;
  const svg = $('curve');
  svg.setAttribute('width', width);
  svg.setAttribute('viewBox', `0 0 ${width} 70`);
  svg.innerHTML = `
    <defs>
      <linearGradient id="tempGrad" gradientUnits="userSpaceOnUse" x1="0" y1="30" x2="0" y2="56">
        <stop offset="0" stop-color="#ff9248"/><stop offset=".5" stop-color="#ffc94d"/><stop offset="1" stop-color="#4aa3ff"/>
      </linearGradient>
      <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <path class="area" d="${path} L${pts[pts.length - 1][0]},70 L${pts[0][0]},70Z"/>
    <path class="line" d="${path}"/>
    <circle class="dot" cx="${pts[0][0]}" cy="${pts[0][1]}" r="5" stroke="#ff9f5a"/>`;
  const line = svg.querySelector('.line');
  const len = line.getTotalLength();
  line.style.strokeDasharray = len;
  line.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 1400, easing: 'cubic-bezier(.2,.8,.2,1)' });
}

function renderDays() {
  const dd = state.data.daily;
  const lows = dd.temperature_2m_min.map(toUnit), highs = dd.temperature_2m_max.map(toUnit);
  const wLo = Math.min(...lows), wHi = Math.max(...highs), span = wHi - wLo || 1;
  const nowT = toUnit(state.data.current.temperature_2m);

  $('days').innerHTML = dd.time.map((t, i) => {
    const day = new Date(Weather.localMs(t + 'T12:00'));
    const w = Weather.describe(dd.weather_code[i]);
    const a = ((lows[i] - wLo) / span) * 100, b = ((highs[i] - wLo) / span) * 100;
    const p = dd.precipitation_probability_max[i];
    const dot = i === 0 ? `<b style="left:${Math.min(100, Math.max(0, ((nowT - wLo) / span) * 100))}%"></b>` : '';
    return `
      <li style="--i:${i}">
        <span class="d">${i === 0 ? 'Today' : DAYS[day.getUTCDay()]}</span>
        <span class="ico">${Icons.get(w.kind, 1)}</span>
        <span class="p">${p >= 20 ? p + '%' : ''}</span>
        <span class="lo">${Math.round(lows[i])}°</span>
        <span class="range"><i style="left:${a}%;right:${100 - b}%;--bs:${(100 / Math.max(b - a, 1)) * 100}%;--bp:${(a / Math.max(100 - (b - a), 1)) * 100}%;animation-delay:${i * 60}ms"></i>${dot}</span>
        <span class="hi">${Math.round(highs[i])}°</span>
      </li>`;
  }).join('');
}

function renderDetails() {
  const d = state.data, c = currentWeather(), dd = d.daily;
  const feels = c.apparent_temperature, diff = feels - c.temperature_2m;
  const feelsNote = Math.abs(diff) < 1.5 ? 'Same as the real temperature' : diff < 0 ? 'Wind makes it feel colder' : 'Humidity makes it feel warmer';
  const hum = c.relative_humidity_2m;
  const humNote = hum < 30 ? 'Dry air' : hum < 60 ? 'Comfortable' : hum < 80 ? 'A bit humid' : 'Very humid';
  const uv = dd.uv_index_max[0] ?? 0;
  const uvNote = uv < 3 ? 'Low' : uv < 6 ? 'Moderate' : uv < 8 ? 'High' : uv < 11 ? 'Very high' : 'Extreme';
  const [ws, wu] = speed(c.wind_speed_10m);
  const compassDir = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(c.wind_direction_10m / 45) % 8];

  const sr = Weather.localMs(dd.sunrise[0]), ss = Weather.localMs(dd.sunset[0]);
  const now = cityNow().getTime();
  const p = Math.min(1, Math.max(0, (now - sr) / (ss - sr)));
  const ang = Math.PI * (1 - p);
  const sx = 150 + Math.cos(ang) * 130, sy = 66 - Math.sin(ang) * 56;
  const dayLen = (ss - sr) / 3600000;

  $('details').innerHTML = `
    <div class="tile">
      <h2>🌡️ Feels like</h2>
      <div class="big">${deg(feels)}</div>
      <p class="sub">${feelsNote}</p>
    </div>
    <div class="tile">
      <h2>💧 Humidity</h2>
      <div class="big">${hum}<small>%</small></div>
      <p class="sub">${humNote}</p>
    </div>
    <div class="tile">
      <h2>🍃 Wind</h2>
      <div class="wind-row">
        <div class="big">${ws}<small>${wu}</small></div>
        <svg class="compass" viewBox="0 0 74 74">
          <circle cx="37" cy="37" r="33" fill="none" stroke="currentColor" stroke-opacity=".25" stroke-width="2"/>
          <text x="37" y="13" text-anchor="middle" font-size="9" fill="currentColor" opacity=".6">N</text>
          <g class="needle" style="transform:rotate(${c.wind_direction_10m + 180}deg)">
            <path d="M37 12 43 40H31Z" fill="#ff8a4c"/><path d="M37 62 43 40H31Z" fill="currentColor" opacity=".35"/>
          </g>
        </svg>
      </div>
      <p class="sub">From the ${compassDir}</p>
    </div>
    <div class="tile">
      <h2>☀️ UV index</h2>
      <div class="big">${Math.round(uv)}<small>${uvNote}</small></div>
      <div class="uv-bar"><b style="left:${Math.min(100, (uv / 11) * 100)}%"></b></div>
    </div>
    <div class="tile wide">
      <h2>🌅 Sunrise & sunset</h2>
      <svg class="sun-arc" viewBox="0 0 300 74" preserveAspectRatio="xMidYMax meet">
        <path class="track" d="M20 66 A130 56 0 0 1 280 66"/>
        <path class="done" d="M20 66 A130 56 0 0 1 ${sx.toFixed(1)} ${sy.toFixed(1)}"/>
        <circle class="sun" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="7"/>
      </svg>
      <div class="sun-times">
        <span><strong>${hhmm(new Date(sr))}</strong>Sunrise</span>
        <span style="text-align:center">${Math.floor(dayLen)}h ${Math.round((dayLen % 1) * 60)}m of daylight</span>
        <span style="text-align:right"><strong>${hhmm(new Date(ss))}</strong>Sunset</span>
      </div>
    </div>`;
}

// ---------- loading a place ----------
async function load(place, { instant = false } = {}) {
  state.place = place;
  try {
    state.data = await Weather.forecast(place.lat, place.lon);
  } catch (e) {
    toast('Could not load the weather. Check your connection.');
    return;
  }
  localStorage.setItem('ls-place', JSON.stringify(place));
  const url = new URL(location);
  url.searchParams.set('city', place.name);
  history.replaceState(null, '', url);
  updateSky(instant);
  render();
}

// ---------- search with suggestions ----------
const input = $('searchInput'), list = $('suggest');
let results = [], active = -1, timer;

input.addEventListener('input', () => {
  clearTimeout(timer);
  const q = input.value.trim();
  if (q.length < 2) return closeList();
  timer = setTimeout(async () => {
    try {
      results = await Weather.search(q);
    } catch { results = []; }
    if (input.value.trim() !== q) return;
    active = results.length ? 0 : -1;
    drawList();
  }, 220);
});

function drawList() {
  if (!results.length) {
    list.innerHTML = `<li><span>No places found</span></li>`;
  } else {
    list.innerHTML = results.map((r, i) =>
      `<li role="option" data-i="${i}" class="${i === active ? 'active' : ''}"><span>${r.name}</span><small>${r.region}</small></li>`).join('');
  }
  list.classList.add('open');
}
function closeList() { list.classList.remove('open'); results = []; active = -1; }
function choose(i) {
  const r = results[i];
  if (!r) return;
  closeList();
  input.value = '';
  input.blur();
  load(r);
}

list.addEventListener('mousedown', (e) => {
  const li = e.target.closest('li[data-i]');
  if (li) { e.preventDefault(); choose(+li.dataset.i); }
});
input.addEventListener('keydown', (e) => {
  if (!list.classList.contains('open')) return;
  if (e.key === 'ArrowDown') { active = Math.min(results.length - 1, active + 1); drawList(); e.preventDefault(); }
  if (e.key === 'ArrowUp') { active = Math.max(0, active - 1); drawList(); e.preventDefault(); }
  if (e.key === 'Escape') closeList();
});
$('searchForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (results.length) return choose(Math.max(active, 0));
  const q = input.value.trim();
  if (!q) return;
  results = await Weather.search(q).catch(() => []);
  results.length ? choose(0) : toast(`Couldn't find "${q}"`);
});
input.addEventListener('blur', () => setTimeout(closeList, 120));

// ---------- my location ----------
$('locBtn').addEventListener('click', () => {
  if (!navigator.geolocation) return toast('Location is not available');
  const btn = $('locBtn');
  btn.classList.add('busy');
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const { latitude: lat, longitude: lon } = pos.coords;
    let place = { name: 'My location', region: '', lat, lon };
    try {
      const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`).then((x) => x.json());
      place = { name: r.city || r.locality || 'My location', region: [r.principalSubdivision, r.countryName].filter(Boolean).join(', '), lat, lon };
    } catch { /* the name is optional */ }
    btn.classList.remove('busy');
    load(place);
  }, () => {
    btn.classList.remove('busy');
    toast('Location permission was denied');
  }, { timeout: 10000 });
});

// ---------- °C / °F ----------
$('unitBtn').addEventListener('click', () => {
  state.unit = state.unit === 'C' ? 'F' : 'C';
  localStorage.setItem('ls-unit', state.unit);
  if (state.data) render();
});

// ---------- toast ----------
let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---------- start ----------
(async function start() {
  const DEFAULT = { name: 'London', region: 'England, United Kingdom', lat: 51.5085, lon: -0.1257 };
  let place = DEFAULT;
  if (params.has('city')) {
    const found = await Weather.search(params.get('city'), 1).catch(() => []);
    if (found[0]) place = found[0];
  } else {
    try { place = JSON.parse(localStorage.getItem('ls-place')) || DEFAULT; } catch { place = DEFAULT; }
  }
  await load(place, { instant: true });

  setInterval(() => { renderClock(); updateSky(); }, 30000);   // the sun keeps moving
  setInterval(() => state.place && load(state.place), 10 * 60000); // fresh data every 10 min
})();
