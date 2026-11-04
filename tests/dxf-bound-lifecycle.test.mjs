import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {core,mainHarness,rendererHarness,ordinary,literal,clone,plain,latch,entered,line,editorSnapshot} from './dxf-renderer-harness.mjs';

async function fixture({custody=false,dirty=false,packaged=true}={}) {
  const h=mainHarness({packaged,fsAdapter:{mkdir:async()=>{}},userData:'C:\\synthetic'});
  let closeHook=null,closed=false,closes=0;
  h.context.__close=()=>{closes++;if(closeHook)return closeHook();closed=true;};
  h.context.__destroyed=()=>closed;
  vm.runInContext('mainWindow.close=__close;mainWindow.isDestroyed=__destroyed;',h.context);
  const native=custody?core.createEditor(literal).serialize():ordinary(),accepted=await h.adopt(native);
  assert.equal(accepted.ok,true);
  h.sendState({dirty,name:'existing.linecraft',text:native,binding:accepted.binding});
  const snapshot=()=>plain(vm.runInContext('({drawingPath,importSaveName,documentState,developmentBinding,recoveryNonce,recoveryVerified,discardAuthorization,acceptedText:acceptedDocument.text,binding:acceptedDocument.binding,allowWindowClose})',h.context));
  return {...h,native,accepted,snapshot,setCloseHook:fn=>closeHook=fn,closes:()=>closes,
    prepare:()=>h.invoke('linecraft:document-acquire',{version:1,action:'prepare-new',expectedBinding:accepted.binding}),
    close:()=>h.invoke('linecraft:document-close',{version:1,binding:accepted.binding})};
}
async function coupled(options={}) {
  const h=await fixture(options),r=rendererHarness({editor:core.createEditor(options.custody?literal:{}),binding:null,desktop:{
    adoptDocument:async p=>clone(await h.invoke('linecraft:document-adopt',p)),
    acquireDocument:async p=>clone(await h.invoke('linecraft:document-acquire',p)),
    saveBoundDocument:async p=>clone(await h.invoke('linecraft:document-save',p)),
    confirmBoundDiscard:async p=>clone(await h.invoke('linecraft:document-confirm-discard',p)),
    closeBoundDocument:async p=>clone(await h.invoke('linecraft:document-close',p)),
    setDocumentState:p=>h.sendState(p),
    resetDocumentPath:()=>assert.fail('Bound lifecycle must not use legacy reset'),
    allowClose:()=>assert.fail('Bound lifecycle must not use legacy close')
  }});
  r.context.documentTransportBinding=clone(h.accepted.binding);
  for(const name of ['save','canDiscard','newDrawing','runAction'])r.load(name);
  Object.assign(r.context,{editorDialogOpen:()=>false,hideToolHelp:()=>{},pendingDevelopmentReload:false,
    clearDevelopmentCheckpoint:()=>assert.fail('Close must retain recovery until dispatch'),
    $:()=>({replaceChildren(){}})});
  if(options.dirty)r.context.importedAwaitingSave=true;
  assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);
  return {h,r};
}
async function mainNew(h) {
  const staged=await h.prepare();assert.equal(staged.ok,true);
  const adopted=await h.invoke('linecraft:document-acquire',{version:1,action:'adopt',ticket:staged.ticket,expectedBinding:h.accepted.binding,text:staged.text});assert.equal(adopted.ok,true);
  return {staged,adopted,finish:()=>h.invoke('linecraft:document-acquire',{version:1,action:'finish',ticket:staged.ticket,binding:adopted.binding})};
}

