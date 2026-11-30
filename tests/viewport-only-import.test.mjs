import {test} from 'node:test';
import assert from 'node:assert/strict';
import {importDXF} from '../dwg-import.mjs';
import {createEditor} from '../core.mjs';
import {viewportOnlyDXF,PAPER_SENTINEL} from './viewport-only-fixture.mjs';

const load=options=>{const result=importDXF(viewportOnlyDXF(options));return{...result,document:JSON.parse(result.text)};};
const sheet=(result,name='Sheet A')=>{const found=result.document.layouts.find(row=>row.name===name);assert.ok(found,`Missing ${name}`);return found;};
const modelRuler=result=>{assert.equal(result.document.settings.units,'mm');assert.equal(result.document.entities.length,1);assert.equal(result.document.entities[0].type,'LINE');assert.deepEqual(result.document.entities[0].start,{x:-20,y:15});assert.deepEqual(result.document.entities[0].end,{x:80,y:15});};
function checkA(result,{sentinel=false}={}){
 const layout=sheet(result);assert.deepEqual(layout.paper,{size:'Custom',orientation:'landscape',widthMm:420,heightMm:297});
 assert.equal(layout.entities.length,sentinel?1:0);assert.equal(layout.viewports.length,1);const view=layout.viewports[0];
 // Independent arithmetic: (150,110)-(200,100)/2=(50,60);
 // Top target+(DCS center)=(100+25,200-15,0); 400mm/100mm=4.
 assert.equal(view.id,'viewport-51');assert.deepEqual(view.frame,{x:50,y:60,width:200,height:100});assert.deepEqual(view.modelCenter,{x:125,y:185,z:0});assert.equal(view.scaleDenominator,4);assert.equal(view.locked,true);assert.equal(view.workspace,'2d');assert.equal(view.plotBorder,false);
 assert.equal(result.report.modelSpaceOnly,false);assert.equal(result.report.unsupportedEntities,0);
 const report=result.report.paperLayouts.find(row=>row.name==='Sheet A');assert.equal(report.viewports,1);assert.equal(report.entities,sentinel?1:0);
 if(sentinel){assert.equal(layout.entities[0].type,'LINE');assert.deepEqual(layout.entities[0].start,{x:10,y:20});assert.deepEqual(layout.entities[0].end,{x:20,y:20});}
 return layout;
}

