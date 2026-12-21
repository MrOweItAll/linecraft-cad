import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,expandedInsertEntities,visibleInsertEntities} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';

const record=(type,...pairs)=>[[0,type],...pairs];
const field=(row,code)=>row.groups.find(([tag])=>tag===code)?.[1];
const firstText='FIRST{\\C256;\\LFIRSTLAYER\\l}TAIL';
const secondText='SECOND{\\OUNDER\\o}TAIL';
function source({byBlock=true,companion='MTEXT',companionText=secondText,first=firstText}={}){
  const peer=companion==='MTEXT'
    ?record('MTEXT',[330,'B0'],[8,'Second'],[7,'SideText'],[62,256],[10,15],[20,32],[40,2.5],[41,100],[71,1],[1,companionText])
    :record(companion,[330,'B0'],[8,'Second'],[10,15],[20,32],[11,21],[21,32],[48,2]);
  const drawing=[
    ...record('SECTION',[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[9,'$INSUNITS'],[70,1]),...record('ENDSEC'),
    ...record('SECTION',[2,'TABLES']),...record('TABLE',[2,'LAYER'],[70,3]),
    ...record('LAYER',[2,'First'],[70,0],[62,4],[6,'CONTINUOUS']),
    ...record('LAYER',[2,'Second'],[70,0],[62,6],[6,'CONTINUOUS']),
    ...record('LAYER',[2,'Host'],[70,0],[62,3],[6,'CONTINUOUS']),...record('ENDTAB'),
    ...record('TABLE',[2,'STYLE'],[70,1]),
    ...record('STYLE',[2,'SideText'],[40,0],[41,1.25],[42,2.5],[3,'Arial.ttf']),...record('ENDTAB'),...record('ENDSEC'),
    ...record('SECTION',[2,'BLOCKS']),...record('BLOCK',[2,'PairedText'],[330,'B0'],[70,0],[10,10],[20,20]),
    ...record('MTEXT',[330,'B0'],[8,'First'],[62,byBlock?0:256],[10,12],[20,23],[40,2.5],[41,100],[71,1],[1,first]),
    ...peer,...record('ENDBLK'),...record('ENDSEC'),...record('SECTION',[2,'ENTITIES']),
    ...record('INSERT',[2,'PairedText'],[8,'Host'],[420,0x224466],[10,30],[20,0]),
    ...record('INSERT',[2,'PairedText'],[8,'Host'],[10,30],[20,30],[41,2],[42,2],[43,2],[50,90]),
    ...record('LINE',[10,-12],[20,-10],[11,-7],[21,-8]),...record('ENDSEC'),...record('EOF'),
  ];
  return drawing.flat().join('\n')+'\n';
}
const open=result=>createEditor(JSON.parse(result.text));
const refs=editor=>editor.getModelEntities().filter(row=>row.type==='INSERT');
const plot=editor=>buildPlotHTML([{title:'Ordered MTEXT block',text:editor.serialize()}],{options:{colorMode:'color'}}).previewSVG;
const warning=(result,message)=>result.report.warnings.find(row=>row.message.includes(message));
const memberGroup=(svg,id)=>[...svg.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">(.*?)<\/g>/g)].find(match=>match[2]===id);
const ok=result=>assert.equal(result.ok,true,result.message);

test('ordered MTEXT members retain one definition, distinct styles, layers and colors through DXF exchange',()=>{
  const imported=importDXF(source()),editor=open(imported);
  assert.equal(imported.report.unsupportedEntities,0);
  assert.equal(warning(imported,'Ordinary blocks are expanded'),undefined);
  const [definition]=editor.state.blocks,instances=refs(editor);
  assert.equal(editor.state.blocks.length,1);
  assert.deepEqual(instances.map(row=>[row.blockName,row.scale]),[['PairedText',1],['PairedText',2]]);
  assert.deepEqual(definition.base,{x:10,y:20});
  assert.deepEqual(definition.entities.map(row=>row.richText.source),[firstText,secondText]);
  assert.deepEqual(definition.entities.map(row=>[row.layer,row.style,row.colorSource]),[
    ['First','Standard','byblock'],['Second','SideText',undefined],
  ]);
  assert.deepEqual(expandedInsertEntities(instances[0],editor.state).map(row=>row.position),[{x:32,y:3},{x:35,y:12}]);
  assert.deepEqual(expandedInsertEntities(instances[1],editor.state).map(row=>row.position),[{x:24,y:34},{x:6,y:40}]);
  const svg=plot(editor);
  for(const [i,ink] of [[0,'#224466'],[1,'#00ff00']]){
    const first=memberGroup(svg,instances[i].id+'/0'),peer=memberGroup(svg,instances[i].id+'/1');
    assert.equal(first[1],ink);
    assert.ok(first[3].includes('fill="#00ffff" stroke="none">FIRSTLAYER</text>'));
    assert.equal(peer[1],'#ff00ff');
    assert.ok(peer[3].includes('>SECOND</text>'));
  }
  editor.select([instances[0].id]);
  for(const token of ['MOVE','0,0','5,-3'])ok(editor.execute(token));
  const moved=structuredClone(refs(editor));
  ok(editor.undo());
  assert.deepEqual(refs(editor),instances);
  ok(editor.redo());
  assert.deepEqual(refs(editor),moved);
  const reopened=createEditor(JSON.parse(editor.serialize())),output=reopened.exportDXF();
  assert.deepEqual(reopened.state.blocks,[definition]);
  const wire=readDXF(output).records;
  const owner=wire.find(row=>row.type==='BLOCK_RECORD'&&field(row,2)==='PairedText');
  const members=wire.filter(row=>row.type==='MTEXT'&&field(row,330)===field(owner,5));
  assert.deepEqual(members.map(row=>field(row,1)),[firstText,secondText]);
  const received=open(importDXF(output));
  assert.deepEqual(received.state.blocks,[{...definition,base:{x:0,y:0}}]);
  assert.deepEqual(refs(received),moved);
  assert.equal(plot(received),plot(reopened));
  ok(received.updateLayer('Second',{visible:false}));
  assert.deepEqual(visibleInsertEntities(refs(received)[0],received.state).map(row=>row.layer),['First']);
});

test('unsupported and malformed companions keep existing fallback without retaining part of the definition',()=>{
  const mixed=importDXF(source({companion:'LINE',first:'\\C0;'+firstText})),expanded=open(mixed);
  assert.equal(expanded.state.blocks.length,0);
  assert.equal(refs(expanded).length,0);
  assert.equal(warning(mixed,'Ordinary blocks are expanded').count,2);
  assert.equal(warning(mixed,'ByBlock text uses adaptive ink').count,2);
  assert.deepEqual(expanded.getModelEntities().map(row=>row.type),['MTEXT','LINE','MTEXT','LINE','LINE']);

  const malformed=importDXF(source({first:'\\A2;\\C0;'+firstText,companionText:'UNBALANCED{'}));
  const surviving=open(malformed);
  assert.equal(surviving.state.blocks.length,0);
  assert.equal(malformed.report.unsupportedByType.MTEXT,2);
  assert.equal(warning(malformed,'vertical-align:2').count,2);
  assert.equal(warning(malformed,'ByBlock text uses adaptive ink').count,2);
});

test('an ordinary two-member block keeps its definition when neither MTEXT has ByBlock color',()=>{
  const imported=importDXF(source({byBlock:false})),editor=open(imported);
  assert.equal(editor.state.blocks.length,1);
  assert.equal(refs(editor).length,2);
  assert.equal(warning(imported,'Ordinary blocks are expanded'),undefined);
  assert.equal(warning(imported,'ByBlock text uses adaptive ink'),undefined);
});
