import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor,textLayout} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';

function input(source){
  return [[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1027'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'ENTITIES'],[0,'MTEXT'],[10,0],[20,0],[40,2.5],[41,0],[71,1],[1,source],
    [0,'LINE'],[10,-22],[20,-12],[11,-17],[21,-9],[0,'ENDSEC'],[0,'EOF']].flat().join('\n')+'\n';
}

function open(source){
  const imported=importDXF(input(source));
  assert.equal(imported.report.unsupportedEntities,0);
  return createEditor(JSON.parse(imported.text));
}

const layout=(editor,row)=>textLayout(row,editor.state).lines.map(({text,width,height})=>({text,width,height}));
const slashRun=sequence=>Array.from(sequence,part=>part==='R'?'\\':'\\u+005c').join('');

test('mixed raw and encoded runs form the observed literal braces and formatting groups',()=>{
  for(const sequence of ['RE','ER','RER','RREE','ERRE','ERERE','RERER']){
    const left=slashRun(sequence),right=slashRun(Array.from(sequence).reverse().join(''));
    const raw='\\'.repeat(sequence.length);
    const control=open('L'+raw+'{\\H1.5x;X'+raw+'}R');
    const source='L'+left+'\\U+007B\\H1.5x;X'+right+'\\u+007dR';
    const editor=open(source),[row]=editor.getModelEntities();
    assert.equal(row.text,control.getModelEntities()[0].text,source);
    assert.deepEqual(layout(editor,row),layout(control,control.getModelEntities()[0]));
    assert.equal(row.richText.source,source);
    assert.equal(row.richText.dxfMixedSlashBraces,true);
    const reopened=createEditor(JSON.parse(editor.serialize()));
    const updated=reopened.setTextProperties(row.id,{richText:{...row.richText}});
    assert.equal(updated.ok,true,updated.message);
    const output=reopened.exportDXF();
    assert.deepEqual(readDXF(output).records.find(e=>e.type==='MTEXT').groups.find(([code])=>code===1),[1,source]);
    assert.deepEqual(JSON.parse(importDXF(output).text).entities[0].richText,row.richText);
  }
});

test('the mixed-run rule leaves separated and non-brace sequences outside the interpretation',()=>{
  for(const source of ['L\\\\U+005C{}\\U+007BX\\\\U+005C{}\\U+007DR','L\\\\U+005C\\U+0050R']){
    assert.equal(open(source).getModelEntities()[0].richText.dxfMixedSlashBraces,undefined);
  }
  assert.equal(open('L\\\\\\U+005C\\U+007DXR').getModelEntities()[0].text,'L\\}XR');
  const invalid=importDXF(input('L\\\\U+005C\\U+007BXR'));
  assert.deepEqual(invalid.report.unsupportedByType,{MTEXT:1});
  assert.ok(invalid.report.warnings.some(row=>/unbalanced rich text group/i.test(row.message)));
});

test('the earlier saved mixed interpretation reopens with its prior layout',()=>{
  const saved=JSON.parse(open('L\\U+007BX\\U+007DR').serialize()),[original]=saved.entities;
  original.richText.source='L\\\\U+005C\\U+007BX\\\\U+005C\\U+007DR';
  original.text='L\\U+005C{X\\U+005C}R';
  const editor=createEditor(saved),[row]=editor.getModelEntities();
  assert.equal(row.richText.dxfMixedSlashBraces,undefined);
  assert.equal(layout(editor,row).map(run=>run.text).join(''),original.text);
  original.richText.dxfMixedSlashBraces=false;
  assert.throws(()=>createEditor(saved),/invalid DXF mixed-slash brace metadata/i);
});
