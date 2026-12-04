import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {importDXF,decodeCADText,readDWGMetadata} from '../dwg-import.mjs';
import {createEditor,formatDimension,spatialCurvePoint,spatialCurveBounds} from '../core.mjs';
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
  headline:'DXF import retained 0 model-space entities, 0 paper-space entities and 1 model viewport. Model space contained 0 source records.',
  layout:paperSheet+' · 0 paper-space entities · 1 model viewport · 297 × 210 mm · source origin offset 0, 0 mm',
 });
 const paperLine=record('LINE',[330,paperOwner],[67,1],[410,paperSheet],
  [10,10],[20,20],[11,35],[21,20]);
 const mixed=load(paperDrawing([...paperViewport(1),...paperViewport(3),...paperViewport(4),
  ...paperLine,...line([0,0],[10,0])])).report;
 assert.equal(mixed.importedEntities,2);
 assert.equal(mixed.paperLayouts[0].entities,1);
 assert.equal(mixed.paperLayouts[0].viewports,2);
 assert.deepEqual(formatReport(mixed),{
  headline:'DXF import retained 1 model-space entity, 1 paper-space entity and 2 model viewports. Model space contained 1 source record.',
  layout:paperSheet+' · 1 paper-space entity · 2 model viewports · 297 × 210 mm · source origin offset 0, 0 mm',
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
 const a=load(file(record('HATCH',[10,0],[20,0],[30,0],[2,'SOLID'],[70,1],[71,0],[91,1],[92,2],[72,0],[73,1],[93,4],[10,0],[20,0],[10,10],[20,0],[10,10],[20,5],[10,0],[20,5],[97,0],[75,0],[76,1])));assert.equal(a.document.entities[0].type,'HATCH');assert.equal(a.document.entities[0].pattern,'solid');assert.equal(a.document.entities[0].boundary.points.length,4);assert.match(a.report.warnings[0].message,/nonassociative/);
});
test('legacy planar POLYLINE elevation is retained in XYZ coordinates',()=>{
 const a=load(file([...record('POLYLINE',[70,0],[10,0],[20,0],[30,25]),...record('VERTEX',[10,0],[20,0],[30,0]),...record('VERTEX',[10,10],[20,20],[30,0]),...record('SEQEND')])).document.entities[0];assert.equal(a.type,'POLY3D');assert.deepEqual(a.points,[{x:0,y:0,z:25},{x:10,y:20,z:25}]);
});
test('unsupported elliptical arcs and rational splines are reported alongside accepted geometry',()=>{
 const a=load(file([...line([0,0],[10,0]),...record('ELLIPSE',[10,0],[20,0],[11,10],[21,0],[40,.5],[41,0],[42,Math.PI]),...record('SPLINE',[70,4],[71,3])]));assert.equal(a.document.entities.length,1);assert.deepEqual(a.report.unsupportedByType,{ELLIPSE:1,SPLINE:1});
});

test('three-point angular dimensions import editable definitions with measured degree labels',()=>{
 const e=createEditor({entities:[{id:'angular',type:'DIMENSION',kind:'angular',vertex:{x:10,y:20},p1:{x:30,y:20},p2:{x:10,y:40},placement:{x:25,y:35},scale:1,style:'Standard'}]});const a=load(e.exportDXF());assert.equal(a.document.entities.length,1);assert.equal(a.document.entities[0].kind,'angular');assert.deepEqual(a.document.entities[0].vertex,{x:10,y:20});assert.equal(formatDimension(a.document.entities[0],a.document).measurement,90);assert.equal(a.report.unsupportedEntities,0);
});

