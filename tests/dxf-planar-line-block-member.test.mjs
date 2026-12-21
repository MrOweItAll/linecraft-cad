import assert from 'node:assert/strict';
import test from 'node:test';
import {arcPoint, createEditor, entityEdges, expandedInsertEntities, visibleInsertEntities} from '../core.mjs';
import {importDXF, readDXF} from '../dwg-import.mjs';
import {buildPlotHTML} from '../plot-document.mjs';

const record = (type, ...values) => [[0, type], ...values];
const field = (row, code) => row.groups.find(([tag]) => tag === code)?.[1];
const create = result => createEditor(JSON.parse(result.text));
const references = editor => editor.getModelEntities().filter(row => row.type === 'INSERT');
const expansion = result => result.report.warnings.find(row => row.message.includes('Ordinary blocks are expanded'));
const firstText = 'FIRST{\\C256;LAYER}';
const secondText = 'SECOND{\\OOVER\\o}';

function drawing(lineProperties = [], {
  lineLayer = 'Geometry', lineOwner = 'B0', lineFirst = false, malformed = false,
  hostAci = 3, textByBlock = true, insertWeight, hostWeight, memberWeight,
  hostLinetype = 'CONTINUOUS', memberLinetype = 'CONTINUOUS', insertLinetype, circle = false,
  radius = 3, arcAngles, polyline,
} = {}) {
  const angleGroups = arcAngles?.flatMap((value, index) => value === undefined ? [] : [[50 + index, value]]) ?? [];
  const companion = polyline
    ? record('LWPOLYLINE', [330, lineOwner], [8, lineLayer], ...lineProperties, ...polyline)
    : circle || arcAngles
    ? record(arcAngles ? 'ARC' : 'CIRCLE', [330, lineOwner], [8, lineLayer], [10, 12], [20, 22], [40, radius],
      ...angleGroups, ...lineProperties)
    : record('LINE', [330, lineOwner], [8, lineLayer], [10, 10], [20, 20], [11, 14], [21, 20], ...lineProperties);
  const first = record('MTEXT', [330, 'B0'], [8, 'First'], [62, textByBlock ? 0 : 256], [10, 12], [20, 23], [40, 2.5], [41, 100], [71, 1], [1, firstText]);
  const second = record('MTEXT', [330, 'B0'], [8, 'Second'], [10, 15], [20, 32], [40, 2.5], [41, 100], [71, 1], [1, malformed ? 'UNBALANCED{' : secondText]);
  return [
    ...record('SECTION', [2, 'HEADER'], [9, '$ACADVER'], [1, 'AC1027'], [9, '$INSUNITS'], [70, 1]), ...record('ENDSEC'),
    ...record('SECTION', [2, 'TABLES']), ...record('TABLE', [2, 'LAYER'], [70, 4]),
    ...record('LAYER', [2, 'First'], [70, 0], [62, 4], [6, 'CONTINUOUS']),
    ...record('LAYER', [2, 'Second'], [70, 0], [62, 6], [6, 'CONTINUOUS']),
    ...record('LAYER', [2, 'Geometry'], [70, 0], [62, 1], [6, memberLinetype],
      ...(memberWeight === undefined ? [] : [[370, memberWeight]])),
    ...record('LAYER', [2, 'Host'], [70, 0], [62, hostAci], [6, hostLinetype],
      ...(hostWeight === undefined ? [] : [[370, hostWeight]])), ...record('ENDTAB'), ...record('ENDSEC'),
    ...record('SECTION', [2, 'BLOCKS']), ...record('BLOCK', [2, 'Mixed'], [330, 'B0'], [70, 0], [10, 10], [20, 20]),
    ...(lineFirst ? [...companion, ...first, ...second] : [...first, ...second, ...companion]),
    ...record('ENDBLK'), ...record('ENDSEC'), ...record('SECTION', [2, 'ENTITIES']),
    ...record('INSERT', [2, 'Mixed'], [8, 'Host'], [420, 0x224466], [10, 30], [20, 0],
      ...(insertWeight === undefined ? [] : [[370, insertWeight]]),
      ...(insertLinetype === undefined ? [] : [[6, insertLinetype]])),
    ...record('INSERT', [2, 'Mixed'], [8, 'Host'], [10, 30], [20, 30], [41, 2], [42, 2], [43, 2], [50, 90]),
    ...record('LINE', [10, -12], [20, -10], [11, -7], [21, -8]), ...record('ENDSEC'), ...record('EOF'),
  ].flat().join('\n') + '\n';
}

test('the owned planar LINE retains its local endpoints, properties and order through edit and exchange', () => {
  const imported = importDXF(drawing([[6, 'HIDDEN'], [370, 35], [420, 0x112233]], {lineFirst: true}));
  assert.equal(expansion(imported), undefined);
  assert.equal(imported.report.unsupportedEntities, 0);
  const editor = create(imported);
  assert.equal(editor.state.blocks.length, 1);
  const [definition] = editor.state.blocks;
  const [line, first, second] = definition.entities;
  assert.deepEqual(definition.entities.map(row => row.type), ['LINE', 'MTEXT', 'MTEXT']);
  assert.deepEqual([first.richText.source, second.richText.source], [firstText, secondText]);
  assert.deepEqual(line, {
    type: 'LINE', layer: 'Geometry', start: {x: 0, y: 0}, end: {x: 4, y: 0},
    color: '#112233', colorSource: 'true-color', linetype: 'hidden', lineweight: 0.35,
  });
  const original = structuredClone(references(editor));
  assert.equal(original.length, 2);
  assert.equal(editor.getModelEntities().filter(row => row.type === 'LINE').length, 1);
  assert.deepEqual(original.map(ref => {
    const child = expandedInsertEntities(ref, editor.state)[0];
    return [child.start, child.end];
  }), [[{x: 30, y: 0}, {x: 34, y: 0}], [{x: 30, y: 30}, {x: 30, y: 38}]]);

  editor.select([original[0].id]);
  for (const token of ['MOVE', '0,0', '5,-3']) assert.equal(editor.execute(token).ok, true, token);
  const moved = structuredClone(references(editor));
  assert.deepEqual(moved[0].position, {x: 35, y: -3});
  assert.equal(editor.undo().ok, true);
  assert.deepEqual(references(editor), original);
  assert.equal(editor.redo().ok, true);
  assert.deepEqual(references(editor), moved);
  const reopened = createEditor(JSON.parse(editor.serialize()));
  assert.deepEqual(reopened.state.blocks, [definition]);
  const wire = reopened.exportDXF();
  const records = readDXF(wire).records;
  assert.ok(records.some(row => row.type === 'LTYPE' && field(row, 2) === 'HIDDEN'));
  const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
  const members = records.filter(row => ['LINE', 'MTEXT'].includes(row.type) && field(row, 330) === field(owner, 5));
  assert.deepEqual(members.map(row => row.type), ['LINE', 'MTEXT', 'MTEXT']);
  assert.deepEqual([6, 8, 370, 420].map(code => field(members[0], code)), ['HIDDEN', 'Geometry', '35', '1122867']);
  const received = create(importDXF(wire));
  assert.deepEqual(received.state.blocks, [{...definition, base: {x: 0, y: 0}}]);
  assert.deepEqual(references(received), moved);
  assert.equal(received.updateLayer('Geometry', {visible: false}).ok, true);
  assert.deepEqual(visibleInsertEntities(moved[1], received.state).map(row => row.type), ['MTEXT', 'MTEXT']);
});

test('named-layer LINE ByLayer and adaptive ACI 7 remain editable color modes', () => {
  for (const [groups, color, source, exported] of [
    [[], undefined, undefined, undefined],
    [[[62, 7]], '#ffffff', 'aci-7', '7'],
  ]) {
    const editor = create(importDXF(drawing(groups)));
    const line = editor.state.blocks[0].entities.at(-1);
    assert.equal(line.layer, 'Geometry');
    assert.equal(line.color, color);
    assert.equal(line.colorSource, source);
    const records = readDXF(editor.exportDXF()).records;
    const wireLine = records.find(row => row.type === 'LINE' && field(row, 8) === 'Geometry');
    assert.equal(field(wireLine, 62), exported);
    assert.equal(field(wireLine, 420), undefined);
  }
});

