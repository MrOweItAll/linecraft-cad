/* Original anchored perpendicular construction. No editor state or drawing mutation. */
const finite=value=>typeof value==='number'&&Number.isFinite(value);
const xyz=value=>value&&finite(value.x)&&finite(value.y)&&(value.z===undefined||finite(value.z))?{x:value.x,y:value.y,z:value.z??0}:null;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const norm=a=>Math.hypot(a.x,a.y,a.z);
const wrap=angle=>((angle%360)+360)%360;
const validArcAngles=entity=>finite(entity.startAngle)&&finite(entity.sweepAngle)&&
  entity.sweepAngle!==0&&Math.abs(entity.sweepAngle)<=360;
export const arcContains=(entity,angle)=>{
  if(!['ARC','ARC3D'].includes(entity.type))return true;
  if(!validArcAngles(entity))return false;
  // Planar quadrant, nearest and intersection snaps use the same closed sweep.
  // Subtracting the start or adding angular slack can put a snap past a large arc.
  if(entity.type==='ARC'){
    const start=entity.startAngle%360, end=start+entity.sweepAngle;
    const low=Math.min(start,end), high=Math.max(start,end);
    const direction=angle%360;
    return [-720,-360,0,360,720].some(shift=>low<=direction+shift && direction+shift<=high);
  }
  return wrap(entity.sweepAngle>0?angle-entity.startAngle:entity.startAngle-angle)<=Math.abs(entity.sweepAngle)+1e-10;
};
function resultPoint(point,spatial){return spatial?point:{x:point.x,y:point.y};}
function addCandidate(result,point,anchor,spatial){
  if(!xyz(point)||point.x===anchor.x&&point.y===anchor.y&&point.z===anchor.z)return;
  if(result.some(candidate=>candidate.point.x===point.x&&candidate.point.y===point.y&&(candidate.point.z??0)===point.z))return;
  result.push({point:resultPoint(point,spatial),type:'perpendicular'});
}
function lineFoot(start,end,anchor){
  const a=xyz(start),b=xyz(end);if(!a||!b)return null;
  const d=sub(b,a),length=norm(d);if(!finite(length)||length===0)return null;
  const u={x:d.x/length,y:d.y/length,z:d.z/length},along=dot(sub(anchor,a),u),parameter=along/length;
  if(!finite(parameter)||parameter < -Number.EPSILON*64||parameter > 1+Number.EPSILON*64)return null;
  const t=Math.max(0,Math.min(1,parameter));
  return{x:a.x+d.x*t,y:a.y+d.y*t,z:a.z+d.z*t};
}
function circularFeet(entity,anchor,result){
  if(entity.type==='ARC'&&!validArcAngles(entity))return;
  const center=xyz(entity.center),spatial=['CIRCLE3D','ARC3D'].includes(entity.type);
  if(!center||!finite(entity.radius)||entity.radius<=0)return;
  const xAxis=spatial?xyz(entity.xAxis):{x:1,y:0,z:0},yAxis=spatial?xyz(entity.yAxis):{x:0,y:1,z:0};
  if(!xAxis||!yAxis||Math.abs(norm(xAxis)-1)>1e-9||Math.abs(norm(yAxis)-1)>1e-9||Math.abs(dot(xAxis,yAxis))>1e-9)return;
  const relative=sub(anchor,center),x=dot(relative,xAxis),y=dot(relative,yAxis),radial=Math.hypot(x,y);
  // At the axis/center every circle point is stationary; no unique foot exists.
  if(!finite(radial)||radial===0)return;
  const angle=Math.atan2(y,x)*180/Math.PI;
  for(const sign of[1,-1]){
    const at=angle+(sign<0?180:0);
    if(!arcContains(entity,at)){
      // atan2 can put an endpoint just outside the closed sweep. Check the
      // actual endpoint ray, never a fixed angular extension of the arc.
      if(entity.type==='ARC'){
        for(const end of arcEnds({entity,center,radius:entity.radius})){
          const ex=(end.x-center.x)/entity.radius,ey=(end.y-center.y)/entity.radius;
          const ax=sign*x/radial,ay=sign*y/radial;
          const u=ax*ey,v=ay*ex;
          if(ax*ex+ay*ey>0 && Math.abs(u-v)<=4*Number.EPSILON*(Math.abs(u)+Math.abs(v))){
            addCandidate(result,{...end,z:0},anchor,false);
          }
        }
      }
      continue;
    }
    const dx=entity.radius*(x/radial)*sign,dy=entity.radius*(y/radial)*sign;
    addCandidate(result,{x:center.x+xAxis.x*dx+yAxis.x*dy,y:center.y+xAxis.y*dx+yAxis.y*dy,z:center.z+xAxis.z*dx+yAxis.z*dy},anchor,spatial);
  }
}
/**
 * Exact analytic normal feet from an accepted world-space base point.
 * Finite LINE/path/mesh edges and circular arcs are respected. The caller owns
 * visibility, layer/resource filtering, projected aperture and occlusion rules.
 * INSERT children must be expanded through the existing engine resource path.
 * No first-point deferred constraint or imaginary edge extension is invented.
 */
