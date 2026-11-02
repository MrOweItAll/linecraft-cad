import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as core from '../core.mjs';

const read=name=>JSON.parse(fs.readFileSync(new URL(`./fixtures/release-preflight/${name}.json`,import.meta.url),'utf8'));
const N=read('candidate'),paper=read('candidate-paper'),active=read('candidate-active');
const literals=read('history-literals'),budgets=read('EXPECTED-BUDGETS'),A=literals.ordinary.A;
const clone=structuredClone,pretty=n=>JSON.stringify(n,null,2),ok=r=>{assert.equal(r?.ok,true);return r;};
const gen=core.getEditorDocumentGeneration;
const readOnly={ok:false,changed:false,code:'DXF_CUSTODY_READ_ONLY',message:'This drawing preserves original DXF source in read-only mode.'};
const same=(e,n)=>assert.equal(e.serialize(),pretty(n));
function make(limits){return core.createEditor(clone(A),limits?{custodyLimits:limits}:undefined);}
function seed(limits){const e=make(limits);ok(e.moveGrip('e1',1,{x:12,y:0}));ok(e.moveGrip('e1',1,{x:14,y:0}));ok(e.undo());return e;}
function admission(e,n=N){ok(e.importJSON(clone(n)));same(e,n);}
function poison(){let reads=0;return{value:new Proxy({},{get(){reads++;throw Error('payload');},ownKeys(){reads++;throw Error('payload');},getPrototypeOf(){reads++;throw Error('payload');}}),reads:()=>reads};}

for(const text of [false,true])test('existing custody import has one full native history entry text='+text,()=>{
  const e=seed(),B=literals.history.plain.native.B;assert.equal(gen(e),1);
  ok(e.importJSON(text?pretty(N):clone(N)));same(e,N);assert.equal(gen(e),2);assert.equal(e.canRedo,false);
  for(const [method,n,g]of [['undo',B,3],['undo',A,4],['redo',B,5],['redo',N,6]]){ok(e[method]());same(e,n);assert.equal(gen(e),g);}
});

test('custody preserves exact complete input ordering after validation',()=>{
  const ordered=clone(paper);const layers=ordered.layers;delete ordered.layers;ordered.layers=layers;
  const e=make();admission(e,ordered);ok(e.undo());same(e,A);ok(e.redo());same(e,ordered);
});

test('saved native survives inspection and detached old public aliases',()=>{
  const e=make(),old=e.state,held=e.execute;admission(e);
  old.entities[0].end.x=999;old.settings.units='feet';e.state.entities[0].end.x=888;
  ok(e.select(['e1']));e.setViewSize(800,600);ok(e.set3DView({yaw:27,pitch:15}));
  assert.deepEqual(held('LINE'),readOnly);same(e,N);assert.equal(e.state.camera3d.yaw,27);
  const returned=e.getActiveEntities();returned[0].end.x=777;assert.notEqual(e.getActiveEntities()[0].end.x,777);
  ok(e.importJSON(clone(A)));same(e,A);assert.notEqual(e.state,old);ok(e.moveGrip('e1',1,{x:15,y:0}));
});

test('current custody rejects unsafe arguments before reading them',()=>{
  const e=make();admission(e);const p=poison(),before=e.serialize();
  for(const name of ['applyRevision','updateDraftingSettings','setClipboard','updateViewport'])assert.deepEqual(e[name](p.value,p.value,p.value,p.value),readOnly);
  assert.equal(p.reads(),0);assert.equal(e.serialize(),before);
  for(const name of ['exportDXF','getDXFImageAssets'])assert.throws(()=>e[name](),error=>error.name==='DXFCustodyError'&&error.code==='DXF_CUSTODY_READ_ONLY'&&error.message===readOnly.message);
});

test('active model viewport inspection cannot rewrite saved custody',()=>{
  const e=make();admission(e,active);for(const [method,args]of [['setWorkspace',['3d']],['set3DView',[{yaw:27}]],['fitView',[]]])assert.deepEqual(e[method](...args),readOnly);same(e,active);
});

test('retained custody protects drafting history until its redo branch is discarded',()=>{
  const e=make();admission(e);ok(e.undo());same(e,A);const p=poison();assert.deepEqual(e.updateDraftingSettings(p.value),readOnly);assert.equal(p.reads(),0);
  ok(e.moveGrip('e1',1,{x:15,y:0}));assert.equal(e.canRedo,false);ok(e.updateDraftingSettings({gridEnabled:false}));
});

test('genuine active command refuses custody before candidate entities access',()=>{
  const e=make();ok(e.execute('LINE'));ok(e.submitPoint({x:20,y:0}));let reads=0;
  const candidate=Object.defineProperty(clone(N),'entities',{enumerable:true,get(){reads++;throw Error('payload');}});
  assert.equal(e.importJSON(candidate).code,'DXF_CUSTODY_BUSY');assert.equal(reads,0);ok(e.submitPoint({x:30,y:0}));ok(e.execute(''));assert.equal(e.state.entities.length,2);
});

