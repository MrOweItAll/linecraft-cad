// Independent model-space circular HATCH source contract, selected in beta18.
// Frozen pre-fix failures and intermediate admission challenges remain private.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {importDXF} from '../dwg-import.mjs';
import {createEditor} from '../core.mjs';
import {circularHatchDXF,circleBoundary,rectangleBoundary} from './hatch-circle-reference-fixture.mjs';
import {viewportOnlyDXF} from './viewport-only-fixture.mjs';
const load=options=>{const result=importDXF(circularHatchDXF(options));return {...result,document:JSON.parse(result.text)};};
const loadText=text=>{const result=importDXF(text);return {...result,document:JSON.parse(result.text)};};
const records=text=>{const lines=text.trimEnd().split(/\r?\n/),out=[];let current;assert.equal(lines.length%2,0);for(let i=0;i<lines.length;i+=2){const code=Number(lines[i]),value=lines[i+1];if(code===0){current={type:value,pairs:[]};out.push(current);}else current?.pairs.push([code,value]);}return out;};
const value=(r,c)=>r.pairs.find(([code])=>code===c)?.[1];
const nativeCircle=()=>({id:'fill',type:'HATCH',layer:'0',boundary:{type:'CIRCLE',center:{x:12.5,y:-7.25},radius:5},pattern:'solid',angle:0,spacing:1,origin:{x:12.5,y:-7.25}});
const sentinel=result=>{const lines=result.document.entities.filter(e=>e.type==='LINE');assert.equal(lines.length,1);assert.deepEqual(lines[0].start,{x:-20,y:15});assert.deepEqual(lines[0].end,{x:80,y:15});};
const reject=options=>{const result=load(options);sentinel(result);assert.equal(result.document.entities.length,1);assert.equal(result.report.unsupportedByType.HATCH,1);assert.equal(result.report.unsupportedEntities,1);};
const circle=(result,center,radius)=>{sentinel(result);const fills=result.document.entities.filter(e=>e.type==='HATCH');assert.equal(fills.length,1,'One analytic circular fill must survive import');assert.equal(result.document.entities.length,2);assert.deepEqual(fills[0].boundary,{type:'CIRCLE',center,radius});assert.equal(fills[0].pattern,'solid');assert.equal(result.report.unsupportedEntities,0);return fills[0];};

