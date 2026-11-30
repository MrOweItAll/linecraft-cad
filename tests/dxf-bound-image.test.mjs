import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {webcrypto,createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {root,core,mainHarness,rendererHarness,literal,clone,plain,latch,entered,line,editorSnapshot,appSource,preloadHarness} from './dxf-renderer-harness.mjs';
const resources=createRequire(import.meta.url)('../desktop/drawing-resources.cjs');
function png(width=2,height=3,padding=0){
 const crc=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};
 const chunk=(type,data)=>{const name=Buffer.from(type),out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);name.copy(out,4);data.copy(out,8);out.writeUInt32BE(crc(Buffer.concat([name,data])),out.length-4);return out;};
 const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(Buffer.alloc(height*(width*4+1)))),...(padding?[chunk('paDd',Buffer.alloc(padding))]:[]),chunk('IEND',Buffer.alloc(0))]);
}
function realmEditor(native,...options){const e=core.createEditor(native===undefined?undefined:clone(native),...options),update=e.updateImageResource;e.updateImageResource=(id,patch)=>update(id,clone(patch));return e;}
function drawing(){const e=core.createEditor();line(e);const n=JSON.parse(e.serialize());n.imageResources=[{id:'logo',name:'Retained logo',sourceName:'missing.png',width:1,height:1}];n.entities.push({id:'image-1',type:'IMAGE',layer:'0',resourceId:'logo',position:{x:7,y:11},uVector:{x:24,y:3},vVector:{x:-2,y:18}});return realmEditor(n);}
async function fixture(t,{adopt=true,custody=false,bytes=png(),native=null}={}){
 const base=path.resolve(root,'work/bound-image-tests');await fs.mkdir(base,{recursive:true});const dir=await fs.mkdtemp(path.join(base,'case-')),file=path.join(dir,'chosen.png');await fs.writeFile(file,bytes);
 t.after(async()=>{assert.equal(path.dirname(path.resolve(dir)),base);await fs.rm(dir,{recursive:true,force:true});});
 let hook=null,stats=0,reads=0,opens=0,closes=0;const trace=[];
 const step=async phase=>{trace.push(phase);if(hook)await hook(phase);};
 const adapter={open:async(...args)=>{const handle=await fs.open(...args);opens++;await step('open');return{
  stat:async(...opts)=>{const result=await handle.stat(...opts);await step('handle-stat-'+(++stats));return result;},
  read:async(...opts)=>{const result=await handle.read(...opts);await step('read-'+(++reads));return result;},
  close:async()=>{await handle.close();closes++;await step('close');}
 };},stat:async(...args)=>{const result=await fs.stat(...args);await step('path-stat');return result;}};
 const e=native?realmEditor(native):custody?core.createEditor(literal):drawing(),text=e.serialize(),h=mainHarness({fsAdapter:adapter});
 const originalRequire=h.context.require;h.context.require=name=>name==='./drawing-resources.cjs'?{...resources,validateChooseImagePayload:p=>resources.validateChooseImagePayload(clone(p))}:originalRequire(name);
 const originalLoad=h.context.loadCore;h.context.loadCore=async()=>{const module=await originalLoad();return{...module,createEditor:realmEditor};};
 h.setOpenHook(async()=>{await step('chooser');return{canceled:false,filePaths:[file]};});h.setLoadHook(()=>step('core'));
 const accepted=adopt?await h.adopt(text):null;trace.length=0;
 return{...h,text,file,dir,bytes,trace,accepted,setHook:value=>hook=value,counts:()=>({opens,reads,closes}),
  choose:(extra={})=>h.invoke('linecraft:document-image-resource-choose',{version:1,binding:accepted?.binding,resourceId:'logo',...extra})};
}
async function coupled(t,options={}){
 const h=await fixture(t,{...options,adopt:false}),r=rendererHarness({editor:realmEditor(JSON.parse(h.text)),binding:null,desktop:{
  adoptDocument:async p=>clone(await h.invoke('linecraft:document-adopt',p)),chooseBoundImageResource:async p=>clone(await h.invoke('linecraft:document-image-resource-choose',p)),setDocumentState:s=>h.sendState(s)}});
 Object.assign(r.context,{createEditor:realmEditor,crypto:webcrypto,atob,Uint8Array,resultLog:r=>r,serializedDrawing:()=>r.context.editor.serialize()});
 r.load('resolveDrawingImage');r.context.editor.select(['image-1']);assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);h.trace.length=0;
 return{h,r,resolve:()=>r.context.resolveDrawingImage('logo')};
}
test('main resolves from accepted authority and leaves association and baseline unchanged',async t=>{
 const h=await fixture(t),before=h.state(),reply=await h.choose();assert.equal(reply.ok,true);assert.deepEqual(plain(reply.binding),plain(h.accepted.binding));
 assert.equal(reply.resource.id,'logo');assert.equal(reply.resource.name,'Retained logo');assert.equal(reply.resource.width,2);assert.equal(reply.resource.height,3);
 assert.equal(reply.resource.sha256,createHash('sha256').update(h.bytes).digest('hex'));assert.deepEqual(h.state(),before);assert.deepEqual(await fs.readFile(h.file),h.bytes);assert.equal(h.counts().opens,1);assert.equal(h.counts().closes,1);
});
for(const extra of [{resourceId:'missing'},{resourceId:''},{resourceId:'\0'},{path:'injected'},{resource:{id:'logo'}},{version:2}])test('invalid resource request has no chooser or file read '+JSON.stringify(extra),async t=>{
 const h=await fixture(t);assert.equal((await h.choose(extra)).ok,false);assert.equal(h.counts().opens,0);assert.equal(h.trace.includes('chooser'),false);
});
test('foreign binding, foreign frame and preserved custody refuse before choosing',async t=>{
 const h=await fixture(t);assert.equal((await h.choose({binding:{...h.accepted.binding,generation:88}})).ok,false);assert.equal((await h.rawInvoke('linecraft:document-image-resource-choose',h.materialize({version:1,binding:h.accepted.binding,resourceId:'logo'}),{sender:{},senderFrame:{}})).ok,false);
 const c=await fixture(t,{custody:true});assert.equal((await c.choose()).ok,false);assert.equal(c.trace.includes('chooser'),false);assert.equal(h.counts().opens,0);
});
test('cancellation returns its binding and no resource or file access',async t=>{const h=await fixture(t);h.setOpenHook(async()=>({canceled:true,filePaths:[]}));const reply=await h.choose();assert.equal(reply.canceled,true);assert.deepEqual(plain(reply.binding),plain(h.accepted.binding));assert.equal(h.counts().opens,0);});
for(const phase of ['core','chooser','open','handle-stat-1','read-1','read-2','handle-stat-2','path-stat','close'])test('ownership change after '+phase+' refuses and closes its handle',async t=>{
 const h=await fixture(t);h.setHook(p=>{if(p===phase)h.newEpoch();});const reply=await h.choose();assert.equal(reply.ok,false);assert.equal(reply.code,'DOCUMENT_GENERATION_STALE');assert.equal('resource'in reply,false);assert.equal(h.counts().opens,h.counts().closes);
});
test('resource authority change while chooser is pending refuses',async t=>{const h=await fixture(t);h.setHook(p=>{if(p==='chooser')h.context.__text=h.text;});h.setOpenHook(async()=>{h.injectNative(h.text);return{canceled:false,filePaths:[h.file]};});assert.equal((await h.choose()).code,'DOCUMENT_GENERATION_STALE');assert.equal(h.counts().opens,0);});
test('resource lease excludes another chooser, save, clipboard and adoption',async t=>{const h=await fixture(t),gate=latch();h.setHook(p=>p==='chooser'?gate.pause():undefined);const pending=h.choose();await entered(gate,pending);assert.equal((await h.choose()).ok,false);assert.equal((await h.adopt()).ok,false);assert.equal((await h.invoke('linecraft:document-save',{version:1,binding:h.accepted.binding,saveAs:false})).ok,false);assert.equal((await h.invoke('linecraft:document-clipboard-read',{version:1,binding:h.accepted.binding})).ok,false);gate.release();assert.equal((await pending).ok,true);});
for(const bytes of [Buffer.from('malformed'),Buffer.alloc(0),Buffer.alloc(resources.LIMITS.imageBytes+1)])test('malformed, empty or oversized selected file refuses '+bytes.length,async t=>{const h=await fixture(t,{bytes});assert.equal((await h.choose()).ok,false);assert.equal(h.counts().opens,h.counts().closes);if(bytes.length>resources.LIMITS.imageBytes)assert.equal(h.counts().reads,0);});
test('growing file refuses using the original bounded buffer',async t=>{const h=await fixture(t);h.setHook(async p=>{if(p==='read-1')await fs.appendFile(h.file,Buffer.alloc(4096));});assert.equal((await h.choose()).ok,false);assert.ok(h.counts().reads<=2);assert.equal(h.counts().closes,1);});
test('path replacement during stable-handle read refuses',async t=>{const h=await fixture(t);h.setHook(async p=>{if(p==='read-1'){await fs.rename(h.file,h.file+'.old');await fs.writeFile(h.file,png());}});assert.equal((await h.choose()).ok,false);assert.equal(h.counts().closes,1);});
test('same-size write while handle is open refuses',async t=>{const h=await fixture(t);h.setHook(async p=>{if(p==='read-1'){await fs.writeFile(h.file,png());await fs.utimes(h.file,new Date(),new Date(Date.now()+3000));}});assert.equal((await h.choose()).ok,false);});
test('final native validation rechecks ownership',async t=>{const h=await fixture(t);let loads=0;h.setHook(p=>{if(p==='core'&&++loads===2)h.newEpoch();});assert.equal((await h.choose()).code,'DOCUMENT_GENERATION_STALE');});
test('renderer resolves on original editor with unchanged physical placement and one Undo step',async t=>{
 const {h,r,resolve}=await coupled(t),e=r.context.editor,before=e.serialize(),entities=plain(e.state.entities),metadata=plain(r.context.acquisitionLocalMetadata());assert.equal(await resolve(),true);assert.equal(r.context.editor,e);assert.deepEqual(plain(e.state.entities),entities);assert.deepEqual(plain(r.context.acquisitionLocalMetadata()),metadata);assert.equal(r.context.isDirty(),true);const after=e.serialize();assert.notEqual(after,before);assert.equal(e.undo().ok,true);assert.equal(e.serialize(),before);assert.equal(e.redo().ok,true);assert.equal(e.serialize(),after);assert.equal(r.context.documentActionBusy,false);assert.equal(r.context.documentBindingFailure,null);assert.equal(h.state().drawingPath,'C:\\synthetic\\synthetic-current.linecraft');
});
for(const mutation of ['native','selection','command','command-data','name','baseline','editor'])test('late '+mutation+' survives without applying a stale resource',async t=>{
 const {h,r,resolve}=await coupled(t),gate=latch();h.setHook(p=>p==='chooser'?gate.pause():undefined);const pending=resolve();await entered(gate,pending);
 const e=r.context.editor;if(mutation==='native')e.state.entities[0].start.x=42;if(mutation==='selection')e.select([e.state.entities[0].id]);if(mutation==='command')e.execute('LINE');if(mutation==='command-data')e.state.commandData={late:true};if(mutation==='name')r.context.documentName='later';if(mutation==='baseline')r.context.savedFingerprint='later';if(mutation==='editor')r.context.editor=drawing();
 const later=editorSnapshot(r.context.editor),meta=plain(r.context.acquisitionLocalMetadata());gate.release();assert.equal(await pending,false);assert.deepEqual(editorSnapshot(r.context.editor),later);assert.deepEqual(plain(r.context.acquisitionLocalMetadata()),meta);
});
test('renderer cancel and known refusal preserve binding and original document',async t=>{const {h,r,resolve}=await coupled(t),before=editorSnapshot(r.context.editor);h.setOpenHook(async()=>({canceled:true,filePaths:[]}));assert.equal(await resolve(),false);assert.deepEqual(editorSnapshot(r.context.editor),before);assert.equal(r.context.documentBindingFailure,null);r.context.desktop.chooseBoundImageResource=async()=>({ok:false,code:'DOCUMENT_IMAGE_NOT_RESOLVED',error:'refused'});assert.equal(await resolve(),false);assert.deepEqual(editorSnapshot(r.context.editor),before);assert.equal(r.context.documentBindingFailure,null);});
for(const mutation of ['identity','hash','dimensions','extra','lost'])test('malformed or lost '+mutation+' reply does not edit or fall back',async t=>{
 const {r,resolve}=await coupled(t),before=editorSnapshot(r.context.editor),route=r.context.desktop.chooseBoundImageResource;r.context.desktop.chooseImageResource=()=>assert.fail('legacy fallback');
 r.context.desktop.chooseBoundImageResource=async payload=>{const reply=await route(payload);assert.equal(reply.ok,true);if(mutation==='lost')throw Error('lost');if(mutation==='identity')reply.resource.name='changed';if(mutation==='hash')reply.resource.sha256='0'.repeat(64);if(mutation==='dimensions')reply.resource.width=999;if(mutation==='extra')reply.resource.other=1;return reply;};
 assert.equal(await resolve(),false);assert.deepEqual(editorSnapshot(r.context.editor),before);assert.ok(['unknown-delivery','unacknowledged'].includes(r.context.documentBindingFailure));
});
test('late edit during asynchronous digest is preserved',async t=>{const {r,resolve}=await coupled(t),gate=latch();r.context.crypto={subtle:{digest:async(...args)=>{await gate.pause();return webcrypto.subtle.digest(...args);}}};const pending=resolve();await entered(gate,pending);r.context.editor.select([]);const later=editorSnapshot(r.context.editor);gate.release();assert.equal(await pending,false);assert.deepEqual(editorSnapshot(r.context.editor),later);});
for(const field of ['savedFingerprint','documentName'])test('post-edit synchronization preserves later '+field,async t=>{const {r,resolve}=await coupled(t),route=r.context.desktop.adoptDocument;r.context.desktop.adoptDocument=async p=>{const reply=await route(p);r.context[field]='later';return reply;};assert.equal(await resolve(),false);assert.equal(r.context[field],'later');assert.equal(r.context.documentBindingFailure,'local-conflict');assert.ok(r.context.editor.state.imageResources[0].dataURL);assert.equal(r.context.editor.undo().ok,true);assert.equal(r.context.editor.state.imageResources[0].dataURL,undefined);});
test('failed normal synchronization keeps undoable edit under quarantine',async t=>{const {r,resolve}=await coupled(t);r.context.desktop.adoptDocument=async()=>{throw Error('lost adoption');};assert.equal(await resolve(),false);assert.equal(r.context.documentBindingFailure,'unknown-delivery');assert.ok(r.context.editor.state.imageResources[0].dataURL);assert.equal(r.context.editor.undo().ok,true);});
test('newer action lease retains its busy flags after obsolete reply',async t=>{const {h,r,resolve}=await coupled(t),gate=latch();h.setHook(p=>p==='chooser'?gate.pause():undefined);const pending=resolve();await entered(gate,pending);const newer={};r.context.documentActionLease=newer;r.context.documentBindingSequence++;gate.release();assert.equal(await pending,false);assert.equal(r.context.documentActionLease,newer);assert.equal(r.context.documentActionBusy,true);assert.equal(r.context.documentAdoptionPending,true);assert.equal(r.context.editor.state.imageResources[0].dataURL,undefined);});
test('production preload remains unattached',()=>{assert.equal(preloadHarness().api.chooseBoundImageResource,undefined);});
test('legacy unbound resolver still invokes its existing chooser',async t=>{const h=await fixture(t),reply=await h.choose(),r=rendererHarness({editor:drawing(),desktop:{chooseImageResource:async()=>clone(reply)}});Object.assign(r.context,{resultLog:x=>x,serializedDrawing:()=>r.context.editor.serialize(),syncDesktop:()=>{}});r.load('resolveDrawingImage');await r.context.resolveDrawingImage('logo');assert.ok(r.context.editor.state.imageResources[0].dataURL);assert.equal(r.context.editor.undo().ok,true);});

