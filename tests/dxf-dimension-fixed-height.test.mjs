import assert from 'node:assert/strict';
import test from 'node:test';
import {annotationPrimitives, createEditor, entityDisplayPrimitives} from '../core.mjs';
import {importDXF, readDXF} from '../dwg-import.mjs';

const name = 'Dimension Notes';
const textStyles = [
  {name: 'Fixed Labels', defaultHeight: 5, dxfFixedHeight: true},
  {name: 'Variable Labels', defaultHeight: 8},
];
const dimStyles = [{name, textStyle: 'Fixed Labels', textHeight: 2}];
const document = () => createEditor({textStyles, dimStyles, currentDimStyle: name, settings: {units: 'in'}});
const ok = result => assert.equal(result.ok, true, result.message);
const last = editor => editor.getModelEntities().at(-1);
const geometry = editor => annotationPrimitives(last(editor), editor.state);
const fromDXF = text => createEditor(JSON.parse(importDXF(text).text));
const act = (editor, ...tokens) => tokens.forEach(token => ok(editor.execute(token)));
const group = (record, code) => record.groups.find(([id]) => id === code)?.[1];

test('a fixed text STYLE height controls dimension labels and survives DXF regeneration inputs', () => {
  const editor = document();
  act(editor, 'DIMLINEAR', '0,0', '48,0', '48,12');
  const dimension = last(editor);
  assert.equal(geometry(editor).texts[0].height, 5);
  assert.equal(geometry(editor).label, '48.00');
  assert.equal(geometry(editor).measurement, 48);
  assert.deepEqual(geometry(editor).segments.slice(0, 2), [
    [{x: 0, y: 1}, {x: 0, y: 13.25}], [{x: 48, y: 1}, {x: 48, y: 13.25}],
  ]);
  ok(editor.undo());
  assert.equal(editor.getModelEntities().length, 0);
  ok(editor.redo());
  assert.deepEqual(last(editor), dimension);

  const native = createEditor(JSON.parse(editor.serialize()));
  assert.deepEqual(geometry(native), geometry(editor));
  const exported = native.exportDXF();
  const {records} = readDXF(exported);
  const dimStyle = records.find(record => record.type === 'DIMSTYLE' && group(record, 2) === name);
  const fixedStyle = records.find(record => record.type === 'STYLE' && group(record, 2) === 'Fixed Labels');
  const picture = records.find(record => record.type === 'TEXT' && record.section === 'BLOCKS');
  assert.equal(group(dimStyle, 140), '2');
  assert.equal(group(dimStyle, 340), group(fixedStyle, 5));
  assert.equal(group(fixedStyle, 40), '5');
  assert.equal(group(picture, 40), '5');

  const reopened = fromDXF(exported);
  assert.deepEqual(geometry(reopened), geometry(editor));
  assert.equal(reopened.state.settings.units, 'in');
  ok(reopened.updateDimensionStyle(name, {textStyle: 'Variable Labels'}));
  assert.equal(geometry(reopened).texts[0].height, 2);
  ok(reopened.undo());
  assert.equal(geometry(reopened).texts[0].height, 5);
});

test('model dimension scales apply to DIMTXT and preserve fixed STYLE height', () => {
  const editor = document();
  ok(editor.updateDimensionStyle(name, {scale: 2}));
  act(editor, 'DIMLINEAR', '0,0', '48,0', '48,12');
  assert.equal(geometry(editor).texts[0].height, 5);
  ok(editor.setDimensionProperties(last(editor).id, {scale: 1.5}));
  assert.equal(geometry(editor).texts[0].height, 5);
  assert.equal(geometry(fromDXF(editor.exportDXF())).texts[0].height, 5);
  ok(editor.updateDimensionStyle(name, {textStyle: 'Variable Labels'}));
  assert.equal(geometry(editor).texts[0].height, 6);
  assert.equal(geometry(editor).measurement, 48);
});