export function perpendicularSnapCandidates(entity,rawAnchor){
  const anchor=xyz(rawAnchor);if(!anchor||!entity||typeof entity!=='object')return[];
  const result=[],spatial=['POLY3D','MESH','CIRCLE3D','ARC3D'].includes(entity.type);
  if(['CIRCLE','ARC','CIRCLE3D','ARC3D'].includes(entity.type)){circularFeet(entity,anchor,result);return result;}
  const append=(a,b)=>{const foot=lineFoot(a,b,anchor);if(foot)addCandidate(result,foot,anchor,spatial);};
  if(entity.type==='LINE')append(entity.start,entity.end);
  else if(hasArcs(entity)&&Array.isArray(entity.points))for(const{a,b,arc}of polylinePieces(entity)){if(arc)circularFeet(arc,anchor,result);else append(a,b);}
  else if(['RECTANG','PLINE','POLY3D'].includes(entity.type)&&Array.isArray(entity.points)){
    for(let index=1;index<entity.points.length;index++)append(entity.points[index-1],entity.points[index]);
    if((entity.type==='RECTANG'||entity.closed===true)&&entity.points.length>2)append(entity.points.at(-1),entity.points[0]);
  }else if(entity.type==='MESH'&&Array.isArray(entity.vertices)&&Array.isArray(entity.faces)){
    const seen=new Set();for(const face of entity.faces){if(!Array.isArray(face)||face.length<2)continue;
      for(let index=0;index<face.length;index++){const a=face[index],b=face[(index+1)%face.length];if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>=entity.vertices.length||b>=entity.vertices.length||a===b)continue;
        const key=a<b?`${a}:${b}`:`${b}:${a}`;if(seen.has(key))continue;seen.add(key);append(entity.vertices[a],entity.vertices[b]);
      }
    }
  }else if(entity.type==='HATCH'&&entity.boundary)return perpendicularSnapCandidates(entity.boundary,rawAnchor);
  return result;
}

/* Intersection and nearest snaps for planar World XY curves. Pure functions:
 * callers pass already visible, already expanded entities. Lines, polylines,
 * rectangles, circles, arcs and hatch boundaries are exact. Other curves join
 * through caller-supplied samplers for Nearest only. */
