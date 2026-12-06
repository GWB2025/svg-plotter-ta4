import { makeDots, renderSvg } from './core.mjs';

const byId = id => document.getElementById(id);
const preview = byId('preview');
const previewContext = preview.getContext('2d');
const source = document.createElement('canvas');
const sourceContext = source.getContext('2d');
const samples = document.createElement('canvas');
const sampleContext = samples.getContext('2d', { willReadFrequently: true });
const number = id => byId(id).valueAsNumber;
const controls = ['paper', 'width', 'height', 'fit', 'spacing', 'size', 'contrast', 'cutoff', 'mode', 'pen', 'ink'];
const numberFormat = new Intl.NumberFormat('en-GB');
let photo;
let photoName;
let loadVersion = 0;
let renderVersion = 0;
let currentSvg = '';
let original = false;
let pendingFrame;

function setupSample() {
  loadVersion += 1;
  const sample = document.createElement('canvas');
  sample.width = 1000;
  sample.height = 710;
  const context = sample.getContext('2d');
  const sky = context.createLinearGradient(0, 0, 0, 710);
  sky.addColorStop(0, '#b6b6b6');
  sky.addColorStop(0.65, '#f5f5f5');
  context.fillStyle = sky;
  context.fillRect(0, 0, 1000, 710);
  context.fillStyle = '#fff';
  context.beginPath();
  context.arc(704, 194, 86, 0, 2 * Math.PI);
  context.fill();
  const ridges = [
    ['#969696', [[0, 401], [148, 302], [220, 324], [423, 159], [635, 365], [800, 275], [1000, 348]]],
    ['#666', [[0, 481], [225, 357], [318, 410], [480, 313], [660, 454], [869, 338], [1000, 402]]],
    ['#333', [[0, 564], [189, 465], [337, 513], [578, 416], [780, 514], [1000, 476]]],
    ['#121212', [[0, 638], [159, 552], [347, 582], [524, 531], [727, 603], [1000, 553]]],
  ];
  for (const [colour, points] of ridges) {
    context.fillStyle = colour;
    context.beginPath();
    context.moveTo(0, 710);
    for (const [x, y] of points) context.lineTo(x, y);
    context.lineTo(1000, 710);
    context.fill();
  }
  setPhoto(sample, 'Mountain sample');
}

function setPhoto(image, name) {
  photo = image;
  photoName = name;
  byId('source-name').textContent = name;
  original = false;
  scheduleRender();
}

async function openFile(file) {
  if (!file) return;
  const version = ++loadVersion;
  const url = URL.createObjectURL(file);
  const image = new Image();
  byId('status').textContent = 'Opening image…';
  try {
    image.src = url;
    await image.decode();
    if (version === loadVersion) setPhoto(image, file.name);
  } catch {
    if (version === loadVersion) byId('status').textContent = 'Could not open this image. Try a JPEG, PNG or WebP.';
  } finally {
    URL.revokeObjectURL(url);
  }
}

function pageSize() {
  const custom = byId('paper').value === 'custom';
  byId('width').disabled = !custom;
  byId('height').disabled = !custom;
  if (!custom) {
    const [width, height] = byId('paper').value.split(',');
    byId('width').value = width;
    byId('height').value = height;
  }
  return [number('width'), number('height')];
}

function drawSource(width, height) {
  source.width = Math.max(1, Math.round(1400 * width / Math.max(width, height)));
  source.height = Math.max(1, Math.round(1400 * height / Math.max(width, height)));
  const scaleToFit = byId('fit').value === 'contain' ? Math.min : Math.max;
  const scale = scaleToFit(source.width / photo.width, source.height / photo.height);
  sourceContext.fillStyle = '#fff';
  sourceContext.fillRect(0, 0, source.width, source.height);
  const drawWidth = photo.width * scale;
  const drawHeight = photo.height * scale;
  sourceContext.drawImage(photo, (source.width - drawWidth) / 2, (source.height - drawHeight) / 2, drawWidth, drawHeight);
}

function fitPreview() {
  if (!preview.width || !preview.height) return;
  byId('paper-preview').style.maxWidth = Math.floor(660 * preview.width / preview.height) + 'px';
}

