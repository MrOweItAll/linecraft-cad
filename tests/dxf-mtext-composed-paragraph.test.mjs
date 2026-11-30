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
const run=sequence=>Array.from(sequence,token=>token==='R'?'\\':'\\u+005c').join('');

test('encoded and mixed runs before encoded P match direct paragraph and literal controls',()=>{
  for(const sequence of ['E','RE','ER','EEE','ERRE','ERERE','REEER']){
    const source='L'+run(sequence)+'\\U+0050R';
    const direct=open('L'+'\\'.repeat(sequence.length)+'PR');
    const editor=open(source),[row]=editor.getModelEntities();
    assert.equal(row.text,direct.getModelEntities()[0].text,source);
    assert.deepEqual(layout(editor,row),layout(direct,direct.getModelEntities()[0]));
    assert.equal(row.richText.source,source);
    assert.equal(row.richText.dxfComposedParagraph,true);
    const reopened=createEditor(JSON.parse(editor.serialize()));
    const edited=reopened.setTextProperties(row.id,{richText:{...row.richText}});
    assert.equal(edited.ok,true,edited.message);
    const output=reopened.exportDXF();
    assert.deepEqual(readDXF(output).records.find(e=>e.type==='MTEXT').groups.find(([code])=>code===1),[1,source]);
    assert.deepEqual(JSON.parse(importDXF(output).text).entities[0].richText,row.richText);
  }
});

test('grouped and repeated encoded paragraphs use existing layout, with separated encodings unchanged',()=>{
  const grouped=open('{\\H1.5x;L\\U+005C\\U+0050R}'),[row]=grouped.getModelEntities();
  assert.equal(row.text,'L\nR');
  assert.deepEqual(layout(grouped,row).map(line=>line.height),[3.75,3.75]);
  assert.equal(open('L\\U+005C\\U+0050Q\\U+005C\\U+0050;R').getModelEntities()[0].text,'L\nQ\n;R');
  for(const source of ['L\\U+005CU+0050R','L\\U+005C{}\\U+0050R','L\\U+005C\\U+0070R']){
    assert.equal(open(source).getModelEntities()[0].richText.dxfComposedParagraph,undefined);
  }
});

test('stored native interpretations predate the new encoded paragraph rule',()=>{
  const saved=JSON.parse(open('L\\\\U+0050R').serialize()),[row]=saved.entities;
  row.richText.source='L\\U+005C\\U+0050R';
  row.text='L\\PR';
  const editor=createEditor(saved),[loaded]=editor.getModelEntities();
  assert.equal(loaded.richText.dxfComposedParagraph,undefined);
  assert.equal(layout(editor,loaded).map(line=>line.text).join(''),row.text);
  row.richText.dxfComposedParagraph=false;
  assert.throws(()=>createEditor(saved),/invalid DXF composed-paragraph metadata/i);
});
