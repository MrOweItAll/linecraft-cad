import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor,resolveCommandAlias} from '../core.mjs';
import {buildCanvasContextMenu} from '../context-menu-policy.mjs';

const ok=r=>assert.equal(r.ok,true,r.message);
const props=e=>Object.fromEntries(e.state.entities.map(({id,layer,color,lineweight,linetype,style,height})=>[id,{layer,color,lineweight,linetype,style,height}]));
const drawing=()=>createEditor({
  layers:[{name:'0'},{name:'Walls'},{name:'Locked',locked:true}],
  textStyles:[{name:'Standard',fontFamily:'Arial',defaultHeight:2.5,defaultRotation:0,widthFactor:1},{name:'Notes',fontFamily:'Arial',defaultHeight:5,defaultRotation:0,widthFactor:1}],
  entities:[
    {id:'s',type:'LINE',layer:'Walls',color:'#ffffff',lineweight:0.5,linetype:'dashed',start:{x:0,y:0},end:{x:10,y:0}},
    {id:'t',type:'LINE',layer:'0',start:{x:0,y:20},end:{x:10,y:20}},
    {id:'c',type:'CIRCLE',layer:'0',center:{x:50,y:0},radius:5},
    {id:'k',type:'LINE',layer:'Locked',start:{x:0,y:40},end:{x:10,y:40}},
    {id:'n',type:'TEXT',layer:'0',position:{x:100,y:0},text:'Note',height:5,rotation:0,style:'Notes'},
    {id:'m',type:'TEXT',layer:'0',position:{x:100,y:30},text:'Other',height:2.5,rotation:0,style:'Standard'}
  ]});

test('aliases MA, PAINTER, PR, CH, MO and PROPS',()=>{
  for(const a of['MA','PAINTER'])assert.equal(resolveCommandAlias(a),'MATCHPROP');
  for(const a of['PR','CH','MO','PROPS'])assert.equal(resolveCommandAlias(a),'PROPERTIES');
  const e=drawing();const r=e.execute('PR');ok(r);assert.match(r.message,/inspector/);assert.equal(e.state.command,null);
});

test('MATCHPROP copies layer, color, lineweight and linetype to each picked destination as one Undo step',()=>{
  const e=drawing(),before=props(e);
  ok(e.execute('MA'));assert.equal(e.state.prompt,'MATCHPROP Select source object:');
  assert.equal(e.submitPoint({x:500,y:500}).ok,false);ok(e.submitPoint({x:5,y:0}));
  assert.equal(e.submitPoint({x:5,y:0}).ok,false,'the source is not its own destination');
  ok(e.submitPoint({x:5,y:20}));ok(e.submitPoint({x:55,y:0}));
  assert.equal(e.submitPoint({x:5,y:40}).ok,false,'locked destinations are refused');ok(e.execute(''));
  for(const id of['t','c'])assert.deepEqual({...props(e)[id],style:undefined,height:undefined},{layer:'Walls',color:'#ffffff',lineweight:0.5,linetype:'dashed',style:undefined,height:undefined});
  assert.equal(e.state.command,null);ok(e.undo());assert.deepEqual(props(e),before);
});

test('a single preselected object is the source; Settings toggles properties off for this session',()=>{
  const e=drawing();e.select(['s']);ok(e.execute('MATCHPROP'));assert.match(e.state.prompt,/destination/);
  ok(e.execute('S'));ok(e.execute('LA'));ok(e.execute('C'));assert.match(e.state.prompt,/on: ltype, lweight, text, dim/);assert.equal(e.execute('Q').ok,false);ok(e.execute(''));
  ok(e.submitPoint({x:5,y:20}));ok(e.execute(''));
  assert.deepEqual(props(e).t,{layer:'0',color:undefined,lineweight:0.5,linetype:'dashed',style:undefined,height:undefined});
  // The toggles persist for the next MATCHPROP in this drawing.
  e.select(['s']);ok(e.execute('MA'));ok(e.execute('S'));assert.match(e.state.prompt,/on: ltype, lweight, text, dim/);ok(e.execute('ESC'));
});

test('Text matches style and height between text objects; a cancelled MATCHPROP keeps applied picks',()=>{
  const e=drawing();ok(e.execute('MA'));ok(e.submitPoint({x:100.5,y:1}));ok(e.submitPoint({x:100.5,y:30.5}));
  assert.equal(props(e).m.style,'Notes');assert.equal(props(e).m.height,5);
  ok(e.execute('ESC'));assert.equal(props(e).m.style,'Notes');ok(e.undo());assert.equal(props(e).m.style,'Standard');
});

test('right-click offers Match properties for exactly one ordinary object',()=>{
  const menu=count=>buildCanvasContextMenu({command:null,prompt:'Command:',operation:null,selection:{count,canModify:true},space:{paper:false}});
  const one=menu(1).items.find(i=>i.id==='command:MATCHPROP');assert.ok(one);assert.equal(one.enabled,true);
  assert.equal(menu(2).items.find(i=>i.id==='command:MATCHPROP').enabled,false);
});
