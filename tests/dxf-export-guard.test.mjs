import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import * as core from '../core.mjs';
const require=createRequire(import.meta.url),resources=require('../desktop/drawing-resources.cjs');
const app=fs.readFileSync(new URL('../app.mjs',import.meta.url),'utf8'),main=fs.readFileSync(new URL('../desktop/main.cjs',import.meta.url),'utf8');
const N=JSON.parse(fs.readFileSync(new URL('./fixtures/dxf-checkpoint-pair/literals.json',import.meta.url),'utf8')).custody.declared;
const clone=structuredClone,plain=x=>JSON.parse(JSON.stringify(x));
const message='This drawing preserves original DXF source in read-only mode.';
function slice(text,start,end){const a=text.indexOf(start),b=text.indexOf(end,a);assert.ok(a>=0&&b>a);assert.equal(text.indexOf(start,a+start.length),-1);return text.slice(a,b);}
const exportsCode=slice(app,'async function exportDrawing() {','async function runAction(action) {');
const actionCode=slice(app,'async function runAction(action) {','function resized() {');
function ordinary(){const e=core.createEditor();assert.equal(e.execute('LINE').ok,true);assert.equal(e.submitPoint({x:0,y:0}).ok,true);assert.equal(e.submitPoint({x:17,y:3}).ok,true);assert.equal(e.execute('').ok,true);return e;}
function snapshot(e){return{native:e.serialize(),state:plain(e.state),generation:core.getEditorDocumentGeneration(e),undo:e.canUndo,redo:e.canRedo,clipboard:plain(e.getClipboard())};}
function renderer(e,desktopMode=true){
 const effects=[],logs=[],toasts=[],outputs=[],input={value:''};let c;
 c=vm.createContext({editor:e,documentName:'Retained name',savedFingerprint:'Retained baseline',importedAwaitingSave:false,documentActionBusy:false,ordinaryGripStage:null,drag:null,orbitMode:null,selectedSubobject:null,pendingDevelopmentReload:false,closingApplication:false,
  document:{activeElement:null},input,closeCanvasMenu(){effects.push('menu');},hideToolHelp(){effects.push('help');},flushViewportNavigation(){effects.push('flush');},discardOrdinaryGripStage(){effects.push('grip');},discardRoofGripDraft(){effects.push('roof');return false;},draw(){effects.push('draw');},editorDialogOpen:()=>false,textEditing:()=>false,
  setDocumentBusy(value){effects.push(['busy',value]);c.documentActionBusy=value;},desktop:desktopMode?{async exportDXF(...args){outputs.push(args);return{ok:true};}}:null,download(...args){outputs.push(args);},safeName:()=> 'Synthetic',addLog(...args){logs.push(args);},toast(value){toasts.push(value);}});
 vm.runInContext(exportsCode+actionCode,c,{timeout:1000});return{c,effects,logs,toasts,outputs};
}
for(const busy of [false,true])test('custody action refuses before every cleanup and output busy='+busy,async()=>{
 const e=ordinary();assert.equal(e.importJSON(clone(N)).ok,true);const h=renderer(e),before=snapshot(e);h.c.documentActionBusy=busy;h.c.ordinaryGripStage={pending:true};h.c.drag={mode:'roof-component-grip'};
 assert.equal(await h.c.runAction('export-dxf'),false);assert.deepEqual(h.effects,[]);assert.deepEqual(h.outputs,[]);assert.deepEqual(snapshot(e),before);assert.equal(h.c.documentActionBusy,busy);assert.equal(h.c.documentName,'Retained name');assert.equal(h.c.savedFingerprint,'Retained baseline');assert.deepEqual(h.toasts,[message]);assert.deepEqual(h.logs,[[message,'error']]);
});
for(const desktopMode of [true,false])test('ordinary actual export action reaches exact output desktop='+desktopMode,async()=>{
 const e=ordinary(),expected=e.exportDXF(),before=snapshot(e),h=renderer(e,desktopMode);assert.equal(await h.c.runAction('export-dxf'),true);assert.equal(h.outputs.length,1);assert.equal(h.outputs[0][0],expected);
 if(desktopMode)assert.equal(h.outputs[0].length,1);else assert.deepEqual(h.outputs[0].slice(1),['Synthetic.dxf','application/dxf']);assert.deepEqual(snapshot(e),before);assert.equal(h.c.documentActionBusy,false);assert.deepEqual(h.effects,['menu','help','flush','roof',['busy',true],['busy',false]]);
});
test('direct renderer export still refuses before asset and output effects',async()=>{
 const e=core.createEditor(clone(N)),h=renderer(e);e.getDXFImageAssets=()=>{h.effects.push('assets');return[];};await assert.rejects(h.c.exportDrawing(),error=>error.code==='DXF_CUSTODY_READ_ONLY');assert.deepEqual(h.effects,[]);assert.deepEqual(h.outputs,[]);
});
const handlerCode=slice(main,"  ipcMain.handle('linecraft:export-dxf'","  ipcMain.handle('linecraft:confirm-discard'");
const checkCode=slice(main,'function checkText(text) {','async function architectureModuleNames(');
const extensionCode=slice(main,'function withExtension(filename, extension) {','function registerIPC() {');
function host(current,{cancel=false,trusted=true,deferQueue=false,deferChooser=false,resourceOverrides={}}={}){
 const effects=[],writes=[],handlers=new Map();let queued,finishChooser;
 const c=vm.createContext({JSON,Buffer,MAX_TEXT_BYTES:26214400,path,documentState:{text:JSON.stringify(current),dirty:false,name:'Retained'},drawingPath:path.join('synthetic','Retained.linecraft'),importSaveName:'Retained import',mainWindow:{},trusted:()=>trusted,failure:error=>({ok:false,error:String(error)}),canceled:()=>({ok:false,canceled:true}),ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},
  fileOperation:async fn=>{effects.push('queue');if(deferQueue)return new Promise(resolve=>{queued=()=>Promise.resolve(fn()).then(resolve);});return fn();},
  require:name=>{assert.equal(name,'./drawing-resources.cjs');return{...resources,validateDXFImageAssets(payload,bytes){effects.push('assets');return resources.validateDXFImageAssets(payload,bytes);},async writeDXFImageAssets(){effects.push('sidecars');throw Error('Unexpected fixture image sidecar');},...resourceOverrides};},
  dialog:{async showSaveDialog(){effects.push('chooser');if(deferChooser)return new Promise(resolve=>{finishChooser=resolve;});return cancel?{canceled:true}:{filePath:path.join('synthetic','Export.dxf'),canceled:false};}},async atomicWrite(destination,text){effects.push('write');writes.push({destination,text});return destination;}});
 vm.runInContext(checkCode+extensionCode+handlerCode,c,{timeout:1000});return{c,effects,writes,invoke:(text='0\nEOF\n',assets)=>handlers.get('linecraft:export-dxf')({},text,assets),queued:()=>queued(),choose:value=>finishChooser(value)};
}
function readOnly(value){assert.deepEqual(Reflect.ownKeys(value),['ok','code','error']);for(const key of Reflect.ownKeys(value)){const d=Object.getOwnPropertyDescriptor(value,key);assert.equal(d.enumerable,true);assert.ok(Object.hasOwn(d,'value'));}assert.deepEqual(plain(value),{ok:false,code:'DXF_CUSTODY_READ_ONLY',error:message});}
for(const declared of [N,{format:'Linecraft/3'},{format:'Linecraft/1',dxfCustody:null}])test('main declared custody refuses hostile output before queue '+JSON.stringify(Object.keys(declared)),async()=>{
 const h=host(declared),before=plain(h.c.documentState);let observed=0;const hostile=new Proxy({},{ownKeys(){observed++;throw Error('PRIVATE_SENTINEL');}});readOnly(await h.invoke(hostile,hostile));assert.deepEqual(h.effects,[]);assert.equal(observed,0);assert.deepEqual(plain(h.c.documentState),before);
});
for(const cancel of [false,true])test('ordinary main endpoint retains validated output path cancel='+cancel,async()=>{
 const e=ordinary(),n=JSON.parse(e.serialize()),text=e.exportDXF(),h=host(n,{cancel}),before={doc:plain(h.c.documentState),path:h.c.drawingPath,name:h.c.importSaveName};const result=await h.invoke(text);assert.equal(result.ok,!cancel);assert.deepEqual(h.effects,cancel?['queue','assets','chooser']:['queue','assets','chooser','write']);assert.equal(h.writes.length,cancel?0:1);if(!cancel)assert.equal(h.writes[0].text,text);else assert.equal(result.canceled,true);assert.deepEqual({doc:plain(h.c.documentState),path:h.c.drawingPath,name:h.c.importSaveName},before);
});
test('main trust refusal precedes current declaration inspection',async()=>{
 const h=host(N,{trusted:false});let observed=0;Object.defineProperty(h.c.documentState,'text',{get(){observed++;throw Error('PRIVATE_SENTINEL');}});const result=await h.invoke();assert.equal(result.error,'Untrusted file request.');assert.equal(observed,0);assert.deepEqual(h.effects,[]);
});
test('main queued ordinary export rechecks new custody before payload effects',async()=>{
 const h=host({format:'Linecraft/1'},{deferQueue:true}),pending=h.invoke();assert.deepEqual(h.effects,['queue']);h.c.documentState.text=JSON.stringify(N);await h.queued();readOnly(await pending);assert.deepEqual(h.effects,['queue']);assert.equal(h.writes.length,0);
});
test('main chooser completion rechecks new custody before output write',async()=>{
 const h=host({format:'Linecraft/1'},{deferChooser:true}),pending=h.invoke();assert.deepEqual(h.effects,['queue','assets','chooser']);h.c.documentState.text=JSON.stringify(N);h.choose({filePath:path.join('synthetic','Export.dxf'),canceled:false});readOnly(await pending);assert.deepEqual(h.effects,['queue','assets','chooser']);assert.equal(h.writes.length,0);
});

