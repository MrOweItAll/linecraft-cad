/* Linecraft native document custody and descriptor-guard helpers. Original implementation; no external dependencies. */
export const custodyCeilings=Object.freeze({maxNativeBytes:26214400,maxHistoryBytes:67108864,maxHistoryEntries:300});
export const custodyNativeFields=new Set(['format','entities','layers','currentLayer','viewport','textStyles','dimStyles','imageResources','dxfLinetypes','rasterSettings','currentTextStyle','currentDimStyle','settings','blocks','workspace','camera3d','layouts','sheetSets','activeSpace','activeLayoutId','activeViewportId','paperViewport','ucs','architecture','dxfMetadata']);
export const custodyMessages={DXF_CUSTODY_INVALID:'Document preparation is invalid.',DXF_CUSTODY_BUSY:'Editor document preparation is busy.',DXF_CUSTODY_NATIVE_LIMIT:'Prepared native document exceeds its fixed limit.',DXF_CUSTODY_HISTORY_LIMIT:'Prepared document exceeds retained history limits.'};
export const custodyRefusal=code=>({ok:false,changed:false,code,message:custodyMessages[code]});
export const invalidCustodyData=()=>{throw Error('Invalid preparation data.');};
// Iterative own-data copy. Ancestor tracking permits detached noncyclic aliases.
export function copyCustodyData(input,allowUndefined=false){
  let examined=0;const ancestors=new WeakSet(),frames=[];
  const copy=(value,depth)=>{
    if(value===null||typeof value==='string'||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value)||allowUndefined&&value===undefined)return value;
    if(typeof value!=='object'||depth>128||ancestors.has(value))return invalidCustodyData();
    const array=Array.isArray(value),proto=Object.getPrototypeOf(value);
    if(array?proto!==Array.prototype:proto!==Object.prototype&&proto!==null)return invalidCustodyData();
    let length=0;
    if(array){const d=Object.getOwnPropertyDescriptor(value,'length');if(!d||!Object.hasOwn(d,'value')||d.enumerable||!Number.isSafeInteger(d.value)||d.value<0||d.value>2000000-examined)return invalidCustodyData();length=d.value;}
    const keys=Reflect.ownKeys(value);
    if(keys.length>(array?2000001:2000000)-examined||array&&keys.length!==length+1)return invalidCustodyData();
    const output=array?new Array(length):{};
    ancestors.add(value);frames.push({value,output,keys,index:0,depth,array,length});return output;
  };
  const output=copy(input,0);
  while(frames.length){
    const frame=frames.at(-1);
    if(frame.index===frame.keys.length){ancestors.delete(frame.value);frames.pop();continue;}
    const key=frame.keys[frame.index++];if(frame.array&&key==='length')continue;
    if(typeof key!=='string'||key==='toJSON'||frame.array&&(!/^(0|[1-9][0-9]*)$/.test(key)||Number(key)>=frame.length)||++examined>2000000)return invalidCustodyData();
    const d=Object.getOwnPropertyDescriptor(frame.value,key);
    if(!d||!d.enumerable||!Object.hasOwn(d,'value'))return invalidCustodyData();
    Object.defineProperty(frame.output,key,{value:copy(d.value,frame.depth+1),enumerable:true,writable:true,configurable:true});
  }
  return output;
}
export function captureCustodyLimits(options){
  try{
    if(options===undefined)return {...custodyCeilings};
    const data=copyCustodyData(options);
    if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(key=>key!=='custodyLimits'))return invalidCustodyData();
    if(!Object.hasOwn(data,'custodyLimits'))return {...custodyCeilings};
    const limits=data.custodyLimits;
    if(!limits||typeof limits!=='object'||Array.isArray(limits))return invalidCustodyData();
    for(const key of Object.keys(limits))if(!Object.hasOwn(custodyCeilings,key)||!Number.isSafeInteger(limits[key])||limits[key]<=0||limits[key]>custodyCeilings[key])return invalidCustodyData();
    return {...custodyCeilings,...limits};
  }catch{
    const error=new Error('Invalid fixed document preparation limits.');error.name='DXFCustodyError';error.code='DXF_CUSTODY_LIMITS';throw error;
  }
}

