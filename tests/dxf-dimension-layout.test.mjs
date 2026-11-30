import assert from 'node:assert/strict';
import test from 'node:test';
import {annotationPrimitives, createEditor} from '../core.mjs';
import {importDXF, readDXF} from '../dwg-import.mjs';

const dimensionStyle = 'Fixture Dims';
const style = {name: dimensionStyle, textStyle: 'Fixture Labels', scale: 1, textHeight: 2, arrowSize: 2.5, gap: 0.625};
const ok = result => assert.equal(result.ok, true, result.message);
const entity = editor => editor.getModelEntities().at(-1);
const picture = editor => annotationPrimitives(entity(editor), editor.state);
const makeEditor = (fields, fixed) => createEditor({
  settings: {units: 'in'},
  textStyles: [{name: 'Fixture Labels', defaultHeight: 5, ...(fixed ? {dxfFixedHeight: true} : {})}],
  dimStyles: [{...style, ...fields}], currentDimStyle: dimensionStyle,
});
const act = (editor, ...tokens) => tokens.forEach(token => ok(editor.execute(token)));
const fromDXF = dxf => createEditor(JSON.parse(importDXF(dxf).text));
const point = ([x, y]) => ({x, y});
const xy = (record, code) => ({
  x: Number(record.groups.find(([key]) => key === code)?.[1]),
  y: Number(record.groups.find(([key]) => key === code+10)?.[1]),
});

test('linear dimension blocks trim to scaled arrow bases and retain separate label anchors', () => {
  for (const [scale, fixed, y, expectedBaseline, expectedMidpoint, trim] of [
    [1, true, 0, 12.625, 15.125, 2.5],
    [2, true, 32, 45.25, 47.75, 5],
    [2, false, 64, 77.25, 79.25, 5],
  ]) {
    const editor = makeEditor({scale}, fixed);
    act(editor, 'DIMLINEAR', `0,${y}`, `48,${y}`, `48,${y+12}`);
    const expected = picture(editor);
    assert.equal(expected.measurement, 48);
    assert.equal(expected.label, '48.00');
    assert.deepEqual(expected.dimensionLine, [point([0,y+12]), point([48,y+12])]);
    assert.deepEqual(expected.segments[2], [point([trim,y+12]), point([48-trim,y+12])]);
    assert.deepEqual(expected.texts[0].position, point([24,expectedBaseline]));
    assert.deepEqual(expected.textMidpoint, point([24,expectedMidpoint]));
    assert.ok(Math.abs(expected.arrows[0][1].y-(y+12)-trim/6) < 1e-9);
    ok(editor.undo());
    assert.equal(editor.getModelEntities().length, 0);
    ok(editor.redo());
    assert.deepEqual(picture(editor), expected);
    const native = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(picture(native), expected);
    const dxf = native.exportDXF();
    const records = readDXF(dxf).records;
    assert.deepEqual(xy(records.find(record => record.type==='DIMENSION'), 11), point([24,expectedMidpoint]));
    assert.deepEqual(xy(records.find(record => record.type==='TEXT' && record.section==='BLOCKS'), 11), point([24,expectedBaseline]));
    assert.deepEqual(picture(fromDXF(dxf)), expected);
  }
});

test('reversed linear input still points closed arrows inward', () => {
  const editor = makeEditor({}, true);
  act(editor, 'DIMLINEAR', '48,0', '0,0', '24,12');
  const {segments,arrows} = picture(editor);
  assert.deepEqual(segments[2], [point([2.5,12]), point([45.5,12])]);
  assert.deepEqual([arrows[0][0],arrows[1][0]], [point([0,12]),point([48,12])]);
  assert.deepEqual([arrows[0][1].x,arrows[1][1].x], [2.5,45.5]);
  assert.deepEqual([entity(editor).p1,entity(editor).p2], [point([48,0]),point([0,0])]);
});

test('architectural ticks retain a continuous dimension line even when crowded', () => {
  for (const span of [4, 10, 48]) {
    const fields = {arrowType:'architectural-tick'};
    const editor = makeEditor(fields,true);
    act(editor, 'DIMLINEAR', '0,0', `${span},0`, '2,12');
    const geometry = picture(editor);
    assert.deepEqual(geometry.segments[2], [point([0,12]),point([span,12])]);
    assert.equal(geometry.texts[0].position.y, 15.625);
  }
});

test('near-vertical aligned dimensions trim along their true axis and retain source endpoints', () => {
  const x1 = 250235.3373553778;
  const dx = 250235.3373553779-x1;
  for (const [x, d, y] of [[x1,dx,99368], [x1,0,99368], [0,dx,0]]) {
    const editor = makeEditor({},true);
    act(editor, 'DIMALIGNED', `${x},${y}`, `${x+d},${y+44}`, `${x+20},${y+22}`);
    for (const checked of [editor, fromDXF(editor.exportDXF())]) {
      const g = picture(checked);
      assert.deepEqual([entity(checked).p1,entity(checked).p2], [point([x,y]),point([x+d,y+44])]);
      assert.equal(g.label,'44.00');
      assert.ok(Math.abs(g.measurement-44)<1e-9);
      const order = [...g.segments[2]].sort((a,b)=>a.y-b.y);
      assert.ok(Math.abs(order[0].y-y-2.5)<1e-8);
      assert.ok(Math.abs(order[1].y-y-41.5)<1e-8);
      assert.ok(order.every(p=>Math.abs(p.x-x-20)<1e-8));
      for (const [index,originX] of [x,x+d].entries()) {
        assert.ok(Math.abs(g.segments[index][0].x-originX-1)<1e-8);
        assert.ok(Math.abs(g.segments[index][1].x-originX-21.25)<1e-8);
      }
    }
  }
});
