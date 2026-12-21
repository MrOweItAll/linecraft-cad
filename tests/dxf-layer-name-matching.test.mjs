import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor, isEntityVisible} from '../core.mjs';
import {importDXF, readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';
import {viewportOnlyDXF} from './viewport-only-fixture.mjs';

const open = (source, options) => createEditor(JSON.parse(importDXF(source,options).text));
const ok = result => assert.equal(result.ok,true,result.message);
const names = editor => editor.state.layers.map(item => item.name);
const plot = e => buildPlotHTML([{title:'Names',text:e.serialize()}],{options:{colorMode:'color'}}).previewSVG;

function drawing(declarations, references, current='0') {
  return [0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1027',9,'$CLAYER',8,current,0,'ENDSEC',
    0,'SECTION',2,'TABLES',0,'TABLE',2,'LAYER',70,declarations.length,
    ...declarations.flatMap(([name,pen,flags=0,print=1]) => [
      0,'LAYER',2,name,70,flags,62,pen,6,'CONTINUOUS',290,print]),
    0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'ENTITIES',
    ...references.flatMap((name,y) => [0,'LINE',8,name,10,0,20,y,11,30,21,y]),
    0,'ENDSEC',0,'EOF',''].join('\n');
}

test('current and model layer references share the declared visibility, locking, plot and color state', () => {
  const e=open(drawing([['Walls',-1,4,0],['Trim',3]],['WALLS','TRIM'],'walls'));
  assert.deepEqual(names(e),['0','Walls','Trim']);
  assert.equal(e.state.currentLayer,'Walls');
  assert.deepEqual(e.getModelEntities().map(row=>row.layer),['Walls','Trim']);
  const walls=e.state.layers.find(row=>row.name==='Walls');
  assert.deepEqual([walls.visible,walls.locked,walls.plot,walls.color],[false,true,false,'#ff0000']);
  assert.equal(isEntityVisible(e.getModelEntities()[0],e.state),false);
  ok(e.updateLayer('Walls',{visible:true, locked:false}));
  assert.doesNotMatch(plot(e),/stroke="#ff0000"/);
  assert.match(plot(e),/stroke="#00ff00"/);
  ok(e.updateLayer('Walls',{plot:true}));
  assert.match(plot(e),/stroke="#ff0000"/);
  const before=e.serialize();
  assert.equal(e.renameLayer('Walls','Trim').ok,false);
  assert.equal(e.serialize(),before);
  ok(e.renameLayer('Walls','Wall Plan'));
  ok(e.undo());
  assert.equal(e.state.currentLayer,'Walls');
  ok(e.redo());
  for(const token of ['LINE','2,4','5,7',''])ok(e.execute(token));
  const native=createEditor(JSON.parse(e.serialize()));
  const output=native.exportDXF();
  assert.deepEqual(readDXF(output).header.$CLAYER,[[8,'Wall Plan']]);
  const received=open(output);
  assert.deepEqual(names(received),['0','Wall Plan','Trim']);
  assert.deepEqual(received.getModelEntities().map(row=>row.layer),['Wall Plan','Trim','Wall Plan']);
});

test('model, paper, viewport and freeze references agree through a layer rename', () => {
  const source=viewportOnlyDXF({sentinel:true})
    .replace('70\n1\n0\nLAYER\n5\n21\n','70\n2\n0\nLAYER\n5\n21\n')
    .replace('6\nCONTINUOUS\n0\nENDTAB\n',
      '6\nCONTINUOUS\n0\nLAYER\n5\n22\n330\n20\n100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n2\nDims\n70\n0\n62\n2\n6\nCONTINUOUS\n0\nENDTAB\n')
    .replaceAll('100\nAcDbEntity\n8\n0\n','100\nAcDbEntity\n8\nDIMS\n')
    .replace('69\n2\n12\n','69\n2\n331\n22\n12\n');
  const e=open(source);
  for(const name of ['Dims','Dimensions']){
    if(name==='Dimensions')ok(e.renameLayer('Dims',name));
    const layout=e.state.layouts[0],view=layout.viewports[0];
    assert.deepEqual(names(e),['0',name]);
    assert.equal(e.getPaperEntities(layout.id)[0].layer,name);
    assert.equal(e.getModelEntities()[0].layer,name);
    assert.equal(view.layer,name);
    assert.deepEqual(view.frozenLayers,[name]);
  }
});

test('block members and INSERTs resolve against the table without losing their layer references', () => {
  const source=(xScale, textColor)=>drawing([['Detail',1],['Host',4]],[])
    .replace('0\nSECTION\n2\nENTITIES\n',[
      0,'SECTION',2,'BLOCKS',0,'BLOCK',2,'Note',330,'B0',70,0,10,0,20,0,
      0,'MTEXT',330,'B0',8,'DETAIL',62,textColor,10,1,20,2,40,2.5,41,100,71,1,1,'Note',
      0,'LINE',330,'B0',8,'detail',10,0,20,0,11,5,21,0,
      0,'ENDBLK',0,'ENDSEC',0,'SECTION',2,'ENTITIES',0,'INSERT',2,'Note',8,'host',10,2,20,3,41,xScale,42,1,''
    ].join('\n'));
  // Nonuniform scaling requires expansion regardless of ByLayer block support.
  const expanded=open(source(2,256));
  assert.deepEqual(names(expanded),['0','Detail','Host']);
  assert.deepEqual(expanded.getModelEntities().map(item=>[item.type,item.layer]),
    [['MTEXT','Detail'],['LINE','Detail']]);
  const line=expanded.getModelEntities()[1];
  assert.deepEqual([line.start,line.end],[{x:2,y:3},{x:12,y:3}]);
  const e=open(source(1,0));
  assert.deepEqual(names(e),['0','Detail','Host']);
  assert.equal(e.getModelEntities()[0].type,'INSERT');
  assert.equal(e.getModelEntities()[0].layer,'Host');
  assert.deepEqual(e.state.blocks[0].entities.map(row=>row.layer),['Detail','Detail']);
});

test('exact names win, ambiguous references stay separate with a warning, and missing declarations are not guessed', () => {
  const source=drawing([['Steel',1],['STEEL',3]],['STEEL','Steel','steel','Missing','MISSING'],'steel');
  const imported=importDXF(source),e=createEditor(JSON.parse(imported.text));
  assert.deepEqual(names(e),['0','Steel','STEEL','steel','Missing','MISSING']);
  assert.deepEqual(e.getModelEntities().map(item=>item.layer),['STEEL','Steel','steel','Missing','MISSING']);
  assert.equal(e.state.currentLayer,'steel');
  assert.ok(imported.report.warnings.some(row=>/ambiguous layer/i.test(row.message)));
});

test('native names, non-ASCII spelling and trusted DWG layer checks retain exact identity', () => {
  const e=createEditor();
  ok(e.addLayer('Plan')); ok(e.addLayer('PLAN'));
  assert.deepEqual(names(e),['0','Plan','PLAN']);
  assert.deepEqual(names(open(drawing([['Straße',2]],['STRASSE','STRAßE']))),['0','Straße','STRASSE']);
  const source=drawing([['Plan',1]],['PLAN'],'Plan');
  const dwgMetadata={layers:['0','Plan'].map(name=>({name,visible:true,locked:false}))};
  assert.equal(open(source,{dwgMetadata}).getModelEntities()[0].layer,'PLAN');
  dwgMetadata.layers[1].name='PLAN';
  assert.throws(()=>open(source,{dwgMetadata}),/does not match the converted layer table/);
});
