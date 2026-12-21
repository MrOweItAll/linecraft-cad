import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor,resolveCommandAlias,annotationPrimitives} from '../core.mjs';

const ok=r=>assert.equal(r.ok,true,r.message);
const run=(e,inputs)=>inputs.forEach(input=>ok(e.execute(input)));
const dims=e=>e.state.entities.filter(entity=>entity.type==='DIMENSION');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const measured=(e,entity)=>annotationPrimitives(entity,e.state).measurement;

test('DCO, DIMCONT, DBA and DIMBASE resolve to the chain commands', () => {
  assert.equal(resolveCommandAlias('DCO'),'DIMCONTINUE');assert.equal(resolveCommandAlias('dimcont'),'DIMCONTINUE');
  assert.equal(resolveCommandAlias('DBA'),'DIMBASELINE');assert.equal(resolveCommandAlias('DIMBASE'),'DIMBASELINE');
});

test('DIMCONTINUE chains from the last linear dimension along its dimension line', () => {
  const e=createEditor();run(e,['DIMLINEAR','0,0','10,0','5,10','DCO']);
  assert.match(e.state.prompt,/^DIMCONTINUE Specify a second extension line origin or \[Select\/Undo\] <Select>:$/);
  run(e,['25,3','40,-2']);const [base,a,b]=dims(e);
  assert.deepEqual(a.p1,base.p2);assert.deepEqual(b.p1,a.p2);
  for(const d of [a,b]){assert.equal(d.kind,'linear');assert.equal(d.axisAngle,base.axisAngle);close(d.placement.y,10);}
  close(measured(e,a),15);close(measured(e,b),15);
  const line=annotationPrimitives(b,e.state).dimensionLine;line.forEach(p=>close(p.y,10));
  run(e,['','']);assert.equal(e.state.command,null);
  ok(e.execute('U'));assert.equal(dims(e).length,1,'one undo removes the whole chain');
});

test('DIMBASELINE keeps the first origin and steps each dimension line away from the origins', () => {
  const e=createEditor();run(e,['DIMLINEAR','0,0','10,0','5,-8','DIMBASELINE','20,0','30,0']);
  const [base,a,b]=dims(e);assert.deepEqual(a.p1,base.p1);assert.deepEqual(b.p1,base.p1);
  close(a.placement.y,-8-3.75);close(b.placement.y,-8-7.5);close(measured(e,a),20);close(measured(e,b),30);
  ok(e.execute('U'));assert.equal(dims(e).length,2);run(e,['30,0']);close(dims(e)[2].placement.y,-8-7.5);
  ok(e.execute('ESC'));assert.equal(dims(e).length,3,'Escape keeps placed dimensions');
});

test('Undo inside the chain restores the previous origin and refuses when nothing is left', () => {
  const e=createEditor();run(e,['DIMLINEAR','0,0','10,0','5,10','DIMCONTINUE','20,0']);
  assert.equal(e.canUndo,true);ok(e.execute('U'));assert.equal(dims(e).length,1);assert.equal(e.canUndo,false);
  assert.equal(e.execute('U').ok,false);run(e,['20,0']);assert.deepEqual(dims(e)[1].p1,{x:10,y:0});
});

test('Select picks a base dimension and its nearer extension line', () => {
  const e=createEditor({entities:[
    {id:'v',type:'DIMENSION',kind:'linear',p1:{x:0,y:0},p2:{x:0,y:10},axisAngle:90,placement:{x:-6,y:5},style:'Standard',scale:1,layer:'0'},
  ]});
  ok(e.execute('DIMCONTINUE'));assert.match(e.state.prompt,/Select continued dimension:$/);
  ok(e.execute('-6,1'));run(e,['0,-12']);const added=dims(e)[1];
  assert.deepEqual(added.p1,{x:0,y:0},'pick near the first origin continues from it');
  assert.equal(added.axisAngle,90);close(added.placement.x,-6);close(measured(e,added),12);
  run(e,['S','-6,9','4,25']);const next=dims(e)[2];assert.deepEqual(next.p1,{x:0,y:10});close(measured(e,next),15);
});

test('an aligned base gives rotated linear dimensions at its angle', () => {
  const e=createEditor();run(e,['DIMALIGNED','0,0','10,10','-5,5','DIMCONTINUE','20,20']);
  const [base,added]=dims(e);assert.equal(added.kind,'linear');close(added.axisAngle,45);
  close(measured(e,added),Math.hypot(10,10));
  const n={x:-Math.SQRT1_2,y:Math.SQRT1_2},offset=p=>p.x*n.x+p.y*n.y;close(offset(added.placement),offset(base.placement));
});

test('a chain refuses a zero-length step and starts with Select when no linear dimension exists', () => {
  const e=createEditor();run(e,['DIMLINEAR','0,0','10,0','5,10','DCO']);const before=e.serialize();
  assert.equal(e.execute('10,7').ok,false);assert.equal(e.serialize(),before);
  const fresh=createEditor();ok(fresh.execute('DBA'));assert.match(fresh.state.prompt,/^DIMBASELINE Select base dimension:$/);
  assert.equal(fresh.execute('3,3').ok,false);ok(fresh.execute(''));assert.equal(fresh.state.command,null);
});

test('the chain preview shows the next dimension at the cursor', () => {
  const e=createEditor();run(e,['DIMLINEAR','0,0','10,0','5,10','DCO']);
  const [preview]=e.previewCommand({x:30,y:4});assert.equal(preview.type,'DIMENSION');assert.deepEqual(preview.p1,{x:10,y:0});close(preview.placement.y,10);
});
