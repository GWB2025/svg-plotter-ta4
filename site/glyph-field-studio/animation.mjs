// Distance-parametrised pen simulation in paper (millimetre) coordinates.
export function makeTimeline(strokes) {
  let total=0, travel=0, previous={x:0,y:0};
  const segments=strokes.map(stroke=>{
    const gap=Math.hypot(stroke.start.x-previous.x,stroke.start.y-previous.y);
    const segment={...stroke,from:previous,begin:total,arrive:total+gap,endDistance:total+gap+stroke.length};
    travel+=gap;
    total=segment.endDistance;
    previous=stroke.end;
    return segment;
  });
  return {segments,total,travel};
}

export function locate(plan,distance) {
  if (!plan.segments.length) return null;
  distance=Math.min(plan.total,Math.max(0,distance));
  let lo=0,hi=plan.segments.length-1;
  while (lo<hi) {
    const mid=(lo+hi)>>1;
    if (distance>plan.segments[mid].endDistance) lo=mid+1;
    else hi=mid;
  }
  const s=plan.segments[lo];
  const down=distance>=s.arrive;
  const fraction=down ? (distance-s.arrive)/(s.length||1) : (distance-s.begin)/(s.arrive-s.begin);
  return {index:lo,down,fraction:Math.min(1,Math.max(0,fraction))};
}
