import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {core} from './dxf-renderer-harness.mjs';
import {boundaryFixture as fixture} from './dxf-boundary-field-fixture.mjs';

for(const axis of ['X','Y'])for(const change of ['value','selection','constraints','revision','field','session','frame','document','pending','retired'])test(`held ${axis} refuses changed peer ${change}`,()=>{
 const f=fixture(),own=axis==='X'?f.field:f.yField,peer=axis==='X'?f.yField:f.field,other=axis==='X'?'Y':'X';
 const before=f.r.context['boundary'+axis+'TextContext']({element:own.element});
 if(change==='value')peer.element.value='new';
 if(change==='selection')peer.element.selectionStart=1;
 if(change==='constraints')peer.element.readOnly=true;
 if(change==='revision')peer.bump();
 if(change==='field')vm.runInContext(`isolatedBoundary${other}Field={...isolatedBoundary${other}Field}`,f.r.context);
 if(change==='session')vm.runInContext(`boundary${other}Session={...boundary${other}Session}`,f.r.context);
 if(change==='frame')peer.frame={};
 if(change==='document')peer.document={};
 if(change==='pending')vm.runInContext(`boundary${other}Opening={}`,f.r.context);
 if(change==='retired')peer.destroy();
 assert.equal(f.r.context['sameBoundary'+axis+'TextContext'](before),false);
});

for(const axis of ['X','Y'])test(`${axis} own successful text dispatch does not invalidate its peer context`,()=>{
 const f=fixture(),field=axis==='X'?f.field:f.yField,before=f.r.context['boundary'+axis+'TextContext']({element:field.element});
 field.element.value='17m';field.element.selectionStart=1;field.element.selectionEnd=2;field.bump();
 assert.equal(f.r.context['sameBoundary'+axis+'TextContext'](before),true);
 assert.equal(f.r.context['boundary'+(axis==='X'?'Y':'X')+'TextContext']({element:field.element}),null);
});

for(const axis of ['X','Y'])for(const state of ['pending','missing','disabled','readOnly','retired'])test(`Add exact refuses ${axis} ${state} without parent fallback`,()=>{
 const f=fixture(),field=axis==='X'?f.field:f.yField;f.element('structural-boundary-'+axis.toLowerCase()).value='999';
 if(state==='pending')vm.runInContext(`boundary${axis}Opening={}`,f.r.context);
 if(state==='missing')vm.runInContext(`isolatedBoundary${axis}Field=null`,f.r.context);
 if(state==='disabled')field.element.disabled=true;
 if(state==='readOnly')field.element.readOnly=true;
 if(state==='retired')field.destroy();
 f.r.context.structuralBoundaryAddExact();assert.equal(f.draft.vertices.length,0);assert.match(f.draft.message,/Both World X and Y/);
});

for(const order of [['X','Y'],['Y','X']])for(const pending of ['X','Y'])test(`both update orders keep Add disabled with ${pending} pending: ${order}`,()=>{
 const f=fixture();vm.runInContext(`boundary${pending}Opening={}`,f.r.context);
 for(const axis of order)f.r.context['updateBoundary'+axis]();assert.equal(f.element('structural-boundary-add-point').disabled,true);
 vm.runInContext(`boundary${pending}Opening=null`,f.r.context);
 for(const axis of order)f.r.context['updateBoundary'+axis]();assert.equal(f.element('structural-boundary-add-point').disabled,false);
});

for(const value of ['','invalid','1e999','x'.repeat(257)])test('Y invalid input refuses point '+value.slice(0,10),()=>{
 const f=fixture();f.yField.element.value=value;f.r.context.structuralBoundaryAddExact();assert.equal(f.draft.vertices.length,0);assert.ok(f.draft.message);
});

test('Y typing preserves vertices, assignment rows, results, exports and drawing',()=>{
 const f=fixture(),before=JSON.stringify([f.draft.vertices,f.rows,f.bridge.result,f.bridge.exportRecord,f.e.serialize()]);
 f.yField.element.value='-17.5m';f.yField.focus();
 assert.equal(f.r.context.focusedTextSnapshot().element,f.yField.element);assert.equal(f.r.context.focusedHistorySnapshot().element,f.yField.element);
 assert.equal(JSON.stringify([f.draft.vertices,f.rows,f.bridge.result,f.bridge.exportRecord,f.e.serialize()]),before);
});

test('stale owner retires both coordinates with seeds and preserves underlying originals',()=>{
 const f=fixture();f.field.element.value='13m';f.yField.element.value='-2m';f.bridge.assignmentOwner={...f.bridge.assignmentOwner};
 f.r.context.updateBoundaryX();f.r.context.updateBoundaryY();
 for(const axis of ['X','Y'])assert.equal(vm.runInContext(`isolatedBoundary${axis}Field`,f.r.context),null);
 assert.equal(vm.runInContext('boundaryXSeed.value',f.r.context),'13m');assert.equal(vm.runInContext('boundaryYSeed.value',f.r.context),'-2m');
 assert.equal(f.element('structural-boundary-add-point').disabled,true);assert.equal(vm.runInContext('deadLoadPsfFields.size',f.r.context)>0,true);
});

for(const change of ['draft','row','row-id','row-removed','face','draft-face','draft-id','owner-object','owner-value','draft-owner-object','draft-owner-value','source','draft-source','catalog','editor','draft-editor','comparison'])test('boundary Y refuses replaced '+change,()=>{const f=fixture();assert.equal(f.r.context.boundaryYTargetMatches(f.yField.session),true);if(change==='draft')f.r.context.structuralBoundaryDraft={...f.draft};if(change==='row')f.rows[0]=structuredClone(f.rows[0]);if(change==='row-id')f.rows[0].id+='later';if(change==='row-removed')f.rows.shift();if(change==='face')f.rows[0].faceId='later';if(change==='draft-face')f.draft.faceId='later';if(change==='draft-id')f.draft.assignmentId='later';if(change==='owner-object')f.bridge.assignmentOwner={...f.bridge.assignmentOwner};if(change==='owner-value')f.bridge.assignmentOwner.componentId='other';if(change==='draft-owner-object')f.draft.owner={...f.draft.owner};if(change==='draft-owner-value')f.draft.owner.componentId='other';if(change==='source')f.bridge.snapshot+=' ';if(change==='draft-source')f.draft.snapshot+=' ';if(change==='catalog')f.bridge.catalog={};if(change==='editor')f.r.context.editor=core.createEditor();if(change==='draft-editor')f.draft.editor=core.createEditor();if(change==='comparison')f.element('structural-mode').value='comparison';assert.equal(f.r.context.boundaryYTargetMatches(f.yField.session),false);});
