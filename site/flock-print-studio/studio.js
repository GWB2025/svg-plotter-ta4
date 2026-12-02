(() => {
  'use strict';
  const E = FlockEngine, el = id => document.getElementById(id);
  const storageKey = 'flock-print-studio.v1';
  const studies = [
    { title: 'Amber current', config: { ...E.defaults } },
    { title: 'Tidal fold', config: { ...E.defaults, seed: 7291, palette: 'lagoon', layout: 'triptych', steps: 95, rotation: -5 } },
    { title: 'Rose drift', config: { ...E.defaults, seed: 3196, palette: 'poppy', layout: 'single', steps: 152, rotation: 4, count: 46 } }
  ];
  const captions = { a6: 'A6 postcard', a5: 'A5', a4: 'A4', square: 'Square', card: 'Business card' };
  const knobs = {
    count: ['Agents', 'Each agent draws one trajectory. More agents make a denser flock.'],
    steps: ['Trail length', 'The number of simulation steps recorded for each agent. Short tracks show separate flocks. Long tracks wind around the plate.'],
    cohesion: ['Cohesion', 'How strongly an agent turns towards the centre of its local flock.'],
    alignment: ['Alignment', 'How closely neighbouring agents match their headings.'],
    separation: ['Separation', 'How strongly agents turn away from neighbours that come too close.'],
    grit: ['Grid grit', 'Adds small, seeded dashes on a regular grid inside the panels. They appear in the print and are drawable marks in the SVG.'],
    grain: ['Paper grain', 'Sets the strength of the fine pixel texture in the colour print and its PNG. The paper supplies the grain on a physical plot.'],
    nib: ['Pen width', 'Sets the width in millimetres used for the pen preview and SVG strokes. Choose a width close to your actual nib.']
  };
  const help = {
    seed: ['Variation seed', 'Enter up to eight digits, or use New seed. The seed and the other controls together reproduce the print. Your latest settings are kept in this browser when storage is available.'],
    layout: ['Composition', 'Choose one, two or three windows onto the recorded flock. The paired panels use a reflected, gently distorted view of the same trails. Rotate the entire set with Plate rotation.'],
    palette: ['Colour palette', 'Each palette supplies colours for the screen print and three pen colours for plotting. Seeded palette draw favours warm ochre and earth palettes, with occasional cooler editions. Switch to Pen paths to see the pen order.'],
    ...knobs
  };
  let cfg = { ...E.defaults }, mode = 'print', model, frame = 0, timer, persistOK = true;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    cfg = E.normalise(saved?.cfg);
    mode = saved?.mode === 'plot' ? 'plot' : 'print';
  } catch { /* An unavailable store or invalid record still allows a fresh session. */ }

  function message(text) {
    clearTimeout(timer); el('status').textContent = text;
    timer = setTimeout(() => { el('status').textContent = ''; }, 3200);
  }
  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify({ cfg, mode })); }
    catch { if (persistOK) message('Browser storage is unavailable. You can still export this print.'); persistOK = false; }
  }
  function makeSliders(parent, keys) {
    for (const key of keys) {
      const [min, max] = E.limits[key];
      const row = document.createElement('div'); row.className = 'label-row';
      const label = document.createElement('label'); label.htmlFor = key; label.textContent = knobs[key][0];
      const hint = document.createElement('button'); hint.className = 'help'; hint.dataset.help = key;
      hint.textContent = '?'; hint.setAttribute('aria-label', 'About ' + knobs[key][0].toLowerCase());
      const name = document.createElement('span'); name.className = 'knob-name'; name.append(label, hint);
      const out = document.createElement('output'); out.setAttribute('for', key); row.append(name, out);
      const input = document.createElement('input'); input.type = 'range'; input.id = key;
      input.min = min; input.max = max; input.step = key === 'nib' ? 0.05 : 1;
      parent.append(row, input);
    }
  }
  makeSliders(el('flock-controls'), ['count', 'steps', 'cohesion', 'alignment', 'separation']);
  makeSliders(el('finish-controls'), ['grit', 'grain', 'nib']);

  function setControls() {
    for (const [key, value] of Object.entries(cfg)) {
      if (key === 'hatching') el(key).checked = value;
      else el(key).value = value;
      const out = document.querySelector('output[for="' + key + '"]');
      if (out) out.value = key === 'nib' ? value.toFixed(2) + ' mm' : key === 'rotation' ? value + '°' : value;
    }
  }
  function drawPreview() {
    const sheet = el('sheet'), stage = sheet.parentElement;
    const css = getComputedStyle(stage);
    const w = stage.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const h = stage.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
    const width = Math.max(1, Math.min(w, h * model.width / model.height));
    sheet.style.width = width + 'px'; sheet.style.height = width * model.height / model.width + 'px';
    FlockRender.draw(el('art'), model, mode, Math.min(1550, Math.max(480, Math.round(width * (window.devicePixelRatio || 1)))));
  }
  function render() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0; model = E.generate(cfg);
    el('paper-info').textContent = captions[cfg.page] + ' / ' + model.width + ' × ' + model.height + ' mm';
    el('art').setAttribute('aria-label', (mode === 'plot' ? 'Pen paths' : 'Colour print') + ' for seed ' + cfg.seed + ', ' + model.palette.name);
    drawPreview();
    el('print-mode').setAttribute('aria-pressed', mode === 'print');
    el('plot-mode').setAttribute('aria-pressed', mode === 'plot');
    el('pass-stat').textContent = model.stats.passes + ' pens';
    el('path-stat').textContent = model.penPaths.length.toLocaleString('en-GB') + ' paths';
    el('length-stat').textContent = (model.stats.length / 1000).toFixed(1) + ' m';
    el('length-stat').parentElement.title = 'Estimated pen-down travel';
    const swatches = el('swatches'); swatches.replaceChildren();
    for (const colour of model.palette.colours) {
      const swatch = document.createElement('i'); swatch.style.backgroundColor = colour; swatch.title = colour; swatches.append(swatch);
    }
    const legend = el('legend'); legend.hidden = mode !== 'plot'; legend.replaceChildren();
    model.palette.names.forEach((name, i) => {
      if (!model.penPaths.some(p => p.ink === i)) return;
      const swatch = document.createElement('i'); swatch.style.backgroundColor = model.palette.inks[i];
      const item = document.createElement('span'); item.append(swatch, (i+1) + '. ' + name); legend.append(item);
    });
    if (model.stats.thinned) legend.append('Stroke density reduced to fit the plotter’s import limit.');
    document.querySelectorAll('.study').forEach((button, i) => {
      const recipe = studies[i].config;
      button.setAttribute('aria-pressed', Object.keys(cfg).every(key => cfg[key] === recipe[key]));
    });
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(render);
  }
  function change(key, value) {
    cfg = E.normalise({ ...cfg, [key]: value }); setControls(); persist(); schedule();
  }
  for (const key of Object.keys(cfg)) {
    if (key === 'seed') continue;
    const node = el(key);
    node.addEventListener(node.type === 'range' ? 'input' : 'change', () => change(key, node.type === 'checkbox' ? node.checked : node.value));
  }
  function commitSeed() {
    const raw = el('seed').value.trim();
    if (!/^\d{1,8}$/.test(raw)) { el('seed').value = cfg.seed; message('Enter a seed of one to eight digits.'); return; }
    if (Number(raw) !== cfg.seed) change('seed', Number(raw));
    else el('seed').value = cfg.seed;
  }
  el('seed').addEventListener('change', commitSeed);
  el('seed').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el('seed').blur(); } });
  el('shuffle').addEventListener('click', () => {
    const sample = new Uint32Array(1); crypto.getRandomValues(sample);
    let next = sample[0] % 100000000; if (next === cfg.seed) next = (next + 1) % 100000000;
    change('seed', next); message('Generated seed ' + next + '.');
  });
  for (const [id, value] of [['print-mode', 'print'], ['plot-mode', 'plot']]) {
    el(id).addEventListener('click', () => { mode = value; persist(); render(); });
  }
  function download(blob, suffix) {
    if (!blob) { message('The image could not be exported. Please try again.'); return; }
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = suffix; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000); message('Download ready · ' + suffix);
  }
  function filename(ext) { return 'flock-' + cfg.seed + '-' + cfg.page + '-' + cfg.layout + '.' + ext; }
  el('svg-export').addEventListener('click', () => {
    if (frame) render();
    download(new Blob([E.toSVG(model)], { type: 'image/svg+xml;charset=utf-8' }), filename('svg'));
  });
  el('png-export').addEventListener('click', () => {
    if (frame) render();
    const canvas = document.createElement('canvas'), name = filename('png');
    FlockRender.draw(canvas, model, 'print', Math.round(model.width * 300 / 25.4));
    canvas.toBlob(blob => download(blob, name), 'image/png');
  });
  el('png-export').title = 'Save the colour print at 300 pixels per inch at the selected paper size';

  const dialog = el('info');
  function showInfo(title, paragraphs, link) {
    el('info-title').textContent = title; el('info-body').replaceChildren();
    for (const text of paragraphs) {
      const p = document.createElement('p'); p.textContent = text; el('info-body').append(p);
    }
    if (link) {
      const p = document.createElement('p'), a = document.createElement('a');
      a.href = 'https://youtu.be/p7O4gGNuWVI'; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = 'Watch Dan Catt explain 7VV1N5 ↗'; p.append(a); el('info-body').append(p);
    }
    dialog.showModal();
  }
  dialog.setAttribute('aria-labelledby', 'info-title');
  document.querySelectorAll('[data-help]').forEach(btn => btn.addEventListener('click', () => {
    const [title, text] = help[btn.dataset.help]; showInfo(title, [text]);
  }));
  el('guide').addEventListener('click', () => showInfo('Studio guide', [
    'Start with a study or choose New seed. Set the panel arrangement and colour palette, then open Flock behaviour to change how the agents gather, follow and avoid each other.',
    'Colour print shows gradients, ribbon-like trails and paper grain. Save PNG downloads this view at 300 pixels per inch for the chosen sheet size.',
    'Pen paths shows every stroke in the SVG, in pen order. In Paper & finish, set the paper size and nib width. Tonal hatching translates the colour fields into lines. Grid grit adds short pen marks.',
    'Export SVG, then open the file in SVG Plotter at actual size. Match the pen order shown in Pen paths. Rotate landscape A4 by 90° for the portrait T-A4 bed.',
    'This independent studio uses original code and palettes inspired by the process in Dan Catt’s 7VV1N5 video.'
  ], true));
  el('close-info').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close(); } });

  studies.forEach(study => {
    const button = document.createElement('button'); button.className = 'study';
    const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
    FlockRender.draw(canvas, E.generate(study.config), 'print', 200);
    const desc = document.createElement('div'), title = document.createElement('strong'), seed = document.createElement('small');
    title.textContent = study.title; seed.textContent = '#' + study.config.seed;
    desc.append(title, seed); button.append(canvas, desc); el('studies').append(button);
    button.addEventListener('click', () => {
      cfg = E.normalise(study.config); setControls(); persist(); render(); message('Loaded ' + study.title + '.');
    });
  });
  setControls(); render();
  new ResizeObserver(() => { if (model) drawPreview(); }).observe(el('sheet').parentElement);
})();
