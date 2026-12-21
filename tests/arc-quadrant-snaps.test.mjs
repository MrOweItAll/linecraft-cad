import test from 'node:test';
import assert from 'node:assert/strict';
import {arcPoint, bounds, createEditor, findSnap, snapCandidates} from '../core.mjs';
import {importDXF} from '../dwg-import.mjs';

const arc = (startAngle, sweepAngle) => ({
  type:'ARC', id:'a', layer:'0', center:{x:3,y:-4}, radius:10, startAngle, sweepAngle,
});
const quadrants = (entity, document) => snapCandidates(entity, document)
  .filter(c => c.type === 'quadrant').map(c => c.point);
const only = {settings:{snapModes:['quadrant']}};
const ok = result => assert.equal(result.ok,true,result.message);

test('quadrants follow the traced sweep in either direction, including a wrap through zero', () => {
  const wrapped = arc(330,100), clockwise = arc(25,-155);
  assert.deepEqual(quadrants(wrapped), [{x:13,y:-4}]);
  assert.deepEqual(quadrants(clockwise), [{x:13,y:-4},{x:3,y:-14}]);
  assert.deepEqual(quadrants(arc(15,30)), []);
  assert.deepEqual(quadrants(arc(-350,350)), [{x:13,y:-4},{x:3,y:6},{x:-7,y:-4},{x:3,y:-14}]);
  assert.equal(findSnap([wrapped],{x:3,y:6},0.25,only), null);
  assert.equal(findSnap([wrapped],{x:13.3,y:-4},0.25,only), null);
  assert.equal(findSnap([wrapped],{x:13,y:-4},0.25,{settings:{snapModes:['center']}}), null);
  assert.equal(bounds([wrapped]).maxX,13);
  assert.equal(bounds([clockwise]).minY,-14);
});

test('large radii do not turn the conservative bounds margin into an off-arc quadrant snap', () => {
  const r=1e12;
  for (const [start, sweep, end] of [
    [0,90,{x:0,y:r}], [0,-90,{x:0,y:-r}], [300,60,{x:r,y:0}], [30,-30,{x:r,y:0}],
    [359.9,0.1,{x:r,y:0}],
  ]) {
    const exact={...arc(start,sweep),center:{x:0,y:0},radius:r};
    const short={...exact,sweepAngle:sweep-Math.sign(sweep)*5e-12};
    assert.deepEqual(findSnap([exact],end,.001,only)?.point,end);
    assert.equal(findSnap([short],end,.001,only),null);
    assert.equal(findSnap([short],end,.001),null);
    assert.deepEqual(bounds([short]),bounds([short,exact]));
  }
});

test('unwrapped comparisons exclude near misses that round onto a quadrant after subtraction', () => {
  for(const [radius,start,sweep,target] of [
    [1e14,2e-14,-90,{x:0,y:-1e14}],
    [1e13,-359.8,179.79999999999995,{x:-1e13,y:0}],
  ]){
    const candidate={...arc(start,sweep),radius,center:{x:0,y:0}};
    assert.equal(findSnap([candidate],target,.001,only),null);
  }
  assert.deepEqual(quadrants(arc(-350,-105)), [{x:13,y:-4},{x:3,y:-14}]);
});

test('endpoint and midpoint priority survives coincident quadrants, including quadrant-only snapping', () => {
  const upper = arc(0,180);
  for (const [x,y,type] of [[13,-4,'endpoint'],[3,6,'midpoint'],[-7,-4,'endpoint']]) {
    assert.equal(findSnap([upper], {x,y}, 0.01).type, type);
    assert.deepEqual(findSnap([upper], {x,y}, 0.01, only), {entityId:'a',type:'quadrant',point:{x,y}});
  }
  assert.equal(findSnap([upper], {x:3,y:-14}, 0.01), null);
});

test('a rotated and scaled block exposes only the visible arc quadrants in drawing coordinates', () => {
  const child = {...arc(330,100),center:{x:0,y:0},layer:'Edges'};
  const e = createEditor({layers:[{name:'0'},{name:'Edges'}],
    blocks:[{name:'Part',base:{x:0,y:0},entities:[child]}],
    entities:[{id:'i',type:'INSERT',blockName:'Part',layer:'0',position:{x:50,y:20},scale:2,rotation:90}]});
  const insert = e.getModelEntities()[0];
  assert.deepEqual(quadrants(insert,e.state),[{x:50,y:40}]);
  ok(e.updateLayer('Edges',{visible:false}));
  assert.deepEqual(quadrants(insert,e.state),[]);
});

