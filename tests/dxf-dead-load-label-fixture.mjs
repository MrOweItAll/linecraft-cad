import vm from 'node:vm';
// Typed browser birth boundary; production identity, eligibility and snapshots remain unchanged.
export function installDeadLoadLabelFixture(r,element){
 const c=r.context,dialog=element('structural-bridge-dialog'),base=c.renderStructuralAssignments;let serial=0;
 c.__deadLoadLabelFixtureSync=()=>{const bridge=c.structuralBridge,entries=vm.runInContext('deadLoadLabelFields',c);
  for(const [item,entry]of entries)if(!c.deadLoadLabelTargetMatches(entry.session)){entry.field.destroy();entries.delete(item);}
  if(element('structural-mode').value!=='assignments'||!c.structuralAssignmentOwnerCurrent())return;
  for(const row of bridge.assignments)for(const item of row.deadLoadItems){if(entries.has(item)||!c.deadLoadItemUnique(row,item))continue;let retired=false,revision=0;const input={tagName:'INPUT',type:'text',value:String(item.label),disabled:false,readOnly:false,maxLength:160,required:true,selectionStart:0,selectionEnd:0,selectionDirection:'none',isConnected:true,dataset:{},closest:()=>null},document={},frame={tabIndex:0,id:'fixture-dead-load-'+(++serial)};input.ownerDocument=document;
   const session=Object.freeze({bridge,editor:c.editor,source:bridge.snapshot,catalog:bridge.catalog,owner:bridge.assignmentOwner,ownerValue:JSON.stringify(bridge.assignmentOwner),row,id:row.id,item,lifetime:serial});
   const field={element:input,document,frame,dialog,session,live:()=>!retired&&dialog.open,focused:()=>c.document.activeElement===frame,focus(){c.document.activeElement=frame;},snapshot(){return this.focused()?{element:input,document,frame,dialog,revision}:null;},destroy(){retired=true;},contentStamp:()=>JSON.stringify([input.value,revision,input.maxLength,input.required,input.disabled,input.readOnly,input.selectionStart,input.selectionEnd,input.selectionDirection]),bump(){revision++;}};
   entries.set(item,{row,item,session,field,opening:null});
  }
 };
 c.renderStructuralAssignments=()=>{base?.();c.__deadLoadLabelFixtureSync();};c.__deadLoadLabelFixtureSync();return{sync:()=>c.__deadLoadLabelFixtureSync(),entries:()=>vm.runInContext('deadLoadLabelFields',c)};
}
