import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as core from '../core.mjs';
const read=name=>JSON.parse(fs.readFileSync(new URL(`./fixtures/release-preflight/${name}.json`,import.meta.url),'utf8'));
const A=read('history-literals').ordinary.A,N=read('candidate-paper'),F=read('candidate-sourceOnly');
const clone=structuredClone,pretty=n=>JSON.stringify(n,null,2),ok=r=>{assert.equal(r?.ok,true);return r;},gen=core.getEditorDocumentGeneration;
const make=()=>core.createEditor(clone(A));

test('reserved custody commit and full native history are one-use',()=>{
  const e=make(),before=e.serialize(),ticket=ok(core.reserveEditorDocumentReplacement(e,clone(N)));
  assert.equal(ticket.text,pretty(N));assert.equal(e.serialize(),before);assert.equal(gen(e),0);
  ok(core.commitEditorDocumentReplacement(e,ticket.reservation));assert.equal(e.serialize(),pretty(N));assert.equal(gen(e),1);
  assert.equal(core.commitEditorDocumentReplacement(e,ticket.reservation).code,'DXF_CUSTODY_INVALID');ok(e.undo());assert.equal(e.serialize(),before);ok(e.redo());assert.equal(e.serialize(),pretty(N));assert.equal(gen(e),3);
});

test('custody-current release-only preparation is neutral and remains releasable',()=>{
  const e=core.createEditor(clone(N)),before=e.serialize(),ticket=ok(core.prepareEditorDocumentReplacement(e,clone(F)));
  assert.equal(ticket.text,pretty(F));assert.equal(e.serialize(),before);assert.equal(gen(e),0);assert.equal(e.canUndo,false);
  assert.equal(core.commitEditorDocumentReplacement(e,ticket.reservation).code,'DXF_CUSTODY_INVALID');ok(core.releaseEditorDocumentReplacement(e,ticket.reservation));assert.equal(e.serialize(),before);
});

test('reservation uses saved custody before endpoint despite working inspection',()=>{
  const e=core.createEditor(clone(N));ok(e.setPaperView({center:{x:11,y:23},scale:3}));assert.deepEqual(e.state.paperViewport,{center:{x:11,y:23},scale:3});assert.deepEqual(JSON.parse(e.serialize()),N);const ticket=ok(core.reserveEditorDocumentReplacement(e,clone(A)));
  ok(core.commitEditorDocumentReplacement(e,ticket.reservation));assert.equal(e.serialize(),pretty(A));ok(e.undo());assert.equal(e.serialize(),pretty(N));assert.equal(e.recoverDXFOriginal().source,N.dxfCustody.capture.source);
});

test('custody reservation retains validated candidate property order',()=>{
  const input=clone(N),layers=input.layers;delete input.layers;input.layers=layers;const e=make(),ticket=ok(core.reserveEditorDocumentReplacement(e,input));
  assert.equal(ticket.text,pretty(input));ok(core.commitEditorDocumentReplacement(e,ticket.reservation));assert.equal(e.serialize(),pretty(input));
});

for(const phase of ['reserve','commit'])test('nonwritable state refuses custody handover atomically at '+phase,()=>{
  const e=make(),before=e.serialize(),descriptor=Object.getOwnPropertyDescriptor(e,'state');let ticket;
  if(phase==='commit')ticket=ok(core.reserveEditorDocumentReplacement(e,clone(N)));
  Object.defineProperty(e,'state',{writable:false});const result=phase==='reserve'?core.reserveEditorDocumentReplacement(e,clone(N)):core.commitEditorDocumentReplacement(e,ticket.reservation);
  assert.equal(result.ok,false);assert.equal(result.code,phase==='reserve'?'DXF_CUSTODY_INVALID':'DOCUMENT_GENERATION_STALE');assert.equal(e.serialize(),before);assert.equal(gen(e),0);assert.equal(e.canUndo,false);assert.equal(e.getDXFCustodyStatus(),null);
  Object.defineProperty(e,'state',descriptor);if(ticket)assert.equal(core.commitEditorDocumentReplacement(e,ticket.reservation).code,'DXF_CUSTODY_INVALID');const retry=ok(core.reserveEditorDocumentReplacement(e,clone(N)));ok(core.commitEditorDocumentReplacement(e,retry.reservation));assert.equal(e.serialize(),pretty(N));
});

for(const effect of ['value','descriptor'])test('candidate direct '+effect+' callback effect survives refused reservation',()=>{
  const e=make(),input=clone(A);input.entities[0].id='e700';let calls=0;
  const candidate=new Proxy(input,{ownKeys(target){if(!calls++){if(effect==='value')e.state.entities[0].end.x=33;else Object.defineProperty(e.state.entities[0].end,'x',{writable:false});}return Reflect.ownKeys(target);}});
  const result=core.reserveEditorDocumentReplacement(e,candidate);assert.ok(calls>0);assert.equal(result.ok,false);assert.equal(result.code,'DXF_CUSTODY_INVALID');assert.equal(gen(e),0);assert.equal(e.canUndo,false);
  if(effect==='value')assert.equal(e.state.entities[0].end.x,33);else{assert.equal(Object.getOwnPropertyDescriptor(e.state.entities[0].end,'x').writable,false);Object.defineProperty(e.state.entities[0].end,'x',{writable:true});}
  ok(e.execute('LINE'));ok(e.submitPoint({x:20,y:0}));ok(e.submitPoint({x:30,y:0}));ok(e.execute(''));assert.equal(e.state.entities.at(-1).id,'e2');
});
