import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createEditor,getEditorDocumentGeneration,prepareEditorDocumentReplacement} from '../core.mjs';
import {observer,refused} from './fixtures/release-preflight/assertions.mjs';

test('release-only format classification never invokes the raw candidate getter',()=>{
  const candidate=JSON.parse(fs.readFileSync(new URL('./fixtures/release-preflight/candidate.json',import.meta.url),'utf8'));
  const editor=createEditor(),state=editor.state,scan=observer(),before=scan(editor,state),native=editor.serialize(),generation=getEditorDocumentGeneration(editor);
  let calls=0;
  Object.defineProperty(candidate,'format',{enumerable:true,configurable:true,get(){calls++;return 'Linecraft/3';}});
  const result=refused(prepareEditorDocumentReplacement(editor,candidate),'DXF_CUSTODY_INVALID');
  assert.equal(result.message,'Document preparation is invalid.');
  assert.equal(calls,0);
  assert.deepEqual(scan(editor,state),before);
  assert.equal(editor.serialize(),native);
  assert.equal(getEditorDocumentGeneration(editor),generation);
});