test('independent fixture encodes one circular edge after header coordinates and before unrelated seed points',()=>{
  const r=records(circularHatchDXF({seeds:[[13.5,-7.25]]})).find(r=>r.type==='HATCH');
  assert.equal(value(r,70),'1');assert.equal(value(r,71),'0');assert.equal(value(r,91),'1');
  const first=r.pairs.findIndex(([c])=>c===92),end=r.pairs.findIndex(([c],i)=>i>first&&c===97);
  assert.deepEqual(r.pairs.slice(first,end+1),[[92,'1'],[93,'1'],[72,'2'],[10,'12.5'],[20,'-7.25'],[40,'5'],[50,'0'],[51,'360'],[73,'1'],[97,'0']]);
  assert.deepEqual(r.pairs.filter(([c])=>c===10).map(([,v])=>v),['0','12.5','13.5']);
});
test('paired straight solid boundary remains supported with literal rectangle vertices',()=>{
  const result=load({boundary:rectangleBoundary()});sentinel(result);const h=result.document.entities.find(e=>e.type==='HATCH');assert.ok(h);
  assert.deepEqual(h.boundary,{type:'PLINE',closed:true,points:[{x:2,y:3},{x:22,y:3},{x:22,y:15},{x:2,y:15}]});assert.equal(result.report.unsupportedEntities,0);
});
test('native analytic circle is representable and persists without polygon approximation',()=>{
  const e=createEditor({settings:{units:'mm'},entities:[nativeCircle()]}),saved=e.serialize(),other=createEditor();assert.equal(other.importJSON(saved).ok,true);
  assert.deepEqual(other.state.entities[0].boundary,{type:'CIRCLE',center:{x:12.5,y:-7.25},radius:5});assert.equal(other.state.entities[0].pattern,'solid');assert.equal(other.serialize(),saved);
});
test('existing exporter emits the literal complete-circle boundary contract',()=>{
  const e=createEditor({settings:{units:'mm'},entities:[nativeCircle()]}),r=records(e.exportDXF()).find(r=>r.type==='HATCH');
  assert.equal(value(r,70),'1');assert.equal(value(r,71),'0');assert.equal(value(r,91),'1');const begin=r.pairs.findIndex(([c])=>c===92),end=r.pairs.findIndex(([c],i)=>i>begin&&c===97);
  assert.deepEqual(r.pairs.slice(begin,end+1),[[92,'1'],[93,'1'],[72,'2'],[10,'12.5'],[20,'-7.25'],[40,'5'],[50,'0'],[51,'360'],[73,'1'],[97,'0']]);
});
test('authored complete circular solid imports analytically with literal bounds and area',()=>{
  const h=circle(load(),{x:12.5,y:-7.25},5);assert.deepEqual([h.boundary.center.x-h.boundary.radius,h.boundary.center.x+h.boundary.radius,h.boundary.center.y-h.boundary.radius,h.boundary.center.y+h.boundary.radius],[7.5,17.5,-12.25,-2.25]);assert.equal(Math.PI*h.boundary.radius**2,25*Math.PI);
});
test('distinct center/radius use edge values instead of header or seed coordinates',()=>circle(load({boundary:circleBoundary({x:-31,y:18,radius:2.5}),seeds:[[-30,18]]}),{x:-31,y:18},2.5));
test('uniform block scale and translation retain an analytic circular fill',()=>circle(load({block:[2,2]}),{x:125,y:35.5},10));
test('reflected uniform block scale retains an analytic circular fill',()=>circle(load({block:[-2,2]}),{x:75,y:35.5},10));
test('partial circular arc remains unsupported rather than silently becoming a disk',()=>reject({boundary:circleBoundary({end:180})}));
test('clockwise circle remains outside the initial explicitly counterclockwise contract',()=>reject({boundary:circleBoundary({ccw:0})}));
test('declared two edges with one encoded edge remains malformed',()=>reject({boundary:circleBoundary({edges:2})}));
test('declared two boundary paths with one encoded path remains malformed',()=>reject({loops:2}));
test('valid outer circle and inner circular hole remain outside the single-loop contract',()=>{
  const inner=circleBoundary({radius:2});inner[1]=0;
  reject({loops:2,boundary:[...circleBoundary(),...inner]});
});
test('valid two-semicircle closed boundary remains outside the single-edge contract',()=>reject({boundary:[92,1,93,2,72,2,10,12.5,20,-7.25,40,5,50,0,51,180,73,1,72,2,10,12.5,20,-7.25,40,5,50,180,51,360,73,1,97,0]}));
test('elliptical boundary remains outside the circular-edge contract',()=>reject({boundary:[92,1,93,1,72,3,10,12.5,20,-7.25,11,5,21,0,40,.5,50,0,51,360,73,1,97,0]}));
for(const radius of [0,-5])test(`nonpositive radius ${radius} remains rejected`,()=>reject({boundary:circleBoundary({radius})}));
test('patterned fill remains outside this solid-only contract',()=>reject({solid:0,tail:[52,0,41,1,77,0,78,1,53,0,43,0,44,0,45,0,46,2,79,0]}));
test('non-XY circular plane remains unsupported without flattening',()=>reject({normal:[0,1,0]}));
test('nonzero circular elevation remains unsupported without flattening',()=>reject({elevation:3}));
test('nonuniform block scale remains unsupported rather than silently retaining a circle',()=>reject({block:[2,3]}));

