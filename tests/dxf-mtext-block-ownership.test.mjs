import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,expandedInsertEntities} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';

const record=(type,...pairs)=>[[0,type],...pairs];
const field=(row,code)=>row.groups.find(([tag])=>tag===code)?.[1];
const rich='BASE{\\C0;\\H2.50;\\LOWNED\\l\\C256;LAYER}TAIL';
function source({text=rich,flags=0,scale=1,extraMember=false,attributes=0,memberOwner='B0',xdata=false}={}){
  const fixture=[
    ...record('SECTION',[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[9,'$INSUNITS'],[70,1]),...record('ENDSEC'),
    ...record('SECTION',[2,'TABLES']),...record('TABLE',[2,'LAYER'],[70,2]),
    ...record('LAYER',[2,'Child'],[70,0],[62,4],[6,'CONTINUOUS']),
    ...record('LAYER',[2,'Parent'],[70,0],[62,3],[6,'CONTINUOUS']),...record('ENDTAB'),...record('ENDSEC'),
    ...record('SECTION',[2,'BLOCKS']),
    ...record('BLOCK',[2,'OwnedText'],[330,'B0'],[70,flags],[10,10],[20,20]),
    ...record('MTEXT',[330,memberOwner],[8,'Child'],[420,0xff00ff],[10,12],[20,23],[40,2.5],[41,100],[71,1],[1,text],...(xdata?[[1001,'LC_TEST']]:[])),
    ...(extraMember?record('LINE',[330,'B0'],[48,2],[10,10],[20,20],[11,15],[21,20]):[]),
    ...record('ENDBLK'),...record('ENDSEC'),
    ...record('SECTION',[2,'ENTITIES']),
    ...record('INSERT',[2,'OwnedText'],[8,'Parent'],[420,0x224466],[10,30],[20,0],[41,scale],...(attributes!==0?[[66,attributes]]:[])),
    ...record('INSERT',[2,'OwnedText'],[8,'Parent'],[10,30],[20,30],[41,scale],[50,90],...(attributes!==0?[[66,attributes]]:[])),
    ...record('ENDSEC'),...record('EOF'),
  ];
  return fixture.flat().join('\n')+'\n';
}
const plot=editor=>buildPlotHTML([{title:'Imported block',text:editor.serialize()}],{options:{colorMode:'color'}}).previewSVG;
const ok=result=>assert.equal(result.ok,true,result.message);

test('named planar ByBlock MTEXT import keeps one definition and two independently colored edits',()=>{
  const imported=importDXF(source());
  assert.equal(imported.report.unsupportedEntities,0);
  assert.ok(!imported.report.warnings.some(row=>row.message.includes('Ordinary blocks are expanded')));
  const editor=createEditor(JSON.parse(imported.text));
  const [definition]=editor.state.blocks;
  assert.equal(editor.state.blocks.length,1);
  assert.equal(definition.name,'OwnedText');
  assert.deepEqual(definition.base,{x:10,y:20});
  assert.equal(definition.entities.length,1);
  assert.equal(definition.entities[0].richText.source,rich);
  assert.deepEqual(definition.entities[0].position,{x:2,y:3});
  const before=editor.getModelEntities();
  assert.deepEqual(before.map(row=>row.type),['INSERT','INSERT']);
  assert.deepEqual(before.map(row=>row.blockName),['OwnedText','OwnedText']);
  assert.deepEqual(expandedInsertEntities(before[0],editor.state)[0].position,{x:32,y:3});
  assert.deepEqual(expandedInsertEntities(before[1],editor.state)[0].position,{x:27,y:32});

  const svg=plot(editor);
  for(const color of ['#224466','#00ff00']){
    assert.ok(svg.includes('fill="'+color+'" stroke="none">OWNED</text>'));
    assert.ok(svg.includes('stroke="'+color+'" stroke-width='));
  }
  assert.ok(svg.includes('fill="#00ffff" stroke="none">LAYER</text>'));
  editor.select([before[0].id]);
  for(const token of ['MOVE','0,0','5,-3'])ok(editor.execute(token));
  const moved=structuredClone(editor.getModelEntities());
  assert.deepEqual(moved.map(row=>row.position),[{x:35,y:-3},{x:30,y:30}]);
  ok(editor.undo());
  assert.deepEqual(editor.getModelEntities(),before);
  ok(editor.redo());
  assert.deepEqual(editor.getModelEntities(),moved);
  assert.deepEqual(editor.state.blocks,[definition]);
  const reopened=createEditor(JSON.parse(editor.serialize()));
  assert.deepEqual(reopened.state.blocks,[definition]);
  const output=reopened.exportDXF();
  const records=readDXF(output).records;
  const owner=records.find(row=>row.type==='BLOCK_RECORD'&&field(row,2)==='OwnedText');
  const member=records.find(row=>row.section==='BLOCKS'&&row.type==='MTEXT');
  assert.equal(field(member,330),field(owner,5));
  assert.equal(field(member,1),rich);
  const exchanged=createEditor(JSON.parse(importDXF(output).text));
  assert.deepEqual(exchanged.state.blocks[0].entities,definition.entities);
  assert.deepEqual(exchanged.getModelEntities().map(row=>row.position),moved.map(row=>row.position));
  assert.deepEqual(exchanged.getModelEntities().map(row=>row.blockName),['OwnedText','OwnedText']);
});

test('unsupported block or insertion details keep expansion with the ByBlock warning',()=>{
  for(const flags of [{scale:2},{extraMember:true},{attributes:1},{attributes:'bad'},{flags:2},{memberOwner:'B1'},{xdata:true}]){
    const imported=importDXF(source(flags)),editor=createEditor(JSON.parse(imported.text));
    assert.equal(editor.state.blocks.length,0);
    assert.equal(editor.getModelEntities().filter(row=>row.type==='MTEXT').length,2);
    assert.ok(imported.report.warnings.some(row=>row.message.includes('Ordinary blocks are expanded')));
    assert.ok(imported.report.warnings.some(row=>row.message.includes('ByBlock text uses adaptive ink')));
  }
});

test('ordinary MTEXT and a literal escaped color control keep existing expansion behavior',()=>{
  for(const text of ['PLAIN',String.raw`BASE\\C0;LITERAL`]){
    const imported=importDXF(source({text})),editor=createEditor(JSON.parse(imported.text));
    assert.equal(editor.state.blocks.length,0);
    assert.deepEqual(editor.getModelEntities().map(row=>row.type),['MTEXT','MTEXT']);
    assert.ok(imported.report.warnings.some(row=>row.message.includes('Ordinary blocks are expanded')));
    assert.ok(!imported.report.warnings.some(row=>row.message.includes('ByBlock text uses adaptive ink')));
  }
});
