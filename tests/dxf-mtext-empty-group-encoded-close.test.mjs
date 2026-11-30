import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,textLayout} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';

function open(source){
  const input=[[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'ENTITIES'],[0,'MTEXT'],[10,0],[20,0],[40,2.5],[41,0],[71,1],[1,source],
    [0,'ENDSEC'],[0,'EOF']].flat().join('\n')+'\n';
  const imported=importDXF(input);
  assert.equal(imported.report.unsupportedEntities,0);
  return createEditor(JSON.parse(imported.text));
}

const layout=(editor,row)=>textLayout(row,editor.state).lines.map(({text,width,height})=>({text,width,height}));
const run=sequence=>Array.from(sequence,token=>token==='R'?'\\':'\\U+005C').join('');
const sourceFor=(prefix,group)=>'L'+prefix+group+'\\U+007B\\H1.5x;X'+prefix+group+'\\U+007DR';

test('empty groups with a raw open and encoded close retain the proper slash and group scope',()=>{
  for(const sequence of ['EE','RE','ER','EEEE','RERE','EERR','REER']){
    const raw='\\'.repeat(sequence.length);
    const source=sourceFor(run(sequence),'{\\u+007d');
    const control=open('L'+raw+'{}{\\H1.5x;X'+raw+'{}}R');
    const editor=open(source),[row]=editor.getModelEntities();
    assert.deepEqual(layout(editor,row),layout(control,control.getModelEntities()[0]));
    assert.equal(row.richText.source,source);
    assert.equal(row.richText.dxfEmptyGroupEncodedClose,true);
    const reopened=createEditor(JSON.parse(editor.serialize()));
    const updated=reopened.setTextProperties(row.id,{richText:{...row.richText}});
    assert.equal(updated.ok,true,updated.message);
    const output=reopened.exportDXF();
    assert.deepEqual(readDXF(output).records.find(e=>e.type==='MTEXT').groups.find(([code])=>code===1),[1,source]);
    assert.deepEqual(JSON.parse(importDXF(output).text).entities[0].richText,row.richText);
  }
});

test('fully encoded, raw and encoded-open group forms keep their established interpretations',()=>{
  const direct=open('L\\\\{}{\\H1.5x;X\\\\{}}R');
  for(const group of ['{}','\\U+007B\\U+007D','\\U+007B}','{}\\U+007B\\U+007D']){
    const editor=open(sourceFor(run('EE'),group)),[row]=editor.getModelEntities();
    assert.deepEqual(layout(editor,row),layout(direct,direct.getModelEntities()[0]));
    assert.equal(row.richText.dxfEmptyGroupEncodedClose,undefined);
  }
  const pureRaw=open(sourceFor(run('RR'),'{\\U+007D'));
  assert.deepEqual(layout(pureRaw,pureRaw.getModelEntities()[0]),layout(direct,direct.getModelEntities()[0]));
  assert.equal(pureRaw.getModelEntities()[0].richText.dxfEmptyGroupEncodedClose,undefined);
});

test('older native documents keep the recorded interpretation for an encoded group close',()=>{
  const saved=JSON.parse(open('L\\U+007BX\\U+007DR').serialize()),[old]=saved.entities;
  old.richText.source=sourceFor(run('EE'),'{\\U+007D');
  old.text='L\\\\X\\\\R';
  const editor=createEditor(saved),[row]=editor.getModelEntities();
  assert.equal(row.richText.dxfEmptyGroupEncodedClose,undefined);
  assert.equal(layout(editor,row).map(line=>line.text).join(''),old.text);
  old.richText.dxfEmptyGroupEncodedClose=false;
  assert.throws(()=>createEditor(saved),/invalid DXF empty-group encoded-close metadata/i);
});
