import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import {mainHarness,plain,root,preloadHarness,literal,core} from './dxf-renderer-harness.mjs';

async function fixture(custody=false){const h=mainHarness(),accepted=await h.adopt(core.createEditor(custody?literal:{}).serialize());return{h,accepted,request:(action='undo',extra={})=>h.invoke('linecraft:document-text-history',{version:1,binding:accepted.binding,action,...extra})};}
for(const action of ['undo','redo'])for(const custody of [false,true])test(`history ${action} authorizes exact ${custody?'preserved':'ordinary'} binding without native edit or clipboard access`,async()=>{
 const f=await fixture(custody),before=f.h.state(),effects=structuredClone(f.h.effects);f.h.context.clipboard=new Proxy({},{get(){assert.fail('History must not access OS clipboard');}});
 assert.deepEqual(plain(await f.request(action)),{ok:true,binding:plain(f.accepted.binding),action});assert.deepEqual(f.h.state(),before);assert.deepEqual(f.h.effects,effects);
});
for(const patch of [{version:2},{action:'copy'},{action:'executeJavaScript'},{text:'x'},{binding:null},{extra:true}])test('invalid history payload refuses '+JSON.stringify(patch),async()=>{
 const f=await fixture(),before=f.h.state(),reply=await f.request('undo',patch);assert.equal(reply.ok,false);assert.equal(reply.writeState,'not-written');assert.deepEqual(f.h.state(),before);
});
test('stale main owner is distinguished from valid busy refusal',async()=>{
 const f=await fixture();vm.runInContext('fileOperationBusy=true',f.h.context);assert.equal((await f.request()).code,'DOCUMENT_TEXT_HISTORY_NOT_DISPATCHED');vm.runInContext('fileOperationBusy=false',f.h.context);f.h.newEpoch();assert.equal((await f.request()).code,'DOCUMENT_GENERATION_STALE');
});
test('child frame cannot authorize parent-owned history',async()=>{
 const f=await fixture(),event=f.h.event();event.senderFrame={url:event.senderFrame.url};const reply=await f.h.rawInvoke('linecraft:document-text-history',f.h.materialize({version:1,binding:f.accepted.binding,action:'undo'}),event);assert.equal(reply.ok,false);
});
test('production bridge remains unattached and both runtime assets are packaged',()=>{
 assert.equal(preloadHarness().api.authorizeTextHistory,undefined);
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
 for(const name of ['layer-name-field.mjs','layer-name-editor.html']){assert.ok(manifest.build.files.includes(name));assert.ok(fs.statSync(path.join(root,name)).isFile());}
});
