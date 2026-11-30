import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,textLayout} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';

function fixture(raw){
  return [[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[0,'ENDSEC'],[0,'SECTION'],[2,'ENTITIES'],
    [0,'TEXT'],[10,0],[20,0],[40,2.5],[1,raw],[0,'MTEXT'],[10,50],[20,0],[40,2.5],[41,150],[71,1],[1,raw],
    [0,'LINE'],[10,-22],[20,-12],[11,-17],[21,-9],[0,'ENDSEC'],[0,'EOF']].flat().join('\n')+'\n';
}

function load(raw){
  return createEditor(JSON.parse(importDXF(fixture(raw)).text));
}

test('DXF TEXT joins raw and directly escaped decimal operands before drawing a glyph',()=>{
  for(const [raw,plain,rich] of [
    ['L%%\\U+003065R','LAR','L%%065R'],['L%%0\\U+00365R','LAR','L%%065R'],
    ['L%%06\\U+0035R','LAR','L%%065R'],['L%%\\U+0030\\U+0036\\U+0035R','LAR','L%%065R'],
    ['L\\U+0025%\\U+0030\\U+00365R','LAR','L%%065R'],['L%%\\U+0036\\U+0035R','LAR','L%%65R'],
    ['L%%\\U+0033\\U+0037R','L%R','L%%37R'],['L%%\\U+0031\\U+0032\\U+0038R','L\u0080R','L%%128R'],
  ]){
    const editor=load(raw),[text,mtext]=editor.getModelEntities();
    assert.equal(text.text,plain,raw);
    assert.equal(mtext.text,rich,raw);
    assert.equal(mtext.richText.source,raw);
    if(plain.includes('\u0080'))assert.equal(textLayout(text,editor.state).lines[0].text,'LR');
    const reopened=createEditor(JSON.parse(editor.serialize()));
    const exported=reopened.exportDXF(),record=readDXF(exported).records.find(row=>row.type==='MTEXT');
    assert.deepEqual(record.groups.find(([code])=>code===1),[1,raw]);
    assert.deepEqual(JSON.parse(importDXF(exported).text).entities.map(entity=>entity.text),[plain,rich,undefined]);
  }
});

test('three-digit length and literal percent precedence survive Unicode transport',()=>{
  for(const [raw,expected] of [
    ['L%%\\U+0030\\U+0036\\U+0035\\U+0034R','LA4R'],
    ['L%%%\\U+0030\\U+0036\\U+0035R','L%065R'],
    ['L\\U+0030\\U+0036\\U+0035R','L065R'],
    ['L%%\\u+0030\\u+0036\\u+0035R','LAR'],
    ['L%%\\\\U+003065R','L\\065R'],
  ]){
    assert.equal(load(raw).getModelEntities()[0].text,expected,raw);
  }
});

test('escaped ASCII control values trigger the existing per-TEXT warning',()=>{
  for(const raw of ['L%%\\U+0030\\U+0030\\U+0037R','L%%\\U+0030{}\\U+0036\\U+0035R']){
    const imported=importDXF(fixture(raw));
    assert.deepEqual(imported.report.unsupportedByType,{TEXT:1});
    assert.ok(imported.report.warnings.some(item=>/nonprintable ASCII/i.test(item.message)));
    assert.deepEqual(JSON.parse(imported.text).entities.map(entity=>entity.type),['MTEXT','LINE']);
  }
});
