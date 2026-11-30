import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor} from '../core.mjs';
import {importDXF, readDXF} from '../dwg-import.mjs';
import {viewportOnlyDXF} from './viewport-only-fixture.mjs';

const openDXF = source => createEditor(JSON.parse(importDXF(source).text));
const ok = result => assert.equal(result.ok, true, result.message);
const lineDetails = ({layer, start, end}) => [layer, start.x, start.y, end.x, end.y];

test('ordinary DXF exchange retains the current layer after editing a drawing with model and paper lines', () => {
  const fixture = viewportOnlyDXF({sentinel: true, navigationOnly: true, overall: false})
    .replace('9\n$INSUNITS\n70\n4\n', '9\n$INSUNITS\n70\n1\n9\n$CLAYER\n8\nA-WALL\n')
    .replace('70\n1\n0\nLAYER\n5\n21\n', '70\n2\n0\nLAYER\n5\n21\n')
    .replace('6\nCONTINUOUS\n0\nENDTAB\n', '6\nCONTINUOUS\n0\nLAYER\n5\n22\n330\n20\n100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n2\nA-WALL\n70\n0\n62\n7\n6\nCONTINUOUS\n0\nENDTAB\n');
  const editor = openDXF(fixture);
  assert.equal(editor.state.settings.units, 'in');
  assert.equal(editor.state.currentLayer, 'A-WALL');
  ok(editor.renameLayer('A-WALL', 'A-Wall-Draft'));
  ok(editor.setSpace('model', null));

  const originalModel = ['0', -20, 15, 80, 15];
  const originalPaper = ['0', 10, 20, 20, 20];
  const addedModel = ['A-Wall-Draft', 3, 2, 51, 2];
  for (const token of ['LINE', '3,2', '51,2', '']) ok(editor.execute(token));
  const added = editor.getModelEntities().find(entity => entity.layer === 'A-Wall-Draft');
  assert.deepEqual(lineDetails(added), addedModel);
  ok(editor.undo());
  assert.deepEqual(editor.getModelEntities().map(lineDetails), [originalModel]);
  ok(editor.redo());
  assert.deepEqual(editor.getModelEntities().find(entity => entity.id === added.id), added);

  const native = createEditor(JSON.parse(editor.serialize()));
  assert.equal(native.state.currentLayer, 'A-Wall-Draft');
  assert.deepEqual(native.getModelEntities().map(lineDetails), [originalModel, addedModel]);
  const exported = native.exportDXF();
  assert.deepEqual(readDXF(exported).header.$CLAYER, [[8, 'A-Wall-Draft']]);

  const reopened = openDXF(exported);
  assert.equal(reopened.state.currentLayer, 'A-Wall-Draft');
  assert.equal(reopened.state.settings.units, 'in');
  const sheet = reopened.state.layouts.find(layout => layout.name === 'Sheet A');
  assert.deepEqual(reopened.getPaperEntities(sheet.id).map(lineDetails), [originalPaper]);
  assert.deepEqual(reopened.getModelEntities().map(lineDetails), [originalModel, addedModel]);

  ok(reopened.setSpace('model', null));
  for (const token of ['LINE', '5,4', '17,4', '']) ok(reopened.execute(token));
  const next = reopened.getModelEntities().find(entity => entity.start.x === 5);
  assert.deepEqual(lineDetails(next), ['A-Wall-Draft', 5, 4, 17, 4]);
});

test('DXF writes an unused current layer and keeps layer 0 implicit', () => {
  const editor = createEditor();
  ok(editor.addLayer('A-Notes'));
  assert.equal(readDXF(editor.exportDXF()).header.$CLAYER, undefined);
  ok(editor.setCurrentLayer('A-Notes'));
  const output = readDXF(editor.exportDXF());
  assert.deepEqual(output.header.$CLAYER, [[8, 'A-Notes']]);
  assert.ok(output.records.some(record => record.type === 'LAYER'
    && record.groups.some(([code, value]) => code === 2 && value === 'A-Notes')));
});
