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

test('encoded P follows the observed raw-backslash parity in DXF MTEXT',()=>{
  for(let count=1;count<=6;count++){
    for(const marker of ['U+0050','u+0050']){
      const source='L'+'\\'.repeat(count)+marker+'R';
      const isBreak=count%2===0;
      const expected='L'+'\\'.repeat(Math.floor((count-1)/2))+(isBreak?'\nR':'PR');
      const editor=open(source),[row]=editor.getModelEntities();
      assert.equal(row.text,expected,source);
      assert.equal(row.richText.source,source);
      assert.equal(row.richText.dxfEncodedParagraph,isBreak?true:undefined);
      const layout=textLayout(row,editor.state);
      assert.equal(new Set(layout.lines.map(run=>run.position.y)).size,isBreak?2:1);
      const reopened=createEditor(JSON.parse(editor.serialize()));
      const edited=reopened.setTextProperties(row.id,{richText:{...row.richText}});
      assert.equal(edited.ok,true,edited.message);
      const exported=reopened.exportDXF();
      assert.deepEqual(readDXF(exported).records.find(e=>e.type==='MTEXT').groups.find(([code])=>code===1),[1,source]);
      assert.deepEqual(JSON.parse(importDXF(exported).text).entities[0].richText,row.richText);
    }
  }
});

test('encoded paragraphs keep grouping, formatting and the following text',()=>{
  for(const [source,expected] of [
    ['L\\\\U+0050X\\\\u+0050R','L\nX\nR'],
    ['L\\\\U+0050;R','L\n;R'],
    ['L{\\\\U+0050}R','L\nR'],
    ['{\\H1.5x;L\\\\U+0050R}','L\nR'],
  ]){
    const editor=open(source),[row]=editor.getModelEntities();
    assert.equal(row.text,expected);
    if(source.includes('\\H')){
      assert.deepEqual(textLayout(row,editor.state).lines.map(run=>run.height),[3.75,3.75]);
    }
  }
  for(const [source,expected] of [
    ['L\\\\{}U+0050R','L\\U+0050R'],['L\\U+005CU+0050R','L\\U+0050R'],
    ['L\\\\U+0070R','L\\U+0070R'],
  ]){
    const [row]=open(source).getModelEntities();
    assert.equal(row.text,expected);
    assert.equal(row.richText.dxfEncodedParagraph,undefined);
  }
});

test('prior native records retain their stored encoded P interpretation',()=>{
  const old=JSON.parse(open('LR').serialize()),[row]=old.entities;
  row.richText.source='L\\\\U+0050R';
  row.text='L\\U+0050R';
  const editor=createEditor(old),[loaded]=editor.getModelEntities();
  assert.equal(loaded.richText.dxfEncodedParagraph,undefined);
  assert.equal(textLayout(loaded,editor.state).lines.map(run=>run.text).join(''),row.text);
  row.richText.dxfEncodedParagraph=false;
  assert.throws(()=>createEditor(old),/invalid DXF encoded-paragraph metadata/i);
});
