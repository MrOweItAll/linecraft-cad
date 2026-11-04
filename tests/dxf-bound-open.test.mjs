import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import * as importer from '../dwg-import.mjs';
import {root,core,mainHarness,rendererHarness,ordinary,literal,clone,plain,line,editorSnapshot} from './dxf-renderer-harness.mjs';

let folder;test.before(async()=>{folder=await fs.mkdtemp(path.join(root,'work','bound-open-'));});
async function fixture({dirty=false,dxf=false,custody=false}={}){
  const filename=path.join(folder,`${crypto.randomUUID()}.${dxf?'dxf':'linecraft'}`);
  const text=dxf?literal.dxfCustody.capture.source:custody?core.createEditor(literal).serialize():ordinary();await fs.writeFile(filename,text);
  const h=mainHarness({fsAdapter:fs,importer,userData:folder});h.setOpenHook(async()=>({canceled:false,filePaths:[filename]}));
  const initial=core.createEditor(literal).serialize();let accepted=await h.adopt(initial);assert.equal(accepted.ok,true);
  h.sendState({dirty,name:'before.linecraft',text:initial,binding:accepted.binding});
  const snapshot=()=>plain(vm.runInContext('({drawingPath,documentState,acceptedText:acceptedDocument.text,binding:acceptedDocument.binding,pending:pendingDocumentAcquisition?.phase??null})',h.context));
  const request=p=>h.invoke('linecraft:document-acquire',p),prepare=()=>request({version:1,action:'prepare',expectedBinding:accepted.binding});
  const r=rendererHarness({editor:core.createEditor(literal),binding:null,desktop:{adoptDocument:p=>h.invoke('linecraft:document-adopt',p).then(clone),acquireDocument:p=>request(p).then(clone),saveBoundDocument:p=>h.invoke('linecraft:document-save',p).then(clone),confirmBoundDiscard:p=>h.invoke('linecraft:document-confirm-discard',p).then(clone),setDocumentState:p=>h.sendState(p),openDrawing:()=>assert.fail('Bound Open cannot use legacy route')}});
  r.context.documentTransportBinding=clone(accepted.binding);for(const n of ['save','canDiscard','openDrawing','runAction'])r.load(n);
  Object.assign(r.context,{editorDialogOpen:()=>false,hideToolHelp:()=>{},pendingDevelopmentReload:false});if(dirty)r.context.importedAwaitingSave=true;assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);accepted={ok:true,binding:clone(r.context.documentTransportBinding)};
  return {h,r,filename,text,accepted,prepare,request,snapshot};
}
for(const dxf of [false,true])for(const choice of [0,1,2])test(`actual Open dispatcher dirty choice ${choice}, DXF=${dxf}`,async()=>{
  const {h,r,filename,text,snapshot}=await fixture({dirty:true,dxf});h.setMessageHook(async()=>({response:choice}));const editor=r.context.editor,before=editorSnapshot(editor),result=await r.context.runAction('open');
  assert.equal(result,choice!==2);assert.equal(r.context.documentActionBusy,false);assert.equal(r.context.documentActionLease,null);assert.equal(r.context.editor,editor);
  if(choice===2){assert.deepEqual(editorSnapshot(editor),before);assert.equal(h.effects.some(e=>e[0]==='open-chooser'),false);}
  else{assert.equal(r.context.isDirty(),dxf);assert.equal(snapshot().drawingPath,dxf?null:filename);assert.equal(r.context.documentName,path.basename(filename).replace(/\.dxf$/,'.linecraft'));assert.equal(editor.undo().ok,true);assert.equal(editor.serialize(),before.native);assert.equal(editor.redo().ok,true);}
  assert.equal(await fs.readFile(filename,'utf8'),text);
});
test('bound Open clean native custody preserves original recovery and saved baseline',async()=>{
  const {r,snapshot,filename}=await fixture({custody:true});assert.equal(await r.context.runAction('open'),true);assert.equal(r.context.editor.recoverDXFOriginal().source,literal.dxfCustody.capture.source);assert.equal(r.context.isDirty(),false);assert.equal(snapshot().drawingPath,filename);
});
test('direct dirty main Open refuses before chooser',async()=>{
  const {h,prepare,snapshot}=await fixture({dirty:true}),before=snapshot();h.effects.length=0;assert.equal((await prepare()).ok,false);assert.deepEqual(snapshot(),before);assert.deepEqual(h.effects,[]);
});
for(const phase of ['adopt','validation'])test('Open discard authorization remains required at '+phase,async()=>{
  const {h,prepare,request,accepted,snapshot}=await fixture({dirty:true});h.setMessageHook(async()=>({response:1}));await h.invoke('linecraft:document-confirm-discard',{version:1,binding:accepted.binding});const staged=await prepare();assert.equal(staged.ok,true);const before=snapshot();
  if(phase==='adopt')vm.runInContext('discardAuthorization=null',h.context);else h.setLoadHook(()=>vm.runInContext('discardAuthorization=null',h.context));
  assert.equal((await request({version:1,action:'adopt',ticket:staged.ticket,expectedBinding:accepted.binding,text:staged.text})).ok,false);assert.equal(snapshot().acceptedText,before.acceptedText);assert.equal(snapshot().drawingPath,before.drawingPath);
});
test('bound Open refuses drafts before dispatcher cleanup or chooser',async()=>{
  const {h,r}=await fixture();r.context.ordinaryGripStage={phase:'pressed'};h.effects.length=0;assert.equal(await r.context.runAction('open'),false);assert.deepEqual(r.context.ordinaryGripStage,{phase:'pressed'});assert.deepEqual(h.effects,[]);
});
test('chooser cancellation preserves complete current state and allows explicit retry',async()=>{
  const {h,r,filename}=await fixture();const before=editorSnapshot(r.context.editor);h.setOpenHook(async()=>({canceled:true}));assert.equal(await r.context.runAction('open'),false);assert.deepEqual(editorSnapshot(r.context.editor),before);assert.equal(r.context.documentBindingFailure,null);h.setOpenHook(async()=>({canceled:false,filePaths:[filename]}));assert.equal(await r.context.runAction('open'),true);
});
for(const phase of ['adopt','finish'])test('lost Open '+phase+' reply quarantines without retry',async()=>{
  const {r}=await fixture({dxf:true}),route=r.context.desktop.acquireDocument;let calls=0;r.context.desktop.acquireDocument=async p=>{calls++;const reply=await route(p);if(p.action===phase)throw Error('lost');return reply;};assert.equal(await r.context.runAction('open'),false);assert.equal(r.context.documentBindingFailure,'unknown-delivery');const before=calls;assert.equal(await r.context.runAction('open'),false);assert.equal(calls,before);
});
test('Open completion gap cannot retarget same editor in a newer epoch',async()=>{
  const {h,r}=await fixture(),discard=r.context.canDiscard;let chooser=0;h.setOpenHook(async()=>{chooser++;return {canceled:true};});r.context.canDiscard=async lease=>{const result=await discard(lease);r.context.documentBindingEpoch++;return result;};assert.equal(await r.context.runAction('open'),false);assert.equal(chooser,0);
});

