// The command combobox and its noneditable suggestions share one editing document.
// There is no value mirror: application code receives the original native input.
const born=new WeakSet();
export async function createCommandField({host,onAction,onKey,onKeyUp,onPointerMove,onDismissSuggestions}) {
  const outer=host.ownerDocument,frame=outer.createElement('iframe');
  frame.id='command-input-frame';frame.title='Command or coordinate';frame.setAttribute('sandbox','allow-same-origin');
  frame.src=new URL('./command-editor.html',import.meta.url).href;
  Object.assign(host.style,{position:'relative',flex:'1',minWidth:'35px',height:'32px'});
  Object.assign(frame.style,{position:'absolute',bottom:'0',left:'0',width:'100%',height:'32px',border:'0',display:'block',zIndex:'30'});
  const loaded=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Command editor did not load.')),5000);
    frame.addEventListener('load',()=>{clearTimeout(timer);resolve();},{once:true});
    frame.addEventListener('error',()=>{clearTimeout(timer);reject(Error('Command editor failed.'));},{once:true});
  });
  host.append(frame);
  try{await loaded;}catch(error){frame.remove();throw error;}
  const doc=frame.contentDocument,win=frame.contentWindow,element=doc?.getElementById('command-input'),suggestions=doc?.getElementById('command-suggestions'),menu=doc?.getElementById('command-text-menu');
  const selector='input,textarea,select,[contenteditable]';
  if(!doc||born.has(doc)||!element||!suggestions||!menu||doc.querySelectorAll(selector).length!==1){frame.remove();throw Error('Invalid command editor.');}
  born.add(doc);let retired=false,revision=0,composing=false,menuIndex=0;
  const tick=()=>revision++;
  // Preserve native value semantics while recording even same-value programmatic writes.
  const value=Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value');
  Object.defineProperty(element,'value',{configurable:false,get(){return value.get.call(element);},set(next){tick();value.set.call(element,next);}});
  const editable=node=>node.nodeType===1&&(node.matches(selector)||node.querySelector(selector));
  const changes=records=>{
    for(const record of records){
      revision++;
      if(record.type==='childList'&&[...record.addedNodes,...record.removedNodes].some(editable))retired=true;
      if(record.type==='attributes'&&['type','contenteditable'].includes(record.attributeName))retired=true;
    }
  };
  const observer=new win.MutationObserver(records=>{changes(records);layout();});
  observer.observe(doc,{childList:true,subtree:true,attributes:true,attributeOldValue:true,attributeFilter:['disabled','readonly','type','contenteditable','maxlength','inert','hidden']});
  const parentChanges=records=>{for(const record of records)if(record.target===host||record.target===frame||record.target.contains?.(frame)||record.attributeName==='open'&&record.target.tagName==='DIALOG')tick();};
  const parentObserver=new MutationObserver(parentChanges);
  parentObserver.observe(outer.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['inert','hidden','open']});
  frame.addEventListener('load',()=>{retired=true;tick();});
  const live=()=>{
    changes(observer.takeRecords());parentChanges(parentObserver.takeRecords());
    return !retired&&host.isConnected&&frame.isConnected&&frame.parentElement===host&&frame.contentDocument===doc&&frame.contentWindow===win&&
      element.isConnected&&element.ownerDocument===doc&&doc.getElementById('command-input')===element&&doc.getElementById('command-suggestions')===suggestions&&
      doc.querySelectorAll(selector).length===1&&!frame.closest('[inert],[hidden]')&&!frame.hidden&&!host.closest('dialog');
  };
  const focused=()=>live()&&outer.activeElement===frame&&doc.activeElement===element;
  const snapshot=()=>focused()&&!composing&&!element.disabled&&!element.readOnly&&!element.closest('[inert],[hidden]')?{element,document:doc,frame,dialog:null,revision,composing}:null;
  function layout(){
    const limit=Math.max(0,Math.min(310,outer.defaultView.innerHeight*.42,host.getBoundingClientRect().top-5));
    suggestions.style.maxHeight=limit+'px';menu.style.maxHeight=limit+'px';
    const panel=!menu.hidden?menu:!suggestions.hidden?suggestions:null;
    frame.style.height=(32+(panel?Math.min(limit,panel.scrollHeight+2)+5:0))+'px';
  }
  for(const name of ['beforeinput','input','select','selectionchange','focusin','focusout'])doc.addEventListener(name,tick,true);
  outer.addEventListener('focusin',tick,true);outer.addEventListener('focusout',tick,true);
  win.addEventListener('focus',tick);win.addEventListener('blur',tick);
  doc.addEventListener('compositionstart',()=>{composing=true;tick();},true);
  doc.addEventListener('compositionend',()=>{composing=false;tick();},true);
  doc.addEventListener('pointermove',onPointerMove,true);
  doc.addEventListener('keyup',onKeyUp);
  const buttons=[...menu.querySelectorAll('button')];
  const selectMenu=index=>{menuIndex=(index+buttons.length)%buttons.length;buttons.forEach((button,i)=>button.classList.toggle('selected',i===menuIndex));};
  const hideMenu=()=>{menu.hidden=true;layout();};
  const showMenu=()=>{if(!focused()||composing)return;onDismissSuggestions();menu.hidden=false;selectMenu(0);layout();};
  const action=name=>{hideMenu();if(!composing&&focused())onAction(name);};
  for(const button of buttons){button.addEventListener('mousedown',event=>event.preventDefault());button.addEventListener('click',()=>action(button.dataset.action));}
  for(const name of ['copy','cut','paste'])doc.addEventListener(name,event=>{event.preventDefault();action(name);},true);
  doc.addEventListener('contextmenu',event=>{event.preventDefault();showMenu();});
  doc.addEventListener('keydown',event=>{
    if(event.defaultPrevented)return;
    const key=event.key.toLowerCase();
    const alternate=!event.altKey&&!event.metaKey?(key==='insert'&&event.ctrlKey&&!event.shiftKey?'copy':key==='insert'&&event.shiftKey&&!event.ctrlKey?'paste':key==='delete'&&event.shiftKey&&!event.ctrlKey?'cut':null):null;
    const edit=alternate||((event.ctrlKey||event.metaKey)&&!event.altKey?{c:'copy',x:'cut',v:'paste',z:event.shiftKey?'redo':'undo',y:'redo'}[key]:null);
    if(edit){event.preventDefault();if(!event.repeat&&!event.isComposing)action(edit);return;}
    if(event.isComposing||composing||!focused())return;
    if(!menu.hidden){
      if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();selectMenu(event.key==='Home'?0:event.key==='End'?buttons.length-1:menuIndex+(event.key==='ArrowDown'?1:-1));return;}
      if(['Enter',' '].includes(event.key)){event.preventDefault();action(buttons[menuIndex].dataset.action);return;}
      if(event.key==='Escape'){event.preventDefault();hideMenu();return;}
      hideMenu();
    }
    if(event.key==='ContextMenu'||event.key==='F10'&&event.shiftKey){event.preventDefault();showMenu();return;}
    onKey(event);
  });
  outer.defaultView.addEventListener('resize',layout);
  return Object.freeze({element,frame,document:doc,dialog:null,suggestions,live,focused,snapshot,layout,
    replaceDraft(next){
      if(!snapshot())return false;
      const text=String(next);if(text===element.value)return true;
      element.setSelectionRange(0,element.value.length);
      if(!snapshot())return false;
      const applied=doc.execCommand(text?'insertText':'delete',false,text);
      return Boolean(applied)&&focused()&&element.value===text;
    },
    enable(){if(live())element.disabled=false;},
    destroy(){retired=true;tick();observer.disconnect();parentObserver.disconnect();outer.removeEventListener('focusin',tick,true);outer.removeEventListener('focusout',tick,true);outer.defaultView.removeEventListener('resize',layout);frame.remove();}});
}