// Autodesk HATCH metadata: gradient suffix follows seed points; 450=0 still
// requires every companion field. Associative source handles are path-scoped.
const solidMetadata=[450,0,451,0,460,0,461,0,452,0,462,0,453,0,470,'LINEAR'];
const gradientMetadata=[450,1,451,0,460,0,461,0,452,0,462,0,453,2,463,0,63,5,421,255,463,1,63,2,421,16776960,470,'LINEAR'];
test('complete two-color gradient is rejected rather than flattened to a solid disk',()=>reject({suffix:gradientMetadata}));
test('associative circular fill rejects while its independent source circle survives',()=>{
  const result=load({associative:1,sourceBoundary:true,boundary:[...circleBoundary().slice(0,-2),97,1,330,'A3']});sentinel(result);
  assert.equal(result.document.entities.length,2);assert.equal(result.document.entities.filter(e=>e.type==='HATCH').length,0);
  const c=result.document.entities.find(e=>e.type==='CIRCLE');assert.deepEqual(c.center,{x:12.5,y:-7.25});assert.equal(c.radius,5);assert.equal(result.report.unsupportedByType.HATCH,1);
});
test('optional complete solid metadata preserves the literal circle',()=>circle(load({suffix:solidMetadata}),{x:12.5,y:-7.25},5));
test('large center retains small analytic radius without endpoint subtraction',()=>circle(load({boundary:circleBoundary({x:2**40,y:-7.25,radius:.1})}),{x:2**40,y:-7.25},.1));
test('large block translation does not collapse a representable stored radius',()=>circle(load({boundary:circleBoundary({x:0,y:0,radius:.25}),block:[2,2],blockPosition:[2**52,0,0]}),{x:2**52,y:0},.5));
test('right-angle block rotation retains a circle and independently calculated center',()=>{
  const h=circle(load({block:[2,2],blockAngle:90}),{x:114.5,y:75},10);assert.equal(h.boundary.radius,10);
});
test('near-nonuniform scale is rejected exactly, without a similarity tolerance',()=>reject({block:[2,2+1e-12]}));
test('elevated block circle remains unsupported',()=>reject({block:[2,2],blockPosition:[100,50,3]}));
test('negative extrusion normal remains outside the initial positive-Z OCS contract',()=>reject({normal:[0,0,-1]}));
test('source boundary references remain unsupported even when associativity is falsely zero',()=>reject({boundary:[...circleBoundary().slice(0,-2),97,1,330,'A3']}));
test('solid metadata companions without flag remain malformed',()=>reject({suffix:solidMetadata.slice(2)}));
test('solid metadata flag missing companions remains malformed',()=>reject({suffix:[450,0]}));
for(const [label,boundary] of [
  ['missing edge radius',circleBoundary().filter((_,i)=>i!==10&&i!==11)],
  ['duplicate edge radius',[...circleBoundary().slice(0,-2),40,6,97,0]],
  ['blank edge radius',circleBoundary({radius:' '})],
  ['nonfinite edge radius',circleBoundary({radius:'NaN'})],
  ['missing source count',circleBoundary().slice(0,-2)],
  ['nonexternal edge flags',[92,0,...circleBoundary().slice(2)]],
  ['extra edge coordinate',[...circleBoundary().slice(0,-2),10,99,97,0]],
  ['fractional edge count',circleBoundary({edges:1.5})],
  ['noncanonical start angle',circleBoundary({start:10,end:370})]
])test(`${label} remains outside the complete single-circle contract`,()=>reject({boundary}));
test('extra seed coordinate without declared seed point remains malformed',()=>reject({suffix:[10,99,20,99]}));
test('duplicate gradient flag cannot hide a gradient after a solid flag',()=>reject({suffix:[...solidMetadata,450,1]}));
const paperFixture=boundary=>{
  const h=records(circularHatchDXF({boundary})).find(r=>r.type==='HATCH');
  const paper=[0,'HATCH',330,'12',67,1,410,'Sheet A',...h.pairs.flat()].join('\n')+'\n';
  return viewportOnlyDXF().replace('0\nENDSEC\n0\nSECTION\n2\nOBJECTS\n',paper+'0\nENDSEC\n0\nSECTION\n2\nOBJECTS\n');
};
test('paper-space circular solid fill retains analytic geometry on its owning sheet',()=>{
  const result=importDXF(paperFixture(circleBoundary())),document=JSON.parse(result.text);sentinel({document});
  assert.equal(document.entities.length,1);assert.equal(document.layouts.length,1);assert.equal(document.layouts[0].entities.length,1);
  const fill=document.layouts[0].entities[0];assert.equal(fill.type,'HATCH');assert.equal(fill.pattern,'solid');
  assert.deepEqual(fill.boundary,{type:'CIRCLE',center:{x:12.5,y:-7.25},radius:5});assert.equal(result.report.unsupportedEntities,0);
});
test('paper-space straight polygon fill retains its existing path and ownership',()=>{
  const result=importDXF(paperFixture(rectangleBoundary())),document=JSON.parse(result.text);sentinel({document});
  assert.equal(document.entities.length,1);assert.equal(document.layouts[0].entities.length,1);const h=document.layouts[0].entities[0];assert.equal(h.type,'HATCH');
  assert.deepEqual(h.boundary.points,[{x:2,y:3},{x:22,y:3},{x:22,y:15},{x:2,y:15}]);assert.equal(result.report.unsupportedEntities,0);
});
test('misplaced gradient declaration in the HATCH header is rejected',()=>{
  const source=circularHatchDXF().replace('91\n1\n92\n1\n','91\n1\n450\n1\n92\n1\n'),result=loadText(source);sentinel(result);
  assert.equal(result.document.entities.length,1);assert.equal(result.report.unsupportedByType.HATCH,1);
});
test('common-entity proxy count and owner references do not replace HATCH boundary fields',()=>{
  const source=circularHatchDXF().replace('100\nAcDbHatch\n','330\nF0\n92\n1\n310\n00\n100\nAcDbHatch\n');
  circle(loadText(source),{x:12.5,y:-7.25},5);
});
test('complete solid metadata values are ignored as declared by the DXF format',()=>{
  circle(load({suffix:[450,0,451,7,460,2,461,3,452,9,462,4,453,3,470,'IGNORED']}),{x:12.5,y:-7.25},5);
});
test('complete two-color metadata under solid flag remains solid; paired gradient flag is rejected',()=>{
  const metadata=[...gradientMetadata];metadata[1]=0;circle(load({suffix:metadata}),{x:12.5,y:-7.25},5);reject({suffix:gradientMetadata});
});
test('seed coordinates must occupy the declared seed span',()=>{
  const result=loadText(circularHatchDXF({seeds:[[13.5,-7.25]]}).replace('98\n1\n10\n','98\n1\n47\n0.1\n10\n'));sentinel(result);assert.equal(result.document.entities.length,1);assert.equal(result.report.unsupportedByType.HATCH,1);
});
test('missing required pattern-name field is rejected',()=>{
  const result=loadText(circularHatchDXF().replace('2\nSOLID\n',''));sentinel(result);assert.equal(result.document.entities.length,1);assert.equal(result.report.unsupportedByType.HATCH,1);
});
test('nested uniform transforms multiply scale without translating radius',()=>circle(load({block:[2,2],nestedScales:[3,3]}),{x:175,y:6.5},30));
test('a nonuniform parent cannot regain admission through a compensating child',()=>reject({block:[2,3],nestedScales:[.5,1/3]}));
test('the maximum 4096 seed points preserve the analytic circle',()=>circle(load({seeds:Array.from({length:4096},()=>[13.5,-7.25])}),{x:12.5,y:-7.25},5));
test('4097 seed points exceed the explicit circular admission bound',()=>reject({seeds:Array.from({length:4097},()=>[13.5,-7.25])}));
test('circular import retains fatal work-budget behavior',()=>assert.throws(()=>importDXF(circularHatchDXF(),{workBudget:{maxUnits:1}}),error=>error.code==='IMPORT_WORK_LIMIT'));
test('circular import retains cancellation behavior',()=>assert.throws(()=>importDXF(circularHatchDXF(),{signal:{aborted:true}}),error=>error.code==='IMPORT_ABORTED'));
test('imported analytic fill survives complete native serialization and reopening',()=>{
  const result=load(),e=createEditor();assert.equal(e.importJSON(result.text).ok,true);assert.equal(e.serialize(),result.text);assert.deepEqual(e.state.entities.find(x=>x.type==='HATCH').boundary,{type:'CIRCLE',center:{x:12.5,y:-7.25},radius:5});
});
