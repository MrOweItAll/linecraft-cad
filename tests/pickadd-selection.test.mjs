import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor,getPickAdd,setPickAdd,pickSelectionOptions,emptyPickClears} from '../core.mjs';

const L=(id,x)=>({id,type:'LINE',layer:'0',start:{x,y:0},end:{x,y:10}});
const fresh=()=>createEditor({entities:[L('a',0),L('b',5),L('c',10)]});
test.afterEach(()=>setPickAdd(2));

test('PICKADD 2 is the default: picks and windows add, Shift removes, an empty pick keeps the selection',()=>{
  assert.equal(getPickAdd(),2);
  const e=fresh();
  e.select(['a'],pickSelectionOptions({}));e.select(['b'],pickSelectionOptions({}));assert.deepEqual(e.state.selectionIds,['a','b']);
  e.select(['c'],pickSelectionOptions({window:true}));assert.deepEqual(e.state.selectionIds,['a','b','c']);
  e.select(['b'],pickSelectionOptions({shift:true}));assert.deepEqual(e.state.selectionIds,['a','c']);
  e.select(['a','c'],pickSelectionOptions({shift:true,window:true}));assert.deepEqual(e.state.selectionIds,[]);
  assert.equal(emptyPickClears({}),false);assert.equal(emptyPickClears({shift:true}),false);
  // Inside a Select objects prompt Shift also removes.
  assert.deepEqual(pickSelectionOptions({selecting:true}),{add:true});assert.deepEqual(pickSelectionOptions({selecting:true,shift:true}),{remove:true});
});

test('PICKADD 0 keeps the earlier Linecraft behaviour exactly',()=>{
  setPickAdd(0);const e=fresh();
  e.select(['a'],pickSelectionOptions({}));e.select(['b'],pickSelectionOptions({}));assert.deepEqual(e.state.selectionIds,['b']);
  e.select(['a'],pickSelectionOptions({shift:true}));assert.deepEqual(e.state.selectionIds,['b','a']);
  e.select(['a'],pickSelectionOptions({shift:true}));assert.deepEqual(e.state.selectionIds,['b']);
  e.select(['c'],pickSelectionOptions({window:true}));assert.deepEqual(e.state.selectionIds,['c']);
  e.select(['a'],pickSelectionOptions({window:true,shift:true}));assert.deepEqual(e.state.selectionIds,['c','a']);
  assert.equal(emptyPickClears({}),true);assert.equal(emptyPickClears({shift:true}),false);assert.equal(emptyPickClears({selecting:true}),false);
  assert.deepEqual(pickSelectionOptions({selecting:true}),{add:true});assert.deepEqual(pickSelectionOptions({selecting:true,shift:true}),{toggle:true});assert.deepEqual(pickSelectionOptions({selecting:true,window:true,shift:true}),{add:true});
});

test('typed PICKADD shows the current value, accepts 0 to 2, refuses others and leaves the drawing and Undo alone',()=>{
  const e=fresh(),before=e.serialize();
  let r=e.execute('PICKADD');assert.equal(r.ok,true);assert.match(e.state.prompt,/<2>/);
  r=e.execute('0');assert.equal(r.ok,true,r.message);assert.equal(getPickAdd(),0);assert.equal(e.state.command,null);
  r=e.execute('PICKADD');assert.match(e.state.prompt,/<0>/);r=e.execute('');assert.equal(r.ok,true);assert.equal(getPickAdd(),0,'Enter keeps the value');
  e.execute('PICKADD');r=e.execute('3');assert.equal(r.ok,false);assert.equal(getPickAdd(),0);r=e.execute('1.5');assert.equal(r.ok,false);r=e.execute('1');assert.equal(r.ok,true);assert.equal(getPickAdd(),1);
  assert.equal(e.serialize(),before);assert.equal(e.canUndo,false);
  // One shared value across open drawings, like an AutoCAD profile setting.
  const other=fresh();other.execute('PICKADD');assert.match(other.state.prompt,/<1>/);other.execute('ESC');
  assert.throws(()=>setPickAdd('x'));assert.throws(()=>setPickAdd(-1));
});
