import assert from 'node:assert/strict';
import test from 'node:test';
import {annotationPrimitives, createEditor, formatDimension} from '../core.mjs';
import {importDXF, readDXF} from '../dwg-import.mjs';

const pairs = rows => rows.flat().join('\n') + '\n';
const ok = result => assert.equal(result.ok, true, result.message);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
const dimension = editor => editor.getModelEntities().find(entity => entity.type === 'DIMENSION');
const parsed = text => createEditor(JSON.parse(importDXF(text).text));
const tags = editor => readDXF(editor.exportDXF()).records.find(record => record.type === 'DIMENSION').groups;
const comparePoint = ({x,y}, [a,b]) => { near(x,a); near(y,b); };

function drawing(oblique=[], {p2=[12,4], axis=30, aligned=false, originZ=0}={}) {
  return pairs([[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1018'],[9,'$INSUNITS'],[70,1],[0,'ENDSEC'],
    [0,'SECTION'],[2,'ENTITIES'],[0,'DIMENSION'],[5,'20'],[8,'0'],[3,'Standard'],[70,aligned?33:32],
    [10,0],[20,10],[30,0],[13,0],[23,0],[33,originZ],[14,p2[0]],[24,p2[1]],[34,0],
    ...(aligned?[]:[[50,axis]]),...oblique,
    [0,'LINE'],[5,'21'],[10,-22],[20,-12],[11,-17],[21,-9],[0,'ENDSEC'],[0,'EOF']]);
}

test('rotated oblique extension intersections, measurement, editable origins and group 52 survive an exchange', () => {
  const editor = parsed(drawing([[52,60]]));
  const first = dimension(editor);
  assert.equal(first.obliqueAngle, 60);
  assert.deepEqual([first.p1, first.p2], [{x:0,y:0}, {x:12,y:4}]);
  const geometry = annotationPrimitives(first, editor.state);
  // AutoCAD measures the original definition points along the dimension axis.
  near(geometry.measurement, 6*Math.sqrt(3)+2);
  comparePoint(geometry.dimensionLine[0], [0,10]);
  comparePoint(geometry.dimensionLine[1], [12,10+4*Math.sqrt(3)]);
  comparePoint(geometry.segments[0][0], [0,2/Math.sqrt(3)]);
  comparePoint(geometry.segments[0][1], [0,10+2.5/Math.sqrt(3)]);
  comparePoint(geometry.segments[1][0], [12,4+2/Math.sqrt(3)]);
  comparePoint(geometry.segments[1][1], [12,10+4*Math.sqrt(3)+2.5/Math.sqrt(3)]);

  editor.select([first.id]);
  for (const token of ['MOVE','0,0','5,-3']) ok(editor.execute(token));
  const moved = dimension(editor);
  assert.deepEqual(moved.p2, {x:17,y:1});
  ok(editor.undo());
  assert.deepEqual(dimension(editor), first);
  ok(editor.redo());
  assert.deepEqual(dimension(editor), moved);

  const native = createEditor(JSON.parse(editor.serialize()));
  assert.deepEqual(dimension(native), moved);
  const exported = tags(native);
  assert.deepEqual(exported.filter(([code])=>code===52), [[52,'60']]);
  const group = exported.findIndex(([code])=>code===52);
  assert.deepEqual(exported.slice(0,group).findLast(([code])=>code===100), [100,'AcDbDimension']);
  const exchanged = parsed(native.exportDXF());
  const restored = dimension(exchanged);
  assert.equal(restored.obliqueAngle, 60);
  assert.deepEqual([restored.p1, restored.p2, restored.placement], [moved.p1, moved.p2, moved.placement]);
  near(formatDimension(restored, exchanged.state).measurement, 6*Math.sqrt(3)+2);
  const sentinel = exchanged.getModelEntities().find(entity=>entity.type==='LINE');
  assert.deepEqual([sentinel.start, sentinel.end], [{x:-22,y:-12},{x:-17,y:-9}]);
});

test('omitted and explicit perpendicular controls retain their individual DXF representations', () => {
  for (const angle of [undefined,0,90]) {
    const editor = parsed(drawing(angle===undefined?[]:[[52,angle]]));
    const entity = dimension(editor);
    assert.equal(entity.obliqueAngle, angle);
    near(formatDimension(entity, editor.state).measurement, 6*Math.sqrt(3)+2);
    assert.deepEqual(tags(editor).filter(([code])=>code===52), angle===undefined?[]:[[52,String(angle)]]);
  }
});

test('an origin beyond the dimension line reverses its own oblique offsets', () => {
  const editor = parsed(drawing([[52,60]], {p2:[12,20]}));
  const geometry = annotationPrimitives(dimension(editor), editor.state);
  near(geometry.measurement, 6*Math.sqrt(3)+10);
  comparePoint(geometry.dimensionLine[1], [12,10+4*Math.sqrt(3)]);
  comparePoint(geometry.segments[1][0], [12,20-2/Math.sqrt(3)]);
  comparePoint(geometry.segments[1][1], [12,10+4*Math.sqrt(3)-2.5/Math.sqrt(3)]);
});

test('aligned, rotated, and reflected oblique dimensions keep editable angle semantics', () => {
  const editor = parsed(drawing([[52,60]], {aligned:true,p2:[12,0]}));
  const original = structuredClone(dimension(editor));
  assert.equal(original.kind,'aligned');
  assert.equal(original.obliqueAngle,60);
  const initial = annotationPrimitives(original, editor.state);
  near(initial.measurement,12);
  comparePoint(initial.segments[0][0], [1/Math.sqrt(3),1]);
  editor.select([original.id]);
  for(const input of ['ROTATE','0,0','90'])ok(editor.execute(input));
  const rotated = dimension(editor);
  assert.equal(rotated.obliqueAngle,60);
  comparePoint(annotationPrimitives(rotated,editor.state).segments[0][0], [-1,1/Math.sqrt(3)]);
  editor.select([rotated.id]);
  for(const input of ['MIRROR','0,0','1,0','Y'])ok(editor.execute(input));
  const reflected = dimension(editor);
  assert.equal(reflected.obliqueAngle,-60);
  comparePoint(annotationPrimitives(reflected,editor.state).segments[0][0], [-1,-1/Math.sqrt(3)]);
  assert.deepEqual(tags(editor).filter(([code])=>code===52), [[52,'-60']]);
  assert.equal(dimension(parsed(editor.exportDXF())).obliqueAngle,-60);
});

test('ordinary import reflects the relative angle and axis when expanding a reflected block', () => {
  const records = [[0,'SECTION'],[2,'BLOCKS'],[0,'BLOCK'],[2,'SLANT'],[70,0],[10,0],[20,0],
    [0,'DIMENSION'],[3,'Standard'],[70,32],[10,0],[20,10],[13,0],[23,0],[14,12],[24,4],[50,30],[52,60],
    [0,'ENDBLK'],[0,'ENDSEC'],[0,'SECTION'],[2,'ENTITIES'],[0,'INSERT'],[2,'SLANT'],[10,7],[20,-2],
    [41,-2],[42,2],[43,2],[50,90],[0,'ENDSEC'],[0,'EOF']];
  const editor = parsed(pairs(records)), entity = dimension(editor);
  assert.equal(entity.obliqueAngle,-60);
  near(entity.axisAngle,-120);
  const geometry = annotationPrimitives(entity,editor.state);
  near(geometry.measurement,12*Math.sqrt(3)+4);
  comparePoint(geometry.segments[0][0],[7-4/Math.sqrt(3),-2]);
  comparePoint(geometry.segments[0][1],[-13-5/Math.sqrt(3),-2]);
});

test('unrepresentable group 52 declarations or edits refuse without changing an existing drawing', () => {
  const invalid=[drawing([[52,'bad']]),drawing([[52,180]]),drawing([[52,60],[52,-60]]),
    drawing([[52,60],[210,1]]),drawing([[52,60],[210,'bad']]), drawing([[52,60]],{originZ:2}),
    drawing([[52,60]],{p2:[12,'bad']}),drawing([[52,60]],{axis:'NaN'})];
  for(const input of invalid){
    assert.throws(()=>importDXF(input), error=>error.code==='DXF_DIMENSION_OBLIQUE');
  }
  const editor=parsed(drawing([[52,60]])), id=dimension(editor).id;
  ok(editor.applyRevision({label:'Change dimension extension direction',steps:[{op:'dimension',id,patch:{obliqueAngle:-60}}]}));
  assert.equal(dimension(editor).obliqueAngle,-60);
  const before=editor.serialize();
  const result=editor.applyRevision({label:'Invalid extension',steps:[{op:'dimension',id,patch:{obliqueAngle:90}},{op:'dimension',id,patch:{obliqueAngle:180}}]});
  assert.equal(result.ok,false);
  assert.equal(editor.serialize(),before);
  ok(editor.undo());
  assert.equal(dimension(editor).obliqueAngle,60);
});
