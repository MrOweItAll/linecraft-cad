import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,expandedInsertEntities} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';

const cases=[
  {name:'Explicit',tags:[[420,0xff00ff]],wire:undefined,stored:'true-color',ink:'#ff00ff'},
  {name:'Layer',tags:[[62,256]],wire:'256',stored:'bylayer',ink:'#00ff00'},
  {name:'DefaultLayer',tags:[],wire:'256',stored:'bylayer',ink:'#00ff00'},
  {name:'Block',tags:[[62,0]],wire:'0',stored:undefined,ink:'#224466'},
];
const record=(type,...pairs)=>[[0,type],...pairs];
const field=(row,code)=>row.groups.find(([tag])=>tag===code)?.[1];
const content=name=>name.toUpperCase()+'BASE{\\C0;\\LINBLOCK\\l\\C256;\\OLAYER\\o}TAIL';
function source(){
  const drawing=[
    ...record('SECTION',[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[9,'$INSUNITS'],[70,1]),...record('ENDSEC'),
    ...record('SECTION',[2,'TABLES']),...record('TABLE',[2,'LAYER'],[70,2]),
    ...record('LAYER',[2,'0'],[70,0],[62,4],[6,'CONTINUOUS']),
    ...record('LAYER',[2,'Host'],[70,0],[62,3],[6,'CONTINUOUS']),...record('ENDTAB'),...record('ENDSEC'),
    ...record('SECTION',[2,'BLOCKS']),
    ...cases.flatMap(({name,tags},index)=>[
      ...record('BLOCK',[2,name],[330,'B'+index],[70,0],[10,0],[20,0]),
      ...record('MTEXT',[330,'B'+index],[8,'0'],[10,2],[20,3],[40,2.5],[41,100],[71,1],[1,content(name)],...tags),
      ...record('ENDBLK'),
    ]),...record('ENDSEC'),...record('SECTION',[2,'ENTITIES']),
    ...cases.flatMap(({name},index)=>record('INSERT',[2,name],[8,'Host'],[420,0x224466],[10,30],[20,30*index])),
    ...record('ENDSEC'),...record('EOF'),
  ];
  return drawing.flat().join('\n')+'\n';
}
const open=result=>createEditor(JSON.parse(result.text));
const plot=editor=>buildPlotHTML([{title:'Layer zero',text:editor.serialize()}],{options:{colorMode:'color'}}).previewSVG;
const groups=svg=>[...svg.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">(.*?)<\/g>/g)];
const ok=result=>assert.equal(result.ok,true,result.message);

test('layer-0 MTEXT retains explicit, explicit and default ByLayer, and ByBlock entity color',()=>{
  const imported=importDXF(source()),editor=open(imported);
  assert.equal(imported.report.unsupportedEntities,0);
  assert.ok(!imported.report.warnings.some(row=>row.message.includes('Ordinary blocks are expanded')));
  const refs=editor.getModelEntities();
  assert.deepEqual(refs.map(row=>row.type),cases.map(()=> 'INSERT'));
  assert.equal(editor.state.blocks.length,4);
  const svgGroups=groups(plot(editor));
  for(const [index,{name,stored,ink}] of cases.entries()){
    const [member]=editor.state.blocks.find(row=>row.name===name).entities;
    assert.equal(member.layer,'0');
    assert.equal(member.richText.source,content(name));
    assert.equal(member.colorSource,stored);
    const [effective]=expandedInsertEntities(refs[index],editor.state);
    assert.equal(effective.layer,'Host');
    assert.equal(effective.color??editor.state.layers.find(layer=>layer.name==='Host').color,ink);
    const group=svgGroups.find(match=>match[2]===refs[index].id+'/0');
    assert.equal(group[1],ink);
    assert.ok(group[3].includes('fill="#224466" stroke="none">INBLOCK</text>'));
    assert.ok(group[3].includes('fill="#00ff00" stroke="none">LAYER</text>'));
  }

  const reopened=createEditor(JSON.parse(editor.serialize())),output=reopened.exportDXF();
  const records=readDXF(output).records,memberRecords=records.filter(row=>row.section==='BLOCKS'&&row.type==='MTEXT');
  for(const {name,wire} of cases){
    const member=memberRecords.find(row=>field(row,1)===content(name));
    const owner=records.find(row=>row.type==='BLOCK_RECORD'&&field(row,2)===name);
    assert.equal(field(member,62),wire);
    assert.equal(field(member,330),field(owner,5));
    assert.equal(field(member,8),'0');
  }
  const received=open(importDXF(output));
  assert.deepEqual(received.state.blocks,editor.state.blocks);
  assert.deepEqual(received.getModelEntities(),refs);
  assert.equal(plot(received),plot(editor));
});

test('changing an insertion color updates ByBlock runs while ByLayer base remains on the host layer',()=>{
  const editor=open(importDXF(source()));
  const selected=editor.getModelEntities().find(row=>row.blockName==='Layer');
  assert.ok(selected);
  editor.select([selected.id]);
  ok(editor.setSelectionProperties({color:'#aa4411'}));
  const group=()=>groups(plot(editor)).find(match=>match[2]===selected.id+'/0');
  assert.equal(group()[1],'#00ff00');
  assert.ok(group()[3].includes('fill="#aa4411" stroke="none">INBLOCK</text>'));
  ok(editor.undo());
  assert.ok(group()[3].includes('fill="#224466" stroke="none">INBLOCK</text>'));
  ok(editor.redo());
  assert.ok(group()[3].includes('fill="#aa4411" stroke="none">INBLOCK</text>'));
});

test('native ByLayer metadata requires uncolored MTEXT and older unmarked layer-0 blocks keep ByBlock',()=>{
  const imported=JSON.parse(importDXF(source()).text);
  const byLayer=imported.blocks.find(row=>row.name==='Layer').entities[0];
  assert.equal(byLayer.colorSource,'bylayer');
  const wrongColor=structuredClone(imported);
  wrongColor.blocks.find(row=>row.name==='Layer').entities[0].color='#123456';
  assert.throws(()=>createEditor(wrongColor),/Invalid entity color-source metadata/);

  const legacy=structuredClone(imported),legacyMember=legacy.blocks.find(row=>row.name==='Layer').entities[0];
  delete legacyMember.colorSource;
  const reopened=createEditor(legacy),insert=reopened.getModelEntities().find(row=>row.blockName==='Layer');
  assert.equal(expandedInsertEntities(insert,reopened.state)[0].color,'#224466');
  const wire=readDXF(reopened.exportDXF()).records.find(row=>row.type==='MTEXT'&&field(row,1)===content('Layer'));
  assert.equal(field(wire,62),'0');
});