test('main stages its own empty New without file chooser or changing accepted association',async()=>{
  const h=await fixture({custody:true}),before=h.snapshot(),staged=await h.prepare();
  assert.equal(staged.ok,true);assert.equal(staged.text,ordinary());assert.equal(staged.name,'Untitled drawing');assert.equal(staged.imported,false);
  assert.deepEqual(h.snapshot(),before);assert.equal(h.effects.some(e=>e[0].includes('chooser')),false);
});
test('direct dirty New and Close require matching discard or completed Save',async()=>{
  const h=await fixture({dirty:true}),before=h.snapshot();assert.equal((await h.prepare()).ok,false);assert.equal((await h.close()).ok,false);assert.deepEqual(h.snapshot(),before);assert.equal(h.closes(),0);
});
test('New clears association only at finish; development recovery identity is preallocated',async()=>{
  const h=await fixture({packaged:false}),before=h.snapshot(),n=await mainNew(h);
  assert.equal(h.snapshot().drawingPath,before.drawingPath);assert.equal(h.snapshot().developmentBinding,before.developmentBinding);
  const reply=await n.finish();assert.equal(reply.ok,true);assert.equal(reply.developmentBinding,null);
  const after=h.snapshot();assert.equal(after.drawingPath,null);assert.equal(after.importSaveName,null);assert.equal(after.developmentBinding,null);assert.equal(after.recoveryVerified,false);assert.notEqual(after.recoveryNonce,before.recoveryNonce);assert.equal(after.documentState.dirty,false);assert.equal(after.acceptedText,ordinary());
});
test('failed New identity allocation leaves prior association intact',async()=>{
  const h=await fixture({packaged:false}),n=await mainNew(h),before=h.snapshot();h.context.randomUUID=()=>{throw Error('PRIVATE allocation');};
  assert.equal((await n.finish()).ok,false);assert.deepEqual(h.snapshot(),before);
});
test('New dirty authorization is rechecked at adoption',async()=>{
  const h=await fixture({dirty:true});h.setMessageHook(async()=>({response:1}));assert.equal((await h.invoke('linecraft:document-confirm-discard',{version:1,binding:h.accepted.binding})).choice,'discard');
  const staged=await h.prepare();assert.equal(staged.ok,true);vm.runInContext('discardAuthorization=null',h.context);
  assert.equal((await h.invoke('linecraft:document-acquire',{version:1,action:'adopt',ticket:staged.ticket,expectedBinding:h.accepted.binding,text:staged.text})).ok,false);assert.equal(h.snapshot().acceptedText,h.native);
});
test('New discard authorization remains required through asynchronous adoption validation',async()=>{
  const h=await fixture({dirty:true});h.setMessageHook(async()=>({response:1}));await h.invoke('linecraft:document-confirm-discard',{version:1,binding:h.accepted.binding});
  const staged=await h.prepare();assert.equal(staged.ok,true);h.setLoadHook(()=>vm.runInContext('discardAuthorization=null',h.context));
  assert.equal((await h.invoke('linecraft:document-acquire',{version:1,action:'adopt',ticket:staged.ticket,expectedBinding:h.accepted.binding,text:staged.text})).ok,false);assert.equal(h.snapshot().acceptedText,h.native);
});
for(const phase of ['prepare','adopt','finish'])test('New epoch turnover refuses at '+phase,async()=>{
  const h=await fixture();if(phase==='prepare'){h.newEpoch();assert.equal((await h.prepare()).ok,false);return;}
  const staged=await h.prepare();assert.equal(staged.ok,true);
  if(phase==='adopt'){h.newEpoch();assert.equal((await h.invoke('linecraft:document-acquire',{version:1,action:'adopt',ticket:staged.ticket,expectedBinding:h.accepted.binding,text:staged.text})).ok,false);return;}
  const adopted=await h.invoke('linecraft:document-acquire',{version:1,action:'adopt',ticket:staged.ticket,expectedBinding:h.accepted.binding,text:staged.text});h.newEpoch();assert.equal((await h.invoke('linecraft:document-acquire',{version:1,action:'finish',ticket:staged.ticket,binding:adopted.binding})).ok,false);
});
test('New rejects extra renderer text and nested binding accessors before allocation',async()=>{
  const h=await fixture(),before=h.calls.core;assert.equal((await h.invoke('linecraft:document-acquire',{version:1,action:'prepare-new',expectedBinding:h.accepted.binding,text:ordinary()})).ok,false);
  h.context.__reads=0;const request=vm.runInContext('({version:1,action:"prepare-new",expectedBinding:{get format(){__reads++;return "LinecraftDocumentBinding/1"},generation:1,token:"12345678-1234-4123-8123-123456789abc"}})',h.context);
  assert.equal((await h.rawInvoke('linecraft:document-acquire',request)).ok,false);assert.equal(h.context.__reads,0);assert.equal(h.calls.core,before);
});
for(const action of ['new','close'])for(const choice of [0,1,2])test(`actual dispatcher ${action}, dirty decision ${choice}`,async()=>{
  const {h,r}=await coupled({custody:true,dirty:true});h.setMessageHook(async()=>({response:choice}));
  const before=editorSnapshot(r.context.editor),result=await r.context.runAction(action);
  assert.equal(result,choice!==2);assert.equal(r.context.documentActionBusy,false);assert.equal(r.context.documentActionLease,null);
  if(choice===2){assert.deepEqual(editorSnapshot(r.context.editor),before);assert.equal(h.closes(),0);}
  else if(action==='new'){assert.equal(r.context.editor.serialize(),ordinary());assert.equal(r.context.isDirty(),false);assert.equal(r.context.documentName,'Untitled drawing');assert.equal(h.snapshot().drawingPath,null);}
  else{assert.equal(h.closes(),1);assert.equal(r.context.closingApplication,true);assert.deepEqual(editorSnapshot(r.context.editor),before);}
});
test('custody New is Undoable; restored custody is dirty and never restores old association',async()=>{
  const {h,r}=await coupled({custody:true}),before=r.context.editor.serialize();assert.equal(await r.context.runAction('new'),true);
  assert.equal(r.context.editor.undo().ok,true);assert.equal(r.context.editor.serialize(),before);assert.equal(r.context.isDirty(),true);assert.equal(r.context.editor.recoverDXFOriginal().source,literal.dxfCustody.capture.source);
  assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);assert.equal(h.snapshot().drawingPath,null);
  assert.equal(r.context.editor.redo().ok,true);assert.equal(r.context.editor.serialize(),ordinary());assert.equal(r.context.isDirty(),false);
});
for(const action of ['new','close'])test('bound '+action+' refuses busy drafts before dispatcher cleanup',async()=>{
  const {h,r}=await coupled();r.context.ordinaryGripStage={phase:'pressed'};const effects=r.effects.length;
  assert.equal(await r.context.runAction(action),false);assert.deepEqual(r.context.ordinaryGripStage,{phase:'pressed'});assert.equal(r.effects.length,effects);assert.equal(h.closes(),0);
});
test('late edit before New commit survives with old association and explicit reconciliation',async()=>{
  const {h,r}=await coupled(),before=h.snapshot().drawingPath,route=r.context.desktop.acquireDocument;let after;
  r.context.desktop.acquireDocument=async p=>{const reply=await route(p);if(p.action==='adopt'){line(r.context.editor,90);after=r.context.editor.serialize();}return reply;};
  assert.equal(await r.context.runAction('new'),false);assert.equal(r.context.editor.serialize(),after);assert.equal(h.snapshot().drawingPath,before);assert.equal(r.context.documentBindingFailure,'local-conflict');
  assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);
});
test('late edit at New finish remains dirty against empty baseline with no old native association',async()=>{
  const {h,r}=await coupled({custody:true}),route=r.context.desktop.acquireDocument;let edited;
  r.context.desktop.acquireDocument=async p=>{const reply=await route(p);if(p.action==='finish'){line(r.context.editor,44);edited=r.context.editor.serialize();}return reply;};
  assert.equal(await r.context.runAction('new'),false);assert.equal(r.context.editor.serialize(),edited);assert.equal(r.context.documentName,'Untitled drawing');assert.equal(r.context.savedFingerprint,r.context.contentFingerprint(JSON.parse(ordinary())));assert.equal(r.context.isDirty(),true);assert.equal(h.snapshot().drawingPath,null);assert.equal(r.context.documentBindingFailure,'local-conflict');assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);
});
test('replacement editor at New finish never inherits new name/baseline or reconciles old association',async()=>{
  const {h,r}=await coupled({custody:true}),route=r.context.desktop.acquireDocument,name=r.context.documentName,baseline=r.context.savedFingerprint;let replacement;
  r.context.desktop.acquireDocument=async p=>{const reply=await route(p);if(p.action==='finish'){replacement=core.createEditor();line(replacement,55);r.context.editor=replacement;}return reply;};
  assert.equal(await r.context.runAction('new'),false);assert.equal(r.context.editor,replacement);assert.equal(r.context.documentName,name);assert.equal(r.context.savedFingerprint,baseline);assert.equal(r.context.documentBindingFailure,'association-conflict');assert.equal((await r.context.synchronizeDocumentBinding()).ok,false);assert.equal(h.snapshot().drawingPath,null);
});
for(const phase of ['adopt','finish'])test('lost New '+phase+' reply quarantines without blind retry',async()=>{
  const {h,r}=await coupled({custody:true}),route=r.context.desktop.acquireDocument;let calls=0;
  r.context.desktop.acquireDocument=async p=>{calls++;const reply=await route(p);if(p.action===phase)throw Error('lost delivery');return reply;};
  assert.equal(await r.context.runAction('new'),false);assert.equal(r.context.documentBindingFailure,'unknown-delivery');const before=calls;assert.equal(await r.context.runAction('new'),false);assert.equal(calls,before);assert.equal(h.closes(),0);
});
test('Close only dispatches a bound clean authority and keeps association/recovery intact',async()=>{
  const h=await fixture({custody:true}),before=h.snapshot(),reply=await h.close();assert.equal(reply.ok,true);assert.equal(reply.dispatched,true);assert.deepEqual(reply.binding,h.accepted.binding);assert.equal(h.closes(),1);assert.deepEqual(h.snapshot(),before);
});
for(const kind of ['throw','canceled'])test('Close '+kind+' never leaves window-close bypass armed',async()=>{
  const h=await fixture(),before=h.snapshot();h.setCloseHook(()=>{if(kind==='throw')throw Error('PRIVATE close');});const reply=await h.close();assert.equal(h.closes(),1);assert.equal(h.snapshot().allowWindowClose,false);assert.deepEqual(h.snapshot(),before);if(kind==='throw'){assert.equal(reply.ok,false);assert.equal(reply.code,'DOCUMENT_CLOSE_UNCERTAIN');}
});
for(const flag of ['fileOperationBusy','clipboardOperationBusy','documentAdoptionPending'])test('Close refuses '+flag,async()=>{
  const h=await fixture();vm.runInContext(flag+'=true',h.context);assert.equal((await h.close()).ok,false);assert.equal(h.closes(),0);
});
test('Close refuses pending New and legacy close cannot bypass accepted authority',async()=>{
  const h=await fixture();assert.equal((await h.prepare()).ok,true);assert.equal((await h.close()).ok,false);h.listeners.get('linecraft:allow-close')(h.event());assert.equal(h.closes(),0);
});
test('Close rejects extra fields, foreign renderer and accessor binding without effects',async()=>{
  const h=await fixture();assert.equal((await h.invoke('linecraft:document-close',{version:1,binding:h.accepted.binding,text:h.native})).ok,false);assert.equal((await h.rawInvoke('linecraft:document-close',{version:1,binding:h.accepted.binding},{})).ok,false);
  h.context.__reads=0;const p=vm.runInContext('({version:1,get binding(){__reads++;return null}})',h.context);assert.equal((await h.rawInvoke('linecraft:document-close',p)).ok,false);assert.equal(h.context.__reads,0);assert.equal(h.closes(),0);
});
test('lost Close reply quarantines after dispatch while preserving editor and recovery',async()=>{
  const {h,r}=await coupled({custody:true}),before=editorSnapshot(r.context.editor),route=r.context.desktop.closeBoundDocument;
  r.context.desktop.closeBoundDocument=async p=>{await route(p);throw Error('lost delivery');};assert.equal(await r.context.runAction('close'),false);assert.equal(h.closes(),1);assert.deepEqual(editorSnapshot(r.context.editor),before);assert.equal(r.context.closingApplication,true);assert.equal(r.context.documentBindingFailure,'unknown-delivery');assert.equal(await r.context.runAction('close'),false);assert.equal(h.closes(),1);
});
test('known pre-dispatch Close refusal restores usable binding without deleting recovery',async()=>{
  const {h,r}=await coupled(),route=r.context.desktop.closeBoundDocument;
  r.context.desktop.closeBoundDocument=async p=>{h.sendState({...h.snapshot().documentState,dirty:true,binding:p.binding});return route(p);};
  assert.equal(await r.context.runAction('close'),false);assert.equal(h.closes(),0);assert.equal(r.context.closingApplication,false);assert.ok(r.context.documentBinding);assert.equal(r.context.documentBindingFailure,null);
});
for(const replace of [false,true])test('Close completion gap cannot retarget a newer accepted renderer epoch, replacement='+replace,async()=>{
  const {h,r}=await coupled({custody:true}),actual=r.context.canDiscard;let accepted;
  r.context.canDiscard=async lease=>{const decision=await actual(lease);r.context.documentBindingEpoch++;
    if(replace){r.context.editor=core.createEditor();line(r.context.editor,77);r.context.savedFingerprint=r.context.documentFingerprint();}
    assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);accepted=r.context.documentBinding;return decision;};
  assert.equal(await r.context.runAction('close'),false);assert.equal(h.closes(),0);assert.equal(r.context.documentBinding,accepted);assert.equal(r.context.documentBindingFailure,null);assert.equal(r.context.closingApplication,false);
});
test('stale main Close authority never re-exposes the obsolete renderer binding',async()=>{
  const {h,r}=await coupled(),route=r.context.desktop.closeBoundDocument;r.context.desktop.closeBoundDocument=async p=>{h.newEpoch();return route(p);};
  assert.equal(await r.context.runAction('close'),false);assert.equal(h.closes(),0);assert.equal(r.context.documentBinding,null);assert.equal(r.context.documentBindingFailure,'unacknowledged');
});
