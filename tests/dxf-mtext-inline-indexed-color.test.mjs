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

const colors=(editor,row)=>textLayout(row,editor.state).lines.map(({text,color,colorSource})=>
  colorSource?[text,color,colorSource]:color?[text,color]:[text]);

test('named ACI colors scope, carry across paragraphs and retain the exact MTEXT source',()=>{
  const source='BASE{\\C1;RED{\\C7;ADAPTIVE}AFTER}TAIL\\C2;YELLOW\\C3;GREEN\\C4;CYAN\\C5;BLUE\\C6;MAGENTA\\PSECOND';
  const editor=open(source),[row]=editor.getModelEntities();
  const expected=[
    ['BASE'],['RED','#ff0000'],['ADAPTIVE','#ffffff','aci-7'],['AFTER','#ff0000'],['TAIL'],
    ['YELLOW','#ffff00'],['GREEN','#00ff00'],['CYAN','#00ffff'],['BLUE','#0000ff'],
    ['MAGENTA','#ff00ff'],['SECOND','#ff00ff'],
  ];
  assert.equal(row.richText.source,source);
  assert.deepEqual(colors(editor,row),expected);
  assert.ok(!textLayout(row,editor.state).warnings.includes('inline-color'));
  const reopened=createEditor(JSON.parse(editor.serialize())),output=reopened.exportDXF();
  assert.deepEqual(readDXF(output).records.find(item=>item.type==='MTEXT').groups.find(([code])=>code===1),[1,source]);
  const received=createEditor(JSON.parse(importDXF(output).text)),[reimported]=received.getModelEntities();
  assert.deepEqual(colors(received,reimported),expected);
});

test('ACI 7 text and decorations plot black while explicit true white stays literal',()=>{
  const editor=open('\\C7;\\LADAPTIVE\\l\\c16777215;\\OWHITE\\o\\C1;\\LRED\\l'),[row]=editor.getModelEntities();
  const primitive=annotationPrimitives(row,editor.state);
  assert.deepEqual(primitive.decorationColors,['#ffffff','#ffffff','#ff0000']);
  assert.deepEqual(primitive.decorationColorSources,['aci-7',undefined,undefined]);
  for(const [colorMode,white,red] of [['color','#ffffff','#ff0000'],['grayscale','#ffffff','#363636'],['monochrome','#000000','#000000']]){
    const svg=buildPlotHTML([{title:'MTEXT ACI',text:editor.serialize()}],{options:{colorMode}}).previewSVG;
    assert.ok(svg.includes('fill="#000000" stroke="none">ADAPTIVE</text>'),colorMode);
    assert.ok(svg.includes('fill="'+white+'" stroke="none">WHITE</text>'),colorMode);
    assert.ok(svg.includes('fill="'+red+'" stroke="none">RED</text>'),colorMode);
    const strokes=[...svg.matchAll(/<path [^>]* stroke="([^"]+)" stroke-width/g)].map(match=>match[1]);
    assert.deepEqual(strokes,['#000000',white,red],colorMode);
  }
});

test('extended and invalid ACI stay diagnostic alongside ByBlock and ByLayer resets',()=>{
  const raw='\\C7;ADAPTIVE\\C17;EXTENDED\\C0;BLOCK\\C256;LAYER\\C999;RANGE\\C-1;NEGATIVE';
  const editor=open(raw),[row]=editor.getModelEntities();
  assert.deepEqual(colors(editor,row),[['ADAPTIVE','#ffffff','aci-7'],['EXTENDED'],['BLOCK',undefined,'byblock'],['LAYER',undefined,'bylayer'],['RANGE'],['NEGATIVE']]);
  assert.equal(row.richText.source,raw);
  assert.ok(textLayout(row,editor.state).warnings.includes('inline-color'));
});
