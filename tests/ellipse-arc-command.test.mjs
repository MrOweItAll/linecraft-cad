import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor} from '../core.mjs';
import {importDXF} from '../dwg-import.mjs';
import {promptCompletionOptions,commandPointSnapToken} from '../command-completion.mjs';
const tau=2*Math.PI;
const ok=r=>assert.equal(r.ok,true,r.message);
const run=(e,tokens)=>{for(const token of tokens)ok(e.execute(token));return e;};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const point=(a,b)=>{near(a.x,b[0]);near(a.y,b[1]);};
const endpoint=(e,end=false)=>{const t=e.startParam+(end?e.sweepParam:0),c=Math.cos(t),s=Math.sin(t);return{x:e.center.x+e.major.x*c-e.major.y*e.ratio*s,y:e.center.y+e.major.y*c+e.major.x*e.ratio*s};};
const editor=()=>createEditor({entities:[{id:'peer',type:'LINE',layer:'0',start:{x:-30,y:-20},end:{x:-10,y:-20}}]});
function axes(e,{a=10,b=5,c=[0,0],direction=[1,0],center=true}={}){
 const end=[c[0]+a*direction[0],c[1]+a*direction[1]],first=[c[0]-a*direction[0],c[1]-a*direction[1]];
 return run(e,['ELLIPSE','A',...(center?['C',c.join(',')]:[first.join(',')]),end.join(','),String(b)]);
}
const arc=e=>e.state.entities.find(v=>v.type==='ELLIPSE');
for(const [mode,a,b,start,end,sweep,startPoint,endPoint] of [
 ['angle',10,5,45,135,Math.PI-2*Math.atan(2),[Math.sqrt(20),Math.sqrt(20)],[-Math.sqrt(20),Math.sqrt(20)]],
 ['parameter',10,5,45,135,Math.PI/2,[5*Math.sqrt(2),2.5*Math.sqrt(2)],[-5*Math.sqrt(2),2.5*Math.sqrt(2)]],
 ['angle',5,10,45,135,2*Math.atan(2),[Math.sqrt(20),Math.sqrt(20)],[-Math.sqrt(20),Math.sqrt(20)]],
 ['parameter',5,10,45,135,Math.PI/2,[2.5*Math.sqrt(2),5*Math.sqrt(2)],[-2.5*Math.sqrt(2),5*Math.sqrt(2)]],
 ['parameter',10,5,350,10,Math.PI/9,[10*Math.cos(Math.PI/18),-5*Math.sin(Math.PI/18)],[10*Math.cos(Math.PI/18),5*Math.sin(Math.PI/18)]],
 ['angle',5,5,0,90,Math.PI/2,[5,0],[0,5]],
])test(`${mode} creation with first/other radii ${a}/${b} and endpoints ${start}/${end}`,()=>{
 const e=axes(editor(),{a,b});if(mode==='parameter')ok(e.execute('P'));ok(e.execute(String(start)));assert.equal(e.state.commandPhase,'ellipse-end');ok(e.execute(String(end)));
 const value=arc(e);assert.ok(value);near(value.sweepParam,sweep);point(endpoint(value),startPoint);point(endpoint(value,true),endPoint);assert.equal(e.state.command,null);assert.equal(e.state.entities.length,2);
 const after=e.serialize();ok(e.undo());assert.equal(e.state.entities.length,1);assert.equal(e.canUndo,false);ok(e.redo());assert.equal(e.serialize(),after);
});
test('endpoint and rotated Center constructions preserve the original first-axis basis',()=>{
 const e=axes(editor(),{center:false});run(e,['0','90']);point(arc(e).center,[0,0]);point(endpoint(arc(e)),[10,0]);
 const f=axes(editor(),{a:5,b:10,c:[20,-10],direction:[Math.sqrt(3)/2,.5]});run(f,['P','0','90']);point(endpoint(arc(f)),[20+2.5*Math.sqrt(3),-7.5]);point(endpoint(arc(f),true),[15,-10+5*Math.sqrt(3)]);
});
test('mode switches preserve accepted canonical start; explicit radian text uses angular parsing',()=>{
 const e=axes(editor());run(e,['45','P']);const start=e.state.commandData.ellipseStartParam;run(e,[`${3*Math.PI/4}rad`]);near(arc(e).startParam,start);point(endpoint(arc(e)),[Math.sqrt(20),Math.sqrt(20)]);point(endpoint(arc(e),true),[-5*Math.sqrt(2),2.5*Math.sqrt(2)]);
 const f=editor();ok(f.updateDrawingSettings({angularInputUnit:'radians'}));axes(f);run(f,['P',String(Math.PI/4),String(3*Math.PI/4)]);near(arc(f).startParam,Math.PI/4);near(arc(f).sweepParam,Math.PI/2);
});
test('point rays and previews are pure and choose physical endpoints in either scalar mode',()=>{
 for(const mode of ['angle','parameter']){
  const e=axes(editor(),{a:5,b:10}),before=e.serialize();if(mode==='parameter')ok(e.execute('P'));
  const draft=JSON.stringify(e.state.commandData),revision=e.state.revision;const start=e.previewCommand({x:100,y:100});assert.equal(start.length,2);point(start[1].end,[Math.sqrt(20),Math.sqrt(20)]);
  assert.equal(e.serialize(),before);assert.equal(JSON.stringify(e.state.commandData),draft);assert.equal(e.state.revision,revision);assert.equal(e.canUndo,false);
  ok(e.submitPoint({x:10,y:10}));const accepted=e.state.commandData.ellipseStartParam,preview=e.previewCommand({x:-50,y:50});assert.equal(preview.length,1);point(endpoint(preview[0],true),[-Math.sqrt(20),Math.sqrt(20)]);
  ok(e.submitPoint({x:-10,y:10}));near(arc(e).startParam,accepted);point(endpoint(arc(e),true),[-Math.sqrt(20),Math.sqrt(20)]);
 }
});
test('scalar end preview equals committed analytic geometry without mutating accepted state',()=>{
 const e=axes(editor(),{a:5,b:10});run(e,['P','350']);const before=e.serialize(),data=JSON.stringify(e.state.commandData),p=e.previewScalar('10deg');assert.equal(p.length,1);assert.equal(e.serialize(),before);assert.equal(JSON.stringify(e.state.commandData),data);ok(e.execute('10deg'));const {id,...value}=arc(e);assert.deepEqual(value,p[0]);
});
test('cancel at every acquisition stage preserves IDs and preexisting Redo history',()=>{
 for(const tokens of [[],['A'],['A','C'],['A','C','0,0'],['A','C','0,0','10,0'],['A','C','0,0','10,0','5'],['A','C','0,0','10,0','5','45']]){
  const e=editor();run(e,['LINE','100,100','120,100','']);ok(e.undo());const before=e.serialize();assert.equal(e.canRedo,true);run(e,['ELLIPSE',...tokens]);ok(e.cancel());assert.equal(e.serialize(),before);assert.equal(e.canRedo,true);assert.equal(e.canUndo,false);
 }
 const e=editor();axes(e);ok(e.cancel());axes(e);run(e,['0','90']);assert.equal(arc(e).id,'e1');
});
test('invalid start/end values and unsupported options preserve the draft for correction',()=>{
 const e=axes(editor()),before=e.serialize();
 for(const value of ['NaN','Infinity','1e309','5mm','Rotation','Isocircle','Included','ARC']){assert.equal(e.execute(value).ok,false,value);assert.equal(e.state.commandPhase,'ellipse-start');assert.equal(e.serialize(),before);}
 assert.equal(e.submitPoint({x:0,y:0}).ok,false);run(e,['0']);const data=JSON.stringify(e.state.commandData);
 for(const value of ['0','360','720','NaN','1e309']){assert.equal(e.execute(value).ok,false,value);assert.equal(JSON.stringify(e.state.commandData),data);assert.equal(e.serialize(),before);}
 run(e,['90']);assert.equal(e.state.entities.length,2);assert.equal(e.canUndo,true);ok(e.undo());assert.equal(e.serialize(),before);
});
test('full ELLIPSE and late Arc refusal remain unchanged',()=>{
 const e=editor();run(e,['ELLIPSE','C','0,0','10,0']);assert.equal(e.execute('ARC').ok,false);run(e,['5']);assert.equal(arc(e).sweepParam,undefined);assert.equal(arc(e).ratio,.5);
});
test('arc creation honors locked layer and World XY construction guards',()=>{
 const e=editor();ok(e.updateLayer('0',{locked:true}));run(e,['ELLIPSE','A']);assert.equal(e.execute('0,0').ok,false);assert.equal(e.state.entities.length,1);
 const f=editor();ok(f.setUCS({origin:{x:0,y:0,z:2},xAxis:{x:1,y:0,z:0},yAxis:{x:0,y:1,z:0}}));assert.equal(f.execute('ELLIPSE').ok,false);
});
test('paper creation uses sheet millimeters, preserves peer data and analytic file exchange',()=>{
 const e=editor();ok(e.updateDrawingSettings({units:'in'}));const added=e.addLayout('Arc sheet');ok(added);ok(e.setSpace('paper',added.layoutId));const model=structuredClone(e.getModelEntities());axes(e,{a:5,b:10,c:[80,90]});run(e,['P','0','90']);const value=e.getPaperEntities(added.layoutId)[0];assert.equal(value.layoutId,added.layoutId);point(endpoint(value),[85,90]);point(endpoint(value,true),[80,100]);assert.deepEqual(e.getModelEntities(),model);
 const restored=createEditor(JSON.parse(e.serialize()));assert.deepEqual(JSON.parse(JSON.stringify(restored.getPaperEntities(added.layoutId))),JSON.parse(JSON.stringify(e.getPaperEntities(added.layoutId))));const imported=createEditor(JSON.parse(importDXF(e.exportDXF()).text));assert.equal(imported.getModelEntities().length,1);const paper=imported.state.layouts.flatMap(l=>imported.getPaperEntities(l.id));assert.equal(paper.length,1);near(paper[0].startParam,3*Math.PI/2);near(paper[0].sweepParam,Math.PI/2);
});
test('commands revisions preview and group a complete arc, while unfinished creation rolls back',()=>{
 const e=editor(),before=e.serialize(),tokens=['ELLIPSE','A','C','0,0','10,0','5','P','45','135'];
 ok(e.applyRevision({label:'Create an arc',steps:[{op:'commands',tokens}],dryRun:true}));assert.equal(e.serialize(),before);assert.equal(e.canUndo,false);ok(e.applyRevision({label:'Create an arc',steps:[{op:'commands',tokens}]}));assert.ok(arc(e));ok(e.undo());assert.equal(e.serialize(),before);
 assert.equal(e.applyRevision({label:'Unfinished arc',steps:[{op:'commands',tokens:tokens.slice(0,-1)}]}).ok,false);assert.equal(e.serialize(),before);
});
test('actual prompts supply Arc/Center and Parameter/Angle completion aliases',()=>{
 const e=editor();ok(e.execute('ELLIPSE'));assert.deepEqual(promptCompletionOptions(e.state.prompt).map(v=>v.name),['Arc','Center']);ok(e.cancel());axes(e);assert.deepEqual(promptCompletionOptions(e.state.prompt).map(v=>v.name),['Parameter']);assert.equal(commandPointSnapToken('P',{command:'ELLIPSE',prompt:e.state.prompt,pointPrompt:true}),null);ok(e.execute('P'));assert.deepEqual(promptCompletionOptions(e.state.prompt).map(v=>v.name),['Angle']);assert.equal(commandPointSnapToken('A',{command:'ELLIPSE',prompt:e.state.prompt,pointPrompt:true}),null);
});

