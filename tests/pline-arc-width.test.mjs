import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../core.mjs';
import {buildCanvasContextMenu,commandPromptOptions} from '../context-menu-policy.mjs';

const {createEditor}=core;
const ok=r=>assert.equal(r.ok,true,r.message);
const run=(e,inputs)=>inputs.forEach(input=>ok(e.execute(input)));
const close=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,m??`${a} != ${b}`);
const pline=e=>e.state.entities.find(entity=>entity.type==='PLINE');

test('PLINE prompts list Arc, Halfwidth, Length, Undo and Width, then Close after two segments', () => {
  const e=createEditor();run(e,['PL','0,0']);assert.equal(e.state.prompt,'PLINE Specify next point or [Arc/Halfwidth/Length/Undo/Width]:');
  run(e,['10,0','10,10']);assert.equal(e.state.prompt,'PLINE Specify next point or [Arc/Close/Halfwidth/Length/Undo/Width]:');
  run(e,['A']);assert.equal(e.state.prompt,'PLINE Specify endpoint of arc or [Angle/CEnter/CLose/Direction/Halfwidth/Line/Radius/Second pt/Undo/Width]:');
  assert.deepEqual(commandPromptOptions(e.state.prompt),['Angle','CEnter','CLose','Direction','Halfwidth','Line','Radius','Second pt','Undo','Width']);
});

test('an arc endpoint continues tangent to the last line; Line returns to straight segments', () => {
  const e=createEditor();run(e,['PL','0,0','10,0','A','10,10','L','0,10','']);
  const p=pline(e);assert.deepEqual(p.points,[{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}]);
  close(p.bulges[1],1,'a tangent half circle has bulge 1');assert.equal(p.bulges[0],0);assert.equal(p.bulges[2],0);
  const {length}=core.polylineMeasure(p);close(length,10+Math.PI*5+10);
  const bounds=core.entityPoints(p);assert.ok(bounds.some(q=>Math.abs(q.x-15)<1e-9),'the arc bulges out to x=15');
});

test('a second tangent arc continues from the end tangent of the first', () => {
  const e=createEditor();run(e,['PL','0,0','A','10,0','20,0','']);assert.equal(pline(e).bulges,undefined,'arcs along the +X start direction are straight');
  const s=createEditor();run(s,['PL','0,0','10,0','A','10,10','0,10','']);const q=pline(s);
  close(q.bulges[1],1);close(q.bulges[2],0,'the reverse tangent continues straight back');
});

test('Angle, CEnter, Radius, Second pt and Direction build the expected arcs', () => {
  const angle=createEditor();run(angle,['PL','0,0','A','A','90','10,0','']);close(pline(angle).bulges[0],Math.tan(Math.PI/8));
  const center=createEditor();run(center,['PL','10,0','A','CE','0,0','0,5','']);const c=pline(center);
  assert.deepEqual(c.points[1],{x:6.123233995736766e-16,y:10});close(c.bulges[0],Math.tan(Math.PI/8));
  const centerAngle=createEditor();run(centerAngle,['PL','10,0','A','CE','0,0','A','-90','']);const ca=pline(centerAngle);close(ca.points[1].y,-10);close(ca.bulges[0],-Math.tan(Math.PI/8));
  const radius=createEditor();run(radius,['PL','0,0','10,0','A','R','5','20,0','']);close(Math.abs(pline(radius).bulges[1]),1);
  assert.equal(createEditor().execute('PL').ok,true);
  const far=createEditor();run(far,['PL','0,0','A','R','2']);const before=far.serialize();assert.equal(far.execute('10,0').ok,false);assert.equal(far.serialize(),before);
  const three=createEditor();run(three,['PL','0,0','A','S','5,5','10,0','']);close(pline(three).bulges[0],-1,'clockwise over the top');
  const direction=createEditor();run(direction,['PL','0,0','A','D','90','10,0','']);close(pline(direction).bulges[0],-1);
});

test('CLose in Arc mode closes with a tangent arc; Close in Line mode closes straight', () => {
  const e=createEditor();run(e,['PL','0,0','10,0','A','10,10','CL']);const p=pline(e);
  assert.equal(p.closed,true);assert.equal(p.points.length,3);close(p.bulges[1],1);close(p.bulges[2],Math.tan(Math.PI/8));
  const behind=createEditor();run(behind,['PL','0,0','10,0','A']);assert.equal(behind.execute('CL').ok,false,'the start lies straight behind the tangent');
  const s=createEditor();run(s,['PL','0,0','10,0','10,10','C']);assert.equal(pline(s).closed,true);assert.equal(pline(s).bulges,undefined);
  assert.equal(createEditor().execute('PL').ok,true);
});

test('Undo removes the last segment and its arc; the whole command is one Undo step', () => {
  const e=createEditor();run(e,['PL','0,0','10,0','A','10,10','U']);assert.equal(pline(e).bulges,undefined);assert.equal(pline(e).points.length,2);
  run(e,['20,10','']);close(pline(e).bulges[1],Math.tan(Math.atan2(10,10)/2));ok(e.execute('U'));assert.equal(pline(e),undefined);
});

