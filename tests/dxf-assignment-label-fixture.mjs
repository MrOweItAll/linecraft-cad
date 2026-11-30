import vm from 'node:vm';
// Typed child birth boundary for service tests; actual lifecycle/admission helpers stay unchanged.
export function installAssignmentLabelFixture(r,element){
 const c=r.context,dialog=element('structural-bridge-dialog'),base=c.renderStructuralAssignments;
 c.__assignmentLabelFixtureSync=()=>{const bridge=c.structuralBridge,entries=vm.runInContext('assignmentLabelFields',c);
  for(const [row,entry]of entries)if(!c.assignmentLabelTargetMatches(entry.session)){entry.field.destroy();entries.delete(row);}
  if(element('structural-mode').value!=='assignments'||!c.structuralAssignmentOwnerCurrent())return;
  for(const row of bridge.assignments){if(entries.has(row))continue;let retired=false,revision=0;const input={tagName:'INPUT',type:'text',value:String(row.memberLabel),disabled:false,readOnly:false,maxLength:160,required:true,selectionStart:0,selectionEnd:0,selectionDirection:'none',isConnected:true,dataset:{},closest:()=>null},document={},frame={tabIndex:0};input.ownerDocument=document;
   const session=Object.freeze({bridge,editor:c.editor,source:bridge.snapshot,catalog:bridge.catalog,owner:bridge.assignmentOwner,ownerValue:JSON.stringify(bridge.assignmentOwner),row,id:row.id});
   const field={element:input,document,frame,dialog,session,live:()=>!retired&&dialog.open,focused:()=>c.document.activeElement===frame,focus(){c.document.activeElement=frame;},snapshot(){return this.focused()?{element:input,document,frame,dialog,revision}:null;},destroy(){retired=true;},contentStamp:()=>JSON.stringify([input.value,revision,input.maxLength,input.required,input.disabled,input.readOnly,input.selectionStart,input.selectionEnd,input.selectionDirection]),bump(){revision++;}};
   entries.set(row,{row,session,field,opening:null});
  }
 };
 c.renderStructuralAssignments=()=>{base?.();c.__assignmentLabelFixtureSync();};
 c.__assignmentLabelFixtureSync();
 return {sync:()=>c.__assignmentLabelFixtureSync(),entries:()=>vm.runInContext('assignmentLabelFields',c)};
}
