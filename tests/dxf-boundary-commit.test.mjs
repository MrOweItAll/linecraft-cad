import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {appSource,core,plain} from './dxf-renderer-harness.mjs';
import {boundaryFixture} from './dxf-boundary-field-fixture.mjs';
import {inspectStructuralTributaryBoundaries,getStructuralTributaryFaceMaximum} from '../architecture/structural-boundaries.mjs';

const polygon=()=>[{x:34,y:12},{x:36,y:12},{x:36,y:14},{x:34,y:14}]; // Four square feet inside joined-main-2-1.
function fixture(){
 const f=boundaryFixture(),c=f.r.context;
 Object.assign(f.rows[0],{boundaryVertices:[],boundaryFaceId:null,boundaryStale:false,boundaryAreaSF:null});f.draft.vertices=polygon();
 const load=name=>{const line=appSource.split('\n').find(l=>l.startsWith('function '+name+'(')&&l.endsWith('}'));if(line)vm.runInContext(line,c);else f.r.load(name);};
 // Normalize only the VM realm boundary. Actual geometry/inspection runs unchanged.
 Object.assign(c,{inspectStructuralTributaryBoundaries:(source,options)=>inspectStructuralTributaryBoundaries(source,plain(options)),getStructuralTributaryFaceMaximum:(source,options)=>getStructuralTributaryFaceMaximum(source,plain(options)),structuralChosenRegion:()=>null,structuralTable(){}});
 const node=()=>({children:[],attributes:{},append(...items){this.children.push(...items);},replaceChildren(){this.children=[];},setAttribute(k,v){this.attributes[k]=v;}});
 c.document.createElementNS=node;Object.assign(f.element('structural-boundary-svg'),node(),{focus(){},getScreenCTM:()=>null});
 f.element('structural-boundary-dialog').close=function(){this.open=false;};f.element('structural-boundary-dialog').showModal=function(){this.open=true;};
 for(const name of ['structuralUsesBoundaries','structuralAssignmentOptions','structuralBoundaryInspectionForDraft','structuralBoundaryMaximum','renderStructuralBoundary','commitStructuralBoundary','closeStructuralBoundary','showStructuralBoundary'])load(name);
 const invalidate=c.invalidateStructuralDraft;f.invalidations=0;c.invalidateStructuralDraft=()=>{f.invalidations++;invalidate();};
 f.bind=()=>{c.__transaction=c.captureStructuralBoundaryTransaction(f.rows[0],c.structuralBoundaryDraft);vm.runInContext('structuralBoundaryTransaction=__transaction',c);return c.__transaction;};f.transaction=f.bind();
 f.inspect=()=>plain(c.structuralBoundaryInspectionForDraft());f.current=()=>c.structuralBoundaryTransactionCurrent();f.ready=()=>c.structuralBoundaryCommitReady();f.commit=()=>c.commitStructuralBoundary();
 f.snapshot=()=>JSON.stringify([c.structuralBridge.assignments,c.structuralBridge.result,c.structuralBridge.exportRecord,c.structuralBoundaryDraft?.vertices,f.e.serialize(),c.savedFingerprint]);
 return f;
}

const identityChanges={
 'same-ID replacement row':f=>{f.rows[0]=structuredClone(f.rows[0]);},
 'row removal':f=>f.rows.shift(),
 'duplicate ID before captured row':f=>f.rows.unshift(structuredClone(f.rows[0])),
 'duplicate ID after captured row':f=>f.rows.push(structuredClone(f.rows[0])),
 'row ID':f=>{f.rows[0].id+='-later';},
 'face':f=>{f.rows[0].faceId='other-face';},
 'draft identity':f=>{f.r.context.structuralBoundaryDraft={...f.draft};},
 'draft ID':f=>{f.draft.assignmentId+='-later';},
 'draft face':f=>{f.draft.faceId='other-face';},
 'equal-value owner identity':f=>{f.bridge.assignmentOwner={...f.bridge.assignmentOwner};},
 'owner value':f=>{f.bridge.assignmentOwner.componentId='other';},
 'equal-value draft owner identity':f=>{f.draft.owner={...f.draft.owner};},
 'draft owner value':f=>{f.draft.owner.componentId='other';},
 'equal-value catalog identity':f=>{f.bridge.catalog={...f.bridge.catalog};},
 'equal-value bridge identity':f=>{f.r.context.structuralBridge={...f.bridge};},
 'editor':f=>{f.r.context.editor=core.createEditor();},
 'bridge editor':f=>{f.bridge.editor=core.createEditor();},
 'draft editor':f=>{f.draft.editor=core.createEditor();},
 'accepted source':f=>{f.bridge.snapshot+=' ';},
 'draft source':f=>{f.draft.snapshot+=' ';},
 'selected owner':f=>{f.element('structural-component').value='other';},
 'comparison mode':f=>{f.element('structural-mode').value='comparison';},
};
for(const [name,change]of Object.entries(identityChanges))test('commit refuses '+name+' without replacing local or current state',()=>{
 const f=fixture();assert.equal(f.ready(),true);change(f);const before=f.snapshot(),x=f.field.document,y=f.yField.document;
 assert.equal(f.commit(),false);assert.equal(f.snapshot(),before);assert.equal(f.invalidations,0);assert.equal(f.field.document,x);assert.equal(f.yField.document,y);assert.equal(f.field.live(),true);assert.equal(f.yField.live(),true);assert.equal(f.element('structural-boundary-commit').disabled,true);assert.match(f.r.context.structuralBoundaryDraft.message,/Cancel and reopen/);assert.equal(vm.runInContext('structuralBoundaryTransaction',f.r.context),null);
});