test('Open completion gap cannot retarget same editor with a newer binding',async()=>{
  const {h,r}=await fixture(),discard=r.context.canDiscard;let chooser=0;h.setOpenHook(async()=>{chooser++;return {canceled:true};});r.context.canDiscard=async lease=>{const result=await discard(lease);const replacement=clone(r.context.documentTransportBinding);replacement.generation++;r.context.documentTransportBinding=replacement;r.context.documentBinding=replacement;return result;};assert.equal(await r.context.runAction('open'),false);assert.equal(chooser,0);
});

test('Open discard is rechecked after adoption validation itself awaits',async()=>{
  const {h,prepare,request,accepted,snapshot}=await fixture({dirty:true});h.setMessageHook(async()=>({response:1}));await h.invoke('linecraft:document-confirm-discard',{version:1,binding:accepted.binding});const staged=await prepare();assert.equal(staged.ok,true);const before=snapshot();let loads=0;
  h.setLoadHook(()=>{if(++loads===3)vm.runInContext('discardAuthorization=null',h.context);});
  const reply=await request({version:1,action:'adopt',ticket:staged.ticket,expectedBinding:accepted.binding,text:staged.text});assert.equal(loads,3);assert.equal(reply.ok,false);assert.equal(reply.code,'DOCUMENT_GENERATION_STALE');assert.equal(snapshot().acceptedText,before.acceptedText);assert.equal(snapshot().drawingPath,before.drawingPath);
});
