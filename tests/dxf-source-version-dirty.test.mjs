import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createEditor} from '../core.mjs';

// Independent acceptance cases exercise the actual renderer functions headlessly.
// No renderer fingerprint implementation is duplicated in this harness.
const source=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
function extract(start,end){const a=source.indexOf(start),b=source.indexOf(end,a);assert.ok(a>=0&&b>a);assert.equal(source.indexOf(start,a+1),-1);return source.slice(a,b);}
const functions=extract('function canonicalContent(value) {','savedFingerprint=documentFingerprint();')+'\n'+extract('async function save(saveAs=false,actionLease=null) {','function replaceDrawing(');
const metadata=inputVersion=>({schemaVersion:1,inputVersion});
const document=e=>JSON.parse(e.serialize());
const ok=r=>assert.equal(r.ok,true,r.message??r.error);
function harness(version='AC1018'){
  const editor=createEditor({dxfMetadata:metadata(version)}),calls=[],logs=[];
  const desktop={async saveDrawing(text,saveAs){calls.push({text,saveAs});return{ok:true,name:'Synthetic saved.linecraft.json'};},async confirmDiscard(){return'cancel';}};
  const context=vm.createContext({documentBindingPending:false,documentAdoptionPending:false,documentBindingFailure:null,editor,desktop,documentName:'Synthetic original',developmentMode:false,importedAwaitingSave:false,savedFingerprint:'',update(){},toast(){},addLog(message){logs.push(message);}});
  vm.runInContext(functions+'\nsavedFingerprint=documentFingerprint();',context);
  return {editor,desktop,context,calls,logs,run:code=>vm.runInContext(code,context),replace(version){const next=document(editor);if(version===undefined)delete next.dxfMetadata;else next.dxfMetadata=version===null?null:metadata(version);ok(editor.importJSON(next));}};
}
const minimal={entities:[],layers:[],currentLayer:'0',settings:{units:'mm'}};
const legacy='{"architecture":null,"blocks":[],"currentLayer":"0","entities":[],"imageResources":[],"layers":[],"layouts":[],"settings":{"units":"mm"},"sheetSets":[]}';