test('a named-layer ByBlock LINE inherits insertion color while keeping its own visibility and DXF owner', () => {
  const editor = create(importDXF(drawing([[62, 0], [6, 'HIDDEN'], [370, 35]], {hostAci: 7})));
  assert.equal(editor.state.blocks.length, 1);
  const [definition] = editor.state.blocks;
  const line = definition.entities.at(-1);
  assert.deepEqual(line, {
    type: 'LINE', layer: 'Geometry', start: {x: 0, y: 0}, end: {x: 4, y: 0},
    colorSource: 'byblock', linetype: 'hidden', lineweight: 0.35,
  });
  const colors = target => references(target).map(ref => {
    const child = expandedInsertEntities(ref, target.state).at(-1);
    return [child.layer, child.color, child.colorSource];
  });
  const expected = [['Geometry', '#224466', 'true-color'], ['Geometry', '#ffffff', 'aci-7']];
  assert.deepEqual(colors(editor), expected);
  const plot = buildPlotHTML([{title: 'ByBlock LINE', text: editor.serialize()}], {options: {colorMode: 'color'}}).previewSVG;
  const groups = [...plot.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">/g)];
  assert.deepEqual(references(editor).map(ref => groups.find(group => group[2] === ref.id + '/2')[1]), ['#224466', '#000000']);

  assert.equal(editor.updateLayer('Host', {color: '#663399'}).ok, true);
  assert.deepEqual(colors(editor).map(row => row[1]), ['#224466', '#663399']);
  assert.equal(editor.undo().ok, true);
  assert.deepEqual(colors(editor), expected);
  assert.equal(editor.redo().ok, true);
  const reopened = createEditor(JSON.parse(editor.serialize()));
  assert.deepEqual(reopened.state.blocks, [definition]);
  const wire = reopened.exportDXF();
  const records = readDXF(wire).records;
  const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
  const wireLine = records.find(row => row.type === 'LINE' && field(row, 330) === field(owner, 5));
  assert.deepEqual([8, 62, 420].map(code => field(wireLine, code)), ['Geometry', '0', undefined]);
  const received = create(importDXF(wire));
  assert.deepEqual(received.state.blocks[0].entities.at(-1), line);
  assert.deepEqual(colors(received).map(row => row[1]), ['#224466', '#663399']);
  assert.equal(received.updateLayer('Geometry', {visible: false}).ok, true);
  assert.ok(references(received).every(ref => visibleInsertEntities(ref, received.state).every(child => child.type !== 'LINE')));

  const topLevel = JSON.parse(reopened.serialize());
  topLevel.entities.push({...line, id: 'outside-block'});
  assert.throws(() => createEditor(topLevel), /Invalid entity color-source metadata/);
});

test('a layer-0 ByLayer LINE uses the effective layer color through edit and exchange', () => {
  for (const colorGroups of [[], [[62, 256]]]) {
    const editor = create(importDXF(drawing([[6, 'HIDDEN'], [370, 35], ...colorGroups], {lineLayer: '0', insertWeight: 50})));
    assert.equal(editor.state.blocks.length, 1);
    const [definition] = editor.state.blocks;
    const line = definition.entities.at(-1);
    assert.deepEqual(line, {
      type: 'LINE', layer: '0', start: {x: 0, y: 0}, end: {x: 4, y: 0},
      colorSource: 'bylayer', linetype: 'hidden', lineweight: 0.35,
    });
    const [first] = references(editor);
    assert.equal(first.color, '#224466');
    assert.equal(first.lineweight, 0.5);
    assert.deepEqual(expandedInsertEntities(first, editor.state).at(-1), {
      type: 'LINE', id: first.id + '/2', layer: 'Host', start: {x: 30, y: 0}, end: {x: 34, y: 0},
      linetype: 'hidden', lineweight: 0.35,
    });
    const plotColors = target => {
      const plot = buildPlotHTML([{title: 'Layer-0 ByLayer LINE', text: target.serialize()}], {options: {colorMode: 'color'}}).previewSVG;
      const groups = [...plot.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">/g)];
      return references(target).map(ref => groups.find(group => group[2] === ref.id + '/2')[1]);
    };
    assert.deepEqual(plotColors(editor), ['#00ff00', '#00ff00']);
    assert.equal(editor.updateLayer('Host', {color: '#663399'}).ok, true);
    assert.deepEqual(plotColors(editor), ['#663399', '#663399']);
    assert.equal(editor.undo().ok, true);
    assert.deepEqual(plotColors(editor), ['#00ff00', '#00ff00']);
    assert.equal(editor.redo().ok, true);
    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition]);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireLine = records.find(row => row.type === 'LINE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 62, 370, 420].map(code => field(wireLine, code)), ['0', '256', '35', undefined]);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), line);
    assert.deepEqual(plotColors(received), ['#663399', '#663399']);
    const expanded = expandedInsertEntities(references(received)[1], received.state).at(-1);
    assert.deepEqual([expanded.start, expanded.end], [{x: 30, y: 30}, {x: 30, y: 38}]);
    assert.equal(expanded.layer, 'Host');
    assert.equal(expanded.colorSource, undefined);
    assert.equal(expanded.color, undefined);
    assert.equal(expanded.lineweight, 0.35);
  }
});

function plottedWidths(target) {
  const svg = buildPlotHTML([{title: 'Owned LINE weights', text: target.serialize()}], {options: {lineweights: true}}).previewSVG;
  const groups = [...svg.matchAll(/<g color="[^"]+" data-entity="([^"]+)">(.*?)<\/g>/g)];
  return references(target).map(ref => Number(groups.find(group => group[1] === ref.id + '/2')[2].match(/stroke-width="([^"]+)"/)[1]));
}

test('layer-0 LINE ByLayer and ByBlock lineweights retain distinct inheritance through edit and exchange', () => {
  for (const [label, lineweightGroups, source, wireWeight, before, after] of [
    ['default ByLayer', [], 'bylayer', '-1', [0.7, 0.7], [0.9, 0.9]],
    ['explicit ByLayer', [[370, -1]], 'bylayer', '-1', [0.7, 0.7], [0.9, 0.9]],
    ['ByBlock', [[370, -2]], undefined, '-2', [0.5, 0.7], [0.5, 0.9]],
  ]) {
    const editor = create(importDXF(drawing(lineweightGroups, {lineLayer: '0', insertWeight: 50, hostWeight: 70})));
    assert.equal(editor.state.blocks.length, 1, label);
    const [definition] = editor.state.blocks;
    const line = definition.entities.at(-1);
    assert.equal(line.lineweightSource, source, label);
    assert.equal(line.lineweight, undefined, label);
    assert.deepEqual(plottedWidths(editor), before, label);
    assert.equal(editor.updateLayer('Host', {lineweight: 0.9}).ok, true, label);
    assert.deepEqual(plottedWidths(editor), after, label);
    assert.equal(editor.undo().ok, true, label);
    assert.deepEqual(plottedWidths(editor), before, label);
    assert.equal(editor.redo().ok, true, label);
    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition], label);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireLine = records.find(row => row.type === 'LINE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 62, 370].map(code => field(wireLine, code)), ['0', '256', wireWeight], label);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), line, label);
    assert.deepEqual(plottedWidths(received), after, label);
    assert.ok(references(received).every(ref => expandedInsertEntities(ref, received.state).at(-1).lineweightSource === undefined));
    if (source === 'bylayer') {
      const invalid = JSON.parse(reopened.serialize());
      invalid.blocks[0].entities.at(-1).lineweight = 0.35;
      assert.throws(() => createEditor(invalid), /Invalid entity lineweight-source metadata/);
    }
  }
});

test('a layer-0 ByBlock LINE keeps insertion paint and its independent lineweight mode through exchange', () => {
  const plotStyles = target => {
    const svg = buildPlotHTML([{title: 'Layer-0 ByBlock LINE', text: target.serialize()}], {options: {colorMode: 'color', lineweights: true}}).previewSVG;
    const groups = [...svg.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">(.*?)<\/g>/g)];
    return references(target).map(ref => {
      const group = groups.find(row => row[2] === ref.id + '/2');
      return [group[1], Number(group[3].match(/stroke-width="([^"]+)"/)[1])];
    });
  };
  for (const [label, wireWeight, weights] of [
    ['ByLayer', -1, [0.7, 0.7]], ['ByBlock', -2, [0.5, 0.7]], ['explicit', 35, [0.35, 0.35]],
  ]) {
    const editor = create(importDXF(drawing([[62, 0], [370, wireWeight], [6, 'HIDDEN']], {
      lineLayer: '0', insertWeight: 50, hostWeight: 70, hostAci: 7,
    })));
    assert.equal(editor.state.blocks.length, 1, label);
    const [definition] = editor.state.blocks;
    const line = definition.entities.at(-1);
    assert.equal(line.layer, '0');
    assert.equal(line.colorSource, 'byblock');
    assert.equal(line.color, undefined);
    const [first, second] = references(editor);
    const expanded = [first, second].map(ref => expandedInsertEntities(ref, editor.state).at(-1));
    assert.deepEqual(expanded.map(row => [row.layer, row.color, row.colorSource]), [
      ['Host', '#224466', 'true-color'], ['Host', '#ffffff', 'aci-7'],
    ]);
    const expected = [['#224466', weights[0]], ['#000000', weights[1]]];
    const edited = [['#224466', weights[0]], ['#663399', weights[1]]];
    assert.deepEqual(plotStyles(editor), expected, label);
    assert.equal(editor.updateLayer('Host', {color: '#663399'}).ok, true, label);
    assert.deepEqual(plotStyles(editor), edited, label);
    assert.equal(editor.undo().ok, true, label);
    assert.deepEqual(plotStyles(editor), expected, label);
    assert.equal(editor.redo().ok, true, label);
    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition]);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireLine = records.find(row => row.type === 'LINE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 62, 370, 420].map(code => field(wireLine, code)), ['0', '0', String(wireWeight), undefined], label);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), line, label);
    assert.deepEqual(plotStyles(received), edited, label);
  }
});

test('layer-0 LINE explicit white and adaptive ACI 7 retain distinct paint and owner on conflicting inserts', () => {
  const plotStyles = target => {
    const svg = buildPlotHTML([{title: 'Layer-0 explicit LINE colors', text: target.serialize()}], {options: {colorMode: 'color', lineweights: true}}).previewSVG;
    const groups = [...svg.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">(.*?)<\/g>/g)];
    return references(target).map(ref => {
      const group = groups.find(row => row[2] === ref.id + '/2');
      return [group[1], Number(group[3].match(/stroke-width="([^"]+)"/)[1])];
    });
  };
  for (const [source, colorGroup, plotInk, wireWeight, weights] of [
    ['true-color', [420, 0xffffff], '#ffffff', -1, [0.7, 0.7]],
    ['aci-7', [62, 7], '#000000', -2, [0.5, 0.7]],
  ]) {
    const editor = create(importDXF(drawing([colorGroup, [370, wireWeight], [6, 'HIDDEN']], {
      lineLayer: '0', insertWeight: 50, hostWeight: 70,
    })));
    assert.equal(editor.state.blocks.length, 1, source);
    const [definition] = editor.state.blocks;
    const line = definition.entities.at(-1);
    assert.deepEqual([line.layer, line.color, line.colorSource], ['0', '#ffffff', source]);
    assert.deepEqual(references(editor).map(ref => {
      const child = expandedInsertEntities(ref, editor.state).at(-1);
      return [child.layer, child.color, child.colorSource];
    }), [['Host', '#ffffff', source], ['Host', '#ffffff', source]]);
    const expected = weights.map(weight => [plotInk, weight]);
    assert.deepEqual(plotStyles(editor), expected);
    assert.equal(editor.updateLayer('Host', {color: '#663399'}).ok, true);
    assert.deepEqual(plotStyles(editor), expected);
    assert.equal(editor.undo().ok, true);
    assert.deepEqual(plotStyles(editor), expected);
    assert.equal(editor.redo().ok, true);
    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition]);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireLine = records.find(row => row.type === 'LINE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 370, colorGroup[0]].map(code => field(wireLine, code)), ['0', String(wireWeight), String(colorGroup[1])]);
    assert.equal(field(wireLine, colorGroup[0] === 420 ? 62 : 420), undefined);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), line);
    assert.deepEqual(plotStyles(received), expected);
    assert.equal(received.updateLayer('Host', {visible: false}).ok, true);
    assert.ok(references(received).every(ref => visibleInsertEntities(ref, received.state).every(child => child.type !== 'LINE')));
  }
});

function plottedDashes(target) {
  const svg = buildPlotHTML([{title: 'Owned LINE linetype', text: target.serialize()}], {options: {colorMode: 'color'}}).previewSVG;
  const groups = [...svg.matchAll(/<g color="[^"]+" data-entity="([^"]+)">(.*?)<\/g>/g)];
  return references(target).map(ref => groups.find(group => group[1] === ref.id + '/2')[2].match(/stroke-dasharray="([^"]+)"/)?.[1]);
}

test('a named-layer ByBlock LINE follows the INSERT linetype through edit, save and DXF exchange', () => {
  const editor = create(importDXF(drawing([[6, 'BYBLOCK'], [370, 35]], {
    hostLinetype: 'DASHED', memberLinetype: 'HIDDEN', insertLinetype: 'CENTER',
  })));
  assert.equal(editor.state.blocks.length, 1);
  const [definition] = editor.state.blocks;
  const line = definition.entities.at(-1);
  assert.deepEqual([line.layer, line.linetype, line.linetypeSource], ['Geometry', undefined, 'byblock']);
  const patterns = target => references(target).map(ref => {
    const child = expandedInsertEntities(ref, target.state).at(-1);
    assert.equal(child.layer, 'Geometry');
    assert.equal(child.linetypeSource, undefined);
    assert.equal(child.lineweight, 0.35);
    return child.linetype;
  });
  assert.deepEqual(patterns(editor), ['center', 'dashed']);
  assert.deepEqual(plottedDashes(editor), ['8 2 1 2', '4 2']);
  assert.equal(editor.updateLayer('Host', {linetype: 'continuous'}).ok, true);
  assert.deepEqual(patterns(editor), ['center', 'continuous']);
  assert.deepEqual(plottedDashes(editor), ['8 2 1 2', undefined]);
  assert.equal(editor.undo().ok, true);
  assert.deepEqual(patterns(editor), ['center', 'dashed']);
  assert.equal(editor.redo().ok, true);
  const reopened = createEditor(JSON.parse(editor.serialize()));
  assert.deepEqual(reopened.state.blocks, [definition]);
  const invalid = JSON.parse(reopened.serialize());
  invalid.blocks[0].entities.at(-1).linetype = 'hidden';
  assert.throws(() => createEditor(invalid), /Invalid entity linetype-source metadata/);
  const wire = reopened.exportDXF();
  const records = readDXF(wire).records;
  const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
  const wireLine = records.find(row => row.type === 'LINE' && field(row, 330) === field(owner, 5));
  assert.deepEqual([8, 6, 370].map(code => field(wireLine, code)), ['Geometry', 'BYBLOCK', '35']);
  assert.ok(records.some(row => row.type === 'LTYPE' && field(row, 2) === 'BYBLOCK'));
  const received = create(importDXF(wire));
  assert.deepEqual(received.state.blocks[0].entities.at(-1), line);
  assert.deepEqual(patterns(received), ['center', 'continuous']);
  assert.deepEqual(plottedDashes(received), ['8 2 1 2', undefined]);
  assert.equal(received.updateLayer('Geometry', {visible: false}).ok, true);
  assert.ok(references(received).every(ref => visibleInsertEntities(ref, received.state).every(child => child.type !== 'LINE')));
});

test('layer-0 LINE ByLayer and ByBlock linetypes remain distinct through edit and DXF exchange', () => {
  for (const [label, groups, stored, overrides, before, after] of [
    ['default ByLayer', [], undefined, [undefined, undefined], ['4 2', '4 2'], ['2 1', '2 1']],
    ['explicit ByLayer', [[6, 'BYLAYER']], undefined, [undefined, undefined], ['4 2', '4 2'], ['2 1', '2 1']],
    ['ByBlock', [[6, 'BYBLOCK']], 'byblock', ['center', 'dashed'], ['8 2 1 2', '4 2'], ['8 2 1 2', '2 1']],
  ]) {
    const editor = create(importDXF(drawing(groups, {
      lineLayer: '0', insertLinetype: 'CENTER', hostLinetype: 'DASHED', insertWeight: 50, hostWeight: 70,
    })));
    assert.equal(editor.state.blocks.length, 1, label);
    const [definition] = editor.state.blocks;
    const line = definition.entities.at(-1);
    assert.deepEqual([line.layer, line.linetype, line.linetypeSource, line.colorSource, line.lineweightSource],
      ['0', undefined, stored, 'bylayer', 'bylayer'], label);
    assert.deepEqual(references(editor).map(ref => {
      const child = expandedInsertEntities(ref, editor.state).at(-1);
      assert.deepEqual([child.layer, child.color, child.lineweight, child.linetypeSource], ['Host', undefined, undefined, undefined]);
      return child.linetype;
    }), overrides, label);
    assert.deepEqual(plottedDashes(editor), before, label);
    assert.equal(editor.updateLayer('Host', {linetype: 'hidden'}).ok, true, label);
    assert.deepEqual(plottedDashes(editor), after, label);
    assert.equal(editor.undo().ok, true, label);
    assert.deepEqual(plottedDashes(editor), before, label);
    assert.equal(editor.redo().ok, true, label);
    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition], label);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireLine = records.find(row => row.type === 'LINE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 6, 62, 370].map(code => field(wireLine, code)),
      ['0', stored === 'byblock' ? 'BYBLOCK' : undefined, '256', '-1'], label);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), line, label);
    assert.deepEqual(plottedDashes(received), after, label);
  }
});

test('a named-layer ByBlock LINE follows the INSERT weight through edit and exchange', () => {
  for (const [label, groups, source, wireWeight, before, after] of [
    ['default ByLayer', [], undefined, '-1', [0.25, 0.25], [0.25, 0.25]],
    ['explicit ByLayer', [[370, -1]], undefined, '-1', [0.25, 0.25], [0.25, 0.25]],
    ['ByBlock', [[370, -2]], 'byblock', '-2', [0.5, 0.7], [0.5, 0.9]],
  ]) {
    const editor = create(importDXF(drawing(groups, {insertWeight: 50, hostWeight: 70, memberWeight: 25})));
    assert.equal(editor.state.blocks.length, 1, label);
    const [definition] = editor.state.blocks;
    const line = definition.entities.at(-1);
    assert.deepEqual([line.layer, line.lineweight, line.lineweightSource], ['Geometry', undefined, source], label);
    assert.deepEqual(plottedWidths(editor), before, label);
    assert.equal(editor.updateLayer('Host', {lineweight: 0.9}).ok, true, label);
    assert.deepEqual(plottedWidths(editor), after, label);
    assert.equal(editor.undo().ok, true, label);
    assert.deepEqual(plottedWidths(editor), before, label);
    assert.equal(editor.redo().ok, true, label);
    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition], label);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireLine = records.find(row => row.type === 'LINE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 370].map(code => field(wireLine, code)), ['Geometry', wireWeight], label);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), line, label);
    assert.deepEqual(plottedWidths(received), after, label);
    assert.ok(references(received).every(ref => {
      const expanded = expandedInsertEntities(ref, received.state).at(-1);
      return expanded.layer === 'Geometry' && expanded.lineweightSource === undefined;
    }));
  }
});

