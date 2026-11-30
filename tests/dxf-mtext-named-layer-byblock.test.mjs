import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,expandedInsertEntities,visibleInsertEntities} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';

const record=(type,...pairs)=>[[0,type],...pairs];
const field=(row,code)=>row.groups.find(([tag])=>tag===code)?.[1];
const raw=name=>name.toUpperCase()+'BASE{\\C0;\\LINBLOCK\\l\\C256;\\OLAYER\\o}TAIL';
const styles=[['NamedBlock',0],['NamedLayer',256]];
function source({entityOnly=false}={}){
  const drawing=[
    ...record('SECTION',[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[9,'$INSUNITS'],[70,1]),...record('ENDSEC'),
    ...record('SECTION',[2,'TABLES']),...record('TABLE',[2,'LAYER'],[70,2]),
    ...record('LAYER',[2,'Child'],[70,0],[62,4],[6,'CONTINUOUS']),
    ...record('LAYER',[2,'Host'],[70,0],[62,3],[6,'CONTINUOUS']),...record('ENDTAB'),...record('ENDSEC'),
    ...record('SECTION',[2,'BLOCKS']),
    ...styles.flatMap(([name,aci],i)=>[
      ...record('BLOCK',[2,name],[330,'B'+i],[70,0],[10,0],[20,0]),
      ...record('MTEXT',[330,'B'+i],[8,'Child'],[62,aci],[10,2],[20,3],[40,2.5],[41,100],[71,1],
        [1,entityOnly&&aci===0?raw(name).replace('\\C0;\\LINBLOCK\\l',''):raw(name)]),
      ...record('ENDBLK'),
    ]),...record('ENDSEC'),...record('SECTION',[2,'ENTITIES']),
    ...record('INSERT',[2,'NamedBlock'],[8,'Host'],[420,0x224466],[10,30],[20,0]),
    ...record('INSERT',[2,'NamedBlock'],[8,'Host'],[10,30],[20,30]),
    ...record('INSERT',[2,'NamedLayer'],[8,'Host'],[420,0x224466],[10,30],[20,60]),
    ...record('LINE',[10,-12],[20,-10],[11,-7],[21,-8]),...record('ENDSEC'),...record('EOF'),
  ];
  return drawing.flat().join('\n')+'\n';
}
const open=result=>createEditor(JSON.parse(result.text));
const plot=editor=>buildPlotHTML([{title:'Named layer ByBlock',text:editor.serialize()}],{options:{colorMode:'color'}}).previewSVG;
const refs=editor=>editor.getModelEntities().filter(row=>row.type==='INSERT');
const plottedMember=(svg,reference)=>[...svg.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">(.*?)<\/g>/g)]
  .find(match=>match[2]===reference.id+'/0');
const ok=result=>assert.equal(result.ok,true,result.message);

test('named-layer entity ByBlock retains its owner and insertion color independently from inline ByLayer',()=>{
  const imported=importDXF(source()),editor=open(imported);
  assert.equal(imported.report.unsupportedEntities,0);
  assert.ok(!imported.report.warnings.some(row=>row.message.includes('Ordinary blocks are expanded')));
  assert.equal(editor.state.blocks.length,2);
  const [owned,peer]=editor.state.blocks;
  assert.equal(owned.entities[0].colorSource,'byblock');
  assert.equal(peer.entities[0].colorSource,undefined);
  assert.deepEqual(owned.entities[0].richText.source,raw('NamedBlock'));
  const references=refs(editor);
  assert.deepEqual(references.map(row=>row.blockName),['NamedBlock','NamedBlock','NamedLayer']);
  const svg=plot(editor);
  for(const [index,base,inline] of [[0,'#224466','#224466'],[1,'#00ff00','#00ff00'],[2,'#00ffff','#224466']]){
    const [child]=expandedInsertEntities(references[index],editor.state);
    assert.equal(child.layer,'Child');
    assert.equal(child.color??editor.state.layers.find(row=>row.name==='Child').color,base);
    const group=plottedMember(svg,references[index]);
    assert.equal(group[1],base);
    assert.ok(group[3].includes('fill="'+inline+'" stroke="none">INBLOCK</text>'));
    assert.ok(group[3].includes('fill="#00ffff" stroke="none">LAYER</text>'));
  }

  const reopened=createEditor(JSON.parse(editor.serialize())),exported=reopened.exportDXF();
  const records=readDXF(exported).records;
  for(const [name,aci] of [['NamedBlock','0'],['NamedLayer',undefined]]){
    const definition=records.find(row=>row.type==='BLOCK_RECORD'&&field(row,2)===name);
    const member=records.find(row=>row.type==='MTEXT'&&field(row,1)===raw(name));
    assert.equal(field(member,330),field(definition,5));
    assert.equal(field(member,8),'Child');
    assert.equal(field(member,62),aci);
  }
  const receiver=open(importDXF(exported));
  assert.deepEqual(receiver.state.blocks,editor.state.blocks);
  assert.deepEqual(refs(receiver),references);
  assert.equal(plot(receiver),svg);
});

test('named-layer ByBlock follows live insertion-layer color and keeps member visibility',()=>{
  const editor=open(importDXF(source())),[,layerDefined]=refs(editor);
  assert.ok(layerDefined);
  ok(editor.updateLayer('Host',{color:'#cc6600'}));
  let group=plottedMember(plot(editor),layerDefined);
  assert.equal(group[1],'#cc6600');
  assert.ok(group[3].includes('fill="#cc6600" stroke="none">INBLOCK</text>'));
  assert.ok(group[3].includes('fill="#00ffff" stroke="none">LAYER</text>'));
  ok(editor.undo());
  assert.equal(plottedMember(plot(editor),layerDefined)[1],'#00ff00');
  ok(editor.redo());
  assert.equal(plottedMember(plot(editor),layerDefined)[1],'#cc6600');
  ok(editor.updateLayer('Child',{visible:false}));
  assert.deepEqual(visibleInsertEntities(layerDefined,editor.state),[]);
  group=plottedMember(plot(editor),layerDefined);
  assert.equal(group,undefined);
});

test('entity-level ByBlock retains the block when only an inline ByLayer override is present',()=>{
  const imported=importDXF(source({entityOnly:true})),editor=open(imported);
  assert.ok(!imported.report.warnings.some(row=>row.message.includes('Ordinary blocks are expanded')));
  const definition=editor.state.blocks.find(row=>row.name==='NamedBlock');
  assert.equal(definition.entities[0].colorSource,'byblock');
  assert.ok(!definition.entities[0].richText.source.includes('\\C0;'));
  const member=plottedMember(plot(editor),refs(editor)[0]);
  assert.equal(member[1],'#224466');
  assert.ok(member[3].includes('fill="#00ffff" stroke="none">LAYER</text>'));
  const receiver=open(importDXF(editor.exportDXF()));
  assert.deepEqual(receiver.state.blocks,editor.state.blocks);
  assert.equal(plot(receiver),plot(editor));
});

test('entity ByBlock is limited to uncolored block MTEXT and unmarked named members keep ByLayer',()=>{
  const current=JSON.parse(importDXF(source()).text);
  assert.ok(current.blocks?.length);
  const definition=current.blocks.find(row=>row.name==='NamedBlock');
  const [child]=definition.entities;
  assert.equal(child.colorSource,'byblock');
  assert.throws(()=>createEditor({layers:current.layers,entities:[{...child,id:'outside'}]}),/Invalid entity color-source metadata/);
  const conflict=structuredClone(current);
  conflict.blocks.find(row=>row.name==='NamedBlock').entities[0].color='#123456';
  assert.throws(()=>createEditor(conflict),/Invalid entity color-source metadata/);
  delete child.colorSource;
  const restored=createEditor(current),[parent]=refs(restored);
  assert.equal(expandedInsertEntities(parent,restored.state)[0].color,undefined);
  assert.equal(plottedMember(plot(restored),parent)[1],'#00ffff');
});
