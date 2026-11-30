import assert from 'node:assert/strict';
import test from 'node:test';
import {annotationPrimitives, createEditor, hitTest} from '../core.mjs';
import {importDXF} from '../dwg-import.mjs';

const style = 'Fixture Dims';
const ok = result => assert.equal(result.ok, true, result.message);
const fromDXF = dxf => createEditor(JSON.parse(importDXF(dxf).text));
const last = editor => editor.getModelEntities().at(-1);
const picture = editor => annotationPrimitives(last(editor), editor.state);
const lines = g => g.segments.filter(segment => segment.every(p => p.y===12))
  .map(segment => segment.map(p => p.x)).sort(([a],[b])=>a-b);
const baseX = g => g.arrows.map(arrow => arrow[1].x);

function fixture({span, scale=1, fixed=true, reverse=false, override, kind='linear'}) {
  const editor = createEditor({settings:{units:'in'},
    textStyles:[{name:'Fixture Labels',defaultHeight:5,...(fixed?{dxfFixedHeight:true}:{})}],
    dimStyles:[{name:style,textStyle:'Fixture Labels',textHeight:2,gap:0.625,arrowSize:2.5,scale}],
    currentDimStyle:style,
  });
  for (const token of [kind==='linear'?'DIMLINEAR':'DIMALIGNED',`${reverse?span:0},0`,`${reverse?0:span},0`,`${span},12`]) ok(editor.execute(token));
  if (override!==undefined) ok(editor.setDimensionProperties(last(editor).id,{textOverride:override}));
  return editor;
}

test('short model spans place both arrows outside and move the label past the second extension', () => {
  for (const [scale,span,reverse] of [[1,4,false],[1,6,true],[2,10,false]]) {
    const editor=fixture({span,scale,reverse});
    const result=picture(editor);
    const arrow=2.5*scale;
    assert.deepEqual(baseX(result),[-arrow,span+arrow]);
    assert.equal(result.measurement,span);
    const body=lines(result);
    assert.equal(body.length,2);
    assert.equal(body[0][1],-arrow);
    assert.equal(body[1][0],span+arrow);
    assert.equal(reverse?body[1][1]:body[0][0],reverse?span+2*arrow:-2*arrow);
    assert.ok(reverse?result.texts[0].position.x<-2*arrow:result.texts[0].position.x>span+2*arrow);
    assert.equal(result.texts[0].position.y,12+0.625*scale);
    assert.equal(hitTest([last(editor)],result.texts[0].position,0.01,editor.state),last(editor).id);
    const dimension=last(editor);
    ok(editor.undo());
    assert.equal(editor.getModelEntities().length,0);
    ok(editor.redo());
    assert.deepEqual(last(editor),dimension);
    const native=createEditor(JSON.parse(editor.serialize()));
    assert.deepEqual(picture(native),result);
    const reopened=fromDXF(native.exportDXF());
    assert.equal(reopened.state.settings.units,'in');
    assert.deepEqual(picture(reopened),result);
    assert.deepEqual([last(reopened).p1,last(reopened).p2],[dimension.p1,dimension.p2]);
  }
});

test('arrow clearance includes both gaps and allows arrows inside at the measured boundary', () => {
  for (const [scale,cutoff] of [[1,6.25],[2,12.5]]) {
    const arrow=2.5*scale;
    const below=cutoff-0.001;
    assert.deepEqual(baseX(picture(fixture({span:below,scale}))),[-arrow,below+arrow]);
    const at=picture(fixture({span:cutoff,scale}));
    assert.deepEqual(baseX(at),[arrow,cutoff-arrow]);
    const body=lines(at);
    assert.equal(body.length,2);
    assert.deepEqual(body[0],[arrow,cutoff-arrow]);
    assert.equal(body[1][0],cutoff);
    assert.ok(at.texts[0].position.x>cutoff+arrow);
  }
});