// A rejected asynchronous verifier must not write into a newer operation's state.
test('rejected digest after newer lease preserves newer failure and busy state',async t=>{const {r,resolve}=await coupled(t),gate=latch();r.context.crypto={subtle:{digest:async()=>{await gate.pause();throw Error('verification rejected');}}};const pending=resolve();await entered(gate,pending);const newer={};r.context.documentActionLease=newer;r.context.documentBindingSequence++;r.context.documentBindingFailure='newer-owned';gate.release();assert.equal(await pending,false);assert.equal(r.context.documentBindingFailure,'newer-owned');assert.equal(r.context.documentActionLease,newer);assert.equal(r.context.documentActionBusy,true);assert.equal(r.context.editor.state.imageResources[0].dataURL,undefined);});
for(const [width,height] of [[32769,1],[8192,8192],[0,3]])test('dimension and pixel budget refuses '+width+'x'+height,async t=>{const bytes=png();bytes.writeUInt32BE(width,16);bytes.writeUInt32BE(height,20);const h=await fixture(t,{bytes});assert.equal((await h.choose()).ok,false);assert.equal(h.counts().closes,1);});
test('supported JPEG frame metadata resolves through actual main and core validators',async t=>{const bytes=Buffer.from('ffd8ffc00011080003000203011100021100031100ffd9','hex'),h=await fixture(t,{bytes}),reply=await h.choose();assert.equal(reply.ok,true);assert.equal(reply.resource.mimeType,'image/jpeg');assert.equal(reply.resource.width,2);assert.equal(reply.resource.height,3);});
function aggregateDrawing(replaceLarge=false){const n=JSON.parse(drawing().serialize()),bytes=png(2,3,resources.LIMITS.imageBytes-png().length-12),embedded={width:2,height:3,mimeType:'image/png',sourceName:'embedded.png',sha256:createHash('sha256').update(bytes).digest('hex'),dataURL:'data:image/png;base64,'+bytes.toString('base64')};assert.equal(bytes.length,resources.LIMITS.imageBytes);if(replaceLarge)Object.assign(n.imageResources[0],embedded);n.imageResources.push({id:'retained-1',name:'Retained one',...embedded});if(!replaceLarge)n.imageResources.push({id:'retained-2',name:'Retained two',...embedded});return n;}
test('aggregate 16 MiB budget includes retained resources',async t=>{const h=await fixture(t,{native:aggregateDrawing()}),before=h.state();assert.equal((await h.choose()).ok,false);assert.deepEqual(h.state(),before);});
test('aggregate replacement budget credits the replaced resource',async t=>{const h=await fixture(t,{native:aggregateDrawing(true)}),reply=await h.choose();assert.equal(reply.ok,true);assert.equal(reply.resource.id,'logo');assert.equal(reply.resource.name,'Retained logo');});
test('missing bound image bridge never falls back to legacy chooser',async t=>{const {r,resolve}=await coupled(t);delete r.context.desktop.chooseBoundImageResource;r.context.desktop.chooseImageResource=()=>assert.fail('legacy fallback');assert.equal(await resolve(),false);assert.equal(r.context.documentActionBusy,false);});

test('image lease suppresses metadata publication and competing adoption',async t=>{const {h,r,resolve}=await coupled(t),gate=latch();h.setHook(p=>p==='chooser'?gate.pause():undefined);const pending=resolve();await entered(gate,pending);const before=h.state();r.context.documentName='later name';r.context.sendBoundDocumentMetadata();assert.deepEqual(h.state(),before);assert.equal((await r.context.synchronizeDocumentBinding()).ok,false);gate.release();assert.equal(await pending,false);assert.equal(r.context.documentName,'later name');});
