import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor} from '../core.mjs';
import {importDXF} from '../dwg-import.mjs';

const classes=['LINE','CIRCLE','ARC','ELLIPSE','PLINE','TEXT','MTEXT','INSERT','HATCH','DIMENSION'];
const layers=['Control','OwnerOnly','FullyMarked'].map(name=>({name,color:'#336699',visible:true,locked:false,lineweight:.25}));
const entity=(type,layer,x)=>{
 const common={id:layer,layer,type};
 if(type==='LINE')return {...common,start:{x,y:20},end:{x:x+12,y:20}};
 if(type==='CIRCLE')return {...common,center:{x,y:20},radius:4};
 if(type==='ARC')return {...common,center:{x,y:20},radius:4,startAngle:30,sweepAngle:100};
 if(type==='ELLIPSE')return {...common,center:{x,y:20},major:{x:8,y:3},ratio:.5};
 if(type==='PLINE')return {...common,points:[{x,y:20},{x:x+12,y:20},{x:x+8,y:28}],closed:true};
 if(type==='TEXT'||type==='MTEXT')return {...common,position:{x,y:20},text:layer,height:2,rotation:0,style:'Standard',...(type==='MTEXT'?{width:20}:{})};
 if(type==='INSERT')return {...common,blockName:'Part',position:{x,y:20},scale:1,rotation:0};
 if(type==='HATCH')return {...common,boundary:{type:'PLINE',points:[{x,y:20},{x:x+12,y:20},{x:x+8,y:28}],closed:true},pattern:'solid',angle:0,spacing:1,origin:{x,y:20}};
 return {...common,kind:'linear',p1:{x,y:20},p2:{x:x+12,y:20},placement:{x:x+5,y:30},axisAngle:0,scale:1,style:'Standard'};
};
// Begin with a valid native-exported drawing, then remove only redundant paper
// flags from one source record. Independent tests also use literal external pairs.
function fixture(type){
 const editor=createEditor({layers,entities:[entity(type,'Control',10)],blocks:[{name:'Part',base:{x:0,y:0},entities:[{id:'part-line',type:'LINE',layer:'0',start:{x:0,y:0},end:{x:12,y:0}}]}],layouts:[{id:'sheet',name:'Sheet',entities:[entity(type,'OwnerOnly',60),entity(type,'FullyMarked',110)],viewports:[]}]});
 return rewrite(editor.exportDXF(),record=>value(record,8)==='OwnerOnly'?record.filter(([c])=>c!==67&&c!==410):record);
}
const value=(groups,code)=>groups.find(([c])=>c===code)?.[1];
function rewrite(source,change){
 const rows=source.trimEnd().split(/\r?\n/),out=[];let record=[];
 const flush=()=>{if(record.length)out.push(...change(record));record=[];};
 for(let i=0;i<rows.length;i+=2){const pair=[Number(rows[i]),rows[i+1]];if(pair[0]===0)flush();record.push(pair);}flush();
 return out.flat().join('\n')+'\n';
}
const load=source=>{const result=importDXF(source);return {...result,document:JSON.parse(result.text)};};
const checkThree=result=>{
 assert.equal(result.document.entities.length,1);assert.equal(result.document.entities[0].layer,'Control');
 assert.equal(result.document.layouts.length,1);assert.deepEqual(result.document.layouts[0].entities.map(e=>e.layer).sort(),['FullyMarked','OwnerOnly']);
 assert.equal(result.report.importedEntities,3);assert.equal(result.report.unsupportedEntities,0);assert.equal(result.report.modelSourceEntities,1);
};
for(const type of classes){
 test(`${type}: owner-only paper source has one placement and survives native/DXF reopen`,()=>{
  const result=load(fixture(type));checkThree(result);const e=createEditor(result.document),native=createEditor(JSON.parse(e.serialize()));assert.deepEqual(native.state.entities,e.state.entities);checkThree(load(e.exportDXF()));
 });
 test(`${type}: a non-layout owner without paper hints remains in Model`,()=>{
  const source=rewrite(fixture(type),r=>value(r,8)==='OwnerOnly'?r.map(([c,v])=>[c,c===330?'DEAD':v]):r),r=load(source);
  assert.equal(r.document.entities.length,2);assert.equal(r.document.layouts[0].entities.length,1);assert.equal(r.report.importedEntities,3);
 });
 test(`${type}: duplicate layout owner refuses paper placement instead of duplicating`,()=>{
  const source=rewrite(fixture(type),r=>value(r,0)==='LAYOUT'&&r.some(([c,v])=>c===1&&v==='Sheet')?[...r,...r.map(([c,v])=>[c,c===1?'Other Sheet':c===5?'F0':v])]:r),r=load(source);
  assert.equal(r.document.entities.length,1);assert.equal(r.report.importedEntities,1);assert.ok(r.report.unsupportedEntities>=2);assert.ok(r.report.warnings.length);
 });
}
test('legacy name-only LINE sheet placement is preserved, with no Model fallback',()=>{
 const source=rewrite(fixture('LINE'),r=>value(r,8)==='OwnerOnly'?[...r.filter(([c])=>c!==330),[67,'1'],[410,'Sheet']]:r);checkThree(load(source));
});
test('contradictory paper owner and Model tab are refused once',()=>{
 const source=rewrite(fixture('LINE'),r=>value(r,8)==='OwnerOnly'?[...r,[67,'0'],[410,'Model']]:r),r=load(source);
 assert.equal(r.document.entities.length,1);assert.equal(r.document.layouts[0].entities.length,1);assert.equal(r.report.importedEntities,2);assert.equal(r.report.unsupportedEntities,1);
});

