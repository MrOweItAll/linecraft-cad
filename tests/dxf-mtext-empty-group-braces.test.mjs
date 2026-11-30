import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,textLayout} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';

function input(source){
  return [[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'ENTITIES'],[0,'MTEXT'],[10,0],[20,0],[40,2.5],[41,0],[71,1],[1,source],
    [0,'LINE'],[10,-22],[20,-12],[11,-17],[21,-9],[0,'ENDSEC'],[0,'EOF']].flat().join('\n')+'\n';
}

function open(source){
  const result=importDXF(input(source));
  assert.equal(result.report.unsupportedEntities,0);
  return createEditor(JSON.parse(result.text));
}

const layout=(editor,row)=>textLayout(row,editor.state).lines.map(({text,width,height})=>({text,width,height}));
const run=sequence=>Array.from(sequence,token=>token==='R'?'\\':'\\u+005c').join('');

test('even encoded and mixed runs retain literal slashes before empty groups and encoded braces',()=>{
  for(const sequence of ['EE','ER','RE','EERR','ERER','RRRE']){
    for(const gap of ['{}','{}{}']){
      const prefix=run(sequence),raw='\\'.repeat(sequence.length);
      const source='L'+prefix+gap+'\\U+007B\\H1.5x;X'+prefix+gap+'\\u+007dR';
      const control=open('L'+raw+gap+'{\\H1.5x;X'+raw+gap+'}R');
      const editor=open(source),[row]=editor.getModelEntities();
      assert.equal(row.text,control.getModelEntities()[0].text,source);
      assert.deepEqual(layout(editor,row),layout(control,control.getModelEntities()[0]));
      assert.equal(row.richText.source,source);
      assert.equal(row.richText.dxfEmptyGroupBraces,true);
      const reopened=createEditor(JSON.parse(editor.serialize()));
      const updated=reopened.setTextProperties(row.id,{richText:{...row.richText}});
      assert.equal(updated.ok,true,updated.message);
      const dxf=reopened.exportDXF();
      assert.deepEqual(readDXF(dxf).records.find(e=>e.type==='MTEXT').groups.find(([code])=>code===1),[1,source]);
      assert.deepEqual(JSON.parse(importDXF(dxf).text).entities[0].richText,row.richText);
    }
  }
});

test('the empty-group rule preserves odd and encoded delimiter boundaries and rejects unbalanced groups',()=>{
  for(const source of [
    'L\\U+005C{}\\U+007BX\\U+005C{}\\U+007DR',
    'L\\U+005C\\U+005C{Z}\\U+007BX\\U+005C\\U+005C{Z}\\U+007DR',
    'L\\U+005C\\U+005C\\U+007B\\U+007D\\U+007BX\\U+007DR',
    'L\\U+005C{}\\U+0050R',
  ]){
    assert.equal(open(source).getModelEntities()[0].richText.dxfEmptyGroupBraces,undefined);
  }
  const invalid=importDXF(input('L\\U+005C\\U+005C{}\\U+007BXR'));
  assert.deepEqual(invalid.report.unsupportedByType,{MTEXT:1});
  assert.ok(invalid.report.warnings.some(row=>/unbalanced rich text group/i.test(row.message)));
  assert.deepEqual(JSON.parse(invalid.text).entities.map(row=>row.type),['LINE']);
});

test('saved group interpretations from preceding Linecraft draws reopen unchanged',()=>{
  const saved=JSON.parse(open('L\\U+007BX\\U+007DR').serialize()),[row]=saved.entities;
  row.richText.source='L\\U+005C\\U+005C{}\\U+007BX\\U+005C\\U+005C{}\\U+007DR';
  row.text='L\\\\X\\\\R';
  const editor=createEditor(saved),[loaded]=editor.getModelEntities();
  assert.equal(loaded.richText.dxfEmptyGroupBraces,undefined);
  assert.equal(layout(editor,loaded).map(run=>run.text).join(''),row.text);
  row.richText.dxfEmptyGroupBraces=false;
  assert.throws(()=>createEditor(saved),/invalid DXF empty-group brace metadata/i);
});