for(const custodyAfter of [false,true])test('image sidecar continuation checks custody and preserves owned rollback custody='+custodyAfter,async()=>{
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jp4AAAAAASUVORK5CYII=','base64'),sha256=createHash('sha256').update(bytes).digest('hex'),fileName=`linecraft-image-${sha256}.png`,payload={images:[{fileName,sha256,dataURL:'data:image/png;base64,'+bytes.toString('base64')}]};
 const files=new Map(),retained=path.resolve('synthetic','unrelated.txt');files.set(retained,Buffer.from('retain'));const enoent=()=>Object.assign(Error('Synthetic missing'),{code:'ENOENT'});
 const memory={async realpath(dir){return path.resolve(dir);},async lstat(name){if(!files.has(name))throw enoent();return{isFile:()=>true,isSymbolicLink:()=>false,size:files.get(name).length};},async readFile(name){if(!files.has(name))throw enoent();return Buffer.from(files.get(name));},async writeFile(name,data,options){assert.equal(options.flag,'wx');assert.equal(files.has(name),false);files.set(name,Buffer.from(data));},async unlink(name){assert.equal(files.has(name),true);files.delete(name);}};
 let ready,resume,h;const reached=new Promise(resolve=>{ready=resolve;}),hold=new Promise(resolve=>{resume=resolve;});
 h=host({format:'Linecraft/1'},{resourceOverrides:{async writeDXFImageAssets(dir,assets){h.effects.push('sidecars');const result=await resources.writeDXFImageAssets(dir,assets,{fs:memory});ready(result);await hold;return result;},async rollbackDXFImageAssets(result){h.effects.push('rollback');await resources.rollbackDXFImageAssets(result,{fs:memory});}}});
 const pending=h.invoke('0\nEOF\n',payload),prepared=await reached;assert.equal(prepared.created,1);assert.equal(files.size,2);if(custodyAfter)h.c.documentState.text=JSON.stringify(N);resume();const result=await pending;
 if(custodyAfter){readOnly(result);assert.equal(h.writes.length,0);assert.equal(files.size,1);assert.deepEqual(h.effects,['queue','assets','chooser','sidecars','rollback']);}
 else{assert.equal(result.ok,true);assert.equal(h.writes.length,1);assert.equal(files.size,2);assert.equal(result.imageAssets.length,1);assert.deepEqual(h.effects,['queue','assets','chooser','sidecars','write']);}
 assert.equal(files.get(retained).toString(),'retain');
});
