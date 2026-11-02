import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as core from '../core.mjs';

const read=name=>JSON.parse(fs.readFileSync(new URL(`./fixtures/${name}`,import.meta.url),'utf8'));
const ordinary=read('release-preflight/history-literals.json').ordinary.A;
const native=read('release-preflight/candidate.json');
const architecture=read('editor-commit/architectural-wall.json');
const historical=read('editor-preparation/editor-api.json');
const readers=['getDXFCustodyStatus','recoverDXFOriginal'];
const clone=structuredClone,ok=r=>assert.equal(r?.ok,true),make=()=>core.createEditor(clone(ordinary));
const status={mode:'preserved-only',inputVersion:'AC1018',projectionEquivalence:'unverified',graphAdmission:'blocked'};
const recovered={format:'LinecraftRecoveredDXFSource/1',kind:'unmodified-decoded-original',inputVersion:'AC1018',source:native.dxfCustody.capture.source};
function absent(fn){assert.throws(fn,error=>{assert.ok(error instanceof Error);assert.ok(Reflect.ownKeys(error).every(key=>['name','code','message','stack'].includes(key)));for(const key of ['name','code','message']){const d=Object.getOwnPropertyDescriptor(error,key);assert.ok(d&&Object.hasOwn(d,'value'));assert.equal(typeof d.value,'string');}assert.equal(error.name,'DXFCustodyError');assert.equal(error.code,'DXF_CUSTODY_ABSENT');assert.equal(error.message,'This drawing has no preserved DXF source.');return true;});}
function exact(actual,wanted){assert.deepEqual(actual,wanted);assert.deepEqual(Reflect.ownKeys(actual).sort(),Object.keys(wanted).sort());for(const key of Object.keys(wanted)){const d=Object.getOwnPropertyDescriptor(actual,key);assert.ok(d.enumerable&&Object.hasOwn(d,'value'));}}

test('reader API adds exactly two callable own data entries to historical94',()=>{
  const e=make();assert.equal(historical.length,94);assert.deepEqual(Reflect.ownKeys(e).sort(),[...historical,...readers].sort());
  for(const key of readers){const d=Object.getOwnPropertyDescriptor(e,key);assert.ok(d.enumerable&&Object.hasOwn(d,'value'));assert.equal(typeof d.value,'function');}
});

test('ordinary absence reads preserve a genuine active LINE command',()=>{
  const e=make();ok(e.execute('LINE'));ok(e.submitPoint({x:20,y:0}));ok(e.submitPoint({x:30,y:0}));
  const before=JSON.stringify(e.state),generation=core.getEditorDocumentGeneration(e);
  assert.equal(e.getDXFCustodyStatus(),null);absent(()=>e.recoverDXFOriginal());assert.equal(JSON.stringify(e.state),before);assert.equal(core.getEditorDocumentGeneration(e),generation);
  ok(e.submitPoint({x:40,y:0}));ok(e.execute(''));assert.equal(e.state.entities.length,3);
});

test('custody readers return exact own-data status and decoded original',()=>{
  const e=make(),input=clone(native);ok(e.importJSON(input));input.dxfCustody.capture.source='changed caller input';
  const before=e.serialize(),generation=core.getEditorDocumentGeneration(e);exact(e.getDXFCustodyStatus(),status);exact(e.recoverDXFOriginal(),recovered);
  assert.equal(e.serialize(),before);assert.equal(core.getEditorDocumentGeneration(e),generation);
});

test('retained readers ignore undefined other and hostile receivers',()=>{
  const e=make(),other=make(),get=e.getDXFCustodyStatus,recover=e.recoverDXFOriginal;ok(e.importJSON(clone(native)));
  let reads=0;const poison=new Proxy({},{get(){reads++;throw Error('receiver');},ownKeys(){reads++;throw Error('receiver');},getOwnPropertyDescriptor(){reads++;throw Error('receiver');}});
  for(const receiver of [undefined,other,poison]){exact(get.call(receiver),status);exact(recover.call(receiver),recovered);}assert.equal(reads,0);assert.equal(other.getDXFCustodyStatus(),null);
});

test('readers bypass public state serialization and replaced methods',()=>{
  const e=make(),get=e.getDXFCustodyStatus,recover=e.recoverDXFOriginal;ok(e.importJSON(clone(native)));
  let calls=0;const fail=()=>{calls++;throw Error('public dispatch');};Object.defineProperty(e,'state',{get:fail,configurable:true});e.serialize=fail;e.getModelView=fail;e.getDXFCustodyStatus=fail;e.recoverDXFOriginal=fail;
  exact(get(),status);exact(recover(),recovered);assert.equal(calls,0);
});

test('result mutation and held snapshots cannot alter native history',()=>{
  const e=make();ok(e.importJSON(clone(native)));const heldStatus=e.getDXFCustodyStatus(),heldRecovery=e.recoverDXFOriginal();
  for(const attempt of [()=>{heldStatus.inputVersion='spoof';},()=>{heldRecovery.source='spoof';}])try{attempt();}catch(error){assert.ok(error instanceof TypeError);}exact(e.getDXFCustodyStatus(),status);exact(e.recoverDXFOriginal(),recovered);
  const saved=e.recoverDXFOriginal();ok(e.undo());assert.equal(e.getDXFCustodyStatus(),null);absent(()=>e.recoverDXFOriginal());exact(saved,recovered);ok(e.redo());exact(e.recoverDXFOriginal(),recovered);assert.equal(e.serialize(),JSON.stringify(native,null,2));
});

for(const candidate of [ordinary,architecture])test(`neutral readers preserve genuine staged ${candidate.format} commit`,()=>{
  const e=make(),ticket=core.reserveEditorDocumentReplacement(e,clone(candidate));ok(ticket);const generation=core.getEditorDocumentGeneration(e),before=e.serialize();
  assert.equal(e.getDXFCustodyStatus(),null);absent(()=>e.recoverDXFOriginal());assert.equal(e.serialize(),before);assert.equal(core.getEditorDocumentGeneration(e),generation);
  ok(core.commitEditorDocumentReplacement(e,ticket.reservation));assert.equal(e.serialize(),ticket.text);assert.equal(core.getEditorDocumentGeneration(e),generation+1);
});
