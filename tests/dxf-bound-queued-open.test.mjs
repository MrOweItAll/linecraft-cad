import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {root,core,mainHarness,rendererHarness,ordinary,literal,clone,plain,latch,entered,line,editorSnapshot} from './dxf-renderer-harness.mjs';
const {createNativeOpenQueue,parseNativeLaunchArguments}=createRequire(import.meta.url)('../desktop/open-files.cjs');
let folder;test.before(async()=>{folder=await fs.mkdtemp(path.join(root,'work','bound-queue-'));});
async function fixture({dirty=false,custody=false,second=false,packaged=true,initialCustody=true,launchPath=null}={}){
  const filename=path.join(folder,`${crypto.randomUUID()}.linecraft`),text=custody?core.createEditor(literal).serialize():ordinary();await fs.writeFile(filename,text);
  const h=mainHarness({fsAdapter:fs,packaged,userData:folder,queueFactory:options=>createNativeOpenQueue({...options,fs})});
  const q=vm.runInContext('nativeOpenQueue',h.context);
  const requests=launchPath===null?[{kind:'file',path:filename}]:
    parseNativeLaunchArguments(['Linecraft.exe',launchPath,filename],{cwd:folder}).requests;
  q.enqueueRequests(requests);const id=q.peek().request.id;
  let secondFile=null;if(second){secondFile=path.join(folder,`${crypto.randomUUID()}.linecraft`);await fs.writeFile(secondFile,ordinary());q.enqueueRequests([{kind:'file',path:secondFile}]);}
  const accepted=await h.adopt(core.createEditor(initialCustody?literal:{}).serialize());assert.equal(accepted.ok,true);
  const r=rendererHarness({editor:core.createEditor(initialCustody?literal:{}),binding:null,desktop:{adoptDocument:p=>h.invoke('linecraft:document-adopt',p).then(clone),acquireDocument:p=>h.invoke('linecraft:document-acquire',p).then(clone),saveBoundDocument:p=>h.invoke('linecraft:document-save',p).then(clone),confirmBoundDiscard:p=>h.invoke('linecraft:document-confirm-discard',p).then(clone),setDocumentState:p=>h.sendState(p),openRequest:()=>assert.fail('Bound pump cannot use legacy open request')}});
  Object.assign(r.context,{fileOpenOperation:null,fileOpenChecking:false,fileOpenNotified:false,fileOpenTimer:null,fileOpenState:{ready:false,status:'idle',pending:null,lastResult:null},fileOpenDeferredId:null,pendingDevelopmentReload:false});
  for(const n of ['save','canDiscard','validOpenRequestId','updateQueuedOpenControl','dismissBoundOpenRequest','pumpBoundFileOpen','pumpFileOpen'])r.load(n);
  const scheduled=[];r.context.scheduleFileOpen=delay=>scheduled.push(delay);r.context.documentTransportBinding=clone(accepted.binding);if(dirty)r.context.importedAwaitingSave=true;assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);
  const binding=()=>clone(r.context.documentTransportBinding),request=p=>h.invoke('linecraft:document-acquire',p),prepare=()=>request({version:1,action:'prepare-request',id,expectedBinding:binding()}),snapshot=()=>plain(vm.runInContext('({drawingPath,documentState,acceptedText:acceptedDocument.text,binding:acceptedDocument.binding,pending:pendingDocumentAcquisition?.phase??null})',h.context));
  return{h,r,q,id,filename,text,secondFile,scheduled,binding,request,prepare,snapshot};
}
function queueFixture(){const q=createNativeOpenQueue({validateDrawing:async()=>{}});q.enqueueRequests([{kind:'file',path:path.join(root,'first.linecraft')},{kind:'file',path:path.join(root,'second.linecraft')}]);return{q,id:q.peek().request.id};}
test('claim is main-only, immutable, exclusive and released without consuming the head',()=>{
  const {q,id}=queueFixture(),c=q.claimHead(id);assert.equal(Object.isFrozen(c),true);assert.equal(q.claimCurrent(c),true);assert.equal(q.claimCurrent({...c}),false);assert.throws(()=>q.claimHead(id));assert.throws(()=>q.cancel(id));assert.equal(q.dismissHead(id),false);assert.equal(q.consumeClaim(c),false);assert.equal(q.releaseClaim(c),true);assert.equal(q.peek().request.id,id);assert.equal(q.claimCurrent(c),false);assert.equal(q.claimHead(id).id,id);
});
for(const adopted of [false,true])test('queue reset invalidates claim and preserves unresolved adoption='+adopted,()=>{
  const {q,id}=queueFixture(),c=q.claimHead(id);if(adopted)assert.equal(q.markClaimAdopted(c),true);q.rendererReset();assert.equal(q.claimCurrent(c),false);assert.equal(q.consumeClaim(c),false);assert.equal(q.peek().request.id,id);assert.equal(q.boundBlocked(),adopted);if(adopted){assert.throws(()=>q.claimHead(id));assert.equal(q.dismissHead(id),false);}else assert.equal(q.claimHead(id).id,id);
});
test('adopted release blocks replay and cannot dismiss or consume a later head',()=>{
  const {q,id}=queueFixture(),c=q.claimHead(id);assert.equal(q.markClaimAdopted(c),true);assert.equal(q.releaseClaim(c),true);assert.equal(q.boundBlocked(),true);assert.equal(q.dismissHead(id),false);assert.equal(q.consumeClaim(c),false);assert.equal(q.peek().request.id,id);
});
test('consume is synchronous and notification failure cannot undo queue publication',()=>{
  let throws=false;const q=createNativeOpenQueue({validateDrawing:async()=>{},onPending:()=>{if(throws)throw Error('notification');}});q.enqueueRequests([{kind:'file',path:path.join(root,'a.linecraft')},{kind:'file',path:path.join(root,'b.linecraft')}]);const id=q.peek().request.id,c=q.claimHead(id);q.markClaimAdopted(c);throws=true;assert.equal(q.consumeClaim(c),true);assert.doesNotThrow(()=>q.announce());assert.notEqual(q.peek().request.id,id);assert.equal(q.consumeClaim(c),false);
});
for(const custody of [false,true])for(const choice of [0,1,2])test(`actual pump dirty choice ${choice}, custody=${custody}`,async()=>{
  const {h,r,q,id,text,filename,snapshot}=await fixture({dirty:true,custody});h.setMessageHook(async()=>({response:choice}));const editor=r.context.editor,before=editorSnapshot(editor);await r.context.pumpFileOpen();assert.equal(r.context.fileOpenChecking,false);assert.equal(r.context.documentActionBusy,false);assert.equal(r.context.documentActionLease,null);assert.equal(q.peek().request,null);assert.equal(r.context.editor,editor);
  if(choice===2){assert.equal(r.context.fileOpenState.lastResult.status,'cancelled');assert.deepEqual(editorSnapshot(editor),before);}
  else{assert.equal(r.context.fileOpenState.lastResult.status,'opened');assert.equal(editor.serialize(),text);assert.equal(r.context.isDirty(),false);assert.equal(snapshot().drawingPath,filename);if(custody)assert.equal(editor.recoverDXFOriginal().source,literal.dxfCustody.capture.source);assert.equal(editor.undo().ok,true);assert.equal(editor.serialize(),before.native);assert.equal(editor.redo().ok,true);}
  assert.equal(await fs.readFile(filename,'utf8'),text);
});
test('two queued native files advance FIFO only after successful finish',async()=>{
  const {h,r,q,id,secondFile}=await fixture({second:true});const route=r.context.desktop.acquireDocument;r.context.desktop.acquireDocument=async p=>{if(p.action==='finish')assert.equal(q.peek().request.id,id);return route(p);};await r.context.pumpFileOpen();assert.notEqual(q.peek().request.id,id);assert.equal(r.context.fileOpenState.lastResult.status,'opened');r.context.desktop.acquireDocument=route;await r.context.pumpFileOpen();assert.equal(q.peek().request,null);assert.equal(h.state().drawingPath,secondFile);
});
test('failed Save retains head, blocks automatic progression and never means Cancel',async()=>{
  const {h,r,q,id,scheduled}=await fixture({dirty:true});h.setMessageHook(async()=>({response:0}));r.context.desktop.saveBoundDocument=async()=>({ok:false,code:'DOCUMENT_SAVE_INVALID',writeState:'not-written',error:'not saved'});const before=editorSnapshot(r.context.editor);await r.context.pumpFileOpen();assert.equal(q.peek().request.id,id);assert.equal(r.context.fileOpenState.status,'blocked');assert.deepEqual(editorSnapshot(r.context.editor),before);assert.deepEqual(scheduled,[]);await r.context.pumpFileOpen();assert.equal(q.peek().request.id,id);
});
test('busy draft defers before queue claim or cleanup',async()=>{
  const {r,q,id,scheduled}=await fixture();r.context.ordinaryGripStage={phase:'pressed'};await r.context.pumpFileOpen();assert.deepEqual(r.context.ordinaryGripStage,{phase:'pressed'});assert.equal(q.peek().request.id,id);assert.equal(q.boundBlocked(),false);assert.equal(r.context.fileOpenState.status,'deferred');assert.deepEqual(scheduled,[250]);
});
test('known terminal parse error is acknowledged and dismissed without changing current drawing',async()=>{
  const {r,q,filename,snapshot}=await fixture();await fs.writeFile(filename,'bad');const before=editorSnapshot(r.context.editor),main=snapshot();await r.context.pumpFileOpen();assert.equal(q.peek().request,null);assert.equal(r.context.fileOpenState.lastResult.status,'error');assert.deepEqual(editorSnapshot(r.context.editor),before);assert.deepEqual(snapshot(),main);
});
test('an acknowledged Explorer format rejection directs the user to in-app Open',async()=>{
  const {h,r,q,id,filename,snapshot}=await fixture({dirty:true,launchPath:'sample.DXF'});
  h.setMessageHook(async()=>({response:1}));
  const state=r.context,before=editorSnapshot(state.editor),beforeMain=snapshot(),calls=[];
  const route=state.desktop.acquireDocument;
  state.desktop.acquireDocument=async request=>{
    const reply=await route(request);
    calls.push({request,reply});
    return reply;
  };
  await state.pumpFileOpen();
  const notice='Explorer opening supports native .linecraft files only. Use Open for other drawing formats.';
  assert.deepEqual(r.effects.filter(([kind])=>kind==='log'||kind==='toast'),[['log',notice,'error'],['toast',notice]]);
  assert.deepEqual(calls.map(row=>row.request.action),['peek-request','prepare-request','dismiss-request']);
  assert.deepEqual(calls[1].reply,{ok:false,code:'DOCUMENT_REQUEST_UNSUPPORTED_FORMAT',id});
  assert.equal(calls[2].request.id,id);
  assert.equal(calls[2].request.reason,'terminal-error');
  assert.deepEqual(editorSnapshot(state.editor),before);
  assert.deepEqual(snapshot(),beforeMain);
  assert.equal(state.isDirty(),true);
  assert.equal(state.documentBindingFailure,null);
  const second=q.peek().request;
  assert.notEqual(second.id,id);
  assert.equal(second.name,path.basename(filename));
  await state.pumpFileOpen();
  assert.equal(state.fileOpenState.lastResult.id,second.id);
  assert.equal(state.fileOpenState.lastResult.status,'opened');
  assert.equal(q.peek().request,null);
});
test('a different invalid Explorer launch keeps the generic queued Open notice',async()=>{
  const {r,q,id}=await fixture({launchPath:'https://example.invalid/drawing.dxf'});
  await r.context.pumpFileOpen();
  const notice='The queued drawing could not be opened.';
  assert.deepEqual(r.effects.filter(([kind])=>kind==='log'||kind==='toast'),[['log',notice,'error'],['toast',notice]]);
  assert.notEqual(q.peek().request.id,id);
  assert.equal(r.context.documentBindingFailure,null);
});
test('a format rejection naming a different queued request keeps the guard',async()=>{
  const {r,q,id,scheduled}=await fixture({launchPath:'sample.dxf'});
  const state=r.context,route=state.desktop.acquireDocument,actions=[];
  state.desktop.acquireDocument=async request=>{
    actions.push(request.action);
    const reply=await route(request);
    return request.action==='prepare-request'?{...reply,id:'another-request'}:reply;
  };
  await state.pumpFileOpen();
  assert.deepEqual(actions,['peek-request','prepare-request']);
  assert.equal(state.documentBindingFailure,'unacknowledged');
  assert.equal(state.fileOpenState.status,'blocked');
  assert.equal(q.peek().request.id,id);
  assert.deepEqual(r.effects.filter(([kind])=>kind==='log'||kind==='toast'),[]);
  assert.deepEqual(scheduled,[]);
});
for(const phase of ['prepare-request','adopt','finish','dismiss-request'])test('lost '+phase+' reply never advances blindly or cancels another head',async()=>{
  const {h,r,q,id,scheduled}=await fixture({second:true,dirty:phase==='dismiss-request'});if(phase==='dismiss-request')h.setMessageHook(async()=>({response:2}));const route=r.context.desktop.acquireDocument;let calls=0;r.context.desktop.acquireDocument=async p=>{calls++;const reply=await route(p);if(p.action===phase)throw Error('lost reply');return reply;};await r.context.pumpFileOpen();assert.equal(r.context.fileOpenState.status,'blocked');assert.equal(r.context.documentBindingFailure,'unknown-delivery');assert.deepEqual(scheduled,[]);const count=calls;await r.context.pumpFileOpen();assert.equal(calls,count);if(['finish','dismiss-request'].includes(phase))assert.notEqual(q.peek().request.id,id);else assert.equal(q.peek().request.id,id);
});
test('changed source after preparation refuses adoption and preserves queue/path',async()=>{
  const {r,q,id,filename,snapshot}=await fixture(),route=r.context.desktop.acquireDocument,before=snapshot();r.context.desktop.acquireDocument=async p=>{const reply=await route(p);if(p.action==='prepare-request')await fs.writeFile(filename,JSON.stringify({format:'Linecraft/1',entities:[]}));return reply;};await r.context.pumpFileOpen();assert.equal(q.peek().request.id,id);assert.equal(snapshot().drawingPath,before.drawingPath);assert.equal(r.context.fileOpenState.status,'blocked');
});
for(const phase of ['prepare-request','adopt','finish'])test('reset after '+phase+' cannot consume a newer head',async()=>{
  const {h,r,q,id,snapshot}=await fixture({second:true}),route=r.context.desktop.acquireDocument,before=snapshot();r.context.desktop.acquireDocument=async p=>{const reply=await route(p);if(p.action===phase){q.rendererReset();h.newEpoch();r.context.documentBindingEpoch++;}return reply;};await r.context.pumpFileOpen();if(phase!=='finish'){assert.equal(q.peek().request.id,id);assert.equal(snapshot().drawingPath,before.drawingPath);}else assert.notEqual(q.peek().request.id,id);assert.equal(r.context.fileOpenState.status,'blocked');
});
test('queue resets inside adoption title callback after accepted publication leave the head blocked',async()=>{
  const {h,r,q,id}=await fixture(),before=editorSnapshot(r.context.editor);h.context.__resetQueue=()=>q.rendererReset();vm.runInContext('mainWindow.setTitle=__resetQueue',h.context);await r.context.pumpFileOpen();assert.deepEqual(editorSnapshot(r.context.editor),before);assert.equal(q.peek().request.id,id);assert.equal(q.boundBlocked(),true);assert.equal(r.context.fileOpenState.status,'blocked');assert.throws(()=>q.claimHead(id));
});
test('late local edit retains head and old association with blocked adoption',async()=>{
  const {r,q,id,snapshot}=await fixture({initialCustody:false}),route=r.context.desktop.acquireDocument,before=snapshot();let edited;r.context.desktop.acquireDocument=async p=>{const reply=await route(p);if(p.action==='adopt'){line(r.context.editor,42);edited=r.context.editor.serialize();}return reply;};await r.context.pumpFileOpen();assert.equal(r.context.editor.serialize(),edited);assert.equal(q.peek().request.id,id);assert.equal(q.boundBlocked(),true);assert.equal(snapshot().drawingPath,before.drawingPath);assert.equal(r.context.fileOpenState.status,'blocked');
});
test('foreign request ID and renderer path fields refuse without consuming',async()=>{
  const {request,binding,id,q}=await fixture();for(const p of [{version:1,action:'prepare-request',id:'foreign',expectedBinding:binding()},{version:1,action:'prepare-request',id,expectedBinding:binding(),path:'PRIVATE'},{version:1,action:'dismiss-request',id:'foreign',reason:'cancel',expectedBinding:binding()}])assert.equal((await request(p)).ok,false);assert.equal(q.peek().request.id,id);assert.equal(q.boundBlocked(),false);
});
for(const phase of ['peek-request','prepare-request','adopt','finish','dismiss-request'])test('obsolete pump '+phase+' completion preserves newer operation state and lease',async()=>{
  const {h,r,q,scheduled}=await fixture({dirty:phase==='dismiss-request'});if(phase==='dismiss-request')h.setMessageHook(async()=>({response:2}));
  const route=r.context.desktop.acquireDocument,newer=Object.freeze({newer:true});r.context.desktop.acquireDocument=async p=>{const reply=await route(p);if(p.action===phase){r.context.documentBindingEpoch++;r.context.documentActionLease=newer;r.context.fileOpenOperation=newer;r.context.fileOpenState.status='newer-owned-state';r.context.fileOpenChecking=true;r.context.documentActionBusy=true;}return reply;};
  await r.context.pumpFileOpen();assert.equal(r.context.fileOpenOperation,newer);assert.equal(r.context.documentActionLease,newer);assert.equal(r.context.fileOpenState.status,'newer-owned-state');assert.equal(r.context.fileOpenChecking,true);assert.equal(r.context.documentActionBusy,true);assert.deepEqual(scheduled,[]);
});
test('legacy queue prepare/commit remains compatible while no bound claim exists',async()=>{
  const filename=path.join(folder,`${crypto.randomUUID()}.linecraft`);await fs.writeFile(filename,ordinary());const q=createNativeOpenQueue({validateDrawing:async text=>assert.equal(core.createEditor().importJSON(text).ok,true),fs});q.enqueueRequests([{kind:'file',path:filename}]);const id=q.peek().request.id,prepared=await q.prepare(id);assert.equal(prepared.text,ordinary());let received;assert.equal((await q.commit(id,async candidate=>{received=candidate;})).ok,true);assert.equal(received.path,filename);assert.equal(q.peek().request,null);
});
test('native-only path admission, deduplication and overflow descriptors survive claim consumption',()=>{
  const q=createNativeOpenQueue({validateDrawing:async()=>{},limit:1}),first=path.join(root,'first.linecraft');assert.deepEqual(q.enqueueRequests([{kind:'file',path:first},{kind:'file',path:first},{kind:'file',path:path.join(root,'next.linecraft')}]),{accepted:1,rejected:1});const id=q.peek().request.id;assert.throws(()=>q.enqueueRequests([{kind:'file',path:path.join(root,'unsupported.dxf')}]));assert.equal(q.peek().request.id,id);const c=q.claimHead(id);q.markClaimAdopted(c);assert.equal(q.consumeClaim(c),true);q.announce();const error=q.peek().request;assert.deepEqual(Object.keys(error).sort(),['id','name']);const failed=q.claimHead(error.id);assert.equal(failed.kind,'error');assert.equal(q.failClaim(failed),true);assert.equal(q.dismissHead(error.id,true),true);assert.equal(q.peek().request,null);
});
test('main dirty queued prepare refuses without claiming, reading or consuming',async()=>{
  const {h,q,id,prepare}=await fixture({dirty:true}),before=h.calls.core;assert.equal((await prepare()).ok,false);assert.equal(q.peek().request.id,id);assert.equal(q.boundBlocked(),false);assert.equal(h.calls.core,before);
});
for(const load of [1,2,3])test('queue reset at adoption core load '+load+' refuses accepted publication and dequeue',async()=>{
  const {h,q,id,prepare,request,binding,snapshot}=await fixture(),staged=await prepare();assert.equal(staged.ok,true);const before=snapshot();let calls=0;h.setLoadHook(()=>{if(++calls===load)q.rendererReset();});const reply=await request({version:1,action:'adopt',ticket:staged.ticket,expectedBinding:binding(),text:staged.text});assert.equal(reply.ok,false);assert.equal(q.peek().request.id,id);assert.equal(snapshot().acceptedText,before.acceptedText);assert.equal(snapshot().drawingPath,before.drawingPath);assert.equal(q.boundBlocked(),false);
});
test('development identity allocation failure cannot consume prepared queued head',async()=>{
  const {h,r,q,id,snapshot}=await fixture({packaged:false}),route=r.context.desktop.acquireDocument,before=snapshot();r.context.developmentMode=true;r.context.desktop.acquireDocument=async p=>{if(p.action==='finish')h.context.randomUUID=()=>{throw Error('PRIVATE');};return route(p);};await r.context.pumpFileOpen();assert.equal(q.peek().request.id,id);assert.equal(q.boundBlocked(),true);assert.equal(snapshot().drawingPath,before.drawingPath);assert.equal(r.context.fileOpenState.status,'blocked');
});
test('actual consumed finish survives a throwing next-request notifier',async()=>{
  const {h,r,q,id,secondFile}=await fixture({second:true});vm.runInContext('mainWindow.webContents.send=()=>{throw Error("notification")}',h.context);await r.context.pumpFileOpen();assert.equal(r.context.fileOpenState.lastResult.status,'opened');assert.notEqual(q.peek().request.id,id);assert.equal(q.peek().request.name,path.basename(secondFile));assert.equal(r.context.documentBindingFailure,null);
});
test('lost dirty confirmation never dismisses a queued head',async()=>{
  const {r,q,id,scheduled}=await fixture({dirty:true});r.context.desktop.confirmBoundDiscard=async()=>{throw Error('lost decision');};await r.context.pumpFileOpen();assert.equal(q.peek().request.id,id);assert.equal(r.context.fileOpenState.status,'blocked');assert.equal(r.context.documentBindingFailure,'unknown-delivery');assert.deepEqual(scheduled,[]);
});
