'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {EventEmitter}=require('node:events'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),mainFile=path.join(root,'desktop/main.cjs'),preloadFile=path.join(root,'desktop/preload.cjs');
const nativeRequire=createRequire(mainFile),mainSource=fs.readFileSync(mainFile,'utf8'),preloadSource=fs.readFileSync(preloadFile,'utf8');
const routes={acquireDocument:'document-acquire',adoptDocument:'document-adopt',resumeDocument:'document-resume',saveBoundDocument:'document-save',confirmBoundDiscard:'document-confirm-discard',closeBoundDocument:'document-close',recoverDXFOriginal:'recover-dxf-original',plotBoundPDF:'document-plot-pdf',publishBoundPDF:'document-publish-pdf',writeBoundGeometryClipboard:'document-clipboard-write',readBoundGeometryClipboard:'document-clipboard-read',chooseBoundImageResource:'document-image-resource-choose',authorizeTextHistory:'document-text-history',textClipboard:'document-text-clipboard',exportBoundStructuralRequest:'document-structural-request-export',importBoundStructuralResult:'document-structural-result-import',loadBoundStructuralRequest:'document-structural-request-load'};
function preload(argv,invoke=()=>Promise.resolve({ok:true})){
 const exposed={},listeners=new Map(),calls=[];
 const context={process:{argv},require:name=>{assert.equal(name,'electron');return{contextBridge:{exposeInMainWorld:(name,value)=>exposed[name]=value},ipcRenderer:{invoke:(...args)=>{calls.push(args);return invoke(...args);},send:(...args)=>calls.push(args),on:(name,fn)=>listeners.set(name,fn),removeListener:(name,fn)=>{if(listeners.get(name)===fn)listeners.delete(name);}}};}};
 vm.runInNewContext(preloadSource,context,{filename:preloadFile,timeout:1000});
 return{api:exposed.linecraftDesktop,exposed,calls,listeners};
}
function shell(packaged,argv){
 const handlers=new Map(),sent=[];let options,menu;
 const app=new EventEmitter();Object.assign(app,{isPackaged:packaged,whenReady:()=>({then(){}}),quit(){}});
 class Window extends EventEmitter{constructor(value){super();options=value;this.webContents=new EventEmitter();Object.assign(this.webContents,{setWindowOpenHandler(){},send:(...args)=>sent.push(args)});}isDestroyed(){return false;}loadFile(){return Promise.resolve();}}
 const electron={app,BrowserWindow:Window,Menu:{buildFromTemplate:value=>value,setApplicationMenu:value=>{menu=value;}},dialog:{},ipcMain:{handle:(name,fn)=>handlers.set(name,fn),on(){}},session:{}};
 const context={require:name=>name==='electron'?electron:nativeRequire(name),__dirname:path.dirname(mainFile),__filename:mainFile,process:{argv,versions:{},pid:process.pid,platform:process.platform},console,Buffer,setTimeout,clearTimeout,module:{exports:{}}};
 vm.runInNewContext(mainSource+'\nregisterIPC();installMenu();createWindow();module.exports={sendAction};',context,{filename:mainFile,timeout:1000});
 return{handlers,sent,options,menu,send:context.module.exports.sendAction};
}
for(const [label,packaged,args,enabled] of [
 ['ordinary source launch',false,[],false],['explicit source opt-in',false,['--linecraft-bound-documents'],true],['packaged launch',true,[],false],['packaged flag cannot opt in',true,['--linecraft-bound-documents','--linecraft-development'],false],
])test(label+' gates renderer API and recovery menu together',()=>{
 const s=shell(packaged,args),p=preload(s.options.webPreferences.additionalArguments),file=s.menu.find(x=>x.label==='&File'),recovery=file.submenu.filter(x=>x.label==='Recover original &DXF…');
 assert.equal(recovery.length,enabled?1:0);assert.equal(typeof p.api.adoptDocument,enabled?'function':'undefined');
 assert.equal(s.options.webPreferences.contextIsolation,true);assert.equal(s.options.webPreferences.sandbox,true);assert.equal(s.options.webPreferences.nodeIntegration,false);
 for(const name of Object.keys(routes))assert.equal(typeof p.api[name],enabled?'function':'undefined',name);
 let delivered=[];p.api.onAction(action=>delivered.push(action));const listener=p.listeners.get('linecraft:action');
 if(enabled){recovery[0].click();assert.deepEqual(s.sent,[['linecraft:action','recover-dxf-original']]);listener({},s.sent[0][1]);assert.deepEqual(delivered,['recover-dxf-original']);}
 else{s.send('recover-dxf-original');assert.equal(s.sent.length,0);listener({},'recover-dxf-original');assert.equal(delivered.length,0);}
 listener({},'save');assert.equal(delivered.at(-1),'save');
});
test('preload requires both main-authored development flags',()=>{
 for(const flags of [[],['--linecraft-development'],['--linecraft-bound-documents']])assert.equal(preload(flags).api.adoptDocument,undefined);
});
for(const [method,suffix] of Object.entries(routes))test(method+' forwards the exact request once to its registered main handler',async()=>{
 const s=shell(false,['--linecraft-bound-documents']),channel='linecraft:'+suffix;assert.equal(typeof s.handlers.get(channel),'function');
 const expected={ok:false,code:'SYNTHETIC_REFUSAL',binding:{generation:7}};const reply=Promise.resolve(expected),p=preload(s.options.webPreferences.additionalArguments,()=>reply),request={version:1,binding:{generation:4},unknown:'main must validate'};
 assert.equal(Object.isFrozen(p.api),true);assert.equal(p.api[method](request),reply);assert.equal(await reply,expected);
 assert.equal(p.calls.length,1);assert.equal(p.calls[0].length,2);assert.equal(p.calls[0][0],channel);assert.equal(p.calls[0][1],request);
});
test('unknown reply rejection is propagated without retry or legacy fallback',async()=>{
 const error=Error('lost reply'),p=preload(['--linecraft-development','--linecraft-bound-documents'],()=>Promise.reject(error));
 await assert.rejects(p.api.saveBoundDocument({version:1}),e=>e===error);assert.deepEqual(p.calls.map(x=>x[0]),['linecraft:document-save']);
});
test('action listener remains allowlisted and removable with recovery enabled',()=>{
 const p=preload(['--linecraft-development','--linecraft-bound-documents']),delivered=[],remove=p.api.onAction(x=>delivered.push(x));
 const listener=p.listeners.get('linecraft:action');for(const x of [null,{},'unapproved-action','recover-dxf-original','save'])listener({},x);
 assert.deepEqual(delivered,['recover-dxf-original','save']);remove();assert.equal(p.listeners.has('linecraft:action'),false);
});
test('opted-in startup refuses every legacy effect before first adoption',async()=>{
 const {mainHarness,ordinary}=await import('./dxf-renderer-harness.mjs'),h=mainHarness({packaged:false});h.context.BOUND_DOCUMENT_BRIDGE=true;
 const before=h.state();
 for(const [channel,args] of [
  ['open',[]],['save',[ordinary(),true]],['export-dxf',['0\nEOF\n']],['plot-pdf',[{}]],['publish-pdf',[{}]],
  ['structural-export',[{}]],['structural-import',[{}]],['structural-request-load',[{}]],['image-resource-choose',[{}]],
  ['clipboard-read',[]],['clipboard-write',[{}]],['text-edit',['undo']],['reset-path',[]],['open-request',[{action:'peek'}]],
 ]){const reply=await h.invoke('linecraft:'+channel,...args);assert.equal(reply.ok,false,channel);assert.equal(reply.code,'DOCUMENT_BINDING_REQUIRED',channel);}
 assert.equal(await h.invoke('linecraft:confirm-discard','Synthetic'),'cancel');h.listeners.get('linecraft:allow-close')(h.event());
 h.sendState({dirty:false,name:'forged startup metadata',text:ordinary()});assert.deepEqual(h.state(),before);assert.deepEqual(h.effects,[]);
 assert.equal((await h.invoke('linecraft:development-recovery',{version:1,action:'challenge'})).ok,true,'Read-only startup negotiation remains available');
});
test('opted-in bridge retains exact main adoption and rejects invalid/stale binding',async()=>{
 const {mainHarness,ordinary}=await import('./dxf-renderer-harness.mjs'),h=mainHarness({packaged:false});h.context.BOUND_DOCUMENT_BRIDGE=true;
 const p=preload(['--linecraft-development','--linecraft-bound-documents'],(channel,...args)=>h.invoke(channel,...args));
 assert.equal((await p.api.adoptDocument({version:1,expectedBinding:null,text:ordinary(),extra:true})).ok,false);
 const adopted=await p.api.adoptDocument({version:1,expectedBinding:null,text:ordinary()});assert.equal(adopted.ok,true);
 const prior=h.state(),stale={...adopted.binding,generation:adopted.binding.generation+1};
 const saved=await p.api.saveBoundDocument({version:1,binding:stale,saveAs:true});assert.equal(saved.ok,false);assert.deepEqual(h.state(),prior);assert.equal(h.effects.some(x=>x[0]==='chooser'||x[0]==='write'),false);
});