test('exact accepted start-point rays refuse before inverse-trig roundoff while tiny distinct arcs remain valid',()=>{
 for(const a of [5,10])for(const direction of [[Math.sqrt(3)/2,.5],[-.8,.6]])for(const mode of ['angle','parameter'])for(const from of ['lastPoint','commandPoints']){
  const e=axes(editor(),{a,b:12,c:[20,60],direction});if(mode==='parameter')ok(e.execute('P'));ok(e.execute('37'));
  const before=e.serialize(),draft=JSON.stringify(e.state.commandData),p=structuredClone(from==='lastPoint'?e.state.lastPoint:e.state.commandPoints.at(-1));
  assert.equal(e.submitPoint(p).ok,false);assert.equal(e.previewCommand(p).length,0);assert.equal(e.serialize(),before);assert.equal(JSON.stringify(e.state.commandData),draft);assert.equal(e.canUndo,false);
  ok(e.execute('100'));assert.equal(arc(e).id,'e1');
 }
 const e=axes(editor());ok(e.execute('0'));ok(e.submitPoint({x:10,y:1e-12}));assert.ok(arc(e).sweepParam>0&&arc(e).sweepParam<1e-10);
 const f=axes(editor());run(f,['0','0.000000000001deg']);assert.ok(arc(f).sweepParam>0&&arc(f).sweepParam<1e-10);
});

