import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,expandedInsertEntities,scaleEntity,textLayout} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';

const rich='BASE{\\C0;\\H3.00;\\LABS\\l}{\\C0;\\H2x;REL}LIT\\\\H2.50;';
const record=(type,...pairs)=>[[0,type],...pairs];
const field=(row,code)=>row.groups.find(([tag])=>tag===code)?.[1];
function source(factors=[[2,2,2],[.5,.5,.5]]){
  const drawing=[
    ...record('SECTION',[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[9,'$INSUNITS'],[70,1]),...record('ENDSEC'),
    ...record('SECTION',[2,'TABLES']),...record('TABLE',[2,'LAYER'],[70,2]),
    ...record('LAYER',[2,'Child'],[70,0],[62,4],[6,'CONTINUOUS']),
    ...record('LAYER',[2,'Parent'],[70,0],[62,3],[6,'CONTINUOUS']),...record('ENDTAB'),...record('ENDSEC'),
    ...record('SECTION',[2,'BLOCKS']),...record('BLOCK',[2,'ScaledText'],[330,'B0'],[70,0],[10,10],[20,20]),
    ...record('MTEXT',[330,'B0'],[8,'Child'],[420,0xff00ff],[10,12],[20,23],[40,2.5],[41,100],[71,1],[1,rich]),
    ...record('ENDBLK'),...record('ENDSEC'),...record('SECTION',[2,'ENTITIES']),
    ...factors.flatMap(([x,y,z],i)=>record('INSERT',[2,'ScaledText'],[8,'Parent'],[10,30],[20,i*30],
      [41,x],[42,y],[43,z],[50,i*90],...(i===0?[[420,0x224466]]:[]))),
    ...record('LINE',[10,-12],[20,-10],[11,-7],[21,-8]),...record('ENDSEC'),...record('EOF'),
  ];
  return drawing.flat().join('\n')+'\n';
}
const open=result=>createEditor(JSON.parse(result.text));
const ok=result=>assert.equal(result.ok,true,result.message);
const paints=(row,document)=>textLayout(row,document).lines.map(({text,height})=>[text,height]);

test('positive uniform scales retain one exact MTEXT definition and scale absolute and relative runs once',()=>{
  const imported=importDXF(source()),editor=open(imported);
  assert.equal(imported.report.unsupportedEntities,0);
  assert.ok(!imported.report.warnings.some(row=>row.message.includes('Ordinary blocks are expanded')));
  assert.equal(editor.state.blocks.length,1);
  const [definition]=editor.state.blocks;
  assert.equal(definition.entities[0].richText.source,rich);
  const refs=editor.getModelEntities().filter(row=>row.type==='INSERT');
  assert.deepEqual(refs.map(row=>row.scale),[2,.5]);
  for(const [index,position] of [[0,{x:34,y:6}],[1,{x:28.5,y:31}]]){
    const [child]=expandedInsertEntities(refs[index],editor.state),factor=refs[index].scale;
    assert.equal(child.width,100*factor);
    assert.deepEqual(child.position,position);
    assert.deepEqual(paints(child,editor.state),[
      ['BASE',2.5*factor],['ABS',3*factor],['REL',5*factor],['LIT\\H2.50;',2.5*factor],
    ]);
  }
  const [first]=refs;
  editor.select([first.id]);
  for(const token of ['SCALE','0,0','1.5'])ok(editor.execute(token));
  const final=editor.getModelEntities().filter(row=>row.type==='INSERT');
  assert.deepEqual(final.map(row=>row.scale),[3,.5]);
  ok(editor.undo());
  assert.deepEqual(editor.getModelEntities().filter(row=>row.type==='INSERT'),refs);
  ok(editor.redo());
  assert.deepEqual(editor.getModelEntities().filter(row=>row.type==='INSERT'),final);
  assert.deepEqual(editor.state.blocks,[definition]);
  const reopened=createEditor(JSON.parse(editor.serialize())),exported=reopened.exportDXF();
  const wire=readDXF(exported).records;
  assert.equal(field(wire.find(row=>row.type==='MTEXT'),1),rich);
  const received=open(importDXF(exported));
  assert.equal(received.state.blocks[0].entities[0].richText.source,rich);
  assert.deepEqual(received.getModelEntities().filter(row=>row.type==='INSERT').map(row=>row.scale),[3,.5]);
  const svg=buildPlotHTML([{title:'Scaled ByBlock',text:received.serialize()}],{options:{colorMode:'color'}}).previewSVG;
  for(const color of ['#224466','#00ff00']){
    assert.ok(svg.includes('fill="'+color+'" stroke="none">ABS</text>'));
    assert.ok(svg.includes('fill="'+color+'" stroke="none">REL</text>'));
  }
});

test('native scaling updates an active height after an odd slash run and keeps literal heights under even runs',()=>{
  const raw='\\\\H2.50;{\\\\\\H3.00;ABS}{\\H2x;REL}';
  const plain='\\H2.50;\\ABSREL';
  const editor=createEditor({entities:[{type:'MTEXT',id:'m1',layer:'0',position:{x:0,y:0},text:plain,
    height:2.5,width:100,rotation:0,style:'Standard',
    richText:{version:1,source:raw,attachment:1,lineSpacingStyle:1,lineSpacingFactor:1}}]});
  const [before]=editor.getModelEntities();
  const after=scaleEntity(before,{x:0,y:0},2,editor.state);
  assert.equal(after.text,plain);
  assert.equal(before.richText.source,raw);
  assert.equal(after.richText.source,'\\\\H2.50;{\\\\\\H6;ABS}{\\H2x;REL}');
  assert.deepEqual(paints(after,editor.state),[['\\H2.50;',5],['\\',5],['ABS',6],['REL',10]]);
});

test('nonuniform and invalid scaled instances retain existing diagnostics alongside a supported reference',()=>{
  const mixedResult=importDXF(source([[2,1,2],[.5,.5,.5]])),mixed=open(mixedResult);
  assert.equal(mixed.state.blocks.length,1);
  assert.deepEqual(mixed.getModelEntities().map(row=>row.type),['MTEXT','INSERT','LINE']);
  assert.ok(mixedResult.report.warnings.some(row=>row.message.includes('ByBlock text uses adaptive ink')));
  const detached=mixed.getModelEntities()[0];
  assert.ok(detached.text.endsWith('LIT\\H2.50;'));

  const extremeResult=importDXF(source([[400000,400000,400000],[.5,.5,.5]])),extreme=open(extremeResult);
  assert.equal(extremeResult.report.unsupportedByType.MTEXT,1);
  assert.deepEqual(extreme.getModelEntities().map(row=>row.type),['INSERT','LINE']);
  assert.equal(extreme.state.blocks.length,1);
});
