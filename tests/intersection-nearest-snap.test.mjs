import test from 'node:test';
import assert from 'node:assert/strict';
import {findSnap,createEditor} from '../core.mjs';
import {intersectionSnapCandidates,nearestSnapCandidate} from '../object-snaps.mjs';
import {commandPointSnapToken,commandCompletions} from '../command-completion.mjs';
import {buildObjectSnapMenu} from '../context-menu-policy.mjs';

const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);
const L=(id,a,b)=>({id,type:'LINE',layer:'0',start:{x:a[0],y:a[1]},end:{x:b[0],y:b[1]}});
const modes=list=>({settings:{snapModes:list}});

test('line, polyline, circle and arc crossings are exact',()=>{
  const cross=intersectionSnapCandidates([L('a',[0,0],[10,10]),L('b',[0,10],[10,0])],{x:5.4,y:4.7},1);
  assert.deepEqual(cross.map(c=>c.point),[{x:5,y:5}]);assert.equal(cross[0].type,'intersection');
  // Line through a circle: two crossings, the one in the aperture is returned.
  const circle={id:'c',type:'CIRCLE',layer:'0',center:{x:0,y:0},radius:5};
  const lc=intersectionSnapCandidates([circle,L('h',[-10,3],[10,3])],{x:4.2,y:3.1},1);
  assert.equal(lc.length,1);near(lc[0].point.x,4);near(lc[0].point.y,3);
  // Circle and circle.
  const cc=intersectionSnapCandidates([circle,{id:'d',type:'CIRCLE',layer:'0',center:{x:6,y:0},radius:5}],{x:3,y:4},0.5);
  assert.equal(cc.length,1);near(cc[0].point.x,3);near(cc[0].point.y,4);
  // An arc only intersects where the crossing lies on its sweep.
  const arc={id:'r',type:'ARC',layer:'0',center:{x:0,y:0},radius:5,startAngle:0,sweepAngle:90};
  assert.equal(intersectionSnapCandidates([arc,L('v',[-3,-10],[-3,10])],{x:-3,y:4},1).length,0);
  assert.equal(intersectionSnapCandidates([arc,L('v',[3,-10],[3,10])],{x:3,y:4},1).length,1);
  // A polyline crossing itself snaps; neighbouring segments meeting at a vertex do not.
  const bow={id:'p',type:'PLINE',layer:'0',closed:false,points:[{x:0,y:0},{x:10,y:10},{x:10,y:0},{x:0,y:10}]};
  const self=intersectionSnapCandidates([bow],{x:5,y:5},1);assert.equal(self.length,1);near(self[0].point.x,5);near(self[0].point.y,5);
  assert.equal(intersectionSnapCandidates([bow],{x:10,y:10},1).length,0);
  // Parallel and non-reaching lines have no crossing.
  assert.equal(intersectionSnapCandidates([L('a',[0,0],[10,0]),L('b',[0,1],[10,1])],{x:5,y:0.5},1).length,0);
  assert.equal(intersectionSnapCandidates([L('a',[0,0],[4,0]),L('b',[5,-1],[5,1])],{x:4.5,y:0},1).length,0);
});

test('nearest lies on the object, honours arc sweeps and samples ellipses',()=>{
  assert.deepEqual(nearestSnapCandidate(L('a',[0,0],[10,0]),{x:3,y:2}).point,{x:3,y:0});
  assert.deepEqual(nearestSnapCandidate(L('a',[0,0],[10,0]),{x:-3,y:2}).point,{x:0,y:0});
  const p=nearestSnapCandidate({id:'c',type:'CIRCLE',center:{x:0,y:0},radius:5},{x:0,y:7}).point;near(p.x,0);near(p.y,5);
  const end=nearestSnapCandidate({id:'r',type:'ARC',center:{x:0,y:0},radius:5,startAngle:0,sweepAngle:90},{x:-1,y:-6}).point;near(end.x,5);near(end.y,0);
  const ellipse={id:'e',type:'ELLIPSE',center:{x:0,y:0},major:{x:10,y:0},ratio:0.5};
  const q=findSnap([ellipse],{x:0.2,y:5.4},1,modes(['nearest'])).point;near(q.x*q.x/100+q.y*q.y/25,1,1e-9);
  assert.equal(nearestSnapCandidate({id:'t',type:'TEXT',position:{x:0,y:0}},{x:0,y:0}),null);
});

test('findSnap: modes are opt-in, Nearest yields to specific snaps, INSERT children take part',()=>{
  const lines=[L('a',[0,0],[10,10]),L('b',[0,10],[10,0])];
  assert.equal(findSnap(lines,{x:5.3,y:4.8},1,modes(['endpoint'])),null);
  assert.equal(findSnap(lines,{x:5.3,y:4.8},1,{}).type,'midpoint','no settings means the original kinds only');
  assert.deepEqual(findSnap(lines,{x:5.3,y:4.8},1,modes(['intersection'])),{point:{x:5,y:5},type:'intersection',entityId:'a'});
  assert.equal(findSnap(lines,{x:0.3,y:0.2},1,modes(['endpoint','nearest'])).type,'endpoint');
  assert.equal(findSnap(lines,{x:2,y:2.3},1,modes(['endpoint','nearest'])).type,'nearest');
  // An endpoint at the very same spot still outranks a coincident intersection.
  assert.equal(findSnap([L('a',[0,0],[10,0]),L('b',[0,0],[0,10])],{x:0.1,y:0.1},1,modes(['endpoint','intersection'])).type,'endpoint');
  const doc={...modes(['intersection']),blocks:[{name:'X',base:{x:0,y:0},entities:[L('k',[0,-5],[0,5])]}],layers:[{name:'0',visible:true}]};
  const insert={id:'i',type:'INSERT',blockName:'X',position:{x:20,y:0},scale:1,rotation:0,layer:'0'};
  const found=findSnap([insert,L('h',[10,0],[30,0])],{x:20.2,y:0.3},1,doc);
  assert.ok(found&&found.type==='intersection',JSON.stringify(found));near(found.point.x,20);near(found.point.y,0);
});

test('INT and NEA are typed overrides, completion choices, menu entries and saved settings',()=>{
  const context={command:'LINE',prompt:'LINE Specify next point or [Undo]:',pointPrompt:true};
  for(const t of['INT','int','_INT','INTERSECTION'])assert.equal(commandPointSnapToken(t,context),'intersection',t);
  for(const t of['NEA','NEAREST'])assert.equal(commandPointSnapToken(t,context),'nearest',t);
  assert.equal(commandPointSnapToken('INT',{...context,pointPrompt:false}),null);
  const names=commandCompletions([],{input:'',command:'LINE',prompt:context.prompt,phase:'point',pointPrompt:true,force:true}).map(c=>c.name);
  assert.ok(names.includes('Intersection')&&names.includes('Nearest'),names.join());
  const menu=buildObjectSnapMenu({pointPrompt:true});
  for(const id of['snap:intersection','snap:nearest']){const item=menu.items.find(i=>i.id===id);assert.ok(item,id);assert.equal(item.enabled,true);}
  const e=createEditor({entities:[]});assert.equal(e.updateDraftingSettings({snapModes:['endpoint','intersection','nearest']}).ok,true);
  assert.deepEqual(e.state.settings.snapModes,['endpoint','intersection','nearest']);
  assert.equal(e.updateDraftingSettings({snapModes:['tangent']}).ok,false);
});
