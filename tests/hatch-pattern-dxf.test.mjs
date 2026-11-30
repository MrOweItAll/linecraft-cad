import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditor, hatchGeometry} from '../core.mjs';
import {importDXF, readDXF} from '../dwg-import.mjs';

const radians=degrees=>degrees*Math.PI/180;
const load=source=>createEditor(JSON.parse(importDXF(source).text));
const hatch=editor=>editor.getModelEntities().find(entity=>entity.type==='HATCH');
const ok=result=>assert.equal(result.ok,true,result.message);
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);

function fixture({side=10, rotation=30, scale=1, extra=[], associative=0, angle=rotation+45,
  familyCount=1, color=7, name='ANSI31', hatchStyle=1, pathFlags=3}={}) {
  const normal=[-Math.sin(radians(angle)),Math.cos(radians(angle))],pitch=3.175*scale;
  return [[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1032'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'ENTITIES'],[0,'HATCH'],[5,'21'],[100,'AcDbEntity'],[8,'0'],[62,color],
    [100,'AcDbHatch'],[10,0],[20,0],[30,0],[210,0],[220,0],[230,1],[2,name],[70,0],[71,associative],
    [91,1],[92,pathFlags],[72,0],[73,1],[93,4],[10,0],[20,0],[10,side],[20,0],
    [10,side],[20,side],[10,0],[20,side],[97,0],[75,hatchStyle],[76,1],[52,rotation],[41,scale],[77,0],
    [78,familyCount],[53,angle],[43,0],[44,0],[45,normal[0]*pitch],[46,normal[1]*pitch],[79,0],...extra,[98,0],
    [0,'LINE'],[5,'22'],[10,-22],[20,-12],[11,-17],[21,-9],[0,'ENDSEC'],[0,'EOF']].flat().join('\n')+'\n';
}

function compareStrokes(actual, expected, shift) {
  assert.equal(actual.length,expected.length);
  for(const [index,line] of actual.entries())for(const [side,p] of line.entries()){
    close(p.x,expected[index][side].x+shift.x);
    close(p.y,expected[index][side].y+shift.y);
  }
}

function move(editor,x,y) {
  editor.select([hatch(editor).id]);
  for(const token of ['MOVE','0,0',`${x},${y}`])ok(editor.execute(token));
}

test('two ANSI31 translations preserve all realized 75-degree strokes',()=>{
  const editor=load(fixture()),before=hatch(editor),strokes=hatchGeometry(before).segments;
  assert.equal(strokes.length,4);
  for(const [iteration,x] of [[1,100],[2,200]]){
    move(editor,100,0);
    const entity=hatch(editor),geometry=hatchGeometry(entity).segments;
    assert.deepEqual(entity.origin,{x,y:0});
    assert.equal(entity.angle,75);
    close(entity.spacing,3.175);
    assert.equal(entity.boundary.points[0].x,iteration*100);
    compareStrokes(geometry,strokes,{x,y:0});
    for(const [a,b] of geometry)close(Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,75);
  }
  ok(editor.undo());
  compareStrokes(hatchGeometry(hatch(editor)).segments,strokes,{x:100,y:0});
  ok(editor.redo());
  compareStrokes(hatchGeometry(hatch(editor)).segments,strokes,{x:200,y:0});
});

test('ANSI31 phase moves with its boundary through native and DXF save/reopen',()=>{
  const editor=load(fixture({side:100,rotation:0,scale:10}));
  const original=hatchGeometry(hatch(editor)).segments;
  assert.equal(original.length,5);
  move(editor,37.5,11);
  const worked=hatch(editor);
  assert.deepEqual(worked.boundary.points[0],{x:37.5,y:11});
  assert.deepEqual(worked.origin,{x:37.5,y:11});
  close(worked.spacing,31.75);
  const native=createEditor(JSON.parse(editor.serialize()));
  assert.deepEqual(hatch(native),worked);
  const output=native.exportDXF();
  const record=readDXF(output).records.find(record=>record.type==='HATCH');
  const tag=code=>record.groups.find(([id])=>id===code)[1];
  assert.equal(tag(2),'ANSI31');
  close(Number(tag(41)),10);
  assert.deepEqual([tag(52),tag(53),tag(43),tag(44)],['0','45','37.5','11']);
  const after=load(output);
  compareStrokes(hatchGeometry(hatch(after)).segments,original,{x:37.5,y:11});
  assert.deepEqual(after.getModelEntities().find(entity=>entity.type==='LINE').start,{x:-22,y:-12});
});

test('existing Linecraft parallel hatches reopen and unsupported source patterns are reported',()=>{
  const native=createEditor();
  const entity={id:'local',type:'HATCH',layer:'0',boundary:{type:'PLINE',closed:true,
    points:[{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}]},pattern:'parallel',angle:32,spacing:2.2,origin:{x:1,y:2}};
  const editor=createEditor({...JSON.parse(native.serialize()),entities:[entity]});
  const reopened=hatch(load(editor.exportDXF()));
  assert.equal(reopened.ansi31Pitch,undefined);
  compareStrokes(hatchGeometry(reopened).segments,hatchGeometry(entity).segments,{x:0,y:0});
  for(const options of [{associative:1},{familyCount:2},{extra:[[49,2]]},{extra:[[53,75]]},
    {extra:[[92,3],[72,0],[73,1],[93,3],[10,1],[20,1],[10,2],[20,1],[10,2],[20,2],[97,0]]},
    {extra:[[78,1]]},{extra:[[52,30]]},{angle:74},{name:'ANSI32'},{hatchStyle:2,pathFlags:2}]){
    const result=importDXF(fixture(options));
    assert.deepEqual(result.report.unsupportedByType,{HATCH:1});
    assert.deepEqual(JSON.parse(result.text).entities.map(entity=>entity.type),['LINE']);
  }
});
