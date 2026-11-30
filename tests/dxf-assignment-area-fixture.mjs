import vm from 'node:vm';
// Typed child birth boundary for service tests; actual lifecycle/admission helpers stay unchanged.
export function installAssignmentAreaFixture(r,element){
 const c=r.context,dialog=element('structural-bridge-dialog'),base=c.renderStructuralAssignments;
 c.__assignmentFixtureSync=()=>{const bridge=c.structuralBridge,entries=vm.runInContext('assignmentAreaFields',c);
  for(const [row,entry]of entries)if(!c.assignmentAreaTargetMatches(entry.session)){entry.field.destroy();entries.delete(row);}
  if(element('structural-mode').value!=='assignments'||!c.structuralAssignmentOwnerCurrent())return;
  for(const row of bridge.assignments){if((row.areaMode||'explicit-area')!=='explicit-area'||entries.has(row))continue;let retired=false,revision=0;const input={tagName:'INPUT',type:'number',value:String(row.projectedTributaryAreaSF),disabled:false,readOnly:false,min:'0',max:'',step:'any',required:true,isConnected:true,dataset:{},closest:()=>null},document={},frame={tabIndex:0};input.ownerDocument=document;
   const session=Object.freeze({bridge,editor:c.editor,source:bridge.snapshot,catalog:bridge.catalog,owner:bridge.assignmentOwner,ownerValue:JSON.stringify(bridge.assignmentOwner),row,id:row.id,faceId:row.faceId,areaMode:row.areaMode||'explicit-area'});
   const field={element:input,document,frame,dialog,session,live:()=>!retired&&dialog.open,focused:()=>c.document.activeElement===frame,focus(){c.document.activeElement=frame;},snapshot(){return this.focused()?{element:input,document,frame,dialog,revision}:null;},destroy(){retired=true;},numberStamp:()=>JSON.stringify([input.value,revision,input.min,input.max,input.step,input.required,input.disabled]),bump(){revision++;}};
   entries.set(row,{row,session,field,opening:null});
  }
 };
 c.renderStructuralAssignments=()=>{base?.();c.__assignmentFixtureSync();};
 c.__assignmentFixtureSync();
 return {sync:()=>c.__assignmentFixtureSync(),entries:()=>vm.runInContext('assignmentAreaFields',c)};
}