test('paired independent ASCII inputs differ only by one paper LINE',()=>{
 const bare=viewportOnlyDXF(),control=viewportOnlyDXF({sentinel:true});assert.equal(control.split(PAPER_SENTINEL).length,2);assert.equal(control.replace(PAPER_SENTINEL,''),bare);assert.ok(bare.includes('$ACADVER\n1\nAC1018\n'));
});
test('paper LINE control retains literal ruler, sheet, viewport and scale',()=>{const result=load({sentinel:true});modelRuler(result);checkA(result,{sentinel:true});});
test('viewport-only layout retains the same literal geometry without a paper LINE',()=>{const result=load();modelRuler(result);checkA(result);assert.equal(result.document.layouts.length,1);});
test('floating viewport alone is paper content even without an overall navigation viewport',()=>{const result=load({overall:false});modelRuler(result);checkA(result);});
test('viewport-only paper drawing needs no model entity to survive import',()=>{const result=load({model:false});assert.deepEqual(result.document.entities,[]);checkA(result);});
test('adding a paper sentinel changes only paper entities, never viewport properties',()=>{
 const bare=load(),control=load({sentinel:true});checkA(bare);checkA(control,{sentinel:true});assert.deepEqual(sheet(bare).viewports,sheet(control).viewports);assert.deepEqual(bare.document.entities,control.document.entities);
});
test('inactive BLOCKS viewport-only sheet keeps its own ownership, geometry and tab order',()=>{
 const result=load({secondLayout:true,sentinel:true});modelRuler(result);checkA(result,{sentinel:true});assert.deepEqual(result.document.layouts.map(row=>row.name),['Sheet B','Sheet A']);
 const b=sheet(result,'Sheet B');assert.deepEqual(b.paper,{size:'Custom',orientation:'landscape',widthMm:297,heightMm:210});assert.deepEqual(b.entities,[]);assert.equal(b.viewports.length,1);const v=b.viewports[0];
 // Independent B: (90,80)-(120,60)/2=(30,50), target+center=(-210,80,0),600/60=10.
 assert.equal(v.id,'viewport-52');assert.deepEqual(v.frame,{x:30,y:50,width:120,height:60});assert.deepEqual(v.modelCenter,{x:-210,y:80,z:0});assert.equal(v.scaleDenominator,10);assert.equal(v.locked,true);
 assert.deepEqual(result.report.paperLayouts.map(row=>[row.name,row.entities,row.viewports]),[['Sheet B',0,1],['Sheet A',1,1]]);
});
test('two viewport-only layouts never borrow floating views from one another',()=>{const result=load({secondLayout:true});modelRuler(result);checkA(result);assert.deepEqual(result.document.layouts.map(row=>[row.name,row.viewports.map(v=>v.id)]),[['Sheet B',['viewport-52']],['Sheet A',['viewport-51']]]);});
test('persisted owner alone attributes active and inactive records without group410',()=>{const result=load({secondLayout:true,ownership:'owner-only'});checkA(result);assert.equal(sheet(result,'Sheet B').viewports[0].id,'viewport-52');});
test('compatibility: layout-name fallback remains supported when entity owner is absent',()=>{const result=load({ownership:'name-only'});modelRuler(result);checkA(result);});
test('unrelated owner and layout name cannot donate a viewport to this sheet',()=>{const result=load({ownership:'unrelated'});modelRuler(result);assert.deepEqual(result.report.paperLayouts,[]);});
test('an overall navigation viewport alone does not supply editable paper content',()=>{
 const result=load({navigationOnly:true});modelRuler(result);
 assert.deepEqual(result.document.layouts,[]);assert.deepEqual(result.report.paperLayouts,[]);assert.equal(result.report.modelSpaceOnly,true);
});
test('an overall navigation viewport remains distinct from floating views on a retained sheet',()=>{
 const result=load({navigationOnly:true,sentinel:true});modelRuler(result);
 const layout=sheet(result);assert.deepEqual(layout.paper,{size:'Custom',orientation:'landscape',widthMm:420,heightMm:297});
 assert.deepEqual(layout.viewports,[]);assert.equal(layout.entities.length,1);
 assert.equal(layout.entities[0].type,'LINE');assert.deepEqual(layout.entities[0].start,{x:10,y:20});assert.deepEqual(layout.entities[0].end,{x:20,y:20});
 assert.equal(result.report.paperLayouts[0].viewports,0);
 assert.ok(result.report.warnings.some(row=>row.message.includes('overall paper navigation viewport')));
});
test('a layout with no owned records retains the existing omission behavior',()=>{const result=load({noPaperRecords:true});modelRuler(result);assert.deepEqual(result.report.paperLayouts,[]);});
for(const [label,option,parameter] of [
 ['zero view direction','badDirection',/view direction/i],
 ['zero paper width','badFrame',/paper-space width/i],
]){
 for(const sentinel of [false,true])test('invalid floating viewport '+label+' keeps Sheet A, paper line='+sentinel,()=>{
  const result=load({[option]:true,sentinel});modelRuler(result);
  const layout=sheet(result);
  assert.deepEqual(layout.paper,{size:'Custom',orientation:'landscape',widthMm:420,heightMm:297});
  assert.deepEqual(layout.viewports,[]);
  assert.equal(layout.entities.length,Number(sentinel));
  if(sentinel)assert.deepEqual(layout.entities[0].start,{x:10,y:20});
  assert.equal(result.report.modelSpaceOnly,false);
  assert.deepEqual(result.report.unsupportedByType,{VIEWPORT:1});
  assert.equal(result.report.unsupportedEntities,1);
  assert.ok(result.report.warnings.some(row=>row.count===1&&row.message.includes('Sheet A')&&
   parameter.test(row.message)&&row.message.includes('replacement')),JSON.stringify(result.report.warnings));
 });
}
test('a malformed viewport alone still does not supply usable drawing content',()=>{
 for(const option of ['badDirection','badFrame']){
  assert.throws(()=>load({[option]:true,model:false}),{code:'DXF_NO_EDITABLE_CONTENT'});
 }
});
test('a replacement on a recovered sheet survives undo, redo, native save and DXF reopen',()=>{
 const result=load({badDirection:true});modelRuler(result);
 const saved=createEditor(result.document).serialize();
 const editor=createEditor(JSON.parse(saved));
 const recover=()=>JSON.parse(editor.serialize()).layouts.find(layout=>layout.name==='Sheet A');
 const layout=recover();
 assert.ok(layout);
 assert.deepEqual(layout.viewports,[]);
 const frame={x:50,y:60,width:200,height:100},modelCenter={x:125,y:185,z:0};
 assert.equal(editor.addViewport(layout.id,frame,{modelCenter,scaleDenominator:4,plotBorder:false}).ok,true);
 assert.equal(editor.undo().ok,true);
 assert.deepEqual(recover().viewports,[]);
 assert.equal(editor.redo().ok,true);
 const replacement=JSON.parse(editor.serialize());
 assert.equal(replacement.layouts[0].viewports.length,1);
 const native=createEditor(replacement);
 assert.deepEqual(JSON.parse(native.serialize()),replacement);
 const exported=importDXF(native.exportDXF());
 const reimported={...exported,document:JSON.parse(exported.text)};
 modelRuler(reimported);
 const [reopened]=sheet(reimported).viewports;
 assert.deepEqual(reopened.frame,frame);
 assert.deepEqual(reopened.modelCenter,modelCenter);
 assert.equal(reopened.scaleDenominator,4);
});
test('native document serialization and source reopen preserve viewport-only layouts and exact model geometry',()=>{const result=load({secondLayout:true});checkA(result);const editor=createEditor();assert.equal(editor.importJSON(result.text).ok,true);const saved=editor.serialize();assert.deepEqual(JSON.parse(saved),result.document);assert.deepEqual(JSON.parse(createEditor(JSON.parse(saved)).serialize()),result.document);});