export const staleDocumentReservation=()=>({ok:false,changed:false,code:'DOCUMENT_GENERATION_STALE',message:'Prepared document replacement is stale.'});
export const documentMutationMethods=new Set(["setTrimProjectionView","trimPick","trimFence","applyRevision","applyArchitecture","addRoomSection","detachArchitectureSelection","execute","submitPoint","setStretchWindow","submitObject","submitText","updateDrawingSettings","updateDraftingSettings","updateTextStyle","updateDimensionStyle","setTextProperties","setDimensionProperties","setLeaderProperties","setImageProperties","updateRasterSettings","updateImageResource","setAdvancedProperties","setClipboard","copySelection","cutSelection","finishClipboardCut","deleteSelected","moveGrip","setCircleRadius","setSelectionProperties","addLayer","updateLayer","renameLayer","deleteLayer","setCurrentLayer","createSheetSet","updateSheetSet","deleteSheetSet","addLayout","updateLayout","deleteLayout","addViewport","updateViewport","deleteViewport","freezeViewportLayer","submitFace","setUCS","setUCSFromFace","moveMeshVertices","select","clearSelection","setViewSize","cancel","setPaperView","setSpace","setWorkspace","set3DView","fitView","importJSON","undo","redo"]);
// Descriptor identity, not serialization equality. Functions are identity leaves.
export function captureDocumentGuard(roots){
  const pending=[...roots],seen=new WeakSet(),nodes=[];let properties=0;
  for(let i=0;i<pending.length;i++){
    const object=pending[i];if(!object||typeof object!=='object'||seen.has(object))continue;seen.add(object);
    const keys=Reflect.ownKeys(object);properties+=keys.length;if(properties>6000100)throw Error('Guard exceeds admitted graph bounds.');
    const descriptors=keys.map(key=>{
      const d=Object.getOwnPropertyDescriptor(object,key);if(!d)throw Error('Unstable document descriptor.');
      if(Object.hasOwn(d,'value')&&d.value&&typeof d.value==='object')pending.push(d.value);
      return d;
    });
    nodes.push({object,prototype:Object.getPrototypeOf(object),extensible:Object.isExtensible(object),keys,descriptors});
  }
  return nodes;
}
export function matchesDocumentGuard(nodes){
  for(const n of nodes){
    if(Object.getPrototypeOf(n.object)!==n.prototype||Object.isExtensible(n.object)!==n.extensible)return false;
    const keys=Reflect.ownKeys(n.object);if(keys.length!==n.keys.length||keys.some((key,i)=>key!==n.keys[i]))return false;
    for(let i=0;i<keys.length;i++){
      const a=n.descriptors[i],b=Object.getOwnPropertyDescriptor(n.object,keys[i]);
      if(!b||a.enumerable!==b.enumerable||a.configurable!==b.configurable||Object.hasOwn(a,'value')!==Object.hasOwn(b,'value'))return false;
      if(Object.hasOwn(a,'value')?a.writable!==b.writable||!Object.is(a.value,b.value):a.get!==b.get||a.set!==b.set)return false;
    }
  }
  return true;
}
// Ignore harmless object key order, but never erase fields or coerce values.
export function sameNativeData(a,b){
  const pending=[[a,b]];
  while(pending.length){
    const [left,right]=pending.pop();if(left===right)continue;
    if(!left||!right||typeof left!=='object'||typeof right!=='object'||Array.isArray(left)!==Array.isArray(right))return false;
    const keys=Object.keys(left);if(keys.length!==Object.keys(right).length)return false;
    for(const key of keys){if(!Object.hasOwn(right,key))return false;pending.push([left[key],right[key]]);}
  }
  return true;
}