test('Width and Halfwidth set one constant width; tapers are refused; the default is remembered', () => {
  const e=createEditor();run(e,['PL','0,0','W']);assert.equal(e.state.prompt,'PLINE Specify starting width <0>:');
  run(e,['2']);assert.match(e.state.prompt,/^PLINE Specify ending width <2(\.0+)?>:$/);run(e,['','10,0','H']);
  assert.match(e.state.prompt,/^PLINE Specify starting half-width <1(\.0+)?>:$/);run(e,['1.5']);assert.equal(e.execute('2').ok,false);run(e,['','20,0','']);
  assert.equal(pline(e).width,3);
  const plain=createEditor();run(plain,['PL','0,0','10,0','']);assert.equal(pline(plain).width,undefined);
});

test('Length continues along the last segment direction', () => {
  const e=createEditor();run(e,['PL','0,0','10,10','L','5','']);const end=pline(e).points[2];close(end.x,10+5/Math.SQRT2);close(end.y,10+5/Math.SQRT2);
});

test('arcs and width survive save, transform, mirror and DXF export', () => {
  const e=createEditor();run(e,['PL','0,0','W','1','','10,0','A','10,10','']);
  const loaded=createEditor(JSON.parse(e.serialize()));const p=pline(loaded);close(p.bulges[1],1);assert.equal(p.width,1);
  const scaled=core.scaleEntity(p,{x:0,y:0},2);assert.equal(scaled.width,2);close(scaled.bulges[1],1);
  const mirrored=core.mirrorEntity(p,{x:0,y:0},{x:1,y:0});close(mirrored.bulges[1],-1);
  const dxf=loaded.exportDXF();assert.match(dxf,/\n43\r?\n1(\.0+)?\r?\n/);assert.match(dxf,/\n42\r?\n1(\.0+)?\r?\n/);
  assert.throws(()=>createEditor({entities:[{id:'p',type:'PLINE',points:[{x:0,y:0},{x:1,y:0}],closed:false,bulges:[1]}]}),/one finite number per vertex/);
});

test('EXPLODE turns arc segments into ARCs and PEDIT Reverse keeps the arcs', () => {
  const e=createEditor();run(e,['PL','0,0','10,0','A','10,10','']);const id=pline(e).id;
  const pieces=core.explodeEntity(pline(e));assert.deepEqual(pieces.map(piece=>piece.type),['LINE','ARC']);
  const arc=pieces[1];close(arc.radius,5);close(core.arcPoint(arc,1).y,10);close(core.arcPoint(arc,.5).x,15);
  e.select([id]);run(e,['PEDIT','R','']);const r=pline(e);assert.deepEqual(r.points[0],{x:10,y:10});close(r.bulges[0],-1);assert.equal(r.bulges[1],0);
});

test('edits that need straight polylines refuse arcs atomically', () => {
  const e=createEditor();run(e,['PL','0,0','10,0','A','10,10','']);const before=e.serialize();
  run(e,['O','1']);assert.equal(e.execute('5,0').ok,false);ok(e.execute('ESC'));assert.equal(e.serialize(),before);
});

test('selection, snaps and grips use the arc, not its chord', () => {
  const e=createEditor();run(e,['PL','0,0','10,0','A','10,10','']);const p=pline(e);
  assert.equal(core.hitTest([p],{x:15,y:5},.1),p.id);assert.equal(core.hitTest([p],{x:10,y:5},.1),null);
  assert.deepEqual(core.entityGripPoints(p),p.points);
  const mids=core.snapCandidates?core.snapCandidates(p).filter(c=>c.type==='midpoint'):null;
  if(mids)assert.ok(mids.some(c=>Math.abs(c.point.x-15)<1e-9));
});

test('the arc preview and right-click menu follow the arc prompt', () => {
  const e=createEditor();run(e,['PL','0,0','10,0','A']);const [preview]=e.previewCommand({x:10,y:10});
  assert.equal(preview.type,'PLINE');close(preview.bulges[0],1);
  const menu=buildCanvasContextMenu({command:'PLINE',prompt:e.state.prompt,pointPrompt:true});
  assert.ok(JSON.stringify(menu).includes('option:Second pt'));
});

test('intersection, nearest and perpendicular snaps follow arc segments', async () => {
  const snaps=await import('../object-snaps.mjs');
  const e=createEditor();run(e,['PL','0,0','10,0','A','10,10','']);const p=pline(e);
  const crossing={id:'l',type:'LINE',start:{x:12,y:-5},end:{x:12,y:15},layer:'0'};
  const hits=snaps.intersectionSnapCandidates([p,crossing],{x:12,y:9.6},2);
  assert.ok(hits.some(h=>Math.abs(h.point.x-12)<1e-9&&Math.abs(h.point.y-(5+Math.sqrt(21)))<1e-9),JSON.stringify(hits));
  const near=snaps.nearestSnapCandidate(p,{x:16,y:5});close(near.point.x,15);close(near.point.y,5);
});
