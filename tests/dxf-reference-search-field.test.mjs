import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {core,mainHarness,rendererHarness,clone,latch,entered} from './dxf-renderer-harness.mjs';
// Real renderer/main routing; execCommand below is an explicit dispatch stub.
// Native search editing, history, clear and modal behavior are qualified separately.
async function fixture(){
 const h=mainHarness(),editor=core.createEditor();let hold=null,calls=0,dispatches=0,onDispatch=null;
 const r=rendererHarness({editor,binding:null,desktop:{adoptDocument:async p=>clone(await h.invoke('linecraft:document-adopt',p)),setDocumentState:s=>h.sendState(s),authorizeTextHistory:async p=>{calls++;const reply=clone(await h.invoke('linecraft:document-text-history',p));if(hold)await hold.pause();return reply;}}});
 const outer=r.context.document,listeners=new Map();
 function events(doc){doc.addEventListener=(type,fn)=>{const key=[doc,type];listeners.set(fn,key);};doc.removeEventListener=(_type,fn)=>listeners.delete(fn);}
 events(outer);outer.querySelector=()=>dialog;
 const dialog={open:true},frame={isConnected:true,ownerDocument:outer,closest:()=>null},doc={};events(doc);
 const field={isConnected:true,ownerDocument:doc,disabled:false,readOnly:false,tagName:'INPUT',type:'search',value:'abcdef',selectionStart:1,selectionEnd:4,selectionDirection:'forward',maxLength:-1,closest:selector=>selector==='dialog'?dialog:null};
 doc.activeElement=field;outer.activeElement=frame;let live=true,revision=0;
 const session=Object.freeze({});const owned={session,element:field,frame,document:doc,dialog,live:()=>live,focused:()=>live&&outer.activeElement===frame&&doc.activeElement===field,snapshot:()=>owned.focused()?{element:field,document:doc,frame,dialog,revision,composing:false}:null};
 doc.execCommand=action=>{assert.ok(['undo','redo'].includes(action));dispatches++;field.value='native-dispatch';if(onDispatch)onDispatch();return true;};outer.execCommand=()=>assert.fail('Parent document must never receive reference search history');
 Object.assign(r.context,{testReferenceOwner:owned,referenceCategory:'All',referenceTestSession:session,HTMLInputElement:class{},HTMLTextAreaElement:class{},HTMLSelectElement:class{}});
 vm.runInContext('isolatedReferenceField=testReferenceOwner;referenceFieldSession=referenceTestSession;',r.context);r.load('textEditing');r.load('runAction');assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);
 return{h,r,outer,doc,field,owned,frame,dialog,calls:()=>calls,dispatches:()=>dispatches,hold:()=>hold=latch(),onDispatch:fn=>onDispatch=fn,retire:()=>{live=false;revision++;},run:action=>r.context.runAction(action)};
}

for(const action of ['undo','redo'])test('reference search '+action+' uses only its original document under main authority',async()=>{
 const f=await fixture(),native=f.r.context.editor.serialize(),saved=f.r.context.savedFingerprint;
 assert.equal(await f.run(action),true);assert.equal(f.calls(),1);assert.equal(f.dispatches(),1);
 assert.equal(f.field.value,'native-dispatch');assert.equal(f.r.context.editor.serialize(),native);assert.equal(f.r.context.savedFingerprint,saved);
});
for(const change of ['session','retired','focus','query','category-roundtrip','dialog','editor','newer-lease'])test('reference search preserves newer '+change+' across held history reply',async()=>{
 const f=await fixture(),gate=f.hold(),pending=f.run('undo');await entered(gate,pending);
 if(change==='session')vm.runInContext('referenceFieldSession=Object.freeze({newer:true})',f.r.context);
 if(change==='retired')f.retire();
 if(change==='focus')f.outer.activeElement={id:'later-focus'};
 if(change==='query')f.field.value='later query';
 if(change==='category-roundtrip')vm.runInContext('referenceCategoryRevision+=2',f.r.context);
 if(change==='dialog'){f.dialog.open=false;f.retire();}
 if(change==='editor')f.r.context.editor=core.createEditor();
 if(change==='newer-lease'){f.r.context.documentActionLease={newer:true};f.r.context.documentBindingFailure='newer-owned';}
 gate.release();assert.equal(await pending,false);assert.equal(f.dispatches(),0);assert.equal(f.field.value,change==='query'?'later query':'abcdef');
 if(change==='newer-lease'){assert.equal(f.r.context.documentBindingFailure,'newer-owned');assert.equal(f.r.context.documentActionBusy,true);}
});
test('obsolete reference modal session refuses before authorization',async()=>{const f=await fixture();vm.runInContext('referenceFieldSession=Object.freeze({})',f.r.context);assert.equal(await f.run('undo'),false);assert.equal(f.calls(),0);assert.equal(f.dispatches(),0);});
test('retired reference field refuses before authorization',async()=>{const f=await fixture();f.retire();assert.equal(await f.run('undo'),false);assert.equal(f.calls(),0);});
test('native input that changes the modal session cannot acknowledge a newer lifetime',async()=>{const f=await fixture();f.onDispatch(()=>vm.runInContext('referenceFieldSession=Object.freeze({})',f.r.context));assert.equal(await f.run('undo'),false);assert.equal(f.dispatches(),1);assert.equal(f.r.context.documentBindingFailure,'local-conflict');});
for(const change of ['busy','lease','closed','detached','category','session'])test('result Run refuses '+change+' before choosing a command',async()=>{
 const f=await fixture();let chosen=0,closed=0;f.dialog.contains=()=>true;const button={isConnected:true};
 Object.assign(f.r.context,{$:()=>f.dialog,closeReferenceDialog:()=>closed++,chooseTool:()=>chosen++,testRunButton:button});f.r.load('runReferenceCommand');
 if(change==='busy')f.r.context.documentActionBusy=true;
 if(change==='lease')f.r.context.documentActionLease={};
 if(change==='closed')f.dialog.open=false;
 if(change==='detached')button.isConnected=false;
 if(change==='category')vm.runInContext('referenceCategoryRevision++',f.r.context);
 if(change==='session')vm.runInContext('referenceFieldSession=Object.freeze({})',f.r.context);
 vm.runInContext("runReferenceCommand('LINE',testRunButton,referenceTestSession,0)",f.r.context);assert.equal(chosen,0);assert.equal(closed,0);
});
test('current result Run closes reference before choosing command',async()=>{
 const f=await fixture(),order=[];f.dialog.contains=()=>true;Object.assign(f.r.context,{$:()=>f.dialog,closeReferenceDialog:()=>order.push('close'),chooseTool:()=>order.push('choose'),testRunButton:{isConnected:true}});f.r.load('runReferenceCommand');
 vm.runInContext("runReferenceCommand('LINE',testRunButton,referenceTestSession,0)",f.r.context);assert.deepEqual(order,['close','choose']);
});
