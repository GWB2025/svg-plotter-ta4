/* All drawing coordinates exposed by the engine are millimetres. */
(function (root) {
  'use strict';

  const pageSizes = { a6: [148, 105], a5: [210, 148], a4: [297, 210], square: [140, 140], card: [85, 55] };
  const palettes = {
    ochre: { name: 'Ochre & ember', inks: ['#cf8e20', '#af482e', '#503038'], names: ['Ochre', 'Burnt sienna', 'Aubergine'], colours: ['#f7d478', '#e09127', '#cc4d26', '#5c2935', '#fee9b5'] },
    lagoon: { name: 'Deep estuary', inks: ['#70a899', '#267e84', '#193f51'], names: ['Sea glass', 'Teal', 'Prussian blue'], colours: ['#a9d1b3', '#55a6a0', '#176d7c', '#183a58', '#e6efc2'] },
    poppy: { name: 'Poppy & rose', inks: ['#da946b', '#c44750', '#713752'], names: ['Apricot', 'Vermilion', 'Mulberry'], colours: ['#f8b696', '#e57874', '#b63d53', '#532946', '#ffdbaf'] },
    dusk: { name: 'After dusk', inks: ['#9292b9', '#5c65a2', '#343a65'], names: ['Lilac', 'Iris', 'Indigo'], colours: ['#c1b9dc', '#9591c9', '#5e69a2', '#343558', '#efdbbf'] },
    earth: { name: 'Burnt earth', inks: ['#df812d', '#ac753e', '#553e32'], names: ['Orange', 'Light brown', 'Dark brown'], colours: ['#f8ca7a', '#d99a4d', '#a3663b', '#584236', '#ffedc7'] }
  };
  const defaults = Object.freeze({ seed: 4128, palette: 'ochre', page: 'a6', layout: 'pair', rotation: 0, count: 54, steps: 120, cohesion: 50, separation: 60, alignment: 55, grit: 32, grain: 38, nib: 0.35, hatching: true });
  const limits = { seed: [0, 99999999], rotation: [-25, 25], count: [10, 82], steps: [45, 180], cohesion: [0, 100], separation: [0, 100], alignment: [0, 100], grit: [0, 100], grain: [0, 100], nib: [0.1, 1.2] };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

  function normalise(input = {}) {
    const out = { ...defaults };
    for (const [key, [lo, hi]] of Object.entries(limits)) {
      const raw = input?.[key];
      if ((typeof raw !== 'number' && typeof raw !== 'string') || raw === '' || !Number.isFinite(Number(raw))) continue;
      const n = clamp(Number(raw), lo, hi);
      out[key] = key === 'nib' ? Math.round(n * 100) / 100 : Math.round(n);
    }
    if (input?.palette === 'weighted' || Object.hasOwn(palettes, input?.palette)) out.palette = input.palette;
    if (Object.hasOwn(pageSizes, input?.page)) out.page = input.page;
    if (['pair', 'single', 'triptych'].includes(input?.layout)) out.layout = input.layout;
    if (typeof input?.hatching === 'boolean') out.hatching = input.hatching;
    return out;
  }

  function random(seed, stream) {
    let state = (seed ^ Math.imul(stream, 0x9e3779b9)) >>> 0;
    return () => {
      state += 0x6d2b79f5;
      let n = Math.imul(state ^ state >>> 15, 1 | state);
      n ^= n + Math.imul(n ^ n >>> 7, 61 | n);
      return ((n ^ n >>> 14) >>> 0) / 4294967296;
    };
  }

  // Liang–Barsky segment clipping. Clipped geometry is shared by both outputs.
  function clipSegment(a, b, width, height) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    let enter = 0, leave = 1;
    for (const [p, q] of [[-dx, a[0]], [dx, width - a[0]], [-dy, a[1]], [dy, height - a[1]]]) {
      if (p === 0) { if (q < 0) return null; continue; }
      const t = q / p;
      if (p < 0) enter = Math.max(enter, t);
      else leave = Math.min(leave, t);
      if (enter > leave) return null;
    }
    return [[a[0] + dx * enter, a[1] + dy * enter], [a[0] + dx * leave, a[1] + dy * leave]];
  }

  function makePanels(cfg, w, h) {
    const n = { single: 1, pair: 2, triptych: 3 }[cfg.layout];
    const a = cfg.rotation * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    const gap = w * 0.028;
    const frameW = w * 0.84, frameH = h * 0.82;
    const fit = Math.min(1, w * 0.91 / (frameW * Math.abs(cos) + frameH * Math.abs(sin)), h * 0.9 / (frameH * Math.abs(cos) + frameW * Math.abs(sin)));
    const panelW = (frameW - (n - 1) * gap) / n;
    return Array.from({ length: n }, (_, i) => {
      const x = -frameW / 2 + i * (panelW + gap), y = -frameH / 2;
      const toPage = ([u, v]) => [w / 2 + fit * ((x + u) * cos - (y + v) * sin), h / 2 + fit * ((x + u) * sin + (y + v) * cos)];
      return { width: panelW, height: frameH, toPage, corners: [[0, 0], [panelW, 0], [panelW, frameH], [0, frameH]].map(toPage) };
    });
  }

  // Agents share a velocity field. Each also steers towards nearby flockmates,
  // aligns with their headings and turns away from the closest neighbours.
  function simulate(cfg) {
    const rng = random(cfg.seed, 1);
    const phase = rng() * Math.PI * 2, direction = rng() < 0.5 ? -1 : 1;
    const centres = Array.from({ length: 3 }, (_, i) => {
      const a = phase + i * Math.PI * 2 / 3;
      return { x: 50 + 35 * Math.cos(a), y: 50 + 37 * Math.sin(a), a: a + direction * Math.PI / 2 };
    });
    const vortex = { x: 36 + rng() * 30, y: 31 + rng() * 34 };
    const agents = Array.from({ length: cfg.count }, (_, i) => {
      const centre = centres[i % 3], angle = centre.a + (rng() - 0.5) * 1.1;
      const x = centre.x + (rng() - 0.5) * 31, y = centre.y + (rng() - 0.5) * 24;
      const colour = rng();
      return { x, y, vx: Math.cos(angle), vy: Math.sin(angle), speed: 0.75 + rng() * 0.65, ink: colour < 0.59 ? 0 : colour < 0.87 ? 1 : 2, weight: 0.35 + rng() * 1.7, track: [[x, y]] };
    });

    for (let step = 0; step < cfg.steps; step++) {
      const moves = agents.map(a => {
        let n = 0, cx = 0, cy = 0, alignX = 0, alignY = 0, avoidX = 0, avoidY = 0;
        for (const b of agents) {
          if (a === b) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
          if (d2 > 144 || d2 < 0.0001) continue;
          cx += dx; cy += dy; alignX += b.vx; alignY += b.vy; n++;
          if (d2 < 34) { avoidX -= dx / d2; avoidY -= dy / d2; }
        }
        const rx = a.x - vortex.x, ry = a.y - vortex.y, radius = Math.hypot(rx, ry) || 1;
        const ripple = Math.sin(a.y * 0.073 + phase) * 0.46 + Math.cos(a.x * 0.064 - phase) * 0.32;
        const radial = (33 - radius) * 0.022 + ripple;
        let dx = 0.123 * ((-ry * direction + radial * rx) / radius);
        let dy = 0.123 * ((rx * direction + radial * ry) / radius);
        if (n) {
          dx += cfg.cohesion * 0.00009 * cx / n + cfg.alignment * 0.00085 * (alignX / n - a.vx) + cfg.separation * 0.0016 * avoidX;
          dy += cfg.cohesion * 0.00009 * cy / n + cfg.alignment * 0.00085 * (alignY / n - a.vy) + cfg.separation * 0.0016 * avoidY;
        }
        const vx = a.vx + dx, vy = a.vy + dy, length = Math.hypot(vx, vy) || 1;
        return [vx / length, vy / length];
      });
      agents.forEach((a, i) => {
        [a.vx, a.vy] = moves[i]; a.x += a.vx * a.speed; a.y += a.vy * a.speed;
        if (step % 2 === 1 || step === cfg.steps - 1) a.track.push([a.x, a.y]);
      });
    }
    return agents;
  }

  function addClipped(paths, panel, points, props) {
    let run = [];
    function finish() {
      if (run.length > 1) paths.push({ ...props, points: run.map(panel.toPage) });
      run = [];
    }
    for (let i = 1; i < points.length; i++) {
      const clipped = clipSegment(points[i - 1], points[i], panel.width, panel.height);
      if (!clipped) { finish(); continue; }
      const [start, end] = clipped;
      if (Math.hypot(start[0] - end[0], start[1] - end[1]) < 0.00001) continue;
      const last = run[run.length - 1];
      if (last && Math.hypot(last[0] - start[0], last[1] - start[1]) > 0.00001) finish();
      if (!run.length) run.push(start);
      run.push(end);
    }
    finish();
  }

  function generate(input) {
    const cfg = normalise(input), [width, height] = pageSizes[cfg.page];
    const weighted = ['ochre', 'ochre', 'ochre', 'earth', 'earth', 'lagoon', 'poppy', 'dusk'];
    const choice = cfg.palette === 'weighted' ? weighted[Math.floor(random(cfg.seed, 77)() * weighted.length)] : cfg.palette;
    const palette = palettes[choice];
    const panels = makePanels(cfg, width, height), agents = simulate(cfg), paths = [];
    const colourRng = random(cfg.seed, 11);
    const base = colourRng() < 0.74 ? 0 : 1;
    panels.forEach((panel, index) => {
      const w = panel.width, h = panel.height, rng = random(cfg.seed, 34 + index);
      const offset = Math.floor(colourRng() * 2);
      panel.tones = index % 2 === 0 ? [base, base + 1, Math.min(3, base + 2 + offset)] : [Math.min(3, base + 2 + offset), base + 1, base];
      panel.diagonal = rng() < 0.5;
      if (cfg.hatching) {
        let y = -w * 0.32;
        while (y < h + w * 0.32) {
          const t = clamp(y / h, 0, 1), slope = index % 2 ? -0.30 : 0.30;
          const ink = (index % 2 ? 1 - t : t) > 0.68 ? 1 : 0;
          addClipped(paths, panel, [[0, y], [w, y + slope * w]], { panel: index, kind: 'hatch', ink });
          y += Math.max(cfg.nib * 1.55, 0.72 + (index % 2 ? t : 1 - t) * 1.65);
        }
      }
      for (const agent of agents) {
        const points = agent.track.map(([x, y]) => {
          const u = index % 2 ? 104 - x + 7 * Math.sin(y * 0.042) : x + (index ? 8 : -3);
          const v = y + (index % 2 ? 7 * Math.cos(x * 0.045) - 3 : 0);
          return [(u - 50) * w * 0.013 + w / 2, (v - 50) * h * 0.012 + h / 2];
        });
        addClipped(paths, panel, points, { panel: index, kind: 'trail', ink: agent.ink, weight: agent.weight });
      }

      if (cfg.grit) {
        const cols = 30, rows = Math.ceil(cols * h / w);
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          const x = (i + 0.5) * w / cols, y = (j + 0.5) * h / rows;
          const wave = Math.sin(i * 0.16 + j * 0.13 + cfg.seed) * 0.24 + 0.38;
          if (rng() < cfg.grit / 185 * wave) {
            const length = w / cols * (0.2 + rng() * 0.64);
            addClipped(paths, panel, [[x - length / 2, y], [x + length / 2, y]], { panel: index, kind: 'grit', ink: rng() > 0.68 ? 1 : 2 });
          }
        }
      }
    });
    const measures = paths.map(path => {
      let length = 0;
      for (let i = 1; i < path.points.length; i++) length += Math.hypot(path.points[i][0] - path.points[i-1][0], path.points[i][1] - path.points[i-1][1]);
      return { length, samples: Math.ceil(length / 0.2) + 2 };
    });
    // SVG Plotter samples lines at 0.2 mm, up to 250,000 points per job.
    // Keep whole strokes distributed across both panels when a large print exceeds that budget.
    const budget = 240000, total = measures.reduce((sum, m) => sum + m.samples, 0);
    const keep = Math.min(1, budget / total), penPaths = [];
    const stats = { length: 0, samples: 0, passes: 0, thinned: 0 };
    let allowance = 0;
    paths.forEach((path, i) => {
      const m = measures[i];
      allowance += keep * m.samples;
      if (allowance + 0.000001 < m.samples || stats.samples + m.samples > budget) return;
      allowance -= m.samples;
      penPaths.push(path); stats.length += m.length; stats.samples += m.samples;
    });
    stats.thinned = paths.length - penPaths.length;
    stats.passes = new Set(penPaths.map(p => p.ink)).size;
    return { cfg, width, height, palette, panels, paths, penPaths, stats };
  }

  function toSVG(model) {
    const { width, height, cfg, penPaths, palette } = model;
    const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="' + width + 'mm" height="' + height + 'mm" viewBox="0 0 ' + width + ' ' + height + '">', '<title>Flock Print Studio — seed ' + cfg.seed + '</title>', '<metadata>' + JSON.stringify(cfg) + '</metadata>'];
    palette.inks.forEach((ink, i) => {
      const pass = penPaths.filter(p => p.ink === i);
      if (!pass.length) return;
      lines.push('<g id="pen-' + (i+1) + '" inkscape:groupmode="layer" inkscape:label="' + (i+1) + ' ' + palette.names[i] + '" fill="none" stroke="' + ink + '" stroke-width="' + cfg.nib + '" stroke-linecap="round" stroke-linejoin="round">');
      for (const p of pass) lines.push('<polyline points="' + p.points.map(pt => pt.map(v => +v.toFixed(3)).join(',')).join(' ') + '"/>');
      lines.push('</g>');
    });
    lines.push('</svg>');
    return lines.join('\n');
  }

  const api = { defaults, limits, pageSizes, palettes, normalise, random, clipSegment, generate, toSVG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlockEngine = api;
})(globalThis);
