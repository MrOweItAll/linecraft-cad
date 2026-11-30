import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import * as importer from '../dwg-import.mjs';
import {root,core,mainHarness,rendererHarness,ordinary,literal,clone,plain,line,editorSnapshot} from './dxf-renderer-harness.mjs';
const {createNativeOpenQueue}=createRequire(import.meta.url)('../desktop/open-files.cjs');
let folder;test.before(async()=>{folder=await fs.mkdtemp(path.join(root,'work','acquisition-receipt-'));});
async function fixture({kind='open',custody=false,dxf=false,packaged=true,loss='finish',consumeFails=false}={}){
  const filename=path.join(folder,`${crypto.randomUUID()}.${dxf?'dxf':'linecraft'}`),text=dxf?literal.dxfCustody.capture.source:custody?core.createEditor(literal).serialize():ordinary();await fs.writeFile(filename,text);
  const h=mainHarness({fsAdapter:fs,importer,packaged,userData:folder,queueFactory:options=>{const queue=createNativeOpenQueue({...options,fs});return consumeFails?{...queue,consumeClaim:()=>false}:queue;}});h.setOpenHook(async()=>({canceled:false,filePaths:[filename]}));
  const q=vm.runInContext('nativeOpenQueue',h.context);if(kind==='request')q.enqueueRequests([{kind:'file',path:filename},{kind:'file',path:filename+'.next.linecraft'}]);
  const id=kind==='request'?q.peek().request.id:null,e=core.createEditor();line(e,10);const accepted=await h.adopt(e.serialize());assert.equal(accepted.ok,true);
  let lose=loss;const calls=[],route=async p=>{calls.push(plain(p));const reply=clone(await h.invoke('linecraft:document-acquire',p));if(p.action===lose){lose=null;throw Error('lost reply');}return reply;};
  const r=rendererHarness({editor:e,binding:null,desktop:{adoptDocument:p=>h.invoke('linecraft:document-adopt',p).then(clone),acquireDocument:route,setDocumentState:p=>h.sendState(p),confirmBoundDiscard:p=>h.invoke('linecraft:document-confirm-discard',p).then(clone)}});
  Object.assign(r.context,{developmentMode:!packaged,fileOpenOperation:null,fileOpenChecking:false,fileOpenNotified:false,fileOpenTimer:null,fileOpenState:{ready:false,status:'idle',pending:null,lastResult:null},fileOpenDeferredId:null,pendingDevelopmentReload:false});
  if(!packaged){Object.assign(r.context,{developmentBinding:null,developmentTargetVerified:false,developmentNegotiationEpoch:0,developmentNegotiationCancel:null,developmentNegotiationPromise:null,validDevelopmentBinding:r.context.validAcquisitionTicket});r.load('consumeDevelopmentBinding');}
  for(const n of ['save','canDiscard','validOpenRequestId','updateQueuedOpenControl','dismissBoundOpenRequest','pumpBoundFileOpen','pumpFileOpen','runAction'])r.load(n);
  const scheduled=[];r.context.scheduleFileOpen=delay=>scheduled.push(delay);r.context.documentTransportBinding=clone(accepted.binding);assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);
  const recovery=()=>vm.runInContext('documentAcquisitionRecovery',r.context),receipt=()=>vm.runInContext('completedDocumentAcquisition',h.context);
  const start=()=>kind==='request'?r.context.pumpFileOpen():r.context.acquireDesktopDocument(null,kind),resolve=()=>r.context.runAction('check-acquired-open');
  return{h,r,q,id,e,filename,text,calls,scheduled,route,start,resolve,recovery,receipt,lose:phase=>lose=phase};
}
for(const options of [{},{custody:true},{kind:'new'},{dxf:true},{packaged:false}])test('lost finish recovers actual committed editor without replay '+JSON.stringify(options),async()=>{
  const f=await fixture(options),old=editorSnapshot(f.e);await f.start();assert.equal(f.r.context.documentBindingFailure,'unknown-delivery');assert.ok(f.recovery());const committed=editorSnapshot(f.e),main=f.h.state(),effects=f.h.effects.length;
  assert.equal(await f.resolve(),true);assert.equal(f.r.context.editor,f.e);assert.deepEqual(editorSnapshot(f.e),committed);assert.equal(f.recovery(),null);assert.equal(f.r.context.documentBindingFailure,null);assert.equal(f.r.context.documentName,options.kind==='new'?'Untitled drawing':path.basename(f.filename).replace(/\.dxf$/i,'.linecraft'));
  assert.equal(f.r.context.isDirty(),Boolean(options.dxf));assert.equal(f.calls.filter(p=>p.action==='finish').length,1);assert.equal(f.h.effects.slice(effects).some(x=>['open-chooser','chooser','write'].includes(x[0])),false);assert.equal(f.h.state().drawingPath,main.drawingPath);assert.equal(await fs.readFile(f.filename,'utf8'),f.text);
  assert.equal(f.e.undo().ok,true);assert.equal(f.e.serialize(),old.native);assert.equal(f.e.redo().ok,true);assert.equal(f.e.serialize(),committed.native);if(options.custody||options.dxf)assert.equal(f.e.recoverDXFOriginal().source,literal.dxfCustody.capture.source);
});
test('normal success clears local receipt and does not expose recovery',async()=>{const f=await fixture({loss:null});assert.equal((await f.start()).ok,true);assert.equal(f.recovery(),null);assert.equal(f.r.context.acquiredOpenRecoveryAllowed(),false);assert.equal(await f.resolve(),false);});
test('queued finish recovery peeks fresh and never consumes or retries the former head',async()=>{
  const f=await fixture({kind:'request'});await f.start();const next=f.q.peek().request.id;assert.notEqual(next,f.id);assert.equal(f.r.context.fileOpenState.pending.id,f.id);assert.equal(await f.resolve(),true);assert.equal(f.q.peek().request.id,next);assert.equal(f.r.context.fileOpenState.pending,null);assert.equal(f.r.context.fileOpenState.status,'idle');assert.deepEqual(f.scheduled,[undefined]);assert.equal(f.calls.filter(p=>['finish','retry-request','dismiss-request'].includes(p.action)).length,1);
});
test('late edits before recovery retain history and acquired baseline, then acknowledge current content',async()=>{
  const f=await fixture();await f.start();const baseline=f.recovery().baseline;line(f.e,42);const edited=editorSnapshot(f.e);assert.equal(await f.resolve(),true);assert.deepEqual(editorSnapshot(f.e),edited);assert.equal(f.r.context.savedFingerprint,baseline);assert.equal(f.r.context.isDirty(),true);assert.equal(f.r.context.documentBindingFailure,null);assert.equal(vm.runInContext('acceptedDocument.text',f.h.context),edited.native);assert.equal(f.recovery(),null);
});
for(const phase of ['inspect-finish','confirm-finish'])test('edit during '+phase+' preserves local drawing and baseline for explicit retry',async()=>{
  const f=await fixture();await f.start();const baseline=f.r.context.savedFingerprint,name=f.r.context.documentName,record=f.recovery();let edited;f.r.context.desktop.acquireDocument=async p=>{const result=await f.route(p);if(p.action===phase){line(f.e,43);edited=editorSnapshot(f.e);}return result;};assert.equal(await f.resolve(),false);assert.deepEqual(editorSnapshot(f.e),edited);assert.equal(f.r.context.savedFingerprint,baseline);assert.equal(f.r.context.documentName,name);assert.equal(f.recovery(),record);f.r.context.desktop.acquireDocument=f.route;assert.equal(await f.resolve(),true);assert.equal(f.r.context.isDirty(),true);
});
for(const phase of ['inspect-finish','confirm-finish'])test('lost '+phase+' acknowledgment retains record and is safely repeatable',async()=>{
  const f=await fixture();await f.start();const record=f.recovery(),before=editorSnapshot(f.e);f.lose(phase);assert.equal(await f.resolve(),false);assert.equal(f.recovery(),record);assert.deepEqual(editorSnapshot(f.e),before);assert.equal(await f.resolve(),true);assert.equal(f.calls.filter(p=>p.action==='finish').length,1);
});
for(const phase of ['inspect-finish','confirm-finish'])test('malformed '+phase+' reply cannot publish metadata or release quarantine',async()=>{
  const f=await fixture();await f.start();const record=f.recovery(),baseline=f.r.context.savedFingerprint,name=f.r.context.documentName;f.r.context.desktop.acquireDocument=async p=>{const reply=await f.route(p);return p.action===phase?{...reply,extra:true}:reply;};assert.equal(await f.resolve(),false);assert.equal(f.recovery(),record);assert.equal(f.r.context.savedFingerprint,baseline);assert.equal(f.r.context.documentName,name);assert.equal(f.r.context.documentBindingFailure,'unknown-delivery');
});
test('replacement editor and new epoch cannot adopt old completion metadata',async()=>{
  const f=await fixture();await f.start();const baseline=f.r.context.savedFingerprint;f.r.context.editor=core.createEditor();assert.equal(await f.resolve(),false);assert.equal(f.r.context.savedFingerprint,baseline);f.r.context.editor=f.e;f.r.context.documentBindingEpoch++;assert.equal(await f.resolve(),false);
});
test('newer operation owns its lease and state after obsolete recovery completion',async()=>{
  const f=await fixture();await f.start();const lease={newer:true};f.r.context.desktop.acquireDocument=async p=>{const reply=await f.route(p);if(p.action==='inspect-finish'){f.r.context.documentBindingEpoch++;f.r.context.fileOpenOperation=lease;f.r.context.documentActionLease=lease;}return reply;};assert.equal(await f.resolve(),false);assert.equal(f.r.context.documentActionLease,lease);assert.equal(f.r.context.fileOpenOperation,lease);assert.equal(f.r.context.fileOpenChecking,true);assert.equal(f.r.context.documentActionBusy,true);
});
test('lost follow-on adoption cannot masquerade as another lost finish',async()=>{
  const f=await fixture();await f.start();line(f.e,44);const before=editorSnapshot(f.e),adopt=f.r.context.desktop.adoptDocument;f.r.context.desktop.adoptDocument=async p=>{await adopt(p);throw Error('lost follow-on adoption');};assert.equal(await f.resolve(),false);assert.equal(f.recovery(),null);assert.equal(f.r.context.documentBindingFailure,'unknown-delivery');assert.deepEqual(editorSnapshot(f.e),before);assert.equal(await f.resolve(),false);
});
test('main receipt and confirmation are detached, repeatable and perform no publication',async()=>{
  const f=await fixture();await f.start();const record=f.recovery(),request=action=>({version:1,action,ticket:record.ticket,binding:clone(record.binding)}),before=f.h.state(),effects=f.h.effects.length;
  const inspected=await f.h.invoke('linecraft:document-acquire',request('inspect-finish')),confirm={...request('confirm-finish'),challenge:inspected.challenge},one=await f.h.invoke('linecraft:document-acquire',confirm);assert.equal(one.ok,true);one.binding.token='changed';one.name='changed';const two=await f.h.invoke('linecraft:document-acquire',confirm);assert.equal(two.ok,true);assert.equal(two.binding.token,record.binding.token);assert.equal(two.name,record.name);assert.deepEqual(f.h.state(),before);assert.equal(f.h.effects.length,effects);assert.equal(Object.isFrozen(f.receipt()),true);assert.equal(Object.isFrozen(f.receipt().response),true);
});
for(const mutation of ['rendererLoadEpoch++','mainWindow.webContents.mainFrame={url:INDEX_URL}','drawingPath="changed"','documentState={...documentState}','acceptedDocument={...acceptedDocument}','pendingDocumentAcquisition={phase:"other"}','fileOperationBusy=true','clipboardOperationBusy=true'])test('main current identity refuses '+mutation,async()=>{
  const f=await fixture();await f.start();const record=f.recovery(),payload={version:1,action:'inspect-finish',ticket:record.ticket,binding:clone(record.binding)};vm.runInContext(mutation,f.h.context);assert.equal((await f.h.invoke('linecraft:document-acquire',payload)).ok,false);assert.ok(f.recovery());
});
test('foreign tickets, bindings, challenge and extra fields refuse without effects',async()=>{
  const f=await fixture();await f.start();const r=f.recovery(),base={version:1,action:'inspect-finish',ticket:r.ticket,binding:clone(r.binding)},effects=f.h.effects.length;
  for(const p of [{...base,ticket:crypto.randomUUID()},{...base,binding:{...base.binding,token:crypto.randomUUID()}},{...base,path:'PRIVATE'},{...base,action:'confirm-finish',challenge:crypto.randomUUID()}])assert.equal((await f.h.invoke('linecraft:document-acquire',p)).ok,false);assert.equal(f.h.effects.length,effects);
});
for(const phase of ['prepare','adopt'])test('lost '+phase+' has no completed local receipt before explicit intent resolution',async()=>{const f=await fixture({loss:phase});await f.start();assert.equal(f.recovery(),null);assert.equal(f.receipt(),null);assert.ok(vm.runInContext('documentAcquisitionIntent',f.r.context));assert.equal(await f.resolve(),true);assert.equal(f.recovery(),null);assert.equal(vm.runInContext('documentAcquisitionIntent',f.r.context),null);});
test('prepublication identity allocation failure cannot activate a completed receipt',async()=>{
  const f=await fixture({packaged:false,loss:null});const route=f.r.context.desktop.acquireDocument;f.r.context.desktop.acquireDocument=async p=>{if(p.action==='finish')vm.runInContext('randomUUID=()=>{throw Error("allocation");}',f.h.context);return route(p);};assert.equal((await f.start()).ok,false);assert.equal(f.receipt(),null);assert.equal(await f.resolve(),false);
});
test('recovery control is hidden without record and disabled during a draft',async()=>{
  const f=await fixture(),control={};f.r.context.document.getElementById=id=>id==='check-acquired-open'?control:null;f.r.context.updateAcquiredOpenControl();assert.equal(control.hidden,true);await f.start();f.r.context.updateAcquiredOpenControl();assert.equal(control.hidden,false);assert.equal(control.disabled,false);f.r.context.ordinaryGripStage={phase:'pressed'};const before=f.calls.length;assert.equal(await f.resolve(),false);f.r.context.updateAcquiredOpenControl();assert.equal(control.disabled,true);assert.equal(f.calls.length,before);
});
test('consumed queued request with late edit offers Check Open and refuses Retry Open',async()=>{
  const f=await fixture({kind:'request',loss:null});f.r.load('queuedOpenRetryAllowed');f.r.load('retryQueuedOpen');const route=f.r.context.desktop.acquireDocument;f.r.context.desktop.acquireDocument=async p=>{const reply=await route(p);if(p.action==='finish')line(f.e,45);return reply;};await f.start();assert.equal(f.r.context.documentBindingFailure,'local-conflict');assert.ok(f.recovery());assert.equal(f.r.context.queuedOpenRetryAllowed(),false);assert.equal(f.r.context.acquiredOpenRecoveryAllowed(),true);assert.equal(await f.r.context.retryQueuedOpen(),false);f.r.context.desktop.acquireDocument=route;assert.equal(await f.resolve(),true);assert.equal(f.r.context.fileOpenState.pending,null);assert.equal(f.r.context.isDirty(),true);
});
for(const lose of [false,true])test('confirmed consumed queue ID retires before follow-on synchronization lose='+lose,async()=>{
  const f=await fixture({kind:'request'});await f.start();line(f.e,46);const adopt=f.r.context.desktop.adoptDocument;let changed=false;f.r.context.desktop.adoptDocument=async p=>{assert.equal(f.r.context.fileOpenState.pending,null);assert.equal(f.recovery(),null);const reply=await adopt(p);if(lose)throw Error('lost adoption');if(!changed){changed=true;line(f.e,47);}return reply;};assert.equal(await f.resolve(),!lose);assert.equal(f.r.context.fileOpenState.pending,null);assert.notEqual(f.q.peek().request.id,f.id);if(lose){assert.equal(f.r.context.documentBindingFailure,'unknown-delivery');assert.deepEqual(f.scheduled,[]);}else{assert.equal(f.r.context.documentBindingFailure,null);assert.deepEqual(f.scheduled,[undefined]);assert.equal(vm.runInContext('acceptedDocument.text',f.h.context),f.e.serialize());}
});
test('failed guarded queue consumption cannot create a terminal receipt',async()=>{
  const f=await fixture({kind:'request',loss:null,consumeFails:true});await f.start();assert.equal(f.receipt(),null);assert.equal(f.q.peek().request.id,f.id);assert.equal(await f.resolve(),false);
});
test('only one completion and challenge are retained and earlier tokens cannot resolve a later Open',async()=>{
  const f=await fixture();await f.start();const first=f.recovery(),payload={version:1,action:'inspect-finish',ticket:first.ticket,binding:clone(first.binding)},inspect=await f.h.invoke('linecraft:document-acquire',payload);assert.equal(inspect.ok,true);assert.equal(await f.resolve(),true);assert.equal((await f.start()).ok,true);assert.notEqual(f.receipt().ticket,first.ticket);assert.equal((await f.h.invoke('linecraft:document-acquire',{...payload,action:'confirm-finish',challenge:inspect.challenge})).ok,false);assert.equal(f.recovery(),null);
});
for(const phase of ['inspect-finish','confirm-finish'])test('new gesture during '+phase+' defers metadata acknowledgment without draft cleanup',async()=>{
  const f=await fixture();await f.start();const baseline=f.r.context.savedFingerprint,record=f.recovery();f.r.context.desktop.acquireDocument=async p=>{const reply=await f.route(p);if(p.action===phase)f.r.context.ordinaryGripStage={phase:'pressed'};return reply;};assert.equal(await f.resolve(),false);assert.equal(f.recovery(),record);assert.equal(f.r.context.savedFingerprint,baseline);assert.deepEqual(f.r.context.ordinaryGripStage,{phase:'pressed'});
});
test('new inspection invalidates the earlier challenge and stale confirmation has no effects',async()=>{
  const f=await fixture();await f.start();const r=f.recovery(),inspect={version:1,action:'inspect-finish',ticket:r.ticket,binding:clone(r.binding)},a=await f.h.invoke('linecraft:document-acquire',inspect),b=await f.h.invoke('linecraft:document-acquire',inspect),confirm=challenge=>({...inspect,action:'confirm-finish',challenge}),before=f.h.state();assert.notEqual(a.challenge,b.challenge);assert.equal((await f.h.invoke('linecraft:document-acquire',confirm(a.challenge))).ok,false);assert.equal((await f.h.invoke('linecraft:document-acquire',confirm(b.challenge))).ok,true);assert.deepEqual(f.h.state(),before);vm.runInContext('documentState={...documentState}',f.h.context);assert.equal((await f.h.invoke('linecraft:document-acquire',confirm(b.challenge))).ok,false);
});
test('inspection allocation failure preserves the completed receipt and existing challenge',async()=>{
  const f=await fixture();await f.start();const r=f.recovery(),inspect={version:1,action:'inspect-finish',ticket:r.ticket,binding:clone(r.binding)},reply=await f.h.invoke('linecraft:document-acquire',inspect),before=f.h.state(),receipt=f.receipt();vm.runInContext('randomUUID=()=>{throw Error("allocation");}',f.h.context);assert.equal((await f.h.invoke('linecraft:document-acquire',inspect)).ok,false);assert.equal(f.receipt(),receipt);assert.equal((await f.h.invoke('linecraft:document-acquire',{...inspect,action:'confirm-finish',challenge:reply.challenge})).ok,true);assert.deepEqual(f.h.state(),before);
});
for(const kind of ['open','new','request'])test('actual '+kind+' outer cleanup enables Check Open after lost finish',async()=>{
  const f=await fixture({kind}),control={};f.r.context.document.getElementById=id=>id==='check-acquired-open'?control:null;f.r.context.update=()=>f.r.context.updateAcquiredOpenControl();f.r.context.editorDialogOpen=()=>false;f.r.load('newDrawing');f.r.load('openDrawing');if(kind==='request')await f.r.context.pumpFileOpen();else await f.r.context.runAction(kind);assert.ok(f.recovery());assert.equal(f.r.context.documentActionBusy,false);assert.equal(f.r.context.fileOpenChecking,false);assert.equal(control.hidden,false);assert.equal(control.disabled,false);
});
