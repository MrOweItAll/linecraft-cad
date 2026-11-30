import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,textLayout} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';

function fixture(source,leading){
  return [[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'ENTITIES'],[0,'MTEXT'],[10,0],[20,0],[40,2.5],[41,0],[71,1],
    ...(leading===undefined?[]:[[3,leading]]),[1,source],[0,'ENDSEC'],[0,'EOF']].flat().join('\n')+'\n';
}

function open(source,leading){
  const imported=importDXF(fixture(source,leading));
  assert.equal(imported.report.unsupportedEntities,0);
  return createEditor(JSON.parse(imported.text));
}

test('new DXF MTEXT renders lowercase Unicode and retains source across editing and exchange',()=>{
  for(const [source,expected] of [
    ['L\\u+00e9R','LéR'],['L\\u+00E9;R','Lé;R'],['L\\U+00E9\\u+0030\\u+00b0R','Lé0°R'],
    ['L%%\\u+0030\\u+0036\\u+0035R','L%%065R'],['L{\\H1.5x;\\u+00e9}R','LéR'],
  ]){
    const editor=open(source),[entity]=editor.getModelEntities();
    assert.equal(entity.text,expected,source);
    assert.equal(entity.richText.source,source);
    assert.equal(entity.richText.dxfLowercaseUnicode,true);
    const layout=textLayout(entity,editor.state);
    assert.equal(layout.lines.map(line=>line.text).join(''),expected);
    const reopened=createEditor(JSON.parse(editor.serialize()));
    const output=reopened.exportDXF();
    const record=readDXF(output).records.find(row=>row.type==='MTEXT');
    assert.deepEqual(record.groups.find(([code])=>code===1),[1,source]);
    assert.deepEqual(JSON.parse(importDXF(output).text).entities[0].richText,entity.richText);
    const result=reopened.setTextProperties(entity.id,{richText:{...entity.richText,source:'L\\u+0030R'}});
    assert.equal(result.ok,true,result.message);
    assert.equal(reopened.getModelEntities()[0].text,'L0R');
    assert.equal(reopened.undo().ok,true);
    assert.deepEqual(reopened.getModelEntities()[0],entity);
  }
});

test('DXF lowercase escapes respect group-code joins and preserve malformed sequences literally',()=>{
  const joined=open('e9R','L\\u+00').getModelEntities()[0];
  assert.equal(joined.text,'LéR');
  assert.equal(joined.richText.source,'L\\u+00e9R');
  for(const source of ['L\\u+00g9R','L\\u+00eR']){
    const [entity]=open(source).getModelEntities();
    assert.equal(entity.text,source);
    assert.equal(entity.richText.source,source);
  }
  const [literal]=open('L\\\\u+00g9R').getModelEntities();
  assert.equal(literal.text,'L\\u+00g9R');
  assert.equal(literal.richText.dxfLowercaseUnicode,undefined);
});

test('legacy rich documents retain their stored lowercase-control interpretation',()=>{
  const initial=open('text');
  const saved=JSON.parse(initial.serialize()),[entity]=saved.entities;
  entity.richText.source='L\\u+00e9;R';
  entity.text='LR';
  const legacy=createEditor(saved),[loaded]=legacy.getModelEntities();
  assert.equal(loaded.richText.dxfLowercaseUnicode,undefined);
  assert.equal(loaded.text,'LR');
  assert.equal(textLayout(loaded,legacy.state).lines.map(row=>row.text).join(''),'LR');
  entity.richText.dxfLowercaseUnicode=false;
  assert.throws(()=>createEditor(saved),/invalid dxf lowercase-unicode metadata/i);
});