test('HATCH geometry boundary references are distinct from its common entity owner',()=>{
 const source=rewrite(fixture('HATCH'),r=>value(r,8)==='OwnerOnly'?[...r.map(([c,v])=>[c,c===97?'1':v]),[330,'AB']]:r);
 checkThree(load(source));
});
test('reactor handles do not turn ordinary Model geometry into a paper owner claim',()=>{
 const source=rewrite(fixture('LINE'),r=>{
  if(value(r,8)!=='OwnerOnly')return r;
  const owner=value(r,330);return [r[0],[102,'{ACAD_REACTORS'],[330,owner],[102,'}'],...r.slice(1).filter(([c])=>c!==330)];
 });
 const r=load(source);assert.equal(r.document.entities.length,2);assert.equal(r.document.layouts[0].entities.length,1);assert.equal(r.report.importedEntities,3);assert.equal(r.report.unsupportedEntities,0);
});

test('overwritten same-name physical block members cannot masquerade as detached paper records',()=>{
 const original=fixture('LINE');let paperOwner;
 rewrite(original,r=>{if(value(r,8)==='OwnerOnly')paperOwner=value(r,330);return r;});assert.ok(paperOwner);
 const source=rewrite(original,r=>value(r,0)==='BLOCK'&&value(r,2)==='Part'?[
  [0,'BLOCK'],[2,'Part'],[330,value(r,330)],[10,'0'],[20,'0'],[30,'0'],
  [0,'LINE'],[5,'D1'],[330,paperOwner],[8,'ForgedPaper'],[10,'15'],[20,'80'],[11,'25'],[21,'80'],
  [0,'ENDBLK'],[330,value(r,330)],...r,
 ]:r),result=load(source);
 assert.equal(result.document.entities.length,1);assert.equal(result.document.layouts[0].entities.length,2);assert.equal(result.report.importedEntities,3);assert.equal(result.report.unsupportedByType.LINE,1);
});
test('owner-only legacy POLYLINE carries its structural children onto exactly one sheet',()=>{
 const source=rewrite(fixture('PLINE'),r=>value(r,8)==='OwnerOnly'?[
  [0,'POLYLINE'],[5,'AC'],[330,value(r,330)],[8,'OwnerOnly'],[70,'1'],[10,'0'],[20,'0'],[30,'0'],
  ...[[60,20],[72,20],[68,28]].flatMap(([x,y])=>[[0,'VERTEX'],[330,'AC'],[10,String(x)],[20,String(y)],[30,'0']]),
  [0,'SEQEND'],[330,'AC'],
 ]:r);const result=load(source);checkThree(result);
 assert.deepEqual(result.document.layouts[0].entities.find(e=>e.layer==='OwnerOnly').points,[{x:60,y:20},{x:72,y:20},{x:68,y:28}]);
});
test('owner-only viewport and clipping records use the same paper placement as ordinary geometry',()=>{
 const editor=createEditor({entities:[{id:'model',type:'LINE',start:{x:0,y:0},end:{x:30,y:0}}]});
 const added=editor.addLayout('Owner-only clip');assert.equal(added.ok,true);
 assert.equal(editor.setSpace('paper',added.layoutId).ok,true);
 for(const token of ['LINE','20,30','40,30',''])assert.equal(editor.execute(token).ok,true);
 const boundary=[{x:10,y:10},{x:100,y:10},{x:80,y:70},{x:10,y:70}];
 assert.equal(editor.addViewport(added.layoutId,{x:10,y:10,width:90,height:60},{boundary,modelCenter:{x:15,y:0,z:0},scaleDenominator:10}).ok,true);
 const source=rewrite(editor.exportDXF(),r=>value(r,410)==='Owner-only clip'?r.filter(([c])=>c!==67&&c!==410):r),result=load(source);
 assert.equal(result.document.entities.length,1);assert.equal(result.document.layouts.length,1);assert.equal(result.document.layouts[0].entities.length,1);
 assert.equal(result.document.layouts[0].viewports.length,1);assert.deepEqual(result.document.layouts[0].viewports[0].boundary,boundary);assert.equal(result.report.unsupportedEntities,0);
});
