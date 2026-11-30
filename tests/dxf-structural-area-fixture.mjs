import vm from 'node:vm';
// Typed child boundary for existing service/renderer tests. The production
// lifetime/admission/snapshot helpers run unchanged; only browser birth is fake.
export function installStructuralAreaFixture(r,element,controls){
 const c=r.context,dialog=element('structural-bridge-dialog');
 c.__structuralAreaFixtureCreate=({value})=>{const input={...element('structural-member-area'),value,min:'0',max:'',step:'any',required:true,type:'number',readOnly:false,selectionStart:0,selectionEnd:0,selectionDirection:'none'},document={},frame={tabIndex:0};controls.set('structural-member-area',input);let retired=false,stamp=0;
  return {element:input,document,frame,dialog,live:()=>!retired&&dialog.open&&controls.get('structural-member-area')===input,focused:()=>false,focus(){},destroy(){retired=true;},numberStamp:()=>JSON.stringify([input.value,stamp,input.disabled,input.readOnly,input.type,input.min,input.max,input.step,input.required]),bump(){stamp++;}};
 };
 c.createStructuralAreaField=async options=>c.__structuralAreaFixtureCreate(options);
 c.queueMicrotask=queueMicrotask;
 const seed=element('structural-member-area').value;
 c.__structuralAreaFixtureSeed=seed;
 vm.runInContext("structuralAreaSession=Object.freeze({bridge:structuralBridge,editor,source:structuralBridge.snapshot,catalog:structuralBridge.catalog});isolatedStructuralAreaField=Object.freeze({...__structuralAreaFixtureCreate({value:__structuralAreaFixtureSeed}),session:structuralAreaSession});structuralAreaOpening=null;structuralAreaSeed=null;",c);
 return {field:()=>vm.runInContext('isolatedStructuralAreaField',c),session:()=>vm.runInContext('structuralAreaSession',c),retire:()=>vm.runInContext('isolatedStructuralAreaField.destroy()',c),ready:()=>c.structuralAreaReady(),birthsSettled:async()=>{await Promise.resolve();await Promise.resolve();}};
}