test('a physical block scale still scales the fixed label in display and flattened DXF', () => {
  const editor = document();
  act(editor, 'DIMLINEAR', '0,0', '48,0', '48,12');
  editor.select([last(editor).id]);
  act(editor, 'BLOCK', 'Panel', '0,0', '', 'INSERT', 'Panel', '100,0', '2', '0');
  assert.equal(last(editor).type, 'INSERT');
  assert.equal(entityDisplayPrimitives(last(editor), editor.state).texts[0].height, 10);
  const native = createEditor(JSON.parse(editor.serialize()));
  assert.equal(entityDisplayPrimitives(last(native), native.state).texts[0].height, 10);
  const flattened = fromDXF(native.exportDXF());
  assert.equal(last(flattened).type, 'DIMENSION');
  assert.equal(geometry(flattened).texts[0].height, 10);
  assert.equal(flattened.state.textStyles.find(style => style.name === 'Fixed Labels').defaultHeight, 5);
  assert.equal(geometry(fromDXF(flattened.exportDXF())).texts[0].height, 10);
});

test('DXF paper-inch conversion scales fixed labels with their definition points', () => {
  const editor = document();
  const layout = editor.addLayout('Inch sheet');
  ok(layout);
  ok(editor.setSpace('paper', layout.layoutId));
  act(editor, 'DIMLINEAR', '0,0', '4,0', '4,2');
  const inches = editor.exportDXF().replace(
    /(100\r\nAcDbPlotSettings\r\n[\s\S]*?\r\n72\r\n)1\r\n/g,
    (_, head) => head + '0\r\n',
  );
  function check(drawing) {
    const [sheet] = drawing.state.layouts;
    const [dimension] = drawing.getPaperEntities(sheet.id);
    assert.ok(Math.abs(dimension.p2.x - 101.6) < 1e-9);
    assert.ok(Math.abs(annotationPrimitives(dimension, drawing.state).texts[0].height - 127) < 1e-9);
  }
  const imported = fromDXF(inches);
  assert.equal(imported.state.layouts[0].plotSettings.sourcePaperUnits, 'in');
  check(imported);
  check(fromDXF(imported.exportDXF()));
});

test('clipboard rejects a dimension style conflict that would change fixed label height', () => {
  const source = document();
  act(source, 'DIMLINEAR', '0,0', '48,0', '48,12');
  source.select([last(source).id]);
  ok(source.copySelection({x: 0, y: 0}));
  const target = createEditor({
    textStyles: [{name: 'Fixed Labels', defaultHeight: 5}],
    dimStyles,
  });
  const existing = target.serialize();
  ok(target.setClipboard(source.getClipboard()));
  act(target, 'PASTECLIP');
  const paste = target.execute('0,0');
  assert.equal(paste.ok, false);
  assert.match(paste.message, /Fixed Labels conflicts/);
  assert.equal(target.serialize(), existing);
});

test('near-vertical aligned dimensions preserve their endpoints, label and extension geometry', () => {
  const startX = 250235.3373553778;
  const endX = 250235.3373553779;
  const delta = endX - startX;
  for (const [x1, x2, y] of [
    [startX, endX, 99368],
    [startX, startX, 99368],
    [0, delta, 0],
  ]) {
    const editor = document();
    act(editor, 'DIMALIGNED', `${x1},${y}`, `${x2},${y + 44}`, `${x1 + 20},${y + 22}`);
    const p1 = {x: x1, y};
    const p2 = {x: x2, y: y + 44};
    function check(drawing) {
      assert.deepEqual(last(drawing).p1, p1);
      assert.deepEqual(last(drawing).p2, p2);
      const {measurement, label, segments, texts} = geometry(drawing);
      assert.ok(Math.abs(measurement - 44) < 1e-9);
      assert.equal(label, '44.00');
      assert.equal(texts[0].height, 5);
      for (const [index, point] of [p1, p2].entries()) {
        const [start, end] = segments[index];
        assert.ok(Math.abs(start.x - point.x - 1) < 1e-8);
        assert.ok(Math.abs(end.x - point.x - 21.25) < 1e-8);
        assert.ok(Math.abs(start.y - point.y) < 1e-8);
        assert.ok(Math.abs(end.y - point.y) < 1e-8);
      }
    }
    check(editor);
    check(fromDXF(editor.exportDXF()));
  }
});
