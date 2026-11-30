import assert from 'node:assert/strict';
import test from 'node:test';
import {annotationPrimitives,createEditor,textLayout} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';

function open(source){
  const dxf=[[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'ENTITIES'],[0,'MTEXT'],[420,0x008899],[10,0],[20,0],[40,2.5],[41,100],[71,1],[1,source],
    [0,'ENDSEC'],[0,'EOF']].flat().join('\n')+'\n';
  const imported=importDXF(dxf);
  assert.equal(imported.report.unsupportedEntities,0);
  return createEditor(JSON.parse(imported.text));
}

const colors=(editor,row)=>textLayout(row,editor.state).lines.map(({text,color})=>[text,color]);

test('explicit MTEXT true colors preserve byte order, scopes, paragraph carryover and original source',()=>{
  const source='BASE{\\c255;RED{\\c16711680;BLUE}AFTER}END\\c1122867;CUSTOM\\c0;BLACK\\c16777215;WHITE\\PSECOND';
  const editor=open(source),[row]=editor.getModelEntities();
  assert.equal(row.richText.source,source);
  assert.deepEqual(colors(editor,row),[
    ['BASE',undefined],['RED','#ff0000'],['BLUE','#0000ff'],['AFTER','#ff0000'],['END',undefined],
    ['CUSTOM','#332211'],['BLACK','#000000'],['WHITE','#ffffff'],['SECOND','#ffffff'],
  ]);
  assert.ok(!textLayout(row,editor.state).warnings.includes('inline-color'));
  const reopened=createEditor(JSON.parse(editor.serialize()));
  const adjusted=reopened.setTextProperties(row.id,{richText:{...row.richText}});
  assert.equal(adjusted.ok,true,adjusted.message);
  const output=reopened.exportDXF();
  assert.deepEqual(readDXF(output).records.find(item=>item.type==='MTEXT').groups.find(([code])=>code===1),[1,source]);
  const received=createEditor(JSON.parse(importDXF(output).text)),[reimported]=received.getModelEntities();
  assert.deepEqual(colors(received,reimported),colors(editor,row));
});

test('text and decoration color follow color, grayscale and monochrome plot modes',()=>{
  const editor=open('BASE{\\c255;\\LRED\\l}TAIL'),[row]=editor.getModelEntities();
  assert.deepEqual(annotationPrimitives(row,editor.state).decorationColors,['#ff0000']);
  for(const [colorMode,ink] of [['color','#ff0000'],['grayscale','#363636'],['monochrome','#000000']]){
    const svg=buildPlotHTML([{title:'MTEXT color',text:editor.serialize()}],{options:{colorMode}}).previewSVG;
    assert.ok(svg.includes('fill="'+ink+'" stroke="none">RED</text>'),colorMode);
    assert.ok(svg.includes('stroke="'+ink+'"'),colorMode);
    assert.ok(svg.includes('fill="currentColor" stroke="none">BASE</text>'),colorMode);
  }
});

test('extended indexed or invalid color references retain their original rich text and diagnostic',()=>{
  const raw='\\C17;INDEX\\c16777216;RANGE';
  const editor=open(raw),[row]=editor.getModelEntities();
  assert.deepEqual(colors(editor,row),[['INDEX',undefined],['RANGE',undefined]]);
  assert.equal(row.richText.source,raw);
  assert.ok(textLayout(row,editor.state).warnings.includes('inline-color'));
});
