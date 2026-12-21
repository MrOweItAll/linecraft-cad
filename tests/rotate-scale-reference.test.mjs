import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor} from '../core.mjs';
import {promptCompletionOptions} from '../command-completion.mjs';

const ok=r=>assert.equal(r.ok,true,r.message);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const run=(e,tokens)=>{for(const t of tokens)ok(typeof t==='object'?e.submitPoint(t):e.execute(t));return e;};
const fresh=()=>{const e=createEditor({entities:[{id:'a',type:'LINE',layer:'0',start:{x:0,y:0},end:{x:10,y:0}}]});e.select(['a']);return e;};
const end=(e,id='a')=>e.state.entities.find(x=>x.id===id).end;

test('prompts advertise Copy and Reference and completion offers them',()=>{
  const e=fresh();run(e,['ROTATE','0,0']);assert.equal(e.state.prompt,'ROTATE Specify rotation angle or [Copy/Reference]:');
  assert.deepEqual(promptCompletionOptions(e.state.prompt).map(o=>o.name),['Copy','Reference']);
  const s=fresh();run(s,['SCALE','0,0']);assert.equal(s.state.prompt,'SCALE Specify scale factor or [Copy/Reference]:');
});

test('ROTATE Reference: typed reference and typed new angle',()=>{
  const e=fresh();run(e,['ROTATE','0,0','R','30','120']);const p=end(e);near(p.x,0);near(p.y,10);assert.equal(e.state.command,null);
  ok(e.undo());assert.deepEqual(end(e),{x:10,y:0});
});

test('ROTATE Reference: picked reference points and a picked new direction from the base',()=>{
  // Align the line, currently at 0 degrees, to a direction of 45 degrees.
  const e=fresh();run(e,['ROTATE','0,0','R',{x:0,y:0},{x:10,y:0}]);assert.match(e.state.prompt,/new angle or \[Points\]/);
  const preview=e.previewCommand({x:5,y:5});assert.equal(preview.length,1);near(preview[0].end.x,10/Math.SQRT2);
  ok(e.submitPoint({x:5,y:5}));const p=end(e);near(p.x,10/Math.SQRT2);near(p.y,10/Math.SQRT2);
});

test('ROTATE Reference: new angle by two Points, and Enter defaults',()=>{
  const e=fresh();run(e,['ROTATE','0,0','R','','P',{x:1,y:1},{x:1,y:5}]);const p=end(e);near(p.x,0);near(p.y,10);
  // Enter at both prompts: reference 0, new 0, so nothing turns.
  const f=fresh();run(f,['ROTATE','0,0','R','','']);assert.deepEqual(end(f),{x:10,y:0});
});

test('ROTATE Copy keeps the original and places a rotated copy, toggling back off',()=>{
  const e=fresh();run(e,['ROTATE','0,0','C']);assert.match(e.state.prompt,/\(copy\)/);run(e,['90']);
  assert.equal(e.state.entities.length,2);assert.deepEqual(end(e),{x:10,y:0});const copy=e.state.entities.find(x=>x.id!=='a');near(copy.end.x,0);near(copy.end.y,10);
  ok(e.undo());assert.equal(e.state.entities.length,1);
  const f=fresh();run(f,['ROTATE','0,0','C','C','90']);assert.equal(f.state.entities.length,1);near(end(f).y,10);
  // Copy combines with Reference.
  const g=fresh();run(g,['ROTATE','0,0','C','R','0','90']);assert.equal(g.state.entities.length,2);
});

test('SCALE Reference: typed, picked and two-point lengths; positive lengths only',()=>{
  let e=fresh();run(e,['SCALE','0,0','R','10','25']);near(end(e).x,25);
  e=fresh();run(e,['SCALE','0,0','R',{x:0,y:0},{x:10,y:0}]);ok(e.submitPoint({x:0,y:4}));near(end(e).x,4);
  e=fresh();run(e,['SCALE','0,0','R','5','P',{x:1,y:1},{x:4,y:5}]);near(end(e).x,10);
  e=fresh();run(e,['SCALE','0,0','R']);assert.equal(e.execute('0').ok,false);assert.equal(e.state.commandPhase,'reference');
  ok(e.execute('2'));assert.equal(e.execute('-1').ok,false);assert.equal(e.state.command,'SCALE');assert.deepEqual(end(e),{x:10,y:0});
  assert.equal(e.submitPoint({x:0,y:0}).ok,false,'a new point on the base measures nothing');
});

test('SCALE Copy places a scaled copy; typed factor still works directly',()=>{
  const e=fresh();run(e,['SCALE','0,0','C','2']);assert.equal(e.state.entities.length,2);assert.deepEqual(end(e),{x:10,y:0});near(e.state.entities.find(x=>x.id!=='a').end.x,20);
  const f=fresh();run(f,['SCALE','0,0','0.5']);near(end(f).x,5);
});

test('Escape inside a reference leaves the drawing unchanged',()=>{
  const e=fresh(),before=JSON.stringify(e.state.entities);run(e,['ROTATE','0,0','R',{x:0,y:0}]);ok(e.execute('ESC'));
  assert.equal(JSON.stringify(e.state.entities),before);assert.equal(e.state.command,null);
});
