// Pending feature contract: run explicitly, outside the passing candidate gate.
// Failures are retained until a separately reviewed bounded importer change.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {importDXF} from '../dwg-import.mjs';
import {createEditor} from '../core.mjs';
import {circularHatchDXF,circleBoundary,rectangleBoundary} from './hatch-circle-reference-fixture.mjs';
const load=options=>{const result=importDXF(circularHatchDXF(options));return {...result,document:JSON.parse(result.text)};};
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
test('pending: authored complete circular solid imports analytically with literal bounds and area',()=>{
  const h=circle(load(),{x:12.5,y:-7.25},5);assert.deepEqual([h.boundary.center.x-h.boundary.radius,h.boundary.center.x+h.boundary.radius,h.boundary.center.y-h.boundary.radius,h.boundary.center.y+h.boundary.radius],[7.5,17.5,-12.25,-2.25]);assert.equal(Math.PI*h.boundary.radius**2,25*Math.PI);
});
test('pending: distinct center/radius use edge values instead of header or seed coordinates',()=>circle(load({boundary:circleBoundary({x:-31,y:18,radius:2.5}),seeds:[[-30,18]]}),{x:-31,y:18},2.5));
test('pending: uniform block scale and translation retain an analytic circular fill',()=>circle(load({block:[2,2]}),{x:125,y:35.5},10));
test('pending: reflected uniform block scale retains an analytic circular fill',()=>circle(load({block:[-2,2]}),{x:75,y:35.5},10));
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
