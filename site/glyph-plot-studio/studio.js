'use strict';

const $ = id => document.getElementById(id);
const stage = $('stage'), canvas = $('drawing'), sheet = $('sheet');
const rangeNames = ['spacing','contrast','highlight'];
let source = null, photo = null, sourceTitle = '', glyph = 'e', previewMode = 'plot';
let plot = null, svg = '', zoom = 1, generation = 0, nextFrame = 0, transient = '';
let loading = false;
const fmt = new Intl.NumberFormat('en-GB');

function feedback(message = '', warning = false) {
  $('notice').textContent = message;
  $('notice').classList.toggle('warn', warning);
}

function refresh() {
  nextFrame = 0;
  if (!source) return;
  const [width,height] = GlyphPlot.paperSize($('paper').value, $('orientation').value);
  plot = GlyphPlot.makePlot(source, {width, height, margin: +$('margin').value,
    spacing: +$('spacing').value, contrast: +$('contrast').value, highlight: +$('highlight').value/100,
    glyph, pen: +$('pen').value, autoLevels: $('auto').checked});
  const empty = !plot.marks.length;
  svg = empty || plot.limitReason ? '' : GlyphPlot.exportSvg(plot);
  const tooBig = svg.length >= 8*1024*1024;
  const warning = plot.limitReason || (tooBig ? 'Increase grid spacing to bring the SVG below 8 MB.' :
    empty ? 'No visible letters. Reduce the highlight setting or choose a darker image.' : '');
  $('export').disabled = loading || !!warning;
  $('count').textContent = fmt.format(plot.marks.length);
  $('length').textContent = (plot.lengthMm/1000).toFixed(2)+' m';
  $('grid').textContent = plot.cols+' × '+plot.rows;
  const name = $('paper').value === 'card' ? 'Card' : $('paper').value.toUpperCase();
  $('paperTag').textContent = name+' · '+width+' × '+height+' mm';
  feedback(warning || transient, !!warning);
  draw();
}

function redraw() {
  transient = '';
  $('spacingVal').value = Number($('spacing').value).toFixed(1)+' mm';
  $('contrastVal').value = Number($('contrast').value).toFixed(2)+'×';
  $('highlightVal').value = $('highlight').value+'%';
  $('export').disabled = true;
  if (!nextFrame) nextFrame = requestAnimationFrame(refresh);
}

function draw() {
  if (!plot || !stage.clientWidth) return;
  const inset = stage.clientWidth < 450 ? 30 : 56;
  const fit = Math.min((stage.clientWidth-inset)/plot.width, (stage.clientHeight-inset)/plot.height);
  const w = Math.max(1, Math.round(plot.width*fit*zoom));
  const h = Math.max(1, Math.round(plot.height*fit*zoom));
  sheet.style.width = w+'px';
  sheet.style.height = h+'px';
  const ratio = Math.min(window.devicePixelRatio || 1, 2, 3600/Math.max(w,h));
  canvas.width = Math.ceil(w*ratio);
  canvas.height = Math.ceil(h*ratio);
  const g = canvas.getContext('2d');
  g.setTransform(canvas.width/plot.width, 0, 0, canvas.height/plot.height, 0, 0);
  g.fillStyle = 'white'; g.fillRect(0,0,plot.width,plot.height);
  if (previewMode === 'source') {
    const f = plot.frame;
    g.drawImage(photo, f.x, f.y, f.width, f.height);
  } else {
    g.strokeStyle = '#151515'; g.lineWidth = plot.pen; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    // Flush in batches to keep path rasterisation bounded on tablets.
    for (let i = 0; i < plot.marks.length; i++) {
      const {x,y,size} = plot.marks[i];
      const shape = plot.shape;
      g.moveTo(x+shape[0][0]*size, y+shape[0][1]*size);
      for (let k = 1; k < shape.length; k++) g.lineTo(x+shape[k][0]*size,y+shape[k][1]*size);
      if (i%250 === 249) { g.stroke(); g.beginPath(); }
    }
    g.stroke();
  }
  $('fit').textContent = zoom === 1 ? 'Fit' : zoom+'× · Fit';
  $('zoomOut').disabled = zoom === 1;
  $('zoomIn').disabled = zoom >= 4;
  canvas.setAttribute('aria-label', (previewMode === 'plot' ? 'Glyph plot of ' : 'Source photograph of ')+sourceTitle);
}

