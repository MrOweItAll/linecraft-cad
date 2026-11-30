import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,textLayout} from '../core.mjs';
import {decodeCADText,importDXF,readDXF} from '../dwg-import.mjs';

function fixture(raw){
  return [[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[0,'ENDSEC'],[0,'SECTION'],[2,'ENTITIES'],
    [0,'TEXT'],[10,0],[20,0],[40,2.5],[1,raw],[0,'MTEXT'],[10,50],[20,0],[40,2.5],[41,150],[71,1],[1,raw],
    [0,'LINE'],[10,-22],[20,-12],[11,-17],[21,-9],[0,'ENDSEC'],[0,'EOF']].flat().join('\n')+'\n';
}
const entities=report=>JSON.parse(report.text).entities;

test('ordinary TEXT consumes unknown or terminal percent prefixes while MTEXT retains them',()=>{
  for(const [source,text,mtext] of [
    ['L%%qR','LqR','L%%qR'], ['L%%!R','L!R','L%%!R'],['L%% R','L R','L%% R'],
    ['Label%%','Label','Label%%'],[String.raw`L\U+0025\U+0025\U+00F7R`,'L÷R','L%%÷R'],
    ['L%%%%R','L%%R','L%%%%R'],['L%%%%%R','L%R','L%%%%%R'],['L%%%%%%R','L%%R','L%%%%%%R'],
    ['L%%q%%%R','Lq%R','L%%q%%%R'],['%%c %%d %%p','Ø ° ±','Ø ° ±'],
  ]){
    const imported=importDXF(fixture(source));
    assert.equal(imported.report.unsupportedEntities,0,source);
    const [plain,rich]=entities(imported);
    assert.equal(plain.text,text,source);
    assert.equal(rich.text,mtext,source);
    assert.equal(rich.richText.source,source);
    const reopened=createEditor(JSON.parse(imported.text));
    assert.deepEqual(entities(importDXF(reopened.exportDXF())).slice(0,2).map(row=>row.text),[text,mtext]);
  }
  assert.equal(decodeCADText('L%%qR').text,'L%%qR');
});

test('printable short numeric TEXT controls agree with their padded three-digit forms',()=>{
  for(const [source,expected] of [['L%%65R','LAR'],['L%%37R','L%R'],['L%%32R','L R'],['L%%65','LA'],['L%%065R','LAR']]){
    const imported=importDXF(fixture(source));
    const [text,mtext]=entities(imported);
    assert.equal(text.text,expected,source);
    assert.equal(mtext.text,source);
  }
});

test('invisible prefixes and nonprintable decimal glyphs are reported for the affected TEXT alone',()=>{
  for(const [source,reason] of [['%%',/Empty imported text/i],['L%%7R',/nonprintable/i],['L%%012R',/nonprintable/i]]){
    const imported=importDXF(fixture(source));
    assert.deepEqual(imported.report.unsupportedByType,{TEXT:1});
    assert.ok(imported.report.warnings.some(warning=>reason.test(warning.message)));
    assert.deepEqual(entities(imported).map(row=>row.type),['MTEXT','LINE']);
  }
});

test('already stored Linecraft TEXT preserves intentional literal unknown pairs on export',()=>{
  const old=JSON.parse(importDXF(fixture('LqR')).text);
  const [plain]=old.entities;
  plain.text='L%%qR';
  const editor=createEditor(old),[text]=editor.getModelEntities();
  assert.equal(textLayout(text,editor.state).lines[0].text,'L%%qR');
  const exported=editor.exportDXF();
  const record=readDXF(exported).records.find(row=>row.type==='TEXT');
  assert.deepEqual(record.groups.find(([code])=>code===1),[1,'L%%%%%%qR']);
  assert.equal(entities(importDXF(exported))[0].text,'L%%qR');
});