test('complete retained history and incoming native use captured construction budgets',()=>{
  const budget=budgets.plain;
  for(const [limits,code]of [[{maxNativeBytes:7026},'DXF_CUSTODY_NATIVE_LIMIT'],[{maxHistoryBytes:budget.total-1},'DXF_CUSTODY_HISTORY_LIMIT'],[{maxHistoryEntries:2},'DXF_CUSTODY_HISTORY_LIMIT']]){
    const e=seed(limits),before=e.serialize(),g=gen(e);assert.equal(e.importJSON(clone(N)).code,code);assert.equal(e.serialize(),before);assert.equal(gen(e),g);assert.equal(e.canRedo,true);
  }
  const e=seed({maxNativeBytes:7027,maxHistoryBytes:budget.total,maxHistoryEntries:3});admission(e);ok(e.undo());same(e,literals.history.plain.native.B);
});

for(const conflict of [true,false])test('candidate callback preserves real work or accepts neutral read conflict='+conflict,()=>{
  const e=make();let entered=false;
  const candidate=new Proxy(clone(N),{ownKeys(target){if(!entered){entered=true;if(conflict)ok(e.moveGrip('e1',1,{x:19,y:0}));else e.getModelView();}return Reflect.ownKeys(target);}});
  const r=e.importJSON(candidate);assert.ok(entered);
  if(conflict){assert.deepEqual(r,{ok:false,changed:false,code:'DOCUMENT_GENERATION_STALE',message:'Prepared document replacement is stale.'});assert.equal(e.state.entities[0].end.x,19);assert.equal(gen(e),0);ok(e.undo());same(e,A);}
  else{ok(r);same(e,N);assert.equal(gen(e),1);ok(e.undo());same(e,A);}
});

test('ordinary nested import keeps its semantics during outer custody validation',()=>{
  const e=make(),nested=clone(A);nested.entities[0].end.x=23;let entered=false;
  const candidate=new Proxy(clone(N),{ownKeys(target){if(!entered){entered=true;ok(e.importJSON(clone(nested)));}return Reflect.ownKeys(target);}});
  assert.equal(e.importJSON(candidate).code,'DOCUMENT_GENERATION_STALE');same(e,nested);assert.equal(gen(e),1);
});

for(const staged of [false,true])test('preexisting ticket lifecycle survives accepted import staged='+staged,()=>{
  const e=make(),ticket=ok(core[staged?'reserveEditorDocumentReplacement':'prepareEditorDocumentReplacement'](e,clone(A))).reservation;
  admission(e);
  assert.equal(core.commitEditorDocumentReplacement(e,ticket).code,staged?'DOCUMENT_GENERATION_STALE':'DXF_CUSTODY_INVALID');
  if(staged)assert.equal(core.commitEditorDocumentReplacement(e,ticket).code,'DXF_CUSTODY_INVALID');else ok(core.releaseEditorDocumentReplacement(e,ticket));
  for(const method of ['prepareEditorDocumentReplacement','reserveEditorDocumentReplacement']){const fresh=ok(core[method](e,clone(A)));ok(core.releaseEditorDocumentReplacement(e,fresh.reservation));}same(e,N);
});

test('constructor readers and staged reservation are available',()=>{
  const constructed=core.createEditor(clone(N));same(constructed,N);assert.equal(gen(constructed),0);assert.equal(constructed.canUndo,false);const e=make();const staged=ok(core.reserveEditorDocumentReplacement(e,clone(N)));ok(core.releaseEditorDocumentReplacement(e,staged.reservation));
  admission(e);assert.equal(Reflect.ownKeys(e).length,96);assert.equal(e.getDXFCustodyStatus().mode,'preserved-only');assert.equal(e.recoverDXFOriginal().source,N.dxfCustody.capture.source);
});

test('custody route descriptor callback cannot overwrite intervening work',()=>{
  const e=make();let entered=false;
  const candidate=new Proxy(clone(N),{getOwnPropertyDescriptor(target,key){if(!entered){entered=true;ok(e.moveGrip('e1',1,{x:29,y:0}));}return Reflect.getOwnPropertyDescriptor(target,key);}});
  assert.equal(e.importJSON(candidate).code,'DOCUMENT_GENERATION_STALE');assert.equal(e.state.entities[0].end.x,29);assert.equal(gen(e),0);ok(e.undo());same(e,A);
});

test('ordinary active command keeps its existing malformed input refusal',()=>{
  const e=make();ok(e.execute('LINE'));
  assert.deepEqual(e.importJSON('{'),{ok:false,message:'Finish or cancel the active command before importing.',changed:false});
  assert.equal(e.state.command,'LINE');ok(e.cancel());same(e,A);
});

test('failed current-state observation cannot establish a fresh custody boundary',()=>{
  const e=make(),settings=e.state.settings;let entered=false;
  e.state.settings=new Proxy(settings,{ownKeys(target){if(!entered){entered=true;e.setViewSize(910,510);throw Error('observation failed');}return Reflect.ownKeys(target);}});
  assert.equal(e.importJSON(clone(N)).code,'DXF_CUSTODY_INVALID');assert.ok(entered);assert.equal(gen(e),0);
  assert.deepEqual(e.state.canvasSize,{width:910,height:510});same(e,A);
});

test('candidate routing cannot clear the original busy custody entry decision',()=>{
  const e=make();ok(e.execute('LINE'));let entered=false;
  const candidate=new Proxy(clone(N),{getOwnPropertyDescriptor(target,key){if(!entered){entered=true;ok(e.cancel());ok(e.moveGrip('e1',1,{x:31,y:0}));}return Reflect.getOwnPropertyDescriptor(target,key);}});
  assert.equal(e.importJSON(candidate).code,'DXF_CUSTODY_BUSY');assert.ok(entered);assert.equal(e.state.entities[0].end.x,31);assert.equal(gen(e),0);
});
