import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {core,mainHarness,rendererHarness,clone,latch,entered} from './dxf-renderer-harness.mjs';
// Actual main/renderer guards; execCommand is explicitly a dispatch stub.
// Native name editing, constraint validation and history are checked separately.
async function fixture({create=false}={}){
 const h=mainHarness(),editor=core.createEditor();if(!editor.state.layouts.length)assert.equal(editor.addLayout('Existing',{size:'A3',orientation:'landscape'}).ok,true);
 let hold=null,calls=0,dispatches=0,onDispatch=null;
 const r=rendererHarness({editor,binding:null,desktop:{adoptDocument:async p=>clone(await h.invoke('linecraft:document-adopt',p)),setDocumentState:s=>h.sendState(s),authorizeTextHistory:async p=>{calls++;const reply=clone(await h.invoke('linecraft:document-text-history',p));if(hold)await hold.pause();return reply;}}});
 const outer=r.context.document;outer.addEventListener=()=>{};outer.removeEventListener=()=>{};
 const dialog={open:true},frame={isConnected:true,ownerDocument:outer,closest:()=>null},doc={addEventListener(){},removeEventListener(){}};
 const field={isConnected:true,ownerDocument:doc,disabled:false,readOnly:false,tagName:'INPUT',type:'text',value:'abcdef',selectionStart:1,selectionEnd:4,selectionDirection:'forward',maxLength:255,closest:selector=>selector==='dialog'?dialog:null,reportValidity:()=>field.value!=='',focus:()=>{outer.activeElement=frame;doc.activeElement=field;}};
 const layoutId=create?null:editor.state.layouts[0].id,session=Object.freeze({editor,layoutId,generation:core.getEditorDocumentGeneration(editor),revision:editor.state.revision,content:editor.serialize()});
 const nodes={'page-setup-dialog':dialog,'layout-name-input':field,'layout-paper-size':{value:'A3'},'layout-orientation':{value:'landscape'},'layout-paper-width':{value:'420',valueAsNumber:420},'layout-paper-height':{value:'297',valueAsNumber:297},'page-setup-error':{textContent:''},'page-setup-form':{reportValidity:()=>true}};
 outer.querySelector=()=>dialog;doc.activeElement=field;outer.activeElement=frame;let live=true,revision=0;
 const owned={session,element:field,frame,document:doc,dialog,live:()=>live,focused:()=>live&&outer.activeElement===frame&&doc.activeElement===field,snapshot:()=>owned.focused()?{element:field,document:doc,frame,dialog,revision,composing:false}:null};
 doc.execCommand=action=>{assert.ok(['undo','redo'].includes(action));dispatches++;field.value='native-dispatch';if(onDispatch)onDispatch();return true;};outer.execCommand=()=>assert.fail('Parent document must never receive layout-name history');
 const effects=[];Object.assign(r.context,{testLayoutOwner:owned,layoutTestSession:session,pageSetupLayoutId:layoutId,$:id=>nodes[id],HTMLInputElement:class{},HTMLTextAreaElement:class{},HTMLSelectElement:class{},closePageSetup:()=>{effects.push('close');dialog.open=false;},enterSpace:(space,id)=>effects.push(['enter',space,id]),fitPaper:()=>effects.push('fit'),resultLog:result=>{effects.push(['result',result.ok]);return result;}});
 vm.runInContext('isolatedLayoutField=testLayoutOwner;layoutFieldSession=layoutTestSession;',r.context);
 for(const name of ['textEditing','runAction','pageSetupCanApply','pageSetupPaper','applyPageSetup'])r.load(name);
 assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);
 return{h,r,editor,outer,doc,field,owned,frame,dialog,nodes,session,layoutId,effects,calls:()=>calls,dispatches:()=>dispatches,hold:()=>hold=latch(),onDispatch:fn=>onDispatch=fn,retire:()=>{live=false;revision++;},run:action=>r.context.runAction(action),apply:()=>r.context.applyPageSetup()};
}
for(const action of ['undo','redo'])test('layout name '+action+' dispatches only to original document under main authority',async()=>{
 const f=await fixture(),native=f.editor.serialize(),saved=f.r.context.savedFingerprint;
 assert.equal(await f.run(action),true);assert.equal(f.calls(),1);assert.equal(f.dispatches(),1);assert.equal(f.field.value,'native-dispatch');assert.equal(f.editor.serialize(),native);assert.equal(f.r.context.savedFingerprint,saved);
});
for(const change of ['session','target','retired','focus','name','paper-value','paper-roundtrip','dialog','editor','newer-lease'])test('layout history preserves newer '+change+' across held reply',async()=>{
 const f=await fixture(),gate=f.hold(),pending=f.run('undo');await entered(gate,pending);
 if(change==='session')vm.runInContext('layoutFieldSession=Object.freeze({})',f.r.context);
 if(change==='target')f.r.context.pageSetupLayoutId='other';
 if(change==='retired')f.retire();if(change==='focus')f.outer.activeElement={};if(change==='name')f.field.value='later name';
 if(change==='paper-value')f.nodes['layout-paper-size'].value='Letter';
 if(change==='paper-roundtrip')vm.runInContext('layoutPaperRevision+=2',f.r.context);
 if(change==='dialog'){f.dialog.open=false;f.retire();}if(change==='editor')f.r.context.editor=core.createEditor();
 if(change==='newer-lease'){f.r.context.documentActionLease={newer:true};f.r.context.documentBindingFailure='newer-owned';}
 gate.release();assert.equal(await pending,false);assert.equal(f.dispatches(),0);assert.equal(f.field.value,change==='name'?'later name':'abcdef');
 if(change==='newer-lease'){assert.equal(f.r.context.documentBindingFailure,'newer-owned');assert.equal(f.r.context.documentActionBusy,true);}
});
test('obsolete layout target refuses history before authorization',async()=>{const f=await fixture();f.r.context.pageSetupLayoutId='other';assert.equal(await f.run('undo'),false);assert.equal(f.calls(),0);});
test('native input changing session cannot acknowledge a newer lifetime',async()=>{const f=await fixture();f.onDispatch(()=>vm.runInContext('layoutFieldSession=Object.freeze({})',f.r.context));assert.equal(await f.run('undo'),false);assert.equal(f.dispatches(),1);assert.equal(f.r.context.documentBindingFailure,'local-conflict');});
for(const change of ['busy','lease','closed','opening','target','session','editor','later-drawing-edit','retired','authority','required','maxlength','paper-invalid'])test('layout Apply refuses '+change+' before editing, closing or entering paper space',async()=>{
 const f=await fixture(),before=f.editor.serialize();
 if(change==='busy')f.r.context.documentActionBusy=true;if(change==='lease')f.r.context.documentActionLease={};if(change==='closed')f.dialog.open=false;
 if(change==='opening')vm.runInContext('layoutFieldOpening={}',f.r.context);if(change==='target')f.r.context.pageSetupLayoutId='other';
 if(change==='session')vm.runInContext('layoutFieldSession={}',f.r.context);if(change==='editor')f.r.context.editor=core.createEditor();
 if(change==='later-drawing-edit'){assert.equal(f.editor.addLayout('Newer',{size:'A4'}).ok,true);await f.r.context.synchronizeDocumentBinding();}
 if(change==='retired')f.retire();if(change==='authority')f.r.context.documentBindingAcceptedText='different';
 if(change==='required')f.field.value='';if(change==='maxlength')f.field.value='x'.repeat(256);if(change==='paper-invalid')f.nodes['page-setup-form'].reportValidity=()=>false;
 const atApply=f.editor.serialize();assert.equal(f.apply(),false);assert.equal(f.editor.serialize(),atApply);assert.deepEqual(f.effects,[]);if(change!=='later-drawing-edit')assert.equal(atApply,before);
});
test('Apply rechecks exact session after constraint-validation event handlers',async()=>{const f=await fixture(),before=f.editor.serialize();f.nodes['page-setup-form'].reportValidity=()=>{vm.runInContext('layoutFieldSession={}',f.r.context);return true;};assert.equal(f.apply(),false);assert.equal(f.editor.serialize(),before);assert.deepEqual(f.effects,[]);});
for(const create of [false,true])test('accepted '+(create?'create':'update')+' edits exact layout then closes/enters without replacing the model',async()=>{
 const f=await fixture({create}),before=JSON.parse(f.editor.serialize()),count=f.editor.state.layouts.length,saved=f.r.context.savedFingerprint;f.field.value=create?'Created sheet':'Updated sheet';f.nodes['layout-paper-size'].value='Letter';assert.equal(f.apply(),true);
 const after=JSON.parse(f.editor.serialize());assert.equal(after.layouts.length,count+(create?1:0));const layout=create?after.layouts.at(-1):after.layouts.find(x=>x.id===f.layoutId);assert.equal(layout.name,f.field.value);assert.equal(layout.paper.size,'Letter');assert.deepEqual(after.entities,before.entities);assert.equal(f.r.context.savedFingerprint,saved);assert.equal(f.effects[0],'close');assert.deepEqual(f.effects[1],['enter','paper',layout.id]);assert.equal(f.effects.includes('fit'),create);
});
test('layout validation error retains open draft and original field',async()=>{
 const f=await fixture({create:true}),before=f.editor.serialize();f.field.value=f.editor.state.layouts[0].name;assert.equal(f.apply(),false);assert.equal(f.editor.serialize(),before);assert.equal(f.dialog.open,true);assert.ok(f.nodes['page-setup-error'].textContent);assert.deepEqual(f.effects,[]);assert.equal(f.owned.element,f.field);
});
