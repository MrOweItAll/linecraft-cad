import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,textLayout} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';

function open(raw){
  const input=[[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'ENTITIES'],[0,'MTEXT'],[10,0],[20,0],[40,2.5],[41,0],[71,1],[1,raw],
    [0,'ENDSEC'],[0,'EOF']].flat().join('\n')+'\n';
  const imported=importDXF(input);
  assert.equal(imported.report.unsupportedEntities,0);
  return createEditor(JSON.parse(imported.text));
}

test('paired raw backslashes retain a literal slash before a directly escaped non-ASCII MTEXT glyph',()=>{
  for(const count of [1,2,3,4]){
    for(const marker of ['u+00e9','U+00E9']){
      const source='L'+'\\'.repeat(count)+marker+'R';
      const expected='L'+'\\'.repeat(Math.floor(count/2))+'éR';
      const editor=open(source),[entity]=editor.getModelEntities();
      assert.equal(entity.text,expected,source);
      assert.equal(entity.richText.source,source);
      assert.equal(entity.richText.dxfUnicodeBackslash,count%2===0?true:undefined);
      assert.equal(textLayout(entity,editor.state).lines.map(run=>run.text).join(''),expected);
      const reopened=createEditor(JSON.parse(editor.serialize()));
      const result=reopened.setTextProperties(entity.id,{richText:{...entity.richText}});
      assert.equal(result.ok,true,result.message);
      const output=reopened.exportDXF();
      const group=readDXF(output).records.find(record=>record.type==='MTEXT').groups.find(([code])=>code===1);
      assert.deepEqual(group,[1,source]);
      assert.deepEqual(JSON.parse(importDXF(output).text).entities[0].richText,entity.richText);
    }
  }
});

test('the paired-glyph path respects malformed and special DXF escape boundaries',()=>{
  for(const [source,text] of [
    ['L\\\\u+00eR','L\\u+00eR'],['L\\\\U+0025%cR','L\\ØR'],
    ['L\\\\U+0041R','L\\U+0041R'],
  ]){
    const [entity]=open(source).getModelEntities();
    assert.equal(entity.text,text);
    assert.equal(entity.richText.dxfUnicodeBackslash,undefined);
  }
});

test('previously saved rich text keeps its interpretation even with lowercase Unicode enabled',()=>{
  const saved=JSON.parse(open('L\\u+00e9R').serialize()),[entity]=saved.entities;
  entity.richText.source='L\\u+00e9\\\\u+00e9R';
  entity.text='Lé\\u+00e9R';
  const legacy=createEditor(saved),[loaded]=legacy.getModelEntities();
  assert.equal(loaded.richText.dxfLowercaseUnicode,true);
  assert.equal(loaded.richText.dxfUnicodeBackslash,undefined);
  assert.equal(textLayout(loaded,legacy.state).lines.map(run=>run.text).join(''),entity.text);
  entity.richText.dxfUnicodeBackslash=false;
  assert.throws(()=>createEditor(saved),/invalid DXF Unicode-backslash metadata/i);
});