test('unsupported LINE properties and malformed peers preserve whole-definition fallback', () => {
  for (const [label, groups, options] of [
    ['nonplanar', [[31, 2]], {}],
    ['scaled dash pattern', [[48, 2]], {}],
    ['unrepresented custom linetype', [[6, 'LC-CUSTOM']], {}],
    ['default drawing lineweight sentinel on a named layer', [[370, -3]], {}],
    ['unrepresentable lineweight', [[370, 33]], {}],
    ['unrepresented ACI 2 on layer zero', [[62, 2]], {lineLayer: '0'}],
    ['combined ByBlock and true-color groups', [[62, 0], [420, 0x112233]], {}],
    ['opaque attributes', [[1001, 'APP'], [1000, 'metadata']], {}],
    ['repeated endpoint', [[11, 15]], {}],
    ['layer-0 LINE with default drawing lineweight sentinel', [[370, -3]], {lineLayer: '0'}],
    ['layer-0 LINE with unrepresented linetype', [[6, 'LC-CUSTOM'], [370, 35]], {lineLayer: '0'}],
    ['layer-0 LINE with out-of-range RGB', [[370, 35], [420, 0x1000000]], {lineLayer: '0'}],
    ['unmatched owner', [], {lineOwner: 'B1'}],
    ['malformed MTEXT', [], {malformed: true}],
  ]) {
    const imported = importDXF(drawing(groups, options));
    assert.equal(create(imported).state.blocks.length, 0, label);
    assert.equal(expansion(imported)?.count, 2, label);
  }
});

test('a named-layer planar CIRCLE stays owned through a reference edit and DXF exchange', () => {
  const imported = importDXF(drawing([[6, 'HIDDEN'], [370, 35], [420, 0x663399]], {
    circle: true, insertWeight: 50, insertLinetype: 'CENTER',
  }));
  const editor = create(imported);
  assert.equal(editor.state.blocks.length, 1);
  assert.equal(expansion(imported), undefined);
  assert.equal(imported.report.unsupportedEntities, 0);
  const [definition] = editor.state.blocks;
  const circle = definition.entities.at(-1);
  assert.deepEqual(definition.entities.map(row => row.type), ['MTEXT', 'MTEXT', 'CIRCLE']);
  assert.deepEqual(circle, {
    type: 'CIRCLE', layer: 'Geometry', center: {x: 2, y: 2}, radius: 3,
    color: '#663399', colorSource: 'true-color', linetype: 'hidden', lineweight: 0.35,
  });
  const geometry = target => references(target).map(ref => {
    const member = expandedInsertEntities(ref, target.state).at(-1);
    return [member.center, member.radius];
  });
  const before = [[{x: 32, y: 2}, 3], [{x: 26, y: 34}, 6]];
  const after = [[{x: 37, y: -1}, 3], before[1]];
  assert.deepEqual(geometry(editor), before);
  editor.select([references(editor)[0].id]);
  for (const token of ['MOVE', '0,0', '5,-3']) assert.equal(editor.execute(token).ok, true, token);
  assert.deepEqual(geometry(editor), after);
  assert.equal(editor.undo().ok, true);
  assert.deepEqual(geometry(editor), before);
  assert.equal(editor.redo().ok, true);
  const reopened = createEditor(JSON.parse(editor.serialize()));
  assert.deepEqual(geometry(reopened), after);
  assert.deepEqual(reopened.state.blocks, [definition]);
  const plot = buildPlotHTML([{title: 'Owned CIRCLE', text: reopened.serialize()}], {options: {colorMode: 'color'}}).previewSVG;
  assert.equal([...plot.matchAll(/<g color="#663399" data-entity="[^"]+"><circle /g)].length, 2);
  assert.deepEqual(plottedWidths(reopened), [0.35, 0.35]);

  const wire = reopened.exportDXF();
  const records = readDXF(wire).records;
  const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
  const members = records.filter(row => ['CIRCLE', 'MTEXT'].includes(row.type) && field(row, 330) === field(owner, 5));
  assert.deepEqual(members.map(row => row.type), ['MTEXT', 'MTEXT', 'CIRCLE']);
  assert.deepEqual([6, 8, 10, 20, 30, 40, 370, 420].map(code => field(members[2], code)),
    ['HIDDEN', 'Geometry', '2', '2', '0', '3', '35', '6697881']);
  const received = create(importDXF(wire));
  assert.deepEqual(received.state.blocks[0].entities.at(-1), circle);
  assert.deepEqual(geometry(received), after);
  assert.equal(received.updateLayer('Geometry', {visible: false}).ok, true);
  assert.ok(references(received).every(ref => visibleInsertEntities(ref, received.state).every(row => row.type !== 'CIRCLE')));
});

function plottedCircles(target) {
  const plot = buildPlotHTML([{title: 'Layer-0 CIRCLE', text: target.serialize()}], {
    options: {colorMode: 'color', lineweights: true},
  }).previewSVG;
  const groups = [...plot.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">(<circle .*?)<\/g>/g)];
  return references(target).map(ref => {
    const row = groups.find(group => group[2] === ref.id + '/2');
    return [row[1], row[3].match(/stroke-width="([^"]+)"/)[1]];
  });
}

test('a layer-0 ByLayer CIRCLE retains the effective layer paint and its own standard lineweight', () => {
  for (const color of [[], [[62, 256]]]) {
    const imported = importDXF(drawing([[6, 'HIDDEN'], [370, 35], ...color], {
      circle: true, lineLayer: '0', insertWeight: 50, hostWeight: 70,
    }));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1);
    assert.equal(expansion(imported), undefined);
    assert.equal(imported.report.unsupportedEntities, 0);
    const [definition] = editor.state.blocks;
    const circle = definition.entities.at(-1);
    assert.deepEqual(circle, {
      type: 'CIRCLE', layer: '0', center: {x: 2, y: 2}, radius: 3,
      colorSource: 'bylayer', linetype: 'hidden', lineweight: 0.35,
    });
    const [first, second] = references(editor);
    assert.deepEqual([first.color, first.lineweight], ['#224466', 0.50]);
    const before = [['#00ff00', '0.35'], ['#00ff00', '0.35']];
    const after = [['#663399', '0.35'], ['#663399', '0.35']];
    assert.deepEqual(plottedCircles(editor), before);
    assert.equal(editor.updateLayer('Host', {color: '#663399'}).ok, true);
    assert.deepEqual(plottedCircles(editor), after);
    assert.equal(editor.undo().ok, true);
    assert.deepEqual(plottedCircles(editor), before);
    assert.equal(editor.redo().ok, true);

    const native = editor.serialize();
    const reopened = createEditor(JSON.parse(native));
    assert.deepEqual(reopened.state.blocks, [definition]);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireCircle = records.find(row => row.type === 'CIRCLE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([6, 8, 62, 370, 420].map(code => field(wireCircle, code)), ['HIDDEN', '0', '256', '35', undefined]);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), circle);
    assert.deepEqual(plottedCircles(received), after);
    assert.deepEqual([first, second].map(ref => {
      const expanded = expandedInsertEntities(ref, reopened.state).at(-1);
      return [expanded.layer, expanded.colorSource, expanded.color, expanded.center, expanded.radius];
    }), [['Host', undefined, undefined, {x: 32, y: 2}, 3], ['Host', undefined, undefined, {x: 26, y: 34}, 6]]);

    const legacy = JSON.parse(native);
    delete legacy.blocks[0].entities.at(-1).colorSource;
    assert.deepEqual(plottedCircles(createEditor(legacy)), [['#224466', '0.35'], ['#663399', '0.35']]);
    const topLevel = JSON.parse(native);
    topLevel.entities.push({...circle, id: 'top-level-circle'});
    assert.throws(() => createEditor(topLevel), /Invalid entity color-source metadata/);
  }
});

test('a layer-0 ByLayer CIRCLE follows the effective layer lineweight through edit and exchange', () => {
  for (const groups of [[], [[370, -1]]]) {
    const imported = importDXF(drawing([[6, 'HIDDEN'], [62, 256], ...groups], {
      circle: true, lineLayer: '0', insertWeight: 50, hostWeight: 70,
    }));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1);
    assert.equal(expansion(imported), undefined);
    assert.equal(imported.report.unsupportedEntities, 0);
    const [definition] = editor.state.blocks;
    const circle = definition.entities.at(-1);
    assert.deepEqual(circle, {
      type: 'CIRCLE', layer: '0', center: {x: 2, y: 2}, radius: 3,
      colorSource: 'bylayer', linetype: 'hidden', lineweightSource: 'bylayer',
    });
    assert.deepEqual(plottedWidths(editor), [0.7, 0.7]);
    assert.equal(editor.updateLayer('Host', {lineweight: 0.9}).ok, true);
    assert.deepEqual(plottedWidths(editor), [0.9, 0.9]);
    assert.equal(editor.undo().ok, true);
    assert.deepEqual(plottedWidths(editor), [0.7, 0.7]);
    assert.equal(editor.redo().ok, true);

    const native = editor.serialize();
    const reopened = createEditor(JSON.parse(native));
    assert.deepEqual(reopened.state.blocks, [definition]);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireCircle = records.find(row => row.type === 'CIRCLE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 62, 370, 420].map(code => field(wireCircle, code)), ['0', '256', '-1', undefined]);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), circle);
    assert.deepEqual(plottedWidths(received), [0.9, 0.9]);
    assert.deepEqual(references(received).map(ref => {
      const child = expandedInsertEntities(ref, received.state).at(-1);
      return [child.layer, child.color, child.colorSource, child.lineweight, child.lineweightSource, child.center, child.radius];
    }), [
      ['Host', undefined, undefined, undefined, undefined, {x: 32, y: 2}, 3],
      ['Host', undefined, undefined, undefined, undefined, {x: 26, y: 34}, 6],
    ]);

    const contradictory = JSON.parse(native);
    contradictory.blocks[0].entities.at(-1).lineweight = 0.35;
    assert.throws(() => createEditor(contradictory), /Invalid entity lineweight-source metadata/);
    const named = JSON.parse(native);
    const namedCircle = named.blocks[0].entities.at(-1);
    namedCircle.layer = 'Geometry';
    delete namedCircle.colorSource;
    assert.throws(() => createEditor(named), /Invalid entity lineweight-source metadata/);
  }
});

test('a layer-0 ByBlock CIRCLE follows the INSERT lineweight while its paint stays ByLayer', () => {
  for (const [label, weight, source, before, after] of [
    ['ByLayer', -1, 'bylayer', [0.7, 0.7], [0.9, 0.9]],
    ['ByBlock', -2, undefined, [0.5, 0.7], [0.5, 0.9]],
  ]) {
    const imported = importDXF(drawing([[6, 'HIDDEN'], [62, 256], [370, weight]], {
      circle: true, lineLayer: '0', insertWeight: 50, hostWeight: 70,
    }));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1, label);
    assert.equal(expansion(imported), undefined, label);
    assert.equal(imported.report.unsupportedEntities, 0, label);
    const [definition] = editor.state.blocks;
    const circle = definition.entities.at(-1);
    assert.deepEqual([circle.layer, circle.colorSource, circle.lineweight, circle.lineweightSource],
      ['0', 'bylayer', undefined, source], label);
    assert.deepEqual(plottedWidths(editor), before, label);
    assert.equal(editor.updateLayer('Host', {lineweight: 0.9}).ok, true, label);
    assert.deepEqual(plottedWidths(editor), after, label);
    assert.equal(editor.undo().ok, true, label);
    assert.deepEqual(plottedWidths(editor), before, label);
    assert.equal(editor.redo().ok, true, label);

    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition], label);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireCircle = records.find(row => row.type === 'CIRCLE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 62, 370].map(code => field(wireCircle, code)), ['0', '256', String(weight)], label);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), circle, label);
    assert.deepEqual(plottedWidths(received), after, label);
    assert.deepEqual(references(received).map(ref => {
      const child = expandedInsertEntities(ref, received.state).at(-1);
      return [child.layer, child.color, child.colorSource, child.lineweight, child.lineweightSource];
    }), [
      ['Host', undefined, undefined, weight === -2 ? 0.5 : undefined, undefined],
      ['Host', undefined, undefined, undefined, undefined],
    ], label);
  }
});

test('a layer-0 ByBlock CIRCLE follows INSERT paint and retains its own standard weight', () => {
  for (const [label, aci, source, before, after] of [
    ['ByLayer', 256, 'bylayer', ['#00ff00', '#00ff00'], ['#663399', '#663399']],
    ['ByBlock', 0, undefined, ['#224466', '#00ff00'], ['#224466', '#663399']],
  ]) {
    const imported = importDXF(drawing([[6, 'HIDDEN'], [62, aci], [370, 35]], {
      circle: true, lineLayer: '0', insertWeight: 50, hostWeight: 70,
    }));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1, label);
    assert.equal(expansion(imported), undefined, label);
    assert.equal(imported.report.unsupportedEntities, 0, label);
    const [definition] = editor.state.blocks;
    const circle = definition.entities.at(-1);
    assert.deepEqual([circle.type, circle.layer, circle.color, circle.colorSource, circle.lineweight],
      ['CIRCLE', '0', undefined, source, 0.35], label);
    const beforeAppearance = before.map(color => [color, '0.35']);
    const afterAppearance = after.map(color => [color, '0.35']);
    assert.deepEqual(plottedCircles(editor), beforeAppearance, label);
    assert.equal(editor.updateLayer('Host', {color: '#663399'}).ok, true, label);
    assert.deepEqual(plottedCircles(editor), afterAppearance, label);
    assert.equal(editor.undo().ok, true, label);
    assert.deepEqual(plottedCircles(editor), beforeAppearance, label);
    assert.equal(editor.redo().ok, true, label);

    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition], label);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireCircle = records.find(row => row.type === 'CIRCLE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 62, 370, 420].map(code => field(wireCircle, code)),
      ['0', String(aci), '35', undefined], label);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), circle, label);
    assert.deepEqual(plottedCircles(received), afterAppearance, label);
    assert.deepEqual(references(received).map(ref => {
      const child = expandedInsertEntities(ref, received.state).at(-1);
      return [child.layer, child.center, child.radius, child.lineweight];
    }), [
      ['Host', {x: 32, y: 2}, 3, 0.35],
      ['Host', {x: 26, y: 34}, 6, 0.35],
    ], label);
  }
});

