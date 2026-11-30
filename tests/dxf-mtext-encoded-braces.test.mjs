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

const layout=(editor,annotation)=>textLayout(annotation,editor.state).lines.map(({text,height,width})=>({text,height,width}));

test('encoded braces follow literal and grouping controls for one through six raw backslashes',()=>{
  for(let count=1;count<=6;count++){
    const controlSlashes='\\'.repeat(count-1);
    const control=open('L'+controlSlashes+'{\\H1.5x;X'+controlSlashes+'}R');
    for(const [left,right] of [['U+007B','U+007D'],['u+007b','u+007d']]){
      const slashes='\\'.repeat(count);
      const source='L'+slashes+left+'\\H1.5x;X'+slashes+right+'R';
      const editor=open(source),[row]=editor.getModelEntities();
      assert.equal(row.text,control.getModelEntities()[0].text,source);
      assert.deepEqual(layout(editor,row),layout(control,control.getModelEntities()[0]));
      assert.equal(row.richText.source,source);
      assert.equal(row.richText.dxfEncodedBraces,true);
      const reopened=createEditor(JSON.parse(editor.serialize()));
      const result=reopened.setTextProperties(row.id,{richText:{...row.richText}});
      assert.equal(result.ok,true,result.message);
      const output=reopened.exportDXF();
      assert.deepEqual(readDXF(output).records.find(e=>e.type==='MTEXT').groups.find(([code])=>code===1),[1,source]);
      assert.deepEqual(JSON.parse(importDXF(output).text).entities[0].richText,row.richText);
    }
  }
});

test('encoded groups compose with raw braces, while unbalanced groups report an entity omission',()=>{
  for(const [source,expected] of [
    ['L\\U+007B\\H1.5x;X}R','LXR'],
    ['L{\\H1.5x;X\\U+007DR','LXR'],
    ['L\\U+007B\\H1.5x;X\\u+007b\\H1.2x;Y\\u+007dZ\\U+007DR','LXYZR'],
    ['L\\U+007B\\u+007dR','LR'],
  ]){
    assert.equal(open(source).getModelEntities()[0].text,expected,source);
  }
  for(const source of ['L\\U+007B\\H1.5x;XR','L\\U+007DR']){
    const result=importDXF(input(source));
    assert.deepEqual(result.report.unsupportedByType,{MTEXT:1});
    assert.ok(result.report.warnings.some(row=>/unbalanced rich text group/i.test(row.message)));
    assert.deepEqual(JSON.parse(result.text).entities.map(row=>row.type),['LINE']);
  }
});

test('older native files keep their literal Unicode brace interpretation',()=>{
  const native=JSON.parse(open('LR').serialize()),[row]=native.entities;
  row.richText.source='L\\U+007BX\\U+007DR';
  row.text='L{X}R';
  const editor=createEditor(native),[loaded]=editor.getModelEntities();
  assert.equal(loaded.richText.dxfEncodedBraces,undefined);
  assert.equal(layout(editor,loaded).map(line=>line.text).join(''),row.text);
  row.richText.dxfEncodedBraces=false;
  assert.throws(()=>createEditor(native),/invalid DXF encoded-braces metadata/i);
});
