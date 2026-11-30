import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,textLayout} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';

function input(text,types=['TEXT','MTEXT']){
  return [[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[0,'ENDSEC'],[0,'SECTION'],[2,'ENTITIES'],
    ...types.flatMap(type=>[[0,type],[10,0],[20,0],[40,2.5],...(type==='MTEXT'?[[41,150],[71,1]]:[]),[1,text]]),
    [0,'ENDSEC'],[0,'EOF']].flat().join('\n')+'\n';
}
const load=(text,types)=>createEditor(JSON.parse(importDXF(input(text,types)).text));
const rows=editor=>editor.getModelEntities();
const ok=result=>assert.equal(result.ok,true,result.message);

test('DXF percent transport joins recognized controls before TEXT and MTEXT apply their own rules',()=>{
  for(const [source,plain,rich] of [
    [String.raw`\U+0025\U+0025\U+0025c`,'%c','%Ø'],
    [String.raw`\U+0025%c`,'Ø','Ø'],[String.raw`%\U+0025D`,'°','°'],
    [String.raw`%%\U+0025P`,'%P','%±'],[String.raw`\u+0025%d`,'°','°'],
    [String.raw`%%\U+0063`,'Ø','Ø'],[String.raw`\U+0025%065`,'A','%%065'],
    ['%%%c','%c','%Ø'],['50% complete','50% complete','50% complete'],
  ]){
    const editor=load(source);
    assert.deepEqual(rows(editor).map(entity=>entity.text),[plain,rich],source);
    const richText=rows(editor)[1].richText;
    assert.equal(richText.source,source);
    const reopened=createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(rows(reopened),rows(editor));
    const exchanged=reopened.exportDXF();
    const record=readDXF(exchanged).records.find(entity=>entity.type==='MTEXT');
    assert.deepEqual(record.groups.find(([code])=>code===1),[1,source]);
    assert.deepEqual(JSON.parse(importDXF(exchanged).text).entities.map(entity=>entity.text),[plain,rich]);
  }
});

test('formatting separators and literal backslashes keep their native MTEXT meaning',()=>{
  for(const [source,expected] of [
    [String.raw`\U+0025{}%c`,'%%c'],[String.raw`\U+0025{}\U+0025{}c`,'%%c'],
    [String.raw`\\U+0025%c`,'\\Ø'],[String.raw`\\\U+0025%c`,'\\Ø'],
    [String.raw`\\{}U+0025%%d`,String.raw`\U+0025°`],
  ]){
    const editor=load(source,['MTEXT']);
    const [rich]=rows(editor);
    assert.equal(rich.text,expected,source);
    assert.equal(textLayout(rich,editor.state).lines.map(run=>run.text).join(''),expected);
    assert.equal(rich.richText.source,source);
    ok(editor.setTextProperties(rich.id,{richText:{...rich.richText}}));
    assert.equal(rows(editor)[0].text,expected);
    assert.equal(rows(createEditor(JSON.parse(editor.serialize())))[0].text,expected);
  }
});

test('legacy native rich source keeps its prior interpretation without DXF metadata',()=>{
  const editor=load('placeholder',['MTEXT']);
  const saved=JSON.parse(editor.serialize()),[entity]=saved.entities;
  entity.richText.source=String.raw`\U+0025\U+0025\U+0025c`;
  entity.text='%%%c';
  const legacy=createEditor(saved),[rich]=rows(legacy);
  assert.equal(rich.text,'%%%c');
  assert.equal(rich.richText.dxfPercentControls,undefined);
  assert.equal(textLayout(rich,legacy.state).lines.map(run=>run.text).join(''),'%%%c');
  entity.text='invalid summary';
  assert.throws(()=>createEditor(saved),/rich text source and editable plain text do not agree/i);
});
