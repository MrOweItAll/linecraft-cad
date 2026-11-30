import assert from 'node:assert/strict';
import test from 'node:test';
import {annotationPrimitives, createEditor} from '../core.mjs';
import {importDXF, readDXF} from '../dwg-import.mjs';

const pairs = rows => rows.flat().join('\n') + '\n';
const ok = result => assert.equal(result.ok, true, result.message);
const parse = text => createEditor(JSON.parse(importDXF(text).text));
const dimensions = editor => editor.getModelEntities().filter(entity => entity.type === 'DIMENSION');

function drawing({movement=2, midpoint=[[11,60],[21,18],[31,0]], flags=160, extra=[],
  placement=[30,10], textAbove=1, styleName='Free Placement', height=2.5, gap=.625, overshoot=1.25,
  origins=[[0,0],[30,0]]}={}) {
  return pairs([[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1018'],[9,'$INSUNITS'],[70,1],[0,'ENDSEC'],
    [0,'SECTION'],[2,'TABLES'],[0,'TABLE'],[2,'DIMSTYLE'],[70,1],
    [0,'DIMSTYLE'],[105,'10'],[2,'Free Placement'],[140,height],[41,1.5],[147,gap],[44,overshoot],[77,textAbove],
    ...(movement===null?[]:[[279,movement]]),
    [0,'ENDTAB'],[0,'ENDSEC'],[0,'SECTION'],[2,'ENTITIES'],
    [0,'DIMENSION'],[5,'20'],[8,'0'],[3,styleName],[70,flags],[71,5],
    [10,placement[0]],[20,placement[1]],[13,origins[0][0]],[23,origins[0][1]],
    [14,origins[1][0]],[24,origins[1][1]],...midpoint,...extra,
    [0,'DIMENSION'],[5,'21'],[8,'0'],[3,'Free Placement'],[70,32],
    [10,30],[20,50],[13,0],[23,40],[14,30],[24,40],[11,15],[21,51.9],
    [0,'LINE'],[5,'22'],[10,-22],[20,-12],[11,-17],[21,-9],[0,'ENDSEC'],[0,'EOF']]);
}

test('DXF free text placement is distinct from automatic placement and survives editable exchange', () => {
  const editor = parse(drawing());
  const [manual, automatic] = dimensions(editor);
  assert.deepEqual(manual.textMidpoint, {x:60,y:18});
  assert.equal(automatic.textMidpoint, undefined);
  const manualPicture = annotationPrimitives(manual, editor.state);
  const autoPicture = annotationPrimitives(automatic, editor.state);
  assert.equal(manualPicture.measurement, 30);
  assert.deepEqual(manualPicture.textMidpoint, {x:60,y:18});
  assert.deepEqual(manualPicture.texts[0].position, {x:60,y:16.75});
  assert.deepEqual(manualPicture.segments.map(segment => segment.map(point => ({x:point.x,y:point.y+40}))), autoPicture.segments);

  editor.select([manual.id]);
  for (const token of ['MOVE','0,0','5,-3']) ok(editor.execute(token));
  const moved = dimensions(editor)[0];
  assert.deepEqual(moved.textMidpoint, {x:65,y:15});
  ok(editor.undo());
  assert.deepEqual(dimensions(editor)[0], manual);
  ok(editor.redo());
  assert.deepEqual(dimensions(editor)[0], moved);

  const reopened = createEditor(JSON.parse(editor.serialize()));
  assert.deepEqual(dimensions(reopened), [moved, automatic]);
  const output = reopened.exportDXF();
  const records = readDXF(output).records;
  const exported = records.filter(record => record.type === 'DIMENSION');
  assert.deepEqual(exported[0].groups.filter(([code])=>[11,21,31,70].includes(code)), [[11,'65'],[21,'15'],[31,'0'],[70,'160']]);
  assert.deepEqual(exported[1].groups.find(([code])=>code===70), [70,'32']);
  const style = records.find(record=>record.type==='DIMSTYLE'&&record.groups.some(([code,value])=>code===2&&value==='Free Placement'));
  assert.deepEqual(style.groups.find(([code])=>code===279), [279,'2']);
  const roundTrip = parse(output);
  assert.deepEqual(dimensions(roundTrip)[0].textMidpoint, moved.textMidpoint);
  assert.equal(dimensions(roundTrip)[1].textMidpoint, undefined);
  const sentinel = roundTrip.getModelEntities().find(entity=>entity.type==='LINE');
  assert.deepEqual([sentinel.start,sentinel.end],[{x:-22,y:-12},{x:-17,y:-9}]);
});

test('aligned free text transforms and accepts a validated midpoint property edit', () => {
  const editor = parse(drawing({flags:161}));
  const [manual] = dimensions(editor);
  assert.equal(manual.kind, 'aligned');
  editor.select([manual.id]);
  for (const token of ['ROTATE','0,0','90']) ok(editor.execute(token));
  assert.deepEqual(dimensions(editor)[0].textMidpoint, {x:-18,y:60});
  const rotated = editor.serialize();
  assert.equal(editor.setDimensionProperties(manual.id, {textMidpoint:{x:2,y:3,z:4}}).ok, false);
  assert.equal(editor.serialize(), rotated);
  ok(editor.setDimensionProperties(manual.id, {textMidpoint:{x:-15,y:62}}));
  assert.deepEqual(dimensions(editor)[0].textMidpoint, {x:-15,y:62});
  ok(editor.setDimensionProperties(manual.id, {textMidpoint:null}));
  assert.equal(dimensions(editor)[0].textMidpoint, undefined);
});

test('unsupported text movement and unrepresentable manual text are reported explicitly', () => {
  for (const options of [{movement:1,textAbove:0},{movement:3},{midpoint:[[11,60]]},
    {midpoint:[[11,60],[11,65],[21,18]]},{midpoint:[[11,60],[21,18],[31,1]]},
    {extra:[[210,0],[220,0],[230,-1]]},{extra:[[51,30]]},{extra:[[53,45]]},{extra:[[71,4]]},
    {extra:[[1001,'ACAD'],[1000,'DSTYLE'],[1002,'{'],[1070,279],[1070,1],[1002,'}']]}]) {
    assert.throws(()=>importDXF(drawing(options)), {code:'DXF_DIMENSION_TEXT_POSITION'});
  }
  for (const movement of [0,1,2]) {
    const ordinary = parse(drawing({movement,flags:32}));
    assert.equal(ordinary.state.dimStyles.find(style=>style.name==='Free Placement').textMovement,movement);
    assert.ok(dimensions(ordinary).every(entity=>entity.textMidpoint===undefined));
  }
});

test('mode-one displaced text adds a two-stroke leader to the dimension picture', () => {
  for(const [guide,elbow,center,v] of [
    [{x:60,y:18},{x:59.375,y:18},{x:15,y:10},1],
    [{x:12,y:24},{x:12.625,y:24},{x:15,y:10},-1],
    [{x:15,y:2},{x:14.375,y:2},{x:15,y:10},1],
  ]){
    const editor = parse(drawing({movement:1,midpoint:[[11,guide.x],[21,guide.y]]}));
    const [entity,automatic] = dimensions(editor);
    const geometry = annotationPrimitives(entity,editor.state);
    assert.equal(geometry.measurement,30);
    assert.deepEqual(entity.placement,{x:30,y:10});
    assert.deepEqual(geometry.textMidpoint,guide);
    assert.equal(geometry.arrows.length,2);
    assert.equal(geometry.segments.length,5);
    assert.deepEqual(geometry.segments[3],[center,elbow]);
    assert.deepEqual(geometry.segments[4][0],elbow);
    assert.ok((geometry.segments[4][1].x-guide.x)*v>0);
    assert.ok((geometry.texts[0].position.x-guide.x)*v>0);
    assert.equal(geometry.texts[0].position.y,guide.y+.625);
    assert.equal(automatic.textMidpoint,undefined);
    const output = editor.exportDXF();
    const records = readDXF(output).records;
    assert.equal(records.filter(record=>record.type==='LEADER').length,0);
    assert.deepEqual(dimensions(parse(output))[0],entity);
  }
});

test('mode-one near guides preserve the line and use the above-line landing only when needed', () => {
  for(const [height,gap,overshoot,cutoff] of [[2.5,.625,1.25,3.125],[4,.35,1.25,3.6],[2.5,.625,.25,2.125]]){
    const options = {movement:1,height,gap,overshoot};
    const at = parse(drawing({...options,midpoint:[[11,18],[21,10+cutoff-0.001]]}));
    const above = parse(drawing({...options,midpoint:[[11,18],[21,10+cutoff+0.001]]}));
    assert.equal(annotationPrimitives(dimensions(at)[0],at.state).segments.length,3);
    assert.equal(annotationPrimitives(dimensions(above)[0],above.state).segments.length,5);
  }
  const editor = parse(drawing({movement:1,midpoint:[[11,60],[21,11]]}));
  const [entity] = dimensions(editor);
  const geometry = annotationPrimitives(entity,editor.state);
  assert.equal(geometry.segments.length,4);
  assert.deepEqual(geometry.segments[3][0],{x:30,y:10});
  assert.deepEqual(geometry.textMidpoint,{x:60,y:11});
  assert.deepEqual(geometry.texts[0].position,{x:60,y:10.625});
  ok(editor.setDimensionProperties(entity.id,{textMidpoint:{x:60,y:18}}));
  assert.deepEqual(dimensions(editor)[0].placement,{x:30,y:10});
  assert.equal(annotationPrimitives(dimensions(editor)[0],editor.state).segments.length,5);
  ok(editor.undo());
  assert.deepEqual(dimensions(editor)[0],entity);
});

test('an aligned mode-one dimension rotates the leader landing and follows whole-dimension edits', () => {
  const editor = parse(drawing({movement:1,flags:161,origins:[[0,160],[24,178]],placement:[20.4,182.8],midpoint:[[11,35],[21,198]]}));
  const [manual] = dimensions(editor);
  const geometry = annotationPrimitives(manual,editor.state);
  const nearPoint = (actual, expected) => assert.ok(Math.hypot(actual.x-expected.x,actual.y-expected.y)<1e-9);
  nearPoint(geometry.segments[3][0],{x:8.4,y:173.8});
  nearPoint(geometry.segments[3][1],{x:34.5,y:197.625});
  const landing = geometry.segments[4];
  const delta = {x:landing[1].x-landing[0].x,y:landing[1].y-landing[0].y};
  assert.ok(Math.abs(delta.x*3-delta.y*4)<1e-9);
  editor.select([manual.id]);
  for(const step of ['ROTATE','0,0','90'])ok(editor.execute(step));
  const [rotated] = dimensions(editor);
  assert.deepEqual(rotated.textMidpoint,{x:-198,y:35});
  const newLeader = annotationPrimitives(rotated,editor.state).segments.slice(3);
  geometry.segments.slice(3).forEach((segment,index)=>segment.forEach((p,part)=>nearPoint(newLeader[index][part],{x:-p.y,y:p.x})));

  const tied = parse(drawing({movement:1,midpoint:[[11,15],[21,18]]}));
  const [centered] = dimensions(tied);
  const centeredLeader = annotationPrimitives(centered,tied.state).segments.slice(3);
  tied.select([centered.id]);
  for(const step of ['ROTATE','0,0','37'])ok(tied.execute(step));
  const rotatedTie = annotationPrimitives(dimensions(tied)[0],tied.state).segments.slice(3);
  const angle = 37*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  centeredLeader.forEach((segment,index)=>segment.forEach((p,part)=>nearPoint(rotatedTie[index][part],{x:p.x*c-p.y*s,y:p.x*s+p.y*c})));
});

test('move-line text preserves an omitted or explicit mode zero and its outside stroke', () => {
  for(const movement of [null,0]){
    const editor = parse(drawing({movement,placement:[30,18]}));
    const [manual,automatic] = dimensions(editor);
    const geometry = annotationPrimitives(manual,editor.state);
    assert.deepEqual(manual.placement,{x:30,y:18});
    assert.deepEqual(manual.textMidpoint,{x:60,y:18});
    assert.deepEqual(geometry.texts[0].position,{x:60,y:18.625});
    assert.equal(geometry.measurement,30);
    assert.equal(geometry.segments.length,4);
    assert.deepEqual(geometry.segments[2],[{x:1.5,y:18},{x:28.5,y:18}]);
    assert.deepEqual(geometry.segments[3][0],{x:30,y:18});
    assert.ok(geometry.segments[3][1].x>60);
    assert.equal(automatic.textMidpoint,undefined);
    const output = editor.exportDXF();
    const style = readDXF(output).records.find(record=>record.type==='DIMSTYLE'&&record.groups.some(([code,value])=>code===2&&value==='Free Placement'));
    assert.deepEqual(style.groups.filter(([code])=>code===279),movement===null?[]:[[279,'0']]);
    assert.deepEqual(dimensions(parse(output))[0],manual);
  }
});

test('moving a mode-zero text guide or placement grip keeps the guide and dimension line together', () => {
  const editor = parse(drawing({movement:null,placement:[30,18],midpoint:[[11,12],[21,18]],flags:161}));
  const [before] = dimensions(editor);
  assert.equal(annotationPrimitives(before,editor.state).segments.length,3);
  ok(editor.setDimensionProperties(before.id,{textMidpoint:{x:20,y:23}}));
  const [moved] = dimensions(editor);
  assert.deepEqual(moved.placement,{x:30,y:23});
  assert.deepEqual(moved.textMidpoint,{x:20,y:23});
  assert.deepEqual([moved.p1,moved.p2],[before.p1,before.p2]);
  ok(editor.undo());
  assert.deepEqual(dimensions(editor)[0],before);
  ok(editor.redo());
  assert.deepEqual(dimensions(editor)[0],moved);
  ok(editor.moveGrip(before.id,2,{x:30,y:29}));
  assert.deepEqual(dimensions(editor)[0].textMidpoint,{x:20,y:29});
  assert.equal(editor.setDimensionProperties(before.id,{placement:{x:30,y:11},textMidpoint:{x:16,y:31}}).ok,false);
  assert.deepEqual(dimensions(editor)[0].textMidpoint,{x:20,y:29});
  ok(editor.setDimensionProperties(before.id,{textMidpoint:null}));
  assert.deepEqual(dimensions(editor)[0].placement,{x:30,y:29});
  assert.equal(dimensions(editor)[0].textMidpoint,undefined);
});

test('unverified mode-zero text placement is refused without applying a partial import', () => {
  for(const options of [
    {movement:0,placement:[30,18],textAbove:0},
    {movement:0,placement:[30,18],styleName:'Unresolved Style'},
    {movement:0,placement:[30,10]},
    {movement:3,placement:[30,18]},
  ]) assert.throws(()=>importDXF(drawing(options)),{code:'DXF_DIMENSION_TEXT_POSITION'});
});

test('clipboard carries a manual text midpoint and treats absent and explicit default text movement equally', () => {
  const source = parse(drawing());
  source.select([dimensions(source)[0].id]);
  ok(source.copySelection({x:0,y:0}));
  const destination = createEditor();
  ok(destination.setClipboard(source.getClipboard()));
  for (const token of ['PASTECLIP','2,4']) ok(destination.execute(token));
  assert.deepEqual(dimensions(destination)[0].textMidpoint, {x:62,y:22});
  assert.equal(destination.state.dimStyles.find(style=>style.name==='Free Placement').textMovement, 2);

  const automatic = createEditor();
  ok(automatic.updateDimensionStyle('Standard', {textMovement:0}));
  for (const token of ['DIMLINEAR','0,0','30,0','15,10']) ok(automatic.execute(token));
  automatic.select([dimensions(automatic)[0].id]);
  ok(automatic.copySelection({x:0,y:0}));
  ok(destination.setClipboard(automatic.getClipboard()));
  for (const token of ['PASTECLIP','2,4']) ok(destination.execute(token));
  assert.equal(dimensions(destination)[1].textMidpoint, undefined);
});

test('an inline manual label interrupts the dimension line and keeps both extension lines', () => {
  const input = drawing({midpoint:[[11,15],[21,10],[31,0]]});
  const editor = parse(input);
  const geometry = annotationPrimitives(dimensions(editor)[0], editor.state);
  assert.equal(geometry.measurement, 30);
  assert.deepEqual(geometry.textMidpoint, {x:15,y:10});
  assert.equal(geometry.arrows.length, 2);
  assert.equal(geometry.segments.length, 4);
  const [left,right] = geometry.segments.slice(2);
  assert.deepEqual([left[0],right[1]], [{x:1.5,y:10},{x:28.5,y:10}]);
  assert.ok(left[1].x>9 && left[1].x<11);
  assert.equal(15-left[1].x,right[0].x-15);
  assert.equal(left[1].y,10);
  assert.equal(right[0].y,10);
});