test('horizontal text and arrows can fit independently above the dimension line', () => {
  for (const [span,scale,fixed,expectedInside] of [[18,1,true,true],[18,2,true,false],[18,2,false,true],[22,2,true,true]]) {
    const g=picture(fixture({span,scale,fixed}));
    assert.deepEqual(baseX(g),[2.5*scale,span-2.5*scale]);
    assert.equal(g.texts[0].position.x===span/2,expectedInside);
    assert.equal(lines(g).length,expectedInside?1:2);
  }
});

test('short text stays above the center when only the arrows must move outside', () => {
  const editor=fixture({span:4,override:'I'});
  const g=picture(editor);
  assert.equal(g.label,'I');
  assert.deepEqual(baseX(g),[-2.5,6.5]);
  assert.deepEqual(lines(g),[[-5,-2.5],[6.5,9]]);
  assert.deepEqual(g.texts[0].position,{x:2,y:12.625});
  assert.deepEqual(g.textMidpoint,{x:2,y:15.125});
  assert.deepEqual(picture(fromDXF(editor.exportDXF())),g);
});

const oblique = 53.13010235415598;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

function rotatedFixture(options, angle) {
  const editor = fixture(options);
  editor.select([last(editor).id]);
  for (const token of ['ROTATE', '0,0', String(angle)]) ok(editor.execute(token));
  const radians = angle * Math.PI / 180, c = Math.cos(radians), s = Math.sin(radians);
  const local = ({x, y}) => [x*c+y*s, y*c-x*s-12];
  return {editor, local};
}

test('rotated model dimensions keep the exterior label on the second-definition side', () => {
  for (const [angle, reverse, kind] of [[oblique, false, 'linear'], [oblique, true, 'linear'],
    [-36.86989764584402, false, 'linear'], [126.86989764584402, false, 'linear'],
    [90, false, 'linear'], [-90, false, 'linear'], [90, true, 'aligned'],
    [oblique, false, 'aligned'], [oblique, true, 'aligned']]) {
    const {editor, local} = rotatedFixture({span:4, reverse, kind}, angle);
    const geometry = picture(editor);
    const bases = geometry.arrows.map(([,a,b]) => (local(a)[0]+local(b)[0])/2).sort((a,b)=>a-b);
    near(bases[0], -2.5);
    near(bases[1], 6.5);
    near(geometry.measurement, 4);
    const [station, offset] = local(geometry.texts[0].position);
    assert.ok(reverse ? station < -5 : station > 9);
    near(offset, angle > 90 || angle === -90 ? -0.625 : 0.625);
    if (Math.abs(angle) === 90) assert.equal(geometry.texts[0].rotation, 90);
    assert.equal(geometry.segments.length, 4);
    assert.equal(hitTest([last(editor)], geometry.texts[0].position, 0.01, editor.state), last(editor).id);
  }
});

test('rotated short text stays centered between outward arrows and their exterior tails', () => {
  const {editor, local} = rotatedFixture({span:4, override:'I'}, oblique);
  const geometry = picture(editor);
  const segments = geometry.segments.map(segment => segment.map(local));
  const body = segments.filter(segment => segment.every(([, offset]) => Math.abs(offset) < 1e-9));
  assert.equal(body.length, 2);
  body.flat().forEach(([station], index) => near(station, [-5, -2.5, 6.5, 9][index]));
  const [station, offset] = local(geometry.textMidpoint);
  near(station, 2);
  near(offset, 3.125);
});

test('rotated arrows fit inside at the same clearance boundary as horizontal arrows', () => {
  for (const [angle, kind] of [[oblique, 'linear'], [10, 'linear'], [10, 'aligned']]) {
    for (const span of [6.25 - 1e-12, 6.25]) {
      const {editor, local} = rotatedFixture({span, kind}, angle);
      const geometry = picture(editor);
      near(geometry.measurement, span);
      const bases = geometry.arrows.map(([,a,b]) => (local(a)[0]+local(b)[0])/2);
      const baseOffset = span === 6.25 ? 2.5 : -2.5;
      near(bases[0], baseOffset);
      near(bases[1], span - baseOffset);
      assert.equal(geometry.segments.length, 4);
    }
  }
});