test('missing and whole-null provenance retain the literal legacy fingerprint',()=>{
  const h=harness();for(const value of [minimal,{...minimal,dxfMetadata:null}]){h.context.value=value;assert.equal(h.run('contentFingerprint(value)'),legacy);}
});
test('declared versions and explicit unknown provenance have distinct literal content',()=>{
  const h=harness(),prints=[];for(const inputVersion of ['AC1018','AC1027','AC9999',null]){h.context.value={...minimal,dxfMetadata:metadata(inputVersion)};const print=h.run('contentFingerprint(value)');prints.push(print);assert.deepEqual(JSON.parse(print).dxfMetadata,metadata(inputVersion));assert.notEqual(print,legacy);}assert.equal(new Set(prints).size,4);
});
test('metadata-only document replacement changes the actual dirty check',()=>{
  const h=harness(),before=document(h.editor);assert.equal(h.run('isDirty()'),false);h.replace('AC1027');const after=document(h.editor);assert.deepEqual(after.dxfMetadata,metadata('AC1027'));delete before.dxfMetadata;delete after.dxfMetadata;assert.deepEqual(after,before);assert.equal(h.run('isDirty()'),true);
});
test('real Undo and Redo restore clean and dirty metadata states',()=>{
  const h=harness();h.replace('AC1027');assert.equal(h.run('isDirty()'),true);ok(h.editor.undo());assert.deepEqual(h.editor.state.dxfMetadata,metadata('AC1018'));assert.equal(h.run('isDirty()'),false);ok(h.editor.redo());assert.deepEqual(h.editor.state.dxfMetadata,metadata('AC1027'));assert.equal(h.run('isDirty()'),true);
});
test('clearing provenance remains dirty and reversible while explicit unknown stays distinct',()=>{
  for(const value of [undefined,null]){const h=harness();h.replace(value);assert.equal(h.editor.state.dxfMetadata,null);assert.equal(h.run('isDirty()'),true);ok(h.editor.undo());assert.deepEqual(h.editor.state.dxfMetadata,metadata('AC1018'));assert.equal(h.run('isDirty()'),false);ok(h.editor.redo());assert.equal(h.run('isDirty()'),true);}
  const h=harness(null);h.replace(undefined);assert.equal(h.run('isDirty()'),true);
});
test('successful save captures provenance and resets the saved checkpoint',async()=>{
  const h=harness();h.replace('AC1027');h.context.importedAwaitingSave=true;assert.equal(await h.run('save()'),true);assert.deepEqual(JSON.parse(h.calls[0].text).dxfMetadata,metadata('AC1027'));assert.deepEqual(JSON.parse(h.context.savedFingerprint).dxfMetadata,metadata('AC1027'));assert.equal(h.context.importedAwaitingSave,false);assert.equal(h.context.documentName,'Synthetic saved');assert.equal(h.run('isDirty()'),false);
});
test('canceled and failed saves preserve the prior checkpoint and live document',async()=>{
  for(const result of [{canceled:true},{ok:false,error:'Synthetic failure'}]){const h=harness(),saved=h.context.savedFingerprint;h.replace('AC1027');h.context.importedAwaitingSave=true;const before=h.editor.serialize();h.desktop.saveDrawing=async()=>result;assert.equal(await h.run('save()'),false);assert.equal(h.context.savedFingerprint,saved);assert.equal(h.context.importedAwaitingSave,true);assert.equal(h.context.documentName,'Synthetic original');assert.equal(h.editor.serialize(),before);assert.equal(h.run('isDirty()'),true);}
});
test('metadata changed during save remains dirty against the captured payload',async()=>{
  const h=harness();h.replace('AC1027');let resolve,captured;h.desktop.saveDrawing=text=>{captured=text;return new Promise(done=>{resolve=done;});};const pending=h.run('save()');assert.equal(typeof resolve,'function');h.replace('AC9999');resolve({ok:true});assert.equal(await pending,true);assert.deepEqual(JSON.parse(captured).dxfMetadata,metadata('AC1027'));assert.deepEqual(JSON.parse(h.context.savedFingerprint).dxfMetadata,metadata('AC1027'));assert.deepEqual(h.editor.state.dxfMetadata,metadata('AC9999'));assert.equal(h.run('isDirty()'),true);
});
test('discard guard refuses a metadata change made while its save is pending',async()=>{
  const h=harness();h.replace('AC1027');h.context.importedAwaitingSave=true;h.desktop.confirmDiscard=async()=> 'save';let captured;h.desktop.saveDrawing=async text=>{captured=text;h.replace('AC9999');return{ok:true};};assert.equal(await h.run('canDiscard()'),false);assert.deepEqual(JSON.parse(captured).dxfMetadata,metadata('AC1027'));assert.deepEqual(h.editor.state.dxfMetadata,metadata('AC9999'));assert.equal(h.run('isDirty()'),true);assert.equal(h.logs.at(-1),'The drawing changed while saving. Save the new changes before continuing.');
});
test('canonical field order stays stable while entity order stays meaningful',()=>{
  const h=harness(),a={...minimal,dxfMetadata:metadata('AC1018')},b={...minimal,dxfMetadata:{inputVersion:'AC1018',schemaVersion:1}};h.context.a=a;h.context.b=b;assert.equal(h.run('contentFingerprint(a)'),h.run('contentFingerprint(b)'));h.context.a={...a,entities:[{id:'A'},{id:'B'}]};h.context.b={...a,entities:[{id:'B'},{id:'A'}]};assert.notEqual(h.run('contentFingerprint(a)'),h.run('contentFingerprint(b)'));
});
test('navigation data is excluded and an unsaved import still forces dirty state',()=>{
  const h=harness(),doc=document(h.editor);h.context.value={...doc,camera3d:{...doc.camera3d,yaw:123,pitch:20},viewport:{...doc.viewport,scale:10},workspace:'3d'};assert.equal(h.run('contentFingerprint(value)'),h.context.savedFingerprint);h.context.importedAwaitingSave=true;assert.equal(h.run('isDirty()'),true);
});
