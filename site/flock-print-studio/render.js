(function () {
  'use strict';
  const paper = '#fff9e9';

  function stroke(ctx, points) {
    ctx.beginPath(); ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    ctx.stroke();
  }

  function panelBoundary(ctx, corners) {
    ctx.beginPath(); ctx.moveTo(...corners[0]);
    corners.slice(1).forEach(p => ctx.lineTo(...p));
    ctx.closePath();
  }

  function drawPanel(ctx, model, panel, index) {
    const c = model.palette.colours, tones = panel.tones, corners = panel.corners;
    const start = corners[panel.diagonal ? 0 : 1], end = corners[panel.diagonal ? 2 : 3];
    const wash = ctx.createLinearGradient(...start, ...end);
    wash.addColorStop(0, c[tones[0]]); wash.addColorStop(0.5, c[tones[1]]); wash.addColorStop(1, c[tones[2]]);
    ctx.save();
    panelBoundary(ctx, corners); ctx.clip();
    ctx.fillStyle = wash; ctx.fillRect(0, 0, model.width, model.height);
    const paths = model.paths.filter(p => p.panel === index);
    const scale = Math.min(panel.width / 59, panel.height / 84);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const rng = FlockEngine.random(model.cfg.seed, 230 + index);
    for (const p of paths) {
      if (p.kind !== 'trail') continue;
      const width = (0.67 + p.weight * 1.65) * scale, pts = p.points;
      const x = rng(), colour = p.ink === 2 ? c[3] : p.ink === 1 ? c[2] : c[4];
      const dye = ctx.createLinearGradient(...corners[0], ...corners[2]);
      dye.addColorStop(0, x < 0.5 ? colour : c[tones[0]]);
      dye.addColorStop(0.45, colour);
      dye.addColorStop(1, x < 0.5 ? c[tones[2]] : colour);
      ctx.globalAlpha = 0.68; ctx.strokeStyle = dye; ctx.lineWidth = width;
      stroke(ctx, pts);
      // Fine striations follow the normal to the very same boid trajectory.
      const lanes = 4;
      for (let k = 0; k < lanes; k++) {
        const offset = ((k + 0.5) / lanes - 0.5) * width;
        const lane = pts.map(([px, py], i) => {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
          const dx = b[0] - a[0], dy = b[1] - a[1], mag = Math.hypot(dx, dy) || 1;
          return [px - dy * offset / mag, py + dx * offset / mag];
        });
        ctx.globalAlpha = k % 2 ? 0.46 : 0.35;
        ctx.strokeStyle = k % 2 ? c[4] : c[3]; ctx.lineWidth = (0.055 + 0.036 * rng()) * scale;
        stroke(ctx, lane);
      }
    }
    ctx.globalAlpha = 0.58; ctx.lineWidth = 0.16 * scale;
    for (const p of paths) if (p.kind === 'grit') {
      ctx.strokeStyle = p.ink === 2 ? c[3] : c[4]; stroke(ctx, p.points);
    }
    ctx.restore();
  }

  function addGrain(ctx, width, height, cfg, pixelsPerMm) {
    if (!cfg.grain) return;
    const tile = document.createElement('canvas');
    const size = 192;
    tile.width = tile.height = size;
    const tileCtx = tile.getContext('2d'), pixels = tileCtx.createImageData(size, size);
    const rng = FlockEngine.random(cfg.seed, 460);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = rng() < 0.5 ? 35 : 255;
      pixels.data[i] = pixels.data[i+1] = pixels.data[i+2] = value;
      pixels.data[i+3] = Math.round(rng() * cfg.grain * 0.87);
    }
    tileCtx.putImageData(pixels, 0, 0);
    ctx.save();
    ctx.scale(1 / pixelsPerMm, 1 / pixelsPerMm);
    ctx.fillStyle = ctx.createPattern(tile, 'repeat');
    ctx.fillRect(0, 0, Math.ceil(width * pixelsPerMm), Math.ceil(height * pixelsPerMm));
    ctx.restore();
  }

  function draw(canvas, model, mode = 'print', pixelWidth = 1100) {
    canvas.width = pixelWidth; canvas.height = Math.round(pixelWidth * model.height / model.width);
    const ctx = canvas.getContext('2d'), ppm = pixelWidth / model.width;
    ctx.setTransform(ppm, 0, 0, canvas.height / model.height, 0, 0);
    ctx.fillStyle = mode === 'plot' ? '#fffdfa' : paper; ctx.fillRect(0, 0, model.width, model.height);
    if (mode === 'plot') {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = model.cfg.nib;
      model.palette.inks.forEach((colour, i) => {
        ctx.strokeStyle = colour;
        for (const p of model.penPaths) if (p.ink === i) stroke(ctx, p.points);
      });
    } else {
      model.panels.forEach((p, i) => drawPanel(ctx, model, p, i));
      addGrain(ctx, model.width, model.height, model.cfg, ppm);
    }
    return canvas;
  }

  window.FlockRender = { draw };
})();
