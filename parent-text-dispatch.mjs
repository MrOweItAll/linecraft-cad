// Parent-document defaults must enter the same guarded action path as menus.
// Child documents own their own listeners and never delegate native defaults here.
export function installParentTextDispatch({document,isBound,isEditing,isIsolated,runAction}){
  const composing=new WeakSet();
  const parentTarget=event=>{
    const target=event.target;
    return isBound()&&target?.ownerDocument===document&&!isIsolated(target)&&isEditing(target)?target:null;
  };
  const focused=target=>target===document.activeElement||Boolean(target.isContentEditable&&document.activeElement?.isContentEditable&&document.activeElement.contains(target));
  const dispatch=(event,target,action)=>{
    // A non-cancelable beforeinput cannot be turned into a safe application edit.
    // Do not dispatch a second mutation or claim that its native default was stopped.
    event.preventDefault();
    if(!event.defaultPrevented)return;
    event.stopPropagation();
    if(!event.repeat&&!event.isComposing&&event.keyCode!==229&&!composing.has(target)&&focused(target))void runAction(action);
  };
  document.addEventListener('compositionstart',event=>{const target=parentTarget(event);if(target)composing.add(target);},true);
  document.addEventListener('compositionend',event=>{if(event.target&&typeof event.target==='object')composing.delete(event.target);},true);
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented)return;
    const target=parentTarget(event);if(!target||event.altKey)return;
    const key=String(event.key).toLowerCase();
    const alternate=!event.metaKey?(key==='insert'&&event.ctrlKey&&!event.shiftKey?'copy':key==='insert'&&event.shiftKey&&!event.ctrlKey?'paste':key==='delete'&&event.shiftKey&&!event.ctrlKey?'cut':null):null;
    const action=alternate||((event.ctrlKey||event.metaKey)?{c:'copy',x:'cut',v:'paste',z:event.shiftKey?'redo':'undo',y:'redo'}[key]:null);
    if(action)dispatch(event,target,action);
  },true);
  for(const action of ['copy','cut','paste'])document.addEventListener(action,event=>{
    if(event.defaultPrevented)return;
    const target=parentTarget(event);if(target)dispatch(event,target,action);
  },true);
  document.addEventListener('beforeinput',event=>{
    if(event.defaultPrevented)return;
    const target=parentTarget(event);if(!target)return;
    const action={historyUndo:'undo',historyRedo:'redo',insertFromPaste:'paste',deleteByCut:'cut'}[event.inputType];
    if(action)dispatch(event,target,action);
  },true);
  document.addEventListener('contextmenu',event=>{
    if(parentTarget(event))event.preventDefault();
  },true);
  return Object.freeze({composing:element=>composing.has(element)});
}
