'use strict';

const StrokeCaption = (() => {
  const font = typeof module === 'undefined' ? HersheyFont : require('./glyphs.js');
  const scale = 3.2 / font.capHeight; // Physical cap height in millimetres.

  function measure(line) {
    let advance = 0, left = Infinity, right = -Infinity;
    for (const char of line) {
      const glyph = font.glyphs[char];
      if (glyph.bounds) {
        left = Math.min(left, advance + glyph.bounds[0]);
        right = Math.max(right, advance + glyph.bounds[2]);
      }
      advance += glyph.advance;
    }
    return right < left ? { left: 0, right: 0 } : { left, right };
  }

  function layout(text, width, maxHeight, pen) {
    const empty = { paths: [], lines: [], width: 0, height: 0, error: '' };
    const clean = text.normalize('NFC').replace(/\r\n?/g, '\n')
      .replace(/[‘’]/g, "'").replace(/…/g, '...').replace(/[^\S\n]+/g, ' ').trim();
    if (!clean) return empty;
    let rise = font.capHeight, drop = 0;
    for (const char of clean) {
      if (char === '\n') continue;
      const glyph = font.glyphs[char];
      if (!glyph) return { ...empty, error: 'The plotter font has no character for “' + char + '”. Replace it to export.' };
      if (glyph.bounds) {
        rise = Math.max(rise, glyph.bounds[3]);
        drop = Math.min(drop, glyph.bounds[1]);
      }
    }
    const lineHeight = (rise - drop) * scale + pen;
    const leading = 1;
    const maxLines = Math.floor((maxHeight + leading) / (lineHeight + leading));
    const lines = [];
    const tooTall = { ...empty, error: 'The caption is too tall for this page. Shorten it or choose larger paper.' };
    function fits(line) {
      const { left, right } = measure(line);
      return (right - left) * scale + pen <= width;
    }
    for (const paragraph of clean.split('\n')) {
      let line = '';
      for (const word of paragraph.trim().split(/ +/)) {
        const candidate = line ? line + ' ' + word : word;
        if (fits(candidate)) {
          line = candidate;
          continue;
        }
        if (line) {
          lines.push(line);
          if (lines.length >= maxLines) return tooTall;
        }
        line = '';
        for (const char of word) {
          if (!fits(line + char)) {
            if (!line || !fits(char)) return { ...empty, error: 'The lettering is too wide. Reduce the margin or pen width, or choose wider paper.' };
            lines.push(line);
            if (lines.length >= maxLines) return tooTall;
            line = '';
          }
          line += char;
        }
      }
      lines.push(line);
      if (lines.length > maxLines) return tooTall;
    }
    const caption = { ...empty, lines, height: lines.length * (lineHeight + leading) - leading };
    lines.forEach((line, index) => {
      const { left, right } = measure(line);
      caption.width = Math.max(caption.width, (right - left) * scale + pen);
      let x = -(left + right) * scale / 2;
      const baseline = rise * scale + pen / 2 + index * (lineHeight + leading);
      for (const char of line) {
        const glyph = font.glyphs[char];
        for (const stroke of glyph.paths) {
          caption.paths.push(stroke.map(([px, py]) => [x + px * scale, baseline - py * scale]));
        }
        x += glyph.advance * scale;
      }
    });
    return caption;
  }
  return { layout };
})();
if (typeof module !== 'undefined') module.exports = StrokeCaption;