function render() {
  const version = ++renderVersion;
  const [width, height] = pageSize();
  const spacing = number('spacing');
  const size = number('size');
  const contrast = number('contrast');
  const cutoff = number('cutoff');
  const mode = byId('mode').value;
  const pen = number('pen');
  byId('spacing-value').textContent = spacing.toFixed(1) + ' mm';
  byId('size-value').textContent = size + '%';
  byId('contrast-value').textContent = contrast.toFixed(2) + '×';
  byId('cutoff-value').textContent = cutoff + '%';
  byId('original-view').setAttribute('aria-pressed', original);
  byId('result-view').setAttribute('aria-pressed', !original);
  byId('pen').disabled = mode === 'filled';
  byId('mode-help').textContent = {
    filled: 'Solid vector shapes for screen or print. The length shown is for their outlines.',
    outline: 'One closed outline per dot. Pen width sets the SVG stroke and preview.',
    spiral: 'An explicit fill path inside each dot. Dots smaller than the pen width become short strokes.',
  }[mode];
  byId('travel-label').textContent = mode === 'filled' ? 'Outline length' : 'Est. pen-down travel';
  if (!byId('width').checkValidity() || !byId('height').checkValidity() || !byId('pen').checkValidity()) {
    byId('status').textContent = 'Enter paper dimensions from 20 to 420 mm and a pen width from 0.2 to 2 mm.';
    return;
  }
  byId('dimensions').textContent = width + ' × ' + height + ' mm';
  byId('count').textContent = '—';
  byId('travel').textContent = '—';
  drawSource(width, height);
  preview.width = source.width;
  preview.height = source.height;
  fitPreview();
  previewContext.fillStyle = '#fff';
  previewContext.fillRect(0, 0, preview.width, preview.height);
  if (original) previewContext.drawImage(source, 0, 0);

  const columns = Math.floor(width / spacing);
  const rows = Math.floor(height / spacing);
  if (columns * rows > 40000) {
    byId('status').textContent = 'Increase dot spacing to keep the grid below 40,000 positions.';
    return;
  }
  samples.width = columns;
  samples.height = rows;
  const sampledWidth = columns * spacing / width * source.width;
  const sampledHeight = rows * spacing / height * source.height;
  sampleContext.imageSmoothingQuality = 'high';
  sampleContext.drawImage(source, (source.width - sampledWidth) / 2, (source.height - sampledHeight) / 2,
    sampledWidth, sampledHeight, 0, 0, columns, rows);
  const data = sampleContext.getImageData(0, 0, columns, rows);
  const dots = makeDots(data, width, height, { spacing, size, contrast, cutoff: cutoff / 100 });
  const effort = dots.length * Math.pow(spacing / Math.max(pen, 0.2), 2);
  if (mode === 'spiral' && effort > 2_000_000) {
    byId('count').textContent = numberFormat.format(dots.length);
    byId('status').textContent = 'This spiral pattern is too dense. Use wider spacing, a wider pen or circle outlines.';
    return;
  }
  const { svg, distance } = renderSvg(dots, width, height, mode, byId('ink').value, pen);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  byId('count').textContent = numberFormat.format(dots.length);
  byId('travel').textContent = (distance / 1000).toFixed(2) + ' m';
  byId('status').textContent = !dots.length ? 'No dots at these settings. Try lowering the highlight cutoff.' :
    dots.length > 5000 ? 'Dense pattern. Increase spacing to reduce the number of paths.' : '';
  if (dots.length) {
    currentSvg = blob;
    byId('download').disabled = false;
  }
  if (original || !dots.length) return;

  const image = new Image();
  const url = URL.createObjectURL(blob);
  image.onload = () => {
    if (version === renderVersion) previewContext.drawImage(image, 0, 0, preview.width, preview.height);
    URL.revokeObjectURL(url);
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    if (version === renderVersion) byId('status').textContent = 'The SVG is ready, but its preview could not be drawn.';
  };
  image.src = url;
}

function scheduleRender() {
  renderVersion += 1;
  currentSvg = null;
  byId('download').disabled = true;
  cancelAnimationFrame(pendingFrame);
  pendingFrame = requestAnimationFrame(render);
}

for (const id of controls) byId(id).addEventListener('input', scheduleRender);
byId('photo').addEventListener('change', event => {
  openFile(event.target.files[0]);
  event.target.value = '';
});
byId('sample').addEventListener('click', setupSample);
byId('original-view').addEventListener('click', () => { original = true; scheduleRender(); });
byId('result-view').addEventListener('click', () => { original = false; scheduleRender(); });
const stage = byId('stage');
stage.addEventListener('dragover', event => { event.preventDefault(); stage.classList.add('drag'); });
stage.addEventListener('dragleave', () => stage.classList.remove('drag'));
stage.addEventListener('drop', event => {
  event.preventDefault();
  stage.classList.remove('drag');
  openFile(event.dataTransfer.files[0]);
});
byId('download').addEventListener('click', () => {
  if (!currentSvg) return;
  const anchor = document.createElement('a');
  const url = URL.createObjectURL(currentSvg);
  anchor.href = url;
  anchor.download = (photoName.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-').toLowerCase() || 'image') + '-halftone.svg';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
});
setupSample();