test('DWG source flag metadata restores visible layers while ordinary DXF keeps negative color visibility',()=>{
 const converted=file(line([0,0],[10,0]),record('LAYER',[2,'0'],[62,-7],[70,0]));
 assert.equal(load(converted).document.layers[0].visible,false);
 const metadata=readDWGMetadata(JSON.stringify({created_by:'LibreDWG 0.13.4',FILEHEADER:{version:'AC1032'},OBJECTS:[{object:'LAYER',name:'0',flag0:1008}]}));const a=importDXF(converted,{dwgMetadata:metadata});assert.equal(JSON.parse(a.text).layers[0].visible,true);assert.equal(a.report.sourceLayerStatesFromDWG,true);assert.match(a.report.warnings[0].message,/restored from decoded DWG metadata/);
});
test('metadata preserves actual frozen/off/locked source states and rejects missing or malformed fields',()=>{
 const make=objects=>JSON.stringify({created_by:'LibreDWG 0.13.4',FILEHEADER:{version:'AC1032'},OBJECTS:objects});
 const a=readDWGMetadata(make([{object:'LAYER',name:'0',flag0:1008},{object:'LAYER',name:'Off',flag0:2},{object:'LAYER',name:'Frozen',flag0:1},{object:'LAYER',name:'Locked',flag0:8}]));assert.deepEqual(a.layers.map(l=>[l.name,l.visible,l.locked]),[['0',true,false],['Off',false,false],['Frozen',false,false],['Locked',true,true]]);
 assert.throws(()=>readDWGMetadata(make([{object:'LAYER',name:'0'}])),/flag metadata/);assert.throws(()=>readDWGMetadata(make([{object:'LAYER',name:'0',flag0:0},{object:'LAYER',name:'0',flag0:0}])),/duplicate/);assert.throws(()=>importDXF(file(line([0,0],[1,0])),{dwgMetadata:{layers:[{name:'Missing',visible:true,locked:false}]}}),/does not match/);
});

test('bounded ordinary block expansion respects source base, rotation, scale and layer inheritance',()=>{
 const blocks=[...record('BLOCK',[2,'OwnedBlock'],[10,10],[20,20]),...line([10,20],[20,20]),...record('ENDBLK')];
 const inserts=record('INSERT',[2,'OwnedBlock'],[8,'Geometry'],[10,100],[20,50],[41,2],[42,2],[43,2],[50,90]);
 const e=load(file(inserts,[],blocks)).document.entities[0];assert.equal(e.layer,'Geometry');assert.deepEqual(e.start,{x:100,y:50});assert.ok(Math.abs(e.end.x-100)<1e-12);assert.equal(e.end.y,70);
});
test('nested insert transforms preserve depth and report expanded block identity',()=>{
 const blocks=[...record('BLOCK',[2,'Inner'],[10,0],[20,0]),...line([0,0,0],[1,2,3]),...record('ENDBLK'),...record('BLOCK',[2,'Outer'],[10,0],[20,0]),...record('INSERT',[2,'Inner'],[10,10],[20,0],[30,5]),...record('ENDBLK')];
 const d=load(file(record('INSERT',[2,'Outer'],[10,100],[20,20],[30,30]),[],blocks));assert.deepEqual(d.document.entities[0].points,[{x:110,y:20,z:35},{x:111,y:22,z:38}]);assert.ok(d.report.warnings.some(w=>w.message.includes('expanded')));
});
test('cyclic blocks and truncated ASCII input fail instead of returning a misleading empty model',()=>{
 const blocks=[...record('BLOCK',[2,'Cycle'],[10,0],[20,0]),...record('INSERT',[2,'Cycle'],[10,0],[20,0]),...record('ENDBLK')];
 assert.throws(()=>load(file(record('INSERT',[2,'Cycle'],[10,0],[20,0]),[],blocks)),/Cyclic/);assert.throws(()=>load('0\nSECTION\n2\nENTITIES\n'),/truncated/);
});
test('nonuniform circles become explicitly reported polygonal geometry rather than a false analytic circle',()=>{
 const blocks=[...record('BLOCK',[2,'Ring'],[10,0],[20,0]),...record('CIRCLE',[10,0],[20,0],[40,10]),...record('ENDBLK')];
 const d=load(file(record('INSERT',[2,'Ring'],[10,0],[20,0],[41,2],[42,1]),[],blocks));const e=d.document.entities[0];assert.equal(e.type,'PLINE');assert.equal(e.points.length,72);assert.equal(Math.max(...e.points.map(p=>p.x)),20);assert.equal(Math.max(...e.points.map(p=>p.y)),10);assert.ok(d.report.warnings.some(w=>w.message.includes('polygonal')));
});
test('bulged polylines retain analytic arc geometry and disclose segmentation',()=>{
 const e=load(file(record('LWPOLYLINE',[70,0],[10,0],[20,0],[42,1],[10,10],[20,0]))).document.entities[0];assert.equal(e.type,'ARC');assert.deepEqual(e.center,{x:5,y:0});assert.equal(e.radius,5);assert.equal(e.sweepAngle,180);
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
