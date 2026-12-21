import {test} from 'node:test';
import assert from 'node:assert/strict';
import {importDXF,readDXF} from '../dwg-import.mjs';
import {createEditor} from '../core.mjs';
import {buildPlotHTML} from '../plot-document.mjs';
import {paperHatchDrawing,hatchRecord,paperBlock,paperInsert,layoutRecord,record} from './paper-circular-hatch-fixture.mjs';
import {circleBoundary} from './hatch-circle-reference-fixture.mjs';
const load=source=>{const r=importDXF(source);return {...r,document:JSON.parse(r.text)};};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} differs from ${b}`);
const point=(p,x,y)=>{near(p.x,x);near(p.y,y);};
const circle=(entity,x,y,r)=>{
 assert.equal(entity.type,'HATCH');assert.equal(entity.pattern,'solid');assert.equal(entity.boundary.type,'CIRCLE');
 point(entity.boundary.center,x,y);near(entity.boundary.radius,r);
};

test('paper circular SOLID hatches retain one owner, analytic radius and sheet units through editing and exchange',()=>{
 const imported=load(paperHatchDrawing());
 assert.equal(imported.document.entities.filter(e=>e.type==='HATCH').length,1,'paper owner-only hatch must not duplicate into Model');
 assert.equal(imported.report.unsupportedEntities,0);
 const editor=createEditor(imported.document);
 const inch=editor.state.layouts.find(sheet=>sheet.name==='Inch Sheet');
 const mm=editor.state.layouts.find(sheet=>sheet.name==='MM Sheet');
 assert.equal(editor.state.activeLayoutId,mm.id);
 const model=structuredClone(editor.state.entities.filter(e=>!e.layoutId));
 circle(model.find(e=>e.type==='HATCH'),12.5,-7.25,5);
 const fill=editor.getPaperEntities(inch.id).find(e=>e.type==='HATCH');
 const peer=structuredClone(editor.getPaperEntities(mm.id));
 circle(fill,50.8,76.2,12.7);circle(peer.find(e=>e.type==='HATCH'),120,95,8);
 assert.equal(editor.setSpace('paper',inch.id).ok,true);
 assert.equal(editor.select([fill.id]).ok,true);
 const before=editor.serialize();
 for(const token of ['MOVE','0,0','10,-15'])assert.equal(editor.execute(token).ok,true);
 circle(editor.getPaperEntities(inch.id)[0],60.8,61.2,12.7);
 const after=editor.serialize();
 assert.equal(editor.undo().ok,true);assert.equal(editor.serialize(),before);
 assert.equal(editor.redo().ok,true);assert.equal(editor.serialize(),after);
 assert.deepEqual(editor.getPaperEntities(mm.id),peer);
 assert.deepEqual(editor.state.entities.filter(e=>!e.layoutId),model);
 const reopened=createEditor(JSON.parse(editor.serialize()));
 circle(reopened.getPaperEntities(inch.id)[0],60.8,61.2,12.7);
 const dxf=reopened.exportDXF();
 const records=readDXF(dxf).records;
 const value=(row,code)=>row.groups.find(([key])=>key===code)?.[1];
 const fills=records.filter(row=>row.type==='HATCH');
 assert.equal(fills.length,3);
 const output=fills.find(row=>value(row,410)==='Inch Sheet');assert.ok(output);
 const start=output.groups.findIndex(([code])=>code===92);
 const end=output.groups.findIndex(([code],i)=>i>start&&code===97);
 const edge={groups:output.groups.slice(start,end+1)};
 near(Number(value(edge,10)),60.8);near(Number(value(edge,20)),61.2);near(Number(value(edge,40)),12.7);
 assert.equal(value(output,67),'1');assert.equal(value(edge,72),'2');assert.equal(value(edge,50),'0');assert.equal(value(edge,51),'360');
 const roundTrip=load(dxf);assert.equal(roundTrip.report.unsupportedEntities,0);
 circle(roundTrip.document.layouts.find(sheet=>sheet.name==='Inch Sheet').entities[0],60.8,61.2,12.7);
 assert.equal(roundTrip.document.entities.filter(e=>e.type==='HATCH').length,1);
 const {previewSVG}=buildPlotHTML([{title:'Synthetic circular paper fill',text:reopened.serialize()}],{options:{space:'layout',layoutId:inch.id}});
 const group=previewSVG.match(new RegExp('data-entity="'+fill.id+'">([^]*?)</g>'))?.[1];
 assert.ok(group);assert.doesNotMatch(group,/fill="none"/);assert.match(group,/<(?:circle|path)\b/);
 assert.ok(!previewSVG.includes('data-entity="'+peer.find(e=>e.type==='HATCH').id+'"'));
});

function rejectedPaper(entities,options={}){
 const result=load(paperHatchDrawing({entities,...options}));
 const models=result.document.entities.filter(e=>e.type==='HATCH');
 assert.equal(models.length,1,'only the independent model control remains');
 circle(models[0],12.5,-7.25,5);
 assert.deepEqual(result.document.entities.find(e=>e.type==='LINE').start,{x:-20,y:15});
 assert.equal(result.document.layouts.flatMap(sheet=>sheet.entities).filter(e=>e.type==='HATCH').length,0);
 assert.equal(result.report.unsupportedByType.HATCH,1);
 return result;
}
const claims=[330,'31',67,1,410,'MM Sheet'];
for(const [name,metadata] of [
 ['missing owner',[67,1,410,'MM Sheet']],
 ['unknown owner',[330,'99',67,1,410,'MM Sheet']],
 ['contradictory sheet',[330,'30',67,1,410,'MM Sheet']],
 ['contradictory model flag',[330,'31',67,0,410,'MM Sheet']],
 ['duplicate owner',[330,'31',330,'31',67,1,410,'MM Sheet']],
 ['duplicate sheet',[330,'31',67,1,410,'MM Sheet',410,'MM Sheet']],
 ['duplicate paper flag',[330,'31',67,1,67,1,410,'MM Sheet']],
])test('circular paper HATCH refuses '+name+' without model duplication',()=>{
 rejectedPaper(hatchRecord({claims:metadata}));
});

test('shared paper owners cannot assign a circular HATCH to either sheet',()=>{
 rejectedPaper(hatchRecord({claims}),{layouts:[...layoutRecord('MM Sheet','31',1),...layoutRecord('Other','31',2)]});
});

test('a verified inactive paper container keeps its circular fill off Model and the other sheet',()=>{
 const fill=hatchRecord({claims:[330,'30'],boundary:circleBoundary({x:2,y:3,radius:.5})});
 const result=load(paperHatchDrawing({entities:[],blocks:paperBlock('*Paper_Space0','30',fill)}));
 assert.equal(result.report.unsupportedEntities,0);
 assert.equal(result.document.entities.filter(e=>e.type==='HATCH').length,1);
 const [sheet]=result.document.layouts;assert.equal(sheet.name,'Inch Sheet');
 assert.equal(sheet.entities.length,1);circle(sheet.entities[0],50.8,76.2,12.7);
});

for(const [name,blockName,owner,options] of [
 ['named container','OrdinaryBlock','31',{}],
 ['mismatched reserved name','*Paper_Space9','31',{}],
 ['mismatched container owner','*Paper_Space0','30',{}],
 ['mismatched end owner','*Paper_Space','31',{endOwner:'30'}],
 ['incomplete container','*Paper_Space','31',{complete:false}],
])test('circular paper HATCH refuses '+name,()=>{
 rejectedPaper([],{blocks:paperBlock(blockName,owner,hatchRecord({claims}),options)});
});

test('duplicate paper BLOCK_RECORD ownership cannot validate a circular container',()=>{
 rejectedPaper([],{blocks:paperBlock('*Paper_Space','31',hatchRecord({claims})),
  extraTables:record('BLOCK_RECORD',[5,'31'],[2,'*Paper_Space9'])});
});

test('a child without its own owner is refused even inside a verified paper container',()=>{
 rejectedPaper([],{blocks:paperBlock('*Paper_Space','31',hatchRecord())});
});

test('paper INSERT does not expand a circular hatch into an implicitly supported fill',()=>{
 const block=paperBlock('CircleBlock','50',hatchRecord());
 rejectedPaper(paperInsert('CircleBlock'),{blocks:block});
});

test('nested paper INSERT keeps the circular fill unsupported',()=>{
 const blocks=[...paperBlock('Outer','50',paperInsert('Inner',[])),...paperBlock('Inner','51',hatchRecord())];
 rejectedPaper(paperInsert('Outer'),{blocks});
});

test('a paper-claimed hatch inside a named model block cannot reappear in Model',()=>{
 const blocks=paperBlock('CircleBlock','50',hatchRecord({claims}));
 rejectedPaper(paperInsert('CircleBlock',[]),{blocks});
});

test('valid ordinary model block circle hatches remain supported with paper layout metadata present',()=>{
 const blocks=paperBlock('CircleBlock','50',hatchRecord());
 const result=load(paperHatchDrawing({entities:paperInsert('CircleBlock',[]),blocks}));
 assert.equal(result.report.unsupportedEntities,0);
 const fills=result.document.entities.filter(e=>e.type==='HATCH');
 assert.equal(fills.length,2);circle(fills[1],32.5,22.75,5);
 assert.equal(result.document.layouts.length,0);
});

for(const [name,options] of [
 ['partial circle',{boundary:circleBoundary({end:180})}],
 ['clockwise circle',{boundary:circleBoundary({ccw:0})}],
 ['multiple edges',{boundary:circleBoundary({edges:2})}],
 ['multiple loops',{loops:2}],
 ['zero radius',{boundary:circleBoundary({radius:0})}],
 ['nonfinite radius',{boundary:circleBoundary({radius:'NaN'})}],
 ['tilted plane',{normal:[0,1,0]}],
 ['negative Z plane',{normal:[0,0,-1]}],
 ['elevated circle',{elevation:3}],
 ['associative fill',{associative:1}],
 ['source boundary references',{boundary:[...circleBoundary().slice(0,-2),97,1,330,'BOUNDARY']}],
 ['pattern fill',{solid:0}],
 ['gradient fill',{suffix:[450,1,451,0,460,0,461,0,452,0,462,0,453,2,463,0,63,5,421,255,463,1,63,2,421,16776960,470,'LINEAR']}],
])test('paper circle retains the existing refusal for '+name,()=>{
 rejectedPaper(hatchRecord({claims,...options}));
});

test('complete solid metadata and positive nonunit Z extrusion preserve paper circle geometry',()=>{
 const source=hatchRecord({claims,normal:[0,0,2],suffix:[450,0,451,0,460,0,461,0,452,0,462,0,453,0,470,'LINEAR']});
 const result=load(paperHatchDrawing({entities:source}));
 assert.equal(result.report.unsupportedEntities,0);
 circle(result.document.layouts[0].entities[0],12.5,-7.25,5);
});
