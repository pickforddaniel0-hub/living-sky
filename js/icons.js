// ============ Animated weather icons (pure SVG, no image files) ============
const Icons = (() => {
  let uid = 0;

  const CLOUD = 'M20 48H46A9 9 0 0 0 47 30A13 13 0 0 0 22 27A10.5 10.5 0 0 0 20 48Z';

  function sun(cx, cy, r, id) {
    let rays = '';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const x1 = cx + Math.cos(a) * (r + 5), y1 = cy + Math.sin(a) * (r + 5);
      const x2 = cx + Math.cos(a) * (r + 10), y2 = cy + Math.sin(a) * (r + 10);
      rays += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    }
    return `
      <g class="rays" style="transform-origin:${cx}px ${cy}px" stroke="#ffb53d" stroke-width="3" stroke-linecap="round">${rays}</g>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#s${id})"/>`;
  }

  function moon(cx, cy, r, id) {
    return `
      <mask id="m${id}"><rect width="64" height="64" fill="#fff"/><circle cx="${cx + r * 0.55}" cy="${cy - r * 0.45}" r="${r * 0.85}" fill="#000"/></mask>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#n${id})" mask="url(#m${id})"/>`;
  }

  function cloud(id, dark = false, dy = 0) {
    return `<path class="float" d="${CLOUD}" transform="translate(0 ${dy})" fill="url(#${dark ? 'cd' : 'c'}${id})"/>`;
  }

  const defs = (id) => `
    <defs>
      <radialGradient id="s${id}" cx=".38" cy=".35"><stop offset="0" stop-color="#fff3b0"/><stop offset=".55" stop-color="#ffc83d"/><stop offset="1" stop-color="#ff9a3c"/></radialGradient>
      <linearGradient id="n${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffbe8"/><stop offset="1" stop-color="#d9d4ff"/></linearGradient>
      <linearGradient id="c${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dfe8f3"/></linearGradient>
      <linearGradient id="cd${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c3cedb"/><stop offset="1" stop-color="#8d9bad"/></linearGradient>
    </defs>`;

  const drops = (color = '#4aa3ff') => `
    <g stroke="${color}" stroke-width="3" stroke-linecap="round">
      <line class="drop" x1="25" y1="52" x2="23" y2="57"/>
      <line class="drop" x1="33" y1="52" x2="31" y2="57"/>
      <line class="drop" x1="41" y1="52" x2="39" y2="57"/>
    </g>`;

  const flakes = () => `
    <g fill="#ffffff" stroke="#9fc4ec" stroke-width="1">
      <circle class="flake" cx="24" cy="54" r="2.6"/>
      <circle class="flake" cx="33" cy="54" r="2.6"/>
      <circle class="flake" cx="42" cy="54" r="2.6"/>
    </g>`;

  // kind: clear | partly | cloudy | fog | drizzle | rain | snow | storm
  function get(kind, isDay = true) {
    const id = ++uid;
    const light = isDay ? sun(22, 22, 9, id) : moon(23, 22, 10, id);
    let body;
    switch (kind) {
      case 'clear':
        body = isDay ? sun(32, 32, 13, id) : moon(32, 32, 16, id);
        break;
      case 'partly':
        body = light + cloud(id, false, 4);
        break;
      case 'cloudy':
        body = `<path d="${CLOUD}" transform="translate(-8 -9) scale(.8)" fill="#c9d4e2"/>` + cloud(id);
        break;
      case 'fog':
        body = cloud(id, false, -6) + `
          <g stroke="#c9d3df" stroke-width="3.2" stroke-linecap="round">
            <line class="fogline" x1="16" y1="49" x2="46" y2="49"/>
            <line class="fogline" x1="22" y1="56" x2="50" y2="56"/>
          </g>`;
        break;
      case 'drizzle':
        body = (isDay ? sun(22, 18, 8, id) : moon(23, 18, 9, id)) + cloud(id, false, -4) + drops('#69b4ff');
        break;
      case 'rain':
        body = cloud(id, true, -4) + drops();
        break;
      case 'snow':
        body = cloud(id, false, -4) + flakes();
        break;
      case 'storm':
        body = cloud(id, true, -6) + `<path class="bolt" d="M34 40 26 52h7l-4 10 11-14h-7l4-8z" fill="#ffd23f" stroke="#f5a623" stroke-width="1" stroke-linejoin="round"/>`;
        break;
      default:
        body = cloud(id);
    }
    return `<svg class="wx" viewBox="0 0 64 64">${defs(id)}${body}</svg>`;
  }

  return { get };
})();
