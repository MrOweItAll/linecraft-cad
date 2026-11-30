import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
export const root=fileURLToPath(new URL('..',import.meta.url));
export const core=await import(pathToFileURL(path.join(root,'core.mjs')).href);
export const literal=JSON.parse(fs.readFileSync(new URL('./fixtures/dxf-checkpoint-pair/literals.json',import.meta.url),'utf8')).custody.declared;
export const raw=literal.dxfCustody.capture.source;
export const clone=x=>structuredClone(x),plain=x=>JSON.parse(JSON.stringify(x));
export const ordinary=()=>core.createEditor().serialize();
export const B={format:'LinecraftDocumentBinding/1',generation:7,token:'12345678-1234-4123-8123-123456789abc'};
export function latch(){let release,enter;const entered=new Promise(r=>enter=r),wait=new Promise(r=>release=r);return{entered,release,async pause(){enter();await wait;}};}
export async function entered(gate,operation){await Promise.race([gate.entered,Promise.resolve(operation).then(()=>assert.fail('PREREQUISITE: operation completed before controlled boundary'))]);}
export function prerequisite(value,label){assert.equal(typeof value,'function',`PREREQUISITE: ${label}`);return value;}
export function denied(reply,code){assert.equal(reply?.ok,false);if(code)assert.equal(reply.code,code);const message=reply.error??reply.message;assert.equal(typeof message,'string');assert.ok(message.length>0&&message.length<180);const whole=JSON.stringify(reply);assert.equal(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(whole),false,'Refusal must not echo an issued token');for(const secret of ['opaque','PRIVATE','12345678-1234','synthetic-current'])assert.equal(whole.includes(secret),false);for(const key of Object.keys(reply))assert.ok(['ok','changed','code','message','error','busy','canceled'].includes(key),`Unexpected refusal field: ${key}`);}
export function extractFunction(source,name){
 const match=new RegExp(`^(?:async )?function ${name}\\([^]*?^\\}`,'m').exec(source);
 assert.ok(match,`PREREQUISITE: actual ${name} function`);return match[0];
}
const main=fs.readFileSync(path.join(root,'desktop/main.cjs'),'utf8');
const preload=fs.readFileSync(path.join(root,'desktop/preload.cjs'),'utf8');
export const appSource=fs.readFileSync(path.join(root,'app.mjs'),'utf8');
const nativeRequire=createRequire(path.join(root,'desktop/main.cjs'));
const resources=nativeRequire('./drawing-resources.cjs');
export function mainHarness({fsAdapter=null,importer=null,packaged=true,userData=null,realWrites=false,queueFactory=null}={}){
 const handlers=new Map(),listeners=new Map(),effects=[],calls={core:0,uuids:0};
 let loadHook=null,chooserHook=null,writeHook=null,openHook=null,messageHook=null;
 const context=vm.createContext({Buffer,TextDecoder,Blob,URL,console:{warn(){}},path,pathToFileURL,fileURLToPath,MAX_TEXT_BYTES:25*1024*1024,APP_ROOT:root,INDEX_URL:'file:///synthetic/index.html',BOUND_DOCUMENT_BRIDGE:false,ACTIONS:new Set(),GEOMETRY_CLIPBOARD_MIME:'synthetic',TEXT_EDIT_METHODS:new Map(),setTimeout,clearTimeout,process:{argv:[],pid:process.pid,platform:process.platform},app:{isPackaged:packaged,getPath:()=>userData},
  randomUUID:()=>{calls.uuids++;return randomUUID();},
  createNativeOpenQueue:options=>queueFactory?queueFactory(options):({}),
  require:name=>{assert.ok(['./drawing-resources.cjs','./open-files.cjs'].includes(name),'Unexpected source dependency must be reviewed, not mocked permissively');return name==='./drawing-resources.cjs'?resources:nativeRequire(name);},
  fs:fsAdapter??new Proxy({}, {get:(_t,k)=>()=>{throw Error(`Forbidden filesystem effect: ${String(k)}`);}}),
  ipcMain:{handle:(name,fn)=>{assert.ok(!handlers.has(name));handlers.set(name,fn);},on:(name,fn)=>listeners.set(name,fn)},
  dialog:{showMessageBox:async(_w,options)=>{effects.push(['confirm',plain(options)]);return messageHook?await messageHook():{response:2};},showOpenDialog:async(_w,options)=>{effects.push(['open-chooser',plain(options)]);return openHook?await openHook():{canceled:true,filePaths:[]};},showSaveDialog:async(_w,options)=>{effects.push(['chooser',plain(options)]);return chooserHook?await chooserHook():{canceled:false,filePath:'C:\\synthetic\\recovered.dxf'};}},
  __loadImporter:async()=>{assert.ok(importer);return importer;},
  // The source slice runs in a VM; production main and imported core share this realm.
  // Normalize only constructor inputs at that artificial boundary, preserving actual core behavior.
  __loadCore:async()=>{calls.core++;if(loadHook)await loadHook();return {...core,createEditor:(native,...options)=>core.createEditor(native===undefined?undefined:clone(native),...options)};},
  __write:async(destination,text)=>{effects.push(['write',destination,text]);return writeHook?await writeHook(destination,text):destination;},
  __title:title=>effects.push(['title',title]),
 });
 const a=main.indexOf('let mainWindow = null;'),b=main.indexOf('function configureSecurity()',a);assert.ok(a>=0&&b>a);
 vm.runInContext(main.slice(a,b),context,{timeout:1000});
 vm.runInContext(`loadCore=__loadCore;loadDrawingImporter=__loadImporter;${realWrites?'':'atomicWrite=__write;'}mainWindow={isDestroyed:()=>false,setTitle:__title,webContents:{mainFrame:{url:INDEX_URL},send(){}}};drawingPath='C:\\\\synthetic\\\\synthetic-current.linecraft';importSaveName='synthetic-import.linecraft';developmentBinding='synthetic-development';registerIPC();`,context);
 const event=()=>vm.runInContext('({sender:mainWindow.webContents,senderFrame:mainWindow.webContents.mainFrame})',context);
 const materialize=value=>{context.__json=JSON.stringify(value);return vm.runInContext('JSON.parse(__json)',context);};
 const invoke=(name,...args)=>prerequisite(handlers.get(name),name)(event(),...args.map(x=>x===undefined?undefined:materialize(x)));
 return{context,handlers,listeners,effects,calls,event,materialize,invoke,
  state:()=>plain(vm.runInContext('({documentState,drawingPath,importSaveName,developmentBinding,rendererLoadEpoch,discardAuthorization})',context)),
  injectNative:text=>{context.__text=text;vm.runInContext('documentState={dirty:true,name:"synthetic-current",text:__text}',context);},
  setMessageHook:fn=>messageHook=fn,setOpenHook:fn=>openHook=fn,setLoadHook:fn=>loadHook=fn,setChooserHook:fn=>chooserHook=fn,setWriteHook:fn=>writeHook=fn,
  newEpoch:()=>vm.runInContext('rendererLoadEpoch++',context),
  newFrame:()=>vm.runInContext('mainWindow.webContents.mainFrame={url:INDEX_URL}',context),
  sendState:value=>prerequisite(listeners.get('linecraft:document-state'),'document-state')(event(),materialize(value)),
  rawInvoke:(name,arg,ev=event())=>prerequisite(handlers.get(name),name)(ev,arg),
  adopt:async(text=ordinary(),expectedBinding=null)=>invoke('linecraft:document-adopt',{version:1,expectedBinding,text}),
 };
}
export function preloadHarness(route){
 const calls=[],exposed={};const context=vm.createContext({process:{argv:[]},require:name=>{assert.equal(name,'electron');return{contextBridge:{exposeInMainWorld:(name,value)=>exposed[name]=value},ipcRenderer:{invoke:(name,...args)=>{calls.push([name,...args]);return route?route(name,...args):Promise.resolve({ok:true,marker:17});},send:(name,...args)=>{calls.push([name,...args]);if(route)route(name,...args);},on(){},removeListener(){}}};}});
 vm.runInContext(preload,context,{timeout:1000});return{api:exposed.linecraftDesktop,calls};
}
export function editorSnapshot(e){return{native:e.serialize(),state:plain(e.state),clipboard:e.getClipboard(),canUndo:e.canUndo,canRedo:e.canRedo};}
export function line(e,x=0){assert.equal(e.execute('LINE').ok,true);assert.equal(e.submitPoint({x,y:0}).ok,true);assert.equal(e.submitPoint({x:x+1,y:0}).ok,true);assert.equal(e.execute('').ok,true);}
export function rendererHarness({editor=core.createEditor(),desktop=null,binding=B}={}){
 const effects=[];const noop=name=>(...args)=>{effects.push([name,...args]);};
 const context=vm.createContext({editor,desktop,crypto:{randomUUID},documentBinding:clone(binding),createEditor:core.createEditor,getEditorDocumentGeneration:core.getEditorDocumentGeneration,structuredClone,JSON,Promise,Object,Array,Error,documentName:'synthetic-current',savedFingerprint:null,importedAwaitingSave:false,developmentMode:false,developmentBinding:null,developmentTargetVerified:false,developmentNegotiationEpoch:0,closingApplication:false,annotationFontRefresh:false,documentActionBusy:false,documentActionLease:null,structuralBridge:{busy:false},plotSubmitting:false,clipboardWritePromise:null,clipboardReadPending:0,clipboardCutPending:false,scriptingPending:0,viewportNavigationTimer:null,viewportFrameRequest:null,documentAdoptionPending:false,documentBindingPending:false,document:{querySelector:()=>null,activeElement:null},$:id=>{assert.equal(id,'structural-boundary-dialog');return null;},ordinaryGripStage:null,drag:null,cubeDrag:null,orbitMode:null,panTool:false,viewportNavigationDraft:null,canvasMenu:null,input:{value:''},textEditing:()=>false,state:()=>context.editor.state,addLog:noop('log'),toast:noop('toast'),update:noop('update'),download:noop('download'),persistDevelopmentCheckpoint:noop('checkpoint'),cancelRoofComponentDrag:noop('cancelRoof'),discardOrdinaryGrip:noop('discardGrip'),clearViewportNavigation:noop('clearNavigation'),flushViewportNavigation:noop('flushNavigation'),cancelAnimationFrame:noop('cancelFrame'),clearTimeout:noop('clearTimer'),setDocumentBusy:value=>{context.documentActionBusy=value;effects.push(['busy',value]);},finishDialogReload:noop('finishDialogReload')});
 Object.assign(context,{reserveEditorDocumentReplacement:core.reserveEditorDocumentReplacement,prepareEditorDocumentReplacement:core.prepareEditorDocumentReplacement,commitEditorDocumentReplacement:core.commitEditorDocumentReplacement,releaseEditorDocumentReplacement:core.releaseEditorDocumentReplacement,documentTransportBinding:clone(binding),documentBindingAcceptedText:null,documentBindingAcceptedEditor:null,documentBindingAcceptedGeneration:null,documentBindingEpoch:0,documentBindingSequence:0,documentBindingPromise:null,documentBindingFailure:null,documentBootstrapReady:true,documentBootstrapPromise:null,documentBootstrapOperation:null,documentBootstrapFailure:null});
 const start=appSource.indexOf('function canonicalContent(value) {'),end=appSource.indexOf('savedFingerprint=documentFingerprint();',start);assert.ok(start>=0&&end>start);vm.runInContext(appSource.slice(start,end),context);
 vm.runInContext(extractFunction(appSource,'fileOpenDeferralReason'),context);
 for(const name of ['discardOrdinaryGripStage','discardRoofGripDraft','clearRoofDragPreview','closePalettes','hideCompletion','cancelCurrent','closeCanvasMenu','hideToolHelp','draw','replaceDrawing'])context[name]=noop(name);
 context.savedFingerprint=context.documentFingerprint();
 return{context,effects,load:name=>{vm.runInContext(extractFunction(appSource,name),context);return context[name];}};
}
