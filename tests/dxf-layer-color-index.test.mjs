import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor} from '../core.mjs';
import {importDXF, readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';

const ok = result => assert.equal(result.ok, true, result.message);
const open = source => createEditor(JSON.parse(importDXF(source).text));
const layer = (editor, name) => editor.state.layers.find(row => row.name === name);

function fixture(rows) {
  return [0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1027',0,'ENDSEC',
    0,'SECTION',2,'TABLES',0,'TABLE',2,'LAYER',70,rows.length,
    ...rows.flatMap(([name, index, rgb]) => [
      0,'LAYER',2,name,70,0,62,index,6,'CONTINUOUS',...(rgb === undefined ? [] : [420,rgb])]),
    0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'ENTITIES',
    ...rows.flatMap(([name], y) => [0,'LINE',8,name,10,0,20,y,11,12,21,y]),
    0,'ENDSEC',0,'EOF',''].join('\n');
}

function paint(dxf) {
  return Object.fromEntries(readDXF(dxf).records.filter(row => row.type === 'LAYER').map(row => {
    const name = row.groups.find(([code]) => code === 2)[1];
    return [name, row.groups.filter(([code]) => code === 62 || code === 420)
      .map(([code, value]) => [code, Number(value)])];
  }));
}

test('equal red swatches keep different ACI numbers through rename, visibility, history and exchange', () => {
  const editor = open(fixture([['Walls',1],['Trim',-10]]));
  assert.equal(layer(editor,'Walls').color, '#ff0000');
  assert.equal(layer(editor,'Trim').color, '#ff0000');
  assert.equal(layer(editor,'Trim').visible, false);
  ok(editor.renameLayer('Trim', 'Fascia'));
  ok(editor.updateLayer('Fascia', {visible:true, lineweight:0.35}));
  assert.deepEqual(paint(editor.exportDXF()).Fascia, [[62,10]]);
  ok(editor.undo());
  assert.deepEqual(paint(editor.exportDXF()).Fascia, [[62,-10]]);
  ok(editor.redo());
  const native = createEditor(JSON.parse(editor.serialize()));
  const output = native.exportDXF();
  assert.deepEqual(paint(output).Walls, [[62,1]]);
  assert.deepEqual(paint(output).Fascia, [[62,10]]);
  const received = open(output);
  assert.deepEqual(paint(received.exportDXF()), paint(output));
  assert.deepEqual(received.getModelEntities().map(item => [item.layer,item.color]),
    [['Walls',undefined],['Fascia',undefined]]);
  assert.equal(layer(received,'Fascia').lineweight, 0.35);
  const svg = buildPlotHTML([{title:'Colors',text:received.serialize()}], {options:{colorMode:'color'}}).previewSVG;
  assert.match(svg, /stroke="#ff0000"/);
});

test('all indexed layer colors survive a signed DXF round trip including 7 and 255', () => {
  const rows = Array.from({length:255}, (_, i) => ['Pen-'+(i+1), i % 2 ? -i-1 : i+1]);
  const first = open(fixture(rows));
  const result = paint(open(first.exportDXF()).exportDXF());
  for (const [name, signed] of rows) assert.deepEqual(result[name], [[62,signed]], name);
  assert.equal(layer(first,'Pen-7').colorSource, 'aci-7');
  assert.equal(layer(first,'Pen-255').colorSource, undefined);
});

test('true color wins, and explicit RGB editing clears an index even for the same visible color', () => {
  const editor = open(fixture([['R',10],['Off',-2,0x123456],['White',7,0xffffff]]));
  const before = editor.serialize();
  assert.equal(editor.updateLayer('R', {color:'invalid', visible:false}).ok, false);
  assert.equal(editor.serialize(), before);
  ok(editor.updateLayer('R', {color:'#ff0000'}));
  const result = paint(editor.exportDXF());
  assert.deepEqual(result.R, [[62,7],[420,0xff0000]]);
  assert.deepEqual(result.Off, [[62,-7],[420,0x123456]]);
  assert.deepEqual(result.White, [[62,7],[420,0xffffff]]);
  ok(editor.undo());
  assert.deepEqual(paint(editor.exportDXF()).R, [[62,10]]);
  ok(editor.redo());
  assert.deepEqual(paint(editor.exportDXF()).R, result.R);
});

test('invalid or contradictory native layer indexes cannot override the drawing color', () => {
  const editor = open(fixture([['Red',1]]));
  for (const patch of [{dxfColorIndex:0},{dxfColorIndex:256},{dxfColorIndex:-1},
    {dxfColorIndex:7},{dxfColorIndex:1.5},{dxfColorIndex:'1'},{dxfColorIndex:3},
    {dxfColorIndex:1,colorSource:'true-color'}]) {
    const saved = JSON.parse(editor.serialize());
    Object.assign(saved.layers.find(item => item.name === 'Red'), patch);
    assert.throws(() => createEditor(saved), /layer color index/i);
  }
});
