import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor,offsetEntity,offsetThroughDistance} from '../core.mjs';

const ok=r=>assert.equal(r.ok,true,r.message);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const pts=(list,expected)=>{assert.equal(list.length,expected.length);list.forEach((p,i)=>{near(p.x,expected[i][0]);near(p.y,expected[i][1]);});};

test('ARC offsets keep center and sweep, change radius by side, and refuse collapse',()=>{
  const arc={id:'r',type:'ARC',layer:'0',center:{x:0,y:0},radius:10,startAngle:0,sweepAngle:90};
  const out=offsetEntity(arc,2,{x:20,y:20});assert.equal(out.radius,12);assert.equal(out.startAngle,0);assert.equal(out.sweepAngle,90);
  assert.equal(offsetEntity(arc,2,{x:1,y:1}).radius,8);
  assert.throws(()=>offsetEntity(arc,10,{x:1,y:1}),/collapse/);
  assert.throws(()=>offsetEntity(arc,2,{x:10,y:0}),/inside or outside/);
});

test('open PLINE offsets mitre at corners on the picked side',()=>{
  const l={type:'PLINE',layer:'0',closed:false,points:[{x:0,y:0},{x:10,y:0},{x:10,y:10}]};
  pts(offsetEntity(l,1,{x:5,y:3}).points,[[0,1],[9,1],[9,10]]);
  pts(offsetEntity(l,1,{x:5,y:-3}).points,[[0,-1],[11,-1],[11,10]]);
  // Collinear neighbours keep their shared vertex shifted.
  pts(offsetEntity({type:'PLINE',layer:'0',closed:false,points:[{x:0,y:0},{x:5,y:0},{x:10,y:0}]},2,{x:3,y:1}).points,[[0,2],[5,2],[10,2]]);
});

test('closed PLINE offsets inward and outward and refuses a fold-back',()=>{
  const square={type:'PLINE',layer:'0',closed:true,points:[{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}]};
  pts(offsetEntity(square,1,{x:5,y:5}).points,[[1,1],[9,1],[9,9],[1,9]]);
  pts(offsetEntity(square,1,{x:5,y:-5}).points,[[-1,-1],[11,-1],[11,11],[-1,11]]);
  assert.throws(()=>offsetEntity(square,6,{x:5,y:5}),/fold/);
  // A clockwise loop offsets to the same side the pick names.
  const cw={...square,points:[...square.points].reverse()};pts(offsetEntity(cw,1,{x:5,y:5}).points,[[1,9],[9,9],[9,1],[1,1]]);
});

test('Through distance is measured to the object',()=>{
  near(offsetThroughDistance({type:'LINE',start:{x:0,y:0},end:{x:10,y:0}},{x:3,y:-4}),4);
  near(offsetThroughDistance({type:'CIRCLE',center:{x:0,y:0},radius:5},{x:0,y:8}),3);
  near(offsetThroughDistance({type:'PLINE',closed:false,points:[{x:0,y:0},{x:10,y:0},{x:10,y:10}]},{x:13,y:5}),3);
});

test('OFFSET command: arc and polyline picks, Through, and the remembered distance',()=>{
  const e=createEditor({entities:[
    {id:'r',type:'ARC',layer:'0',center:{x:0,y:0},radius:10,startAngle:0,sweepAngle:90},
    {id:'p',type:'PLINE',layer:'0',closed:false,points:[{x:50,y:0},{x:60,y:0},{x:60,y:10}]},
    {id:'s',type:'SPLINE',layer:'0',degree:3,controlPoints:[{x:100,y:0},{x:100,y:5},{x:105,y:5},{x:105,y:0}],knots:[0,0,0,0,1,1,1,1],closed:false}]});
  ok(e.execute('O'));assert.equal(e.state.prompt,'OFFSET Specify offset distance or [Through]:');
  assert.equal(e.execute('').ok,false,'nothing to remember yet');
  ok(e.execute('2'));ok(e.execute('r'));ok(e.submitPoint({x:20,y:20}));ok(e.execute('p'));ok(e.submitPoint({x:55,y:5}));
  assert.equal(e.execute('s').ok,false,'splines are not offset');ok(e.execute(''));
  const radii=e.state.entities.filter(x=>x.type==='ARC').map(x=>x.radius).sort((a,b)=>a-b);assert.deepEqual(radii,[10,12]);
  pts(e.state.entities.filter(x=>x.type==='PLINE').at(-1).points,[[50,2],[58,2],[58,10]]);
  // Enter reuses 2; the prompt shows it.
  ok(e.execute('O'));assert.match(e.state.prompt,/<2(\.0+)?>:$/);ok(e.execute(''));ok(e.execute('r'));ok(e.submitPoint({x:1,y:1}));ok(e.execute(''));
  assert.ok(e.state.entities.some(x=>x.type==='ARC'&&x.radius===8));
  // Through: the offset passes the picked point; the preview agrees and changes nothing.
  ok(e.execute('O'));ok(e.execute('T'));ok(e.execute('r'));assert.equal(e.state.prompt,'OFFSET Specify through point:');
  const before=e.serialize(),preview=e.previewCommand({x:0,y:15});assert.equal(preview[0].radius,15);assert.equal(e.serialize(),before);
  ok(e.submitPoint({x:0,y:15}));ok(e.execute(''));assert.ok(e.state.entities.some(x=>x.type==='ARC'&&x.radius===15));
  ok(e.execute('O'));assert.match(e.state.prompt,/<Through>:$/);ok(e.execute('ESC'));
  // One Undo per OFFSET command.
  const count=e.state.entities.length;ok(e.undo());assert.equal(e.state.entities.length,count-1);
});