const planar=value=>value&&finite(value.x)&&finite(value.y)&&(value.z===undefined||value.z===0);
// A PLINE with bulges as LINE-like and ARC-like pieces (bulge = tan(sweep/4)).
function polylinePieces(entity){
  const points=entity.points,n=points.length;return Array.from({length:entity.closed===true?n:n-1},(_,index)=>{
    const a=points[index],b=points[(index+1)%n],bulge=entity.bulges?.[index]??0;if(!bulge)return{a,b};
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),offset=d*(1-bulge*bulge)/(4*bulge),center={x:(a.x+b.x)/2-dy/d*offset,y:(a.y+b.y)/2+dx/d*offset};
    return{a,b,arc:{type:'ARC',center,radius:d*(1+bulge*bulge)/(4*Math.abs(bulge)),startAngle:Math.atan2(a.y-center.y,a.x-center.x)*180/Math.PI,sweepAngle:4*Math.atan(bulge)*180/Math.PI}};
  });
}
const hasArcs=entity=>entity.type==='PLINE'&&Array.isArray(entity.bulges)&&entity.bulges.some(bulge=>bulge!==0);
function curvePrimitives(entity){
  if(!entity||typeof entity!=='object')return[];
  if(entity.type==='HATCH')return curvePrimitives(entity.boundary);
  if(entity.type==='ARC'&&!validArcAngles(entity))return[];
  if(entity.type==='LINE')return planar(entity.start)&&planar(entity.end)?[{kind:'segment',a:entity.start,b:entity.end}]:[];
  if(hasArcs(entity)&&Array.isArray(entity.points)&&entity.points.every(planar))return polylinePieces(entity).flatMap(({a,b,arc})=>arc?[{kind:'circular',entity:arc,center:arc.center,radius:arc.radius}]:a.x!==b.x||a.y!==b.y?[{kind:'segment',a,b}]:[]);
  if(['PLINE','RECTANG'].includes(entity.type)&&Array.isArray(entity.points)&&entity.points.every(planar)){
    const out=[];for(let index=1;index<entity.points.length;index++)out.push({kind:'segment',a:entity.points[index-1],b:entity.points[index]});
    if((entity.type==='RECTANG'||entity.closed===true)&&entity.points.length>2)out.push({kind:'segment',a:entity.points.at(-1),b:entity.points[0]});
    return out.filter(s=>s.a.x!==s.b.x||s.a.y!==s.b.y);
  }
  if(['CIRCLE','ARC'].includes(entity.type)&&planar(entity.center)&&finite(entity.radius)&&entity.radius>0)return[{kind:'circular',entity,center:entity.center,radius:entity.radius}];
  return[];
}
function arcEnds({entity,center,radius}){
  const start=entity.startAngle%360;
  return [start,start+entity.sweepAngle].map(angle=>{
    const degrees=angle%360, radians=degrees*Math.PI/180;
    const x=Math.abs(degrees%180)===90?0:Math.cos(radians);
    const y=degrees%180===0?0:Math.sin(radians);
    return {x:center.x+radius*x,y:center.y+radius*y};
  });
}
function onCircular(primitive,point){
  const angle=Math.atan2(point.y-primitive.center.y,point.x-primitive.center.x)*180/Math.PI;
  // atan2 may round a true endpoint outside the interval. Accept the exact
  // stored geometry in that case, without extending the arc by an angle.
  return arcContains(primitive.entity,angle) ||
    arcEnds(primitive).some(end=>point.x===end.x && point.y===end.y);
}
const PARAMETER_SLACK=1e-9;
function segmentSegment(s,t){
  const rx=s.b.x-s.a.x,ry=s.b.y-s.a.y,qx=t.b.x-t.a.x,qy=t.b.y-t.a.y,denominator=rx*qy-ry*qx;
  if(!finite(denominator)||denominator===0)return[];
  const wx=t.a.x-s.a.x,wy=t.a.y-s.a.y,u=(wx*qy-wy*qx)/denominator,v=(wx*ry-wy*rx)/denominator;
  if(u<-PARAMETER_SLACK||u>1+PARAMETER_SLACK||v<-PARAMETER_SLACK||v>1+PARAMETER_SLACK)return[];
  return[{x:s.a.x+rx*u,y:s.a.y+ry*u}];
}
function segmentCircular(s,c){
  const dx=s.b.x-s.a.x,dy=s.b.y-s.a.y,fx=s.a.x-c.center.x,fy=s.a.y-c.center.y,a=dx*dx+dy*dy,b=2*(fx*dx+fy*dy),k=fx*fx+fy*fy-c.radius*c.radius,disc=b*b-4*a*k;
  if(!finite(disc)||disc<0||a===0)return[];
  const root=Math.sqrt(disc),out=[];
  for(const u of disc===0?[-b/(2*a)]:[(-b-root)/(2*a),(-b+root)/(2*a)]){
    if(u<-PARAMETER_SLACK||u>1+PARAMETER_SLACK)continue;const point={x:s.a.x+dx*u,y:s.a.y+dy*u};if(onCircular(c,point))out.push(point);
  }
  return out;
}
function circularCircular(c,d){
  const dx=d.center.x-c.center.x,dy=d.center.y-c.center.y,distance=Math.hypot(dx,dy);
  if(!finite(distance)||distance===0||distance>c.radius+d.radius||distance<Math.abs(c.radius-d.radius))return[];
  const along=(c.radius*c.radius-d.radius*d.radius+distance*distance)/(2*distance),h=Math.sqrt(Math.max(0,c.radius*c.radius-along*along));
  const mx=c.center.x+dx*along/distance,my=c.center.y+dy*along/distance;
  const points=h===0?[{x:mx,y:my}]:[{x:mx-dy*h/distance,y:my+dx*h/distance},{x:mx+dy*h/distance,y:my-dx*h/distance}];
  return points.filter(point=>onCircular(c,point)&&onCircular(d,point));
}
function primitiveIntersections(p,q){
  if(p.kind==='segment'&&q.kind==='segment')return segmentSegment(p,q);
  if(p.kind==='segment')return segmentCircular(p,q);
  if(q.kind==='segment')return segmentCircular(q,p);
  return circularCircular(p,q);
}
function nearestOnPrimitive(primitive,p){
  if(primitive.kind==='segment'){
    const dx=primitive.b.x-primitive.a.x,dy=primitive.b.y-primitive.a.y,t=Math.max(0,Math.min(1,((p.x-primitive.a.x)*dx+(p.y-primitive.a.y)*dy)/(dx*dx+dy*dy)));
    return{x:primitive.a.x+dx*t,y:primitive.a.y+dy*t};
  }
  const rx=p.x-primitive.center.x,ry=p.y-primitive.center.y,radial=Math.hypot(rx,ry);if(!finite(radial)||radial===0)return null;
  const onCircle={x:primitive.center.x+rx/radial*primitive.radius,y:primitive.center.y+ry/radial*primitive.radius};
  if(onCircular(primitive,onCircle))return onCircle;
  return arcEnds(primitive).reduce((best,point)=>Math.hypot(point.x-p.x,point.y-p.y)<Math.hypot(best.x-p.x,best.y-p.y)?point:best);
}
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
/** Every exact intersection between the curves that pass within tolerance of p. */
export function intersectionSnapCandidates(entities,p,tolerance){
  if(!planar(p)||!finite(tolerance)||tolerance<=0)return[];
  const near=[];
  for(const entity of entities){const primitives=curvePrimitives(entity),closed=entity.type==='RECTANG'||entity.closed===true;for(const[index,primitive]of primitives.entries()){const foot=nearestOnPrimitive(primitive,p);if(foot&&gap(foot,p)<=tolerance)near.push({id:entity.id,index,primitive,count:primitives.length,closed});}}
  const out=[];
  for(let i=0;i<near.length;i++)for(let j=i+1;j<near.length;j++){
    const a=near[i],b=near[j];
    // Neighbouring segments of one path meet at a vertex, which Endpoint owns.
    if(a.id===b.id&&(Math.abs(a.index-b.index)===1||a.closed&&Math.abs(a.index-b.index)===a.count-1))continue;
    for(const point of primitiveIntersections(a.primitive,b.primitive))if(gap(point,p)<=tolerance&&!out.some(c=>c.point.x===point.x&&c.point.y===point.y))out.push({point,type:'intersection',entityId:a.id});
  }
  return out;
}
/** The closest point on one entity, or null when it has no supported planar curve. */
export function nearestSnapCandidate(entity,p,{sample}={}){
  if(!planar(p))return null;
  let best=null;
  for(const primitive of curvePrimitives(entity)){const foot=nearestOnPrimitive(primitive,p);if(foot&&(!best||gap(foot,p)<gap(best,p)))best=foot;}
  if(!best&&typeof sample==='function'){
    // Coarse sampling, then golden-section refinement around the best sample.
    const count=256;let t0=0,d0=Infinity;for(let index=0;index<=count;index++){const q=sample(index/count);if(q&&planar(q)&&gap(q,p)<d0){d0=gap(q,p);t0=index/count;}}
    if(finite(d0)){let lo=Math.max(0,t0-1/count),hi=Math.min(1,t0+1/count);const g=(Math.sqrt(5)-1)/2,f=t=>{const q=sample(t);return q?gap(q,p):Infinity;};
      for(let step=0;step<60;step++){const m1=hi-g*(hi-lo),m2=lo+g*(hi-lo);if(f(m1)<f(m2))hi=m2;else lo=m1;}
      const q=sample((lo+hi)/2);best=q&&planar(q)?{x:q.x,y:q.y}:null;}
  }
  return best?{point:best,type:'nearest',entityId:entity.id}:null;
}
