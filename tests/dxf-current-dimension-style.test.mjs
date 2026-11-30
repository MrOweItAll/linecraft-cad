import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor, formatDimension} from '../core.mjs';
import {importDXF, readDXF} from '../dwg-import.mjs';

function fixture(styleGroups) {
  const header = styleGroups === undefined ? [] : [9, '$DIMSTYLE', ...styleGroups];
  return [
    0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1018',
    9, '$INSUNITS', 70, 1, ...header, 0, 'ENDSEC',
    0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'DIMSTYLE', 70, 1,
    0, 'DIMSTYLE', 105, '10', 2, 'Opening Dims', 3, 'Opening <> in',
    40, 1, 41, 2.5, 140, 3, 271, 1, 277, 2, 0, 'ENDTAB', 0, 'ENDSEC',
    0, 'SECTION', 2, 'ENTITIES',
    0, 'LINE', 5, '20', 8, '0', 10, 1, 20, -2, 11, 13, 21, -2,
    0, 'ENDSEC', 0, 'EOF', '',
  ].join('\n');
}

const ok = result => assert.equal(result.ok, true, result.message);
const open = source => createEditor(JSON.parse(importDXF(source).text));

test('a named DXF current dimension style controls new linear dimensions after native and DXF reopening', () => {
  const editor = open(fixture([999, 'Drafting default', 2, 'opening dims']));
  assert.equal(editor.state.currentDimStyle, 'Opening Dims');
  const original = structuredClone(editor.getModelEntities()[0]);
  assert.deepEqual([original.start, original.end], [{x: 1, y: -2}, {x: 13, y: -2}]);
  for (const token of ['DIMLINEAR', '0,0', '48,0', '24,8']) ok(editor.execute(token));

  const checkDimension = drawing => {
    const dim = drawing.getModelEntities().find(entity => entity.type === 'DIMENSION');
    assert.equal(dim.style, 'Opening Dims');
    assert.deepEqual([dim.p1, dim.p2], [{x: 0, y: 0}, {x: 48, y: 0}]);
    const formatted = formatDimension(dim, drawing.state);
    assert.equal(formatted.measurement, 48);
    assert.equal(formatted.label, 'Opening 48.0 in');
    return dim;
  };
  const added = checkDimension(editor);
  ok(editor.undo());
  assert.deepEqual(editor.getModelEntities(), [original]);
  ok(editor.redo());
  assert.deepEqual(checkDimension(editor), added);

  const native = createEditor(JSON.parse(editor.serialize()));
  assert.equal(native.state.currentDimStyle, 'Opening Dims');
  assert.deepEqual(checkDimension(native), added);
  const exported = native.exportDXF();
  assert.deepEqual(readDXF(exported).header.$DIMSTYLE, [[2, 'Opening Dims']]);
  const reopened = open(exported);
  assert.equal(reopened.state.currentDimStyle, 'Opening Dims');
  assert.equal(reopened.state.settings.units, 'in');
  assert.deepEqual(reopened.getModelEntities()[0].start, original.start);
  assert.deepEqual(reopened.getModelEntities()[0].end, original.end);
  checkDimension(reopened);
  for (const token of ['DIMLINEAR', '0,12', '36,12', '18,20']) ok(reopened.execute(token));
  const next = reopened.getModelEntities().at(-1);
  assert.equal(next.style, 'Opening Dims');
  assert.equal(formatDimension(next, reopened.state).label, 'Opening 36.0 in');
});

test('absent, malformed and unresolved current dimension style declarations use Standard', () => {
  for (const groups of [undefined, [7, 'Opening Dims'], [2, 'Opening Dims', 2, 'Standard'], [2, 'Unknown']]) {
    const result = importDXF(fixture(groups));
    const drawing = JSON.parse(result.text);
    assert.equal(drawing.currentDimStyle, 'Standard');
    assert.deepEqual(drawing.dimStyles.map(style => style.name), ['Standard', 'Opening Dims']);
    assert.equal(result.report.warnings.some(item => item.message.includes('$DIMSTYLE')), groups !== undefined);
  }
});
