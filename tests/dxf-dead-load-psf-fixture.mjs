import vm from 'node:vm';
// Typed browser birth boundary; production identity, eligibility and snapshots remain unchanged.
export function installDeadLoadPsfFixture(r,element){
 const c=r.context,dialog=element('structural-bridge-dialog'),base=c.renderStructuralAssignments;let serial=0;
 c.__deadLoadPsfFixtureSync=()=>{const bridge=c.structuralBridge,entries=vm.runInContext('deadLoadPsfFields',c);
  for(const [item,entry]of entries)if(!c.deadLoadPsfTargetMatches(entry.session)){entry.field.destroy();entries.delete(item);}
  if(element('structural-mode').value!=='assignments'||!c.structuralAssignmentOwnerCurrent())return;
  for(const row of bridge.assignments)for(const item of row.deadLoadItems){if(entries.has(item)||!c.deadLoadItemUnique(row,item))continue;let retired=false,revision=0;const input={tagName:'INPUT',type:'number',value:String(item.psf),disabled:false,readOnly:false,min:'0',max:'',step:'any',required:true,validity:{badInput:false,valid:true},isConnected:true,dataset:{},closest:()=>null},document={},frame={tabIndex:0,id:'fixture-dead-load-psf-'+(++serial)};input.ownerDocument=document;
   const session=Object.freeze({bridge,editor:c.editor,source:bridge.snapshot,catalog:bridge.catalog,owner:bridge.assignmentOwner,ownerValue:JSON.stringify(bridge.assignmentOwner),row,id:row.id,item,lifetime:serial});
   const field={element:input,document,frame,dialog,session,live:()=>!retired&&dialog.open,focused:()=>c.document.activeElement===frame,focus(){c.document.activeElement=frame;},snapshot(){return this.focused()?{element:input,document,frame,dialog,revision}:null;},destroy(){retired=true;},numberStamp:()=>JSON.stringify([input.value,revision,input.min,input.max,input.step,input.required,input.disabled,input.readOnly,input.validity]),bump(){revision++;}};
   entries.set(item,{row,item,session,field,opening:null});
  }
 };
 c.renderStructuralAssignments=()=>{base?.();c.__deadLoadPsfFixtureSync();};c.__deadLoadPsfFixtureSync();return{sync:()=>c.__deadLoadPsfFixtureSync(),entries:()=>vm.runInContext('deadLoadPsfFields',c)};
}
