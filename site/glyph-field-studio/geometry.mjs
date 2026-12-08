const ROW_HEIGHT = Math.sqrt(3) / 2;
const TAU = 2 * Math.PI;

export const papers = { A6: [105, 148], A5: [148, 210], A4: [210, 297] };
export const inks = {
  fern: { name: 'Fern', route: '#25715a', point: '#b9452e' },
  cobalt: { name: 'Cobalt', route: '#365b9c', point: '#b9452e' },
  oxide: { name: 'Oxide', route: '#ad472e', point: '#354e70' },
  carbon: { name: 'Carbon', route: '#282e2b', point: '#282e2b' },
};
export const defaults = {
  seed: '081226', layout: 'fill', columns: 11, links: 23, radius: 46,
  paper: 'A6', orientation: 'portrait', view: 'routes', ink: 'fern', rings: false,
};

export function lattice(width, height, columns, layout) {
  const margin = Math.min(width, height) * 0.055;
  const shortSide = Math.min(width,height) - 2*margin;
  const pitch = shortSide / columns;
  const half = (columns-1)/2;
  const rows = layout === 'hex' ? columns : Math.floor((height-2*margin-pitch)/(ROW_HEIGHT*pitch) + 1e-9) + 1;
  const capacity = (width-2*margin-pitch)/pitch;
  const n = Math.floor(capacity + 1e-9) + 1;
  const sites = new Map(), points = [], edges = [];
  for (let row=0; row<rows; row++) {
    const r = layout === 'hex' ? row-half : row;
    const minQ = layout === 'hex' ? Math.max(-half,-r-half) : -Math.floor(r/2);
    const count = layout === 'hex' ? columns-Math.abs(r) : n-(r%2);
    for (let i=0; i<count; i++) {
      const q = minQ+i;
      const x = (q+r/2 - (layout === 'fill' ? (n-1)/2 : 0))*pitch + width/2;
      const y = (row-(rows-1)/2)*ROW_HEIGHT*pitch + height/2;
      const site = {x,y,id:points.length};
      points.push(site);
      for (const [dq,dr] of [[-1,0],[0,-1],[1,-1]]) {
        const neighbour = sites.get([q+dq,r+dr].join(','));
        if (neighbour) edges.push([neighbour,site]);
      }
      sites.set([q,r].join(','),site);
    }
  }
  return { points, edges, pitch };
}