test('model and paper LINE placement uses the exact snap and survives undo, redo and exchange', () => {
  const seed = createEditor({entities:[arc(330,100)],settings:{snapModes:['quadrant']}});
  ok(seed.addLayout('Plot',{size:'A3',orientation:'landscape'}));
  const saved = JSON.parse(seed.serialize());
  saved.layouts[0].entities.push({...arc(25,-155),id:'sheetArc',center:{x:60,y:75}});
  const e = createEditor(saved);
  for (const paper of [false,true]) {
    const layoutId=e.state.layouts[0].id;
    ok(e.setSpace(paper?'paper':'model',paper?layoutId:null));
    const rows=()=>paper?e.getPaperEntities(layoutId):e.getModelEntities();
    const expected=paper?{x:60,y:65}:{x:13,y:-4};
    const hit=findSnap(rows(), {x:expected.x+.1,y:expected.y-.1},.25,e.state);
    assert.equal(hit.type,'quadrant');
    assert.deepEqual(hit.point,expected);
    ok(e.execute('LINE')); ok(e.submitPoint(hit.point)); ok(e.submitPoint({x:80,y:30})); ok(e.execute(''));
    assert.deepEqual(rows().find(x=>x.type==='LINE').start,expected);
    ok(e.undo());
    assert.equal(rows().some(x=>x.type==='LINE'),false);
    ok(e.redo());
  }
  const native=createEditor(JSON.parse(e.serialize()));
  const received=createEditor(JSON.parse(importDXF(native.exportDXF()).text));
  for(const doc of [native,received]){
    const model=doc.getModelEntities(), paper=doc.getPaperEntities(doc.state.layouts[0].id);
    assert.deepEqual(model.find(x=>x.type==='LINE').start,{x:13,y:-4});
    assert.deepEqual(paper.find(x=>x.type==='LINE').start,{x:60,y:65});
    assert.deepEqual(quadrants(model.find(x=>x.type==='ARC')),[{x:13,y:-4}]);
    assert.ok(quadrants(paper.find(x=>x.type==='ARC')).some(p=>p.x===60&&p.y===65));
  }
});

test('nearest and intersection cannot bring a rejected quadrant back beyond the sweep', () => {
  const radius=1e12, top={x:0,y:radius};
  const exact={...arc(0,90),center:{x:0,y:0},radius};
  const short={...exact,sweepAngle:90-5e-12};
  const crossing={id:'line',type:'LINE',layer:'0',start:{x:0,y:0},end:{x:0,y:2*radius}};
  for(const mode of ['nearest','intersection']){
    const rows=curve=>mode==='nearest'?[curve]:[curve,crossing];
    const options={settings:{snapModes:['quadrant',mode]}};
    assert.equal(findSnap(rows(short),top,.001,options),null);
    assert.deepEqual(findSnap(rows(exact),top,.001,options).point,top);
    assert.equal(findSnap(rows(exact),top,.001,{settings:{snapModes:[mode]}}).type,mode);
  }
  // A larger aperture can still reach the actual endpoint of the short arc.
  const hit=findSnap([short],top,.1,{settings:{snapModes:['quadrant','nearest']}});
  assert.equal(hit.type,'nearest');
  assert.ok(hit.point.x>.08 && hit.point.x<.09);
});

test('a retained block resolves hidden indexed layers before exposing arc snaps', () => {
  const source=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1027',9,'$CLAYER',8,'edges',0,'ENDSEC',
    0,'SECTION',2,'TABLES',0,'TABLE',2,'LAYER',70,1,0,'LAYER',2,'Edges',70,0,62,-3,6,'CONTINUOUS',
    0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'BLOCKS',0,'BLOCK',2,'Detail',330,'B0',70,0,10,0,20,0,
    0,'ARC',330,'B0',8,'eDGes',10,0,20,0,40,10,50,330,51,70,0,'ENDBLK',0,'ENDSEC',
    0,'SECTION',2,'ENTITIES',0,'INSERT',2,'Detail',8,'0',10,50,20,20,41,2,42,2,43,2,50,90,
    0,'ENDSEC',0,'EOF',''].join('\n');
  const open=text=>createEditor(JSON.parse(importDXF(text).text));
  const e=open(source);
  const pick=()=>findSnap(e.getModelEntities(),{x:50.1,y:40},.5,e.state);
  ok(e.updateDraftingSettings({snapModes:['quadrant','nearest']}));
  assert.equal(pick(),null);
  ok(e.updateLayer('Edges',{visible:true}));
  assert.equal(pick().type,'quadrant');
  assert.deepEqual(pick().point,{x:50,y:40});
  ok(e.renameLayer('Edges','Cuts'));
  ok(e.undo());
  assert.equal(e.state.currentLayer,'Edges');
  ok(e.redo());
  ok(e.updateLayer('Cuts',{visible:false}));
  assert.equal(pick(),null);
  const native=createEditor(JSON.parse(e.serialize()));
  for(const editor of [native,open(native.exportDXF())]){
    assert.equal(editor.getModelEntities()[0].type,'INSERT');
    assert.equal(editor.state.currentLayer,'Cuts');
    assert.deepEqual(editor.state.layers.map(layer=>layer.name),['0','Cuts']);
    assert.equal(editor.state.blocks[0].entities[0].layer,'Cuts');
    assert.equal(editor.state.layers[1].dxfColorIndex,3);
    assert.equal(editor.state.layers[1].visible,false);
  }
});

test('the planar sweep also bounds off-axis picks and preserves oblique endpoints', () => {
  const modes={settings:{snapModes:['quadrant','nearest']}};
  const r=1e12;
  for(const [start,sweep,target] of [
    [0,90-5e-12,{x:.0005,y:r}],
    [0,45-5e-12,{x:r/Math.SQRT2,y:r/Math.SQRT2}],
    [30,-75+5e-12,{x:r/Math.SQRT2,y:-r/Math.SQRT2}],
  ]){
    const curve={...arc(start,sweep),center:{x:0,y:0},radius:r};
    assert.equal(findSnap([curve],target,.001,modes),null);
    const end=arcPoint(curve,1);
    assert.deepEqual(findSnap([curve],target,.1,modes).point,end);
    assert.ok(findSnap([curve],end,.001,modes));
  }
});
