import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEditor} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';

const record=(type,...groups)=>[0,type,...groups.flat()];
const file=(entities,ending='\n')=>[0,'SECTION',2,'ENTITIES',...entities,0,'ENDSEC',0,'EOF'].join(ending)+ending;
const load=source=>{const imported=importDXF(source);return{...imported,document:JSON.parse(imported.text)};};
const reopen=document=>createEditor(JSON.parse(createEditor(document).serialize()));

test('DXF export and reimport retain paper layouts, viewport locks and model centers',()=>{
 const editor=createEditor({settings:{units:'mm'},entities:[{id:'model-line',type:'LINE',layer:'0',start:{x:0,y:0},end:{x:40,y:10}}]});
 const sheets=['Sheet A','Sheet B'].map(name=>{
  const sheet=editor.addLayout(name);
  assert.equal(sheet.ok,true);
  assert.equal(editor.setSpace('paper',sheet.layoutId).ok,true);
  for(const token of ['LINE','10,20','35,20',''])assert.equal(editor.execute(token).ok,true,token);
  const viewport=editor.addViewport(sheet.layoutId,{x:50,y:55,width:120,height:60},{modelCenter:{x:name==='Sheet A'?200:600,y:400,z:0},scaleDenominator:20,locked:name==='Sheet A'});
  assert.equal(viewport.ok,true);
  return sheet.layoutId;
 });
 const exported=reopen(JSON.parse(editor.serialize())).exportDXF();
 const imported=load(exported).document;
 assert.deepEqual(imported.layouts.map(layout=>layout.name),['Sheet A','Sheet B']);
 assert.deepEqual(imported.layouts.map(layout=>[layout.entities.length,layout.viewports[0].locked,layout.viewports[0].modelCenter.x]),[[1,true,200],[1,false,600]]);
 assert.equal(imported.entities.length,1);
 assert.equal(sheets.length,2);
});

test('DXF export and reimport retain the selected model viewport and its owning paper layout',()=>{
 const editor=createEditor({settings:{units:'mm'},entities:[{id:'model-line',type:'LINE',layer:'0',start:{x:-15,y:20},end:{x:40,y:95}}]});
 const first=editor.addLayout('Sheet A');
 const second=editor.addLayout('Sheet B');
 assert.ok(first.ok&&second.ok);
 const centers=[{x:200,y:400,z:0},{x:600,y:550,z:0}];
 for(const [index,center] of centers.entries()){
  assert.equal(editor.addViewport(second.layoutId,{x:20+index*120,y:45,width:100,height:60},{modelCenter:center,scaleDenominator:20,locked:index===0}).ok,true);
 }
 for(const [index,layout] of [first,second].entries()){
  assert.equal(editor.setSpace('paper',layout.layoutId).ok,true);
  for(const token of ['LINE',`${10+index},20`,'35,20',''])assert.equal(editor.execute(token).ok,true,token);
 }
 const selected=editor.state.layouts[1].viewports[1];
 assert.equal(editor.setSpace('model',second.layoutId,selected.id).ok,true);
 const exported=reopen(JSON.parse(editor.serialize())).exportDXF();
 assert.deepEqual(readDXF(exported).header.$TILEMODE,[[70,'0']]);
 const document=load(exported).document;
 assert.equal(document.activeSpace,'model');
 assert.equal(document.activeLayoutId,document.layouts[1].id);
 assert.equal(document.activeViewportId,document.layouts[1].viewports[1].id);
 assert.deepEqual(document.layouts[1].viewports.map(viewport=>viewport.modelCenter),centers);
 assert.deepEqual(document.layouts[1].viewports.map(viewport=>viewport.locked),[true,false]);
});

test('DXF export and reimport retain nondefault entity and drawing linetype scales',()=>{
 const source=[0,'SECTION',2,'HEADER',9,'$INSUNITS',70,4,9,'$LTSCALE',40,2,0,'ENDSEC',0,'SECTION',2,'ENTITIES',...record('LINE',[6,'DASHED'],[48,.5],[10,1],[20,2],[11,11],[21,2]),0,'ENDSEC',0,'EOF',''].join('\n');
 const first=load(source).document;
 assert.equal(first.settings.dxfGlobalLinetypeScale,2);
 assert.equal(first.entities[0].dxfLinetypeScale,.5);
 const exported=reopen(first).exportDXF();
 assert.deepEqual(readDXF(exported).header.$LTSCALE,[[40,'2']]);
 const roundtrip=load(exported).document;
 assert.equal(roundtrip.settings.dxfGlobalLinetypeScale,2);
 assert.equal(roundtrip.entities[0].dxfLinetypeScale,.5);
});

test('DXF export and reimport retain standalone negative-Z MTEXT world anchors',()=>{
 const raw=file(record('MTEXT',[10,12],[20,7],[40,2],[41,28],[71,1],[1,'PLANAR MTEXT'],[50,0],[11,0.6],[21,0.8],[230,-1]));
 const imported=load(raw);
 const exported=load(reopen(imported.document).exportDXF());
 for(const entities of [imported.document.entities,exported.document.entities]){
  assert.equal(entities.length,1);
  assert.deepEqual([entities[0].type,entities[0].text,entities[0].position],['MTEXT','PLANAR MTEXT',{x:12,y:7}]);
  const radians=entities[0].rotation*Math.PI/180;
  assert.ok(Math.abs(Math.cos(radians)-0.6)<1e-9&&Math.abs(Math.sin(radians)-0.8)<1e-9);
 }
});