for (const [label, weight, wireWeight, source, before, after] of [
  ['explicit standard weight', 35, '35', undefined, ['0.35', '0.35'], ['0.35', '0.35']],
  ['omitted ByLayer weight', undefined, '-1', 'bylayer', ['0.7', '0.7'], ['0.9', '0.9']],
  ['explicit ByLayer weight', -1, '-1', 'bylayer', ['0.7', '0.7'], ['0.9', '0.9']],
  ['ByBlock weight', -2, '-2', undefined, ['0.5', '0.7'], ['0.5', '0.9']],
]) {
  test(`a layer-0 ByBlock-painted CIRCLE preserves ${label} through edits and exchange`, () => {
    const groups = [[6, 'HIDDEN'], [62, 0]];
    if (weight !== undefined) groups.push([370, weight]);
    const imported = importDXF(drawing(groups, {circle: true, lineLayer: '0', insertWeight: 50, hostWeight: 70}));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1);
    assert.equal(expansion(imported), undefined);
    assert.equal(imported.report.unsupportedEntities, 0);
    const [definition] = editor.state.blocks;
    const circle = definition.entities.at(-1);
    assert.deepEqual([circle.type, circle.layer, circle.color, circle.colorSource, circle.lineweight, circle.lineweightSource],
      ['CIRCLE', '0', undefined, undefined, weight === 35 ? 0.35 : undefined, source]);

    const appearance = widths => [['#224466', widths[0]], ['#00ff00', widths[1]]];
    assert.deepEqual(plottedCircles(editor), appearance(before));
    assert.equal(editor.updateLayer('Host', {lineweight: 0.9}).ok, true);
    assert.deepEqual(plottedCircles(editor), appearance(after));
    assert.equal(editor.undo().ok, true);
    assert.deepEqual(plottedCircles(editor), appearance(before));
    assert.equal(editor.redo().ok, true);

    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition]);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireCircle = records.find(row => row.type === 'CIRCLE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 62, 370, 420].map(code => field(wireCircle, code)), ['0', '0', wireWeight, undefined]);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), circle);
    assert.deepEqual(plottedCircles(received), appearance(after));
    assert.deepEqual(references(received).map(ref => {
      const child = expandedInsertEntities(ref, received.state).at(-1);
      assert.equal(child.lineweightSource, undefined);
      return [child.layer, child.center, child.radius];
    }), [['Host', {x: 32, y: 2}, 3], ['Host', {x: 26, y: 34}, 6]]);
  });
}

for (const [source, group, plotInk, weight, before, after] of [
  ['true-color', [420, 0xffffff], '#ffffff', 35, ['0.35', '0.35'], ['0.35', '0.35']],
  ['true-color', [420, 0xffffff], '#ffffff', -1, ['0.7', '0.7'], ['0.9', '0.9']],
  ['true-color', [420, 0xffffff], '#ffffff', -2, ['0.5', '0.7'], ['0.5', '0.9']],
  ['aci-7', [62, 7], '#000000', 35, ['0.35', '0.35'], ['0.35', '0.35']],
  ['aci-7', [62, 7], '#000000', -1, ['0.7', '0.7'], ['0.9', '0.9']],
  ['aci-7', [62, 7], '#000000', -2, ['0.5', '0.7'], ['0.5', '0.9']],
]) {
  test(`layer-0 CIRCLE preserves ${source} and lineweight ${weight} through edit, plot and DXF exchange`, () => {
    const imported = importDXF(drawing([group, [370, weight], [6, 'HIDDEN']], {
      circle: true, lineLayer: '0', insertWeight: 50, hostWeight: 70,
    }));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1);
    assert.equal(expansion(imported), undefined);
    assert.equal(imported.report.unsupportedEntities, 0);
    const [definition] = editor.state.blocks;
    const circle = definition.entities.at(-1);
    assert.deepEqual([circle.type, circle.layer, circle.color, circle.colorSource, circle.lineweight, circle.lineweightSource],
      ['CIRCLE', '0', '#ffffff', source, weight === 35 ? 0.35 : undefined, weight === -1 ? 'bylayer' : undefined]);
    assert.equal(references(editor)[0].color, '#224466');
    const appearance = widths => widths.map(width => [plotInk, width]);
    assert.deepEqual(plottedCircles(editor), appearance(before));
    assert.equal(editor.updateLayer('Host', {color: '#663399', lineweight: 0.9}).ok, true);
    assert.deepEqual(plottedCircles(editor), appearance(after));
    assert.equal(editor.undo().ok, true);
    assert.deepEqual(plottedCircles(editor), appearance(before));
    assert.equal(editor.redo().ok, true);

    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition]);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireCircle = records.find(row => row.type === 'CIRCLE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 370, group[0]].map(code => field(wireCircle, code)), ['0', String(weight), String(group[1])]);
    assert.equal(field(wireCircle, group[0] === 420 ? 62 : 420), undefined);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), circle);
    assert.deepEqual(plottedCircles(received), appearance(after));
    assert.deepEqual(references(received).map(ref => {
      const child = expandedInsertEntities(ref, received.state).at(-1);
      return [child.layer, child.color, child.colorSource, child.center, child.radius];
    }), [
      ['Host', '#ffffff', source, {x: 32, y: 2}, 3],
      ['Host', '#ffffff', source, {x: 26, y: 34}, 6],
    ]);
  });
}

test('layer-0 CIRCLE ByLayer and ByBlock linetypes stay distinct through edit and exchange', () => {
  for (const [label, groups, source, before, after] of [
    ['default ByLayer', [], undefined, ['4 2', '4 2'], ['2 1', '2 1']],
    ['explicit ByLayer', [[6, 'BYLAYER']], undefined, ['4 2', '4 2'], ['2 1', '2 1']],
    ['ByBlock', [[6, 'BYBLOCK']], 'byblock', ['8 2 1 2', '4 2'], ['8 2 1 2', '2 1']],
  ]) {
    const imported = importDXF(drawing([[62, 256], [370, 35], ...groups], {
      circle: true, lineLayer: '0', insertLinetype: 'CENTER', hostLinetype: 'DASHED', insertWeight: 50, hostWeight: 70,
    }));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1, label);
    assert.equal(expansion(imported), undefined, label);
    assert.equal(imported.report.unsupportedEntities, 0, label);
    const [definition] = editor.state.blocks;
    const circle = definition.entities.at(-1);
    assert.deepEqual([circle.type, circle.layer, circle.linetype, circle.linetypeSource, circle.colorSource, circle.lineweight],
      ['CIRCLE', '0', undefined, source, 'bylayer', 0.35], label);
    assert.deepEqual(plottedDashes(editor), before, label);
    assert.equal(editor.updateLayer('Host', {linetype: 'hidden'}).ok, true, label);
    assert.deepEqual(plottedDashes(editor), after, label);
    assert.equal(editor.undo().ok, true, label);
    assert.deepEqual(plottedDashes(editor), before, label);
    assert.equal(editor.redo().ok, true, label);
    const native = editor.serialize();
    const reopened = createEditor(JSON.parse(native));
    assert.deepEqual(reopened.state.blocks, [definition], label);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireCircle = records.find(row => row.type === 'CIRCLE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 6, 62, 370].map(code => field(wireCircle, code)),
      ['0', source ? 'BYBLOCK' : undefined, '256', '35'], label);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), circle, label);
    assert.deepEqual(plottedDashes(received), after, label);
    assert.deepEqual(plottedCircles(received), [['#00ff00', '0.35'], ['#00ff00', '0.35']], label);
    assert.deepEqual(references(received).map(ref => {
      const child = expandedInsertEntities(ref, received.state).at(-1);
      return [child.layer, child.linetypeSource, child.center, child.radius];
    }), [['Host', undefined, {x: 32, y: 2}, 3], ['Host', undefined, {x: 26, y: 34}, 6]], label);

    if (source) {
      const invalid = JSON.parse(native);
      invalid.blocks[0].entities.at(-1).linetype = 'dashed';
      assert.throws(() => createEditor(invalid), /Invalid entity linetype-source metadata/);
    }
  }
});

test('named-layer CIRCLE ByBlock linetype follows the INSERT while retaining its own layer', () => {
  for (const [label, groups, source, before, after] of [
    ['default ByLayer', [], undefined, ['2 1', '2 1'], ['2 1', '2 1']],
    ['explicit ByLayer', [[6, 'BYLAYER']], undefined, ['2 1', '2 1'], ['2 1', '2 1']],
    ['ByBlock', [[6, 'BYBLOCK']], 'byblock', ['8 2 1 2', '4 2'], ['8 2 1 2', undefined]],
  ]) {
    const imported = importDXF(drawing([[370, 35], ...groups], {
      circle: true, memberLinetype: 'HIDDEN', hostLinetype: 'DASHED', insertLinetype: 'CENTER',
      insertWeight: 50, hostWeight: 70,
    }));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1, label);
    assert.equal(expansion(imported), undefined, label);
    assert.equal(imported.report.unsupportedEntities, 0, label);
    const [definition] = editor.state.blocks;
    const circle = definition.entities.at(-1);
    assert.deepEqual(circle, {
      type: 'CIRCLE', layer: 'Geometry', center: {x: 2, y: 2}, radius: 3, lineweight: 0.35,
      ...(source ? {linetypeSource: source} : {}),
    }, label);
    assert.deepEqual(plottedDashes(editor), before, label);
    assert.deepEqual(plottedCircles(editor), [['#ff0000', '0.35'], ['#ff0000', '0.35']], label);
    assert.equal(editor.updateLayer('Host', {linetype: 'continuous'}).ok, true, label);
    assert.deepEqual(plottedDashes(editor), after, label);
    assert.equal(editor.undo().ok, true, label);
    assert.deepEqual(plottedDashes(editor), before, label);
    assert.equal(editor.redo().ok, true, label);

    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition], label);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireCircle = records.find(row => row.type === 'CIRCLE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 6, 62, 370].map(code => field(wireCircle, code)),
      ['Geometry', source ? 'BYBLOCK' : undefined, undefined, '35'], label);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), circle, label);
    assert.deepEqual(plottedDashes(received), after, label);
    assert.deepEqual(plottedCircles(received), [['#ff0000', '0.35'], ['#ff0000', '0.35']], label);
    assert.deepEqual(references(received).map(ref => {
      const child = expandedInsertEntities(ref, received.state).at(-1);
      return [child.layer, child.linetypeSource, child.center, child.radius];
    }), [['Geometry', undefined, {x: 32, y: 2}, 3], ['Geometry', undefined, {x: 26, y: 34}, 6]], label);
    assert.equal(received.updateLayer('Geometry', {visible: false}).ok, true, label);
    assert.ok(references(received).every(ref =>
      visibleInsertEntities(ref, received.state).map(member => member.type).join(',') === 'MTEXT,MTEXT'), label);
  }
});

test('named-layer CIRCLE ByBlock lineweight follows the INSERT while keeping its layer and pattern', () => {
  for (const [label, groups, source, wireWeight, before, after] of [
    ['default ByLayer', [], undefined, '-1', ['0.25', '0.25'], ['0.25', '0.25']],
    ['explicit ByLayer', [[370, -1]], undefined, '-1', ['0.25', '0.25'], ['0.25', '0.25']],
    ['ByBlock', [[370, -2]], 'byblock', '-2', ['0.5', '0.7'], ['0.5', '0.9']],
  ]) {
    const imported = importDXF(drawing([[6, 'BYBLOCK'], ...groups], {
      circle: true, memberWeight: 25, insertWeight: 50, hostWeight: 70,
      memberLinetype: 'HIDDEN', hostLinetype: 'DASHED', insertLinetype: 'CENTER',
    }));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1, label);
    assert.equal(expansion(imported), undefined, label);
    assert.equal(imported.report.unsupportedEntities, 0, label);
    const [definition] = editor.state.blocks;
    const circle = definition.entities.at(-1);
    assert.deepEqual(circle, {
      type: 'CIRCLE', layer: 'Geometry', center: {x: 2, y: 2}, radius: 3, linetypeSource: 'byblock',
      ...(source ? {lineweightSource: source} : {}),
    }, label);
    const appearance = widths => widths.map(width => ['#ff0000', width]);
    assert.deepEqual(plottedCircles(editor), appearance(before), label);
    assert.equal(editor.updateLayer('Host', {lineweight: 0.9}).ok, true, label);
    assert.deepEqual(plottedCircles(editor), appearance(after), label);
    assert.equal(editor.undo().ok, true, label);
    assert.deepEqual(plottedCircles(editor), appearance(before), label);
    assert.equal(editor.redo().ok, true, label);

    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition], label);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireCircle = records.find(row => row.type === 'CIRCLE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 6, 62, 370].map(code => field(wireCircle, code)),
      ['Geometry', 'BYBLOCK', undefined, wireWeight], label);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), circle, label);
    assert.deepEqual(plottedCircles(received), appearance(after), label);
    assert.deepEqual(plottedDashes(received), ['8 2 1 2', '4 2'], label);
    assert.deepEqual(references(received).map(ref => {
      const child = expandedInsertEntities(ref, received.state).at(-1);
      return [child.layer, child.lineweightSource, child.center, child.radius];
    }), [['Geometry', undefined, {x: 32, y: 2}, 3], ['Geometry', undefined, {x: 26, y: 34}, 6]], label);
    assert.equal(received.updateLayer('Geometry', {visible: false}).ok, true, label);
    for (const ref of references(received)) {
      assert.deepEqual(visibleInsertEntities(ref, received.state).map(member => member.type), ['MTEXT', 'MTEXT'], label);
    }
  }
});