test('the exact same positive endpoint ray is refused; the opposite ray remains a valid half ellipse',()=>{
 for(const factor of [2,4,.5]){
  const e=editor();run(e,['ELLIPSE','A','C','0,0','-4,-7','2','P','37']);const start=structuredClone(e.state.lastPoint),before=e.serialize(),draft=JSON.stringify(e.state.commandData),same={x:start.x*factor,y:start.y*factor};
  assert.equal(e.previewCommand(same).length,0);assert.equal(e.submitPoint(same).ok,false);assert.equal(e.serialize(),before);assert.equal(JSON.stringify(e.state.commandData),draft);assert.equal(e.canUndo,false);
  ok(e.submitPoint({x:-start.x,y:-start.y}));near(arc(e).sweepParam,Math.PI);assert.equal(arc(e).id,'e1');
 }
});
test('far-from-origin start point that rounds onto the center does not block a coordinate end',()=>{
 const center={x:1e20,y:1e20},axisEnd={x:1e20+16384,y:1e20};
 for(const route of['numeric-end','coordinate-end']){
  const e=editor();run(e,['ELLIPSE','A','C']);ok(e.submitPoint(center));ok(e.submitPoint(axisEnd));run(e,['10','P','90']);
  assert.deepEqual(e.state.commandData.ellipseStartPoint,center);const before=e.serialize();
  assert.equal((route==='numeric-end'?e.previewScalar(0):e.previewCommand(axisEnd)).length,1);assert.equal(e.serialize(),before);
  ok(route==='numeric-end'?e.execute('0'):e.submitPoint(axisEnd));near(arc(e).sweepParam,3*Math.PI/2);
 }
 const e=editor();run(e,['ELLIPSE','A','C']);ok(e.submitPoint(center));ok(e.submitPoint(axisEnd));run(e,['10','P','90']);
 const before=e.serialize();assert.equal(e.submitPoint({x:1e20,y:1e20+65536}).ok,false);assert.equal(e.serialize(),before);
});
