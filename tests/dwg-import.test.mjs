import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {importDXF,decodeCADText,readDWGMetadata,readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';
import {createEditor,expandedInsertEntities,formatDimension,spatialCurvePoint,spatialCurveBounds,pointInViewport,vertexAlignedPolylinePaths,modelUnitMillimeters,entityDisplayPrimitives,sampleCurve,mirrorEntity} from '../core.mjs';
const record=(type,...groups)=>[0,type,...groups.flat()];
const file=(entities,tables=[],blocks=[],ending='\n')=>[0,'SECTION',2,'TABLES',...tables,0,'ENDSEC',0,'SECTION',2,'BLOCKS',...blocks,0,'ENDSEC',0,'SECTION',2,'ENTITIES',...entities,0,'ENDSEC',0,'EOF'].join(ending)+ending;
const load=source=>{const r=importDXF(source);return{...r,document:JSON.parse(r.text)};};
const line=(a,b,layer='0')=>record('LINE',[8,layer],[10,a[0]],[20,a[1]],[30,a[2]??0],[11,b[0]],[21,b[1]],[31,b[2]??0]);

const paperSheet = 'Synthetic view sheet';
const paperOwner = '30';
function paperDrawing(entities) {
 const layout = record('LAYOUT',[100,'AcDbPlotSettings'],[44,297],[45,210],[72,1],
  [100,'AcDbLayout'],[1,paperSheet],[71,1],[330,paperOwner]);
 return [0,'SECTION',2,'HEADER',9,'$INSUNITS',70,4,0,'ENDSEC',
  0,'SECTION',2,'ENTITIES',...entities,0,'ENDSEC',
  0,'SECTION',2,'OBJECTS',...layout,0,'ENDSEC',0,'EOF',''].join('\n');
}

function paperViewport(id,{status,direction=[0,0,1]}={}) {
 return record('VIEWPORT',[5,String(40+id)],[330,paperOwner],[67,1],[410,paperSheet],
  [10,110],[20,85],[30,0],[40,120],[41,60],...(status===undefined?[]:[[68,status]]),[69,id],
  [12,600],[22,400],[16,direction[0]],[26,direction[1]],[36,direction[2]],[17,100],[27,200],[37,5],
  [45,1200],[51,0],[90,16384]);
}

test('direct DXF honors explicit Model and paper selection without changing tab order', () => {
 const sheets=[{name:'First sheet',owner:'30'},{name:'Designated sheet',owner:'31'}];
 const drawing=({tileModes=[0],blockNames=['*Paper_Space0','*Paper_Space'],withSecond=true,withModel=true}={})=>{
  const header=tileModes.flatMap(mode=>[9,'$TILEMODE',70,mode]);
  const tables=sheets.flatMap(({owner},index)=>record('BLOCK_RECORD',[5,owner],[2,blockNames[index]]));
  const entities=[...(withModel?line([0,0],[20,10]):[]),...sheets.slice(0,withSecond?2:1).flatMap(({name,owner})=>
   record('LINE',[330,owner],[67,1],[410,name],[10,10],[20,20],[11,35],[21,20]))];
  const layouts=sheets.flatMap(({name,owner},index)=>record('LAYOUT',[100,'AcDbPlotSettings'],
   [44,297],[45,210],[72,1],[100,'AcDbLayout'],[1,name],[71,index+1],[330,owner]));
  return [0,'SECTION',2,'HEADER',...header,0,'ENDSEC',0,'SECTION',2,'TABLES',...tables,0,'ENDSEC',
   0,'SECTION',2,'ENTITIES',...entities,0,'ENDSEC',0,'SECTION',2,'OBJECTS',...layouts,
   0,'ENDSEC',0,'EOF',''].join('\n');
 };
 const active=document=>document.layouts.find(layout=>layout.id===document.activeLayoutId)?.name;
 const {document,report}=load(drawing());
 assert.equal(document.activeSpace,'paper');
 assert.equal(active(document),'Designated sheet');
 assert.deepEqual(document.layouts.map(layout=>layout.name),['First sheet','Designated sheet']);
 assert.equal(report.modelSourceEntities,1);
 assert.deepEqual(report.paperLayouts.map(layout=>layout.entities),[1,1]);
 const global=load(drawing({tileModes:[1]}));
 assert.equal(global.document.activeSpace,'model');
 assert.equal(global.document.activeLayoutId??null,null);
 assert.deepEqual(global.document.layouts,document.layouts);
 assert.deepEqual(global.document.entities,document.entities);
 assert.deepEqual(global.report,report);
 for(const options of [
  {tileModes:[]},{tileModes:[1,0]},{tileModes:[0,1]},{tileModes:['1.0']},
  {tileModes:[1],withModel:false},
  {blockNames:['*Paper_Space0','*Paper_Space1']},
  {blockNames:['*Paper_Space','*Paper_Space']},
  {withSecond:false},
 ]){
  assert.equal(active(load(drawing(options)).document),'First sheet',JSON.stringify(options));
 }
});

test('DXF export writes the selected paper layout as the active sheet without moving its tab', () => {
 const editor=createEditor({settings:{units:'mm'},entities:[{id:'model-line',type:'LINE',layer:'0',
  start:{x:0,y:0},end:{x:30,y:20}}]});
 const [first,second]=['Sheet A','Sheet B'].map(name=>{
  const sheet=editor.addLayout(name);
  assert.equal(sheet.ok,true);
  assert.equal(editor.setSpace('paper',sheet.layoutId).ok,true);
  for(const token of ['LINE','10,20','35,20',''])assert.equal(editor.execute(token).ok,true,token);
  const viewport=editor.addViewport(sheet.layoutId,{x:50,y:55,width:120,height:60},
   {modelCenter:{x:name==='Sheet A'?200:600,y:400,z:0},scaleDenominator:20,locked:name==='Sheet A'});
  assert.equal(viewport.ok,true);
  return {layoutId:sheet.layoutId,viewportId:viewport.viewportId};
 });
 const native=editor.serialize();
 const saved=createEditor();
 assert.equal(saved.importJSON(native).ok,true);
 const exported=saved.exportDXF();
 const {header,records}=readDXF(exported);
 assert.equal(Number(header.$TILEMODE[0][1]),0);
 const value=(record,code)=>record.groups.find(pair=>pair[0]===code)?.[1];
 const block=records.find(record=>record.type==='BLOCK_RECORD'&&value(record,2)==='*Paper_Space');
 const active=records.find(record=>record.type==='LAYOUT'&&value(record,5)===value(block,340));
 assert.ok(active.groups.some(([code,text])=>code===1&&text==='Sheet B'));
 const imported=load(exported).document;
 assert.deepEqual(imported.layouts.map(layout=>layout.name),['Sheet A','Sheet B']);
 assert.equal(imported.activeLayoutId,imported.layouts[1].id);
 assert.deepEqual(imported.layouts.map(layout=>[layout.entities.length,layout.viewports[0].locked]),[[1,true],[1,false]]);
 assert.equal(imported.entities.length,1);
 assert.equal(imported.entities[0].type,'LINE');
 assert.equal(saved.setSpace('model',null).ok,true);
 const globalModel=saved.exportDXF();
 assert.equal(Number(readDXF(globalModel).header.$TILEMODE[0][1]),1);
 assert.notEqual(first.layoutId,second.layoutId);
});

test('DXF export retains the selected model viewport and its owning paper layout', () => {
 const editor=createEditor({settings:{units:'mm'},entities:[{id:'model-line',type:'LINE',layer:'0',
  start:{x:-15,y:20},end:{x:40,y:95}}]});
 const first=editor.addLayout('Sheet A');
 const second=editor.addLayout('Sheet B');
 assert.ok(first.ok&&second.ok);
 const centers=[{x:200,y:400,z:0},{x:600,y:550,z:0}];
 for(const [index,center] of centers.entries()){
  const result=editor.addViewport(second.layoutId,{x:20+index*120,y:45,width:100,height:60},
   {modelCenter:center,scaleDenominator:20,locked:index===0});
  assert.equal(result.ok,true);
 }
 for(const [index,layout] of [first,second].entries()){
  assert.equal(editor.setSpace('paper',layout.layoutId).ok,true);
  for(const token of ['LINE',`${10+index},20`,'35,20',''])assert.equal(editor.execute(token).ok,true,token);
 }
 const selected=editor.state.layouts[1].viewports[1];
 assert.equal(editor.setSpace('model',second.layoutId,selected.id).ok,true);
 const saved=createEditor();
 assert.equal(saved.importJSON(editor.serialize()).ok,true);
 const exported=saved.exportDXF();
 const {header,records}=readDXF(exported);
 assert.deepEqual(header.$TILEMODE,[[70,'0']]);

 const value=(record,code)=>record.groups.find(pair=>pair[0]===code)?.[1];
 const blocks=records.filter(record=>record.type==='BLOCK_RECORD');
 const activeBlock=blocks.find(record=>value(record,2)==='*Paper_Space');
 const owner=value(activeBlock,5);
 const activeLayout=records.find(record=>record.type==='LAYOUT'&&value(record,5)===value(activeBlock,340));
 const layoutGroups=activeLayout.groups.slice(activeLayout.groups.findIndex(
  ([code,name])=>code===100&&name==='AcDbLayout')+1);
 assert.deepEqual(layoutGroups.filter(([code])=>[1,71,330].includes(code)),[[1,'Sheet B'],[71,'2'],[330,owner]]);
 const viewports=records.filter(record=>record.type==='VIEWPORT'&&value(record,330)===owner);
 assert.ok(viewports.every(record=>record.section==='ENTITIES'));
 assert.deepEqual(viewports.map(record=>value(record,69)),['1','2','3']);
 assert.deepEqual(viewports.map(record=>value(record,68)),['3','2','1']);
 assert.deepEqual(layoutGroups.filter(([code])=>code===331),[[331,value(viewports[2],5)]]);
 const modelOwner=value(blocks.find(record=>value(record,2)==='*Model_Space'),5);
 const inactiveOwner=value(blocks.find(record=>value(record,2)==='*Paper_Space0'),5);
 assert.deepEqual(records.filter(record=>record.type==='LINE').map(record=>[record.section,value(record,330)]),
  [['BLOCKS',inactiveOwner],['ENTITIES',modelOwner],['ENTITIES',owner]]);

 const {document}=load(exported);
 assert.equal(document.activeSpace,'model');
 assert.deepEqual(document.layouts.map(layout=>layout.name),['Sheet A','Sheet B']);
 assert.equal(document.activeLayoutId,document.layouts[1].id);
 assert.equal(document.activeViewportId,document.layouts[1].viewports[1].id);
 assert.deepEqual(document.layouts[1].viewports.map(viewport=>viewport.modelCenter),centers);
 assert.deepEqual(document.layouts[1].viewports.map(viewport=>viewport.locked),[true,false]);
 assert.deepEqual(document.layouts.map(layout=>layout.entities[0].start.x),[10,11]);
 assert.deepEqual(document.entities.map(entity=>[entity.start.x,entity.start.y,entity.end.x,entity.end.y]),
  [[-15,20,40,95]]);
});

test('repeated DXF export reuses only an equivalent unreferenced nonplot clip layer', () => {
 const prefix='LinecraftViewportClipNoPlot';
 const helper=prefix+'1';
 const points=[{x:10,y:15},{x:90,y:15},{x:90,y:75},{x:30,y:75}];
 const scenario=({name=helper,plot=false,reference=false,linetype='continuous'}={})=>{
  const editor=createEditor({settings:{units:'mm'},layers:[{name:'0',color:'#e5e7eb'},
   {name,color:'#E5E7EB',colorSource:'true-color',plot,linetype}],
   entities:[{id:'model-line',type:'LINE',layer:'0',start:{x:10,y:20},end:{x:30,y:45}}]});
  const layout=editor.addLayout('Clipped sheet');
  assert.equal(layout.ok,true);
  assert.equal(editor.setSpace('paper',layout.layoutId).ok,true);
  if(reference){
   assert.equal(editor.setCurrentLayer(name).ok,true);
   for(const token of ['LINE','20,30','80,30',''])assert.equal(editor.execute(token).ok,true,token);
   assert.equal(editor.setCurrentLayer('0').ok,true);
  }
  const viewport=editor.addViewport(layout.layoutId,{x:10,y:15,width:80,height:60},
   {boundary:points,modelCenter:{x:50,y:75,z:0},scaleDenominator:20});
  assert.equal(viewport.ok,true);
  assert.equal(editor.setSpace('model',layout.layoutId,viewport.viewportId).ok,true);
  return editor;
 };
 const value=(record,code)=>record.groups.find(pair=>pair[0]===code)?.[1];
 for(const [options,selectedLayer,expectedNames] of [
  [{},helper,[helper]],
  [{plot:true},prefix+'2',[helper,prefix+'2']],
  [{reference:true},prefix+'2',[helper,prefix+'2']],
  [{linetype:'dashed'},prefix+'2',[helper,prefix+'2']],
  [{name:helper.toLowerCase()},prefix+'2',[helper.toLowerCase(),prefix+'2']],
 ]){
  let editor=scenario(options);
  let settledLayers;
  for(let round=0;round<3;round++){
   const before=editor.serialize();
   const text=editor.exportDXF();
   assert.equal(editor.serialize(),before);
   const {records}=readDXF(text);
   const layers=records.filter(row=>row.type==='LAYER'&&value(row,2).toLowerCase().startsWith(prefix.toLowerCase()));
   assert.deepEqual(layers.map(row=>value(row,2)),expectedNames);
   if(round===0)settledLayers=layers;
   else assert.deepEqual(layers,settledLayers);
   const clip=records.find(row=>row.type==='LWPOLYLINE');
   assert.equal(value(clip,8),selectedLayer);
   assert.equal(value(layers.find(row=>value(row,2)===selectedLayer),290),'0');
   const {document}=load(text);
   editor=createEditor(document);
   assert.deepEqual(editor.getActiveViewport().boundary,points);
   assert.deepEqual(editor.getPaperEntities().map(row=>row.layer),options.reference?[helper]:[]);
  }
 }
});

test('direct DXF restores only one active model viewport owned by the selected paper layout', () => {
 const viewport=(owner,handle,status,direction=1)=>record('VIEWPORT',
  [5,handle],[330,owner],[67,1],[68,status],[69,3],[10,110],[20,85],
  [40,120],[41,60],[12,600],[22,400],[16,0],[26,0],[36,direction],[45,1200]);
 const drawing=({tileMode=0,pointers=['52'],navigationStatus=2,viewStatus=1,direction=1}={})=>{
  const tables=[...record('BLOCK_RECORD',[5,'30'],[2,'*Paper_Space0']),
   ...record('BLOCK_RECORD',[5,'31'],[2,'*Paper_Space'])];
  const layout=(name,owner,index,pointers=[])=>record('LAYOUT',[100,'AcDbPlotSettings'],
   [44,297],[45,210],[72,1],[100,'AcDbLayout'],[1,name],[71,index],[330,owner],
   ...pointers.map(handle=>[331,handle]));
  const nav=record('VIEWPORT',[5,'51'],[330,'31'],[67,1],[68,navigationStatus],[69,1]);
  const paperLine=record('LINE',[330,'31'],[67,1],[10,10],[20,20],[11,35],[21,20]);
  return [0,'SECTION',2,'HEADER',9,'$INSUNITS',70,4,9,'$TILEMODE',70,tileMode,0,'ENDSEC',
   0,'SECTION',2,'TABLES',...tables,0,'ENDSEC',0,'SECTION',2,'BLOCKS',...viewport('30','42',2),
   0,'ENDSEC',0,'SECTION',2,'ENTITIES',...line([0,0],[20,10]),...nav,
   ...viewport('31','52',viewStatus,direction),...paperLine,0,'ENDSEC',
   0,'SECTION',2,'OBJECTS',...layout('First sheet','30',1),...layout('Selected sheet','31',2,pointers),
   0,'ENDSEC',0,'EOF',''].join('\n');
 };
 const {document,report}=load(drawing());
 assert.equal(document.activeSpace,'model');
 assert.equal(document.activeLayoutId,document.layouts[1].id);
 assert.equal(document.activeViewportId,'viewport-52');
 assert.equal(report.modelSourceEntities,1);
 for(const options of [
  {pointers:['42']},{navigationStatus:1},
  {navigationStatus:1,viewStatus:2},{pointers:[]},{pointers:['52','52']},{direction:0},
 ]){
  const {document}=load(drawing(options));
  assert.equal(document.activeSpace,'paper',JSON.stringify(options));
  assert.equal(document.activeLayoutId,document.layouts[1].id);
  assert.equal(document.activeViewportId??null,null);
 }
 const global=load(drawing({tileMode:1})).document;
 assert.equal(global.activeSpace,'model');
 assert.equal(global.activeLayoutId??null,null);
 assert.equal(global.activeViewportId??null,null);
});


test('direct DXF restores an owned straight viewport clip and preserves unrelated paper geometry', () => {
 const boundary=[{x:10,y:15},{x:90,y:15},{x:90,y:75},{x:65,y:75},
  {x:65,y:45},{x:40,y:45},{x:40,y:75},{x:10,y:75}];
 const layers=[...record('LAYER',[2,'Clip helper'],[62,7],[290,0]),
  ...record('LAYER',[2,'Clip outline'],[62,7],[290,1])];
 const tables=[...layers,...record('BLOCK_RECORD',[5,'30'],[2,'*Paper_Space0']),
  ...record('BLOCK_RECORD',[5,'31'],[2,'*Paper_Space'])];
 const layout=(name,owner,order,pointer)=>record('LAYOUT',[100,'AcDbPlotSettings'],
  [44,297],[45,210],[72,1],[100,'AcDbLayout'],[1,name],[71,order],[330,owner],
  ...(pointer?[[331,pointer]]:[]));
 const paperLine=record('LINE',[330,'31'],[67,1],[410,'Clipped sheet'],[10,20],[20,30],[11,60],[21,30]);
 const clip=({owner='31',handle='52',bulge=0,vertices=boundary,layer='Clip helper',
  legacy=false,open=false,truncated=false,foreignChild=false,width=0,elevation=0,thickness,style=[]}={})=>{
  const name=owner==='31'?'Clipped sheet':'Other sheet';
  const thicknessTag=thickness===undefined?[]:[[39,thickness]];
  if(!legacy)return record('LWPOLYLINE',[5,handle],[330,owner],[67,1],[410,name],
   [8,layer],[90,vertices.length],[70,1],...style,...thicknessTag,...vertices.flatMap(({x,y},index)=>
    [[10,x],[20,y],...(index===0&&bulge?[[42,bulge]]:[])]));
  return [...record('POLYLINE',[5,handle],[330,owner],[67,1],[410,name],
   [8,layer],[70,open?0:1],[10,0],[20,0],[30,elevation],...style,...thicknessTag),
   ...vertices.flatMap(({x,y},index)=>record('VERTEX',[330,foreignChild&&index===0?'30':owner],
    [67,1],[410,name],[10,x],[20,y],[30,0],[42,index===0?bulge:0],[40,index===0?width:0])),
   ...(truncated?[]:record('SEQEND',[330,handle],[67,1],[410,name]))];
 };
 const view=(handle,id,status,flags,pointers)=>record('VIEWPORT',[5,handle],[330,'31'],[67,1],
  [410,'Clipped sheet'],[68,status],[69,id],[10,50],[20,45],[40,80],[41,60],
  [16,0],[26,0],[36,1],[17,-220],[27,350],[45,600],[90,flags],
  ...pointers.map(pointer=>[340,pointer]));
 const drawing=({clips=[{}],pointers=['52'],flags=65536,shared=false}={})=>{
  const target=view('51',2,1,flags,pointers);
  const second=shared?view('54',3,2,65536,['52']):[];
  return [0,'SECTION',2,'HEADER',9,'$TILEMODE',70,0,9,'$INSUNITS',70,4,0,'ENDSEC',
   0,'SECTION',2,'TABLES',...tables,0,'ENDSEC',
   0,'SECTION',2,'ENTITIES',...line([-15,20],[40,95]),...paperLine,...clips.flatMap(clip),...target,...second,0,'ENDSEC',
   0,'SECTION',2,'OBJECTS',...layout('Other sheet','30',1),...layout('Clipped sheet','31',2,'51'),
   0,'ENDSEC',0,'EOF',''].join('\n');
 };
 const warning=report=>report.warnings.find(item=>item.message.includes('clipping boundary'));
 const {document,report}=load(drawing());
 const sheet=document.layouts.find(item=>item.name==='Clipped sheet');
 assert.equal(document.activeSpace,'model');
 assert.equal(document.activeViewportId,sheet.viewports[0].id);
 assert.deepEqual(sheet.viewports[0].boundary,boundary);
 assert.equal(pointInViewport({x:55,y:60},sheet.viewports[0]),false);
 assert.deepEqual(sheet.entities.map(item=>item.type),['LINE']);
 assert.equal(report.importedEntities,2);
 assert.equal(warning(report),undefined);
 const coincident=load(drawing({clips:[{},{handle:'53'}]}));
 assert.deepEqual(coincident.document.layouts[0].viewports[0].boundary,boundary);
 assert.deepEqual(coincident.document.layouts[0].entities.map(item=>item.type),['LINE','PLINE']);
 const legacy=load(drawing({clips:[{legacy:true},{legacy:true,handle:'53'}]}));
 assert.deepEqual(legacy.document.layouts[0].viewports[0].boundary,boundary);
 assert.equal(pointInViewport({x:55,y:60},legacy.document.layouts[0].viewports[0]),false);
 assert.deepEqual(legacy.document.layouts[0].entities.map(item=>item.type),['LINE','PLINE']);
 assert.equal(legacy.report.importedEntities,3);
 assert.equal(warning(legacy.report),undefined);
 assert.deepEqual(legacy.report.unsupportedByType,{});
 const plotted=load(drawing({clips:[{layer:'0',style:[[420,16777215]]}]}));
 assert.equal(plotted.document.layouts[0].viewports[0].plotBorder,true);
 assert.equal(plotted.document.layouts[0].viewports[0].colorSource,'true-color');
 assert.deepEqual(plotted.document.layouts[0].entities.map(item=>item.type),['LINE']);
 const indexed=load(drawing({clips:[{layer:'0',style:[[62,7]]}]}));
 const reopened=load(createEditor(indexed.document).exportDXF());
 assert.equal(reopened.document.layouts[0].viewports[0].colorSource,'aci-7');
 for(const legacy of [false,true]){
  const patterned=load(drawing({clips:[{layer:'0',legacy,style:[[6,'DASHED'],[48,2]]}]}));
  const {entities,viewports:[viewport]}=patterned.document.layouts[0];
  assert.deepEqual(viewport.boundary,boundary);
  assert.equal(viewport.plotBorder,false);
  assert.equal(entities.find(item=>item.type==='PLINE').dxfLinetypeScale,2);
 }
 const separateOutline=load(drawing({clips:[{layer:'Clip outline'}]}));
 assert.deepEqual(separateOutline.document.layouts[0].viewports[0].boundary,boundary);
 assert.equal(separateOutline.document.layouts[0].viewports[0].plotBorder,false);
 assert.equal(separateOutline.document.layouts[0].entities.find(item=>item.type==='PLINE').layer,'Clip outline');
 for(const legacy of [false,true]){
  const thickOutline=load(drawing({clips:[{legacy,thickness:-3}]}));
  const thickSheet=thickOutline.document.layouts.find(item=>item.name==='Clipped sheet');
  assert.equal(thickSheet.viewports[0].boundary,undefined);
  assert.deepEqual(thickSheet.entities.map(item=>item.type),['LINE','PLINE']);
  assert.ok(warning(thickOutline.report));
  assert.deepEqual(thickOutline.report.warnings.filter(item=>item.message.includes('extrusion thickness')),
   [{message:'Polyline extrusion thickness was omitted.',count:1}]);
 }

 for(const [label,options] of Object.entries({
  rectangular:{clips:[],pointers:[],flags:0},
  disabled:{flags:0},
  'cross-owner':{clips:[{owner:'30'}]},
  'duplicate handle':{clips:[{},{}]},
  'duplicate pointer':{pointers:['52','52']},
  'shared target':{shared:true},
  'invalid polygon':{clips:[{vertices:[boundary[0],boundary[2],boundary[1],boundary[7]]}]},
  'curved boundary':{clips:[{bulge:.5}]},
 })){
  const {document,report}=load(drawing(options));
  const sheet=document.layouts.find(item=>item.name==='Clipped sheet');
  assert.equal(document.activeViewportId,sheet.viewports[0].id,label);
  assert.equal(sheet.viewports[0].boundary,undefined,label);
  assert.equal(pointInViewport({x:55,y:60},sheet.viewports[0]),true,label);
  const hasClipWarning=!['rectangular','disabled'].includes(label);
  assert.equal(Boolean(warning(report)),hasClipWarning,label);
  const paperObjects=document.layouts.flatMap(item=>item.entities);
  assert.ok(paperObjects.some(item=>item.type==='LINE'),label);
  if(label==='curved boundary')assert.ok(paperObjects.some(item=>item.type==='PLINE'&&item.bulges?.some(Boolean)),label);
  else assert.equal(paperObjects.filter(item=>item.type==='PLINE').length,
   label==='rectangular'?0:label==='duplicate handle'?2:1,label);
  assert.equal(report.modelSourceEntities,1,label);
 }
 for(const [label,options,retainedType] of [
  ['legacy open',{open:true},'PLINE'],
  ['legacy cross-owner',{owner:'30'},'PLINE'],
  ['legacy curved',{bulge:.5},'ARC'],
  ['legacy width',{width:.5},'PLINE'],
  ['legacy truncated',{truncated:true},null],
  ['legacy foreign child',{foreignChild:true},null],
 ]){
  const {document,report}=load(drawing({clips:[{legacy:true,...options}]}));
  const viewSheet=document.layouts.find(item=>item.name==='Clipped sheet');
  assert.equal(document.activeViewportId,viewSheet.viewports[0].id,label);
  assert.equal(viewSheet.viewports[0].boundary,undefined,label);
  assert.equal(warning(report)?.count,1,label);
  const paperObjects=document.layouts.flatMap(item=>item.entities);
  if(retainedType)assert.ok(paperObjects.some(item=>item.type===retainedType),label);
  else assert.deepEqual(paperObjects.map(item=>item.type),['LINE'],label);
 }
 const elevated=load(drawing({clips:[{legacy:true,elevation:5}]}));
 const elevatedSheet=elevated.document.layouts.find(item=>item.name==='Clipped sheet');
 assert.equal(elevated.document.activeViewportId,elevatedSheet.viewports[0].id);
 assert.equal(elevatedSheet.viewports[0].boundary,undefined);
 assert.equal(pointInViewport({x:55,y:60},elevatedSheet.viewports[0]),true);
 assert.deepEqual(elevatedSheet.entities.map(item=>item.type),['LINE']);
 assert.equal(warning(elevated.report)?.count,1);
 assert.deepEqual(elevated.report.unsupportedByType,{POLYLINE:1});
 assert.deepEqual(elevated.report.warnings.filter(item=>/outside the sheet plane/.test(item.message)),
  [{message:'Paper-space polylines outside the sheet plane were skipped.',count:1}]);
});

test('owned legacy paper polylines retain complete vertex sequences and reject foreign or truncated children', () => {
 const shapeA=[[10,10],[40,10],[40,30],[10,30]];
 const shapeB=[[20,15],[60,35],[90,15]];
 const shapeModel=[[0,0],[30,25],[60,25]];
 const layout=(name,owner,order)=>record('LAYOUT',[100,'AcDbPlotSettings'],[44,297],[45,210],
  [72,1],[100,'AcDbLayout'],[1,name],[71,order],[330,owner]);
 const polyline=({handle,owner,tab='Model',closed=false,points,childOwner=handle,omitEnd=false})=>{
  const space=tab==='Model'?0:1;
  return [...record('POLYLINE',[5,handle],[330,owner],[67,space],[410,tab],[70,closed?1:0],
   [10,0],[20,0],[30,0]),
   ...points.flatMap(([x,y],index)=>record('VERTEX',[330,index===1?childOwner:handle],
    [67,space],[410,tab],[10,x],[20,y],[30,0])),
   ...(omitEnd?[]:record('SEQEND',[330,handle],[67,space],[410,tab]))];
 };
 const drawing=({foreign=false,truncated=false,sectionBreak=false,orphan=false}={})=>{
  const a=polyline({handle:'51',owner:'30',tab:'Legacy A',closed:true,points:shapeA,childOwner:'30'});
  const b=polyline({handle:'61',owner:'31',tab:'Legacy B',points:shapeB,childOwner:foreign?'30':'61',
   omitEnd:truncated||sectionBreak});
  const model=polyline({handle:'71',owner:'10',points:shapeModel});
  const extra=orphan?record('VERTEX',[330,'61'],[67,1],[410,'Legacy B'],[10,999],[20,999]):[];
  const foreignEnd=sectionBreak?[0,'ENDSEC',0,'SECTION',2,'ENTITIES',
   ...record('SEQEND',[330,'61'],[67,1],[410,'Legacy B'])]:[];
  const paperLine=record('LINE',[330,'31'],[67,1],[410,'Legacy B'],[10,15],[20,45],[11,55],[21,45]);
  return [0,'SECTION',2,'HEADER',9,'$INSUNITS',70,4,0,'ENDSEC',
   0,'SECTION',2,'BLOCKS',...a,0,'ENDSEC',
   0,'SECTION',2,'ENTITIES',...model,...b,...foreignEnd,...extra,...paperLine,0,'ENDSEC',
   0,'SECTION',2,'OBJECTS',...layout('Legacy A','30',1),...layout('Legacy B','31',2),
   0,'ENDSEC',0,'EOF',''].join('\n');
 };
 const geometry=entity=>[entity.closed,entity.points.map(point=>[point.x,point.y])];
 for(const options of [{},{orphan:true},{foreign:true},{truncated:true},{sectionBreak:true}]){
  const {document,report}=load(drawing(options));
  const [a,b]=document.layouts;
  assert.deepEqual(document.layouts.map(item=>item.name),['Legacy A','Legacy B']);
  assert.deepEqual(a.entities.map(geometry),[[true,shapeA]]);
  assert.deepEqual(document.entities.map(geometry),[[false,shapeModel]]);
  const valid=!(options.foreign||options.truncated||options.sectionBreak);
  assert.deepEqual(b.entities.filter(item=>item.type==='PLINE').map(geometry),valid?[[false,shapeB]]:[]);
  assert.equal(b.entities.filter(item=>item.type==='LINE').length,1);
  assert.equal(report.unsupportedByType.POLYLINE??0,valid?0:1);
  assert.equal(report.warnings.some(item=>item.message.includes('complete owned vertex sequence')),!valid);
 }
});

test('paper polyline omissions keep siblings and count each rejected source record once',()=>{
 const owned=[[330,paperOwner],[67,1],[410,paperSheet]];
 const block=[
  0,'SECTION',2,'BLOCKS',...record('BLOCK',[2,'Repeated'],[10,0],[20,0]),
  ...record('LWPOLYLINE',[38,7],[39,3],[43,5],[10,0],[20,0],[10,12],[20,0]),
  ...line([0,4],[12,4]),...record('ENDBLK'),0,'ENDSEC',
 ].join('\n');
 const tilted=record('LWPOLYLINE',...owned,[210,0],[220,.6],[230,.8],
  [10,4],[20,0],[10,14],[20,0],[42,1],[10,24],[20,0]);
 const planar=record('LWPOLYLINE',...owned,[210,0],[220,0],[230,-1],
  [10,6],[20,10],[42,1],[10,16],[20,10]);
 const input=paperDrawing([
  ...line([0,0],[10,0]),...tilted,...planar,
  ...record('INSERT',...owned,[2,'Repeated'],[10,40],[20,30]),
  ...record('INSERT',...owned,[2,'Repeated'],[10,70],[20,30]),
 ]).replace('0\nSECTION\n2\nENTITIES',block+'\n0\nSECTION\n2\nENTITIES');
 const {document,report}=load(input);
 assert.equal(document.entities.length,1);
 assert.deepEqual(report.unsupportedByType,{LWPOLYLINE:2});
 assert.equal(report.unsupportedEntities,2);
 assert.deepEqual(report.warnings.filter(item=>/outside the sheet plane/.test(item.message)),
  [{message:'Paper-space polylines outside the sheet plane were skipped.',count:2}]);
 assert.ok(!report.warnings.some(item=>/analytic line\/arc/.test(item.message)),'a flat bulged LWPOLYLINE stays one PLINE');
 assert.ok(!report.warnings.some(item=>/width|thickness/.test(item.message)));
 const paper=document.layouts.find(layout=>layout.name===paperSheet).entities;
 assert.deepEqual(paper.map(entity=>entity.type),['PLINE','LINE','LINE']);
 assert.deepEqual(paper[0].bulges,[-1,0],'the reversed extrusion mirrors the arc');
 assert.deepEqual(paper.slice(1).map(entity=>[entity.start,entity.end]),[
  [{x:40,y:34},{x:52,y:34}],[{x:70,y:34},{x:82,y:34}],
 ]);
});

test('detached DXF import retains a paper layout containing only a model viewport', () => {
 const {document,report} = load(paperDrawing([...paperViewport(1),...paperViewport(3)]));
 assert.equal(report.importedEntities,0);
 assert.equal(report.modelSourceEntities,0);
 assert.equal(document.activeSpace,'paper');
 const layout = document.layouts.find(item => item.name === paperSheet);
 assert.ok(layout);
 assert.equal(layout.entities.length,0);
 assert.deepEqual([layout.paper.widthMm,layout.paper.heightMm],[297,210]);
 assert.equal(layout.viewports.length,1);
 const [viewport] = layout.viewports;
 assert.deepEqual(viewport.frame,{x:50,y:55,width:120,height:60});
 assert.equal(viewport.scaleDenominator,20);
 assert.equal(viewport.locked,true);
 assert.equal(report.paperLayouts[0].viewports,1);
});

test('unrotated top viewport applies its display center in world XY about the target', () => {
 const paperLine = record('LINE',[330,paperOwner],[67,1],[410,paperSheet],
  [10,10],[20,20],[11,35],[21,20]);
 const {document,report} = load(paperDrawing([...paperViewport(1),...paperViewport(3),...paperLine]));
 const layout = document.layouts.find(item => item.name === paperSheet);
 assert.equal(layout.entities.length,1);
 assert.equal(report.modelSourceEntities,0);
 assert.equal(layout.viewports.length,1);
 assert.deepEqual(layout.viewports[0].modelCenter,{x:700,y:600,z:5});
 assert.equal(layout.viewports[0].workspace,'2d');
});

test('overall navigation alone supplies no editable paper view', () => {
 assert.throws(() => load(paperDrawing(paperViewport(1))),{code:'DXF_NO_EDITABLE_CONTENT'});
 const {report} = load(paperDrawing([...paperViewport(1),...line([0,0],[10,0])]));
 assert.equal(report.importedEntities,1);
 assert.equal(report.modelSourceEntities,1);
 assert.deepEqual(report.paperLayouts,[]);
});

test('only eligible model viewport IDs can supply viewport-only paper content', () => {
 const navigation=paperViewport(1),disabled=paperViewport(0,{status:0});
 const malformed=paperViewport(3,{direction:[0,0,0]});
 for(const candidates of [disabled,malformed,[...malformed,...disabled]]){
  assert.throws(()=>load(paperDrawing([...navigation,...candidates])),{code:'DXF_NO_EDITABLE_CONTENT'});
 }
 const {document,report}=load(paperDrawing([...navigation,...disabled,...paperViewport(4)]));
 assert.equal(report.importedEntities,0);
 assert.equal(report.paperLayouts[0].viewports,1);
 assert.deepEqual(report.unsupportedByType,{VIEWPORT:1});
 assert.deepEqual(document.layouts[0].viewports.map(viewport=>viewport.id),['viewport-44']);
});

test('empty DXF projection has a stable classification separate from invalid input', () => {
 const elevated=record('MTEXT',[10,12],[20,7],[30,4],[40,2],[1,'Synthetic elevated MTEXT']);
 const tilted=record('MTEXT',[10,12],[20,7],[40,2],[210,0],[220,1],[230,1],[1,'Synthetic tilted MTEXT']);
 for(const text of [elevated,tilted]){
  assert.throws(()=>load(file(text)),{
   code:'DXF_NO_EDITABLE_CONTENT',
   message:'The file has no supported model-space drawing geometry or paper layout content.',
  });
  const accepted=load(file([...text,...line([0,0],[10,0])]));
  assert.equal(accepted.report.importedEntities,1);
  assert.deepEqual(accepted.report.unsupportedByType,{MTEXT:1});
 }
 assert.throws(()=>load('0\nSECTION\n2\nENTITIES\n0'),error=>error.code!=='DXF_NO_EDITABLE_CONTENT');
});

test('ordinary import summary separates model entities, paper entities and model viewports', () => {
 const source=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
 const start=source.indexOf('function showImportReport(');
 const end=source.indexOf('\nfunction setDocumentBusy(',start);
 assert.ok(start>=0&&end>start);
 const formatReport=info=>{
  const node=()=>({children:[],textContent:'',
   append(...items){this.children.push(...items);},replaceChildren(){this.children=[];}});
  const box=node(),logs=[];
  let opened=false;
  runInNewContext(source.slice(start,end)+'\nshowImportReport(info);',{
   info,document:{createElement:node},
   $:id=>id==='import-report-content'?box:{showModal(){opened=true;}},
   addLog:value=>logs.push(value),toast:value=>logs.push(value),
  });
  assert.equal(opened,true);
  assert.equal(logs[0],box.children[0].textContent);
  return {headline:box.children[0].textContent,layout:box.children[1].children[0].textContent};
 };
 const standalone=load(paperDrawing([...paperViewport(1),...paperViewport(3)])).report;
 assert.deepEqual(formatReport(standalone),{
  headline:'DXF import retained 0 drawing entities and 1 model viewport. The drawing has 0 model-space and 0 paper-space entities, 1 paper layout and 0 model-space source records.',
  layout:paperSheet+' · 0 paper objects · 1 model viewport · 297 × 210 mm · source origin offset 0, 0 mm',
 });
 const paperLine=record('LINE',[330,paperOwner],[67,1],[410,paperSheet],
  [10,10],[20,20],[11,35],[21,20]);
 const mixed=load(paperDrawing([...paperViewport(1),...paperViewport(3),...paperViewport(4),
  ...paperLine,...line([0,0],[10,0])])).report;
 assert.equal(mixed.importedEntities,2);
 assert.equal(mixed.paperLayouts[0].entities,1);
 assert.equal(mixed.paperLayouts[0].viewports,2);
 assert.deepEqual(formatReport(mixed),{
  headline:'DXF import retained 2 drawing entities and 2 model viewports. The drawing has 1 model-space and 1 paper-space entities, 1 paper layout and 1 model-space source record.',
  layout:paperSheet+' · 1 paper objects · 2 model viewports · 297 × 210 mm · source origin offset 0, 0 mm',
 });
});

test('ordinary standalone negative-Z MTEXT preserves its world insertion and selected baseline', () => {
 const warning = warnings => warnings.find(row => row.message.includes('text-up direction reversed'))?.count ?? 0;
 for (const normal of [1,-1]) {
  const direction = [[11,0.6],[21,0.8],[31,0]];
  const angle = [50,Math.PI / 6];
  for (const [orientation, baseline] of [
   [[], [1,0]],
   [[angle], [normal * Math.cos(angle[1]),0.5]],
   [[angle,...direction], [0.6,0.8]],
   [[...direction,angle], [normal * Math.cos(angle[1]),0.5]],
  ]) {
   const raw = file(record('MTEXT',[10,12],[20,7],[40,2],[41,28],[71,5],[1,'PLANAR MTEXT'],[230,normal],...orientation));
   const imported = load(raw);
   const reopened = createEditor(JSON.parse(createEditor(imported.document).serialize()));
   const exported = load(reopened.exportDXF());
   for (const entities of [reopened.getModelEntities(),exported.document.entities]) {
    assert.equal(entities.length,1);
    const [text] = entities;
    assert.deepEqual([text.type,text.text,text.position,text.richText.attachment],['MTEXT','PLANAR MTEXT',{x:12,y:7},5]);
    const radians = text.rotation * Math.PI / 180;
    assert.ok(Math.abs(Math.cos(radians)-baseline[0]) < 1e-9 && Math.abs(Math.sin(radians)-baseline[1]) < 1e-9);
   }
   assert.equal(imported.report.unsupportedEntities,0);
   assert.equal(warning(imported.report.warnings),normal < 0 ? 1 : 0);
   assert.equal(warning(exported.report.warnings),0);
  }
 }
});

test('ordinary standalone negative-Z MTEXT keeps its WCS anchor and baseline and reports its reversed text-up direction', () => {
 const mtext = normal => record('MTEXT', [10,12], [20,7], [40,2], [41,28], [71,1],
   [1,'PLANAR MTEXT'], [50,0], [11,0.6], [21,0.8], [230,normal]);
 const orientationWarning = warnings => warnings.find(row => row.message.includes('text-up direction reversed'))?.count ?? 0;
 for (const normal of [1,-1]) {
  const imported = load(file(mtext(normal)));
  const editor = createEditor(imported.document);
  const reopened = createEditor(JSON.parse(editor.serialize()));
  const exchanged = load(reopened.exportDXF());
  for (const entities of [editor.getModelEntities(), reopened.getModelEntities(), exchanged.document.entities]) {
   assert.equal(entities.length, 1);
   const [entity] = entities;
   assert.deepEqual([entity.type, entity.text, entity.position], ['MTEXT', 'PLANAR MTEXT', {x:12,y:7}]);
   assert.ok(Math.abs(entity.rotation * Math.PI / 180 - Math.atan2(0.8,0.6)) < 1e-9);
  }
  assert.equal(imported.report.unsupportedEntities, 0);
  assert.equal(orientationWarning(imported.report.warnings), normal < 0 ? 1 : 0);
  assert.equal(orientationWarning(exchanged.report.warnings), 0);
 }
 const combined = load(file([...mtext(-1), ...mtext(1), ...mtext(-1)]));
 assert.equal(orientationWarning(combined.report.warnings), 2);
});

test('standalone MTEXT without an orientation group keeps its world anchor and +X baseline', () => {
 for (const normal of [1,-1]) {
  const source = file(record('MTEXT', [10,12], [20,7], [40,2], [41,28], [1,'PLANAR MTEXT'], [230,normal]));
  const imported = load(source);
  const [text] = imported.document.entities;
  assert.deepEqual(text.position, {x:12,y:7});
  assert.equal(text.rotation, 0);
  assert.equal(imported.report.warnings.find(row => row.message.includes('text-up direction reversed'))?.count ?? 0, normal < 0 ? 1 : 0);
 }
});

test('rotation-only standalone MTEXT keeps its world anchor and matches the equivalent explicit baseline', () => {
 for (const normal of [1,-1]) {
  for (const angle of [0,Math.PI / 6,30]) {
   const common = [[10,12], [20,7], [40,2], [41,28], [1,'PLANAR MTEXT'], [230,normal]];
   const imported = load(file(record('MTEXT', ...common, [50,angle])));
   const explicit = load(file(record('MTEXT', ...common, [11,normal * Math.cos(angle)], [21,Math.sin(angle)])));
   const [text] = imported.document.entities, [control] = explicit.document.entities;
   assert.deepEqual(text.position, {x:12,y:7});
   const difference = (text.rotation - control.rotation) * Math.PI / 180;
   assert.ok(Math.abs(Math.sin(difference)) < 1e-9 && Math.cos(difference) > 0);
   assert.deepEqual(imported.report.warnings, explicit.report.warnings);
   assert.equal(imported.report.warnings.find(row => row.message.includes('text-up direction reversed'))?.count ?? 0, normal < 0 ? 1 : 0);
  }
 }
});

test('tilted OCS circles remain exact editable curves with world-space center and extrema',()=>{
 const a=load(file(record('CIRCLE',[10,150],[20,350],[30,-200],[40,10],[210,0],[220,-1],[230,0]))),e=a.document.entities[0];
 assert.equal(a.document.workspace,'3d');assert.equal(e.type,'CIRCLE3D');assert.deepEqual(e.center,{x:150,y:200,z:350});assert.equal(e.radius,10);
 assert.deepEqual(spatialCurvePoint(e,0),{x:160,y:200,z:350});assert.deepEqual(spatialCurvePoint(e,.25),{x:150,y:200,z:360});
 const pts=spatialCurveBounds(e);assert.equal(Math.min(...pts.map(p=>p.z)),340);assert.equal(Math.max(...pts.map(p=>p.x)),160);assert.ok(!a.report.warnings.some(w=>w.message.includes('polygonal')));
});

test('tilted native ARC endpoints and quarter-circle midpoint preserve OCS sweep',()=>{
 const a=load(file(record('ARC',[10,100],[20,300],[30,-200],[40,10],[50,0],[51,90],[210,0],[220,-1],[230,0]))),e=a.document.entities[0];
 assert.equal(e.type,'ARC3D');assert.equal(e.sweepAngle,90);assert.deepEqual(spatialCurvePoint(e,0),{x:110,y:200,z:300});assert.deepEqual(spatialCurvePoint(e,1),{x:100,y:200,z:310});
 const middle=spatialCurvePoint(e,.5);assert.ok(Math.abs(middle.x-(100+Math.sqrt(50)))<1e-12);assert.ok(Math.abs(middle.z-(300+Math.sqrt(50)))<1e-12);assert.equal(middle.y,200);
});

test('standard source layer patterns, no-plot flags and entity overrides survive import',()=>{
 const layers=[...record('LAYER',[2,'0'],[62,7],[6,'CONTINUOUS']),...record('LAYER',[2,'Hidden'],[62,3],[6,'HIDDEN'],[370,50],[290,0]),...record('LAYER',[2,'Custom'],[62,7],[6,'OWNED_CUSTOM'])];
 const a=load(file([...line([0,0],[10,0],'Hidden'),...record('LINE',[8,'0'],[6,'CENTER'],[10,0],[20,1],[11,10],[21,1])],layers));
 const l=a.document.layers.find(l=>l.name==='Hidden');assert.equal(l.linetype,'hidden');assert.equal(l.plot,false);assert.equal(l.lineweight,.5);assert.equal(l.color,'#00ff00');assert.equal(a.document.entities[1].linetype,'center');
 assert.equal(a.document.layers.find(l=>l.name==='Custom').linetype,'continuous');assert.ok(a.report.warnings.some(w=>w.message.includes('custom linetypes')));
});

test('exact WCS LINE endpoints retain nonzero Z instead of flattening',()=>{
 const d=load(file([...line([0,0,0],[100,0,0]),...line([0,0,10],[100,60,30])])).document;
 assert.equal(d.workspace,'3d');assert.equal(d.entities[0].type,'LINE');assert.deepEqual(d.entities[1].points,[{x:0,y:0,z:10},{x:100,y:60,z:30}]);
});
test('GNU Windows CRCRLF transport leaves single-line annotation content unchanged',()=>{
 const e=load(file(record('TEXT',[10,1],[20,2],[40,5],[1,'Owned import']),[],[],'\r\r\n')).document.entities[0];assert.equal(e.text,'Owned import');
});

test('complete ellipses retain analytic conic geometry through nonuniform block scaling',()=>{
 const blocks=[...record('BLOCK',[2,'Oval'],[10,0],[20,0]),...record('ELLIPSE',[10,0],[20,0],[11,10],[21,0],[40,.5],[41,0],[42,2*Math.PI]),...record('ENDBLK')];
 const a=load(file(record('INSERT',[2,'Oval'],[10,100],[20,50],[41,2],[42,3],[43,1],[50,90]),[],blocks)).document.entities[0];assert.equal(a.type,'ELLIPSE');assert.deepEqual(a.center,{x:100,y:50});assert.ok(Math.abs(Math.hypot(a.major.x,a.major.y)-20)<1e-10);assert.ok(Math.abs(a.ratio-.75)<1e-10);
});
test('clamped cubic spline import retains exact control data and normalized knot intervals',()=>{
 const a=load(file(record('SPLINE',[70,8],[71,3],[72,8],[73,4],...[10,10,10,10,20,20,20,20].map(v=>[40,v]),[10,0],[20,0],[10,10],[20,30],[10,20],[20,30],[10,30],[20,0]))).document.entities[0];assert.equal(a.type,'SPLINE');assert.deepEqual(a.knots,[0,0,0,0,1,1,1,1]);assert.deepEqual(a.controlPoints,[{x:0,y:0},{x:10,y:30},{x:20,y:30},{x:30,y:0}]);
});
test('one solid polygonal hatch boundary imports as a fill, with explicit associativity warning',()=>{
 const a=load(file(record('HATCH',[10,0],[20,0],[30,0],[2,'SOLID'],[70,1],[71,0],[91,1],[92,2],[72,0],[73,1],[93,4],[10,0],[20,0],[10,10],[20,0],[10,10],[20,5],[10,0],[20,5],[97,0],[75,0],[76,1])));assert.equal(a.document.entities[0].type,'HATCH');assert.equal(a.document.entities[0].pattern,'solid');assert.equal(a.document.entities[0].boundary.points.length,4);assert.match(a.report.warnings.find(row=>/nonassociative/.test(row.message)).message,/nonassociative/);
});
test('positive nondefault linetype scale round-trips for model lines and straight lightweight polylines',()=>{
 const scaledLine=(layer,scale)=>record('LINE',[8,layer],[6,'DASHED'],[48,scale],[10,1],[20,2],[11,11],[21,3]);
 const scaledPath=(layer,scale)=>record('LWPOLYLINE',[8,layer],[6,'DASHED'],[48,scale],[70,129],
  [10,1],[20,2],[10,11],[20,2],[10,11],[20,8]);
 const model=[...scaledLine('Scaled line',.5),...scaledPath('Scaled path',2),...scaledLine('Explicit default',1),
  ...scaledLine('Zero scale',0),...scaledLine('Negative scale',-2),...scaledPath('Malformed scale','invalid')];
 const {document}=load(paperDrawing(model));
 assert.deepEqual(document.entities.map(entity=>entity.dxfLinetypeScale),[.5,2,undefined,undefined,undefined,undefined]);
 assert.equal(document.entities[5].points.length,3);
 const restored=createEditor(JSON.parse(createEditor(document).serialize()));
 const output=restored.exportDXF();
 const emitted=readDXF(output).records.filter(row=>row.section==='ENTITIES')
  .flatMap(row=>row.groups.filter(([code])=>code===48).map(([,value])=>Number(value)));
 assert.deepEqual(emitted,[.5,2]);
 const {entities}=load(output).document;
 assert.equal(entities[1].continuousLinetype,true);
 assert.equal(entities[1].closed,true);
 assert.equal(entities[1].dxfLinetypeScale,2);
 const [original]=document.entities;
 assert.throws(()=>createEditor({...document,entities:[{...original,dxfLinetypeScale:NaN}]}),/scale must be positive and finite/);
 assert.throws(()=>createEditor({...document,entities:[{...original,dxfLinetypeScale:-1}]}),/scale must be positive and finite/);
 assert.equal(createEditor({...document,entities:[{...original,dxfLinetypeScale:1}]}).state.entities[0].dxfLinetypeScale,undefined);
});
test('straight legacy model polylines retain entity linetype scale through editing and DXF exchange',()=>{
 const legacy=(layer,{scale,flags=0,elevation=0,normal=1,bulge=0}={})=>[
  ...record('POLYLINE',[8,layer],[6,'DASHED'],[70,flags],[10,0],[20,0],[30,elevation],[230,normal],
   ...(scale===undefined?[]:[[48,scale]])),
  ...record('VERTEX',[10,0],[20,0],[30,0],[42,bulge]),
  ...record('VERTEX',[10,70],[20,0],[30,0]),...record('VERTEX',[10,70],[20,20],[30,0]),
  ...record('SEQEND'),
 ];
 const input=file([
  ...legacy('Open path',{scale:.5,flags:128}),
  ...legacy('Closed path',{scale:2,flags:1,normal:-1}),
  ...legacy('Default',{scale:1}),...legacy('Missing'),...legacy('Invalid',{scale:'invalid'}),
  ...legacy('Zero',{scale:0}),...legacy('Negative',{scale:-2}),
  ...legacy('Explicit 3D',{scale:2,flags:8}),...legacy('Elevated',{scale:2,elevation:10}),
  ...legacy('Bulge',{scale:2,bulge:.5}),...legacy('Curve-fit flag',{scale:2,flags:2}),
 ]);
 const editor=createEditor(load(input).document);
 const find=(drawing,name)=>drawing.getModelEntities().find(entity=>entity.layer===name);
 const summary=entity=>({type:entity.type,scale:entity.dxfLinetypeScale,closed:entity.closed,continuous:entity.continuousLinetype});
 const open={type:'PLINE',scale:.5,closed:false,continuous:true};
 const closed={type:'PLINE',scale:2,closed:true,continuous:false};
 assert.deepEqual(summary(find(editor,'Open path')),open);
 assert.deepEqual(summary(find(editor,'Closed path')),closed);
 for(const label of ['Default','Missing','Invalid','Zero','Negative','Explicit 3D','Elevated','Bulge','Curve-fit flag']){
  assert.equal(find(editor,label).dxfLinetypeScale,undefined,label);
 }
 for(const label of ['Explicit 3D','Elevated'])assert.equal(find(editor,label).type,'POLY3D');
 assert.equal(find(editor,'Bulge').type,'ARC');
 const original=find(editor,'Open path').points;
 const expectMoved={x:80,y:3};
 assert.equal(editor.moveGrip(find(editor,'Open path').id,1,expectMoved).ok,true);
 assert.deepEqual(find(editor,'Open path').points[1],expectMoved);
 assert.equal(editor.undo().ok,true);
 assert.deepEqual(find(editor,'Open path').points,original);
 assert.equal(editor.redo().ok,true);
 assert.deepEqual(find(editor,'Open path').points[1],expectMoved);
 const native=createEditor(JSON.parse(editor.serialize()));
 const exported=native.exportDXF();
 const reopened=createEditor(load(exported).document);
 for(const drawing of [native,reopened]){
  assert.deepEqual(summary(find(drawing,'Open path')),open);
  assert.deepEqual(summary(find(drawing,'Closed path')),closed);
  assert.deepEqual(find(drawing,'Open path').points[1],expectMoved);
 }
 const linetypeGroups=readDXF(exported).records.filter(row=>row.section==='ENTITIES'&&row.type==='LWPOLYLINE')
  .filter(row=>row.groups.some(([code])=>code===48))
  .map(row=>[row.groups.find(([code])=>code===8)[1],Number(row.groups.find(([code])=>code===48)[1])]);
 assert.deepEqual(linetypeGroups,[['Open path',.5],['Closed path',2]]);
});
test('legacy planar POLYLINE elevation is retained in XYZ coordinates',()=>{
 const a=load(file([...record('POLYLINE',[70,0],[10,0],[20,0],[30,25]),...record('VERTEX',[10,0],[20,0],[30,0]),...record('VERTEX',[10,10],[20,20],[30,0]),...record('SEQEND')])).document.entities[0];assert.equal(a.type,'POLY3D');assert.deepEqual(a.points,[{x:0,y:0,z:25},{x:10,y:20,z:25}]);
});
test('explicit flat legacy 3D polylines stay spatial in model space while ordinary 2D remains planar',()=>{
 const model=[
  ...record('POLYLINE',[8,'Flat 3D'],[70,8]),
  ...record('VERTEX',[70,32],[10,1],[20,2],[30,0]),
  ...record('VERTEX',[70,32],[10,11],[20,2],[30,0]),
  ...record('SEQEND'),
  ...record('LWPOLYLINE',[8,'Flat 2D'],[70,128],[10,1],[20,2],[10,11],[20,2]),
 ];
 const paper=[
  ...record('POLYLINE',[5,'51'],[330,paperOwner],[67,1],[410,paperSheet],[70,8]),
  ...record('VERTEX',[330,'51'],[67,1],[410,paperSheet],[70,32],[10,2],[20,3],[30,0]),
  ...record('VERTEX',[330,'51'],[67,1],[410,paperSheet],[70,32],[10,12],[20,3],[30,0]),
  ...record('SEQEND',[330,'51'],[67,1],[410,paperSheet]),
 ];
 const {document,report}=load(paperDrawing([...model,...paper]));
 const [spatial,planar]=document.entities;
 assert.equal(spatial.type,'POLY3D');
 assert.deepEqual(spatial.points,[{x:1,y:2,z:0},{x:11,y:2,z:0}]);
 assert.equal(spatial.dxfPolyline2D,undefined);
 assert.equal(planar.type,'PLINE');
 assert.equal(planar.continuousLinetype,true);
 assert.deepEqual(report.unsupportedByType,{POLYLINE:1});
 assert.deepEqual(document.layouts[0].entities,[]);
 const output=createEditor(document).exportDXF();
 const reopened=load(output).document.entities;
 assert.equal(reopened[0].type,'POLY3D');
 assert.deepEqual(reopened[0].points,spatial.points);
 assert.equal(reopened[1].type,'PLINE');
});
test('explicit 3D DXF linetype generation survives native reopen without changing planar-derived fallback',()=>{
 const legacy=(layer,flags)=>[
  ...record('POLYLINE',[8,layer],[70,flags]),
  ...record('VERTEX',[70,32],[10,1],[20,2],[30,0]),
  ...record('VERTEX',[70,32],[10,11],[20,2],[30,3]),
  ...record('VERTEX',[70,32],[10,12],[20,8],[30,4]),
  ...record('SEQEND'),
 ];
 const {document}=load(file([...legacy('3D enabled',137),...legacy('3D disabled',8)]));
 const [enabled,disabled]=document.entities;
 assert.equal(enabled.dxf3DContinuousLinetype,true);
 assert.equal(disabled.dxf3DContinuousLinetype,undefined);
 assert.equal(enabled.continuousLinetype,undefined);
 assert.equal(enabled.dxfPolyline2D,undefined);
 const restored=createEditor(JSON.parse(createEditor(document).serialize()));
 const recordFlags=editor=>readDXF(editor.exportDXF()).records.filter(row=>row.type==='POLYLINE')
  .map(row=>Number(row.groups.find(([code])=>code===70)[1]));
 assert.deepEqual(recordFlags(restored),[137,8]);
 assert.equal(load(restored.exportDXF()).document.entities[0].dxf3DContinuousLinetype,true);

 const {dxf3DContinuousLinetype,...older}=enabled;
 assert.deepEqual(recordFlags(createEditor({...document,entities:[older]})),[9]);
 const fallback={...older,dxfPolyline2D:{continuousLinetype:true}};
 assert.deepEqual(recordFlags(createEditor({...document,entities:[fallback]})),[9]);
 for(const invalid of [{...enabled,dxf3DContinuousLinetype:false},{...fallback,dxf3DContinuousLinetype:true}]){
  assert.throws(()=>createEditor({...document,entities:[invalid]}),/3D polyline linetype generation metadata/);
 }
});
test('model polyline conversion is reported once per source and distinguishes omitted linetype generation',()=>{
 const fitted=(layer,elevation,flags)=>[
  ...record('POLYLINE',[8,layer],[30,elevation],[70,flags|2],[230,-1]),
  ...record('VERTEX',[10,0],[20,0]),...record('VERTEX',[10,13],[20,0]),
  ...record('VERTEX',[10,18],[20,11]),...record('SEQEND'),
 ];
 const blocks=[...record('BLOCK',[2,'Raised'],[10,0],[20,0],[30,0]),
  ...fitted('Block path',25,128),...record('ENDBLK')];
 const trueSpatial=[
  ...record('POLYLINE',[8,'Spatial control'],[70,136]),
  ...record('VERTEX',[10,1],[20,2],[30,3]),
  ...record('VERTEX',[10,11],[20,2],[30,6]),...record('SEQEND'),
 ];
 const result=load(file([
  ...fitted('Disabled raised',7,0),...trueSpatial,
  ...record('LWPOLYLINE',[8,'Flat control'],[70,128],[10,0],[20,0],[10,13],[20,0],[10,18],[20,11]),
  ...record('LWPOLYLINE',[38,5],[70,128],[10,2],[20,2],[10,2],[20,2]),
  ...record('INSERT',[2,'Raised'],[10,40],[20,30],[30,25]),
  ...record('INSERT',[2,'Raised'],[10,70],[20,30],[30,0]),
  ...record('INSERT',[2,'Raised'],[10,100],[20,30],[30,0]),
 ],[],blocks));
 const warnings=result.report.warnings;
 const spatial='2D model polylines outside the XY plane were imported as 3D paths with their world coordinates.';
 const linetype='The continuous linetype setting was omitted from converted 2D model polylines.';
 assert.deepEqual(warnings.filter(item=>item.message===spatial||item.message===linetype),
  [{message:spatial,count:2},{message:linetype,count:1}]);
 assert.deepEqual(result.report.unsupportedByType,{LWPOLYLINE:1});
 assert.deepEqual(result.document.entities.filter(entity=>entity.layer==='Block path')
  .map(entity=>[entity.type,entity.points[0],entity.continuousLinetype]),[
  ['PLINE',{x:40,y:30},true],
  ['POLY3D',{x:70,y:30,z:-25},undefined],
  ['POLY3D',{x:100,y:30,z:-25},undefined],
 ]);
 assert.equal(result.document.entities.find(entity=>entity.layer==='Flat control').continuousLinetype,true);
});
test('horizontal elevated DXF polylines preserve 2D encoding and fall back after a spatial grip edit',()=>{
 const {document}=load(file([
  ...record('LWPOLYLINE',[8,'Closed raised'],[38,25],[70,129],[10,0],[20,0],[10,13],[20,0],[10,18],[20,11]),
  ...record('POLYLINE',[8,'Open below'],[30,-7],[70,0]),
  ...record('VERTEX',[10,1],[20,2]),...record('VERTEX',[10,11],[20,2]),...record('SEQEND'),
 ]));
 assert.deepEqual(document.entities.map(entity=>entity.dxfPolyline2D),
  [{continuousLinetype:true},{continuousLinetype:false}]);
 const editor=createEditor(document);
 const [closed]=editor.state.entities;
 const encoded=(text,layer)=>{
  const tag=(row,code)=>row.groups.find(([key])=>key===code)?.[1];
  const parent=readDXF(text).records.find(row=>['POLYLINE','LWPOLYLINE'].includes(row.type)&&tag(row,8)===layer);
  return [parent.type,tag(parent,38),tag(parent,70)];
 };
 const initial=editor.exportDXF();
 assert.deepEqual(encoded(initial,'Closed raised'),['LWPOLYLINE','25','129']);
 assert.deepEqual(encoded(initial,'Open below'),['LWPOLYLINE','-7','0']);
 assert.equal(editor.moveGrip(closed.id,0,{x:0,y:0,z:30}).ok,true);
 const fallback=editor.exportDXF();
 assert.deepEqual(encoded(fallback,'Closed raised'),['POLYLINE',undefined,'9']);
 assert.deepEqual(load(fallback).document.entities[0].points[0],{x:0,y:0,z:30});
 assert.equal(createEditor(JSON.parse(editor.serialize())).exportDXF(),fallback);
 assert.equal(editor.undo().ok,true);
 assert.equal(editor.exportDXF(),initial);
 const {dxfPolyline2D,...older}=document.entities[0];
 assert.deepEqual(encoded(createEditor({...document,entities:[older]}).exportDXF(),'Closed raised'),['POLYLINE',undefined,'9']);
 assert.throws(()=>createEditor({...document,entities:[{...older,dxfPolyline2D:{continuousLinetype:1}}]}),
  /2D polyline source metadata/);
});
test('tilted DXF polylines retain their object plane and fall back for a resolved out-of-plane edit',()=>{
 const input=file(record('LWPOLYLINE',[8,'Tilted'],[38,18],[70,129],[210,0],[220,.6],[230,.8],
  [10,10],[20,100000000],[10,50],[20,100000000],[10,55],[20,100000030]));
 const {document}=load(input);
 const [declared]=document.entities;
 assert.deepEqual(declared.dxfPolyline2D,{continuousLinetype:true,normal:{x:0,y:.6,z:.8}});
 const editor=createEditor(document);
 const target=editor.state.entities[0];
 const encoded=text=>{
  const tag=(row,code)=>row.groups.find(([key])=>key===code)?.[1];
  const row=readDXF(text).records.find(row=>['LWPOLYLINE','POLYLINE'].includes(row.type)&&tag(row,8)==='Tilted');
  return {type:row.type,flags:Number(tag(row,70)),elevation:Number(tag(row,38)),normal:[210,220,230].map(code=>Number(tag(row,code)))};
 };
 const baseline=editor.exportDXF();
 const restored=encoded(baseline);
 assert.equal(restored.type,'LWPOLYLINE');
 assert.equal(restored.flags,129);
 assert.deepEqual(restored.normal,[0,.6,.8]);
 assert.ok(Math.abs(restored.elevation-18)<1e-6);
 const [reopened]=load(baseline).document.entities;
 for(const [index,point] of declared.points.entries()){
  const result=reopened.points[index];
  assert.ok(Math.hypot(result.x-point.x,result.y-point.y,result.z-point.z)<1e-6);
 }
 const offPlane={...target.points[0],z:target.points[0].z+.01};
 assert.equal(editor.moveGrip(target.id,0,offPlane).ok,true);
 const fallback=editor.exportDXF();
 assert.equal(encoded(fallback).type,'POLYLINE');
 assert.equal(encoded(fallback).flags,9);
 assert.deepEqual(load(fallback).document.entities[0].points[0],offPlane);
 assert.equal(createEditor(JSON.parse(editor.serialize())).exportDXF(),fallback);
 assert.equal(editor.undo().ok,true);
 assert.equal(editor.exportDXF(),baseline);
 for(const normal of [{x:0,y:0,z:0},{x:0,y:1},{x:0,y:.6,z:'0.8'}]){
  const bad={...declared,dxfPolyline2D:{continuousLinetype:true,normal}};
  assert.throws(()=>createEditor({...document,entities:[bad]}),/2D polyline source normal/);
 }
});
test('rigid 3D rotations preserve straight polyline extrusion direction and still reject nonplanar export',()=>{
 const {document}=load(file(record('LWPOLYLINE',[8,'Raised rotation'],[38,24],[70,1],
  [10,0],[20,0],[10,10],[20,0],[10,10],[20,8],[10,0],[20,8])));
 const editor=createEditor(document);
 const [initial]=editor.state.entities;
 const rotate=(target,axis,angle)=>{
  target.select([initial.id]);
  for(const token of ['ROTATE3D',axis,'10,12,7',String(angle)]){
   const result=target.execute(token);
   assert.equal(result.ok,true,result.message);
  }
 };
 const encoded=target=>{
  const tag=(row,code)=>row.groups.find(([key])=>key===code)?.[1];
  const parent=readDXF(target.exportDXF()).records.find(row=>
   ['LWPOLYLINE','POLYLINE'].includes(row.type)&&tag(row,8)==='Raised rotation');
  return [parent.type,tag(parent,38),tag(parent,70),tag(parent,230)];
 };
 rotate(editor,'X',180);
 assert.deepEqual(encoded(editor),['LWPOLYLINE','10','1','-1']);
 const [reopened]=load(editor.exportDXF()).document.entities;
 assert.deepEqual(reopened.points,editor.state.entities[0].points);
 assert.deepEqual(reopened.dxfPolyline2D,{continuousLinetype:false,normal:{x:0,y:0,z:-1}});
 rotate(editor,'X',180);
 assert.deepEqual(encoded(editor),['LWPOLYLINE','24','1',undefined]);
 assert.deepEqual(editor.state.entities[0].points,initial.points);

 const grip={...initial.points[0],z:initial.points[0].z+3};
 assert.equal(editor.moveGrip(initial.id,0,grip).ok,true);
 rotate(editor,'Y',35);
 assert.deepEqual(encoded(editor),['POLYLINE',undefined,'9',undefined]);
 assert.equal(editor.state.entities[0].dxfPolyline2D.continuousLinetype,false);

 const older={...document.entities[0]};
 delete older.dxfPolyline2D;
 const earlierNative=createEditor({...document,entities:[older]});
 rotate(earlierNative,'X',180);
 assert.equal(earlierNative.state.entities[0].dxfPolyline2D,undefined);
 assert.deepEqual(encoded(earlierNative),['POLYLINE',undefined,'9',undefined]);
});
test('flat reversed lightweight and legacy model polylines keep extrusion without changing planar edits',()=>{
 const lightweight=record('LWPOLYLINE',[8,'Reversed closed'],[70,129],[230,-1],
  [10,3],[20,5],[10,15],[20,5],[10,15],[20,11]);
 const legacy=[
  ...record('POLYLINE',[8,'Reversed open'],[70,0],[230,-1]),
  ...record('VERTEX',[10,4],[20,6]),...record('VERTEX',[10,14],[20,6]),
  ...record('VERTEX',[10,17],[20,10]),...record('SEQEND'),
 ];
 const standard=record('LWPOLYLINE',[8,'Standard flat'],[70,128],[10,4],[20,6],[10,14],[20,6]);
 const {document}=load(file([...lightweight,...legacy,...standard]));
 const editor=createEditor(document);
 const [closed,open,control]=editor.state.entities;
 assert.equal(closed.type,'PLINE');
 assert.equal(open.type,'PLINE');
 assert.deepEqual([closed.dxfReversedExtrusion,open.dxfReversedExtrusion,control.dxfReversedExtrusion],[true,true,undefined]);
 assert.deepEqual(closed.points,[{x:-3,y:5},{x:-15,y:5},{x:-15,y:11}]);
 assert.deepEqual(open.points,[{x:-4,y:6},{x:-14,y:6},{x:-17,y:10}]);
 assert.deepEqual([closed.continuousLinetype,open.continuousLinetype],[true,false]);
 const exportRows=source=>readDXF(source).records.filter(row=>row.type==='LWPOLYLINE');
 const tag=(row,code)=>row.groups.find(([key])=>key===code)?.[1];
 const raw=exportRows(editor.exportDXF());
 assert.deepEqual(raw.map(row=>[tag(row,8),tag(row,70),tag(row,230)]),[
  ['Reversed closed','129','-1'],['Reversed open','0','-1'],['Standard flat','128',undefined],
 ]);
 assert.deepEqual(raw[0].groups.filter(([code])=>code===10).map(([,x])=>Number(x)),[3,15,15]);
 assert.deepEqual(raw[1].groups.filter(([code])=>code===10).map(([,x])=>Number(x)),[4,14,17]);
 const {dxfReversedExtrusion,...older}=document.entities[0];
 const restored=createEditor({...document,entities:[older]});
 assert.equal(tag(exportRows(restored.exportDXF())[0],230),undefined);
 const invalid={...older,dxfReversedExtrusion:'negative'};
 assert.throws(()=>createEditor({...document,entities:[invalid]}),/reversed DXF extrusion/);

 const before=editor.serialize();
 assert.equal(editor.select([closed.id]).ok,true);
 assert.equal(editor.execute('EXPLODE').ok,true);
 const exploded=editor.serialize();
 const lines=editor.state.entities.filter(entity=>entity.layer==='Reversed closed');
 assert.equal(lines.length,3);
 assert.ok(lines.every(entity=>entity.type==='LINE'&&
  !Object.hasOwn(entity,'dxfReversedExtrusion')&&!Object.hasOwn(entity,'continuousLinetype')));
 assert.equal(createEditor(JSON.parse(exploded)).serialize(),exploded);
 assert.equal(editor.undo().ok,true);
 assert.equal(editor.serialize(),before);
 assert.equal(editor.redo().ok,true);
 assert.equal(editor.serialize(),exploded);
});
test('DXF 2D polylines preserve continuous linetype independently of closure',()=>{
 const lightweight=flags=>record('LWPOLYLINE',[70,flags],[10,0],[20,0],[10,13],[20,0],[10,18],[20,11]);
 const legacy=(flags,elevation=0)=>[
  ...record('POLYLINE',[70,flags],[30,elevation]),
  ...record('VERTEX',[10,0],[20,0]),
  ...record('VERTEX',[10,13],[20,0]),
  ...record('VERTEX',[10,18],[20,11],[30,flags&8?4:0]),...record('SEQEND'),
 ];
 const entities=[...lightweight(128),...legacy(129),...lightweight(1),...legacy(0),...legacy(128,4),...legacy(136)];
 const {document}=load(file(entities));
 const generation=drawing=>drawing.entities.map(entity=>[entity.type,entity.closed,entity.continuousLinetype]);
 const expected=[
  ['PLINE',false,true],['PLINE',true,true],['PLINE',true,false],['PLINE',false,false],
  ['POLY3D',false,undefined],['POLY3D',false,undefined],
 ];
 assert.deepEqual(generation(document),expected);
 const editor=createEditor(document);
 assert.deepEqual(generation(JSON.parse(editor.serialize())),expected);
 assert.deepEqual(generation(load(editor.exportDXF()).document),expected);
 editor.select([document.entities[0].id]);
 assert.equal(editor.execute('EXPLODE').ok,true);
 const lines=editor.state.entities.filter(entity=>entity.type==='LINE');
 assert.equal(lines.length,2);
 assert.ok(lines.every(entity=>!Object.hasOwn(entity,'continuousLinetype')));

 const disabled={...document.entities[0],continuousLinetype:false};
 const authored=createEditor({entities:[disabled]});
 assert.equal(JSON.parse(authored.serialize()).entities[0].continuousLinetype,false);
 assert.equal(load(authored.exportDXF()).document.entities[0].continuousLinetype,false);
 for(const invalid of [null,128,'true']){
  assert.throws(()=>createEditor({entities:[{...disabled,continuousLinetype:invalid}]}),/linetype generation must be boolean/);
 }
});
test('2D editor strokes align disabled polyline dashes at each vertex',()=>{
 const app=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
 const helper=app.indexOf('function strokeVertexAlignedPolyline(');
 const start=helper>=0?helper:app.indexOf('function strokeEntity(');
 const draw=app.slice(start,app.indexOf('\nfunction gripPreview(',start));
 const dashStart=app.indexOf('function entityDash(');
 const dash=app.slice(dashStart,app.indexOf('\nfunction setPaperView(',dashStart));
 const entity={type:'PLINE',closed:false,linetype:'dashed',continuousLinetype:false,
  points:[{x:0,y:0},{x:43,y:0},{x:43,y:27}]};
 const strokes=[];
 let commands,pattern,savedOffset;
 const ctx={
  lineDashOffset:0,
  save(){savedOffset=this.lineDashOffset;},restore(){this.lineDashOffset=savedOffset;},
  setLineDash(value){pattern=Array.from(value);},beginPath(){commands=[];},
  moveTo(x,y){commands.push(['move',x,y]);},lineTo(x,y){commands.push(['line',x,y]);},
  stroke(){strokes.push({commands,pattern,offset:this.lineDashOffset});},
 };
 const stroke=(drawingScale, {layout=null, is3D=false, viewport=null, paperMode, units='mm', override=[]}={})=>runInNewContext(draw+'\n'+dash+'\nstrokeEntity(entity, {dash:override});',{
  ctx,entity,override,architectureOwner:()=>false,spatialCurve:()=>false,modelWorkspace:()=>is3D,
  pointsOf:value=>value.points,toScreen:point=>point,finiteScreenPoint:()=>true,
  currentLayout:()=>layout,paperView:()=>({scale:3}),layerFor:()=>null,inkFor:()=> '#ffffff',
  renderingViewport:()=>viewport,
  state:()=>({settings:{units,dxfGlobalLinetypeScale:drawingScale,dxfPaperLinetypeScale:paperMode}}),
  geometry:{vertexAlignedPolylinePaths,modelUnitMillimeters},
 });
 stroke();
 assert.deepEqual(strokes,[
  {pattern:[],offset:0,commands:[
   ['move',0,0],['line',10.5,0],['move',32.5,0],['line',43,0],
   ['line',43,10.5],['move',43,16.5],['line',43,27],
  ]},
  {pattern:[10,6],offset:10,commands:[['move',10.5,0],['line',32.5,0],['move',43,10.5],['line',43,16.5]]},
 ]);
 assert.equal(ctx.lineDashOffset,0);
 strokes.length=0;
 entity.dxfLinetypeScale=2;
 stroke();
 const measured=strokes.map(({commands,...style})=>({...style,commands:commands.map(([op,x,y])=>
  [op,Number(x.toFixed(12)),Number(y.toFixed(12))])}));
 assert.deepEqual(measured,[
  {pattern:[],offset:0,commands:[
   ['move',0,0],['line',15.5,0],['move',27.5,0],['line',43,0],['line',43,27],
  ]},
  {pattern:[20,12],offset:20,commands:[['move',15.5,0],['line',27.5,0]]},
 ]);
 assert.equal(ctx.lineDashOffset,0);

 entity.points=[{x:0,y:0},{x:173,y:0},{x:173,y:117}];
 const modelPatterns=[
  [undefined,undefined,[10,6]],
  [.5,undefined,[5,3]], [.5,.5,[2.5,1.5]], [.5,2,[10,6]],
  [2,undefined,[20,12]], [2,.5,[10,6]], [2,2,[40,24]],
  [Number.MAX_VALUE,2,[10,6]], [.5,Number.MIN_VALUE,[10,6]],
 ];
 const paperPatterns=[
  [undefined,undefined,[12,6]],
  [.5,undefined,[6,3]], [.5,.5,[3,1.5]], [.5,2,[12,6]],
  [2,undefined,[24,12]], [2,.5,[12,6]], [2,2,[48,24]],
  [Number.MAX_VALUE,2,[12,6]], [.5,Number.MIN_VALUE,[12,6]],
 ];
 const assertAlignment=([drawingScale,entityScale,expected],options)=>{
  strokes.length=0;
  entity.dxfLinetypeScale=entityScale;
  stroke(drawingScale,options);
  const [solid,interior]=strokes;
  assert.deepEqual(solid.pattern,[]);
  assert.deepEqual(interior.pattern,expected);
  assert.equal(interior.offset,expected[0]);
  const [dashLength,gapLength]=expected;
  const inset=(length)=>(dashLength+length%(dashLength+gapLength))/2;
  const [x,y]=[inset(173),inset(117)];
  const rounded=interior.commands.map(([op,a,b])=>[op,Number(a.toFixed(10)),Number(b.toFixed(10))]);
  assert.deepEqual(rounded,[['move',x,0],['line',173-x,0],['move',173,y],['line',173,117-y]]);
  assert.equal(ctx.lineDashOffset,0);
 };
 for(const example of modelPatterns)assertAlignment(example);
 for(const paperMode of [undefined,0,1]){
  for(const example of paperPatterns)assertAlignment(example,{layout:{},paperMode});
 }
 for(const paperMode of [undefined,1]){
  for(const example of paperPatterns)assertAlignment(example,{layout:{},viewport:{},paperMode});
 }

 for(const scaleDenominator of [1,2]){
  const options={layout:{},viewport:{scaleDenominator},paperMode:0};
  for(const [drawingScale,entityScale,pattern] of paperPatterns.slice(0,-2)){
   assertAlignment([drawingScale,entityScale,pattern.map(length=>length/scaleDenominator)],options);
  }
  for(const example of paperPatterns.slice(-2))assertAlignment(example,options);
  assertAlignment([.5,.5,[30/scaleDenominator,15/scaleDenominator]],{...options,units:'cm'});
 }

 entity.dxfLinetypeScale=2;
 for(const [options,expected] of [
  [{override:[5,4]},[5,4]],
  [{layout:{},override:[5,4],paperMode:0},[5,4]],
  [{is3D:true},[20,12]],
  [{layout:{},viewport:{scaleDenominator:1},paperMode:0},[48,24]],
  [{layout:{},viewport:{scaleDenominator:2},paperMode:0},[24,12]],
  [{layout:{},viewport:{scaleDenominator:2},paperMode:0,override:[5,4]},[5,4]],
  [{layout:{},viewport:{},paperMode:1,override:[5,4]},[5,4]],
  [{layout:{},is3D:true,viewport:{}},[12,6]],
 ]){
  strokes.length=0;
  stroke(2,options);
  assert.deepEqual(strokes.at(-1).pattern,expected);
 }
});
test('planar partial DXF ELLIPSE keeps its analytic sweep through editing and exchange',()=>{
 const imported=load(file([...line([0,0],[10,0]),...record('ELLIPSE',
  [10,20],[20,30],[11,10],[21,0],[40,.5],[41,Math.PI/2],[42,Math.PI])]));
 assert.deepEqual(imported.document.entities.map(entity=>entity.type),['LINE','ELLIPSE']);
 assert.equal(imported.report.unsupportedEntities,0);
 const editor=createEditor(imported.document);
 const arc=editor.state.entities.find(entity=>entity.type==='ELLIPSE');
 assert.equal(editor.moveGrip(arc.id,0,{x:24,y:27}).ok,true);
 assert.equal(editor.undo().ok,true);
 assert.deepEqual(editor.state.entities.find(entity=>entity.id===arc.id).center,{x:20,y:30});
 assert.equal(editor.redo().ok,true);
 const reopened=createEditor(JSON.parse(editor.serialize()));
 const reopenedArc=reopened.state.entities.find(entity=>entity.id===arc.id);
 const [path]=entityDisplayPrimitives(reopenedArc,reopened.state).paths;
 assert.equal(path.closed,false);
 const samples=sampleCurve(reopenedArc,8);
 const expected=[{x:24,y:32},{x:24-Math.sqrt(50),y:27+Math.sqrt(12.5)},{x:14,y:27}];
 for(const [i,actual] of [samples[0],samples[4],samples[8]].entries()){
  assert.ok(Math.abs(actual.x-expected[i].x)<1e-9);
  assert.ok(Math.abs(actual.y-expected[i].y)<1e-9);
 }
 const dxf=reopened.exportDXF();
 const roundTrip=load(dxf);
 assert.deepEqual(roundTrip.document.entities.map(entity=>entity.type),['LINE','ELLIPSE']);
 const ellipse=readDXF(dxf).records.find(row=>row.section==='ENTITIES'&&row.type==='ELLIPSE');
 const value=code=>Number(ellipse.groups.find(group=>group[0]===code)[1]);
 assert.equal(value(41),Math.PI/2);
 assert.equal(value(42),Math.PI);
});

test('known-owned paper elliptical arcs preserve placement, units, editing and open plots',()=>{
 const layout=(name,owner,order,units)=>record('LAYOUT',[100,'AcDbPlotSettings'],[44,350],[45,297],
  [72,units],[100,'AcDbLayout'],[1,name],[71,order],[330,owner]);
 const block=(name,owner,contents)=>[...record('BLOCK',[2,name],[330,owner],[10,0],[20,0],[30,0]),...contents,
  ...record('ENDBLK',[330,owner])];
 const arc=(center,major,start,end,...owner)=>record('ELLIPSE',...owner,[10,center[0]],[20,center[1]],
  [11,major[0]],[21,major[1]],[40,.5],[41,start],[42,end]);
 const source=[0,'SECTION',2,'HEADER',9,'$TILEMODE',70,0,9,'$INSUNITS',70,4,0,'ENDSEC',
  0,'SECTION',2,'TABLES',
  ...record('BLOCK_RECORD',[5,'30'],[2,'*Paper_Space0']),
  ...record('BLOCK_RECORD',[5,'31'],[2,'*Paper_Space']),
  0,'ENDSEC',0,'SECTION',2,'BLOCKS',
  ...block('*Paper_Space0','30',arc([5,5],[3,4],3*Math.PI/2,Math.PI/2,[330,'30'],[67,1],[410,'Ink Sheet'])),
  ...block('OrdinaryBlock','99',arc([115,115],[10,0],0,Math.PI,[330,'31'],[67,1],[410,'Active MM'])),
  ...block('*Paper_Space9','30',arc([115,115],[10,0],0,Math.PI,[330,'30'],[67,1],[410,'Ink Sheet'])),
  0,'ENDSEC',0,'SECTION',2,'ENTITIES',
  ...line([1,2],[11,2]),
  ...arc([40,60],[10,0],Math.PI/2,Math.PI,[330,'31']),
  ...arc([99,99],[10,0],0,Math.PI,[330,'31'],[67,1],[410,'Ink Sheet']),
  ...arc([85,85],[10,0],0,Math.PI,[67,1],[410,'Active MM']),
  0,'ENDSEC',0,'SECTION',2,'OBJECTS',...layout('Ink Sheet','30',1,0),...layout('Active MM','31',2,1),
  0,'ENDSEC',0,'EOF',''].join('\n');
 const imported=load(source);
 assert.deepEqual(imported.document.entities.map(entity=>entity.type),['LINE']);
 assert.deepEqual(imported.report.unsupportedByType,{ELLIPSE:4});
 const editor=createEditor(imported.document);
 const layouts=Object.fromEntries(editor.state.layouts.map(sheet=>[sheet.name,sheet]));
 assert.equal(editor.state.activeLayoutId,layouts['Active MM'].id);
 const [ink]=editor.getPaperEntities(layouts['Ink Sheet'].id);
 const [active]=editor.getPaperEntities(layouts['Active MM'].id);
 assert.equal(editor.getPaperEntities(layouts['Ink Sheet'].id).length,1);
 assert.equal(editor.getPaperEntities(layouts['Active MM'].id).length,1);
 assert.deepEqual(active.center,{x:40,y:60});
 assert.deepEqual(ink.center,{x:127,y:127});
 assert.ok(Math.abs(ink.major.x-76.2)<1e-9&&Math.abs(ink.major.y-101.6)<1e-9);
 assert.equal(ink.sweepParam,Math.PI);
 const points=sampleCurve(ink,8);
 for(const [i,[x,y]] of [[177.8,88.9],[203.2,228.6],[76.2,165.1]].entries()){
  assert.ok(Math.abs(points[4*i].x-x)<1e-9&&Math.abs(points[4*i].y-y)<1e-9);
 }
 assert.equal(editor.setSpace('paper',layouts['Ink Sheet'].id).ok,true);
 const getInk=editor=>editor.getPaperEntities(layouts['Ink Sheet'].id)[0];
 editor.select([ink.id]);
 for(const token of ['MOVE','0,0','5,-4'])assert.equal(editor.execute(token).ok,true,token);
 assert.deepEqual(getInk(editor).center,{x:132,y:123});
 assert.equal(editor.undo().ok,true);
 assert.deepEqual(getInk(editor).center,{x:127,y:127});
 assert.equal(editor.redo().ok,true);
 assert.equal(editor.setSpace('paper',layouts['Active MM'].id).ok,true);
 const reopened=createEditor(JSON.parse(editor.serialize()));
 assert.deepEqual(getInk(reopened).center,{x:132,y:123});
 const sourceForPlot=[{title:'Paper curve check',text:reopened.serialize()}];
 for(const [sheet,other] of [[ink,active],[active,ink]]){
  const {previewSVG}=buildPlotHTML(sourceForPlot,{options:{space:'layout',layoutId:sheet.layoutId}});
  const group=previewSVG.match(new RegExp('data-entity="'+sheet.id+'">([^]*?)</g>'))?.[1];
  assert.match(group,/^<path d="M[^"]+ A[^"Z]+" fill="none"/);
  assert.ok(!previewSVG.includes('data-entity="'+other.id+'"'));
 }
 const dxf=reopened.exportDXF();
 const records=readDXF(dxf).records;
 const value=(record,code)=>record.groups.find(group=>group[0]===code)?.[1];
 const outputs=records.filter(row=>row.type==='ELLIPSE');
 assert.equal(outputs.length,2);
 for(const [name,section] of [['Ink Sheet','BLOCKS'],['Active MM','ENTITIES']]){
  const output=outputs.find(row=>value(row,410)===name);
  const layout=records.find(row=>{
   if(row.type!=='LAYOUT')return false;
   const start=row.groups.findIndex(([code,tag])=>code===100&&tag==='AcDbLayout');
   return row.groups.slice(start+1).find(([code])=>code===1)?.[1]===name;
  });
  assert.equal(output.section,section);
  assert.equal(value(output,67),'1');
  assert.equal(value(output,330),layout.groups.filter(group=>group[0]===330).at(-1)[1]);
 }
 const roundTrip=load(dxf);
 assert.equal(roundTrip.report.unsupportedEntities,0);
 assert.deepEqual(roundTrip.document.layouts.find(sheet=>sheet.name==='Ink Sheet').entities[0].center,{x:132,y:123});
 assert.equal(roundTrip.document.layouts.find(sheet=>sheet.name==='Active MM').entities.length,1);
});

test('DXF full ellipses tolerate small positive endpoint rounding and report larger overshoots',()=>{
 const turn=2*Math.PI;
 const ellipse=end=>record('ELLIPSE',[10,20],[20,30],[11,10],[21,0],[40,.5],[41,0],[42,end]);
 const imported=load(file([...line([0,0],[10,0]),...ellipse(turn+1e-9),...ellipse(turn+1e-5)]));
 assert.deepEqual(imported.document.entities.map(entity=>entity.type),['LINE','ELLIPSE']);
 assert.deepEqual(imported.report.unsupportedByType,{ELLIPSE:1});
 const entity=imported.document.entities[1];
 assert.equal(entity.sweepParam,undefined);
 assert.equal(entityDisplayPrimitives(entity).paths[0].closed,true);
 const [roundTrip]=load(createEditor(imported.document).exportDXF()).document.entities.filter(entity=>entity.type==='ELLIPSE');
 assert.equal(entityDisplayPrimitives(roundTrip).paths[0].closed,true);
});

test('wrapped and nearly full ellipses stay open through reflection and DXF round trip',()=>{
 const turn=2*Math.PI;
 const almostTurn=turn-4*Number.EPSILON;
 for(const [start,end,sweep] of [[3*Math.PI/2,Math.PI/2,Math.PI],[0,turn-1e-9,turn-1e-9],
  [0,almostTurn,almostTurn],[4,4-4*Number.EPSILON,almostTurn]]){
  const imported=load(file(record('ELLIPSE',[10,20],[20,30],[11,8],[21,6],[40,.5],[41,start],[42,end])));
  const editor=createEditor(imported.document);
  const [arc]=editor.state.entities;
  const [roundTrip]=load(editor.exportDXF()).document.entities;
  assert.ok(Math.abs(roundTrip.sweepParam-sweep)<1e-12);
  assert.equal(entityDisplayPrimitives(roundTrip).paths[0].closed,false);
  const reflected=mirrorEntity(arc,{x:0,y:0},{x:1,y:0});
  const before=sampleCurve(arc,8).reverse();
  for(const [index,after] of sampleCurve(reflected,8).entries()){
   assert.ok(Math.abs(after.x-before[index].x)<1e-9);
   assert.ok(Math.abs(after.y+before[index].y)<1e-9);
  }
 }
});

test('elliptical arcs paste onto the target paper sheet but stay outside block definitions',()=>{
 const imported=load(file(record('ELLIPSE',[10,20],[20,30],[11,10],[21,0],[40,.5],[41,0],[42,Math.PI])));
 const editor=createEditor(imported.document);
 const [arc]=editor.state.entities;
 editor.select([arc.id]);
 assert.equal(editor.copySelection({x:0,y:0}).ok,true);
 const sheet=editor.addLayout('Paper');
 assert.equal(editor.setSpace('paper',sheet.layoutId).ok,true);
 const before=editor.serialize();
 assert.equal(editor.execute('PASTECLIP').ok,true);
 const pasted=editor.execute('20,30');
 assert.equal(pasted.ok,true,pasted.message);
 assert.notEqual(editor.serialize(),before);
 const [copy]=editor.getPaperEntities(sheet.layoutId);
 assert.equal(copy.layoutId,sheet.layoutId);
 assert.notEqual(copy.id,arc.id);
 assert.deepEqual(copy.center,{x:40,y:60});
 assert.deepEqual(editor.state.entities.find(entity=>entity.id===arc.id),arc);
 assert.throws(()=>createEditor({blocks:[{name:'EllipseBlock',base:{x:0,y:0},entities:[arc]}]}),/outside block definitions/);
});

test('invalid or nonplanar elliptical arcs and rational splines are reported alongside accepted geometry',()=>{
 const a=load(file([...line([0,0],[10,0]),
  ...record('ELLIPSE',[10,0],[20,0],[11,10],[21,0],[40,.5],[41,1],[42,1]),
  ...record('ELLIPSE',[10,0],[20,0],[30,3],[11,10],[21,0],[40,.5],[41,0],[42,Math.PI]),
  ...record('SPLINE',[70,4],[71,3])]));
 assert.equal(a.document.entities.length,1);
 assert.deepEqual(a.report.unsupportedByType,{ELLIPSE:2,SPLINE:1});
});

test('three-point angular dimensions import editable definitions with measured degree labels',()=>{
 const e=createEditor({entities:[{id:'angular',type:'DIMENSION',kind:'angular',vertex:{x:10,y:20},p1:{x:30,y:20},p2:{x:10,y:40},placement:{x:25,y:35},scale:1,style:'Standard'}]});const a=load(e.exportDXF());assert.equal(a.document.entities.length,1);assert.equal(a.document.entities[0].kind,'angular');assert.deepEqual(a.document.entities[0].vertex,{x:10,y:20});assert.equal(formatDimension(a.document.entities[0],a.document).measurement,90);assert.equal(a.report.unsupportedEntities,0);
});

test('DWG source flag metadata restores visible layers while ordinary DXF keeps negative color visibility',()=>{
 const converted=file(line([0,0],[10,0]),record('LAYER',[2,'0'],[62,-7],[70,0]));
 assert.equal(load(converted).document.layers[0].visible,false);
 const metadata=readDWGMetadata(JSON.stringify({created_by:'LibreDWG 0.13.4',FILEHEADER:{version:'AC1032'},OBJECTS:[{object:'LAYER',name:'0',flag0:1008}]}));const a=importDXF(converted,{dwgMetadata:metadata});assert.equal(JSON.parse(a.text).layers[0].visible,true);assert.equal(a.report.sourceLayerStatesFromDWG,true);assert.match(a.report.warnings.find(row=>/restored from decoded DWG metadata/.test(row.message)).message,/restored from decoded DWG metadata/);
});
test('metadata preserves actual frozen/off/locked source states and rejects missing or malformed fields',()=>{
 const make=objects=>JSON.stringify({created_by:'LibreDWG 0.13.4',FILEHEADER:{version:'AC1032'},OBJECTS:objects});
 const a=readDWGMetadata(make([{object:'LAYER',name:'0',flag0:1008},{object:'LAYER',name:'Off',flag0:2},{object:'LAYER',name:'Frozen',flag0:1},{object:'LAYER',name:'Locked',flag0:8}]));assert.deepEqual(a.layers.map(l=>[l.name,l.visible,l.locked]),[['0',true,false],['Off',false,false],['Frozen',false,false],['Locked',true,true]]);
 assert.throws(()=>readDWGMetadata(make([{object:'LAYER',name:'0'}])),/flag metadata/);assert.throws(()=>readDWGMetadata(make([{object:'LAYER',name:'0',flag0:0},{object:'LAYER',name:'0',flag0:0}])),/duplicate/);assert.throws(()=>importDXF(file(line([0,0],[1,0])),{dwgMetadata:{layers:[{name:'Missing',visible:true,locked:false}]}}),/does not match/);
});

test('a uniform-scale block is kept as an INSERT whose expansion respects source base, rotation, scale and layer inheritance',()=>{
 const blocks=[...record('BLOCK',[2,'OwnedBlock'],[10,10],[20,20]),...line([10,20],[20,20]),...record('ENDBLK')];
 const inserts=record('INSERT',[2,'OwnedBlock'],[8,'Geometry'],[10,100],[20,50],[41,2],[42,2],[43,2],[50,90]);
 const d=load(file(inserts,[],blocks));const reference=d.document.entities[0];
 assert.deepEqual([reference.type,reference.blockName,reference.scale,reference.rotation],['INSERT','OwnedBlock',2,90]);assert.ok(!d.report.warnings.some(w=>/Ordinary blocks are expanded/.test(w.message)));
 const [e]=createEditor(d.document).getModelEntities().flatMap(entity=>expandedInsertEntities(entity,d.document));assert.equal(e.layer,'Geometry');assert.deepEqual(e.start,{x:100,y:50});assert.ok(Math.abs(e.end.x-100)<1e-12);assert.equal(e.end.y,70);
});
test('nested insert transforms preserve depth and report expanded block identity',()=>{
 const blocks=[...record('BLOCK',[2,'Inner'],[10,0],[20,0]),...line([0,0,0],[1,2,3]),...record('ENDBLK'),...record('BLOCK',[2,'Outer'],[10,0],[20,0]),...record('INSERT',[2,'Inner'],[10,10],[20,0],[30,5]),...record('ENDBLK')];
 const d=load(file(record('INSERT',[2,'Outer'],[10,100],[20,20],[30,30]),[],blocks));assert.deepEqual(d.document.entities[0].points,[{x:110,y:20,z:35},{x:111,y:22,z:38}]);assert.ok(d.report.warnings.some(w=>w.message.includes('expanded')));
});
test('nested reflected and oriented inserts retain the world plane of an elevated 2D polyline',()=>{
 const blocks=[
  ...record('BLOCK',[2,'RaisedMember'],[10,0],[20,0],[30,0]),
  ...record('LWPOLYLINE',[38,4],[70,1],[10,1],[20,2],[10,7],[20,2],[10,7],[20,5],[10,1],[20,5]),
  ...record('ENDBLK'),
  ...record('BLOCK',[2,'ReflectedMember'],[10,0],[20,0],[30,0]),
  ...record('INSERT',[2,'RaisedMember'],[10,10],[20,20],[30,30],[41,-2],[42,3],[43,.5]),
  ...record('ENDBLK'),
 ];
 const insert=record('INSERT',[2,'ReflectedMember'],[10,7],[20,11],[30,13],[210,0],[220,1],[230,0]);
 const {document,report}=load(file(insert,[],blocks));
 const [polyline]=document.entities;
 const expected=[{x:-15,y:45,z:37},{x:-3,y:45,z:37},{x:-3,y:45,z:46},{x:-15,y:45,z:46}];
 assert.equal(polyline.type,'POLY3D');
 assert.deepEqual(polyline.points,expected);
 assert.deepEqual(polyline.dxfPolyline2D,{continuousLinetype:false,normal:{x:0,y:-1,z:0}});
 assert.ok(!report.warnings.some(warning=>warning.message.includes('world coordinates')));

 const serialized=createEditor(document).serialize();
 const exported=createEditor(JSON.parse(serialized)).exportDXF();
 const entities=readDXF(exported).records.filter(row=>row.section==='ENTITIES');
 const parent=entities.find(row=>row.type==='LWPOLYLINE');
 assert.ok(parent);
 const tag=code=>parent.groups.find(([group])=>group===code)?.[1];
 assert.deepEqual([38,70,210,220,230].map(tag),['-45','1','0','-1','0']);
 const [reopened]=load(exported).document.entities;
 assert.deepEqual(reopened.points,expected);
 assert.deepEqual(reopened.dxfPolyline2D,polyline.dxfPolyline2D);
});
test('cyclic blocks and truncated ASCII input fail instead of returning a misleading empty model',()=>{
 const blocks=[...record('BLOCK',[2,'Cycle'],[10,0],[20,0]),...record('INSERT',[2,'Cycle'],[10,0],[20,0]),...record('ENDBLK')];
 assert.throws(()=>load(file(record('INSERT',[2,'Cycle'],[10,0],[20,0]),[],blocks)),/Cyclic/);assert.throws(()=>load('0\nSECTION\n2\nENTITIES\n'),/truncated/);
});
test('nonuniform circles become explicitly reported polygonal geometry rather than a false analytic circle',()=>{
 const blocks=[...record('BLOCK',[2,'Ring'],[10,0],[20,0]),...record('CIRCLE',[10,0],[20,0],[40,10]),...record('ENDBLK')];
 const d=load(file(record('INSERT',[2,'Ring'],[10,0],[20,0],[41,2],[42,1]),[],blocks));const e=d.document.entities[0];assert.equal(e.type,'PLINE');assert.equal(e.points.length,72);assert.equal(Math.max(...e.points.map(p=>p.x)),20);assert.equal(Math.max(...e.points.map(p=>p.y)),10);assert.ok(d.report.warnings.some(w=>w.message.includes('polygonal')));
});
test('bulged LWPOLYLINEs stay one PLINE with analytic bulges and a constant width',()=>{
 const d=load(file(record('LWPOLYLINE',[70,0],[43,2],[10,0],[20,0],[42,1],[10,10],[20,0],[10,20],[20,0])));const e=d.document.entities[0];
 assert.equal(d.document.entities.length,1);assert.equal(e.type,'PLINE');assert.deepEqual(e.points,[{x:0,y:0},{x:10,y:0},{x:20,y:0}]);assert.deepEqual(e.bulges,[1,0,0]);assert.equal(e.width,2);
 assert.ok(!d.report.warnings.some(w=>/analytic line\/arc|widths were omitted/.test(w.message)));
 const varying=load(file(record('LWPOLYLINE',[70,0],[10,0],[20,0],[40,1],[41,2],[42,1],[10,10],[20,0],[40,2],[41,2])));
 assert.equal(varying.document.entities[0].width,undefined);assert.ok(varying.report.warnings.some(w=>/widths were omitted/.test(w.message)));
 const legacy=load(file([...record('POLYLINE',[70,0],[10,0],[20,0],[30,0]),...record('VERTEX',[10,0],[20,0],[30,0],[42,1]),...record('VERTEX',[10,10],[20,0],[30,0]),...record('SEQEND')])).document.entities[0];
 assert.equal(legacy.type,'ARC','legacy POLYLINE arcs are still split');assert.deepEqual(legacy.center,{x:5,y:0});assert.equal(legacy.radius,5);assert.equal(legacy.sweepAngle,180);
});
test('DXF geometric polyline widths and extrusion thickness are reported once per adopted source record',()=>{
 const width='Polyline geometric widths were omitted.';
 const thickness='Polyline extrusion thickness was omitted.';
 const warnings=(result,message)=>result.report.warnings.filter(item=>item.message===message);
 const plain=record('LWPOLYLINE',[370,35],[10,0],[20,0],[10,10],[20,0]);
 const zero=record('LWPOLYLINE',[39,0],[43,0],[370,35],[10,0],[20,10],[40,0],[41,-0],[10,10],[20,10]);
 const controls=load(file([...plain,...zero]));
 assert.deepEqual(warnings(controls,width),[]);
 assert.deepEqual(warnings(controls,thickness),[]);
 assert.deepEqual(controls.document.entities.map(entity=>entity.lineweight),[.35,.35]);
 const thickOnly=load(file(record('LWPOLYLINE',[39,-5],[370,35],[10,0],[20,0],[10,10],[20,0])));
 assert.deepEqual(warnings(thickOnly,width),[]);

 const bulged=record('LWPOLYLINE',[39,3],[43,3],[370,35],[10,0],[20,0],[40,2],[41,4],[42,1],
  [10,10],[20,0],[10,20],[20,0]);
 const legacy=(flags,y,parentWidth,vertexWidth)=>[
  ...record('POLYLINE',[70,flags],[39,-4],[40,parentWidth]),
  ...record('VERTEX',[10,0],[20,y],[41,vertexWidth]),
  ...record('VERTEX',[10,10],[20,y]),...record('SEQEND'),
 ];
 const block=[
  ...record('BLOCK',[2,'Wide'],[10,0],[20,0]),
  ...legacy(0,0,0,5),...record('ENDBLK'),
 ];
 const collapsed=record('LWPOLYLINE',[39,8],[43,8],[10,0],[20,50],[10,0],[20,50]);
 const partial=record('LWPOLYLINE',[39,8],[43,8],[10,0],[20,50],[10,10],[20,50],[42,1],[10,10],[20,50]);
 const imported=load(file([
  ...bulged,...legacy(0,10,5,0),...legacy(8,20,6,6),...legacy(16,30,7,7),
  ...collapsed,...partial,
  ...record('INSERT',[2,'Wide'],[10,40],[20,30]),
  ...record('INSERT',[2,'Wide'],[10,70],[20,30]),
 ],[],block));
 assert.deepEqual(warnings(imported,width),[{message:width,count:4}]);
 assert.deepEqual(warnings(imported,thickness),[{message:thickness,count:4}]);
 assert.deepEqual(warnings(thickOnly,thickness),[{message:thickness,count:1}]);
 assert.deepEqual(imported.report.unsupportedByType,{LWPOLYLINE:2,'POLYLINE-mesh':1});
 assert.ok(!imported.report.warnings.some(item=>/analytic line\/arc/.test(item.message)));
 const entities=imported.document.entities;
 assert.deepEqual(entities.slice(0,2).map(entity=>[entity.type,entity.lineweight]),[['PLINE',.35],['PLINE',undefined]]);
 assert.deepEqual(entities.slice(-2).map(entity=>entity.points),[
  [{x:40,y:30},{x:50,y:30}],[{x:70,y:30},{x:80,y:30}],
 ]);
});
test('literal MTEXT controls protected by empty groups stay literal while native formatting decodes',()=>{
 assert.equal(decodeCADText('50%{} | %{}%{}d | \\\\{}U+1234',true).text,'50% | %%d | \\U+1234');assert.equal(decodeCADText('First\\PSecond %%d',true).text,'First\nSecond °');
});
test('TEXT alignment uses source alignment point and original metric offset with an explicit warning',()=>{
 const d=load(file(record('TEXT',[10,0],[20,0],[11,100],[21,50],[72,1],[40,5],[1,'HH'])));const e=d.document.entities[0];assert.ok(e.position.x<100&&e.position.x>90);assert.equal(e.position.y,50);assert.ok(d.report.warnings.some(w=>w.message.includes('alignment')));
});
test('DXF three-dimensional faces retain finite XYZ topology and unsupported solids are counted',()=>{
 const face=record('3DFACE',[10,0],[20,0],[30,5],[11,10],[21,0],[31,5],[12,10],[22,10],[32,10],[13,0],[23,10],[33,10]);
 const d=load(file([...face,...record('3DSOLID',[1,'Owned unsupported data'])]));assert.equal(d.document.entities[0].type,'MESH');assert.equal(d.document.entities[0].vertices[2].z,10);assert.deepEqual(d.document.entities[0].faces,[[0,1,2,3]]);assert.equal(d.report.unsupportedByType['3DSOLID'],1);
});
test('external references are counted without following their paths; files containing only unsupported objects fail',()=>{
 const block=[...record('BLOCK',[2,'External'],[70,4],[10,0],[20,0],[1,'C:\\unrelated\\never-open.dwg']),...record('ENDBLK')];
 const d=load(file([...line([0,0],[1,1]),...record('INSERT',[2,'External'],[10,0],[20,0])],[],block));assert.equal(d.document.entities.length,1);assert.equal(d.report.unsupportedByType['INSERT-xref'],1);assert.throws(()=>load(file(record('3DSOLID',[1,'Owned unsupported']))),/no supported/);
});



test('source drawing linear and angular unit header fields preserve display choices without changing XYZ',()=>{
 const header=(linear,angular,precision=3)=>[0,'SECTION',2,'HEADER',9,'$INSUNITS',70,1,9,'$LUNITS',70,linear,9,'$LUPREC',70,precision,9,'$AUNITS',70,angular,9,'$AUPREC',70,2,0,'ENDSEC'].join('\n')+'\n';
 for(const [linear,angular,linearFormat,angularFormat]of [[4,0,'architectural','decimal-degrees'],[3,1,'engineering','dms'],[3,3,'engineering','radians']]){
  const d=load(header(linear,angular)+file(line([0,0],[1200,12]))).document;
  assert.equal(d.settings.units,'in');assert.equal(d.settings.linearFormat,linearFormat);assert.equal(d.settings.angularFormat,angularFormat);assert.equal(d.settings.angularPrecision,angularFormat==='dms'?0:2);assert.deepEqual(d.entities[0].end,{x:1200,y:12});
  if(linear===4)assert.equal(d.settings.fractionPrecision,3);
 }
});
test('unsupported survey-bearing, grad and scientific source displays report bounded fallback and retain geometry',()=>{
 const header=angular=>[0,'SECTION',2,'HEADER',9,'$LUNITS',70,1,9,'$AUNITS',70,angular,0,'ENDSEC'].join('\n')+'\n';
 const bearing=load(header(4)+file(line([0,0],[10,20])));assert.equal(bearing.document.settings.angularFormat,'dms');assert.ok(bearing.report.warnings.some(w=>/bearing/.test(w.message)));assert.ok(bearing.report.warnings.some(w=>/linear display/.test(w.message)));
 const grad=load(header(2)+file(line([0,0],[10,20])));assert.equal(grad.document.settings.angularFormat,'decimal-degrees');assert.ok(grad.report.warnings.some(w=>/angular display/.test(w.message)));assert.deepEqual(grad.document.entities[0].end,{x:10,y:20});
});

test('paper DXF retains positive nondefault LINE and LWPOLYLINE scale and leaves invalid values implicit',()=>{
 const scales=[.5,2,undefined,1,0,-2,'invalid','Infinity'];
 const style=scale=>[[330,paperOwner],[67,1],[410,paperSheet],[6,'DASHED'],[370,35],
  ...(scale===undefined?[]:[[48,scale]])];
 const imported=load(paperDrawing(scales.flatMap((scale,i)=>[
  ...record('LINE',...style(scale),[10,1],[20,2+i],[11,11],[21,2+i]),
  ...record('LWPOLYLINE',...style(scale),[70,128],[10,1],[20,20+i],[10,11],[20,20+i]),
 ]))).document;
 const entities=imported.layouts[0].entities;
 const expected=scales.flatMap((scale,i)=>Array(2).fill(i<2?scale:undefined));
 assert.deepEqual(entities.map(e=>e.dxfLinetypeScale),expected);
 assert.equal(imported.entities.length,0);
 assert.deepEqual(entities.map(e=>e.type),scales.flatMap(()=>['LINE','PLINE']));
 for (const [i,line] of entities.filter(e=>e.type==='LINE').entries()) {
  assert.deepEqual([line.start,line.end],[{x:1,y:2+i},{x:11,y:2+i}]);
 }
 for (const [i,polyline] of entities.filter(e=>e.type==='PLINE').entries()) {
  assert.deepEqual(polyline.points,[{x:1,y:20+i},{x:11,y:20+i}]);
  assert.equal(polyline.continuousLinetype,true);
  assert.equal(polyline.closed,false);
 }
 assert.ok(entities.every(e=>e.linetype==='dashed'&&e.lineweight===.35));
 const output=createEditor(imported).exportDXF();
 const encoded=readDXF(output).records.filter(row=>['LINE','LWPOLYLINE'].includes(row.type));
 assert.deepEqual(encoded.map(row=>row.groups.filter(([code])=>code===48).map(([,n])=>Number(n))),
  expected.map(scale=>scale===undefined?[]:[scale]));
 assert.deepEqual(load(output).document.layouts[0].entities.map(e=>e.dxfLinetypeScale),expected);
});

test('paper Canvas applies retained scale to direct and 2D viewport geometry',()=>{
 const app=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
 const start=app.indexOf('function entityDash(');
 const source=app.slice(start,app.indexOf('\nfunction setPaperView(',start));
 const measure=(entity,workspace='2d',override=[],drawingScale)=>Array.from(runInNewContext(source+'\nentityDash(entity,override);',{
  entity,override,currentLayout:()=>({id:'sheet'}),modelWorkspace:()=>workspace==='3d',
  paperView:()=>({scale:3}),layerFor:()=>({linetype:'dashed'}),
  renderingViewport:()=>null,state:()=>({settings:{dxfGlobalLinetypeScale:drawingScale}}),
 }));
 const line={type:'LINE',layoutId:'sheet',linetype:'dashed'};
 const polyline={type:'PLINE',linetype:'dashed',continuousLinetype:false};
 const paper=[line,polyline];
 assert.deepEqual(paper.map(entity=>measure(entity)),[[12,6],[12,6]]);
 assert.deepEqual(paper.map(entity=>measure({...entity,dxfLinetypeScale:2},'3d')),[[12,6],[12,6]]);
 assert.deepEqual(measure({...line,dxfLinetypeScale:2},'2d',[5,4]),[5,4]);
 assert.deepEqual(measure({type:'VIEWPORT',linetype:'hidden'},'2d',[],2),[6,3]);
 assert.deepEqual(measure({...line,dxfLinetypeScale:Number.MAX_VALUE}),[12,6]);
 const scales=[[.5,[6,3]],[2,[24,12]]];
 assert.deepEqual(scales.map(([scale])=>paper.map(entity=>measure({...entity,dxfLinetypeScale:scale}))),
  scales.map(([,pattern])=>[pattern,pattern]));
});

test('planar circle and wrapped arc exchange retains finite positive nondefault linetype scale',()=>{
 const values=[.5,2,undefined,1,0,-2,'invalid','Infinity'];
 const records=values.flatMap((scale,index)=>{
  const fields=[[6,'DASHED'],[370,35],[10,20+index],[20,40],[40,22],
   ...(scale===undefined?[]:[[48,scale]])];
  return [...record('CIRCLE',...fields),...record('ARC',...fields,[50,350],[51,25])];
 });
 const native=load(file(records)).document;
 const expected=values.flatMap((value,index)=>Array(2).fill(index<2?value:undefined));
 assert.deepEqual(native.entities.map(e=>e.dxfLinetypeScale),expected);
 assert.deepEqual(native.entities.map(e=>e.type),values.flatMap(()=>['CIRCLE','ARC']));
 assert.ok(native.entities.every(e=>e.radius===22&&e.linetype==='dashed'&&e.lineweight===.35));
 assert.ok(native.entities.filter(e=>e.type==='ARC').every(e=>e.startAngle===350&&e.sweepAngle===35));
 const output=createEditor(native).exportDXF();
 const tags=readDXF(output).records.filter(r=>['CIRCLE','ARC'].includes(r.type));
 assert.deepEqual(tags.map(row=>row.groups.filter(([code])=>code===48).map(([,n])=>Number(n))),
  expected.map(scale=>scale===undefined?[]:[scale]));
 const reopened=load(output).document;
 assert.deepEqual(reopened.entities.map(e=>e.dxfLinetypeScale),expected);
 for (const shape of native.entities.slice(0,2)) {
  for (const invalid of [0,-1,NaN,Infinity]) {
   assert.throws(()=>createEditor({entities:[{...shape,dxfLinetypeScale:invalid}]}),/positive and finite/);
  }
 }
});

test('curve linetype scale remains outside spatial and tessellated DXF shapes',()=>{
 const spatial=record('CIRCLE',[48,2],[10,0],[20,0],[30,5],[40,10]);
 const block=[...record('BLOCK',[2,'Ring'],[10,0],[20,0]),
  ...record('ARC',[48,.5],[10,0],[20,0],[40,10],[50,350],[51,25]),...record('ENDBLK')];
 const insert=record('INSERT',[2,'Ring'],[10,40],[20,20],[41,2],[42,1]);
 const {document,report}=load(file([...spatial,...insert],[],block));
 assert.deepEqual(document.entities.map(e=>e.type),['CIRCLE3D','PLINE']);
 assert.ok(document.entities.every(e=>e.dxfLinetypeScale===undefined));
 assert.ok(report.warnings.some(e=>e.message.includes('polygonal approximations')));
});

test('nondefault drawing-wide DXF linetype scale survives native and DXF reopen independently of group 48',()=>{
 const draw=entries=>[0,'SECTION',2,'HEADER',...entries,0,'ENDSEC'].join('\n')+'\n'+
  file(record('LINE',[48,.5],[6,'DASHED'],[10,1],[20,2],[11,11],[21,2]));
 const records=[[.5,[9,'$LTSCALE',40,.5]],[2,[9,'$LTSCALE',40,2]]];
 for (const [expected,input] of records) {
  const first=load(draw(input)).document;
  assert.equal(first.settings.dxfGlobalLinetypeScale,expected);
  assert.equal(first.entities[0].dxfLinetypeScale,.5);
  const native=createEditor(JSON.parse(createEditor(first).serialize()));
  const exported=native.exportDXF();
  assert.deepEqual(readDXF(exported).header.$LTSCALE,[[40,String(expected)]]);
  const roundtrip=load(exported).document;
  assert.equal(roundtrip.settings.dxfGlobalLinetypeScale,expected);
  assert.equal(roundtrip.entities[0].dxfLinetypeScale,.5);
 }
});

test('absent, default, invalid and ambiguous DXF linetype headers leave scale implicit',()=>{
 const draw=entries=>[0,'SECTION',2,'HEADER',...entries,0,'ENDSEC'].join('\n')+'\n'+file(line([0,0],[10,0]));
 const fields=[
  [],[9,'$LTSCALE',40,1],[9,'$LTSCALE',40,0],[9,'$LTSCALE',40,-1],
  [9,'$LTSCALE',40,'invalid'],[9,'$LTSCALE',40,'Infinity'],[9,'$LTSCALE',70,2],
  [9,'$LTSCALE',40,.5,9,'$LTSCALE',40,2],[9,'$LTSCALE',40,.5,40,2],
 ];
 for (const entry of fields) {
  const source=load(draw(entry)).document;
  assert.equal(source.settings.dxfGlobalLinetypeScale,undefined);
  assert.equal(readDXF(createEditor(source).exportDXF()).header.$LTSCALE,undefined);
  assert.deepEqual(source.entities[0].end,{x:10,y:0});
 }
});

test('native drawing linetype scale validates numeric input and normalizes one to the implicit default',()=>{
 assert.equal(createEditor({settings:{dxfGlobalLinetypeScale:1}}).state.settings.dxfGlobalLinetypeScale,undefined);
 for (const invalid of [0,-1,NaN,Infinity,'2',null]) {
  assert.throws(()=>createEditor({settings:{dxfGlobalLinetypeScale:invalid}}),/drawing linetype scale must be positive and finite/i);
 }
});

test('explicit DXF paper-space linetype scale survives native and both DXF exports',()=>{
 const draw=value=>[0,'SECTION',2,'HEADER',9,'$LTSCALE',40,2,9,'$PSLTSCALE',70,value,0,'ENDSEC'].join('\n')+'\n'+
  file(record('LINE',[48,.5],[6,'DASHED'],[10,1],[20,2],[11,11],[21,2]));
 for (const [value,expected] of [[0,0],[1,1],['  +01 ',1]]) {
  const first=load(draw(value)).document;
  assert.equal(first.settings.dxfPaperLinetypeScale,expected);
  assert.equal(first.settings.dxfGlobalLinetypeScale,2);
  const native=createEditor(JSON.parse(createEditor(first).serialize()));
  assert.equal(native.state.settings.dxfPaperLinetypeScale,expected);
  const exported=native.exportDXF();
  assert.deepEqual(readDXF(exported).header.$PSLTSCALE,[[70,String(expected)]]);
  const reopened=load(exported).document;
  assert.equal(reopened.settings.dxfPaperLinetypeScale,expected);
  assert.equal(reopened.settings.dxfGlobalLinetypeScale,2);
  assert.equal(reopened.entities[0].dxfLinetypeScale,.5);
  assert.deepEqual(readDXF(createEditor(reopened).exportDXF()).header.$PSLTSCALE,[[70,String(expected)]]);
 }
});

test('absent, invalid and ambiguous DXF paper-space scale stays implicit',()=>{
 const header='$PSLTSCALE';
 const draw=groups=>[0,'SECTION',2,'HEADER',...groups,0,'ENDSEC'].join('\n')+'\n'+file(line([0,0],[10,0]));
 const fields=[
  [],[9,header],[9,header,40,0],[9,header,70,2],[9,header,70,-1],[9,header,70,.5],
  [9,header,70,''],[9,header,70,'  '],[9,header,70,'1e0'],[9,header,70,'0x0'],
  [9,header,70,'NaN'],[9,header,70,'Infinity'],[9,header,70,'true'],
  [9,header,70,0,9,header,70,1],[9,header,70,0,9,header,70,0],[9,header,70,0,70,1],
 ];
 for (const groups of fields) {
  const source=load(draw(groups)).document;
  assert.equal(source.settings.dxfPaperLinetypeScale,undefined);
  assert.equal(readDXF(createEditor(source).exportDXF()).header.$PSLTSCALE,undefined);
  assert.deepEqual(source.entities[0].end,{x:10,y:0});
 }
});

test('native paper-space linetype scale requires a numeric mode when present',()=>{
 assert.equal(createEditor().state.settings.dxfPaperLinetypeScale,undefined);
 for (const invalid of [null,false,true,'0','1',2,-1,.5,NaN,Infinity]) {
  assert.throws(()=>createEditor({settings:{dxfPaperLinetypeScale:invalid}}),/paper-space linetype scale must be 0 or 1/i);
 }
});

const simpleLinetype=(name,elements,extra=[])=>record('LTYPE',[2,name],[70,0],[3,'Synthetic'],[72,65],
 [73,elements.length],[40,elements.reduce((sum,value)=>sum+Math.abs(value),0)],
 ...elements.flatMap(value=>[[49,value],[74,0]]),...extra);
const linetypeDrawing=(definitions)=>file([
 ...record('LINE',[8,'Named'],[6,'LOCAL_DOTS'],[48,.5],[10,0],[20,2],[11,10],[21,2]),
 ...line([0,0],[10,0],'Inherited'),
],[
 ...record('LAYER',[2,'Named'],[6,'CONTINUOUS']),
 ...record('LAYER',[2,'Inherited'],[6,'LOCAL_DOTS']),
 ...definitions,
]);

test('simple DXF linetype patterns and their referenced names persist through native and DXF reopen',()=>{
 const source=linetypeDrawing([...simpleLinetype('LOCAL_DOTS',[2,-1,0,-3]),...simpleLinetype('DASHED',[3,-6])]);
 const opened=load(source).document;
 const native=createEditor(JSON.parse(createEditor(opened).serialize()));
 const definitions=native.state.dxfLinetypes;
 assert.deepEqual(definitions.map(row=>[row.name,row.length,row.elements]),[
  ['LOCAL_DOTS',6,[2,-1,0,-3]],['DASHED',9,[3,-6]],
 ]);
 assert.equal(native.state.entities[0].dxfLinetype,'LOCAL_DOTS');
 assert.equal(native.state.entities[0].linetype,'continuous');
 assert.equal(native.state.entities[0].dxfLinetypeScale,.5);
 assert.equal(native.state.entities[1].linetype,undefined);
 assert.equal(native.state.layers.find(row=>row.name==='Inherited').dxfLinetype,'LOCAL_DOTS');
 const reopened=load(native.exportDXF()).document;
 assert.deepEqual(new Map(reopened.dxfLinetypes.map(row=>[row.name,row])),new Map(definitions.map(row=>[row.name,row])));
 assert.equal(reopened.entities[0].dxfLinetype,'LOCAL_DOTS');
 assert.equal(reopened.layers.find(row=>row.name==='Inherited').dxfLinetype,'LOCAL_DOTS');
});

test('invalid, duplicate and complex DXF linetype definitions use the existing fallback',()=>{
 const source=simpleLinetype('LOCAL_DOTS',[2,-1,0,-3]);
 const candidates=[
  [...source,...simpleLinetype('local_dots',[5,-1])],
  simpleLinetype('LOCAL_DOTS',[2,-1,0,-3],[[73,4]]),
  simpleLinetype('LOCAL_DOTS',[2,-1,0,-3],[[75,4]]),
  simpleLinetype('LOCAL_DOTS',[2,-1,0,-3],[[74,2]]),
  simpleLinetype('LOCAL_DOTS',[0,0]),
 ];
 for(const candidate of candidates) {
  const {document,report}=load(linetypeDrawing(candidate));
  assert.equal(document.dxfLinetypes,undefined);
  assert.equal(document.entities[0].dxfLinetype,undefined);
  assert.equal(document.entities[0].linetype,'continuous');
  assert.ok(report.warnings.some(row=>row.message.includes('Unsupported custom linetypes')));
 }
});

test('native linetype tables reject malformed data, duplicates and broken references',()=>{
 const valid={name:'LOCAL_DOTS',length:3,elements:[2,-1,0]};
 for(const invalid of [
  [{...valid,length:7}],[{...valid,length:Infinity}],[{...valid,elements:[2,'-1']}],
  [valid,{...valid,name:'local_dots'}],[{...valid,name:'BYLAYER'}],
 ])assert.throws(()=>createEditor({dxfLinetypes:invalid}),/linetype/i);
 assert.throws(()=>createEditor({layers:[{name:'0',dxfLinetype:'MISSING'}]}),/linetype/i);
 const editor=createEditor({dxfLinetypes:[{...valid,name:' LOCAL_DOTS '}]});
 assert.equal(editor.state.dxfLinetypes[0].name,'LOCAL_DOTS');
 assert.equal(editor.addLayer('Invalid',{dxfLinetype:'MISSING'}).ok,false);
 assert.equal(editor.addLayer('Existing',{dxfLinetype:' local_dots '}).ok,true);
 assert.equal(editor.state.layers.find(row=>row.name==='Existing').dxfLinetype,'LOCAL_DOTS');
});

test('ordinary linetype edits and geometry clipboard keep references consistent',()=>{
 const source=load(linetypeDrawing(simpleLinetype('LOCAL_DOTS',[2,-1,0,-3]))).document;
 const editor=createEditor(source);
 assert.equal(editor.select(editor.state.entities.map(row=>row.id)).ok,true);
 assert.equal(editor.copySelection().ok,true);
 const restored=createEditor();
 assert.equal(restored.setClipboard(editor.getClipboard()).ok,true);
 for (const command of ['PASTECLIP','30,20']) assert.equal(restored.execute(command).ok,true);
 assert.deepEqual(restored.state.dxfLinetypes,editor.state.dxfLinetypes);
 assert.equal(restored.state.entities[0].dxfLinetype,'LOCAL_DOTS');
 assert.equal(restored.state.layers.find(row=>row.name==='Inherited').dxfLinetype,'LOCAL_DOTS');
 assert.equal(restored.undo().ok,true);
 assert.deepEqual(restored.state.dxfLinetypes,[]);
 assert.equal(restored.redo().ok,true);
 assert.equal(load(restored.exportDXF()).document.entities[0].dxfLinetype,'LOCAL_DOTS');
 assert.equal(editor.select([editor.state.entities[0].id]).ok,true);
 assert.equal(editor.setSelectionProperties({linetype:'continuous'}).ok,true);
 assert.equal(editor.state.entities[0].dxfLinetype,undefined);
 assert.equal(editor.updateLayer('Inherited',{linetype:'continuous'}).ok,true);
 assert.equal(editor.state.layers.find(row=>row.name==='Inherited').dxfLinetype,undefined);
 assert.equal(editor.undo().ok,true);
 assert.equal(editor.state.layers.find(row=>row.name==='Inherited').dxfLinetype,'LOCAL_DOTS');
 assert.equal(editor.undo().ok,true);
 assert.equal(editor.state.entities[0].dxfLinetype,'LOCAL_DOTS');
});

test('2D Canvas resolves retained linetypes in direct views and both viewport modes',()=>{
 const app=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
 const cut=(first,last)=>app.slice(app.indexOf(first),app.indexOf(last,app.indexOf(first)));
 const draw=cut('function strokeVertexAlignedPolyline(','\nfunction gripPreview(');
 const dash=cut('function entityDash(','\nfunction setPaperView(');
 const core=import(new URL('../core.mjs',import.meta.url));
 return core.then(geometry=>{
  const layout={id:'sheet'};
  const document=load(linetypeDrawing([
   ...simpleLinetype('LOCAL_DOTS',[2,-1,0,-3]),...simpleLinetype('DASHED',[3,-6]),
  ])).document;
  document.settings.dxfGlobalLinetypeScale=2;
  const explicit=document.entities[0],inherited=document.entities[1];
  const stock={...explicit,linetype:'dashed',dxfLinetype:undefined};
  const control={...explicit,linetype:'continuous',dxfLinetype:undefined};
  const unsupported={...document,dxfLinetypes:[{name:'LOCAL_DOTS',length:5,elements:[1,1,-3]}]};
  function measure(entity,zoom,{documentState=document,sheet=null,viewport=null,is3D=false,override=[]}={}){
   let pattern=[],stroke;
   const caps=[];
   const strokes=[];
   const ctx={
    lineCap:'butt',lineDashOffset:0,save(){caps.push(this.lineCap);},restore(){this.lineCap=caps.pop();},
    setLineDash(values){pattern=Array.from(values);},beginPath(){},moveTo(){},lineTo(){},
    stroke(){stroke={pattern,cap:this.lineCap};strokes.push(stroke);},
   };
   runInNewContext(draw+'\n'+dash+'\nstrokeEntity(entity,{dash:override});',{
    ctx,entity,override,geometry,architectureOwner:()=>false,spatialCurve:()=>false,modelWorkspace:()=>is3D,
    pointsOf:v=>v.type==='PLINE'?v.points:[v.start,v.end],toScreen:p=>({x:p.x*zoom,y:p.y*zoom}),
    viewScale:()=>viewport?zoom*geometry.modelUnitMillimeters(documentState.settings)/viewport.scaleDenominator:zoom,
    finiteScreenPoint:()=>true,currentLayout:()=>sheet,paperView:()=>({scale:zoom}),renderingViewport:()=>viewport,
    layerFor:e=>documentState.layers.find(row=>row.name===e.layer),state:()=>documentState,inkFor:()=>'#111111',
   });
   assert.equal(ctx.lineCap,'butt');
   assert.equal(caps.length,0);
   return {stroke,strokes};
  }
  for(const zoom of [2,4]){
   assert.deepEqual(measure(explicit,zoom).stroke,{pattern:[2*zoom,zoom,0,3*zoom],cap:'round'});
   assert.deepEqual(measure(inherited,zoom).stroke,{pattern:[4*zoom,2*zoom,0,6*zoom],cap:'round'});
   assert.deepEqual(measure(stock,zoom).stroke,{pattern:[3*zoom,6*zoom],cap:'butt'});
   assert.deepEqual(measure(control,zoom).stroke,{pattern:[],cap:'butt'});
  }
  const aligned={...explicit,type:'PLINE',points:[{x:0,y:0},{x:30,y:0},{x:30,y:9}],continuousLinetype:false};
  assert.deepEqual(measure(aligned,2).strokes,[
   {pattern:[],cap:'butt'},{pattern:[4,2,0,6],cap:'round'},
  ]);
  assert.deepEqual(measure(explicit,2,{override:[5,4]}).stroke,{pattern:[5,4],cap:'butt'});
  for(const paperMode of [undefined,0,1]){
   const documentState={...document,settings:{...document.settings,dxfPaperLinetypeScale:paperMode}};
   for(const zoom of [2,4]){
    const paper={sheet:layout,documentState};
    assert.deepEqual(measure(explicit,zoom,paper).stroke,{pattern:[2*zoom,zoom,0,3*zoom],cap:'round'});
    assert.deepEqual(measure(inherited,zoom,paper).stroke,{pattern:[4*zoom,2*zoom,0,6*zoom],cap:'round'});
    assert.deepEqual(measure(stock,zoom,paper).stroke,{pattern:[3*zoom,6*zoom],cap:'butt'});
    assert.deepEqual(measure(control,zoom,paper).stroke,{pattern:[],cap:'butt'});
   }
   for(const scaleDenominator of [1,2]){
    const context={sheet:layout,documentState,viewport:{scaleDenominator}};
    if(paperMode===0){
     const expectedCanvas=2/scaleDenominator;
     assert.deepEqual(measure(explicit,2,context).stroke,{pattern:[2,1,0,3].map(v=>v*expectedCanvas),cap:'round'});
     assert.deepEqual(measure(inherited,2,context).stroke,{pattern:[4,2,0,6].map(v=>v*expectedCanvas),cap:'round'});
     assert.deepEqual(measure(stock,2,context).stroke,{pattern:[3,6].map(v=>v*expectedCanvas),cap:'butt'});
     const cmState={...documentState,settings:{...documentState.settings,units:'cm'}};
     const cm={...context,documentState:cmState};
     assert.deepEqual(measure(explicit,2,cm).stroke,{pattern:[20,10,0,30].map(v=>v*expectedCanvas),cap:'round'});
     assert.deepEqual(measure(explicit,2,{...cm,override:[5,4]}).stroke,{pattern:[5,4],cap:'butt'});
     continue;
    }
    assert.deepEqual(measure(explicit,2,context).stroke,{pattern:[4,2,0,6],cap:'round'});
    assert.deepEqual(measure(inherited,2,context).stroke,{pattern:[8,4,0,12],cap:'round'});
    assert.deepEqual(measure(stock,2,context).stroke,{pattern:[6,12],cap:'butt'});
    assert.deepEqual(measure(control,2,context).stroke,{pattern:[],cap:'butt'});
    assert.deepEqual(measure(explicit,2,{...context,override:[5,4]}).stroke,{pattern:[5,4],cap:'butt'});
   }
  }
  assert.deepEqual(measure(aligned,2,{sheet:layout}).strokes,[
   {pattern:[],cap:'butt'},{pattern:[4,2,0,6],cap:'round'},
  ]);
  const overflow={...document,settings:{...document.settings,dxfGlobalLinetypeScale:Number.MAX_VALUE}};
  assert.deepEqual(measure(explicit,4,{sheet:layout,documentState:overflow}).stroke,{pattern:[],cap:'butt'});
  assert.deepEqual(measure(explicit,2,{is3D:true}).stroke,{pattern:[],cap:'butt'});
  assert.deepEqual(measure(explicit,2,{documentState:unsupported}).stroke,{pattern:[],cap:'butt'});
  assert.deepEqual(measure(explicit,2,{documentState:{...document,settings:{dxfGlobalLinetypeScale:Number.MAX_VALUE}}}).stroke,{pattern:[],cap:'butt'});
 });
});

const dwgLayerMetadata=(names=['0'])=>readDWGMetadata(JSON.stringify({created_by:'LibreDWG 0.13.4',FILEHEADER:{version:'AC1032'},OBJECTS:names.map(name=>({object:'LAYER',name,flag0:1008}))}));

test('converted DWG imports keep standalone negative-Z MTEXT anchors',()=>{
 const raw=file(record('MTEXT',[10,12],[20,7],[40,2],[41,28],[71,1],[1,'PLANAR MTEXT'],[50,0],[11,0.6],[21,0.8],[230,-1]));
 const imported=importDXF(raw,{dwgMetadata:dwgLayerMetadata()});
 const [text]=JSON.parse(imported.text).entities;
 assert.deepEqual([text.type,text.text,text.position],['MTEXT','PLANAR MTEXT',{x:12,y:7}]);
 assert.ok(Math.abs(text.rotation*Math.PI/180-Math.atan2(0.8,0.6))<1e-9);
 assert.equal(imported.report.unsupportedEntities,0);
 assert.equal(imported.report.warnings.find(row=>row.message.includes('text-up direction reversed'))?.count??0,1);
});

test('converted DWG imports honor paper placements, owned viewport clips and explicit TILEMODE',()=>{
 const sheets=[{name:'First sheet',owner:'30'},{name:'Designated sheet',owner:'31'}];
 const header=[9,'$TILEMODE',70,0];
 const tables=sheets.flatMap(({owner},index)=>record('BLOCK_RECORD',[5,owner],[2,['*Paper_Space0','*Paper_Space'][index]]));
 const entities=[...line([0,0],[20,10]),...sheets.flatMap(({name,owner})=>
  record('LINE',[330,owner],[67,1],[410,name],[10,10],[20,20],[11,35],[21,20]))];
 const layouts=sheets.flatMap(({name,owner},index)=>record('LAYOUT',[100,'AcDbPlotSettings'],
  [44,297],[45,210],[72,1],[100,'AcDbLayout'],[1,name],[71,index+1],[330,owner]));
 const drawing=[0,'SECTION',2,'HEADER',...header,0,'ENDSEC',0,'SECTION',2,'TABLES',...tables,0,'ENDSEC',
  0,'SECTION',2,'ENTITIES',...entities,0,'ENDSEC',0,'SECTION',2,'OBJECTS',...layouts,
  0,'ENDSEC',0,'EOF',''].join('\n');
 const imported=importDXF(drawing,{dwgMetadata:dwgLayerMetadata()});
 const document=JSON.parse(imported.text);
 assert.equal(document.activeSpace,'paper');
 assert.equal(document.layouts.find(layout=>layout.id===document.activeLayoutId)?.name,'Designated sheet');
 assert.deepEqual(imported.report.paperLayouts.map(layout=>layout.entities),[1,1]);

 const boundary=[{x:10,y:15},{x:90,y:15},{x:90,y:75},{x:65,y:75},{x:65,y:45},{x:40,y:45},{x:40,y:75},{x:10,y:75}];
 const clipTables=[...record('LAYER',[2,'Clip helper'],[62,7],[290,0]),...record('LAYER',[2,'Clip outline'],[62,7],[290,1]),
  ...record('BLOCK_RECORD',[5,'30'],[2,'*Paper_Space0']),...record('BLOCK_RECORD',[5,'31'],[2,'*Paper_Space'])];
 const clipLayout=(name,owner,order,pointer)=>record('LAYOUT',[100,'AcDbPlotSettings'],
  [44,297],[45,210],[72,1],[100,'AcDbLayout'],[1,name],[71,order],[330,owner],...(pointer?[[331,pointer]]:[]));
 const clip=record('LWPOLYLINE',[5,'52'],[330,'31'],[67,1],[410,'Clipped sheet'],[8,'Clip helper'],[90,boundary.length],[70,1],
  ...boundary.flatMap(({x,y})=>[[10,x],[20,y]]));
 const view=record('VIEWPORT',[5,'51'],[330,'31'],[67,1],[410,'Clipped sheet'],[68,1],[69,2],[10,50],[20,45],[40,80],[41,60],
  [16,0],[26,0],[36,1],[17,-220],[27,350],[45,600],[90,65536],[340,'52']);
 const clipped=[0,'SECTION',2,'HEADER',9,'$TILEMODE',70,0,9,'$INSUNITS',70,4,0,'ENDSEC',
  0,'SECTION',2,'TABLES',...clipTables,0,'ENDSEC',
  0,'SECTION',2,'ENTITIES',...line([-15,20],[40,95]),...record('LINE',[330,'31'],[67,1],[410,'Clipped sheet'],[10,20],[20,30],[11,60],[21,30]),...clip,...view,0,'ENDSEC',
  0,'SECTION',2,'OBJECTS',...clipLayout('Other sheet','30',1),...clipLayout('Clipped sheet','31',2,'51'),
  0,'ENDSEC',0,'EOF',''].join('\n');
 const clippedImport=importDXF(clipped,{dwgMetadata:dwgLayerMetadata(['0','Clip helper','Clip outline'])});
 const clippedSheet=JSON.parse(clippedImport.text).layouts.find(item=>item.name==='Clipped sheet');
 assert.equal(clippedSheet.viewports.length,1);
 assert.ok(Array.isArray(clippedSheet.viewports[0].boundary)&&clippedSheet.viewports[0].boundary.length>=3);
});

test('converted DWG viewport-only paper content is accepted',()=>{
 const imported=importDXF(paperDrawing([...paperViewport(1),...paperViewport(4)]),{dwgMetadata:dwgLayerMetadata()});
 assert.equal(imported.report.importedEntities,0);
 assert.equal(imported.report.paperLayouts[0].viewports,1);
});

test('missing and unmapped $INSUNITS warn and fall back to unitless',()=>{
 const missing=importDXF([0,'SECTION',2,'HEADER',0,'ENDSEC',0,'SECTION',2,'ENTITIES',...line([0,0],[10,0]),0,'ENDSEC',0,'EOF',''].join('\n'));
 assert.equal(JSON.parse(missing.text).settings.units,'unitless');
 const missingWarning=missing.report.warnings.find(row=>row.message.includes('$INSUNITS'));
 assert.match(missingWarning.message,/missing/);
 assert.match(missingWarning.message,/unitless/);

 const unmapped=importDXF([0,'SECTION',2,'HEADER',9,'$INSUNITS',70,7,0,'ENDSEC',0,'SECTION',2,'ENTITIES',...line([0,0],[10,0]),0,'ENDSEC',0,'EOF',''].join('\n'));
 assert.equal(JSON.parse(unmapped.text).settings.units,'unitless');
 const unmappedWarning=unmapped.report.warnings.find(row=>row.message.includes('$INSUNITS'));
 assert.match(unmappedWarning.message,/7/);
 assert.match(unmappedWarning.message,/unitless/);

 const mapped=importDXF([0,'SECTION',2,'HEADER',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES',...line([0,0],[10,0]),0,'ENDSEC',0,'EOF',''].join('\n'));
 assert.equal(JSON.parse(mapped.text).settings.units,'mm');
 assert.equal(mapped.report.warnings.find(row=>row.message.includes('$INSUNITS')),undefined);
});
