import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEditor} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';

const record=(type,...groups)=>[0,type,...groups.flat()];
const load=source=>{const result=importDXF(source);return {...result,document:JSON.parse(result.text)};};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} differs from ${b}`);
const pointNear=(actual,expected)=>{near(actual.x,expected.x);near(actual.y,expected.y);};

function paperArcs(){
 const layout=(name,owner,order,units)=>record('LAYOUT',[100,'AcDbPlotSettings'],[44,350],[45,297],
  [72,units],[100,'AcDbLayout'],[1,name],[71,order],[330,owner]);
 const arc=(owner,name,x,y)=>record('ELLIPSE',[330,owner],[67,1],[410,name],
  [10,x],[20,y],[11,3],[21,4],[40,.5],[41,3*Math.PI/2],[42,Math.PI/2]);
 return [0,'SECTION',2,'HEADER',9,'$TILEMODE',70,0,9,'$INSUNITS',70,4,0,'ENDSEC',
  0,'SECTION',2,'ENTITIES',
  ...record('LINE',[10,1],[20,2],[11,11],[21,2]),
  ...arc('30','Inch Source',5,5),...arc('31','MM Target',40,60),0,'ENDSEC',
  0,'SECTION',2,'OBJECTS',...layout('Inch Source','30',1,0),...layout('MM Target','31',2,1),
  0,'ENDSEC',0,'EOF',''].join('\n');
}

test('paper elliptical arc clipboard preserves analytic geometry, target sheet and grouped undo',()=>{
 const imported=load(paperArcs());
 assert.equal(imported.report.unsupportedEntities,0);
 const editor=createEditor(imported.document);
 const sourceSheet=editor.state.layouts.find(sheet=>sheet.name==='Inch Source');
 const targetSheet=editor.state.layouts.find(sheet=>sheet.name==='MM Target');
 const original=structuredClone(editor.getPaperEntities(sourceSheet.id)[0]);
 const originalTarget=structuredClone(editor.getPaperEntities(targetSheet.id)[0]);
 const model=structuredClone(editor.state.entities.filter(entity=>!entity.layoutId));
 pointNear(original.center,{x:127,y:127});pointNear(original.major,{x:76.2,y:101.6});
 assert.equal(editor.setSpace('paper',sourceSheet.id).ok,true);
 assert.equal(editor.select([original.id]).ok,true);
 assert.equal(editor.execute('COPYBASE').ok,true);
 assert.equal(editor.execute('100,100').ok,true);
 const clipboard=editor.getClipboard();
 assert.equal(clipboard.entities[0].layoutId,undefined);
 assert.equal(editor.setSpace('paper',targetSheet.id).ok,true);
 const before=editor.serialize();
 assert.equal(editor.execute('PASTECLIP').ok,true);
 const [preview]=editor.previewCommand({x:150,y:125});
 assert.ok(preview,'supported paper elliptical arc has a placement preview');
 pointNear(preview.center,{x:177,y:152});
 assert.equal(editor.serialize(),before,'preview must not change document data');
 const pasted=editor.execute('150,125');
 assert.equal(pasted.ok,true,pasted.message);
 const copy=editor.getPaperEntities(targetSheet.id).find(entity=>entity.id!==originalTarget.id);
 assert.ok(copy);assert.notEqual(copy.id,original.id);assert.equal(copy.layoutId,targetSheet.id);
 pointNear(copy.center,{x:177,y:152});pointNear(copy.major,original.major);
 assert.equal(copy.ratio,original.ratio);assert.equal(copy.startParam,original.startParam);
 assert.equal(copy.sweepParam,original.sweepParam);
 assert.deepEqual(editor.getPaperEntities(sourceSheet.id),[original]);
 assert.deepEqual(editor.state.entities.filter(entity=>!entity.layoutId),model);
 const after=editor.serialize();
 assert.equal(editor.undo().ok,true);assert.equal(editor.serialize(),before);
 assert.equal(editor.redo().ok,true);assert.equal(editor.serialize(),after);
 const reopened=createEditor(JSON.parse(editor.serialize()));
 const restored=reopened.getPaperEntities(targetSheet.id).find(entity=>entity.id===copy.id);
 assert.deepEqual(restored,copy);
 const dxf=reopened.exportDXF();
 const value=(row,code)=>row.groups.find(group=>group[0]===code)?.[1];
 const outputs=readDXF(dxf).records.filter(row=>row.type==='ELLIPSE');
 const targetOutputs=outputs.filter(row=>value(row,410)==='MM Target');
 assert.equal(targetOutputs.length,2);
 const output=targetOutputs.find(row=>Math.abs(Number(value(row,10))-177)<1e-9);
 assert.ok(output);assert.equal(value(output,67),'1');
 near(Number(value(output,11)),76.2);near(Number(value(output,21)),101.6);
 near(Number(value(output,40)),original.ratio);
 near(Number(value(output,41)),original.startParam);
 near(Number(value(output,42)),(original.startParam+original.sweepParam)%(2*Math.PI));
 const targetLayout=readDXF(dxf).records.find(row=>{
  if(row.type!=='LAYOUT')return false;
  const index=row.groups.findIndex(([code,name])=>code===100&&name==='AcDbLayout');
  return row.groups.slice(index+1).find(([code])=>code===1)?.[1]==='MM Target';
 });
 assert.equal(value(output,330),targetLayout.groups.filter(([code])=>code===330).at(-1)[1]);
 const roundTrip=load(dxf);
 assert.equal(roundTrip.report.unsupportedEntities,0);
 const roundTripTarget=roundTrip.document.layouts.find(sheet=>sheet.name==='MM Target');
 assert.equal(roundTripTarget.entities.length,2);
 pointNear(roundTripTarget.entities.find(entity=>Math.abs(entity.center.x-177)<1e-9).center,{x:177,y:152});
 const {previewSVG}=buildPlotHTML([{title:'Synthetic paper clipboard',text:reopened.serialize()}],
  {options:{space:'layout',layoutId:targetSheet.id}});
 const group=previewSVG.match(new RegExp('data-entity="'+copy.id+'">([^]*?)</g>'))?.[1];
 assert.match(group,/^<path d="M[^\"]+ A[^\"Z]+" fill="none"/);
 assert.ok(!previewSVG.includes('data-entity="'+original.id+'"'));
});

function copiedArc(){
 const editor=createEditor(load(paperArcs()).document);
 const sheet=editor.state.layouts.find(row=>row.name==='Inch Source');
 assert.equal(editor.setSpace('paper',sheet.id).ok,true);
 const [arc]=editor.getPaperEntities(sheet.id);
 assert.equal(editor.select([arc.id]).ok,true);
 assert.equal(editor.copySelection({x:100,y:100}).ok,true);
 return editor.getClipboard();
}

function destination(){
 const editor=createEditor();
 const first=editor.addLayout('First target').layoutId;
 const second=editor.addLayout('Second target').layoutId;
 assert.equal(editor.setSpace('paper',first).ok,true);
 assert.equal(editor.setClipboard(copiedArc()).ok,true);
 return {editor,first,second};
}

test('paper arc clipboard is reusable across documents, sheets and model space without leaking ownership',()=>{
 const {editor,first,second}=destination();
 const clipboard=editor.getClipboard();
 for(const token of ['PASTECLIP','0,0'])assert.equal(editor.execute(token).ok,true);
 const [paper]=editor.getPaperEntities(first);
 pointNear(paper.center,{x:27,y:27});assert.equal(paper.layoutId,first);
 assert.equal(editor.setSpace('model',null).ok,true);
 for(const token of ['PASTECLIP','50,50'])assert.equal(editor.execute(token).ok,true);
 const [model]=editor.state.entities.filter(entity=>!entity.layoutId);
 pointNear(model.center,{x:77,y:77});assert.equal(model.layoutId,undefined);
 assert.equal(editor.setSpace('paper',second).ok,true);
 for(const token of ['PASTECLIP','100,100'])assert.equal(editor.execute(token).ok,true);
 const [other]=editor.getPaperEntities(second);
 pointNear(other.center,{x:127,y:127});assert.equal(other.layoutId,second);
 assert.equal(new Set([paper.id,model.id,other.id]).size,3);
 assert.deepEqual(editor.getClipboard(),clipboard,'pasting never translates the stored clipboard');
 assert.equal(load(editor.exportDXF()).report.unsupportedEntities,0);
});

for(const patch of [{locked:true},{visible:false}])test('paper arc paste refuses unavailable destination layer '+JSON.stringify(patch),()=>{
 const {editor,first}=destination();
 assert.equal(editor.updateLayer('0',patch).ok,true);
 const before=editor.serialize();
 assert.equal(editor.execute('PASTECLIP').ok,true);
 const rejected=editor.execute('20,30');
 assert.equal(rejected.ok,false);assert.match(rejected.message,/visible.*unlocked/);
 assert.equal(editor.serialize(),before);
 assert.equal(editor.getPaperEntities(first).length,0);
 editor.cancel();assert.equal(editor.serialize(),before);
});

test('paper arc paste imports its style resources and rolls them back with the geometry',()=>{
 const {editor,first}=destination();
 const payload=copiedArc();
 payload.entities[0].layer='Ink';payload.entities[0].linetype='continuous';payload.entities[0].dxfLinetype='LOCAL_TRACE';
 payload.layers=[{name:'Ink',color:'#204080',dxfLinetype:'LOCAL_TRACE'}];
 payload.dxfLinetypes=[{name:'LOCAL_TRACE',description:'Synthetic trace',length:9,elements:[3,-6]}];
 assert.equal(editor.setClipboard(payload).ok,true);
 const before=editor.serialize();
 for(const token of ['PASTECLIP','0,0'])assert.equal(editor.execute(token).ok,true);
 const [arc]=editor.getPaperEntities(first);
 assert.equal(arc.layer,'Ink');assert.equal(arc.dxfLinetype,'LOCAL_TRACE');
 assert.equal(editor.state.layers.find(layer=>layer.name==='Ink').color,'#204080');
 assert.deepEqual(editor.state.dxfLinetypes,payload.dxfLinetypes);
 const after=editor.serialize();
 assert.equal(editor.undo().ok,true);assert.equal(editor.serialize(),before);
 assert.equal(editor.redo().ok,true);assert.equal(editor.serialize(),after);
});

test('paper arc paste refuses conflicting resources before adding layers or geometry',()=>{
 const editor=createEditor({dxfLinetypes:[{name:'LOCAL_TRACE',length:8,elements:[2,-6]}]});
 const sheet=editor.addLayout('Target').layoutId;
 assert.equal(editor.setSpace('paper',sheet).ok,true);
 const payload=copiedArc();
 payload.entities[0].layer='NewInk';payload.entities[0].linetype='continuous';payload.entities[0].dxfLinetype='LOCAL_TRACE';
 payload.layers=[{name:'NewInk',color:'#204080'}];
 payload.dxfLinetypes=[{name:'LOCAL_TRACE',description:'Synthetic trace',length:9,elements:[3,-6]}];
 assert.equal(editor.setClipboard(payload).ok,true);
 const before=editor.serialize();
 assert.equal(editor.execute('PASTECLIP').ok,true);
 const rejected=editor.execute('20,30');
 assert.equal(rejected.ok,false);assert.match(rejected.message,/conflicts/);
 assert.equal(editor.serialize(),before);
 assert.equal(editor.state.layers.some(row=>row.name==='NewInk'),false);
});

test('paper arc clipboard keeps invalid geometry, source ownership and block members rejected atomically',()=>{
 const {editor}=destination(),clipboard=editor.getClipboard(),before=editor.serialize();
 for(const patch of [{sweepParam:0},{ratio:0},{center:{x:Infinity,y:1}},{layoutId:'foreign-source-sheet'}]){
  const malformed=structuredClone(clipboard);Object.assign(malformed.entities[0],patch);
  assert.equal(editor.setClipboard(malformed).ok,false);
  assert.deepEqual(editor.getClipboard(),clipboard);assert.equal(editor.serialize(),before);
 }
 const block={name:'ArcBlock',base:{x:0,y:0},entities:clipboard.entities};
 const malformed={...clipboard,entities:[{type:'INSERT',blockName:'ArcBlock',layer:'0',position:{x:0,y:0},scale:1,rotation:0}],blocks:[block]};
 assert.equal(editor.setClipboard(malformed).ok,false);
 assert.deepEqual(editor.getClipboard(),clipboard);assert.equal(editor.serialize(),before);
 assert.equal(editor.execute('PASTECLIP').ok,true);
 assert.deepEqual(editor.previewCommand({x:Infinity,y:0}),[]);
 assert.equal(editor.execute('Infinity,0').ok,false);
 assert.equal(editor.serialize(),before);
});

test('mixed line and elliptical arc clipboard selection is one paper-space undo group',()=>{
 const {editor,first}=destination(),payload=copiedArc();
 payload.entities.push({type:'LINE',layer:'0',start:{x:100,y:100},end:{x:110,y:100}});
 assert.equal(editor.setClipboard(payload).ok,true);
 const before=editor.serialize();
 for(const token of ['PASTECLIP','50,70'])assert.equal(editor.execute(token).ok,true);
 const entities=editor.getPaperEntities(first);
 assert.deepEqual(entities.map(entity=>entity.type),['ELLIPSE','LINE']);
 assert.ok(entities.every(entity=>entity.layoutId===first));
 pointNear(entities[0].center,{x:77,y:97});
 assert.deepEqual(entities[1].start,{x:50,y:70});assert.deepEqual(entities[1].end,{x:60,y:70});
 const after=editor.serialize();
 assert.equal(editor.undo().ok,true);assert.equal(editor.serialize(),before);
 assert.equal(editor.redo().ok,true);assert.equal(editor.serialize(),after);
});