test('named-layer CIRCLE ByBlock paint follows the INSERT while retaining its own visibility', () => {
  for (const [label, groups, source, before, after] of [
    ['default ByLayer', [], undefined, ['#ff0000', '#ff0000'], ['#ff0000', '#ff0000']],
    ['explicit ByLayer', [[62, 256]], undefined, ['#ff0000', '#ff0000'], ['#ff0000', '#ff0000']],
    ['ByBlock', [[62, 0]], 'byblock', ['#224466', '#000000'], ['#224466', '#663399']],
  ]) {
    const imported = importDXF(drawing([[6, 'BYBLOCK'], [370, -2], ...groups], {
      circle: true, hostAci: 7, memberWeight: 25, hostWeight: 70, insertWeight: 50,
      memberLinetype: 'HIDDEN', hostLinetype: 'DASHED', insertLinetype: 'CENTER',
    }));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1, label);
    assert.equal(expansion(imported), undefined, label);
    assert.equal(imported.report.unsupportedEntities, 0, label);
    const [definition] = editor.state.blocks;
    const circle = definition.entities.at(-1);
    assert.deepEqual(circle, {
      type: 'CIRCLE', layer: 'Geometry', center: {x: 2, y: 2}, radius: 3,
      linetypeSource: 'byblock', lineweightSource: 'byblock', ...(source ? {colorSource: source} : {}),
    }, label);
    const appearance = colors => [[colors[0], '0.5'], [colors[1], '0.7']];
    assert.deepEqual(plottedCircles(editor), appearance(before), label);
    assert.equal(editor.updateLayer('Host', {color: '#663399'}).ok, true, label);
    assert.deepEqual(plottedCircles(editor), appearance(after), label);
    assert.equal(editor.undo().ok, true, label);
    assert.deepEqual(plottedCircles(editor), appearance(before), label);
    assert.equal(editor.redo().ok, true, label);

    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition], label);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireCircle = records.find(row => row.type === 'CIRCLE' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 6, 62, 370, 420].map(code => field(wireCircle, code)),
      ['Geometry', 'BYBLOCK', source ? '0' : undefined, '-2', undefined], label);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), circle, label);
    assert.deepEqual(plottedCircles(received), appearance(after), label);
    assert.deepEqual(plottedDashes(received), ['8 2 1 2', '4 2'], label);
    assert.deepEqual(references(received).map(ref => {
      const child = expandedInsertEntities(ref, received.state).at(-1);
      return [child.layer, child.colorSource, child.center, child.radius];
    }), [
      ['Geometry', source ? 'true-color' : undefined, {x: 32, y: 2}, 3],
      ['Geometry', source ? 'true-color' : undefined, {x: 26, y: 34}, 6],
    ], label);
    assert.equal(received.updateLayer('Geometry', {visible: false}).ok, true, label);
    for (const ref of references(received)) {
      assert.deepEqual(visibleInsertEntities(ref, received.state).map(member => member.type), ['MTEXT', 'MTEXT'], label);
    }
  }
});

test('unsupported CIRCLE companions preserve whole-definition fallback', () => {
  for (const [label, groups, options] of [
    ['nonzero elevation', [[30, 2]], {}],
    ['tilted extrusion', [[210, 0], [220, 1], [230, 0]], {}],
    ['zero radius', [], {radius: 0}],
    ['duplicate radius', [[40, 4]], {}],
    ['thickness', [[39, 1]], {}],
    ['scaled dash pattern', [[48, 2]], {}],
    ['ByBlock linetype with repeated group 6', [[6, 'BYBLOCK'], [6, 'HIDDEN']], {}],
    ['ByBlock linetype with per-entity dash scale on layer zero', [[6, 'BYBLOCK'], [48, 2]], {lineLayer: '0'}],
    ['conflicting ByBlock and numeric lineweights', [[370, -2], [370, 35]], {}],
    ['conflicting ByBlock and RGB paint on a named layer', [[62, 0], [420, 0x663399]], {}],
    ['default drawing weight on layer zero', [[370, -3]], {lineLayer: '0'}],
    ['ByLayer weight with conflicting ByBlock and RGB paint on layer zero', [[62, 0], [420, 0x663399], [370, -1]], {lineLayer: '0'}],
    ['ByBlock weight and RGB with a custom linetype on layer zero', [[370, -2], [420, 0x663399], [6, 'LC-CUSTOM']], {lineLayer: '0'}],
    ['nonstandard explicit weight on layer zero', [[370, 33]], {lineLayer: '0'}],
    ['ByBlock paint and weight with an unsupported dash scale', [[62, 0], [370, -2], [48, 2]], {lineLayer: '0'}],
    ['unrepresented ACI with inherited weight on layer zero', [[62, 2], [370, -1]], {lineLayer: '0'}],
    ['out-of-range RGB on layer zero', [[420, 0x1000000], [370, 35]], {lineLayer: '0'}],
    ['unmatched owner', [], {lineOwner: 'B1'}],
  ]) {
    const imported = importDXF(drawing(groups, {circle: true, ...options}));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 0, label);
    assert.equal(expansion(imported)?.count, 2, label);
  }
});

test('a named-layer planar ARC keeps its wrapped sweep through a reference edit and DXF exchange', () => {
  const imported = importDXF(drawing([[6, 'HIDDEN'], [370, 35], [420, 0x663399]], {
    arcAngles: [330, 30], insertLinetype: 'CENTER', insertWeight: 50,
  }));
  const editor = create(imported);
  assert.equal(editor.state.blocks.length, 1);
  assert.equal(expansion(imported), undefined);
  assert.equal(imported.report.unsupportedEntities, 0);
  const [definition] = editor.state.blocks;
  const arc = definition.entities.at(-1);
  assert.deepEqual(definition.entities.map(row => row.type), ['MTEXT', 'MTEXT', 'ARC']);
  assert.deepEqual(arc, {
    type: 'ARC', layer: 'Geometry', center: {x: 2, y: 2}, radius: 3, startAngle: 330, sweepAngle: 60,
    color: '#663399', colorSource: 'true-color', lineweight: 0.35, linetype: 'hidden',
  });
  const geometry = target => references(target).map(ref => {
    const member = expandedInsertEntities(ref, target.state).at(-1);
    return [member.center, member.radius, member.startAngle, member.sweepAngle];
  });
  const before = [[{x: 32, y: 2}, 3, 330, 60], [{x: 26, y: 34}, 6, 60, 60]];
  const after = [[{x: 37, y: -1}, 3, 330, 60], before[1]];
  assert.deepEqual(geometry(editor), before);
  editor.select([references(editor)[0].id]);
  for (const token of ['MOVE', '0,0', '5,-3']) assert.equal(editor.execute(token).ok, true, token);
  assert.deepEqual(geometry(editor), after);
  assert.equal(editor.undo().ok, true);
  assert.deepEqual(geometry(editor), before);
  assert.equal(editor.redo().ok, true);

  const reopened = createEditor(JSON.parse(editor.serialize()));
  assert.deepEqual(reopened.state.blocks, [definition]);
  assert.deepEqual(geometry(reopened), after);
  const wire = reopened.exportDXF();
  const records = readDXF(wire).records;
  const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
  const wireArc = records.find(row => row.type === 'ARC' && field(row, 330) === field(owner, 5));
  assert.deepEqual([6, 8, 10, 20, 30, 40, 50, 51, 370, 420].map(code => field(wireArc, code)),
    ['HIDDEN', 'Geometry', '2', '2', '0', '3', '330', '30', '35', '6697881']);
  const received = create(importDXF(wire));
  assert.deepEqual(received.state.blocks[0].entities.at(-1), arc);
  assert.deepEqual(geometry(received), after);
  const second = expandedInsertEntities(references(received)[1], received.state).at(-1);
  const rounded = ({x, y}) => [Math.round(x * 1e9) / 1e9, Math.round(y * 1e9) / 1e9];
  assert.deepEqual([0, 0.5, 1].map(fraction => rounded(arcPoint(second, fraction))),
    [[29, 39.196152423], [26, 40], [23, 39.196152423]]);
  const plot = buildPlotHTML([{title: 'Owned ARC', text: received.serialize()}], {
    options: {colorMode: 'color', lineweights: true},
  }).previewSVG;
  assert.equal([...plot.matchAll(/<g color="#663399" data-entity="[^"]+"><path d="M[^"]+ A/g)].length, 2);
  assert.deepEqual(plottedWidths(received), [0.35, 0.35]);
  assert.equal(received.updateLayer('Geometry', {visible: false}).ok, true);
  for (const ref of references(received)) {
    assert.deepEqual(visibleInsertEntities(ref, received.state).map(member => member.type), ['MTEXT', 'MTEXT']);
  }
});

const inheritedBlockPaints = [
  {
    label: 'default ByLayer', groups: [], style: {colorSource: 'bylayer'}, aci: '256',
    before: ['#00ff00', '#00ff00'], after: ['#663399', '#663399'],
  },
  {
    label: 'explicit ByLayer', groups: [[62, 256]], style: {colorSource: 'bylayer'}, aci: '256',
    before: ['#00ff00', '#00ff00'], after: ['#663399', '#663399'],
  },
  {
    label: 'ByBlock', groups: [[62, 0]], style: {}, aci: '0',
    before: ['#224466', '#00ff00'], after: ['#224466', '#663399'],
  },
];
const layerZeroBlockPaints = [
  ...inheritedBlockPaints,
  {
    label: 'RGB white', groups: [[420, 0xffffff]], style: {color: '#ffffff', colorSource: 'true-color'}, rgb: '16777215',
    before: ['#ffffff', '#ffffff'], after: ['#ffffff', '#ffffff'],
  },
  {
    label: 'adaptive ACI 7', groups: [[62, 7]], style: {color: '#ffffff', colorSource: 'aci-7'}, aci: '7',
    before: ['#000000', '#000000'], after: ['#000000', '#000000'],
  },
];
const layerZeroBlockWeights = [
  ['standard explicit weight', [[370, 35]], 35, {lineweight: 0.35}, ['0.35', '0.35'], ['0.35', '0.35']],
  ['omitted ByLayer weight', [], -1, {lineweightSource: 'bylayer'}, ['0.7', '0.7'], ['0.9', '0.9']],
  ['explicit ByLayer weight', [[370, -1]], -1, {lineweightSource: 'bylayer'}, ['0.7', '0.7'], ['0.9', '0.9']],
  ['ByBlock weight', [[370, -2]], -2, {}, ['0.5', '0.7'], ['0.5', '0.9']],
];
const arcStyles = layerZeroBlockPaints.flatMap(paint => layerZeroBlockWeights.map(weight => ({paint, weight})));
for (const {paint, weight} of arcStyles) {
  const [weightLabel, weightGroups, wireWeight, style, widthsBefore, widthsAfter] = weight;
  test(`a layer-0 planar ARC preserves ${paint.label} paint and ${weightLabel}`, () => {
    const imported = importDXF(drawing([[6, 'HIDDEN'], ...weightGroups, ...paint.groups], {
      arcAngles: [330, 30], lineLayer: '0', insertWeight: 50, hostWeight: 70,
    }));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1);
    assert.equal(expansion(imported), undefined);
    assert.equal(imported.report.unsupportedEntities, 0);
    const [definition] = editor.state.blocks;
    const arc = definition.entities.at(-1);
    assert.deepEqual(arc, {
      type: 'ARC', layer: '0', center: {x: 2, y: 2}, radius: 3, startAngle: 330, sweepAngle: 60,
      linetype: 'hidden', ...style, ...paint.style,
    });
    const paintedArcs = target => {
      const svg = buildPlotHTML([{title: 'Layer-0 ARC', text: target.serialize()}], {
        options: {colorMode: 'color', lineweights: true},
      }).previewSVG;
      const groups = [...svg.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">(<path d="M[^"]+ A[^"]+"[^<]+)<\/g>/g)];
      return references(target).map(ref => {
        const group = groups.find(row => row[2] === ref.id + '/2');
        assert.match(group[3], /stroke-dasharray="2 1"/);
        return [group[1], group[3].match(/stroke-width="([^"]+)"/)[1]];
      });
    };
    const appearance = (colors, widths) => colors.map((color, index) => [color, widths[index]]);
    assert.deepEqual(paintedArcs(editor), appearance(paint.before, widthsBefore));
    assert.equal(editor.updateLayer('Host', {color: '#663399', lineweight: 0.9}).ok, true);
    assert.deepEqual(paintedArcs(editor), appearance(paint.after, widthsAfter));
    assert.equal(editor.undo().ok, true);
    assert.deepEqual(paintedArcs(editor), appearance(paint.before, widthsBefore));
    assert.equal(editor.redo().ok, true);
    const native = editor.serialize();
    const reopened = createEditor(JSON.parse(native));
    assert.deepEqual(reopened.state.blocks, [definition]);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireArc = records.find(row => row.type === 'ARC' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 50, 51, 62, 370, 420].map(code => field(wireArc, code)),
      ['0', '330', '30', paint.aci, String(wireWeight), paint.rgb]);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), arc);
    assert.deepEqual(paintedArcs(received), appearance(paint.after, widthsAfter));
    assert.deepEqual(references(received).map(ref => {
      const member = expandedInsertEntities(ref, received.state).at(-1);
      assert.notEqual(member.colorSource, 'bylayer');
      assert.equal(member.lineweightSource, undefined);
      return [member.layer, member.center, member.radius, member.startAngle, member.sweepAngle];
    }), [['Host', {x: 32, y: 2}, 3, 330, 60], ['Host', {x: 26, y: 34}, 6, 60, 60]]);
    if (paint.style.colorSource === 'bylayer') {
      const invalid = JSON.parse(native);
      invalid.blocks[0].entities.at(-1).lineweight = 0.33;
      assert.throws(() => createEditor(invalid), /Invalid entity color-source metadata/);
    }
  });
}

