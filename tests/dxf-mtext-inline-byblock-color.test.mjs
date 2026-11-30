import assert from 'node:assert/strict';
import test from 'node:test';
import {annotationPrimitives,createEditor,textLayout} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';

function open(source){
  const dxf=[[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'TABLES'],[0,'TABLE'],[2,'LAYER'],[70,2],
    [0,'LAYER'],[2,'CHILD'],[70,0],[62,4],[6,'CONTINUOUS'],
    [0,'LAYER'],[2,'PARENT'],[70,0],[62,3],[6,'CONTINUOUS'],[0,'ENDTAB'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'ENTITIES'],[0,'MTEXT'],[8,'CHILD'],[420,0xff00ff],[10,0],[20,0],[40,2.5],[41,100],[71,1],[1,source],
    [0,'ENDSEC'],[0,'EOF']].flat().join('\n')+'\n';
  const imported=importDXF(dxf);
  assert.equal(imported.report.unsupportedEntities,0);
  return createEditor(JSON.parse(imported.text));
}

const paint=(editor,row)=>textLayout(row,editor.state).lines.map(({text,color,colorSource})=>[text,color,colorSource]);
const plot=(editor,colorMode='color')=>buildPlotHTML([{title:'MTEXT ByBlock',text:editor.serialize()}],{options:{colorMode}}).previewSVG;
const hasFill=(svg,text,ink)=>assert.ok(svg.includes('fill="'+ink+'" stroke="none">'+text+'</text>'),text);
const ok=result=>assert.equal(result.ok,true,result.message);
const strokes=svg=>[...svg.matchAll(/<path [^>]* stroke="([^"]+)" stroke-width/g)].map(match=>match[1]);

test('standalone ByBlock is adaptive and restores scoped paint through groups and paragraphs',()=>{
  const raw='BASE{\\C0;BLOCK{\\C1;RED}AFTER\\PSECOND}TAIL';
  const editor=open(raw),[row]=editor.getModelEntities();
  const expected=[
    ['BASE',undefined,undefined],['BLOCK',undefined,'byblock'],['RED','#ff0000',undefined],
    ['AFTER',undefined,'byblock'],['SECOND',undefined,'byblock'],['TAIL',undefined,undefined],
  ];
  assert.deepEqual(paint(editor,row),expected);
  assert.ok(!textLayout(row,editor.state).warnings.includes('inline-color'));
  const svg=plot(editor);
  for(const text of ['BLOCK','AFTER','SECOND'])hasFill(svg,text,'#000000');
  hasFill(svg,'RED','#ff0000');
  hasFill(svg,'BASE','currentColor');
  hasFill(svg,'TAIL','currentColor');
  assert.ok(svg.includes('color="#ff00ff"'));
  const reopened=createEditor(JSON.parse(editor.serialize())),dxf=reopened.exportDXF();
  const exported=readDXF(dxf).records.find(item=>item.type==='MTEXT');
  assert.deepEqual(exported.groups.find(([code])=>code===1),[1,raw]);
  const received=createEditor(JSON.parse(importDXF(dxf).text)),[retained]=received.getModelEntities();
  assert.deepEqual(paint(received,retained),expected);
});

test('ByBlock text and decoration resolve insertion ink independently of child ink and layer',()=>{
  const raw='BASE{\\C0;\\LBLOCK\\l\\C256;\\OLAYER\\o}TAIL';
  const editor=open(raw),[row]=editor.getModelEntities();
  assert.deepEqual(annotationPrimitives(row,editor.state).decorationColorSources,['byblock','bylayer']);
  editor.select([row.id]);
  for(const token of ['BLOCK','ColorRun','0,0',''])ok(editor.execute(token));
  const [insert]=editor.getModelEntities();
  assert.equal(insert.type,'INSERT');
  editor.select([insert.id]);
  ok(editor.setSelectionProperties({layer:'PARENT',color:'#224466'}));

  const explicit=plot(editor);
  hasFill(explicit,'BLOCK','#224466');
  hasFill(explicit,'LAYER','#00ffff');
  hasFill(explicit,'BASE','currentColor');
  assert.ok(explicit.includes('color="#ff00ff"'));
  assert.deepEqual(strokes(explicit),['#224466','#00ffff']);
  const gray=plot(editor,'grayscale');
  hasFill(gray,'BLOCK','#3f3f3f');
  hasFill(gray,'LAYER','#c9c9c9');
  assert.deepEqual(strokes(gray),['#3f3f3f','#c9c9c9']);

  ok(editor.setSelectionProperties({color:'BYLAYER'}));
  hasFill(plot(editor),'BLOCK','#00ff00');
  ok(editor.undo());
  hasFill(plot(editor),'BLOCK','#224466');
  ok(editor.redo());
  hasFill(plot(editor),'BLOCK','#00ff00');

  const received=importDXF(editor.exportDXF());
  assert.ok(!received.report.warnings.some(row=>row.message.includes('ByBlock text uses adaptive ink')));
  const reimported=createEditor(JSON.parse(received.text));
  const [retained]=reimported.getModelEntities();
  assert.equal(retained.type,'INSERT');
  assert.equal(reimported.state.blocks[0].entities[0].richText.source,raw);
  hasFill(plot(reimported),'BLOCK','#00ff00');
});

test('explicit ByBlock can follow indexed overrides without changing the MTEXT source',()=>{
  const raw='\\C7;WHITE\\C0;BLOCK\\c255;RED\\C0;SECOND';
  const editor=open(raw),[row]=editor.getModelEntities();
  assert.equal(row.richText.source,raw);
  assert.deepEqual(paint(editor,row),[
    ['WHITE','#ffffff','aci-7'],['BLOCK',undefined,'byblock'],['RED','#ff0000',undefined],['SECOND',undefined,'byblock'],
  ]);
});
