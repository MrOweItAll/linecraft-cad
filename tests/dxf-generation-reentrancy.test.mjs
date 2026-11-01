import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const root=process.env.LINECRAFT_GENERATION_SOURCE_ROOT||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const ordinary={entities:[]};
const ok=value=>assert.equal(value.ok,true);
function exhausted(value){
  const expected={ok:false,changed:false,code:'DOCUMENT_GENERATION_EXHAUSTED',message:'Document generation is exhausted.'};
  assert.deepEqual(Reflect.ownKeys(value).sort(),Object.keys(expected).sort());
  for(const [key,want] of Object.entries(expected)){const d=Object.getOwnPropertyDescriptor(value,key);assert.ok(d&&d.enumerable&&Object.hasOwn(d,'value'));assert.equal(d.value,want);}
}
async function fixture(name,token){
  let source=fs.readFileSync(path.join(root,'core.mjs'),'utf8');
  source=source.replace(/from\s+(['"])(\.\/[^'"]+)\1/g,(_all,_quote,name)=>'from '+JSON.stringify(pathToFileURL(path.join(root,name)).href));
  const prefix='// Reentrant reference '+name+'\n'+"const Number=new Proxy(function(value){return globalThis.Number(value);},{get(_target,key){return key==='MAX_SAFE_INTEGER'?3:globalThis.Number[key];}});\n";
  const module=await import('data:text/javascript;base64,'+Buffer.from(prefix+source).toString('base64'));
  const e=module.createEditor(ordinary),generation=()=>module.getEditorDocumentGeneration(e);
  while(generation()<token)ok(e.importJSON(ordinary));
  return {e,generation};
}
test('GENERATION reserves last slot before caller input getter reentry',async()=>{
  const {e,generation}=await fixture('input',2);let entered=false,nested;
  const input={get entities(){if(!entered){entered=true;nested=e.importJSON(ordinary);}return [];}};
  ok(e.importJSON(input));assert.equal(entered,true);exhausted(nested);assert.equal(generation(),3);
});
test('GENERATION nested imports remain accepted when two slots are available',async()=>{
  const {e,generation}=await fixture('room',1);let entered=false,nested;
  const input={get entities(){if(!entered){entered=true;nested=e.importJSON(ordinary);}return [];}};
  ok(e.importJSON(input));assert.equal(entered,true);ok(nested);assert.equal(generation(),3);
});
test('GENERATION failed outer import releases its reserved last slot',async()=>{
  const {e,generation}=await fixture('failure',2);let entered=false,nested;
  const input={get entities(){if(!entered){entered=true;nested=e.importJSON(ordinary);}throw Error('deliberate input rejection');}};
  assert.equal(e.importJSON(input).ok,false);assert.equal(entered,true);exhausted(nested);assert.equal(generation(),2);
  ok(e.importJSON(ordinary));assert.equal(generation(),3);
});
test('GENERATION keeps last slot reserved during existing-state snapshot callback',async()=>{
  const {e,generation}=await fixture('snapshot',2);let entered=false,nested;
  Object.defineProperty(e.state.settings,'toJSON',{configurable:true,value(){if(!entered){entered=true;nested=e.importJSON(ordinary);}return {...this};}});
  ok(e.importJSON(ordinary));assert.equal(entered,true);exhausted(nested);assert.equal(generation(),3);
});
for(const operation of ['importJSON','undo','redo'])test('GENERATION keeps last slot reserved through '+operation+' result callback',async()=>{
  const {e,generation}=await fixture('result-'+operation,0);
  if(operation!=='importJSON')for(const command of ['LINE','0,0','10,0',''])ok(e.execute(command));
  if(operation==='redo')ok(e.undo());
  while(generation()<2)ok(e.importJSON(e.serialize()));
  assert.equal(generation(),2);if(operation!=='importJSON')assert.equal(operation==='undo'?e.canUndo:e.canRedo,true);
  const descriptor=Object.getOwnPropertyDescriptor(e.state,'message');let current=descriptor.value,entered=false,nested;
  Object.defineProperty(e.state,'message',{configurable:true,enumerable:descriptor.enumerable,get(){return current;},set(value){current=value;if(!entered){entered=true;nested=e.importJSON(ordinary);}}});
  try{ok(operation==='importJSON'?e.importJSON(ordinary):e[operation]());assert.equal(entered,true);exhausted(nested);assert.equal(generation(),3);}
  finally{Object.defineProperty(e.state,'message',{...descriptor,value:current});}
});
