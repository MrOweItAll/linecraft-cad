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

test('MTEXT decodes runs of encoded backslashes immediately before a non-ASCII Unicode operand',()=>{
  for(const [hex,glyph] of [['00E9','é'],['00B0','°'],['03A9','Ω'],['2192','→']]){
    for(let count=1;count<=6;count++){
      const lower=count%2===0;
      const source='L'+(lower?'\\u+005c':'\\U+005C').repeat(count)+(lower?'u+'+hex.toLowerCase():'U+'+hex)+'R';
      const expected='L'+'\\'.repeat(Math.floor((count-1)/2))+glyph+'R';
      const editor=open(source),[entity]=editor.getModelEntities();
      assert.equal(entity.text,expected,source);
      assert.equal(entity.richText.source,source);
      assert.equal(entity.richText.dxfEncodedUnicodeBackslash,true);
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

test('encoded runs stop at formatting, ASCII or malformed operands and raw slash mixtures',()=>{
  for(const [source,expected] of [
    ['L\\U+005C{}u+00e9R','L\\u+00e9R'],['L\\U+005CU+0050R','L\\U+0050R'],
    ['L\\U+005Cu+00g9R','L\\u+00g9R'],['L\\U+005C\\u+00e9R','L\\éR'],
    ['L\\\\U+005C\\U+005CU+00E9R','L\\U+005C\\U+00E9R'],
  ]){
    const [row]=open(source).getModelEntities();
    assert.equal(row.text,expected,source);
    assert.equal(row.richText.dxfEncodedUnicodeBackslash,undefined);
  }
});

test('a preceding native document retains its stored encoded interpretation',()=>{
  const saved=JSON.parse(open('L\\\\u+00e9R').serialize()),[entity]=saved.entities;
  entity.richText.source='L\\\\u+00e9\\U+005Cu+00e9R';
  entity.text='L\\é\\u+00e9R';
  const editor=createEditor(saved),[loaded]=editor.getModelEntities();
  assert.equal(loaded.richText.dxfUnicodeBackslash,true);
  assert.equal(loaded.richText.dxfEncodedUnicodeBackslash,undefined);
  assert.equal(textLayout(loaded,editor.state).lines.map(run=>run.text).join(''),entity.text);
  entity.richText.dxfEncodedUnicodeBackslash=false;
  assert.throws(()=>createEditor(saved),/invalid DXF encoded-Unicode-backslash metadata/i);
});
