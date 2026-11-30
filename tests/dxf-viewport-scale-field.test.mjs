import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {core,mainHarness,rendererHarness,clone,latch,entered} from './dxf-renderer-harness.mjs';
// Real renderer/main/core routes; execCommand is only a history dispatch stub.
// Native editing, preview history and focus are checked in separate native evidence.
async function fixture({locked=false,missing=false}={}){
 const h=mainHarness(),editor=core.createEditor({settings:{units:'in'},entities:[{id:'model-line',type:'LINE',layer:'0',start:{x:0,y:0},end:{x:48,y:0}}]});
 const sheet=editor.addLayout('Scale sheet',{size:'A3',orientation:'landscape'});assert.equal(sheet.ok,true);
 const view=editor.addViewport(sheet.layoutId,{x:20,y:20,width:100,height:80},{locked,scaleDenominator:100});assert.equal(view.ok,true);
 const peer=editor.addViewport(sheet.layoutId,{x:150,y:20,width:100,height:80},{locked:false,scaleDenominator:200});assert.equal(peer.ok,true);editor.setSpace('paper',sheet.layoutId);
 let hold=null,calls=0,dispatches=0,onDispatch=null;
 const r=rendererHarness({editor,binding:null,desktop:{adoptDocument:async p=>clone(await h.invoke('linecraft:document-adopt',p)),setDocumentState:s=>h.sendState(s),authorizeTextHistory:async p=>{calls++;const reply=clone(await h.invoke('linecraft:document-text-history',p));if(hold)await hold.pause();return reply;}}});
 const outer=r.context.document;outer.addEventListener=()=>{};outer.removeEventListener=()=>{};
 const dialog={open:true},frame={isConnected:true,ownerDocument:outer,closest:()=>null},doc={addEventListener(){},removeEventListener(){}};
 const field={isConnected:true,ownerDocument:doc,disabled:false,readOnly:false,tagName:'INPUT',type:'text',value:'1:100',selectionStart:2,selectionEnd:5,selectionDirection:'forward',maxLength:256,closest:selector=>selector==='dialog'?dialog:null,reportValidity:()=>field.value!=='',focus:()=>{outer.activeElement=frame;doc.activeElement=field;}};
 const target=Object.freeze({layoutId:sheet.layoutId,viewportId:missing?'missing':view.viewportId}),session=Object.freeze({editor,target,generation:core.getEditorDocumentGeneration(editor),revision:editor.state.revision,content:editor.serialize()});
 const nodes={'viewport-scale-dialog':dialog,'viewport-custom-scale':field,'viewport-scale-error':{textContent:''},'viewport-scale-preview':{textContent:'',dataset:{}},'viewport-scale-form':{reportValidity:()=>true}};
 outer.querySelector=()=>dialog;doc.activeElement=field;outer.activeElement=frame;let live=true,revision=0;
 const owned={session,element:field,frame,document:doc,dialog,live:()=>live,focused:()=>live&&outer.activeElement===frame&&doc.activeElement===field,snapshot:()=>owned.focused()?{element:field,document:doc,frame,dialog,revision,composing:false}:null};
 doc.execCommand=action=>{assert.ok(['undo','redo'].includes(action));dispatches++;field.value='1:96';if(onDispatch)onDispatch();return true;};outer.execCommand=()=>assert.fail('Parent document must never receive viewport-scale history');
 const effects=[];Object.assign(r.context,{geometry:core,format:value=>String(value),testScaleOwner:owned,scaleTestSession:session,viewportScaleTarget:target,$:id=>nodes[id],HTMLInputElement:class{},HTMLTextAreaElement:class{},HTMLSelectElement:class{},closeViewportScaleDialog:()=>{effects.push('close');dialog.open=false;},resultLog:result=>{effects.push(['result',result.ok]);return result;}});
 vm.runInContext('isolatedViewportScaleField=testScaleOwner;viewportScaleFieldSession=scaleTestSession;',r.context);
 for(const name of ['textEditing','runAction','viewportScaleInput','viewportScaleCanApply','setViewportScale','applyViewportScale','viewportScalePreference','viewportScaleLabel','viewportScaleDescription','refreshViewportScalePreview'])r.load(name);
 assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);
 return{h,r,editor,outer,doc,field,owned,frame,dialog,nodes,session,target,peer:peer.viewportId,effects,calls:()=>calls,dispatches:()=>dispatches,hold:()=>hold=latch(),onDispatch:fn=>onDispatch=fn,retire:()=>{live=false;revision++;},run:action=>r.context.runAction(action),apply:()=>r.context.applyViewportScale()};
}
for(const action of ['undo','redo'])test('viewport scale '+action+' dispatches only to original document under main authority',async()=>{
 const f=await fixture(),native=f.editor.serialize(),saved=f.r.context.savedFingerprint;assert.equal(await f.run(action),true);assert.equal(f.calls(),1);assert.equal(f.dispatches(),1);assert.equal(f.field.value,'1:96');assert.equal(f.editor.serialize(),native);assert.equal(f.r.context.savedFingerprint,saved);
});
for(const change of ['session','target','retired','focus','text','dialog','editor','newer-lease'])test('scale history preserves newer '+change+' across held reply',async()=>{
 const f=await fixture(),gate=f.hold(),pending=f.run('undo');await entered(gate,pending);
 if(change==='session')vm.runInContext('viewportScaleFieldSession=Object.freeze({})',f.r.context);if(change==='target')f.r.context.viewportScaleTarget={...f.target};
 if(change==='retired')f.retire();if(change==='focus')f.outer.activeElement={};if(change==='text')f.field.value='1:48';
 if(change==='dialog'){f.dialog.open=false;f.retire();}if(change==='editor')f.r.context.editor=core.createEditor();
 if(change==='newer-lease'){f.r.context.documentActionLease={newer:true};f.r.context.documentBindingFailure='newer-owned';}
 gate.release();assert.equal(await pending,false);assert.equal(f.dispatches(),0);assert.equal(f.field.value,change==='text'?'1:48':'1:100');
 if(change==='newer-lease'){assert.equal(f.r.context.documentBindingFailure,'newer-owned');assert.equal(f.r.context.documentActionBusy,true);}
});
test('equal IDs in a replaced modal target cannot authorize old field history',async()=>{const f=await fixture();f.r.context.viewportScaleTarget={...f.target};assert.equal(await f.run('undo'),false);assert.equal(f.calls(),0);});
test('native input changing session cannot acknowledge newer modal ownership',async()=>{const f=await fixture();f.onDispatch(()=>vm.runInContext('viewportScaleFieldSession={}',f.r.context));assert.equal(await f.run('undo'),false);assert.equal(f.dispatches(),1);assert.equal(f.r.context.documentBindingFailure,'local-conflict');});
for(const change of ['busy','lease','closed','opening','target','session','editor','later-drawing-edit','retired','authority','required','maxlength','parent-invalid'])test('scale Apply refuses '+change+' before editing or closing',async()=>{
 const f=await fixture();
 if(change==='busy')f.r.context.documentActionBusy=true;if(change==='lease')f.r.context.documentActionLease={};if(change==='closed')f.dialog.open=false;
 if(change==='opening')vm.runInContext('viewportScaleFieldOpening={}',f.r.context);if(change==='target')f.r.context.viewportScaleTarget={...f.target};
 if(change==='session')vm.runInContext('viewportScaleFieldSession={}',f.r.context);if(change==='editor')f.r.context.editor=core.createEditor();
 if(change==='later-drawing-edit'){assert.equal(f.editor.addLayout('Newer',{size:'A4'}).ok,true);await f.r.context.synchronizeDocumentBinding();}
 if(change==='retired')f.retire();if(change==='authority')f.r.context.documentBindingAcceptedText='different';
 if(change==='required')f.field.value='';if(change==='maxlength')f.field.value='1'.repeat(257);if(change==='parent-invalid')f.nodes['viewport-scale-form'].reportValidity=()=>false;
 const before=f.editor.serialize();assert.equal(f.apply(),false);assert.equal(f.editor.serialize(),before);assert.deepEqual(f.effects,[]);
});
for(const kind of ['locked','missing'])test(kind+' original viewport refuses Apply even with a matching opening snapshot',async()=>{const f=await fixture({[kind]:true}),before=f.editor.serialize();assert.equal(f.apply(),false);assert.equal(f.editor.serialize(),before);assert.deepEqual(f.effects,[]);});
test('Apply rechecks target after constraint validation callbacks',async()=>{const f=await fixture(),before=f.editor.serialize();f.nodes['viewport-scale-form'].reportValidity=()=>{f.r.context.viewportScaleTarget={...f.target};return true;};assert.equal(f.apply(),false);assert.equal(f.editor.serialize(),before);assert.deepEqual(f.effects,[]);});
for(const text of ['96','1:96','2:192','1/8" = 1\'-0"','0.125 in = 1 ft'])test('accepted '+text+' changes only the exact viewport denominator',async()=>{
 const f=await fixture(),before=JSON.parse(f.editor.serialize()),saved=f.r.context.savedFingerprint;f.field.value=text;f.r.context.refreshViewportScalePreview();assert.equal(f.nodes['viewport-scale-preview'].dataset.valid,'true');assert.equal(f.apply(),true);
 const after=JSON.parse(f.editor.serialize()),a=after.layouts.find(x=>x.id===f.target.layoutId),b=before.layouts.find(x=>x.id===f.target.layoutId);assert.equal(a.viewports.find(x=>x.id===f.target.viewportId).scaleDenominator,96);assert.deepEqual(a.viewports.find(x=>x.id===f.peer),b.viewports.find(x=>x.id===f.peer));assert.deepEqual(after.entities,before.entities);assert.deepEqual(after.settings,before.settings);assert.equal(f.r.context.savedFingerprint,saved);assert.deepEqual(f.effects,[['result',true],'close']);
});
for(const text of ['1:0','1/8=1','nonsense'])test('invalid '+text+' retains original draft and model',async()=>{const f=await fixture(),before=f.editor.serialize();f.field.value=text;f.r.context.refreshViewportScalePreview();assert.equal(f.nodes['viewport-scale-preview'].dataset.valid,'false');assert.equal(f.apply(),false);assert.equal(f.editor.serialize(),before);assert.equal(f.dialog.open,true);assert.equal(f.field.value,text);assert.ok(f.nodes['viewport-scale-error'].textContent);assert.deepEqual(f.effects,[['result',false]]);});
test('successful Apply cannot close a newer session created during result rendering',async()=>{const f=await fixture();f.field.value='96';f.r.context.resultLog=result=>{vm.runInContext('viewportScaleFieldSession={newer:true}',f.r.context);return result;};assert.equal(f.apply(),true);assert.equal(f.editor.state.layouts.find(x=>x.id===f.target.layoutId).viewports.find(x=>x.id===f.target.viewportId).scaleDenominator,96);assert.equal(f.dialog.open,true);assert.deepEqual(f.effects,[]);});
for(const kind of ['busy','lease'])for(const route of ['showViewportScaleDialog','viewportScaleChoice'])test(route+' refuses '+kind+' before flush or cancellation side effects',async()=>{const f=await fixture();f.r.context[kind==='busy'?'documentActionBusy':'documentActionLease']=kind==='busy'?true:{};f.r.context.discardRoofGripDraft=()=>assert.fail('Must not cancel draft');f.r.context.flushViewportNavigation=()=>assert.fail('Must not flush navigation');f.r.context.selectedViewport=()=>assert.fail('Must not inspect new target');f.r.load(route);f.r.context[route]({value:'custom'});});