const boundaryChanges={
 'mode':row=>{row.areaMode='drawn-boundary';},
 'vertices reference':row=>{row.boundaryVertices=[];},
 'vertices contents':row=>{row.boundaryVertices.push({x:35,y:13});},
 'boundary face':row=>{row.boundaryFaceId='other';},
 'stale flag':row=>{row.boundaryStale=true;},
 'area':row=>{row.boundaryAreaSF=17;},
 'field presence':row=>{delete row.boundaryAreaSF;},
};
for(const [name,change]of Object.entries(boundaryChanges))test('late boundary '+name+' is preserved and blocks stale commit',()=>{
 const f=fixture();change(f.rows[0]);const before=f.snapshot();assert.equal(f.commit(),false);assert.equal(f.snapshot(),before);assert.equal(f.invalidations,0);assert.match(f.draft.message,/saved boundary changed/);
});

test('opening transaction and boundary baseline are immutable and separate from serializable draft',()=>{
 const f=fixture();assert.equal(Object.isFrozen(f.transaction),true);assert.equal(Object.isFrozen(f.transaction.baseline),true);assert.equal(f.transaction.baseline.every(Object.isFrozen),true);assert.equal(Object.hasOwn(f.draft,'transaction'),false);assert.doesNotThrow(()=>JSON.stringify({...f.draft,editor:null}));
});
test('exact commit uses current polygon and changes only captured row boundary fields',()=>{
 const f=fixture(),other=structuredClone(f.rows[1]),beforeDrawing=f.e.serialize(),beforeSaved=f.r.context.savedFingerprint;f.rows[0].memberLabel='Late label';f.rows[0].deadLoadItems[0].psf=19;f.rows[0].projectedTributaryAreaSF='51';
 assert.equal(f.inspect().assignments[0].geometryStatus,'ok');assert.equal(f.commit(),true);assert.equal(f.rows[0].areaMode,'drawn-boundary');assert.deepEqual(plain(f.rows[0].boundaryVertices),polygon());assert.equal(f.rows[0].boundaryFaceId,'joined-main-2-1');assert.equal(f.rows[0].boundaryAreaSF,4);assert.equal(f.rows[0].boundaryStale,false);assert.equal(f.rows[0].memberLabel,'Late label');assert.equal(f.rows[0].deadLoadItems[0].psf,19);assert.equal(f.rows[0].projectedTributaryAreaSF,'51');assert.deepEqual(f.rows[1],other);assert.equal(f.invalidations,1);assert.equal(f.bridge.result,null);assert.equal(f.bridge.exportRecord,null);assert.equal(f.e.serialize(),beforeDrawing);assert.equal(f.r.context.savedFingerprint,beforeSaved);assert.equal(f.r.context.structuralBoundaryDraft,null);assert.equal(vm.runInContext('structuralBoundaryTransaction',f.r.context),null);assert.equal(f.field.live(),false);assert.equal(f.yField.live(),false);assert.equal(f.commit(),false);assert.equal(f.invalidations,1);
});