test('layer-0 ARC keeps ByLayer and ByBlock linetypes distinct through shared block exchange', () => {
  for (const [label, groups, source, before, after] of [
    ['default ByLayer', [], undefined, ['4 2', '4 2'], ['2 1', '2 1']],
    ['explicit ByLayer', [[6, 'BYLAYER']], undefined, ['4 2', '4 2'], ['2 1', '2 1']],
    ['ByBlock', [[6, 'BYBLOCK']], 'byblock', ['8 2 1 2', '4 2'], ['8 2 1 2', '2 1']],
  ]) {
    const imported = importDXF(drawing([[62, 256], [370, -1], ...groups], {
      arcAngles: [330, 30], lineLayer: '0', hostLinetype: 'DASHED', insertLinetype: 'CENTER',
      hostWeight: 70, insertWeight: 50,
    }));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1, label);
    assert.equal(expansion(imported), undefined, label);
    assert.equal(imported.report.unsupportedEntities, 0, label);
    const [definition] = editor.state.blocks;
    const arc = definition.entities.at(-1);
    assert.deepEqual(arc, {
      type: 'ARC', layer: '0', center: {x: 2, y: 2}, radius: 3, startAngle: 330, sweepAngle: 60,
      colorSource: 'bylayer', lineweightSource: 'bylayer', ...(source ? {linetypeSource: source} : {}),
    }, label);
    assert.deepEqual(plottedDashes(editor), before, label);
    assert.deepEqual(plottedWidths(editor), [0.7, 0.7], label);
    assert.equal(editor.updateLayer('Host', {linetype: 'hidden'}).ok, true, label);
    assert.deepEqual(plottedDashes(editor), after, label);
    assert.equal(editor.undo().ok, true, label);
    assert.deepEqual(plottedDashes(editor), before, label);
    assert.equal(editor.redo().ok, true, label);

    const native = editor.serialize();
    const reopened = createEditor(JSON.parse(native));
    assert.deepEqual(reopened.state.blocks, [definition], label);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireArc = records.find(row => row.type === 'ARC' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 6, 50, 51, 62, 370].map(code => field(wireArc, code)),
      ['0', source ? 'BYBLOCK' : undefined, '330', '30', '256', '-1'], label);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), arc, label);
    assert.deepEqual(plottedDashes(received), after, label);
    assert.deepEqual(plottedWidths(received), [0.7, 0.7], label);
    assert.deepEqual(references(received).map(ref => {
      const member = expandedInsertEntities(ref, received.state).at(-1);
      assert.equal(member.linetypeSource, undefined);
      return [member.layer, member.center, member.radius, member.startAngle, member.sweepAngle];
    }), [['Host', {x: 32, y: 2}, 3, 330, 60], ['Host', {x: 26, y: 34}, 6, 60, 60]], label);
    if (source) {
      const invalid = JSON.parse(native);
      invalid.blocks[0].entities.at(-1).linetype = 'dashed';
      assert.throws(() => createEditor(invalid), /Invalid entity linetype-source metadata/);
    }
  }
});

test('named-layer ARC ByBlock linetype follows INSERT style while keeping its layer and sweep', () => {
  for (const [label, groups, source, before, after] of [
    ['default ByLayer', [], undefined, ['2 1', '2 1'], ['2 1', '2 1']],
    ['explicit ByLayer', [[6, 'BYLAYER']], undefined, ['2 1', '2 1'], ['2 1', '2 1']],
    ['ByBlock', [[6, 'BYBLOCK']], 'byblock', ['8 2 1 2', '4 2'], ['8 2 1 2', undefined]],
  ]) {
    const imported = importDXF(drawing([[370, 35], ...groups], {
      arcAngles: [330, 30], memberLinetype: 'HIDDEN', hostLinetype: 'DASHED', insertLinetype: 'CENTER',
      hostWeight: 70, insertWeight: 50,
    }));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1, label);
    assert.equal(expansion(imported), undefined, label);
    assert.equal(imported.report.unsupportedEntities, 0, label);
    const [definition] = editor.state.blocks;
    const arc = definition.entities.at(-1);
    assert.deepEqual(arc, {
      type: 'ARC', layer: 'Geometry', center: {x: 2, y: 2}, radius: 3, startAngle: 330, sweepAngle: 60,
      lineweight: 0.35, ...(source ? {linetypeSource: source} : {}),
    }, label);
    assert.deepEqual(plottedDashes(editor), before, label);
    assert.deepEqual(plottedWidths(editor), [0.35, 0.35], label);
    assert.equal(editor.updateLayer('Host', {linetype: 'continuous'}).ok, true, label);
    assert.deepEqual(plottedDashes(editor), after, label);
    assert.equal(editor.undo().ok, true, label);
    assert.deepEqual(plottedDashes(editor), before, label);
    assert.equal(editor.redo().ok, true, label);

    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition], label);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireArc = records.find(row => row.type === 'ARC' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 6, 50, 51, 62, 370].map(code => field(wireArc, code)),
      ['Geometry', source ? 'BYBLOCK' : undefined, '330', '30', undefined, '35'], label);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), arc, label);
    assert.deepEqual(plottedDashes(received), after, label);
    assert.deepEqual(plottedWidths(received), [0.35, 0.35], label);
    assert.deepEqual(references(received).map(ref => {
      const member = expandedInsertEntities(ref, received.state).at(-1);
      return [member.layer, member.color, member.linetypeSource, member.center, member.radius, member.startAngle, member.sweepAngle];
    }), [
      ['Geometry', undefined, undefined, {x: 32, y: 2}, 3, 330, 60],
      ['Geometry', undefined, undefined, {x: 26, y: 34}, 6, 60, 60],
    ], label);
    assert.equal(received.updateLayer('Geometry', {visible: false}).ok, true, label);
    for (const ref of references(received)) {
      assert.deepEqual(visibleInsertEntities(ref, received.state).map(member => member.type), ['MTEXT', 'MTEXT'], label);
    }
  }
});

const namedLayerInheritance = [
  ['ByLayer paint and lineweight', false, false],
  ['ByBlock paint and ByLayer lineweight', true, false],
  ['ByLayer paint and ByBlock lineweight', false, true],
  ['ByBlock paint and lineweight', true, true],
];
for (const [label, byBlockPaint, byBlockWeight] of namedLayerInheritance) {
  test(`named-layer ARC preserves ${label} through edit, plot and DXF exchange`, () => {
    const paint = byBlockPaint ? 0 : 256;
    const weight = byBlockWeight ? -2 : -1;
    const imported = importDXF(drawing([[6, 'BYBLOCK'], [62, paint], [370, weight]], {
      arcAngles: [330, 30], memberLinetype: 'HIDDEN', hostLinetype: 'DASHED', insertLinetype: 'CENTER',
      memberWeight: 25, hostWeight: 70, insertWeight: 50,
    }));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1);
    assert.equal(expansion(imported), undefined);
    assert.equal(imported.report.unsupportedEntities, 0);
    const [definition] = editor.state.blocks;
    const arc = definition.entities.at(-1);
    assert.deepEqual(arc, {
      type: 'ARC', layer: 'Geometry', center: {x: 2, y: 2}, radius: 3, startAngle: 330, sweepAngle: 60,
      linetypeSource: 'byblock', ...(byBlockPaint ? {colorSource: 'byblock'} : {}),
      ...(byBlockWeight ? {lineweightSource: 'byblock'} : {}),
    });

    const assertPlot = (target, hostColor, hostWeight) => {
      const svg = buildPlotHTML([{title: 'Owned ARC appearance', text: target.serialize()}], {
        options: {colorMode: 'color', lineweights: true},
      }).previewSVG;
      const groups = [...svg.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">/g)];
      const colors = references(target).map(ref => groups.find(group => group[2] === ref.id + '/2')[1]);
      assert.deepEqual(colors, byBlockPaint ? ['#224466', hostColor] : ['#ff0000', '#ff0000']);
      assert.deepEqual(plottedWidths(target), byBlockWeight ? [0.5, hostWeight] : [0.25, 0.25]);
      assert.deepEqual(plottedDashes(target), ['8 2 1 2', '4 2']);
    };
    assertPlot(editor, '#00ff00', 0.7);
    assert.equal(editor.updateLayer('Host', {color: '#663399', lineweight: 0.9}).ok, true);
    assertPlot(editor, '#663399', 0.9);
    assert.equal(editor.undo().ok, true);
    assertPlot(editor, '#00ff00', 0.7);
    assert.equal(editor.redo().ok, true);

    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition]);
    assertPlot(reopened, '#663399', 0.9);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const wireArc = records.find(row => row.type === 'ARC' && field(row, 330) === field(owner, 5));
    assert.deepEqual([8, 6, 50, 51, 62, 370, 420].map(code => field(wireArc, code)),
      ['Geometry', 'BYBLOCK', '330', '30', byBlockPaint ? '0' : undefined, String(weight), undefined]);
    const received = create(importDXF(wire));
    assert.deepEqual(received.state.blocks[0].entities.at(-1), arc);
    assertPlot(received, '#663399', 0.9);
    assert.deepEqual(references(received).map(ref => {
      const member = expandedInsertEntities(ref, received.state).at(-1);
      assert.notEqual(member.colorSource, 'byblock');
      assert.equal(member.lineweightSource, undefined);
      assert.equal(member.linetypeSource, undefined);
      return [member.layer, member.center, member.radius, member.startAngle, member.sweepAngle];
    }), [
      ['Geometry', {x: 32, y: 2}, 3, 330, 60],
      ['Geometry', {x: 26, y: 34}, 6, 60, 60],
    ]);
    assert.equal(received.updateLayer('Geometry', {visible: false}).ok, true);
    for (const ref of references(received)) {
      assert.deepEqual(visibleInsertEntities(ref, received.state).map(member => member.type), ['MTEXT', 'MTEXT']);
    }
  });
}

test('unsupported ARC companions preserve whole-definition fallback', () => {
  for (const [label, groups, options] of [
    ['nonzero elevation', [[30, 2]], {}],
    ['tilted extrusion', [[210, 0], [220, 1], [230, 0]], {}],
    ['zero radius', [], {radius: 0}],
    ['missing start angle', [], {arcAngles: [undefined, 30]}],
    ['missing end angle', [], {arcAngles: [330, undefined]}],
    ['repeated end angle', [[51, 45]], {}],
    ['thickness', [[39, 1]], {}],
    ['scaled pattern', [[48, 2]], {}],
    ['conflicting named-layer linetypes', [[6, 'BYBLOCK'], [6, 'HIDDEN']], {}],
    ['layer-zero ByBlock linetype with per-entity dash scale', [[6, 'BYBLOCK'], [48, 2]], {lineLayer: '0'}],
    ['conflicting lineweights', [[370, -2], [370, 35]], {}],
    ['conflicting paint sources', [[62, 0], [420, 0x663399]], {}],
    ['layer zero with drawing default lineweight', [[370, -3]], {lineLayer: '0'}],
    ['layer zero with out-of-range RGB', [[370, 35], [420, 0x1000000]], {lineLayer: '0'}],
    ['layer zero with unsupported ACI', [[370, 35], [62, 2]], {lineLayer: '0'}],
    ['unmatched owner', [], {lineOwner: 'B1'}],
  ]) {
    const imported = importDXF(drawing(groups, {arcAngles: [330, 30], ...options}));
    assert.equal(create(imported).state.blocks.length, 0, label);
    assert.equal(expansion(imported)?.count, 2, label);
  }
  for (const angles of [[30, 30], [0, 360]]) {
    assert.throws(() => importDXF(drawing([], {arcAngles: angles})), /ARC needs a finite start angle and a nonzero sweep/);
  }
});

const polygonCoordinates = [[12, 22], [18, 22], [17, 25], [12, 26]];
const polygonGroups = points => points.flatMap(([x, y]) => [[10, x], [20, y]]);
const polygonVertices = polygonGroups(polygonCoordinates);
const closedPolyline = [[90, 4], [70, 1], ...polygonVertices];

