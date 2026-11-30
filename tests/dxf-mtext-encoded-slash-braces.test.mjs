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
  const imported=importDXF(input(source));
  assert.equal(imported.report.unsupportedEntities,0);
  return createEditor(JSON.parse(imported.text));
}

const layout=(editor,row)=>textLayout(row,editor.state).lines.map(({text,width,height})=>({text,width,height}));

test('encoded backslash runs before encoded braces follow literal and grouping controls',()=>{
  for(let count=1;count<=6;count++){
    const raw='\\'.repeat(count);
    const control=open('L'+raw+'{\\H1.5x;X'+raw+'}R');
    for(const [slash,left,right] of [['\\U+005C','\\U+007B','\\U+007D'],['\\u+005c','\\u+007b','\\u+007d']]){
      const prefix=slash.repeat(count);
      const source='L'+prefix+left+'\\H1.5x;X'+prefix+right+'R';
      const editor=open(source),[row]=editor.getModelEntities();
      assert.equal(row.text,control.getModelEntities()[0].text,source);
      assert.deepEqual(layout(editor,row),layout(control,control.getModelEntities()[0]));
      assert.equal(row.richText.source,source);
      assert.equal(row.richText.dxfEncodedSlashBraces,true);
      const reopened=createEditor(JSON.parse(editor.serialize()));
      const updated=reopened.setTextProperties(row.id,{richText:{...row.richText}});
      assert.equal(updated.ok,true,updated.message);
      const output=reopened.exportDXF();
      assert.deepEqual(readDXF(output).records.find(e=>e.type==='MTEXT').groups.find(([code])=>code===1),[1,source]);
      assert.deepEqual(JSON.parse(importDXF(output).text).entities[0].richText,row.richText);
    }
  }
});

test('literal braces stand alone, and separated encodings retain their distinct behavior',()=>{
  const literal=open('L\\U+005C\\U+007BX').getModelEntities()[0];
  assert.equal(literal.text,'L{X');
  const unbalanced=importDXF(input('L\\U+005C\\U+005C\\U+007BXR'));
  assert.deepEqual(unbalanced.report.unsupportedByType,{MTEXT:1});
  assert.ok(unbalanced.report.warnings.some(row=>/unbalanced rich text group/i.test(row.message)));
  for(const [source,expected] of [
    ['L\\U+005C{}\\U+007BX\\U+005C{}\\U+007DR','L\\X\\R'],
  ]){
    const [row]=open(source).getModelEntities();
    assert.equal(row.text,expected);
    assert.equal(row.richText.dxfEncodedSlashBraces,undefined);
  }
});

test('older native files retain their previous interpretation for encoded slashes before braces',()=>{
  const saved=JSON.parse(open('L\\U+007BX\\U+007DR').serialize()),[original]=saved.entities;
  original.richText.source='L\\U+007BX\\U+007D\\U+005C\\U+007BY\\U+005C\\U+007DR';
  original.text='LX\\{Y\\}R';
  const editor=createEditor(saved),[row]=editor.getModelEntities();
  assert.equal(row.richText.dxfEncodedBraces,true);
  assert.equal(row.richText.dxfEncodedSlashBraces,undefined);
  assert.equal(layout(editor,row).map(run=>run.text).join(''),original.text);
  original.richText.dxfEncodedSlashBraces=false;
  assert.throws(()=>createEditor(saved),/invalid DXF encoded-slash brace metadata/i);
});