for(const state of ['pending','missing','retired'])test('SVG-only polygon commits with coordinates '+state,()=>{
 const f=fixture();vm.runInContext(state==='pending'?'boundaryXOpening={};boundaryYOpening={}':state==='missing'?'isolatedBoundaryXField=null;isolatedBoundaryYField=null':'isolatedBoundaryXField.destroy();isolatedBoundaryYField.destroy()',f.r.context);assert.equal(f.ready(),true);assert.equal(f.commit(),true);assert.equal(f.rows[0].boundaryAreaSF,4);
});
for(const field of ['busy','documentActionBusy','documentActionLease'])test('busy or leased commit refuses temporarily and restores UI readiness: '+field,()=>{
 const f=fixture();if(field==='busy')f.bridge.busy=true;else f.r.context[field]=field==='documentActionLease'?{}:true;f.r.context.updateStructuralBoundaryCommit();assert.equal(f.element('structural-boundary-commit').disabled,true);const before=f.snapshot();assert.equal(f.commit(),false);assert.equal(f.snapshot(),before);assert.equal(vm.runInContext('structuralBoundaryTransaction',f.r.context),f.transaction);if(field==='busy')f.bridge.busy=false;else f.r.context[field]=field==='documentActionLease'?null:false;f.r.context.updateStructuralBoundaryCommit();assert.equal(f.element('structural-boundary-commit').disabled,false);assert.equal(f.commit(),true);
});
for(const id of ['structural-boundary-dialog','structural-bridge-dialog'])test('closed owning dialog refuses and retires transaction: '+id,()=>{
 const f=fixture();f.element(id).open=false;const before=f.snapshot();assert.equal(f.commit(),false);assert.equal(f.snapshot(),before);f.element(id).open=true;assert.equal(f.ready(),false);
});
test('observed ownership invalidation cannot silently revive after original owner is restored',()=>{
 const f=fixture(),owner=f.bridge.assignmentOwner;f.bridge.assignmentOwner={...owner};f.r.context.updateStructuralBoundaryCommit();f.bridge.assignmentOwner=owner;assert.equal(f.ready(),false);assert.equal(f.commit(),false);
});
for(const [name,change]of [['owner',identityChanges['same-ID replacement row']],['boundary',f=>boundaryChanges.area(f.rows[0])],['busy',f=>{f.bridge.busy=true;}]])test('revalidation refuses '+name+' change during inspection',()=>{
 const f=fixture(),inspect=f.r.context.structuralBoundaryInspectionForDraft;let later;f.r.context.structuralBoundaryInspectionForDraft=()=>{const result=inspect();change(f);later=f.snapshot();return result;};assert.equal(f.commit(),false);assert.equal(f.snapshot(),later);assert.equal(f.invalidations,0);
});
for(const points of [[],[{x:34,y:12},{x:36,y:12}], [{x:0,y:0},{x:1,y:0},{x:1,y:1}]])test('actual geometry refusal preserves incomplete or outside polygon '+points.length,()=>{
 const f=fixture();f.draft.vertices=points;const before=f.snapshot();assert.equal(f.commit(),false);assert.equal(f.snapshot(),before);assert.equal(f.invalidations,0);assert.equal(f.current(),true);assert.ok(f.draft.message);
});
test('cancel retires transaction before dialog-close callbacks and leaves source rows unchanged',()=>{
 const f=fixture(),before=JSON.stringify(f.rows);f.element('structural-boundary-dialog').close=function(){assert.equal(vm.runInContext('structuralBoundaryTransaction',f.r.context),null);this.open=false;};f.r.context.closeStructuralBoundary();assert.equal(JSON.stringify(f.rows),before);assert.equal(f.invalidations,0);assert.equal(f.r.context.structuralBoundaryDraft,null);
});
test('reentrant show cannot overwrite an existing polygon or transaction',()=>{
 const f=fixture();f.r.context.showStructuralBoundary(f.rows[1]);assert.equal(f.r.context.structuralBoundaryDraft,f.draft);assert.equal(vm.runInContext('structuralBoundaryTransaction',f.r.context),f.transaction);assert.deepEqual(f.draft.vertices,polygon());
});
test('ordinary opening captures exact row, opens before readiness and enables SVG-only commit',()=>{
 const f=fixture();f.r.context.closeStructuralBoundary();f.r.context.replaceBoundaryX=()=>{};f.r.context.replaceBoundaryY=()=>{};f.r.context.showStructuralBoundary(f.rows[0]);const draft=f.r.context.structuralBoundaryDraft;assert.ok(draft);assert.equal(f.element('structural-boundary-dialog').open,true);assert.equal(f.ready(),true);assert.equal(f.element('structural-boundary-commit').disabled,false);assert.equal(vm.runInContext('structuralBoundaryTransaction.row',f.r.context),f.rows[0]);draft.vertices=polygon();assert.equal(f.commit(),true);assert.equal(f.rows[0].boundaryAreaSF,4);
});
