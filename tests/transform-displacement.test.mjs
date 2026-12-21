import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor,setPickAdd} from '../core.mjs';

const ok=r=>assert.equal(r.ok,true,r.message);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const line=()=>createEditor({entities:[{id:'a',type:'LINE',layer:'0',start:{x:0,y:0},end:{x:10,y:0}}]});
const run=(e,tokens,options)=>{for(const t of tokens)ok(typeof t==='object'?e.submitPoint(t):e.execute(t,options));return e;};
const ends=e=>{const l=e.state.entities.find(x=>x.id==='a');return[l.start.x,l.start.y,l.end.x,l.end.y];};
test.afterEach(()=>setPickAdd(2));

test('MOVE: a bare length is a direct distance along the cursor direction',()=>{
  const e=line();e.select(['a']);run(e,['MOVE','5,5']);
  assert.match(e.state.prompt,/use first point as displacement/);
  ok(e.execute('10',{direction:{x:0,y:3}}));assert.deepEqual(ends(e),[0,10,10,10]);assert.equal(e.state.command,null);
  ok(e.undo());assert.deepEqual(ends(e),[0,0,10,0]);
  // Without a cursor direction the distance runs along World X, as LINE does.
  e.select(['a']);run(e,['MOVE','0,0','4']);assert.deepEqual(ends(e),[4,0,14,0]);
  // A zero direction is refused and leaves the command waiting.
  e.select(['a']);run(e,['MOVE','0,0']);assert.equal(e.execute('4',{direction:{x:0,y:0}}).ok,false);assert.equal(e.state.command,'MOVE');
  ok(e.execute('3',{direction:{x:-1,y:1}}));const[x0,y0]=ends(e);near(x0,4-3/Math.SQRT2);near(y0,3/Math.SQRT2);
});

test('MOVE: Displacement and Enter at the second point use the origin as base',()=>{
  const e=line();e.select(['a']);ok(e.execute('MOVE'));
  assert.match(e.state.prompt,/Specify base point or \[Displacement\] <Displacement>/);
  ok(e.execute('D'));assert.match(e.state.prompt,/Specify displacement/);assert.equal(e.execute('').ok,false);
  ok(e.execute('3,4'));assert.deepEqual(ends(e),[3,4,13,4]);
  // Enter at base opens Displacement; polar entry works there.
  e.select(['a']);run(e,['MOVE','','10<90']);const[,y]=ends(e);near(y,14);
  // Enter at the second point: the base point's coordinates are the displacement.
  e.select(['a']);run(e,['MOVE','2,1','']);const[a,b]=ends(e);near(a,5);near(b,15);
  assert.equal(e.undo().ok,true);
});

test('COPY: direct distance repeats from the base point; Enter first uses the base as displacement; D makes one copy',()=>{
  let e=line();e.select(['a']);ok(e.execute('COPY'));assert.match(e.state.prompt,/\[Displacement\/Mode\]/);
  ok(e.execute('0,0'));ok(e.execute('5',{direction:{x:0,y:1}}));ok(e.execute('7',{direction:{x:0,y:1}}));ok(e.execute(''));
  const copies=e.state.entities.filter(x=>x.id!=='a').map(x=>x.start.y).sort((p,q)=>p-q);assert.deepEqual(copies,[5,7]);assert.equal(e.state.command,null);
  e=line();e.select(['a']);run(e,['COPY','1,2','']);assert.equal(e.state.entities.length,2);assert.equal(e.state.command,null);assert.deepEqual(e.state.entities[1].start,{x:1,y:2});
  e=line();e.select(['a']);run(e,['COPY','D','0,3']);assert.equal(e.state.entities.length,2);assert.equal(e.state.command,null);assert.deepEqual(e.state.entities[1].start,{x:0,y:3});
  ok(e.undo());assert.equal(e.state.entities.length,1);
  // Mode still works from the same prompt.
  e=line();e.select(['a']);run(e,['COPY','M','S','0,0','2']);assert.equal(e.state.entities.length,2);assert.equal(e.state.command,null);
});

test('STRETCH: direct distance, Displacement and Enter at the second point',()=>{
  const fresh=()=>createEditor({entities:[{id:'a',type:'LINE',layer:'0',start:{x:0,y:0},end:{x:10,y:0}}]});
  let e=fresh();run(e,['STRETCH',{x:8,y:-1},{x:12,y:1}]);assert.match(e.state.prompt,/\[Displacement\]/);
  run(e,['0,0']);assert.match(e.state.prompt,/use first point as displacement/);ok(e.execute('5',{direction:{x:1,y:0}}));assert.deepEqual(ends(e),[0,0,15,0]);
  e=fresh();run(e,['STRETCH',{x:8,y:-1},{x:12,y:1},'D','0,2']);assert.deepEqual(ends(e),[0,0,10,2]);
  e=fresh();run(e,['STRETCH',{x:8,y:-1},{x:12,y:1},'1,1','']);assert.deepEqual(ends(e),[0,0,11,1]);
  ok(e.undo());assert.deepEqual(ends(e),[0,0,10,0]);
});

test('ROTATE and SCALE still refuse Displacement at the base prompt',()=>{
  for(const command of['ROTATE','SCALE']){const e=line();e.select(['a']);ok(e.execute(command));assert.equal(e.execute('D').ok,false);assert.equal(e.state.command,command);}
});
