// A document is registered only at birth, with one original editable identity.
// Only explicit application-owned modal originals may register here.
const born = new WeakSet();
export function createLayerNameField(options) {
  return createIsolatedField({...options,kind:'layer',value:'Geometry'});
}
export function createAnnotationField(options) {
  return createIsolatedField({...options,kind:'annotation'});
}
export function createReferenceSearchField(options) {
  return createIsolatedField({...options,kind:'reference',value:''});
}
export function createLayoutNameField(options) {
  return createIsolatedField({...options,kind:'layout'});
}
export function createViewportScaleField(options) {
  return createIsolatedField({...options,kind:'viewport-scale'});
}
export function createTextStyleNameField(options) {
  return createIsolatedField({...options,kind:'text-style-name'});
}
export function createDimStyleNameField(options) {
  return createIsolatedField({...options,kind:'dim-style-name'});
}
export function createDimPrefixField(options) {
  return createIsolatedField({...options,kind:'dim-prefix'});
}
export function createDimSuffixField(options) {
  return createIsolatedField({...options,kind:'dim-suffix'});
}
export function createDimTickWidthField(options) {
  return createIsolatedField({...options,kind:'dim-tick-width'});
}
export function createDimArrowSizeField(options) {
  return createIsolatedField({...options,kind:'dim-arrow-size'});
}
export function createDimGapField(options) {
  return createIsolatedField({...options,kind:'dim-gap'});
}
export function createDimExtensionOffsetField(options) {
  return createIsolatedField({...options,kind:'dim-extension-offset'});
}
export function createDimExtensionOvershootField(options) {
  return createIsolatedField({...options,kind:'dim-extension-overshoot'});
}
export function createDimScaleField(options) {
  return createIsolatedField({...options,kind:'dim-scale'});
}
export function createDimPrecisionField(options) {
  return createIsolatedField({...options,kind:'dim-precision'});
}
export function createDimTextHeightField(options) {
  return createIsolatedField({...options,kind:'dim-text-height'});
}
export function createTextStyleHeightField(options) {
  return createIsolatedField({...options,kind:'text-style-height'});
}
export function createTextStyleRotationField(options) {
  return createIsolatedField({...options,kind:'text-style-rotation'});
}
export function createTextStyleWidthField(options) {
  return createIsolatedField({...options,kind:'text-style-width'});
}
export function createGridSpacingField(options) {
  return createIsolatedField({...options,kind:'grid-spacing'});
}
export function createLinearPrecisionField(options) {
  return createIsolatedField({...options,kind:'linear-precision'});
}
export function createAngularPrecisionField(options) {
  return createIsolatedField({...options,kind:'angular-precision'});
}
export function createStructuralLabelField(options) {return createIsolatedField({...options,kind:'structural-label'});}
export function createBoundaryXField(options) {return createIsolatedField({...options,kind:'boundary-x'});}
export function createArchWallStartXField(options) {return createIsolatedField({...options,kind:'arch-wall-x1'});}
export function createArchWallStartYField(options) {return createIsolatedField({...options,kind:'arch-wall-y1'});}
export function createArchWallEndXField(options) {return createIsolatedField({...options,kind:'arch-wall-x2'});}
export function createArchRoofMinXField(options) {return createIsolatedField({...options,kind:'arch-roof-min-x'});}
export function createArchRoomTargetField(options) {return createIsolatedField({...options,kind:'arch-room-target'});}
export function createArchRoomCeilingField(options) {return createIsolatedField({...options,kind:'arch-room-ceiling'});}
export function createArchRoomLabelField(options) {return createIsolatedField({...options,kind:'arch-room-label'});}
export function createArchSpanValueField(options) {return createIsolatedField({...options,kind:'arch-span-value'});}
export function createArchOpeningHeadField(options) {return createIsolatedField({...options,kind:'arch-opening-head'});}
export function createArchOpeningSillField(options) {return createIsolatedField({...options,kind:'arch-opening-sill'});}
export function createArchOpeningWidthField(options) {return createIsolatedField({...options,kind:'arch-opening-width'});}
export function createArchOpeningStationField(options) {return createIsolatedField({...options,kind:'arch-opening-station'});}
export function createArchNodeYField(options) {return createIsolatedField({...options,kind:'arch-node-y'});}
export function createArchNodeXField(options) {return createIsolatedField({...options,kind:'arch-node-x'});}
export function createArchWallEndYField(options) {return createIsolatedField({...options,kind:'arch-wall-y2'});}
export function createArchWallBearingField(options) {return createIsolatedField({...options,kind:'arch-wall-bearing'});}
export function createArchWallBaseField(options) {return createIsolatedField({...options,kind:'arch-wall-base'});}
export function createArchWallThicknessField(options) {return createIsolatedField({...options,kind:'arch-wall-thickness'});}
export function createBoundaryYField(options) {return createIsolatedField({...options,kind:'boundary-y'});}
export function createDeadLoadPsfField(options) {return createIsolatedField({...options,kind:'dead-load-psf'});}
export function createDeadLoadLabelField(options) {return createIsolatedField({...options,kind:'dead-load-label'});}
export function createAssignmentLabelField(options) {return createIsolatedField({...options,kind:'assignment-label'});}
export function createAssignmentAreaField(options) {return createIsolatedField({...options,kind:'assignment-area'});}
export function createStructuralAreaField(options) {return createIsolatedField({...options,kind:'structural-area'});}
async function createIsolatedField({host,dialog,onAction,onSubmit,onCancel,onTab,onContext,onMenuKey,onInput,kind,value,frameId=null,disabled=false,rows=6,quantityMetadata={}}) {
  const roofMinX=kind==='arch-roof-min-x',roomTarget=kind==='arch-room-target',roomCeiling=kind==='arch-room-ceiling',roomLabel=kind==='arch-room-label',spanValue=kind==='arch-span-value',openingHead=kind==='arch-opening-head',openingSill=kind==='arch-opening-sill',openingWidth=kind==='arch-opening-width',openingStation=kind==='arch-opening-station',nodeY=kind==='arch-node-y',nodeX=kind==='arch-node-x',wallEndY=kind==='arch-wall-y2',wallEndX=kind==='arch-wall-x2',wallStartY=kind==='arch-wall-y1',wallStartX=kind==='arch-wall-x1',wallBearing=kind==='arch-wall-bearing',wallBase=kind==='arch-wall-base',wallThickness=kind==='arch-wall-thickness',boundaryY=kind==='boundary-y',boundaryX=kind==='boundary-x',deadLoadPsf=kind==='dead-load-psf',deadLoadLabel=kind==='dead-load-label',assignmentLabel=kind==='assignment-label',assignmentArea=kind==='assignment-area',structuralArea=kind==='structural-area',structuralLabel=kind==='structural-label',annotation=kind==='annotation',reference=kind==='reference',layout=kind==='layout',scale=kind==='viewport-scale',textStyle=kind==='text-style-name',dimStyle=kind==='dim-style-name',prefix=kind==='dim-prefix',suffix=kind==='dim-suffix',tickWidth=kind==='dim-tick-width',arrowSize=kind==='dim-arrow-size',gap=kind==='dim-gap',extensionOffset=kind==='dim-extension-offset',extensionOvershoot=kind==='dim-extension-overshoot',textHeight=kind==='dim-text-height',textStyleHeight=kind==='text-style-height',textStyleRotation=kind==='text-style-rotation',precision=kind==='dim-precision',textStyleWidth=kind==='text-style-width',gridSpacing=kind==='grid-spacing',linearPrecision=kind==='linear-precision',angularPrecision=kind==='angular-precision',number=deadLoadPsf||assignmentArea||structuralArea||kind==='dim-scale'||precision||textStyleWidth||gridSpacing||linearPrecision||angularPrecision,quantity=roofMinX||tickWidth||arrowSize||gap||extensionOffset||extensionOvershoot||textHeight||textStyleHeight||textStyleRotation,id=roofMinX?'arch-roof-min-x':roomTarget?'arch-room-target':roomCeiling?'arch-room-ceiling':roomLabel?'arch-room-label':spanValue?'arch-span-value':openingHead?'arch-opening-head':openingSill?'arch-opening-sill':openingWidth?'arch-opening-width':openingStation?'arch-opening-station':nodeY?'arch-node-y':nodeX?'arch-node-x':wallEndY?'arch-wall-y2':wallEndX?'arch-wall-x2':wallStartY?'arch-wall-y1':wallStartX?'arch-wall-x1':wallBearing?'arch-wall-bearing':wallBase?'arch-wall-base':wallThickness?'arch-wall-thickness':boundaryY?'boundary-y':boundaryX?'boundary-x':deadLoadPsf?'dead-load-psf':deadLoadLabel?'dead-load-label':assignmentLabel?'assignment-label':assignmentArea?'assignment-area':structuralArea?'structural-area':structuralLabel?'structural-label':annotation?'annotation-content':reference?'reference-search':layout?'layout-name':scale?'viewport-scale':textStyle?'text-style-name':dimStyle?'dim-style-name':prefix?'dim-prefix':suffix?'dim-suffix':tickWidth?'dim-tick-width':arrowSize?'dim-arrow-size':gap?'dim-gap':extensionOffset?'dim-extension-offset':extensionOvershoot?'dim-extension-overshoot':textStyleRotation?'text-style-rotation':textStyleHeight?'text-style-height':textHeight?'dim-text-height':angularPrecision?'angular-precision':linearPrecision?'linear-precision':gridSpacing?'grid-spacing':textStyleWidth?'text-style-width':precision?'dim-precision':number?'dim-scale':'layer-name',title=roofMinX?'Minimum X':roomTarget?'Target ceiling':roomCeiling?'Current ceiling':roomLabel?'Room label':spanValue?'Signed span':openingHead?'Opening head elevation':openingSill?'Opening sill elevation':openingWidth?'Opening width':openingStation?'Opening station':nodeY?'Shared junction Y':nodeX?'Shared junction X':wallEndY?'Wall End Y':wallEndX?'Wall End X':wallStartY?'Wall Start Y':wallStartX?'Wall Start X':wallBearing?'Bearing / wall-top elevation':wallBase?'Wall base elevation':wallThickness?'Wall thickness':boundaryY?'World Y (feet or length suffix)':boundaryX?'World X (feet or length suffix)':deadLoadPsf?'Declared dead load (PSF)':deadLoadLabel?'Declared dead-load item label':assignmentLabel?'Member / check name':assignmentArea?'Projected tributary area (SF)':structuralArea?'Member tributary area (SF)':structuralLabel?'Structural comparison member label':annotation?'Annotation text':reference?'Search commands':layout?'Layout name':scale?'Custom viewport scale':textStyle?'New text style name':dimStyle?'New dimension style name':prefix?'Dimension label prefix':suffix?'Dimension label suffix':tickWidth?'Dimension tick width':arrowSize?'Dimension arrow size':gap?'Dimension text gap':extensionOffset?'Dimension extension offset':extensionOvershoot?'Dimension extension overshoot':textStyleRotation?'Text style default rotation':textStyleHeight?'Text style default height':textHeight?'Dimension text height':angularPrecision?'Angular precision':linearPrecision?'Linear decimal precision':gridSpacing?'Fixed grid spacing':textStyleWidth?'Text style width factor':precision?'Dimension measurement precision':number?'Dimension style scale':'Layer name';
  const outer=host.ownerDocument,frame=outer.createElement('iframe');
  frame.id=frameId||id+'-frame';frame.title=title;if(gridSpacing||linearPrecision)frame.tabIndex=disabled?-1:0;frame.setAttribute('sandbox','allow-same-origin');
  frame.src=new URL(roofMinX?'./arch-roof-min-x-editor.html':roomTarget?'./arch-room-target-editor.html':roomCeiling?'./arch-room-ceiling-editor.html':roomLabel?'./arch-room-label-editor.html':spanValue?'./arch-span-value-editor.html':openingHead?'./arch-opening-head-editor.html':openingSill?'./arch-opening-sill-editor.html':openingWidth?'./arch-opening-width-editor.html':openingStation?'./arch-opening-station-editor.html':nodeY?'./arch-node-y-editor.html':nodeX?'./arch-node-x-editor.html':wallEndY?'./arch-wall-y2-editor.html':wallEndX?'./arch-wall-x2-editor.html':wallStartY?'./arch-wall-y1-editor.html':wallStartX?'./arch-wall-x1-editor.html':wallBearing?'./arch-wall-bearing-editor.html':wallBase?'./arch-wall-base-editor.html':wallThickness?'./arch-wall-thickness-editor.html':boundaryY?'./boundary-y-editor.html':boundaryX?'./boundary-x-editor.html':deadLoadPsf?'./dead-load-psf-editor.html':deadLoadLabel?'./dead-load-label-editor.html':assignmentLabel?'./assignment-label-editor.html':assignmentArea?'./assignment-area-editor.html':structuralArea?'./structural-area-editor.html':structuralLabel?'./structural-label-editor.html':annotation?'./annotation-content-editor.html':reference?'./reference-search-editor.html':layout?'./layout-name-editor.html':scale?'./viewport-scale-editor.html':textStyle?'./text-style-name-editor.html':dimStyle?'./dim-style-name-editor.html':prefix?'./dim-prefix-editor.html':suffix?'./dim-suffix-editor.html':tickWidth?'./dim-tick-width-editor.html':arrowSize?'./dim-arrow-size-editor.html':gap?'./dim-gap-editor.html':extensionOffset?'./dim-extension-offset-editor.html':extensionOvershoot?'./dim-extension-overshoot-editor.html':textStyleRotation?'./text-style-rotation-editor.html':textStyleHeight?'./text-style-height-editor.html':textHeight?'./dim-text-height-editor.html':angularPrecision?'./angular-precision-editor.html':linearPrecision?'./linear-precision-editor.html':gridSpacing?'./grid-spacing-editor.html':textStyleWidth?'./text-style-width-editor.html':precision?'./dim-precision-editor.html':number?'./dim-scale-editor.html':'./layer-name-editor.html',import.meta.url).href;
  Object.assign(frame.style,{width:'100%',height:'40px',border:'0',display:'block'});
  if(annotation)Object.assign(frame.style,{height:rows===6?'180px':'108px',minHeight:'90px',maxHeight:'40vh',resize:'vertical',overflow:'auto'});
  let retire=false,revision=0,metadataRevision=0,numberRevision=0,textRevision=0,composing=false;
  const loaded=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Layer name editor did not load.')),5000);
    frame.addEventListener('load',()=>{clearTimeout(timer);resolve();},{once:true});
    frame.addEventListener('error',()=>{clearTimeout(timer);reject(Error('Layer name editor failed.'));},{once:true});
  });
  host.replaceChildren(frame);
  try{await loaded;}catch(error){frame.remove();throw error;}
  const doc=frame.contentDocument,win=frame.contentWindow,element=doc?.getElementById(id+'-editor');
  if(!doc||born.has(doc)||!element||doc.querySelectorAll('input,textarea,[contenteditable]').length!==1){frame.remove();throw Error('Invalid layer name editor.');}
  born.add(doc);
  Object.assign(doc.documentElement.style,{background:'#20343e',colorScheme:'dark'});
  Object.assign(doc.body.style,{margin:'0'});
  Object.assign(element.style,{boxSizing:'border-box',width:'100%',height:'40px',padding:'9px',border:'1px solid #3d606b',borderRadius:'4px',background:'#20343e',color:'#e6f2f5',font:'14px system-ui'});
  if(annotation){Object.assign(doc.documentElement.style,{height:'100%'});Object.assign(doc.body.style,{height:'100%'});Object.assign(element.style,{height:'100%',resize:'none',padding:'12px',font:'14px/1.6 "Segoe UI",Arial,sans-serif'});element.rows=rows===6?6:3;}
  if(gridSpacing||linearPrecision)element.disabled=disabled;
  element.value=value; // Initial value of this new modal lifetime only.
  if(quantity){for(const key of ['exactValue','originalDisplay'])if(quantityMetadata[key]!==undefined)element.dataset[key]=quantityMetadata[key];element.title=quantityMetadata.title||'';}
  const changes=items=>{for(const item of items){revision++;if(roofMinX||roomTarget||roomCeiling||roomLabel||spanValue||openingHead||openingSill||openingWidth||openingStation||nodeY||nodeX||wallEndY||wallEndX||wallStartY||wallStartX||wallBearing||wallBase||wallThickness||boundaryY||boundaryX||structuralLabel||assignmentLabel||deadLoadLabel)textRevision++;if(number)numberRevision++;if(quantity&&['data-exact-value','data-original-display','title'].includes(item.attributeName))metadataRevision++;if(item.type==='childList'||['type','contenteditable'].includes(item.attributeName))retire=true;}};
  const observer=new win.MutationObserver(changes);
  observer.observe(doc,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','readonly','type','contenteditable','maxlength','inert','hidden',...(number?['min','max','step','required']:(assignmentLabel||deadLoadLabel)?['required']:[]),...(quantity?['data-exact-value','data-original-display','title']:[])]});
  const parentChanges=items=>{for(const item of items){if(item.target===host||item.target===frame||item.target===dialog||item.target.contains?.(frame)){revision++;if(item.type==='attributes'&&item.target===dialog&&item.attributeName==='open')retire=true;}}};
  const parentObserver=new MutationObserver(parentChanges);parentObserver.observe(outer.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['inert','hidden','open']});
  const tick=()=>revision++;
  const events=['beforeinput','input','select','selectionchange','focusin','focusout'];
  for(const name of events)doc.addEventListener(name,tick,true);
  if(number){for(const name of ['beforeinput','input'])doc.addEventListener(name,()=>numberRevision++,true);for(const name of ['keydown','pointerdown','pointerup','wheel'])doc.addEventListener(name,tick,true);}
  outer.addEventListener('focusin',tick,true);outer.addEventListener('focusout',tick,true);
  win.addEventListener('focus',tick);win.addEventListener('blur',tick);
  frame.addEventListener('load',()=>{retire=true;revision++;});
  const live=()=>{
    changes(observer.takeRecords());parentChanges(parentObserver.takeRecords());
    return !retire&&frame.isConnected&&frame.parentElement===host&&frame.closest('dialog')===dialog&&dialog.isConnected&&dialog.open&&dialog.ownerDocument===outer&&
      frame.contentDocument===doc&&frame.contentWindow===win&&element.isConnected&&element.ownerDocument===doc&&doc.getElementById(id+'-editor')===element&&
      doc.querySelectorAll('input,textarea,[contenteditable]').length===1&&!frame.closest('[inert]')&&!frame.hidden;
  };
  if(roofMinX||roomTarget||roomCeiling||roomLabel||spanValue||openingHead||openingSill||openingWidth||openingStation||nodeY||nodeX||wallEndY||wallEndX||wallStartY||wallStartX||wallBearing||wallBase||wallThickness||boundaryY||boundaryX||structuralLabel||assignmentLabel||deadLoadLabel){for(const name of ['beforeinput','input','select'])element.addEventListener(name,()=>textRevision++);let selection=JSON.stringify([element.selectionStart,element.selectionEnd,element.selectionDirection]);doc.addEventListener('selectionchange',()=>{const next=JSON.stringify([element.selectionStart,element.selectionEnd,element.selectionDirection]);if(next!==selection){selection=next;textRevision++;}});}
  if(roofMinX||roomTarget||roomCeiling||roomLabel||spanValue||openingHead||openingSill||openingWidth||openingStation||nodeY||nodeX||wallEndY||wallEndX||wallStartY||wallStartX||wallBearing||wallBase||wallThickness||reference||scale||linearPrecision||angularPrecision||structuralLabel||structuralArea||assignmentArea||assignmentLabel||deadLoadLabel||deadLoadPsf)for(const name of reference?['input','search']:['input'])element.addEventListener(name,()=>{if(live())onInput();});
  const focused=()=>live()&&outer.activeElement===frame&&doc.activeElement===element;
  const snapshot=()=>focused()&&!composing&&!element.disabled&&!element.readOnly&&!element.closest('[inert]')?
    {element,document:doc,frame,dialog,revision,composing}:null;
  doc.addEventListener('compositionstart',()=>{composing=true;tick();},true);
  doc.addEventListener('compositionend',()=>{composing=false;tick();},true);
  // Native menus and alternate shortcuts also produce clipboard events. Consume
  // every default, including retired lifetimes, before requesting main authority.
  for(const action of ['copy','cut','paste'])doc.addEventListener(action,event=>{
    event.preventDefault();if(!composing&&focused())onAction(action);
  },true);
  doc.addEventListener('keydown',event=>{
    if(event.defaultPrevented)return;
    const key=event.key.toLowerCase();
    const alternate=!event.altKey&&!event.metaKey?(key==='insert'&&event.ctrlKey&&!event.shiftKey?'copy':key==='insert'&&event.shiftKey&&!event.ctrlKey?'paste':key==='delete'&&event.shiftKey&&!event.ctrlKey?'cut':null):null;
    if(alternate){event.preventDefault();if(!event.repeat&&!event.isComposing&&!composing&&focused())onAction(alternate);return;}
    if((event.ctrlKey||event.metaKey)&&!event.altKey){
      const action={c:'copy',x:'cut',v:'paste',z:event.shiftKey?'redo':'undo',y:'redo'}[key];
      if(action){event.preventDefault();if(!event.repeat&&!event.isComposing&&!composing&&focused())onAction(action);return;}
    }
    if(event.isComposing||composing||!focused())return;
    if(onMenuKey(event))return;
    if(event.key==='ContextMenu'||event.key==='F10'&&event.shiftKey){event.preventDefault();onContext();return;}
    if(event.key==='Enter'&&!annotation&&!reference){event.preventDefault();onSubmit();}
    else if(event.key==='Escape'){if(reference&&element.value)return;event.preventDefault();onCancel();}
    else if(event.key==='Tab'){event.preventDefault();onTab(event.shiftKey);}
  });
  doc.addEventListener('contextmenu',event=>{event.preventDefault();if(focused())onContext();});
  return Object.freeze({element,frame,document:doc,dialog,snapshot,live,focused,
    contentStamp(){changes(observer.takeRecords());return roofMinX||roomTarget||roomCeiling||roomLabel||spanValue||openingHead||openingSill||openingWidth||openingStation||nodeY||nodeX||wallEndY||wallEndX||wallStartY||wallStartX||wallBearing||wallBase||wallThickness||boundaryY||boundaryX||structuralLabel||assignmentLabel||deadLoadLabel?JSON.stringify([element.value,textRevision,element.type,element.maxLength,element.required,element.disabled,element.readOnly,element.selectionStart,element.selectionEnd,element.selectionDirection]):null;},
    setNumberValue(value){if(!(linearPrecision||angularPrecision)||!live())return false;element.value=String(value);revision++;numberRevision++;return true;},
    numberStamp(){changes(observer.takeRecords());return number?JSON.stringify([element.value,Number.isFinite(element.valueAsNumber)?element.valueAsNumber:'nonfinite',element.validity.valid,element.validity.badInput,element.validity.rangeUnderflow,element.validity.rangeOverflow,element.validity.stepMismatch,element.validationMessage,element.type,element.min,element.max,element.step,element.required,numberRevision]):null;},
    metadataStamp(){changes(observer.takeRecords());return quantity?JSON.stringify([element.dataset.exactValue,element.dataset.originalDisplay,element.title,metadataRevision]):null;},
    focus(){if(live())element.focus();},
    destroy(){retire=true;revision++;observer.disconnect();parentObserver.disconnect();outer.removeEventListener('focusin',tick,true);outer.removeEventListener('focusout',tick,true);frame.remove();}});
}
