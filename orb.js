/* Generated from the Nexus '28 Mac app by scripts/sync-companion.js — edit the original, not this copy. */
// Nexus orb — a glass sphere with flowing light inside, one thin orbit ring, and a soft halo.
// NexusOrb.create(canvas, { color, minimal, skin, detail, label }) → { pulse, setLevel, setMode, setColor, setSkin, setDetail, setLabel, stop }
// 4.8.0 "Jarvis": detail (default on; off = the Classic orb) adds a tick ring, a counter-turning dashed ring, segment arcs that
//   light up while thinking, orbiting particles with trails, speaking waves, listening pulses, an 'error' mode and a ring label.
//   New skins: arc · globe · gyro · singularity · neural · sonar · storm · halo. Drawing pauses while the page is hidden.
// Skins (v1.7, unlocked with points): aurora · reactor · nebula · pulse · prism · pixel · eclipse · overlord (v1.8)
//   v3.2: hologram (a calm wireframe globe in the agent's color, for points) and crucible (Axiom's own: a jagged, molten red-gold
//   lattice that strains against its shell; never sold for points). Both are drawn as real 3D point clouds.
// Renders at the display's pixel density, so it stays crisp on Retina screens.
(function () {
  const hexToRgb = hex => {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  // Rotate hue (degrees) for the secondary/tertiary aurora colors.
  const mixWhite = (c, k) => c.map(v => v + (255 - v) * k);
  function shiftHue([r, g, b], deg) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    let h = 0, s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > .5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h /= 6;
    }
    h = ((h * 360 + deg) % 360 + 360) % 360 / 360;
    const f = (p, q, t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [f(p, q, h + 1 / 3) * 255, f(p, q, h) * 255, f(p, q, h - 1 / 3) * 255];
  }

  function create(canvas, opts = {}) {
    const ctx = canvas.getContext('2d');
    const minimal = !!opts.minimal;
    let W = 0, D = 1;
    function fit() {
      const css = canvas.getBoundingClientRect().width || parseFloat(getComputedStyle(canvas).width) || 200;
      D = Math.min(3, window.devicePixelRatio || 1);
      W = css;
      canvas.width = Math.round(css * D); canvas.height = Math.round(css * D);
    }
    fit();
    window.addEventListener('resize', fit);

    let energy = 0, target = 0, level = 0, t = 0, mode = 'idle', spin = 0, skin = opts.skin || 'aurora', running = true;
    let detail = opts.detail !== false, label = String(opts.label || ''), errT = 0;
    // 4.8.0 detail layer state
    const motes = Array.from({ length: 14 }, (_, i) => ({ a: i / 14 * 6.28, r: .36 + Math.random() * .1, v: .2 + Math.random() * .5, tr: [] }));
    const bolts = [];
    const sonarPings = Array.from({ length: 5 }, () => ({ a: Math.random() * 6.28, r: .2 + Math.random() * .7, life: Math.random() }));
    const stars = Array.from({ length: 34 }, (_, i) => ({ a: Math.random() * Math.PI * 2, r: .15 + Math.random() * .8, s: .2 + Math.random() * .8, z: Math.random() }));
    let pix = null;
    // v3.2 3D point clouds: an even spread of points over a sphere (Fibonacci), each with its own jitter and phase
    const fib = (n, jag) => Array.from({ length: n }, (_, i) => {
      const y = 1 - (i + .5) / n * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996323;
      return { x: Math.cos(a) * r, y, z: Math.sin(a) * r, j: 1 + (Math.random() - .5) * jag, ph: Math.random() * 6.28, s: .4 + Math.random() };
    });
    const nearest = (pts, k) => pts.map((p, i) => pts.map((q, j) => [j, (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2]).filter(x => x[0] > i).sort((a, b) => a[1] - b[1]).slice(0, k).map(x => x[0]));
    const crucible = fib(110, .34), crucibleLinks = nearest(crucible, 3);
    const globe = fib(260, 0), neural = fib(48, .5), neuralLinks = nearest(neural, 3);
    // 3.13 Circuit traces: right-angle paths from the middle chip out toward the rim (unit coordinates)
    const circuit = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2 + .2, pts = [[Math.cos(a) * .18, Math.sin(a) * .18]]; let [x, y] = pts[0];
      for (let k = 0; k < 3; k++) { const horiz = (i + k) % 2 === 0, d = .16 + ((i * 7 + k * 3) % 5) * .04; if (horiz) x += Math.sign(Math.cos(a)) * d; else y += Math.sign(Math.sin(a)) * d; const m = Math.hypot(x, y); if (m > .86) { x *= .86 / m; y *= .86 / m; } pts.push([x, y]); }
      return pts; });
    const embers = Array.from({ length: 26 }, () => ({ a: Math.random() * 6.28, d: Math.random(), v: .3 + Math.random() * .7 }));
    // rotate around Y then X, return screen x/y and depth (0 back … 1 front)
    const proj = (p, cx, cy, R, ry, rx, k = 1) => {
      const cY = Math.cos(ry), sY = Math.sin(ry), cX = Math.cos(rx), sX = Math.sin(rx);
      const x1 = p.x * cY + p.z * sY, z1 = -p.x * sY + p.z * cY, y2 = p.y * cX - z1 * sX, z2 = p.y * sX + z1 * cX;
      return [cx + x1 * R * k, cy + y2 * R * k, (z2 + 1) / 2];
    };
    let rgb = hexToRgb(opts.color || '#3dffa0'), goal = rgb.slice();
    const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

    // Smooth closed blob: radius modulated by a few slow sines.
    function blob(cx, cy, r, phase, wob) {
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const a = i / 64 * Math.PI * 2;
        const k = 1 + wob * (Math.sin(a * 3 + phase) * .55 + Math.sin(a * 5 - phase * 1.3) * .3 + Math.sin(a * 2 + phase * .7) * .15);
        const x = cx + Math.cos(a) * r * k, y = cy + Math.sin(a) * r * k;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
    }

    function frame() {
      // 4.8.0: nothing to see while the window is hidden, so check back twice a second instead of drawing 60 times
      if (typeof document !== 'undefined' && document.hidden) { if (running && canvas.isConnected !== false) setTimeout(frame, 500); return; }
      t += 1 / 60;
      if (mode === 'error') errT = 1; else errT *= .96;
      for (let i = 0; i < 3; i++) rgb[i] += (goal[i] - rgb[i]) * .08;
      if (mode === 'thinking') target = Math.max(target, .45 + Math.sin(t * 6) * .12);
      if (mode === 'speaking') target = Math.max(target, .35 + level * .7);
      if (mode === 'listening') target = Math.max(target, .2 + level * .9);
      energy += (target - energy) * .1;
      target *= .94; level *= .88;
      const e = energy;
      const base = skin === 'prism' ? shiftHue(rgb, (t * 45) % 360) : skin === 'overlord' ? [255, 40 + e * 30, 30] : skin === 'crucible' ? [255, 70 + e * 60, 28] : rgb;   // v3.3: hologram follows the agent's color
      const fl = errT > .02 ? errT * (.75 + .25 * (Math.random() < .12 ? 0 : 1)) : 0;   // 4.8.0 error: a red flicker
      const tint = fl ? base.map((v, i) => v + ([255, 50, 60][i] - v) * fl) : base;
      const c1 = tint, c2 = shiftHue(tint, skin === 'prism' ? 120 : 38), c3 = shiftHue(tint, skin === 'prism' ? -120 : -42);

      ctx.setTransform(D, 0, 0, D, 0, 0);
      ctx.clearRect(0, 0, W, W);
      const cx = W / 2, cy = W / 2;
      const R = W * (minimal ? .26 : .3) * (1 + e * .06);

      // Halo
      const halo = ctx.createRadialGradient(cx, cy, R * .6, cx, cy, W * .5);
      halo.addColorStop(0, rgba(c1, .22 + e * .25));
      halo.addColorStop(.5, rgba(c1, .05 + e * .06));
      halo.addColorStop(1, rgba(c1, 0));
      ctx.fillStyle = halo; ctx.fillRect(0, 0, W, W);

      // Orbit ring + travelling highlight
      const ringR = W * .43;
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(c1, minimal ? .18 : .22);
      ctx.beginPath(); ctx.arc(cx, cy, ringR, 0, Math.PI * 2); ctx.stroke();
      // Orbit speed: a slow, steady drift. It only quickens slightly while thinking/answering,
      // and accumulates smoothly so changing speed never makes the arc jump.
      const rate = 0.35 + Math.min(e, 1) * 0.25 + (mode === 'thinking' ? 0.25 : 0);
      spin += rate / 60;
      const arcLen = mode === 'listening' ? .9 + level * 1.4 : .55 + e * .8;
      const grad = ctx.createConicGradient ? ctx.createConicGradient(spin, cx, cy) : null;
      if (grad) {
        grad.addColorStop(0, rgba(c1, .0)); grad.addColorStop(arcLen / (Math.PI * 2), rgba(c1, .95)); grad.addColorStop(Math.min(1, arcLen / (Math.PI * 2) + .001), rgba(c1, 0)); grad.addColorStop(1, rgba(c1, 0));
        ctx.strokeStyle = grad;
      } else ctx.strokeStyle = rgba(c1, .8);
      ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, ringR, spin, spin + arcLen); ctx.stroke();
      const dx = cx + Math.cos(spin + arcLen) * ringR, dy = cy + Math.sin(spin + arcLen) * ringR;
      ctx.fillStyle = rgba([255, 255, 255], .9);
      ctx.shadowColor = rgba(c1, 1); ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(dx, dy, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;


      // 4.8.0 Detailed orb: instrument rings around the sphere (the Classic orb skips all of this)
      if (detail && !minimal) {
        const tick = W * .47, thinking = mode === 'thinking' ? 1 : 0;
        // tick ring: 72 marks, every 6th long; a slow sweep brightens the marks it passes
        ctx.lineCap = 'butt';
        for (let k = 0; k < 72; k++) {
          const a = k / 72 * Math.PI * 2 - spin * .25, long = k % 6 === 0;
          const sweep = Math.max(0, Math.cos(a - t * .8)) ** 6;
          ctx.strokeStyle = rgba(c1, .12 + sweep * .55 + e * .1); ctx.lineWidth = long ? 1.4 : .8;
          const r0 = tick - (long ? W * .022 : W * .011);
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * tick, cy + Math.sin(a) * tick); ctx.stroke();
        }
        // counter-turning dashed ring
        ctx.save(); ctx.setLineDash([W * .006, W * .014]); ctx.lineDashOffset = -spin * W * .08;
        ctx.strokeStyle = rgba(c2, .28 + e * .2); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, cy, W * .385, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        // six segment arcs: dim at rest, they light up one after another while thinking
        for (let k = 0; k < 6; k++) {
          const a0 = k / 6 * Math.PI * 2 + spin * .6 + .08, lit = thinking ? Math.max(0, Math.sin(t * 5 - k * 1.05)) : e * .5;
          ctx.strokeStyle = rgba(k % 2 ? c2 : c1, .14 + lit * .75); ctx.lineWidth = 2.4 + lit * 1.6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(cx, cy, W * .405, a0, a0 + .78); ctx.stroke();
        }
        // orbiting motes with short light trails
        for (const m of motes) {
          m.a += (m.v * .012) * (1 + e * 2.5 + thinking * 1.5);
          const x = cx + Math.cos(m.a) * W * m.r, y = cy + Math.sin(m.a) * W * m.r * .96;
          m.tr.push([x, y]); if (m.tr.length > 9) m.tr.shift();
          for (let j = 1; j < m.tr.length; j++) { ctx.strokeStyle = rgba(c1, j / m.tr.length * (.35 + e * .4)); ctx.lineWidth = j / m.tr.length * 1.6; ctx.beginPath(); ctx.moveTo(m.tr[j - 1][0], m.tr[j - 1][1]); ctx.lineTo(m.tr[j][0], m.tr[j][1]); ctx.stroke(); }
          ctx.fillStyle = rgba(mixWhite(c1, .5), .7 + e * .3); ctx.beginPath(); ctx.arc(x, y, 1.1 + e, 0, Math.PI * 2); ctx.fill();
        }
        // speaking: an equalizer of bars standing on the sphere
        if (mode === 'speaking' || (mode !== 'listening' && e > .55)) {
          const n = 64;
          for (let k = 0; k < n; k++) {
            const a = k / n * Math.PI * 2, h = W * (.008 + (level * .9 + e * .25) * (.5 + .5 * Math.sin(t * 9 + k * 1.7) * Math.sin(t * 3.1 + k * .6)) * .06);
            ctx.strokeStyle = rgba(k % 2 ? c1 : c2, .5 + e * .4); ctx.lineWidth = 1.6; ctx.lineCap = 'round';
            const r0 = R * 1.08;
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * (r0 + h), cy + Math.sin(a) * (r0 + h)); ctx.stroke();
          }
        }
        // listening: rings that fall inward toward the sphere
        if (mode === 'listening') {
          for (let k = 0; k < 3; k++) { const p = 1 - ((t * .7 + k / 3) % 1);
            ctx.strokeStyle = rgba(c2, (1 - p) * (.35 + level * .6)); ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.arc(cx, cy, R * 1.05 + (W * .38 - R) * p, 0, Math.PI * 2); ctx.stroke(); }
        }
        // the label written around the ring (agent name · status)
        if (label) {
          ctx.save(); ctx.font = `600 ${Math.max(8, W * .028)}px ui-monospace, Menlo, monospace`; ctx.fillStyle = rgba(c1, .75); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const txt = label.toUpperCase(), lr = W * .428, step = Math.max(8, W * .028) * .9 / lr;
          let a = -Math.PI / 2 - (txt.length - 1) * step / 2;
          for (const ch of txt) { ctx.save(); ctx.translate(cx + Math.cos(a) * lr, cy + Math.sin(a) * lr); ctx.rotate(a + Math.PI / 2); ctx.fillText(ch, 0, 0); ctx.restore(); a += step; }
          ctx.restore();
        }
        ctx.lineCap = 'butt';
      }

      // Pulse skin: sonar rings drifting out from the sphere
      if (skin === 'pulse') {
        for (let k = 0; k < 3; k++) {
          const p = ((t * .45 + k / 3) % 1);
          ctx.strokeStyle = rgba(c1, (1 - p) * (.45 + e * .4)); ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(cx, cy, R + (ringR - R) * p * 1.05, 0, Math.PI * 2); ctx.stroke();
        }
      }
      // Sphere body
      const body = ctx.createRadialGradient(cx - R * .3, cy - R * .35, R * .1, cx, cy, R);
      body.addColorStop(0, skin === 'eclipse' ? 'rgba(10,10,14,.95)' : skin === 'hologram' ? rgba(c1, .12) : skin === 'crucible' ? 'rgba(40,6,4,.9)' : rgba(c1, .35));
      body.addColorStop(1, skin === 'eclipse' ? 'rgba(0,0,0,.98)' : 'rgba(4,10,14,.85)');
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

      // Aurora inside the sphere
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, R * .98, 0, Math.PI * 2); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      const layers = ['reactor', 'overlord', 'crucible', 'hologram', 'tide', 'vortex', 'circuit', 'solar', 'ember', 'crystal', 'quasar', 'glyph', 'arc', 'globe', 'gyro', 'singularity', 'neural', 'sonar', 'halo'].includes(skin) ? [] : [[c1, 0, .62, .9], [c2, 2.1, .52, .7], [c3, 4.2, .48, .65]];
      const dim = skin === 'eclipse' ? .18 : 1;
      if (skin === 'reactor') {
        // Arc-reactor: concentric rings, rotating spokes, hot core
        for (let k = 1; k <= 3; k++) { ctx.strokeStyle = rgba(c1, .25 + k * .12 + e * .2); ctx.lineWidth = k === 3 ? 2.2 : 1.2; ctx.beginPath(); ctx.arc(cx, cy, R * (.28 + k * .2), 0, Math.PI * 2); ctx.stroke(); }
        for (let k = 0; k < 6; k++) { const a = spin * 1.6 + k * Math.PI / 3; ctx.strokeStyle = rgba(c2, .5 + e * .4); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(cx, cy, R * .78, a, a + .32); ctx.stroke(); }
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * .5); g.addColorStop(0, rgba(c1, .9)); g.addColorStop(1, rgba(c1, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * .5, 0, Math.PI * 2); ctx.fill();
      }
      if (skin === 'overlord') {
        // Overlord: a cold machine core. Armored plates turn in opposite directions around a hot red heart,
        // and a scan line sweeps the sphere; everything flares while it thinks or speaks.
        const heart = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * (.42 + e * .18));
        heart.addColorStop(0, `rgba(255,${200 + e * 55 | 0},${170 + e * 60 | 0},${.85 + e * .15})`); heart.addColorStop(.35, rgba(c1, .75 + e * .25)); heart.addColorStop(1, rgba(c1, 0));
        ctx.fillStyle = heart; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
        [[.88, 8, 1, .32], [.66, 5, -1.7, .5], [.47, 3, 2.6, .7]].forEach(([rr, n, dir, gap]) => {
          ctx.lineWidth = R * (rr > .8 ? .1 : .08); ctx.lineCap = 'butt';
          for (let k = 0; k < n; k++) {
            const a = spin * dir + k * Math.PI * 2 / n;
            ctx.strokeStyle = `rgba(${28 + e * 40 | 0},${10 + e * 6 | 0},${12 + e * 6 | 0},.92)`;
            ctx.beginPath(); ctx.arc(cx, cy, R * rr, a, a + Math.PI * 2 / n - gap); ctx.stroke();
            ctx.strokeStyle = rgba(c1, .35 + e * .5); ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(cx, cy, R * rr + R * .05, a, a + Math.PI * 2 / n - gap); ctx.stroke();
            ctx.lineWidth = R * (rr > .8 ? .1 : .08);
          }
        });
        const sy = cy + Math.sin(t * (1.2 + e * 2.5)) * R * .8;
        const scan = ctx.createLinearGradient(cx, sy - R * .12, cx, sy + R * .12);
        scan.addColorStop(0, rgba(c1, 0)); scan.addColorStop(.5, rgba([255, 120, 100], .35 + e * .45)); scan.addColorStop(1, rgba(c1, 0));
        ctx.fillStyle = scan; ctx.fillRect(cx - R, sy - R * .12, R * 2, R * .24);
      }
      if (skin === 'hologram') {
        // Hologram: a calm wireframe globe. Latitude and longitude lines ripple slowly, the far side fades,
        // and a few motes drift through it. Speaking makes the ripples run faster.
        const ry = spin * .6, rx = .35 + Math.sin(t * .2) * .12, rip = .04 + e * .06;
        ctx.lineWidth = 1;
        const line = pts => { for (let i = 1; i < pts.length; i++) { const [x0, y0, z0] = pts[i - 1], [x1, y1, z1] = pts[i]; ctx.strokeStyle = rgba(c1, .08 + (z0 + z1) / 2 * (.5 + e * .35)); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); } };
        for (let la = -3; la <= 3; la++) {
          const ph = la / 4 * Math.PI / 2, pts = [];
          for (let k = 0; k <= 48; k++) { const a = k / 48 * Math.PI * 2, w = 1 + Math.sin(a * 4 + t * (1.2 + e * 3) + la) * rip; pts.push(proj({ x: Math.cos(ph) * Math.cos(a) * w, y: Math.sin(ph) * w, z: Math.cos(ph) * Math.sin(a) * w }, cx, cy, R, ry, rx, .92)); }
          line(pts);
        }
        for (let lo = 0; lo < 12; lo++) {
          const a = lo / 12 * Math.PI * 2, pts = [];
          for (let k = 0; k <= 32; k++) { const ph = -Math.PI / 2 + k / 32 * Math.PI, w = 1 + Math.sin(ph * 5 + t * (1.2 + e * 3) + lo) * rip; pts.push(proj({ x: Math.cos(ph) * Math.cos(a) * w, y: Math.sin(ph) * w, z: Math.cos(ph) * Math.sin(a) * w }, cx, cy, R, ry, rx, .92)); }
          line(pts);
        }
        for (const st of stars) {
          st.a += .003 + st.s * .004;
          const [x, y, z] = proj({ x: Math.cos(st.a) * st.r, y: Math.sin(st.a * 1.3) * st.r * .8, z: Math.sin(st.a) * st.r }, cx, cy, R, ry * .5, rx, .9);
          ctx.fillStyle = rgba(mixWhite(c1, .65), .25 + z * .6); ctx.beginPath(); ctx.arc(x, y, .5 + z * 1.1, 0, Math.PI * 2); ctx.fill();
        }
      }
      if (skin === 'crucible') {
        // Crucible (Axiom's): a molten lattice of jagged points wired to their neighbours. It turns on a tilted axis,
        // strains outward against its shell (more while he thinks or speaks), and sheds embers from a white-gold core.
        // v3.3: at small sizes (N28C's header and talk bar) everything scales down so it reads as a lattice, not a light ball
        const ry = spin * 1.1, rx = Math.sin(t * .37) * .5, strain = .86 + e * .12;
        const sc = Math.max(.4, Math.min(1, R / 60)), step = R < 16 ? 3 : R < 34 ? 2 : 1;
        const heart = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * (.3 + sc * .2 + e * .15));
        const hA = .35 + sc * .45;
        heart.addColorStop(0, `rgba(255,${225 + e * 30 | 0},${150 + e * 60 | 0},${(.7 + e * .3) * hA})`); heart.addColorStop(.4, rgba([255, 110, 30], (.45 + e * .35) * hA)); heart.addColorStop(1, rgba([255, 40, 30], 0));
        ctx.fillStyle = heart; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
        const P = crucible.map(p => { const k = strain * p.j * (1 + Math.sin(t * (1.6 + e * 4) * p.s + p.ph) * (.05 + e * .08)); return proj(p, cx, cy, R, ry, rx, Math.min(.99, k)); });
        ctx.lineWidth = Math.max(.6, sc);
        crucibleLinks.forEach((ns, i) => i % step || ns.forEach(j => {
          const [x0, y0, z0] = P[i], [x1, y1, z1] = P[j], z = (z0 + z1) / 2, flick = .65 + .35 * Math.sin(t * 9 + i * 1.7 + j);
          ctx.strokeStyle = `rgba(255,${80 + z * 140 | 0},${20 + z * 40 | 0},${(.1 + z * .55 + e * .25) * flick})`;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        }));
        P.forEach(([x, y, z], i) => { if (i % step) return; const s = (1.8 + z * 2) * sc; ctx.fillStyle = `rgba(255,${150 + z * 105 | 0},${60 + z * 80 | 0},${.25 + z * .7})`; ctx.fillRect(x - s / 2, y - s / 2, s, s); });
        for (const m of embers) {
          m.d += (.004 + e * .012) * m.v; if (m.d > 1) { m.d = 0; m.a = Math.random() * 6.28; }
          const x = cx + Math.cos(m.a) * R * m.d * .95, y = cy + Math.sin(m.a) * R * m.d * .95;
          ctx.fillStyle = `rgba(255,${200 - m.d * 120 | 0},60,${(1 - m.d) * (.5 + e * .4)})`; ctx.beginPath(); ctx.arc(x, y, (.8 + (1 - m.d)) * sc, 0, Math.PI * 2); ctx.fill();
        }
      }
      // 3.13 Tide: water fills the sphere; the level and the waves rise when Nexus listens or speaks
      if (skin === 'tide') {
        const lvl = cy + R * (.35 - e * .45);
        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = rgba(k === 0 ? c1 : k === 1 ? c2 : c3, .28 - k * .06);
          ctx.beginPath(); ctx.moveTo(cx - R, cy + R);
          for (let x = -R; x <= R; x += 3) ctx.lineTo(cx + x, lvl + k * R * .08 + Math.sin(x / R * (3 + k) + t * (1.4 + k * .5) * (1 + e * 1.5)) * R * (.05 + e * .07));
          ctx.lineTo(cx + R, cy + R); ctx.closePath(); ctx.fill();
        }
        for (const st of stars) { st.a += .01 + st.s * .01; const x = cx + Math.cos(st.a * 7) * R * st.r * .8, y = cy + R - ((t * (.15 + st.s * .2) + st.z) % 1) * (cy + R - lvl); ctx.fillStyle = rgba(mixWhite(c1, .6), .35); ctx.beginPath(); ctx.arc(x, y, .7 + st.z, 0, Math.PI * 2); ctx.fill(); }
      }
      // 3.13 Vortex: a small spiral galaxy turning around a bright core; it spins up while Nexus works
      if (skin === 'vortex') {
        for (let arm = 0; arm < 3; arm++) for (let k = 0; k < 60; k++) {
          const p = k / 60, a = spin * (1.2 + e * 2) + arm * Math.PI * 2 / 3 + p * 5.2, r = R * (.08 + p * .9);
          ctx.fillStyle = rgba(p < .3 ? mixWhite(c1, .6) : arm % 2 ? c2 : c1, (1 - p) * (.55 + e * .35));
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * .82, (1 - p) * R * .06 + .6, 0, Math.PI * 2); ctx.fill();
        }
      }
      // 3.13 Circuit: traces on a chip; pulses of light run along them, faster as energy rises
      if (skin === 'circuit') {
        ctx.lineWidth = Math.max(1, R * .025); ctx.lineCap = 'round';
        circuit.forEach((tr, i) => {
          ctx.strokeStyle = rgba(c1, .22); ctx.beginPath(); tr.forEach(([x, y], j) => { const X = cx + x * R, Y = cy + y * R; j ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke();
          const p = ((t * (.25 + e * .8) + i * .17) % 1), seg = Math.min(tr.length - 2, Math.floor(p * (tr.length - 1))), f = p * (tr.length - 1) - seg;
          const [x0, y0] = tr[seg], [x1, y1] = tr[seg + 1], X = cx + (x0 + (x1 - x0) * f) * R, Y = cy + (y0 + (y1 - y0) * f) * R;
          const g = ctx.createRadialGradient(X, Y, 0, X, Y, R * .14); g.addColorStop(0, rgba(mixWhite(c1, .5), .9)); g.addColorStop(1, rgba(c1, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X, Y, R * .14, 0, Math.PI * 2); ctx.fill();
          const [ex, ey] = tr[tr.length - 1]; ctx.fillStyle = rgba(c1, .6); ctx.beginPath(); ctx.arc(cx + ex * R, cy + ey * R, R * .035, 0, Math.PI * 2); ctx.fill();
        });
        ctx.strokeStyle = rgba(c1, .5 + e * .4); ctx.lineWidth = Math.max(1, R * .03); ctx.strokeRect(cx - R * .18, cy - R * .18, R * .36, R * .36);
      }
      // 3.13 Solar: a small sun with a turning surface and flares that leap off it when Nexus speaks
      if (skin === 'solar') {
        const hot = [255, 170 + e * 60 | 0, 60];
        const sun = ctx.createRadialGradient(cx, cy, 0, cx, cy, R); sun.addColorStop(0, `rgba(255,245,210,${.95})`); sun.addColorStop(.45, rgba(hot, .9)); sun.addColorStop(1, rgba([255, 80, 30], .55)); ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
        for (const st of stars) { const a = st.a + spin * .3, rr = R * st.r * .9, x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * .9; ctx.fillStyle = `rgba(255,${120 + st.z * 80 | 0},40,${.25 + .2 * Math.sin(t * 3 + st.a * 5)})`; ctx.beginPath(); ctx.arc(x, y, R * (.04 + st.z * .05), 0, Math.PI * 2); ctx.fill(); }
      }
      // 4.0 Ember: a bed of glowing coals at the bottom with sparks rising off it; they flare when Nexus speaks
      if (skin === 'ember') {
        const hot = [255, 120 + e * 70 | 0, 40];
        const bed = ctx.createRadialGradient(cx, cy + R * .9, 0, cx, cy + R * .9, R * 1.1); bed.addColorStop(0, rgba([255, 230, 170], .85)); bed.addColorStop(.35, rgba(hot, .7)); bed.addColorStop(1, rgba([120, 20, 10], 0));
        ctx.fillStyle = bed; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
        for (const st of stars) {
          const life = (t * (.18 + st.s * .25) * (1 + e * 1.5) + st.z) % 1, x = cx + Math.sin(st.a * 9 + t * (1 + st.s)) * R * .55 * st.r + Math.cos(st.a) * R * .3, y = cy + R * .85 - life * R * 1.7;
          ctx.fillStyle = `rgba(255,${200 - life * 140 | 0},${90 - life * 80 | 0},${(1 - life) * (.7 + e * .3)})`; ctx.beginPath(); ctx.arc(x, y, (1 - life) * (R * .03) + .6, 0, Math.PI * 2); ctx.fill();
        }
      }
      // 4.0 Crystal: a slowly turning faceted gem; facets catch the light as it turns
      if (skin === 'crystal') {
        const n = 7, ry = spin * .5;
        const top = [0, -1.05, 0], bot = [0, 1.05, 0], ring = Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2 + ry; return [Math.cos(a) * .82, -.15, Math.sin(a) * .82]; });
        const P = ([x, y, z]) => [cx + x * R * .9, cy + y * R * .9, z];
        const tri = (a, b, c, k) => { const [ax, ay, az] = P(a), [bx, by, bz] = P(b), [qx, qy, qz] = P(c), z = (az + bz + qz) / 3; if (z < -.15) return;
          const lit = .25 + .55 * Math.max(0, Math.sin(k * 1.7 + t * .8)) * (z + .4) + e * .25;
          ctx.fillStyle = rgba(k % 2 ? c1 : mixWhite(c1, .35), Math.min(.85, lit * .55)); ctx.strokeStyle = rgba(mixWhite(c1, .6), .35 + e * .3); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(qx, qy); ctx.closePath(); ctx.fill(); ctx.stroke(); };
        for (let k = 0; k < n; k++) { const a = ring[k], b = ring[(k + 1) % n]; tri(top, a, b, k); tri(bot, a, b, k + n); }
      }
      // 4.0 Quasar: a bright disc seen at an angle with two jets shooting out of the poles; the jets lengthen while it works
      if (skin === 'quasar') {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(-.5);
        for (let k = 0; k < 4; k++) { ctx.strokeStyle = rgba(k % 2 ? c2 : c1, .55 - k * .1 + e * .2); ctx.lineWidth = R * (.08 - k * .015); ctx.beginPath(); ctx.ellipse(0, 0, R * (.35 + k * .17), R * (.09 + k * .045), 0, spin * (k % 2 ? -1 : 1), spin * (k % 2 ? -1 : 1) + Math.PI * 1.6); ctx.stroke(); }
        const jl = R * (.75 + e * .5 + Math.sin(t * 3) * .05);
        for (const d of [-1, 1]) { const g = ctx.createLinearGradient(0, 0, 0, d * jl); g.addColorStop(0, rgba(mixWhite(c1, .7), .9)); g.addColorStop(1, rgba(c1, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-R * .05, 0); ctx.lineTo(R * .05, 0); ctx.lineTo(R * .015, d * jl); ctx.lineTo(-R * .015, d * jl); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
      // 4.0 Glyph: columns of small glowing marks rain down inside the glass, quicker as energy rises
      if (skin === 'glyph') {
        const cols = 11, cw = R * 2 / cols;
        ctx.font = `${Math.max(6, cw * .95) | 0}px ui-monospace, Menlo, monospace`; ctx.textAlign = 'center';
        for (let k = 0; k < cols; k++) {
          const speed = .35 + ((k * 37) % 11) / 11 * .5, head = ((t * speed * (1 + e * 1.8) + k * .29) % 1.4) * R * 2.4 - R * .2;
          for (let j = 0; j < 9; j++) {
            const y = cy - R + head - j * cw * 1.05; if (y < cy - R - cw || y > cy + R + cw) continue;
            const ch = '01<>[]{}+=*#'[(k * 7 + j * 3 + (t * 6 | 0)) % 12];
            ctx.fillStyle = rgba(j === 0 ? mixWhite(c1, .75) : c1, (1 - j / 9) * (.75 + e * .25)); ctx.fillText(ch, cx - R + cw * (k + .5), y);
          }
        }
      }
      if (skin === 'nebula') {
        for (const st of stars) {
          st.a += (.004 + st.s * .01) * (1 + e * 2);
          const x = cx + Math.cos(st.a) * R * st.r, y = cy + Math.sin(st.a * (1 + st.z * .2)) * R * st.r * .85;
          ctx.fillStyle = rgba(st.z > .5 ? c2 : [255, 255, 255], .35 + .5 * Math.abs(Math.sin(t * 2 + st.a * 3)));
          ctx.beginPath(); ctx.arc(x, y, .6 + st.z * 1.2, 0, Math.PI * 2); ctx.fill();
        }
      }

      // ===== 4.8.0 skins =====
      if (skin === 'arc') {
        // Arc Reactor: a triangle core inside ten glowing coil segments, with a bright ring that hums when it speaks
        const hum = .5 + .5 * Math.sin(t * 14) * e;
        for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 - Math.PI / 2;
          ctx.strokeStyle = rgba(mixWhite(c1, .3), .55 + e * .35); ctx.lineWidth = R * .13; ctx.beginPath(); ctx.arc(cx, cy, R * .66, a + .06, a + Math.PI / 5 - .06); ctx.stroke(); }
        ctx.strokeStyle = rgba(mixWhite(c1, .6), .7 + hum * .3); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R * .5, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = rgba(c1, .5); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R * .86, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = rgba(mixWhite(c1, .7), .5 + e * .4); ctx.beginPath();
        for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * 2.094; ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * R * .34, cy + Math.sin(a) * R * .34); }
        ctx.closePath(); ctx.fill();
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * .55); g.addColorStop(0, `rgba(255,255,255,${.6 + e * .4})`); g.addColorStop(1, rgba(c1, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * .55, 0, Math.PI * 2); ctx.fill();
      }
      if (skin === 'globe') {
        // Holo globe: a turning point sphere with latitude lines and blips that ping on its surface
        const ry = t * .35 + spin * .2, rx = -.35;
        for (const p of globe) { const [x, y, z] = proj(p, cx, cy, R * .9, ry, rx); ctx.fillStyle = rgba(z > .5 ? mixWhite(c1, .3) : c1, .08 + z * .7); ctx.fillRect(x - .7, y - .7, 1.4 + z, 1.4 + z); }
        for (let k = -2; k <= 2; k++) { const yy = k / 3; ctx.strokeStyle = rgba(c1, .18); ctx.lineWidth = .8; ctx.beginPath(); ctx.ellipse(cx, cy + yy * R * .9 * Math.cos(rx), R * .9 * Math.sqrt(1 - yy * yy), R * .9 * Math.sqrt(1 - yy * yy) * Math.abs(Math.sin(rx)), 0, 0, Math.PI * 2); ctx.stroke(); }
        for (let k = 0; k < 4; k++) { const p = globe[(k * 61 + (t * .5 | 0) * 17) % globe.length], [x, y, z] = proj(p, cx, cy, R * .9, ry, rx); if (z < .5) continue; const q = (t * .9 + k * .25) % 1;
          ctx.strokeStyle = rgba(c2, (1 - q) * .9); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, 2 + q * R * .18, 0, Math.PI * 2); ctx.stroke(); }
      }
      if (skin === 'gyro') {
        // Gyroscope: three rings tumbling on different axes around a bright bead
        [[t * .7, .2, c1], [t * -.5, 1.2, c2], [t * .4 + 1, 2.2, c3]].forEach(([a, tilt, c], i) => {
          const sq = Math.abs(Math.cos(a * (1 + e)));
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt + t * .1 * (i - 1));
          ctx.strokeStyle = rgba(c, .5 + e * .4); ctx.lineWidth = 1.8 - i * .3; ctx.beginPath(); ctx.ellipse(0, 0, R * (.82 - i * .14), R * (.82 - i * .14) * Math.max(.06, sq), 0, 0, Math.PI * 2); ctx.stroke();
          ctx.restore(); });
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * .22); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, rgba(c1, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * .22, 0, Math.PI * 2); ctx.fill();
      }
      if (skin === 'singularity') {
        // Singularity: a black hole. Light spirals in to an event horizon that swells while it thinks
        for (let k = 0; k < 90; k++) { const f = ((k / 90 + t * .05) % 1), a = k * 2.4 + t * (1.5 + (1 - f) * 2), r = R * (.25 + f * .75);
          ctx.fillStyle = rgba(k % 3 ? c1 : mixWhite(c2, .4), f * .9); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * .42, .6 + f * 1.3, 0, Math.PI * 2); ctx.fill(); }
        const hz = R * (.24 + e * .08); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx, cy, hz, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = rgba(mixWhite(c1, .6), .8); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, hz * 1.08, 0, Math.PI * 2); ctx.stroke();
      }
      if (skin === 'neural') {
        // Neural: a turning web of nodes; signals race along the links, faster while it thinks
        const ry = t * .25, rx = Math.sin(t * .2) * .4, P = neural.map(p => proj(p, cx, cy, R * .82, ry, rx, p.j * .95));
        neuralLinks.forEach((ls, i) => ls.forEach(j => { const a = P[i], b = P[j], z = (a[2] + b[2]) / 2; ctx.strokeStyle = rgba(c1, .08 + z * .3); ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
          const q = (t * (.6 + e * 1.6) + neural[i].ph) % 1; if ((i + j) % 3 === 0) { ctx.fillStyle = rgba(mixWhite(c2, .5), z * .9); ctx.beginPath(); ctx.arc(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, 1.3, 0, Math.PI * 2); ctx.fill(); } }));
        P.forEach(([x, y, z], i) => { ctx.fillStyle = rgba(z > .55 ? mixWhite(c1, .4) : c1, .25 + z * .7); ctx.beginPath(); ctx.arc(x, y, 1 + z * 2 + (Math.sin(t * 3 + neural[i].ph) > .9 ? 1.5 : 0), 0, Math.PI * 2); ctx.fill(); });
      }
      if (skin === 'sonar') {
        // Sonar: a radar screen. A sweeping beam paints blips that fade until it comes round again
        for (let k = 1; k <= 3; k++) { ctx.strokeStyle = rgba(c1, .25); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R * k / 3.2, 0, Math.PI * 2); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
        const sw = t * (1.2 + e * 1.5);
        if (ctx.createConicGradient) { const g = ctx.createConicGradient(sw - .9, cx, cy); g.addColorStop(0, rgba(c1, 0)); g.addColorStop(.143, rgba(c1, .55)); g.addColorStop(.1431, rgba(c1, 0)); g.addColorStop(1, rgba(c1, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill(); }
        for (const b of sonarPings) { const d = (((sw % 6.283) - b.a) % 6.283 + 6.283) % 6.283; if (d < .05) b.life = 1; b.life *= .985;
          ctx.fillStyle = rgba(mixWhite(c1, .5), b.life); ctx.beginPath(); ctx.arc(cx + Math.cos(b.a) * R * b.r, cy + Math.sin(b.a) * R * b.r, 2.2, 0, Math.PI * 2); ctx.fill(); }
      }
      if (skin === 'halo') {
        // Halo: calm and minimal. One bright ring that breathes, a soft glow and nothing else
        const r = R * (.62 + Math.sin(t * 1.2) * .03 + e * .1);
        ctx.shadowColor = rgba(c1, 1); ctx.shadowBlur = 16 + e * 20; ctx.strokeStyle = rgba(mixWhite(c1, .4), .9); ctx.lineWidth = 2.4 + e * 2;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0;
      }
      if (skin === 'storm') {
        // Storm (Flash): the aurora churns faster and lightning forks across the inside of the sphere
        if (Math.random() < .03 + e * .2) { let x = cx + (Math.random() - .5) * R * .6, y = cy - R * .9; const path = [[x, y]]; while (y < cy + R * .8) { x += (Math.random() - .5) * R * .35; y += R * (.1 + Math.random() * .12); path.push([x, y]); } bolts.push({ path, life: 1 }); }
        for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.life -= .09; if (b.life <= 0) { bolts.splice(i, 1); continue; }
          ctx.strokeStyle = rgba(mixWhite(c1, .7), b.life); ctx.lineWidth = 1.6; ctx.shadowColor = rgba(c1, 1); ctx.shadowBlur = 10;
          ctx.beginPath(); b.path.forEach(([x, y], k) => ctx[k ? 'lineTo' : 'moveTo'](x, y)); ctx.stroke(); ctx.shadowBlur = 0; }
      }
      layers.forEach(([c, off, size, alpha], i) => {
        alpha *= dim;
        const ox = Math.cos(t * (.4 + i * .13) + off) * R * (.22 + e * .1);
        const oy = Math.sin(t * (.5 + i * .11) + off) * R * (.2 + e * .1);
        const g = ctx.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, R * size * 1.3);
        g.addColorStop(0, rgba(c, alpha * (.55 + e * .45)));
        g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g;
        blob(cx + ox, cy + oy, R * size, t * (.8 + i * .3) + off, .1 + e * .22);
        ctx.fill();
      });
      // White core breathes with energy
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * (.35 + e * .25));
      core.addColorStop(0, `rgba(255,255,255,${(.55 + e * .4) * (skin === 'eclipse' || skin === 'singularity' ? .08 : skin === 'halo' || skin === 'sonar' ? .1 : skin === 'globe' || skin === 'neural' || skin === 'gyro' ? .2 : skin === 'arc' ? .9 : skin === 'overlord' ? .25 : skin === 'crucible' ? .25 * Math.min(1, R / 60) : skin === 'hologram' ? .12 : skin === 'reactor' ? 1.1 : skin === 'glyph' ? .15 : skin === 'crystal' ? .45 : 1)})`);
      core.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = core; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // 3.13 Solar: flares outside the sphere
      if (skin === 'solar') {
        for (let k = 0; k < 5; k++) { const a = k * 1.256 + t * .15, h = R * (.12 + (.5 + .5 * Math.sin(t * 1.3 + k * 2)) * (.12 + e * .35));
          const g = ctx.createRadialGradient(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 0, cx + Math.cos(a) * R, cy + Math.sin(a) * R, h); g.addColorStop(0, `rgba(255,190,80,${.55 + e * .3})`); g.addColorStop(1, 'rgba(255,90,30,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, h, 0, Math.PI * 2); ctx.fill(); }
      }
      if (skin === 'singularity') {
        // the accretion disk crosses in front of the sphere
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(cx - R * 1.45, cy, cx + R * 1.45, cy); g.addColorStop(0, rgba(c1, 0)); g.addColorStop(.5, rgba(mixWhite(c1, .5), .55 + e * .35)); g.addColorStop(1, rgba(c1, 0));
        ctx.strokeStyle = g; ctx.lineWidth = 2 + e * 2; ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.4, R * .2, -.12, 0, Math.PI); ctx.stroke(); ctx.restore();
      }
      // Glass rim + specular highlight
      ctx.lineWidth = skin === 'eclipse' ? 2.6 : 1.2;
      ctx.strokeStyle = rgba(c1, .55 + e * .35);
      if (skin === 'eclipse') { ctx.shadowColor = rgba(c1, 1); ctx.shadowBlur = 18 + e * 20; }
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
      const spec = ctx.createLinearGradient(cx, cy - R, cx, cy);
      spec.addColorStop(0, 'rgba(255,255,255,.16)'); spec.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = spec;
      ctx.beginPath(); ctx.ellipse(cx, cy - R * .52, R * .62, R * .34, 0, 0, Math.PI * 2); ctx.fill();

      // Pixel skin: redraw the frame at low resolution, scaled back up without smoothing
      if (skin === 'pixel') {
        const n = Math.max(24, Math.round(W / 6));
        if (!pix) { pix = document.createElement('canvas'); }
        pix.width = n; pix.height = n;
        const p = pix.getContext('2d');
        p.imageSmoothingEnabled = false; p.clearRect(0, 0, n, n); p.drawImage(canvas, 0, 0, n, n);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(pix, 0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
      }

      if (running && canvas.isConnected !== false) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    return {
      pulse(n = .3) { target = Math.min(1, target + n); },
      setLevel(v) { level = Math.max(level, Math.min(1, v)); },
      setMode(m) { mode = m; },
      setColor(hex, instant) { goal = hexToRgb(hex); if (instant) rgb = goal.slice(); },
      setSkin(s) { skin = s || 'aurora'; },
      setDetail(on) { detail = !!on; },
      setLabel(txt) { label = String(txt || '').slice(0, 40); },
      stop() { running = false; },
      refit: fit
    };
  }

  // 4.8.0 signature orbs: each agent's own look (turned on in Settings → Appearance → Orb). Axiom always wears Crucible.
  const SIGNATURE = { solis: 'solar', neodela: 'nebula', flash: 'storm', lyte: 'halo', paragon: 'arc' };
  const SKINS_480 = ['arc', 'globe', 'gyro', 'singularity', 'neural', 'sonar', 'storm', 'halo'];
  // the skin to draw for an agent: Crucible for Axiom, the agent's signature (if that's on), else your own skin
  function skinFor(p, settings = {}, skinsOn = true) {
    if (p?.apex) return 'crucible';
    if (settings.signatureOrbs && SIGNATURE[p?.id]) return SIGNATURE[p.id];
    return skinsOn ? settings.orbSkin || 'aurora' : 'aurora';
  }
  const detailOn = settings => (settings || {}).orbStyle !== 'classic';
  window.NexusOrb = { create, skinFor, detailOn, SIGNATURE, SKINS_480 };
})();