async function loadImage(url, name, sample) {
  const version = ++generation;
  loading = true;
  $('export').disabled = true;
  feedback('Reading image…');
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (version !== generation) return;
    const buffer = document.createElement('canvas');
    const scale = Math.min(1, 1400/Math.max(image.naturalWidth,image.naturalHeight));
    buffer.width = Math.max(1,Math.round(image.naturalWidth*scale));
    buffer.height = Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx = buffer.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image,0,0,buffer.width,buffer.height);
    const pixels = ctx.getImageData(0,0,buffer.width,buffer.height);
    const analysed = GlyphPlot.analyseImage(buffer.width,buffer.height,pixels.data);
    const thumb = buffer.toDataURL('image/png');
    source = analysed; photo = buffer; sourceTitle = name; zoom = 1;
    $('thumb').src = thumb;
    $('sourceName').textContent = name;
    $('sourceInfo').textContent = (sample ? 'Sample · ' : '')+image.naturalWidth+' × '+image.naturalHeight+' px';
    $('restore').hidden = sample;
    transient = sample ? '' : 'Image loaded.';
    loading = false;
    refresh();
  } catch {
    if (version !== generation) return;
    loading = false;
    refresh();
    feedback('Could not read that image. Choose a JPEG, PNG or WebP file.', true);
  } finally {
    if (!sample) URL.revokeObjectURL(url);
  }
}

function readFile(file) {
  if (!file) return;
  if (!(file.type ? /^image\/(jpeg|png|webp)$/i.test(file.type) : /\.(jpe?g|png|webp)$/i.test(file.name))) {
    feedback('Choose a JPEG, PNG or WebP image.', true);
    return;
  }
  loadImage(URL.createObjectURL(file), file.name, false);
}

$('method').onclick = () => $('about').showModal();
$('choose').onclick = () => $('file').click();
$('file').onchange = event => { readFile(event.target.files[0]); event.target.value = ''; };
$('restore').onclick = () => loadImage(samplePhoto,'Chelsea the cat',true);
for (const kind of ['dragover','dragleave','drop']) {
  stage.addEventListener(kind, e => {
    e.preventDefault();
    stage.classList.toggle('drag',kind==='dragover');
    if (kind==='drop') readFile(e.dataTransfer.files[0]);
  });
}
for (const id of [...rangeNames,'auto','paper','orientation','margin','pen']) $(id).addEventListener('input', redraw);
for (const b of $('letters').querySelectorAll('button')) {
  b.onclick = () => {
    glyph = b.dataset.letter;
    for (const other of $('letters').children) other.setAttribute('aria-pressed',String(other === b));
    redraw();
  };
}
for (const mode of ['plot','source']) {
  $(mode+'Mode').onclick = () => {
    previewMode = mode;
    $('plotMode').setAttribute('aria-pressed',String(mode==='plot'));
    $('sourceMode').setAttribute('aria-pressed',String(mode==='source'));
    draw();
  };
}
function setZoom(value) {
  const cx = (stage.scrollLeft+stage.clientWidth/2)/stage.scrollWidth;
  const cy = (stage.scrollTop+stage.clientHeight/2)/stage.scrollHeight;
  zoom = Math.max(1, Math.min(4, value));
  draw();
  stage.scrollLeft = stage.scrollWidth*cx-stage.clientWidth/2;
  stage.scrollTop = stage.scrollHeight*cy-stage.clientHeight/2;
}
$('zoomIn').onclick = () => setZoom(zoom+1);
$('zoomOut').onclick = () => setZoom(zoom-1);
$('fit').onclick = () => setZoom(1);
$('export').onclick = () => {
  if (!svg || $('export').disabled) return;
  const slug = sourceTitle.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'image';
  const name = slug+'-'+glyph+'-'+plot.width+'x'+plot.height+'mm.svg';
  const url = URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url),30000);
  feedback('SVG download started · '+name);
};
new ResizeObserver(draw).observe(stage);
loadImage(samplePhoto,'Chelsea the cat',true);
