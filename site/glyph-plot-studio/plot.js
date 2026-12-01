'use strict';

const GlyphPlot = (() => {
  const font = typeof module === 'undefined' ? HersheyFont : require('./glyphs.js');
  const captions = typeof module === 'undefined' ? StrokeCaption : require('./caption.js');
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
  const mm = v => Number(v.toFixed(2));
  const nibWidths = Object.freeze({ EF: 0.36, F: 0.46, M: 0.56, B: 0.675 });

  function penWidth(selection, measured = '') {
    const width = Object.hasOwn(nibWidths, selection)
      ? Number(measured === '' ? nibWidths[selection] : measured)
      : Number(selection);
    return Number.isFinite(width) && width >= 0.01 ? width : null;
  }
  const letters = {};
  for (const key of ['e', 's', 'o']) {
    const points = font.glyphs[key].paths[0];
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    const left = Math.min(...xs), right = Math.max(...xs);
    const top = Math.max(...ys), bottom = Math.min(...ys);
    const span = Math.max(right - left, top - bottom);
    letters[key] = points.map(([x, y]) => [(x - (left + right) / 2) / span, ((top + bottom) / 2 - y) / span]);
  }

  function analyseImage(width, height, rgba) {
    const stride = width + 1;
    const sums = new Float64Array(stride * (height + 1));
    const histogram = new Uint32Array(256);
    for (let y = 0; y < height; y++) {
      let row = 0;
      for (let x = 0; x < width; x++) {
        const i = 4 * (y * width + x);
        const mean = (rgba[i] + rgba[i+1] + rgba[i+2]) / 3;
        const grey = 255 - (255 - mean) * rgba[i+3] / 255;
        histogram[Math.round(grey)]++;
        row += grey;
        sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row;
      }
    }
    function percentile(fraction) {
      const rank = Math.ceil(width * height * fraction);
      let count = 0;
      for (let i = 0; i < histogram.length; i++) {
        count += histogram[i];
        if (count >= rank) return i;
      }
      return 255;
    }
    const low = percentile(0.02), high = percentile(0.98);
    const levels = high - low > 12 ? [low, high] : [0, 255];
    return { width, height, stride, sums, levels };
  }

  // Bilinear interpolation of a summed-area table integrates fractional edge pixels.
  function integral(image, x, y) {
    x = clamp(x, 0, image.width);
    y = clamp(y, 0, image.height);
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const x1 = Math.min(x0 + 1, image.width), y1 = Math.min(y0 + 1, image.height);
    const fx = x - x0, fy = y - y0, s = image.sums, w = image.stride;
    const top = (1 - fx) * s[y0*w+x0] + fx * s[y0*w+x1];
    const bottom = (1 - fx) * s[y1*w+x0] + fx * s[y1*w+x1];
    return (1 - fy) * top + fy * bottom;
  }

  function cellMean(image, x0, y0, x1, y1) {
    return (integral(image,x1,y1) - integral(image,x0,y1) - integral(image,x1,y0)
      + integral(image,x0,y0)) / ((x1-x0) * (y1-y0));
  }

  function paperSize(preset, orientation) {
    const dimensions = { a6: [148,105], a5: [210,148], a4: [297,210], card: [85,55] }[preset];
    return orientation === 'portrait' ? dimensions.slice().reverse() : dimensions.slice();
  }

  function makePlot(image, settings) {
    const { width, height, margin, spacing, pen, glyph, contrast, highlight } = settings;
    const innerWidth = width - 2 * margin, innerHeight = height - 2 * margin;
    const gap = 2.5;
    const caption = captions.layout(settings.caption || '', innerWidth, innerHeight - gap - 5, pen);
    const captionSpace = caption.paths.length ? caption.height + gap : 0;
    const scale = Math.min(innerWidth / image.width, (innerHeight - captionSpace) / image.height);
    const frame = { width: image.width*scale, height: image.height*scale };
    const centredX = (width-frame.width)/2, centredY = (height-frame.height-captionSpace)/2;
    const horizontalTravel = (width - Math.max(frame.width, caption.width)) / 2;
    const offsetX = clamp(settings.offsetX ?? 0, -horizontalTravel, horizontalTravel);
    const offsetY = clamp(settings.offsetY ?? 0, -centredY, centredY);
    frame.x = centredX + offsetX;
    frame.y = centredY + offsetY;
    const cols = Math.max(1, Math.floor(frame.width/spacing + 1e-9));
    const rows = Math.max(1, Math.floor(frame.height/spacing + 1e-9));
    const cellW = frame.width/cols, cellH = frame.height/rows;
    const maxSize = Math.max(0, Math.min(cellW, cellH) * 0.97 - pen);
    const [low, high] = settings.autoLevels ? image.levels : [0, 255];
    const shape = letters[glyph];
    const unitLength = shape.slice(1).reduce((sum, [x,y], i) =>
      sum + Math.hypot(x-shape[i][0], y-shape[i][1]), 0);
    const marks = [];
    let lengthMm = 0, importPoints = 0;
    for (let row = 0; row < rows; row++) {
      for (let step = 0; step < cols; step++) {
        const col = row % 2 === 0 ? step : cols-1-step;
        const grey = cellMean(image, col*image.width/cols, row*image.height/rows,
          (col+1)*image.width/cols, (row+1)*image.height/rows);
        const normal = clamp((grey - low) / (high - low), 0, 1);
        const dark = clamp(0.5 + (0.5-normal)*contrast, 0, 1);
        if (dark <= highlight) continue;
        const size = maxSize * (dark - highlight) / (1 - highlight);
        if (size < pen * 0.4) continue;
        marks.push({ x: frame.x + (col+0.5)*cellW, y: frame.y + (row+0.5)*cellH, size, row });
        const length = size * unitLength;
        lengthMm += length;
        // The importer samples at 0.2 mm and uses the Frobenius norm of its CTM.
        // Allow for two-decimal coordinate rounding at either end of each segment.
        const upperLength = length + (shape.length - 1) * 0.015;
        importPoints += Math.ceil(upperLength * Math.SQRT2 / 0.2) + 1;
      }
    }
    for (const stroke of caption.paths) {
      let length = 0;
      for (let i = 0; i < stroke.length; i++) {
        stroke[i][0] += frame.x + frame.width / 2;
        stroke[i][1] += frame.y + frame.height + gap;
        if (i) length += Math.hypot(stroke[i][0]-stroke[i-1][0], stroke[i][1]-stroke[i-1][1]);
      }
      lengthMm += length;
      importPoints += Math.ceil((length + (stroke.length-1) * 0.015) * Math.SQRT2 / 0.2) + 1;
    }
    const limitReason = caption.error || (importPoints > 250000 ? 'Increase the grid spacing to fit the T-A4 importer’s point limit.' : '');
    return { width, height, frame, offsetX, offsetY, marks, shape, caption, pen, cols, rows, lengthMm, importPoints, limitReason };
  }

  function exportSvg(plot) {
    if (plot.caption.error) throw new Error(plot.caption.error);
    const { width, height, shape, marks, pen } = plot;
    const lines = ['<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'mm" height="'+height+
      'mm" viewBox="0 0 '+width+' '+height+'">', '<title>Glyph Plot Studio drawing</title>',
      '<g fill="none" stroke="#151515" stroke-width="'+pen+'" stroke-linecap="round" stroke-linejoin="round">'];
    let row = -1, paths = [];
    for (const mark of marks) {
      if (mark.row !== row && paths.length) {
        lines.push('<path d="'+paths.join(' ')+'"/>');
        paths = [];
      }
      row = mark.row;
      paths.push('M'+shape.map(([x,y]) => mm(mark.x+x*mark.size)+','+mm(mark.y+y*mark.size)).join(' '));
    }
    if (paths.length) lines.push('<path d="'+paths.join(' ')+'"/>');
    if (plot.caption.paths.length) {
      lines.push('<g id="caption">');
      for (const stroke of plot.caption.paths) {
        lines.push('<path d="M'+stroke.map(([x,y]) => mm(x)+','+mm(y)).join(' ')+'"/>');
      }
      lines.push('</g>');
    }
    lines.push('</g>', '</svg>');
    return lines.join('\n');
  }

  return { analyseImage, cellMean, makePlot, exportSvg, paperSize, penWidth, nibWidths };
})();
if (typeof module !== 'undefined') module.exports = GlyphPlot;
