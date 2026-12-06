const format = value => Number(value.toFixed(4));

export function makeDots(image, width, height, { spacing, size, contrast, cutoff }) {
  const dots = [];
  const left = (width % spacing) / 2;
  const top = (height % spacing) / 2;
  const columns = Math.floor(width / spacing);
  const rows = Math.floor(height / spacing);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = left + (column + 0.5) * spacing;
      const y = top + (row + 0.5) * spacing;
      const pixel = (Math.floor(y / height * image.height) * image.width
        + Math.floor(x / width * image.width)) * 4;
      const [red, green, blue, alpha] = image.data.slice(pixel, pixel + 4);
      const darkness = (1 - (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255) * alpha / 255;
      const tone = Math.min(1, Math.max(0, (darkness - 0.5) * contrast + 0.5));
      if (tone <= cutoff || darkness === 0) continue;
      const radius = spacing * size / 200 * Math.sqrt((tone - cutoff) / (1 - cutoff));
      if (radius >= 0.005) dots.push({ x, y, r: radius });
    }
  }
  return dots;
}

function spiral({ x, y, r }, pen) {
  const radius = r - pen / 2;
  if (radius <= 0.01) {
    const half = Math.min(r, pen / 4);
    return { path: `M ${format(x - half)} ${format(y)} h ${format(2 * half)}`, length: 2 * half };
  }
  const angle = Math.PI * 2 * radius / (pen * 0.8);
  const steps = Math.max(12, Math.ceil(angle * Math.max(radius / 0.18, 3)));
  let path = `M ${format(x)} ${format(y)}`;
  let previousX = x;
  let previousY = y;
  let length = 0;
  for (let step = 1; step <= steps; step += 1) {
    const fraction = step / steps;
    const nextX = x + radius * fraction * Math.cos(angle * fraction);
    const nextY = y + radius * fraction * Math.sin(angle * fraction);
    path += ` L ${format(nextX)} ${format(nextY)}`;
    length += Math.hypot(nextX - previousX, nextY - previousY);
    previousX = nextX;
    previousY = nextY;
  }
  const edgeX = format(x + radius * Math.cos(angle));
  const edgeY = format(y + radius * Math.sin(angle));
  const oppositeX = format(2 * x - edgeX);
  const oppositeY = format(2 * y - edgeY);
  const arc = `A ${format(radius)} ${format(radius)} 0 0 1`;
  path += ` ${arc} ${oppositeX} ${oppositeY} ${arc} ${edgeX} ${edgeY}`;
  return { path, length: length + 2 * Math.PI * radius };
}

export function renderSvg(dots, width, height, mode, colour, pen) {
  let distance = 0;
  const paths = dots.map(dot => {
    if (mode === 'spiral') {
      const { path, length } = spiral(dot, pen);
      distance += length;
      return `<path d="${path}"/>`;
    }
    const { x, y, r } = dot;
    const arc = `a ${format(r)} ${format(r)} 0 0 1`;
    distance += 2 * Math.PI * r;
    return `<path d="M ${format(x - r)} ${format(y)} ${arc} ${format(2 * r)} 0 ${arc} ${format(-2 * r)} 0 Z"/>`;
  });
  const paint = mode === 'filled' ? `fill="${colour}"` :
    `fill="none" stroke="${colour}" stroke-width="${pen}" stroke-linecap="round" stroke-linejoin="round"`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}"><g ${paint}>${paths.join('')}</g></svg>`;
  return { svg, distance };
}
