import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,textLayout} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';

function fixture(raw,{font='Arial.ttf',alignment=0}={}){
  return [
    [0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'TABLES'],[0,'TABLE'],[2,'STYLE'],[70,1],
    [0,'STYLE'],[2,'Source'],[3,font],[40,0],[41,1],[42,2.5],[0,'ENDTAB'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'ENTITIES'],
    [0,'TEXT'],[7,'Source'],[10,20],[20,0],[11,20],[21,0],[72,alignment],[40,2.5],[1,raw],
    [0,'MTEXT'],[7,'Source'],[10,30],[20,0],[40,2.5],[41,150],[71,1],[1,raw],
    [0,'ENDSEC'],[0,'EOF'],
  ].flat().join('\n')+'\n';
}

function drawing(raw,options){
  const imported=importDXF(fixture(raw,options));
  assert.equal(imported.report.unsupportedEntities,0);
  return createEditor(JSON.parse(imported.text));
}

test('Arial decimal codes 128–159 retain each Unicode scalar without visible width',()=>{
  const reference=drawing('LR');
  const plain=textLayout(reference.getModelEntities()[0],reference.state);
  for(let code=128;code<=159;code++){
    const raw='L%%'+code+'R',semantic='L'+String.fromCodePoint(code)+'R';
    const editor=drawing(raw),[text,rich]=editor.getModelEntities();
    assert.equal(text.text,semantic);
    assert.deepEqual(textLayout(text,editor.state),plain);
    assert.equal(rich.text,raw);
    assert.equal(rich.richText.source,raw);
    const exported=editor.exportDXF();
    const record=readDXF(exported).records.find(row=>row.type==='TEXT');
    assert.deepEqual(record.groups.find(([group])=>group===1),[1,semantic]);
    assert.equal(JSON.parse(importDXF(exported).text).entities[0].text,semantic);
  }
});

test('centered and right-aligned Arial TEXT use visible width for the imported anchor',()=>{
  for(const alignment of [1,2]){
    const reference=drawing('LR',{alignment});
    const editor=drawing('L\\U+0080R',{alignment});
    const [text]=editor.getModelEntities(),[control]=reference.getModelEntities();
    assert.deepEqual(text.position,control.position);
    assert.equal(text.text,'L\u0080R');
  }
});

test('saved text retains invisible characters while the SVG uses the visible string',()=>{
  const editor=drawing('L%%128R');
  const reopened=createEditor(JSON.parse(editor.serialize()));
  assert.equal(reopened.getModelEntities()[0].text,'L\u0080R');
  const preview=buildPlotHTML([{title:'TEXT controls',text:reopened.serialize()}]).previewSVG;
  assert.match(preview,/>LR<\/text>/);
  assert.doesNotMatch(preview,/\u0080/u);
  const blank=drawing('%%128'),[text]=blank.getModelEntities();
  assert.equal(text.text,'\u0080');
  assert.equal(textLayout(text,blank.state).width,0);
});

test('other font families keep their current glyph measurement policy',()=>{
  const editor=drawing('L%%128R',{font:'Consolas.ttf'}),[text]=editor.getModelEntities();
  assert.equal(textLayout(text,editor.state).lines[0].text,'L\u0080R');
  assert.ok(textLayout(text,editor.state).width>0);
});
