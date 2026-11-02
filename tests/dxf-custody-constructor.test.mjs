import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as core from '../core.mjs';
const read=name=>JSON.parse(fs.readFileSync(new URL(`./fixtures/release-preflight/${name}.json`,import.meta.url),'utf8'));
const clone=structuredClone,pretty=n=>JSON.stringify(n,null,2),paper=read('candidate-paper');
function bounded(fn,code){assert.throws(fn,error=>{assert.ok(error instanceof Error);assert.ok(Reflect.ownKeys(error).every(key=>['name','code','message','stack'].includes(key)));const values={};for(const key of ['name','code','message']){const d=Object.getOwnPropertyDescriptor(error,key);assert.ok(d&&Object.hasOwn(d,'value'));assert.equal(typeof d.value,'string');values[key]=d.value;}assert.equal(values.name,'DXFCustodyError');assert.equal(values.code,code);assert.ok(values.message.length>0&&values.message.length<180);const messages={DXF_CUSTODY_INVALID:['Native DXF custody envelope is invalid.','Document preparation is invalid.'],DXF_CUSTODY_NATIVE_LIMIT:['Native DXF custody envelope exceeds its byte limit.','Prepared native document exceeds its fixed limit.'],DXF_CUSTODY_READ_ONLY:['This drawing preserves original DXF source in read-only mode.']};assert.ok(messages[code].includes(values.message));return true;});}

for(const name of ['candidate','candidate-paper','candidate-active','candidate-sourceOnly'])test('construct and reopen complete native '+name,()=>{
  const native=read(name),input=clone(native),e=core.createEditor(input);
  assert.equal(e.serialize(),pretty(native));assert.equal(core.getEditorDocumentGeneration(e),0);assert.equal(e.state.revision,0);assert.equal(e.canUndo,false);assert.equal(e.canRedo,false);assert.equal(e.getClipboard(),null);assert.deepEqual(e.state.selectionIds,[]);
  input.dxfCustody.capture.source='caller mutation';input.entities.length=0;const exposed=e.state.entities;try{exposed.length=0;}catch(error){assert.ok(error instanceof TypeError);}
  assert.equal(e.serialize(),pretty(native));assert.equal(e.recoverDXFOriginal().source,native.dxfCustody.capture.source);
  const reopened=core.createEditor(JSON.parse(e.serialize()));assert.equal(reopened.serialize(),pretty(native));assert.equal(core.getEditorDocumentGeneration(reopened),0);assert.equal(reopened.canUndo,false);
  assert.equal(e.execute('LINE').code,'DXF_CUSTODY_READ_ONLY');bounded(()=>e.exportDXF(),'DXF_CUSTODY_READ_ONLY');
});

test('constructor charges native bytes but creates no fictional history pair',()=>{
  assert.equal(Buffer.byteLength(pretty(paper)),5560);const options={custodyLimits:{maxNativeBytes:5560,maxHistoryBytes:1,maxHistoryEntries:1}};
  const e=core.createEditor(clone(paper),options);assert.equal(e.serialize(),pretty(paper));assert.equal(e.canUndo,false);assert.equal(core.getEditorDocumentGeneration(e),0);
  bounded(()=>core.createEditor(clone(paper),{custodyLimits:{maxNativeBytes:5559}}),'DXF_CUSTODY_NATIVE_LIMIT');
});

test('constructor retains validated input property ordering',()=>{
  const input=clone(paper),layers=input.layers;delete input.layers;input.layers=layers;
  const e=core.createEditor(input);assert.equal(e.serialize(),pretty(input));assert.equal(core.createEditor(JSON.parse(e.serialize())).serialize(),pretty(input));
});

for(const kind of ['downgrade','accessor','span'])test('constructor rejects malformed essential custody '+kind,()=>{
  const input=clone(paper);let reads=0;
  if(kind==='downgrade')input.format='Linecraft/1';
  if(kind==='accessor')Object.defineProperty(input,'dxfCustody',{enumerable:true,get(){reads++;throw Error('caller payload');}});
  if(kind==='span')input.dxfCustody.capture.pairs[0].valueStart++;
  bounded(()=>core.createEditor(input),'DXF_CUSTODY_INVALID');assert.equal(reads,0);
});