for (const [label, count, flag, explicitStyle, vertexExtras = []] of [
  ['closed with ByLayer style', 4, 1, false],
  ['closed with explicit style', 4, 1, true],
  ['open with two vertices and an omitted flag', 2, undefined, false],
  ['open with four vertices and explicit style', 4, 0, true],
  ['open with explicit zero start widths', 2, 0, false, [[40, '0.0']]],
  ['closed with explicit zero end widths', 4, 1, false, [[41, '0.0']]],
  ['open with explicit zero bulges', 4, 0, true, [[42, '0.0']]],
  ['closed with repeated zero width and bulge tags', 4, 1, true, [[40, '-0.0'], [41, 0], [42, '0E+0']]],
]) {
  test(`a named-layer straight LWPOLYLINE stays owned when ${label}`, () => {
    const groups = explicitStyle ? [[6, 'HIDDEN'], [370, 35], [420, 0x663399]] : [];
    const memberStyle = explicitStyle
      ? {linetype: 'hidden', lineweight: 0.35, color: '#663399', colorSource: 'true-color'} : {};
    const expectedWireStyle = explicitStyle ? ['HIDDEN', '35', '6697881'] : [undefined, '-1', undefined];
    const vertices = polygonCoordinates.slice(0, count);
    const closed = flag === 1;
    const wireVertices = vertices.flatMap(([x, y]) => [[10, x], [20, y], ...vertexExtras]);
    const polylineGroups = [[90, count], ...(flag === undefined ? [] : [[70, flag]]), ...wireVertices];
    const imported = importDXF(drawing(groups, {
      polyline: polylineGroups, memberLinetype: 'DASHED', memberWeight: 25, insertLinetype: 'CENTER', insertWeight: 50,
    }));
    assert.equal(expansion(imported), undefined);
    assert.equal(imported.report.unsupportedEntities, 0);
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1);
    const [definition] = editor.state.blocks;
    const polyline = definition.entities.at(-1);
    assert.deepEqual(definition.entities.map(row => row.type), ['MTEXT', 'MTEXT', 'PLINE']);
    const local = [[2, 2], [8, 2], [7, 5], [2, 6]].slice(0, count);
    assert.deepEqual(polyline, {
      type: 'PLINE', layer: 'Geometry', closed, points: local.map(([x, y]) => ({x, y})), ...memberStyle,
    });
    const world = target => references(target).map(ref => {
      const child = expandedInsertEntities(ref, target.state).at(-1);
      assert.equal(child.closed, closed);
      assert.equal(child.layer, 'Geometry');
      const segmentCount = closed ? count : count - 1;
      const expectedEdges = child.points.slice(0, segmentCount)
        .map((point, index) => [point, child.points[(index + 1) % count]]);
      assert.deepEqual(entityEdges(child, target.state), expectedEdges);
      return child.points.map(({x, y}) => [x, y]);
    });
    const before = [[[32, 2], [38, 2], [37, 5], [32, 6]], [[26, 34], [26, 46], [20, 44], [18, 34]]]
      .map(points => points.slice(0, count));
    const after = [before[0], [[31, 31], [31, 43], [25, 41], [23, 31]].slice(0, count)];
    assert.deepEqual(world(editor), before);
    editor.select([references(editor)[1].id]);
    for (const token of ['MOVE', '0,0', '5,-3']) assert.equal(editor.execute(token).ok, true, token);
    assert.deepEqual(world(editor), after);
    assert.equal(editor.undo().ok, true);
    assert.deepEqual(world(editor), before);
    assert.equal(editor.redo().ok, true);
    assert.deepEqual(world(editor), after);

    const reopened = createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(reopened.state.blocks, [definition]);
    assert.deepEqual(world(reopened), after);
    const wire = reopened.exportDXF();
    const records = readDXF(wire).records;
    const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
    const members = records.filter(row => ['MTEXT', 'LWPOLYLINE'].includes(row.type) && field(row, 330) === field(owner, 5));
    assert.deepEqual(members.map(row => row.type), ['MTEXT', 'MTEXT', 'LWPOLYLINE']);
    const wirePolyline = members.at(-1);
    assert.deepEqual([8, 90, 70, 6, 370, 420].map(code => field(wirePolyline, code)),
      ['Geometry', String(count), closed ? '1' : '0', ...expectedWireStyle]);
    assert.deepEqual(wirePolyline.groups.filter(([code]) => code === 10 || code === 20),
      polygonGroups(local).map(([code, value]) => [code, String(value)]));
    assert.ok(wirePolyline.groups.every(([code]) => ![40, 41, 42].includes(code)));
    const reimported = importDXF(wire);
    assert.equal(expansion(reimported), undefined);
    const received = create(reimported);
    assert.deepEqual(received.state.blocks[0].entities.at(-1), polyline);
    assert.deepEqual(world(received), after);
    assert.deepEqual(plottedWidths(received), memberStyle.lineweight ? [0.35, 0.35] : [0.25, 0.25]);
    assert.deepEqual(plottedDashes(received), memberStyle.linetype ? ['2 1', '2 1'] : ['4 2', '4 2']);
    assert.equal(received.updateLayer('Geometry', {visible: false}).ok, true);
    for (const ref of references(received)) {
      assert.deepEqual(visibleInsertEntities(ref, received.state).map(member => member.type), ['MTEXT', 'MTEXT']);
    }
  });
}

