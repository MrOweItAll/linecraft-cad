import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor, textLayout} from '../core.mjs';
import {importDXF, readDXF} from '../dwg-import.mjs';

const styleName = 'Sheet Notes';
const styleRecord = (name, fixed, last) => [
  0, 'STYLE', 2, name, 70, 0, 40, fixed, 41, 1,
  ...(last === undefined ? [] : [42, last]), 3, 'arial.ttf',
];

function fixture({fixed = 0, last, textSize}) {
  return [
    0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1018',
    9, '$INSUNITS', 70, 1, 9, '$TEXTSTYLE', 7, styleName,
    ...(textSize === undefined ? [] : [9, '$TEXTSIZE', ...textSize]),
    0, 'ENDSEC', 0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'STYLE', 70, 2,
    ...styleRecord(styleName, fixed, last), ...styleRecord('Other Notes', 0, 7),
    0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES',
    0, 'TEXT', 5, '20', 8, '0', 10, 12, 20, -8, 30, 0, 40, 2, 50, 0,
    7, styleName, 1, '30%%%÷100% | 12%%C | 45%%D | %%P2',
    0, 'ENDSEC', 0, 'EOF', '',
  ].join('\n');
}

function addText(editor, content, height = '') {
  for (const token of ['TEXT', '5,6', height, '', content]) {
    const result = editor.execute(token);
    assert.equal(result.ok, true, result.message);
  }
  return editor.getModelEntities().at(-1);
}

const details = ({text, style, position, height, rotation}) => ({text, style, position, height, rotation});
const expectedOriginal = {
  text: '30%÷100% | 12Ø | 45° | ±2', style: styleName, position: {x: 12, y: -8}, height: 2, rotation: 0,
};
const open = source => createEditor(JSON.parse(importDXF(source).text));
const dxfStyleGroup = (dxf, name, code) => dxf.records
  .find(record => record.type === 'STYLE' && record.groups.some(([g, value]) => g === 2 && value === name))
  .groups.find(([g]) => g === code)?.[1];

for (const [fixed, expectedHeight] of [[0, 4.25], [3.125, 3.125]]) {
  test(`DXF text defaults roundtrip for a ${fixed ? 'fixed' : 'variable'} style`, () => {
    const editor = open(fixture({fixed, last: 9.5, textSize: [999, 'Default', 40, 4.25]}));
    assert.equal(editor.state.currentTextStyle, styleName);
    assert.equal(editor.state.settings.units, 'in');
    const [original] = editor.getModelEntities();
    assert.deepEqual(details(original), expectedOriginal);
    assert.equal(textLayout(original, editor.state).lines[0].text, expectedOriginal.text);
    const newNote = details(addText(editor, 'Draft 10%'));
    assert.deepEqual(newNote, {
      text: 'Draft 10%', style: styleName, position: {x: 5, y: 6}, height: expectedHeight, rotation: 0,
    });
    assert.equal(editor.undo().ok, true);
    assert.deepEqual(editor.getModelEntities().map(details), [expectedOriginal]);
    assert.equal(editor.redo().ok, true);

    const native = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(native.getModelEntities().map(details), [expectedOriginal, newNote]);
    assert.equal(native.state.textStyles.find(style => style.name === styleName).dxfLastHeight, 9.5);
    const out = native.exportDXF();
    const dxf = readDXF(out);
    assert.deepEqual(dxf.header.$TEXTSIZE, [[40, '4.25']]);
    assert.equal(dxfStyleGroup(dxf, styleName, 40), String(fixed));
    assert.equal(dxfStyleGroup(dxf, styleName, 42), fixed ? '9.5' : '4.25');
    assert.equal(dxfStyleGroup(dxf, 'Other Notes', 42), '7');
    const reopened = open(out);
    assert.equal(reopened.state.settings.units, 'in');
    assert.deepEqual(reopened.getModelEntities().map(details), [expectedOriginal, newNote]);
    assert.equal(addText(reopened, 'After reopening').height, expectedHeight);
    assert.equal(addText(reopened, 'Explicit height', '6').height, 6);
  });
}

test('missing or malformed DXF text defaults keep a usable annotation style', () => {
  for (const [textSize, last, expected] of [
    [undefined, 6, 6],
    [[70, 12], 6, 6],
    [[40, 7, 40, 12], 6, 6],
    [[40, '-1'], 6, 6],
    [[40, '0x10'], 6, 6],
    [undefined, 0, 2.5],
    [undefined, undefined, 2.5],
  ]) {
    const imported = importDXF(fixture({last, textSize}));
    const editor = createEditor(JSON.parse(imported.text));
    assert.equal(imported.report.warnings.some(warning => warning.message.includes('$TEXTSIZE')), textSize !== undefined);
    assert.equal(editor.state.currentTextStyle, styleName);
    assert.equal(addText(editor, 'Default height').height, expected);
  }
  const invalidStyle = importDXF(fixture({fixed: 'invalid', last: 'invalid', textSize: [40, 4.25]}));
  assert.equal(invalidStyle.report.warnings.some(warning => warning.message.includes('STYLE contains an invalid height')), true);
  assert.equal(addText(createEditor(JSON.parse(invalidStyle.text)), 'Valid drawing default').height, 4.25);
});

test('a native text-style default survives DXF export and reopen', () => {
  const editor = createEditor();
  assert.equal(editor.updateTextStyle(styleName, {defaultHeight: 5.5}).ok, true);
  assert.equal(editor.updateDrawingSettings({currentTextStyle: styleName}).ok, true);
  assert.equal(addText(editor, 'Before exchange').height, 5.5);
  const out = editor.exportDXF();
  assert.equal(dxfStyleGroup(readDXF(out), styleName, 40), '0');
  assert.equal(addText(open(out), 'After exchange').height, 5.5);
});

test('editing an inactive variable style retains its new default after exchange', () => {
  const editor = open(fixture({last: 9.5, textSize: [40, 4.25]}));
  assert.equal(editor.updateTextStyle('Other Notes', {defaultHeight: 8}).ok, true);
  assert.equal(editor.undo().ok, true);
  assert.equal(editor.redo().ok, true);
  const reopened = open(editor.exportDXF());
  assert.equal(reopened.updateDrawingSettings({currentTextStyle: 'Other Notes'}).ok, true);
  assert.equal(addText(reopened, 'Other note').height, 8);
});

test('clipboard accepts matching text styles with different DXF exchange metadata', () => {
  const source = createEditor();
  addText(source, 'Copied note');
  const reopened = open(source.exportDXF());
  reopened.select([reopened.getModelEntities()[0].id]);
  assert.equal(reopened.copySelection({x: 5, y: 6}).ok, true);
  const target = createEditor();
  assert.equal(target.setClipboard(reopened.getClipboard()).ok, true);
  for (const token of ['PASTECLIP', '12,15']) assert.equal(target.execute(token).ok, true);
  assert.equal(target.getModelEntities()[0].text, 'Copied note');
});
