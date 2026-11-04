import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {root,core,mainHarness,rendererHarness,ordinary,clone,line,editorSnapshot} from './dxf-renderer-harness.mjs';
const {createNativeOpenQueue}=createRequire(import.meta.url)('../desktop/open-files.cjs');
let folder;test.before(async()=>{folder=await fs.mkdtemp(path.join(root,'work','queued-retry-'));});
async function fixture(){
  const filename=path.join(folder,`${crypto.randomUUID()}.linecraft`);await fs.writeFile(filename,ordinary());const h=mainHarness({fsAdapter:fs,userData:folder,queueFactory:options=>createNativeOpenQueue({...options,fs})}),q=vm.runInContext('nativeOpenQueue',h.context);q.enqueueRequests([{kind:'file',path:filename}]);const request=q.peek().request;
  const adopted=await h.adopt(ordinary());assert.equal(adopted.ok,true);const r=rendererHarness({binding:null,desktop:{adoptDocument:p=>h.invoke('linecraft:document-adopt',p).then(clone),acquireDocument:p=>h.invoke('linecraft:document-acquire',p).then(clone),saveBoundDocument:p=>h.invoke('linecraft:document-save',p).then(clone),confirmBoundDiscard:p=>h.invoke('linecraft:document-confirm-discard',p).then(clone),setDocumentState:p=>h.sendState(p)}});
  Object.assign(r.context,{fileOpenOperation:null,fileOpenChecking:false,fileOpenNotified:false,fileOpenState:{ready:true,status:'blocked',pending:clone(request),lastResult:null},fileOpenDeferredId:null,pendingDevelopmentReload:false,editorDialogOpen:()=>false});
  const control={hidden:true,disabled:true,title:''};r.context.document.getElementById=id=>id==='retry-open-request'?control:null;
  for(const n of ['save','canDiscard','validOpenRequestId','queuedOpenRetryAllowed','updateQueuedOpenControl','retryQueuedOpen','dismissBoundOpenRequest','pumpBoundFileOpen','pumpFileOpen','runAction'])r.load(n);
  r.context.documentTransportBinding=clone(adopted.binding);assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);const scheduled=[];r.context.scheduleFileOpen=delay=>scheduled.push(delay??0);return {h,r,q,request,filename,control,scheduled};
}
test('explicit retry clears only a preserved head block, schedules normal pump and keeps drawing intact',async()=>{
  const {r,q,request,scheduled}=await fixture(),before=editorSnapshot(r.context.editor);assert.equal(await r.context.runAction('retry-queued-open'),true);assert.equal(q.peek().request.id,request.id);assert.deepEqual(editorSnapshot(r.context.editor),before);assert.equal(r.context.fileOpenState.status,'idle');assert.deepEqual(scheduled,[0]);assert.equal(r.context.documentActionLease,null);assert.equal(r.context.fileOpenOperation,null);assert.equal(r.context.fileOpenChecking,false);await r.context.pumpFileOpen();assert.equal(q.peek().request,null);assert.equal(r.context.fileOpenState.lastResult.status,'opened');
});
test('known failed Save can be retried explicitly and still asks the normal dirty decision',async()=>{
  const {h,r,q,request,scheduled}=await fixture();r.context.fileOpenState.status='idle';r.context.importedAwaitingSave=true;r.context.syncDesktop();h.setMessageHook(async()=>({response:0}));const save=r.context.desktop.saveBoundDocument;r.context.desktop.saveBoundDocument=async()=>({ok:false,code:'DOCUMENT_SAVE_NOT_WRITTEN',writeState:'not-written',error:'not saved'});await r.context.pumpFileOpen();assert.equal(r.context.fileOpenState.status,'blocked');assert.equal(q.peek().request.id,request.id);assert.equal(r.context.documentBindingFailure,null);r.context.desktop.saveBoundDocument=save;assert.equal(await r.context.runAction('retry-queued-open'),true);let confirmations=0;h.setMessageHook(async()=>{confirmations++;return {response:2};});await r.context.pumpFileOpen();assert.equal(confirmations,1);assert.equal(r.context.fileOpenState.lastResult.status,'cancelled');assert.equal(q.peek().request,null);
});
test('same-editor local conflict explicitly reconciles before unblocking and retains the edited drawing in history',async()=>{
  const {h,r,q,request}=await fixture();r.context.fileOpenState.status='idle';const route=r.context.desktop.acquireDocument;let edited;r.context.desktop.acquireDocument=async p=>{const reply=await route(p);if(p.action==='adopt'){line(r.context.editor,25);edited=r.context.editor.serialize();}return reply;};await r.context.pumpFileOpen();assert.equal(r.context.documentBindingFailure,'local-conflict');assert.equal(q.boundBlocked(),true);assert.equal(q.peek().request.id,request.id);r.context.desktop.acquireDocument=route;assert.equal(await r.context.runAction('retry-queued-open'),true);assert.equal(r.context.documentBindingFailure,null);assert.equal(r.context.editor.serialize(),edited);assert.equal(q.boundBlocked(),false);h.setMessageHook(async()=>({response:1}));await r.context.pumpFileOpen();assert.equal(r.context.fileOpenState.lastResult.status,'opened');assert.equal(r.context.editor.undo().ok,true);assert.equal(r.context.editor.serialize(),edited);
});
for(const failure of ['unknown-delivery','unacknowledged','association-conflict'])test('explicit retry refuses '+failure+' without IPC, cleanup or queue effects',async()=>{
  const {r,q,request,scheduled,control}=await fixture();r.context.documentBindingFailure=failure;let calls=0;r.context.desktop.acquireDocument=async()=>{calls++;throw Error('unexpected');};const before=editorSnapshot(r.context.editor);r.context.updateQueuedOpenControl();assert.equal(control.hidden,false);assert.equal(control.disabled,true);assert.equal(await r.context.runAction('retry-queued-open'),false);assert.equal(calls,0);assert.equal(q.peek().request.id,request.id);assert.deepEqual(editorSnapshot(r.context.editor),before);assert.deepEqual(scheduled,[]);
});
test('local-conflict retry refuses a replacement editor',async()=>{
  const {r,q,request}=await fixture();r.context.documentBindingFailure='local-conflict';r.context.editor=core.createEditor();assert.equal(await r.context.runAction('retry-queued-open'),false);assert.equal(q.peek().request.id,request.id);
});
test('retry refuses drafts before dispatcher cleanup',async()=>{
  const {r,q,request}=await fixture();r.context.ordinaryGripStage={phase:'pressed'};assert.equal(await r.context.runAction('retry-queued-open'),false);assert.deepEqual(r.context.ordinaryGripStage,{phase:'pressed'});assert.equal(q.peek().request.id,request.id);
});
test('main refuses retry while an acquisition claim is unresolved',async()=>{
  const {h,r,q,request}=await fixture(),binding=clone(r.context.documentTransportBinding);const p=await h.invoke('linecraft:document-acquire',{version:1,action:'prepare-request',id:request.id,expectedBinding:binding});assert.equal(p.ok,true);assert.equal((await h.invoke('linecraft:document-acquire',{version:1,action:'retry-request',id:request.id,expectedBinding:binding})).ok,false);assert.equal(q.peek().request.id,request.id);assert.equal(q.boundBlocked(),true);
});
test('main rejects wrong head, stale binding and extra path without queue consumption',async()=>{
  const {h,r,q,request}=await fixture(),binding=clone(r.context.documentTransportBinding);for(const extra of [{id:'other'},{expectedBinding:{...binding,generation:binding.generation+1}},{path:'PRIVATE'}])assert.equal((await h.invoke('linecraft:document-acquire',{version:1,action:'retry-request',id:request.id,expectedBinding:binding,...extra})).ok,false);assert.equal(q.peek().request.id,request.id);
});
test('lost retry reply quarantines and never schedules or consumes the request',async()=>{
  const {r,q,request,scheduled}=await fixture(),route=r.context.desktop.acquireDocument;r.context.desktop.acquireDocument=async p=>{await route(p);throw Error('lost');};assert.equal(await r.context.runAction('retry-queued-open'),false);assert.equal(r.context.documentBindingFailure,'unknown-delivery');assert.equal(r.context.fileOpenState.status,'blocked');assert.equal(q.peek().request.id,request.id);assert.deepEqual(scheduled,[]);
});
for(const phase of ['reconcile','retry'])test('old '+phase+' completion cannot release a newer retry operation',async()=>{
  const {r,q,request,scheduled}=await fixture(),next=Object.freeze({newer:true});const advance=()=>{r.context.documentBindingEpoch++;r.context.fileOpenOperation=next;r.context.documentActionLease=next;r.context.fileOpenChecking=true;r.context.documentActionBusy=true;r.context.fileOpenState.status='newer-state';};if(phase==='reconcile'){line(r.context.editor,30);r.context.documentBindingFailure='local-conflict';const route=r.context.desktop.adoptDocument;r.context.desktop.adoptDocument=async p=>{const reply=await route(p);advance();return reply;};}else{const route=r.context.desktop.acquireDocument;r.context.desktop.acquireDocument=async p=>{const reply=await route(p);advance();return reply;};}assert.equal(await r.context.runAction('retry-queued-open'),false);assert.equal(r.context.fileOpenOperation,next);assert.equal(r.context.documentActionLease,next);assert.equal(r.context.fileOpenState.status,'newer-state');assert.equal(r.context.documentActionBusy,true);assert.equal(r.context.fileOpenChecking,true);assert.equal(q.peek().request.id,request.id);assert.deepEqual(scheduled,[]);
});
test('Retry Open visibility and disabled state reflect actual safe conditions',async()=>{
  const {r,control}=await fixture();r.context.updateQueuedOpenControl();assert.equal(control.hidden,false);assert.equal(control.disabled,false);r.context.documentActionBusy=true;r.context.updateQueuedOpenControl();assert.equal(control.disabled,true);r.context.documentActionBusy=false;r.context.fileOpenState.status='idle';r.context.updateQueuedOpenControl();assert.equal(control.hidden,true);r.context.fileOpenState.status='blocked';r.context.desktop.adoptDocument=null;r.context.updateQueuedOpenControl();assert.equal(control.hidden,true);
});
test('production button begins hidden and binds only the explicit retry action',async()=>{
  const html=await fs.readFile(path.join(root,'index.html'),'utf8'),app=await fs.readFile(path.join(root,'app.mjs'),'utf8');assert.match(html,/<button id="retry-open-request"[^>]*hidden disabled/);assert.match(app,/\$\('retry-open-request'\)\.addEventListener\('click',\(\)=>runAction\('retry-queued-open'\)\)/);assert.match(await fs.readFile(path.join(root,'styles.css'),'utf8'),/\[hidden\]\{display:none!important\}/);
});
for(const mutation of ['edit','request-id','replacement'])test('retry acknowledgment cannot attach to '+mutation+' during IPC',async()=>{
  const {r,q,request,scheduled}=await fixture(),route=r.context.desktop.acquireDocument;r.context.desktop.acquireDocument=async p=>{const reply=await route(p);if(mutation==='edit')line(r.context.editor,41);else if(mutation==='request-id')r.context.fileOpenState.pending.id='newer-request';else r.context.editor=core.createEditor();return reply;};assert.equal(await r.context.runAction('retry-queued-open'),false);assert.equal(q.peek().request.id,request.id);assert.equal(r.context.fileOpenState.status,'blocked');assert.deepEqual(scheduled,[]);
});
test('malformed retry acknowledgment quarantines without scheduling and never reads accessors',async()=>{
  const {r,q,request,scheduled}=await fixture();let reads=0;r.context.desktop.acquireDocument=async()=>Object.defineProperty({ok:true},'id',{enumerable:true,get(){reads++;return request.id;}});assert.equal(await r.context.runAction('retry-queued-open'),false);assert.equal(reads,0);assert.equal(r.context.documentBindingFailure,'unacknowledged');assert.equal(q.peek().request.id,request.id);assert.deepEqual(scheduled,[]);
});
test('request ID mutated during reconciliation cannot unblock the queue',async()=>{
  const {r,q,request,scheduled}=await fixture();line(r.context.editor,40);r.context.documentBindingFailure='local-conflict';const route=r.context.desktop.adoptDocument;let retryCalls=0;r.context.desktop.adoptDocument=async p=>{const reply=await route(p);r.context.fileOpenState.pending.id='newer-request';return reply;};r.context.desktop.acquireDocument=async()=>{retryCalls++;assert.fail('No retry after request changes');};assert.equal(await r.context.runAction('retry-queued-open'),false);assert.equal(retryCalls,0);assert.equal(q.peek().request.id,request.id);assert.deepEqual(scheduled,[]);
});