function seededRandom(seed) {
  let state = 2166136261;
  for (const ch of seed) state = Math.imul(state ^ ch.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let word = Math.imul(state ^ (state >>> 15), 1 | state);
    word ^= word + Math.imul(word ^ (word >>> 7), 61 | word);
    return ((word ^ (word >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRoutes(grid, seed, percentage) {
  const random = seededRandom(seed);
  const shuffled = grid.edges.slice();
  for (let i=shuffled.length-1; i>0; i--) {
    const j = Math.floor(random()*(i+1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const target = Math.max(1, Math.round(percentage*shuffled.length/100));
  const degrees = new Uint8Array(grid.points.length);
  const routes = [];
  for (const [a,b] of shuffled) {
    if (degrees[a.id] >= 3 || degrees[b.id] >= 3) continue;
    routes.push([a,b]);
    degrees[a.id]++;
    degrees[b.id]++;
    if (routes.length === target) break;
  }
  return routes;
}

function distanceSquared(x,y,a,b) {
  const dx=b.x-a.x, dy=b.y-a.y;
  const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy || 1)));
  return (x-a.x-t*dx)**2+(y-a.y-t*dy)**2;
}

// Reduce sampling points without changing the winding or closing tiny holes.
function simplify(points, tolerance) {
  const keep = new Uint8Array(points.length);
  const work = [[0, points.length-1]];
  keep[0] = keep[points.length-1] = 1;
  while (work.length) {
    const [lo,hi] = work.pop();
    let limit = tolerance*tolerance, split = -1;
    for (let i=lo+1; i<hi; i++) {
      const p = points[i];
      const distance = distanceSquared(p.x,p.y,points[lo],points[hi]);
      if (distance > limit) { limit=distance; split=i; }
    }
    if (split !== -1) {
      keep[split]=1;
      work.push([lo,split],[split,hi]);
    }
  }
  const result = points.filter((_,i) => keep[i]).slice(0,-1);
  return result.length >= 3 ? result : points.slice(0,-1);
}

// Trace the level set of the minimum distance to all route segments. Taking
// the minimum before tracing produces a single boundary wherever tubes overlap.
export function outlines(routes, radius, pitch) {
  if (!routes.length) return [];
  const h = pitch/40;
  const ends = routes.flat();
  const xs = ends.map(p=>p.x), ys = ends.map(p=>p.y);
  const pad = radius+1.73*h;
  const left = Math.min(...xs)-pad, top = Math.min(...ys)-pad;
  const nx = Math.ceil((Math.max(...xs)+pad-left)/h)+1;
  const ny = Math.ceil((Math.max(...ys)+pad-top)/h)+1;
  const field = new Float64Array(nx*ny).fill((radius+2*h)**2);
  for (const [a,b] of routes) {
    const x0=Math.max(0,Math.floor((Math.min(a.x,b.x)-pad-left)/h));
    const y0=Math.max(0,Math.floor((Math.min(a.y,b.y)-pad-top)/h));
    const x1=Math.min(nx-1,Math.ceil((Math.max(a.x,b.x)+pad-left)/h));
    const y1=Math.min(ny-1,Math.ceil((Math.max(a.y,b.y)+pad-top)/h));
    for (let j=y0;j<=y1;j++) {
      const y=top+j*h;
      for (let i=x0;i<=x1;i++) {
        const index=j*nx+i;
        field[index]=Math.min(field[index],distanceSquared(left+i*h,y,a,b));
      }
    }
  }
  const level=radius*radius;
  const coords=new Map(), neighbours=new Map();
  function connect(a,b) {
    for (const [from,to] of [[a,b],[b,a]]) {
      if (neighbours.has(from)) neighbours.get(from).push(to);
      else neighbours.set(from,[to]);
    }
  }
  function crossing(index,vertical) {
    const key=2*index+Number(vertical);
    if (!coords.has(key)) {
      const f=field[index], g=field[index+(vertical ? nx : 1)];
      const t=(level-f)/(g-f);
      coords.set(key,{x:left+(index%nx+(vertical ? 0 : t))*h,
                      y:top+(Math.floor(index/nx)+(vertical ? t : 0))*h});
    }
    return key;
  }
  for (let row=0;row<ny-1;row++) {
    for (let col=0;col<nx-1;col++) {
      const i=row*nx+col;
      const a=field[i]<level, b=field[i+1]<level;
      const c=field[i+nx+1]<level, d=field[i+nx]<level;
      if (a===b && a===c && a===d) continue;
      const hits=[];
      if (a!==b) hits.push(crossing(i,false));
      if (b!==c) hits.push(crossing(i+1,true));
      if (c!==d) hits.push(crossing(i+nx,false));
      if (d!==a) hits.push(crossing(i,true));
      if (hits.length===4) {
        const diagonal=(field[i]-level)*(field[i+nx+1]-level)
                     - (field[i+1]-level)*(field[i+nx]-level);
        if (diagonal < 0) hits.push(hits.shift());
        connect(hits[2],hits[3]);
      }
      connect(hits[0],hits[1]);
    }
  }
  const visited=new Set(), loops=[];
  for (const start of neighbours.keys()) {
    if (visited.has(start)) continue;
    const loop=[];
    let current=start, previous=-1;
    do {
      visited.add(current);
      loop.push(coords.get(current));
      const [a,b]=neighbours.get(current);
      [previous,current]=[current,a===previous ? b : a];
    } while (current!==start);
    loop.push(loop[0]);
    loops.push(simplify(loop,h*0.09));
  }
  return loops;
}

function contains(loops,x,y) {
  let inside=false;
  for (const loop of loops) {
    for (let i=0,j=loop.length-1;i<loop.length;j=i++) {
      const a=loop[i], b=loop[j];
      if ((a.y>y)!==(b.y>y) && x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x) inside=!inside;
    }
  }
  return inside;
}

// Intersect actual circles with the outline polygons, preserving islands and
// holes. Split full turns at pi so SVG arc endpoints are always distinct.
export function ringFill(loops, centre, spacing) {
  const arcs=[];
  const farthest=loops.reduce((max,loop)=>loop.reduce((m,p)=>
    Math.max(m,Math.hypot(p.x-centre.x,p.y-centre.y)),max),0);
  for (let r=spacing;r<farthest;r+=spacing) {
    const angles=[0,Math.PI,TAU];
    for (const loop of loops) {
      for (let i=0,j=loop.length-1;i<loop.length;j=i++) {
        const a=loop[j], b=loop[i];
        const dx=b.x-a.x, dy=b.y-a.y, x=a.x-centre.x, y=a.y-centre.y;
        const aa=dx*dx+dy*dy, bb=x*dx+y*dy;
        const disc=bb*bb-aa*(x*x+y*y-r*r);
        if (disc<=0 || aa===0) continue;
        const root=Math.sqrt(disc);
        for (const t of [(-bb-root)/aa,(-bb+root)/aa]) {
          if (t>=0 && t<1) angles.push((Math.atan2(y+t*dy,x+t*dx)+TAU)%TAU);
        }
      }
    }
    angles.sort((a,b)=>a-b);
    for (let i=1;i<angles.length;i++) {
      const start=angles[i-1], end=angles[i], mid=(start+end)/2;
      if ((end-start)*r<0.025) continue;
      if (contains(loops,centre.x+r*Math.cos(mid),centre.y+r*Math.sin(mid))) arcs.push({r,start,end});
    }
  }
  return arcs;
}

// SVG Plotter resamples each stroke at 0.2 mm using the transform's
// Frobenius norm. Budget for all layers so changing view keeps the same rings.
function plotterRingFill(loops,routes,grid,centre) {
  const samples=length=>Math.ceil(length*Math.SQRT2/0.2)+2;
  const outlineSamples=loops.reduce((total,loop)=>{
    const length=loop.reduce((sum,a,i)=>{
      const b=loop[(i+1)%loop.length];
      return sum+Math.hypot(a.x-b.x,a.y-b.y);
    },0);
    return total+samples(length);
  },0);
  const fixedSamples=outlineSamples+routes.length*samples(grid.pitch)
    +grid.points.length*samples(TAU*Math.min(0.42,grid.pitch*0.044));
  const remaining=240000-fixedSamples;
  let spacing=Math.max(0.9,grid.pitch*0.16);
  while (true) {
    const arcs=ringFill(loops,centre,spacing);
    const used=arcs.reduce((sum,arc)=>sum+samples(arc.r*(arc.end-arc.start)),0);
    if (used<=remaining || !arcs.length) return arcs;
    spacing*=Math.max(1.2,1.05*used/Math.max(1,remaining));
  }
}

export function generate(settings) {
  let [w,h]=papers[settings.paper];
  if (settings.orientation==='landscape') [w,h]=[h,w];
  const grid=lattice(w,h,settings.columns,settings.layout);
  const routes=makeRoutes(grid,settings.seed,settings.links);
  const loops=outlines(routes,grid.pitch*settings.radius/100,grid.pitch);
  const centre={x:w/2,y:h/2};
  const arcs=settings.rings ? plotterRingFill(loops,routes,grid,centre) : [];
  return {w,h,grid,routes,loops,arcs,centre};
}

const number = n=>Number(n.toFixed(3));
const xy = p=>number(p.x)+' '+number(p.y);
const escape = s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));

export function svgDocument(art,settings) {
  const {w,h,grid,routes,loops,arcs,centre}=art;
  const ink=inks[settings.ink];
  function layer(id,label,colour,width,paths) {
    return '<g id="'+id+'" inkscape:groupmode="layer" inkscape:label="'+label+'" fill="none" stroke="'+colour+'" stroke-width="'+width+'" stroke-linecap="round" stroke-linejoin="round">\n'
      +paths.map(d=>'<path d="'+d+'"/>').join('\n')+'\n</g>';
  }
  const layers=[layer('outlines','Outlines','#303631',0.3,loops.map(loop=>'M'+loop.map(xy).join(' L')+' Z'))];
  if (arcs.length) {
    const paths=arcs.map(({r,start,end})=>{
      const at=a=>xy({x:centre.x+r*Math.cos(a),y:centre.y+r*Math.sin(a)});
      return 'M'+at(start)+' A'+number(r)+' '+number(r)+' 0 0 1 '+at(end);
    });
    layers.push(layer('rings','Concentric fill','#303631',0.22,paths));
  }
  if (settings.view!=='outline') {
    layers.push(layer('routes','Routes',ink.route,0.65,routes.map(([a,b])=>'M'+xy(a)+' L'+xy(b))));
  }
  if (settings.view==='construction') {
    const r=Math.min(0.42,grid.pitch*0.044);
    const paths=grid.points.map(p=>'M'+xy({x:p.x-r,y:p.y})+' a'+number(r)+' '+number(r)+' 0 1 0 '+number(2*r)+' 0 a'+number(r)+' '+number(r)+' 0 1 0 '+number(-2*r)+' 0 Z');
    layers.push(layer('points','Construction dots',ink.point,0.3,paths));
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Generated glyph field">\n'
    +'<title>Glyph Field Studio · seed '+escape(settings.seed)+'</title>\n<metadata>'+escape(JSON.stringify(settings))+'</metadata>\n'+layers.join('\n')+'\n</svg>';
}
