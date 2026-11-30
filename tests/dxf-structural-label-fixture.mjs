import {installDeadLoadPsfFixture} from './dxf-dead-load-psf-fixture.mjs';
import {installDeadLoadLabelFixture} from './dxf-dead-load-label-fixture.mjs';
import {installAssignmentLabelFixture} from './dxf-assignment-label-fixture.mjs';
import {installAssignmentAreaFixture} from './dxf-assignment-area-fixture.mjs';
import {installStructuralAreaFixture} from './dxf-structural-area-fixture.mjs';
import vm from 'node:vm';
// Typed child boundary for existing service/renderer tests. The production
// lifetime/admission/snapshot helpers run unchanged; only browser birth is fake.
export function installStructuralLabelFixture(r,element,controls){
 const c=r.context,dialog=element('structural-bridge-dialog');
 c.__structuralFixtureCreate=({value})=>{const input={...element('structural-member-label'),value,maxLength:160,type:'text',readOnly:false,selectionStart:0,selectionEnd:0,selectionDirection:'none'},document={},frame={tabIndex:0};controls.set('structural-member-label',input);let retired=false,stamp=0;
  return {element:input,document,frame,dialog,live:()=>!retired&&dialog.open&&controls.get('structural-member-label')===input,focused:()=>false,focus(){},destroy(){retired=true;},contentStamp:()=>JSON.stringify([input.value,stamp,input.disabled,input.readOnly,input.maxLength,input.selectionStart,input.selectionEnd,input.selectionDirection]),bump(){stamp++;}};
 };
 c.createStructuralLabelField=async options=>c.__structuralFixtureCreate(options);
 c.queueMicrotask=queueMicrotask;
 installStructuralAreaFixture(r,element,controls);
 installAssignmentAreaFixture(r,element);
 installAssignmentLabelFixture(r,element);
 installDeadLoadLabelFixture(r,element);
 installDeadLoadPsfFixture(r,element);
 const seed=element('structural-member-label').value;
 c.__structuralFixtureSeed=seed;
 vm.runInContext("structuralLabelSession=Object.freeze({bridge:structuralBridge,editor,source:structuralBridge.snapshot,catalog:structuralBridge.catalog});isolatedStructuralLabelField=Object.freeze({...__structuralFixtureCreate({value:__structuralFixtureSeed}),session:structuralLabelSession});structuralLabelOpening=null;structuralLabelSeed=null;",c);
 return {field:()=>vm.runInContext('isolatedStructuralLabelField',c),session:()=>vm.runInContext('structuralLabelSession',c),retire:()=>vm.runInContext('isolatedStructuralLabelField.destroy()',c),ready:()=>c.structuralLabelReady(),birthsSettled:async()=>{await Promise.resolve();await Promise.resolve();}};
}
