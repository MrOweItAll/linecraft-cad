import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor} from '../core.mjs';
import {importDXF, readDXF} from '../dwg-import.mjs';

function fixture(styleGroups) {
  const header = styleGroups === undefined ? [] : [9, '$TEXTSTYLE', ...styleGroups];
  return [
    0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1018',
    9, '$INSUNITS', 70, 1, ...header, 0, 'ENDSEC',
    0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'STYLE', 70, 1,
    0, 'STYLE', 5, '10', 2, 'Sheet Notes', 70, 0, 40, 3.125, 41, 1, 3, 'segoeui.ttf',
    0, 'ENDTAB', 0, 'ENDSEC',
    0, 'SECTION', 2, 'ENTITIES',
    0, 'TEXT', 5, '20', 8, '0', 10, 12, 20, -8, 30, 0, 40, 2, 50, 0,
    7, 'Standard', 1, 'Existing label', 0, 'ENDSEC', 0, 'EOF', '',
  ].join('\n');
}

const ok = result => assert.equal(result.ok, true, result.message);
const open = source => createEditor(JSON.parse(importDXF(source).text));
const textDetails = ({text, style, position, height, rotation}) => [text, style, position, height, rotation];

test('the DXF current text style controls new TEXT and survives native and DXF reopening', () => {
  const editor = open(fixture([999, 'Current drafting style', 7, 'sheet notes']));
  assert.equal(editor.state.currentTextStyle, 'Sheet Notes');
  const style = editor.state.textStyles.find(item => item.name === 'Sheet Notes');
  assert.equal(style.fontFamily, 'Segoe UI');
  const original = ['Existing label', 'Standard', {x: 12, y: -8}, 2, 0];
  const added = ['Door schedule', 'Sheet Notes', {x: 5, y: 6}, 3.125, 0];
  for (const token of ['TEXT', '5,6', '', '', 'Door schedule']) ok(editor.execute(token));
  assert.deepEqual(editor.getModelEntities().map(textDetails), [original, added]);
  ok(editor.undo());
  assert.deepEqual(editor.getModelEntities().map(textDetails), [original]);
  ok(editor.redo());
  assert.deepEqual(editor.getModelEntities().map(textDetails), [original, added]);

  const native = createEditor(JSON.parse(editor.serialize()));
  assert.equal(native.state.currentTextStyle, 'Sheet Notes');
  assert.deepEqual(native.getModelEntities().map(textDetails), [original, added]);
  const exported = native.exportDXF();
  assert.deepEqual(readDXF(exported).header.$TEXTSTYLE, [[7, 'Sheet Notes']]);
  const reopened = open(exported);
  assert.equal(reopened.state.currentTextStyle, 'Sheet Notes');
  assert.deepEqual(reopened.getModelEntities().map(textDetails), [original, added]);
  for (const token of ['TEXT', '8,9', '3', '0', 'Next note']) ok(reopened.execute(token));
  assert.deepEqual(textDetails(reopened.getModelEntities().at(-1)), ['Next note', 'Sheet Notes', {x: 8, y: 9}, 3, 0]);
});

test('absent, malformed or unresolved DXF current text styles keep Standard', () => {
  for (const groups of [undefined, [2, 'Sheet Notes'], [7, 'Sheet Notes', 7, 'Standard'], [7, 'Unavailable']]) {
    const imported = importDXF(fixture(groups));
    const editor = createEditor(JSON.parse(imported.text));
    assert.equal(editor.state.currentTextStyle, 'Standard');
    assert.deepEqual(editor.state.textStyles.map(style => style.name), ['Standard', 'Sheet Notes']);
    assert.equal(imported.report.warnings.some(item => item.message.includes('$TEXTSTYLE')), groups !== undefined);
  }
});