const layerZeroPolylineStyles = layerZeroBlockPaints.flatMap(paint => layerZeroBlockWeights.map(weight => ({paint, weight})));
for (const {paint, weight} of layerZeroPolylineStyles) {
  const [weightLabel, weightGroups, wireWeight, weightStyle, widthsBefore, widthsAfter] = weight;
  for (const closed of [false, true]) {
    test(`a layer-0 ${closed ? 'closed' : 'open'} LWPOLYLINE retains ${paint.label} paint and ${weightLabel}`, () => {
      const imported = importDXF(drawing([...weightGroups, ...paint.groups], {
        lineLayer: '0', polyline: [[90, 4], [70, Number(closed)], ...polygonVertices],
        hostLinetype: 'DASHED', insertLinetype: 'CENTER', hostWeight: 70, insertWeight: 50,
      }));
      assert.equal(expansion(imported), undefined);
      assert.equal(imported.report.unsupportedEntities, 0);
      const editor = create(imported);
      assert.equal(editor.state.blocks.length, 1);
      const [definition] = editor.state.blocks;
      const member = definition.entities.at(-1);
      assert.deepEqual(definition.entities.map(row => row.type), ['MTEXT', 'MTEXT', 'PLINE']);
      assert.deepEqual(member, {
        type: 'PLINE', layer: '0', closed, ...paint.style, ...weightStyle,
        points: [{x: 2, y: 2}, {x: 8, y: 2}, {x: 7, y: 5}, {x: 2, y: 6}],
      });
      const assertPlot = (target, colors, widths, dash) => {
        const svg = buildPlotHTML([{title: 'Layer-0 polyline appearance', text: target.serialize()}], {
          options: {colorMode: 'color', lineweights: true},
        }).previewSVG;
        const rows = [...svg.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">/g)];
        assert.deepEqual(references(target).map(ref => rows.find(row => row[2] === ref.id + '/2')[1]), colors);
        assert.deepEqual(plottedWidths(target), widths.map(Number));
        assert.deepEqual(plottedDashes(target), [dash, dash]);
      };
      assertPlot(editor, paint.before, widthsBefore, '4 2');
      assert.equal(editor.updateLayer('Host', {color: '#663399', lineweight: 0.9, linetype: 'hidden'}).ok, true);
      assertPlot(editor, paint.after, widthsAfter, '2 1');
      assert.equal(editor.undo().ok, true);
      assertPlot(editor, paint.before, widthsBefore, '4 2');
      assert.equal(editor.redo().ok, true);
      const reopened = createEditor(JSON.parse(editor.serialize()));
      assert.deepEqual(reopened.state.blocks, [definition]);
      assertPlot(reopened, paint.after, widthsAfter, '2 1');
      const wire = reopened.exportDXF();
      const records = readDXF(wire).records;
      const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
      const polyline = records.find(row => row.type === 'LWPOLYLINE' && field(row, 330) === field(owner, 5));
      assert.deepEqual([8, 62, 70, 90, 370, 6, 420].map(code => field(polyline, code)),
        ['0', paint.aci, closed ? '1' : '0', '4', String(wireWeight), undefined, paint.rgb]);
      const received = create(importDXF(wire));
      assert.deepEqual(received.state.blocks[0].entities.at(-1), member);
      assertPlot(received, paint.after, widthsAfter, '2 1');
      for (const ref of references(received)) {
        const expanded = expandedInsertEntities(ref, received.state).at(-1);
        assert.equal(expanded.closed, closed);
        assert.equal(expanded.layer, 'Host');
        assert.equal(expanded.lineweightSource, undefined);
        assert.equal(entityEdges(expanded, received.state).length, closed ? 4 : 3);
      }
    });
  }
}

for (const [label, linetype, byBlock, vertexExtras = [], explicitPattern] of [
  ['default ByLayer linetype', undefined, false],
  ['explicit ByLayer linetype', 'BYLAYER', false],
  ['ByBlock linetype', 'BYBLOCK', true],
  ['ByLayer linetype with zero start width and bulge', undefined, false, [[40, '-0.0'], [42, '0E+0']]],
  ['ByBlock linetype with zero start width, end width and bulge', 'BYBLOCK', true, [[40, 0], [41, '-0.0'], [42, 0]]],
  ['explicit Hidden linetype', 'HIDDEN', false, [], 'hidden'],
  ['explicit Continuous linetype', 'CONTINUOUS', false, [], 'continuous'],
]) {
  for (const closed of [false, true]) {
    test(`a layer-0 ${closed ? 'closed' : 'open'} LWPOLYLINE preserves ${label} through exchange`, () => {
      const byBlockPaint = closed && Boolean(explicitPattern);
      const paint = closed && !byBlockPaint ? [[420, 0xffffff]] : [[62, byBlockPaint ? 0 : 256]];
      const groups = [...paint, [370, closed ? -2 : -1], ...(linetype ? [[6, linetype]] : [])];
      const vertices = polygonCoordinates.flatMap(([x, y]) => [[10, x], [20, y], ...vertexExtras]);
      const imported = importDXF(drawing(groups, {
        lineLayer: '0', polyline: [[90, 4], [70, Number(closed)], ...vertices],
        hostLinetype: 'DASHED', insertLinetype: 'CENTER', hostWeight: 70, insertWeight: 50,
      }));
      assert.equal(expansion(imported), undefined);
      assert.equal(imported.report.unsupportedEntities, 0);
      const editor = create(imported);
      assert.equal(editor.state.blocks.length, 1);
      const [definition] = editor.state.blocks;
      const member = definition.entities.at(-1);
      assert.deepEqual(member, {
        type: 'PLINE', layer: '0', closed, points: [{x: 2, y: 2}, {x: 8, y: 2}, {x: 7, y: 5}, {x: 2, y: 6}],
        ...(closed ? (byBlockPaint ? {} : {color: '#ffffff', colorSource: 'true-color'}) :
          {colorSource: 'bylayer', lineweightSource: 'bylayer'}),
        ...(byBlock ? {linetypeSource: 'byblock'} : {}),
        ...(explicitPattern ? {linetype: explicitPattern} : {}),
      });
      const assertPlot = (target, edited) => {
        const layerDash = edited ? undefined : '4 2';
        const memberDash = explicitPattern === 'hidden' ? '2 1' : undefined;
        const expectedDashes = explicitPattern ? [memberDash, memberDash] : [byBlock ? '8 2 1 2' : layerDash, layerDash];
        assert.deepEqual(plottedDashes(target), expectedDashes);
        assert.deepEqual(plottedWidths(target), closed ? [0.5, 0.7] : [0.7, 0.7]);
        const svg = buildPlotHTML([{title: 'Layer-0 polyline pattern', text: target.serialize()}], {
          options: {colorMode: 'color'},
        }).previewSVG;
        const rows = [...svg.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">/g)];
        const expectedColor = closed && !byBlockPaint ? '#ffffff' : '#00ff00';
        const colors = references(target).map(ref => rows.find(row => row[2] === ref.id + '/2')[1]);
        assert.deepEqual(colors, [byBlockPaint ? '#224466' : expectedColor, expectedColor]);
      };
      assertPlot(editor, false);
      assert.equal(editor.updateLayer('Host', {linetype: 'continuous'}).ok, true);
      assertPlot(editor, true);
      assert.equal(editor.undo().ok, true);
      assertPlot(editor, false);
      assert.equal(editor.redo().ok, true);
      const native = editor.serialize();
      const reopened = createEditor(JSON.parse(native));
      assert.deepEqual(reopened.state.blocks, [definition]);
      assertPlot(reopened, true);
      const wire = reopened.exportDXF();
      const records = readDXF(wire).records;
      const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
      const polyline = records.find(row => row.type === 'LWPOLYLINE' && field(row, 330) === field(owner, 5));
      assert.deepEqual([8, 62, 70, 370, 6, 420].map(code => field(polyline, code)),
        ['0', closed ? (byBlockPaint ? '0' : undefined) : '256', closed ? '1' : '0', closed ? '-2' : '-1',
          byBlock || explicitPattern ? linetype : undefined, closed && !byBlockPaint ? '16777215' : undefined]);
      assert.deepEqual(polyline.groups.filter(([code]) => [10, 20, 40, 41, 42].includes(code)),
        polygonGroups(member.points.map(({x, y}) => [x, y])).map(([code, value]) => [code, String(value)]));
      const received = create(importDXF(wire));
      assert.deepEqual(received.state.blocks[0].entities.at(-1), member);
      assertPlot(received, true);
      for (const ref of references(received)) {
        const expanded = expandedInsertEntities(ref, received.state).at(-1);
        assert.equal(expanded.layer, 'Host');
        assert.equal(expanded.closed, closed);
        assert.equal(expanded.linetypeSource, undefined);
        assert.equal(entityEdges(expanded, received.state).length, closed ? 4 : 3);
      }
      if (byBlock) {
        const invalid = JSON.parse(native);
        invalid.blocks[0].entities.at(-1).linetype = 'center';
        assert.throws(() => createEditor(invalid), /Invalid entity (color-source|linetype-source) metadata/);
      }
    });
  }
}

for (const [label, linetype, byBlock] of [
  ['default ByLayer', undefined, false],
  ['explicit ByLayer', 'BYLAYER', false],
  ['ByBlock', 'BYBLOCK', true],
]) {
  for (const closed of [false, true]) {
    test(`a named-layer ${closed ? 'closed' : 'open'} LWPOLYLINE preserves ${label} linetype and its own layer`, () => {
      const imported = importDXF(drawing(linetype ? [[6, linetype]] : [], {
        polyline: [[90, 4], [70, Number(closed)], ...polygonVertices],
        memberLinetype: 'HIDDEN', memberWeight: 25,
        hostLinetype: 'DASHED', insertLinetype: 'CENTER', hostWeight: 70, insertWeight: 50,
      }));
      assert.equal(expansion(imported), undefined);
      assert.equal(imported.report.unsupportedEntities, 0);
      const editor = create(imported);
      assert.equal(editor.state.blocks.length, 1);
      const [definition] = editor.state.blocks;
      const member = definition.entities.at(-1);
      assert.deepEqual(definition.entities.map(row => row.type), ['MTEXT', 'MTEXT', 'PLINE']);
      assert.deepEqual(member, {
        type: 'PLINE', layer: 'Geometry', closed, points: [{x: 2, y: 2}, {x: 8, y: 2}, {x: 7, y: 5}, {x: 2, y: 6}],
        ...(byBlock ? {linetypeSource: 'byblock'} : {}),
      });
      const assertPlot = (target, edited) => {
        assert.deepEqual(plottedDashes(target), byBlock ? ['8 2 1 2', edited ? undefined : '4 2'] : ['2 1', '2 1']);
        assert.deepEqual(plottedWidths(target), [0.25, 0.25]);
        const svg = buildPlotHTML([{title: 'Named-layer polyline pattern', text: target.serialize()}], {
          options: {colorMode: 'color'},
        }).previewSVG;
        const rows = [...svg.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">/g)];
        assert.deepEqual(references(target).map(ref => rows.find(row => row[2] === ref.id + '/2')[1]), ['#ff0000', '#ff0000']);
      };
      assertPlot(editor, false);
      assert.equal(editor.updateLayer('Host', {linetype: 'continuous', color: '#663399', lineweight: 0.9}).ok, true);
      assertPlot(editor, true);
      assert.equal(editor.undo().ok, true);
      assertPlot(editor, false);
      assert.equal(editor.redo().ok, true);
      const reopened = createEditor(JSON.parse(editor.serialize()));
      assert.deepEqual(reopened.state.blocks, [definition]);
      assertPlot(reopened, true);
      const wire = reopened.exportDXF();
      const records = readDXF(wire).records;
      const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
      const polyline = records.find(row => row.type === 'LWPOLYLINE' && field(row, 330) === field(owner, 5));
      assert.deepEqual([8, 62, 70, 370, 6, 420].map(code => field(polyline, code)),
        ['Geometry', undefined, closed ? '1' : '0', '-1', byBlock ? 'BYBLOCK' : undefined, undefined]);
      const received = create(importDXF(wire));
      assert.deepEqual(received.state.blocks[0].entities.at(-1), member);
      assertPlot(received, true);
      for (const ref of references(received)) {
        const expanded = expandedInsertEntities(ref, received.state).at(-1);
        assert.equal(expanded.layer, 'Geometry');
        assert.equal(expanded.closed, closed);
        assert.equal(expanded.linetypeSource, undefined);
        assert.equal(entityEdges(expanded, received.state).length, closed ? 4 : 3);
      }
      assert.equal(received.updateLayer('Geometry', {visible: false}).ok, true);
      for (const ref of references(received)) {
        assert.deepEqual(visibleInsertEntities(ref, received.state).map(member => member.type), ['MTEXT', 'MTEXT']);
      }
    });
  }
}

for (const [label, byBlockPaint, byBlockWeight] of namedLayerInheritance) {
  for (const closed of [false, true]) {
    test(`a named-layer ${closed ? 'closed' : 'open'} LWPOLYLINE preserves ${label} independently of its linetype`, () => {
      const weight = byBlockWeight ? -2 : -1;
      const imported = importDXF(drawing([[6, 'BYBLOCK'], [62, byBlockPaint ? 0 : 256], [370, weight]], {
        polyline: [[90, 4], [70, Number(closed)], ...polygonVertices],
        memberLinetype: 'HIDDEN', memberWeight: 25, hostLinetype: 'DASHED', insertLinetype: 'CENTER',
        hostWeight: 70, insertWeight: 50,
      }));
      assert.equal(expansion(imported), undefined);
      assert.equal(imported.report.unsupportedEntities, 0);
      const editor = create(imported);
      assert.equal(editor.state.blocks.length, 1);
      const [definition] = editor.state.blocks;
      const member = definition.entities.at(-1);
      assert.deepEqual(definition.entities.map(row => row.type), ['MTEXT', 'MTEXT', 'PLINE']);
      assert.deepEqual(member, {
        type: 'PLINE', layer: 'Geometry', closed, linetypeSource: 'byblock',
        points: [{x: 2, y: 2}, {x: 8, y: 2}, {x: 7, y: 5}, {x: 2, y: 6}],
        ...(byBlockPaint ? {colorSource: 'byblock'} : {}),
        ...(byBlockWeight ? {lineweightSource: 'byblock'} : {}),
      });
      const assertPlot = (target, hostColor, hostWeight) => {
        const svg = buildPlotHTML([{title: 'Named-layer polyline appearance', text: target.serialize()}], {
          options: {colorMode: 'color'},
        }).previewSVG;
        const rows = [...svg.matchAll(/<g color="([^"]+)" data-entity="([^"]+)">/g)];
        const colors = references(target).map(ref => rows.find(row => row[2] === ref.id + '/2')[1]);
        assert.deepEqual(colors, byBlockPaint ? ['#224466', hostColor] : ['#ff0000', '#ff0000']);
        assert.deepEqual(plottedWidths(target), byBlockWeight ? [0.5, hostWeight] : [0.25, 0.25]);
        assert.deepEqual(plottedDashes(target), ['8 2 1 2', '4 2']);
      };
      assertPlot(editor, '#00ff00', 0.7);
      assert.equal(editor.updateLayer('Host', {color: '#663399', lineweight: 0.9}).ok, true);
      assertPlot(editor, '#663399', 0.9);
      assert.equal(editor.undo().ok, true);
      assertPlot(editor, '#00ff00', 0.7);
      assert.equal(editor.redo().ok, true);
      const reopened = createEditor(JSON.parse(editor.serialize()));
      assert.deepEqual(reopened.state.blocks, [definition]);
      assertPlot(reopened, '#663399', 0.9);
      const wire = reopened.exportDXF();
      const records = readDXF(wire).records;
      const owner = records.find(row => row.type === 'BLOCK_RECORD' && field(row, 2) === 'Mixed');
      const polyline = records.find(row => row.type === 'LWPOLYLINE' && field(row, 330) === field(owner, 5));
      assert.deepEqual([8, 62, 70, 370, 6, 420].map(code => field(polyline, code)),
        ['Geometry', byBlockPaint ? '0' : undefined, closed ? '1' : '0', String(weight), 'BYBLOCK', undefined]);
      const received = create(importDXF(wire));
      assert.deepEqual(received.state.blocks[0].entities.at(-1), member);
      assertPlot(received, '#663399', 0.9);
      for (const ref of references(received)) {
        const expanded = expandedInsertEntities(ref, received.state).at(-1);
        assert.equal(expanded.layer, 'Geometry');
        assert.equal(expanded.closed, closed);
        assert.notEqual(expanded.colorSource, 'byblock');
        assert.equal(expanded.lineweightSource, undefined);
        assert.equal(entityEdges(expanded, received.state).length, closed ? 4 : 3);
      }
      assert.equal(received.updateLayer('Geometry', {visible: false}).ok, true);
      for (const ref of references(received)) {
        assert.deepEqual(visibleInsertEntities(ref, received.state).map(member => member.type), ['MTEXT', 'MTEXT']);
      }
    });
  }
}

test('unsupported LWPOLYLINE members keep the existing block fallback', () => {
  const vertexOption = (...groups) => [[90, 4], [70, 1], ...polygonVertices.slice(0, 2), ...groups, ...polygonVertices.slice(2)];
  for (const [label, polyline, options = {}] of [
    ['vertex widths', vertexOption([40, 0.5], [41, 0.5])],
    ['duplicate zero width on one vertex', vertexOption([40, 0], [40, 0])],
    ['zero attribute before any vertex', [[90, 4], [70, 1], [42, 0], ...polygonVertices]],
    ['zero attribute before its vertex Y coordinate', [[90, 4], [70, 1], polygonVertices[0], [41, 0], ...polygonVertices.slice(1)]],
    ['zero attributes out of vertex order', vertexOption([42, 0], [40, 0])],
    ['layer zero with a nonzero width', vertexOption([40, 0.5]), {lineLayer: '0'}],
    ['layer zero with duplicate zero bulges', vertexOption([42, 0], [42, 0]), {lineLayer: '0'}],
    ['layer zero with a zero tag before any vertex', [[90, 4], [70, 1], [42, 0], ...polygonVertices], {lineLayer: '0'}],
    ['constant width', [[43, 0.5], ...closedPolyline]],
    ['elevation', [[38, 2], ...closedPolyline]],
    ['tilted extrusion', [[210, 0], [220, 1], [230, 0], ...closedPolyline]],
    ['single vertex', [[90, 1], [70, 0], ...polygonVertices.slice(0, 2)]],
    ['open plinegen flag', [[90, 4], [70, 128], ...polygonVertices]],
    ['closed plinegen flag', [[90, 4], [70, 129], ...polygonVertices]],
    ['open adjacent duplicate', [[90, 3], ...polygonGroups([polygonCoordinates[0], ...polygonCoordinates.slice(0, 2)])]],
    ['wrong vertex count', [[90, 5], [70, 1], ...polygonVertices]],
    ['repeated Y', vertexOption([20, 22])],
    ['duplicate end vertex', [[90, 5], [70, 1], ...polygonGroups([...polygonCoordinates, polygonCoordinates[0]])]],
    ['layer zero with drawing-default lineweight', [[370, -3], ...closedPolyline], {lineLayer: '0'}],
    ['layer zero with nonstandard explicit lineweight', [[370, 37], ...closedPolyline], {lineLayer: '0'}],
    ['layer zero with conflicting lineweights', [[370, -1], [370, -2], ...closedPolyline], {lineLayer: '0'}],
    ['layer zero with custom linetype', [[370, 35], [6, 'LC_CUSTOM'], ...closedPolyline], {lineLayer: '0'}],
    ['layer zero with scaled explicit linetype', [[370, 35], [6, 'HIDDEN'], [48, 2], ...closedPolyline], {lineLayer: '0'}],
    ['layer zero with conflicting linetypes', [[6, 'BYBLOCK'], [6, 'BYLAYER'], ...closedPolyline], {lineLayer: '0'}],
    ['layer zero with scaled ByBlock linetype', [[6, 'BYBLOCK'], [48, 2], ...closedPolyline], {lineLayer: '0'}],
    ['named layer with conflicting linetypes', [[6, 'BYBLOCK'], [6, 'HIDDEN'], ...closedPolyline]],
    ['named layer with scaled ByBlock linetype', [[6, 'BYBLOCK'], [48, 2], ...closedPolyline]],
    ['named layer with conflicting paint', [[62, 0], [420, 0x663399], ...closedPolyline]],
    ['named layer with conflicting lineweights', [[370, -2], [370, 35], ...closedPolyline]],
    ['layer zero with out-of-range true color', [[370, 35], [420, 0x1000000], ...closedPolyline], {lineLayer: '0'}],
    ['layer zero with conflicting paint', [[370, 35], [62, 0], [420, 0x663399], ...closedPolyline], {lineLayer: '0'}],
    ['layer zero with unsupported ACI', [[370, 35], [62, 2], ...closedPolyline], {lineLayer: '0'}],
    ['mismatched owner', closedPolyline, {lineOwner: 'B1'}],
  ]) {
    const imported = importDXF(drawing([], {polyline, ...options}));
    assert.equal(create(imported).state.blocks.length, 0, label);
    assert.equal(expansion(imported)?.count, 2, label);
  }
});

test('blocks without ByBlock MTEXT and bulged LWPOLYLINE members keep their definition', () => {
  const vertexOption = (...groups) => [[90, 4], [70, 1], ...polygonVertices.slice(0, 2), ...groups, ...polygonVertices.slice(2)];
  for (const [label, groups, options] of [
    ['ByBlock LINE without qualifying MTEXT', [[62, 0]], {textByBlock: false}],
    ['CIRCLE without qualifying MTEXT', [], {circle: true, textByBlock: false}],
    ['ARC without qualifying MTEXT', [], {arcAngles: [330, 30], textByBlock: false}],
    ['polyline without qualifying MTEXT', [], {polyline: closedPolyline, textByBlock: false}],
    ['layer zero with a nonzero bulge', [], {polyline: vertexOption([42, 0.5]), lineLayer: '0'}],
    ['bulge', [], {polyline: vertexOption([42, 0.5])}],
  ]) {
    const imported = importDXF(drawing(groups, options));
    const editor = create(imported);
    assert.equal(editor.state.blocks.length, 1, label);
    assert.equal(expansion(imported), undefined, label);
    assert.equal(editor.state.entities.filter(entity => entity.type === 'INSERT').length, 2, label);
    if (label.includes('bulge')) {
      const member = editor.state.blocks[0].entities.find(entity => entity.type === 'PLINE');
      assert.deepEqual(member.bulges, [0.5, 0, 0, 0], label);
    }
  }
});
