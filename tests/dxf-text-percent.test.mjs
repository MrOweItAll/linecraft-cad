import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,textLayout} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';

function fixture(raw,width=0){
  return [[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'ENTITIES'],[0,'TEXT'],[5,'10'],[8,'0'],[10,0],[20,0],[40,2.5],[1,raw],
    [0,'MTEXT'],[5,'11'],[8,'0'],[10,50],[20,0],[40,2.5],...(width===null?[]:[[41,width]]),[71,1],[1,raw],
    [0,'ENDSEC'],[0,'EOF']].flat().join('\n')+'\n';
}

const load=raw=>createEditor(JSON.parse(importDXF(raw).text));
const rows=editor=>editor.getModelEntities();
const ok=result=>assert.equal(result.ok,true,result.message);

test('unbounded MTEXT measures its own literal percent glyphs without wrapping',()=>{
  for(const width of [0,null]){
    const raw='30%%%÷100%',editor=load(fixture(raw,width));
    const [plain,rich]=rows(editor);
    assert.equal(plain.text,'30%÷100%');
    assert.equal(rich.text,raw);
    assert.equal(rich.richText.source,raw);
    const layout=textLayout(rich,editor.state);
    assert.equal(new Set(layout.lines.map(run=>run.position.y)).size,1);
    assert.equal(layout.lines.map(run=>run.text).join(''),raw);
    assert.ok(rich.width>=layout.lines.reduce((width,run)=>width+run.width,0));
    const saved=createEditor(JSON.parse(editor.serialize()));
    const output=saved.exportDXF();
    const record=readDXF(output).records.find(record=>record.type==='MTEXT');
    assert.deepEqual(record.groups.find(([code])=>code===41),[41,'0']);
    assert.equal(rows(load(output))[1].unboundedWidth,true);
    ok(saved.setTextProperties(rich.id,{width:5}));
    const resized=rows(saved)[1];
    assert.equal(resized.unboundedWidth,undefined);
    assert.ok(new Set(textLayout(resized,saved.state).lines.map(run=>run.position.y)).size>1);
    ok(saved.undo());
    ok(saved.setTextProperties(rich.id,{height:5}));
    const taller=rows(saved)[1];
    assert.equal(taller.unboundedWidth,true);
    assert.equal(taller.width,rich.width*2);
    ok(saved.moveGrip(rich.id,1,{x:taller.position.x+5,y:taller.position.y}));
    assert.equal(rows(saved)[1].unboundedWidth,undefined);
    assert.equal(rows(saved)[1].width,5);
  }
});

test('unbounded paragraphs and plain content edits use the full measured width',()=>{
  const editor=load(fixture(String.raw`\pxi3,l0,r0,qr;A\Ptext under it`));
  const [,source]=rows(editor),layout=textLayout(source,editor.state);
  for(const run of layout.lines)assert.ok(run.position.x+run.width<=source.position.x+layout.width+1e-10);
  ok(editor.setTextProperties(source.id,{text:'Edited label with 100% visible'}));
  const edited=rows(editor)[1];
  assert.equal(edited.unboundedWidth,true);
  assert.equal(edited.richText,undefined);
  assert.equal(textLayout(edited,editor.state).lines.length,1);
  const record=readDXF(editor.exportDXF()).records.find(record=>record.type==='MTEXT');
  assert.deepEqual(record.groups.find(([code])=>code===41),[41,'0']);
});

test('percent handling preserves ordinary signs, control tokens, and rich source on exchange',()=>{
  for(const [raw,text,mtext] of [['50% complete','50% complete','50% complete'],
    ['%%C %%d %%P','Ø ° ±','Ø ° ±'],['%%%c%%%P','%c%P','%Ø%±'],['%%%%%d','%°','%%%°'],['%%%%%%','%%','%%%%%%']]){
    const editor=load(fixture(raw,150)),[plain,rich]=rows(editor);
    assert.equal(plain.text,text);
    assert.equal(rich.text,mtext);
    assert.equal(rich.width,150);
    editor.select([rich.id]);
    for(const token of ['MOVE','0,0','5,-3'])ok(editor.execute(token));
    const saved=createEditor(JSON.parse(editor.serialize()));
    assert.equal(rows(saved)[1].richText.source,raw);
    const dxf=saved.exportDXF();
    const record=readDXF(dxf).records.find(record=>record.type==='MTEXT');
    assert.deepEqual(record.groups.find(([code])=>code===1),[1,raw]);
    if(text==='%%'){
      const plainRecord=readDXF(dxf).records.find(record=>record.type==='TEXT');
      assert.deepEqual(plainRecord.groups.find(([code])=>code===1),[1,'%%%%%%']);
    }
    assert.deepEqual(rows(load(dxf)).map(entity=>entity.text),[text,mtext]);
  }
});
