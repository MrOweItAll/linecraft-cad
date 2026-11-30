import assert from 'node:assert/strict';
import test from 'node:test';
import {annotationPrimitives,createEditor,textLayout} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';

function open(source,layerIndex=4){
  const dxf=[[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'TABLES'],[0,'TABLE'],[2,'LAYER'],[70,1],
    [0,'LAYER'],[2,'COLOR'],[70,0],[62,layerIndex],[6,'CONTINUOUS'],[0,'ENDTAB'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'ENTITIES'],[0,'MTEXT'],[8,'COLOR'],[420,0xff00ff],[10,0],[20,0],[40,2.5],[41,100],[71,1],[1,source],
    [0,'ENDSEC'],[0,'EOF']].flat().join('\n')+'\n';
  const imported=importDXF(dxf);
  assert.equal(imported.report.unsupportedEntities,0);
  return createEditor(JSON.parse(imported.text));
}

const paint=(editor,row)=>textLayout(row,editor.state).lines.map(({text,color,colorSource})=>[text,color,colorSource]);
const plot=(editor,colorMode='color')=>buildPlotHTML([{title:'MTEXT ByLayer',text:editor.serialize()}],{options:{colorMode}}).previewSVG;
const hasFill=(svg,text,ink)=>assert.ok(svg.includes('fill="'+ink+'" stroke="none">'+text+'</text>'),text);
const ok=result=>assert.equal(result.ok,true,result.message);

test('MTEXT ByLayer resolves differently from entity ink and persists through nested groups and paragraphs',()=>{
  const raw='BASE{\\C256;LAYER{\\C1;RED}AFTER\\PSECOND}TAIL';
  const editor=open(raw),[row]=editor.getModelEntities();
  const expected=[
    ['BASE',undefined,undefined],['LAYER',undefined,'bylayer'],['RED','#ff0000',undefined],
    ['AFTER',undefined,'bylayer'],['SECOND',undefined,'bylayer'],['TAIL',undefined,undefined],
  ];
  assert.equal(row.color,'#ff00ff');
  assert.equal(row.richText.source,raw);
  assert.deepEqual(paint(editor,row),expected);
  assert.ok(!textLayout(row,editor.state).warnings.includes('inline-color'));
  const svg=plot(editor);
  for(const text of ['LAYER','AFTER','SECOND'])hasFill(svg,text,'#00ffff');
  hasFill(svg,'RED','#ff0000');
  hasFill(svg,'BASE','currentColor');
  hasFill(svg,'TAIL','currentColor');
  assert.ok(svg.includes('color="#ff00ff"'));

  const reopened=createEditor(JSON.parse(editor.serialize())),output=reopened.exportDXF();
  const record=readDXF(output).records.find(item=>item.type==='MTEXT');
  assert.deepEqual(record.groups.find(([code])=>code===1),[1,raw]);
  assert.deepEqual(record.groups.find(([code])=>code===420),[420,'16711935']);
  const exported=createEditor(JSON.parse(importDXF(output).text)),[read]=exported.getModelEntities();
  assert.deepEqual(paint(exported,read),expected);
  hasFill(plot(exported),'LAYER','#00ffff');
});

test('ByLayer decorations follow live layer edits and plot modes',()=>{
  const editor=open('\\c255;RED\\C256;\\L\\OLAYER\\o\\l'),[row]=editor.getModelEntities();
  assert.deepEqual(annotationPrimitives(row,editor.state).decorationColorSources,['bylayer','bylayer']);
  for(const [mode,ink] of [['color','#00ffff'],['grayscale','#c9c9c9'],['monochrome','#000000']]){
    const svg=plot(editor,mode);
    hasFill(svg,'LAYER',ink);
    assert.deepEqual([...svg.matchAll(/<path [^>]* stroke="([^"]+)" stroke-width/g)].map(match=>match[1]),[ink,ink]);
  }
  ok(editor.updateLayer('COLOR',{color:'#224466'}));
  hasFill(plot(editor),'LAYER','#224466');
  ok(editor.undo());
  hasFill(plot(editor),'LAYER','#00ffff');
  ok(editor.redo());
  hasFill(plot(editor),'LAYER','#224466');
});

test('ByLayer observes an adaptive ACI 7 layer and scoped explicit true white',()=>{
  const editor=open('\\C256;\\LLAYER\\l{\\c16777215;WHITE}LAYER',7);
  const svg=plot(editor);
  hasFill(svg,'LAYER','#000000');
  hasFill(svg,'WHITE','#ffffff');
  assert.ok(svg.includes('stroke="#000000" stroke-width='));
});
