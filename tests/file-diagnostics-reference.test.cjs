'use strict';
// Actual main-process source under fake Electron. Owned real files; no Electron binary.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),Module=require('node:module'),{EventEmitter}=require('node:events'),{pathToFileURL}=require('node:url'),{createHash,randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'..'),mainFile=path.join(root,'desktop/main.cjs');
const A=JSON.stringify({format:'Linecraft/1',entities:[{id:'old',type:'LINE',layer:'0',start:{x:1,y:2},end:{x:11,y:2}}]});
const B=JSON.stringify({format:'Linecraft/1',entities:[{id:'new',type:'CIRCLE',layer:'0',center:{x:20,y:40},radius:8}]});
const marker='UNRELATED TEMPORARY SENTINEL',hash=value=>createHash('sha256').update(value).digest('hex');
const runs=[],observations=[];
const fault=(label,code='EIO')=>Object.assign(Error('SYNTHETIC_PRIVATE_MESSAGE '+label+' Z:\\SYNTHETIC_PRIVATE_PATH\\drawing.linecraft\nSYNTHETIC_DRAWING_PAYLOAD'),{code});
async function host(label){
 const directory=path.join(root,'work','file-diagnostic-reference',Date.now()+'-'+randomUUID());await fs.mkdir(directory,{recursive:true});runs.push(directory);
 const target=path.join(directory,'existing.linecraft'),other=path.join(directory,'unrelated.tmp');await fs.writeFile(target,A);await fs.writeFile(other,marker);
 let importCalls=0,importError=null; const choose=async queue=>{const value=queue.shift()??{canceled:true,filePaths:[]};if(typeof value==='function')return value();if(value instanceof Error)throw value;return value;}; const handlers=new Map(),events=new Map(),choices={open:[],save:[]},trace=[],warnings=[];let window,phase=null,temp=null,closeCalls=0,renameCalls=0,opened=false,closed=false,saveDialogs=0;
 const facade={...fs,open:async(filename,flags,mode)=>{trace.push({operation:'open',filename,flags,mode});assert.equal(path.dirname(filename),directory);assert.notEqual(filename,target);assert.ok(path.basename(filename).startsWith('.'+path.basename(target)+'.')&&filename.endsWith('.tmp'));temp=filename;if(phase==='open')throw fault('OPEN','EACCES');if(phase==='collision')await fs.writeFile(filename,'COLLIDED FILE MUST SURVIVE',{flag:'wx'});const handle=await fs.open(filename,flags,mode);opened=true;return {writeFile:async(text,encoding)=>{trace.push({operation:'write',encoding});if(phase==='partial-write'||phase==='cleanup'){await handle.writeFile(Buffer.from(text).subarray(0,17));throw fault('WRITE','ENOSPC');}return handle.writeFile(text,encoding);},sync:async()=>{trace.push({operation:'sync'});if(phase==='sync')throw fault('SYNC');return handle.sync();},close:async()=>{closeCalls++;trace.push({operation:'close'});if(phase==='close-once'&&closeCalls===1)throw fault('CLOSE');await handle.close();closed=true;}};},rename:async(from,to)=>{renameCalls++;trace.push({operation:'rename',from,to});assert.equal(from,temp);assert.equal(to,target);assert.equal(closed,true);if(phase==='rename-permanent')throw fault('RENAME');if(phase==='rename-exhausted'||phase==='transient'&&renameCalls<3)throw fault('RENAME_BUSY','EBUSY');return fs.rename(from,to);},unlink:async filename=>{trace.push({operation:'unlink',filename});assert.notEqual(filename,target,'Destination may never be unlinked.');assert.equal(filename,temp);if(phase==='cleanup')throw fault('CLEANUP','EACCES');return fs.unlink(filename);},readFile:async(...args)=>{if(phase==='read-error'&&args[0]===path.join(directory,'incoming.linecraft'))throw fault('READ','EACCES');return fs.readFile(...args);}};
 const app=new EventEmitter();Object.assign(app,{isPackaged:true,whenReady:async()=>{},getVersion:()=> 'synthetic',setPath:()=>{},quit:()=>{}});
 class FakeWindow extends EventEmitter{constructor(){super();window=this;this.webContents=new EventEmitter();Object.assign(this.webContents,{mainFrame:{url:pathToFileURL(path.join(root,'index.html')).href},send:()=>{},setWindowOpenHandler:()=>{},closeDevTools:()=>{}});}isDestroyed(){return false;}setTitle(value){if(phase==='title-error')throw fault('TITLE');this.title=value;}show(){}loadFile(){return Promise.resolve();}close(){}}
 const electron={app,BrowserWindow:FakeWindow,Menu:{buildFromTemplate:x=>x,setApplicationMenu:()=>{}},dialog:{showOpenDialog:async()=>choose(choices.open),showSaveDialog:async()=>{saveDialogs++;return choose(choices.save);},showMessageBox:async()=>({response:2}),showErrorBox:()=>{}},ipcMain:{handle:(name,callback)=>handlers.set(name,callback),on:(name,callback)=>events.set(name,callback)},session:{defaultSession:{setPermissionRequestHandler:()=>{},setPermissionCheckHandler:()=>{},webRequest:{onBeforeRequest:()=>{},onHeadersReceived:()=>{}}}}};
 const source=await fs.readFile(mainFile,'utf8'),instance=new Module(mainFile,module),realRequire=Module.createRequire(mainFile);instance.filename=mainFile;instance.paths=Module._nodeModulePaths(path.dirname(mainFile));instance.require=name=>name==='./import-files.cjs'?{createDrawingImporter:()=>({importDrawing:async()=>{importCalls++;if(importError!==null)throw importError;return {text:B,importInfo:{synthetic:true}};}})}:name==='electron'?electron:name==='node:fs/promises'?facade:realRequire(name);
 // Read-only observation appended in memory, never added to the production file.
 const instrument='\nmodule.exports.__isolationSnapshot=()=>({...documentAssociation(),busy:fileOperationBusy});module.exports.__fileFailure=(...args)=>fileFailure(...args);\n';
 instance.__testProcess=Object.freeze({argv:[process.execPath,mainFile],pid:process.pid,platform:process.platform,cwd:()=>root,versions:{},resourcesPath:directory});instance.__testConsole={warn:(...args)=>warnings.push(args),error:(...args)=>warnings.push(args)};instance._compile("'use strict'; const process=module.__testProcess,console=module.__testConsole;\n"+source+instrument,mainFile);
 for(let i=0;i<10&&(!window||!handlers.has('linecraft:save'));i++)await new Promise(resolve=>setImmediate(resolve));assert.ok(window&&handlers.has('linecraft:save'));
 const event={sender:window.webContents,senderFrame:window.webContents.mainFrame},invoke=(name,...args)=>handlers.get(name)(event,...args),snapshot=()=>structuredClone(instance.exports.__isolationSnapshot());
 choices.open.push({canceled:false,filePaths:[target]});assert.equal((await invoke('linecraft:open')).ok,true);
 return {directory,target,other,trace,choices,invoke,snapshot,formatError:(...args)=>instance.exports.__fileFailure(...args),untrusted:(name,...args)=>handlers.get(name)({sender:{},senderFrame:{}},...args),setImportError(value){importError=value;},get importCalls(){return importCalls;},get title(){return window.title;},get state(){return {phase,temp,opened,closed,closeCalls,renameCalls,saveDialogs};},setPhase(value){phase=value;},seed(dirty){events.get('linecraft:document-state')(event,{dirty,name:dirty?'Synthetic edited drawing':path.basename(target),text:dirty?B:A});},warnings,label,mainSHA256:hash(source)};
}

const expected={
 request:['FILE_REQUEST_INVALID','Review the file request and try again.'],
 validation:['DRAWING_VALIDATION_FAILED','Choose a supported drawing within 25 MiB or recover a known-good backup.'],
 dialog:['FILE_DIALOG_FAILED','Retry the file chooser.'],
 write:['FILE_WRITE_FAILED','Keep the drawing open and try Save As to a writable location with free space.'],
 read:['FILE_READ_FAILED','Choose a readable copy of the drawing.'],
 import:['FILE_IMPORT_FAILED','Review the source drawing or choose another supported file.'],
 finalize:['FILE_FINALIZATION_FAILED','Check the current drawing and saved file before trying again.'],
};
function contract(response,operation,stage,systemCode){
 assert.deepEqual(Object.keys(response).sort(),['ok','error','code','operation','nextStep','diagnostic'].sort());
 assert.equal(response.ok,false);assert.equal(response.operation,operation);assert.equal(response.code,expected[stage][0]);assert.equal(response.nextStep,expected[stage][1]);
 assert.match(response.error,new RegExp(operation,'i'));assert.ok(response.error.includes(response.nextStep));assert.ok(response.error.length<400);
 assert.deepEqual(response.diagnostic,systemCode?{stage,systemCode}:{stage});
 const serialized=JSON.stringify(response);for(const privateValue of ['SYNTHETIC_PRIVATE','SYNTHETIC_DRAWING_PAYLOAD','SYNTHETIC_STACK','SYNTHETIC_CAUSE'])assert.ok(!serialized.includes(privateValue),'Private diagnostic leaked: '+privateValue);
}
function unchanged(h,before,title){assert.deepEqual(h.snapshot(),before);assert.equal(h.title,title);}
for(const [phase,code] of [['open','EACCES'],['partial-write','ENOSPC'],['sync','EIO'],['close-once','EIO'],['rename-permanent','EIO'],['cleanup','ENOSPC']])test('Save controlled diagnostic: '+phase,async()=>{const h=await host(phase);h.seed(true);const before=h.snapshot(),title=h.title;h.setPhase(phase);const response=await h.invoke('linecraft:save',B,false);assert.equal(await fs.readFile(h.target,'utf8'),A);assert.equal(await fs.readFile(h.other,'utf8'),marker);unchanged(h,before,title);contract(response,'save','write',code);if(phase==='cleanup'){assert.ok(h.warnings.length>0);assert.ok(!JSON.stringify(h.warnings).includes('SYNTHETIC_PRIVATE'));assert.equal((await fs.readFile(h.state.temp)).length,17);}});
for(const [text,saveAs,stage] of [[B,'invalid','request'],['{SYNTHETIC_DRAWING_PAYLOAD',false,'validation'],['x'.repeat(25*1024*1024+1),false,'validation']])test('Save validation diagnostic: '+stage+' '+typeof saveAs+' '+text.length,async()=>{const h=await host(stage);h.seed(true);const before=h.snapshot(),title=h.title;const response=await h.invoke('linecraft:save',text,saveAs);unchanged(h,before,title);assert.equal(h.trace.length,0);contract(response,'save',stage);});
for(const operation of ['save','open'])test(operation+' chooser rejection has operation and next step',async()=>{const h=await host('chooser');h.seed(true);const before=h.snapshot(),title=h.title;h.choices[operation].push(fault('CHOOSER','EACCES'));const response=await h.invoke('linecraft:'+operation,...(operation==='save'?[B,true]:[]));unchanged(h,before,title);contract(response,operation,'dialog','EACCES');});
for(const kind of ['read-error','invalid-json'])test('Open controlled diagnostic: '+kind,async()=>{const h=await host(kind);h.seed(true);const before=h.snapshot(),title=h.title,filename=path.join(h.directory,'incoming.linecraft');await fs.writeFile(filename,kind==='invalid-json'?'{SYNTHETIC_DRAWING_PAYLOAD':B);h.setPhase(kind);h.choices.open.push({canceled:false,filePaths:[filename]});const response=await h.invoke('linecraft:open');unchanged(h,before,title);contract(response,'open',kind==='read-error'?'read':'validation',kind==='read-error'?'EACCES':undefined);});
for(const value of [fault('IMPORT','ENOENT'),Object.assign(Error('SYNTHETIC_PRIVATE_MESSAGE'),{code:'SYNTHETIC_PRIVATE_CODE',path:'SYNTHETIC_PRIVATE_PATH',stack:'SYNTHETIC_STACK',cause:'SYNTHETIC_CAUSE'}),'SYNTHETIC_PRIVATE_STRING',null])test('Import dispatch diagnostic for '+(value===null?'hostile getter and coercion':typeof value),async()=>{const h=await host('import');h.seed(true);const before=h.snapshot(),title=h.title;h.setImportError(value===null?{get code(){throw Error('SYNTHETIC_PRIVATE_GETTER');},toString(){throw Error('SYNTHETIC_PRIVATE_TOSTRING');}}:value);h.choices.open.push({canceled:false,filePaths:[path.join(h.directory,'synthetic.dxf')]});const response=await h.invoke('linecraft:open');assert.equal(h.importCalls,1);unchanged(h,before,title);contract(response,'import','import',value&&Object.getOwnPropertyDescriptor(value,'code')?.value==='ENOENT'?'ENOENT':undefined);});
for(const operation of ['save','open'])test(operation+' cancellation and busy ownership remain exact',async()=>{const h=await host('overlap');h.seed(true);const before=h.snapshot(),title=h.title;let release;const held=new Promise(resolve=>{release=resolve;});h.choices[operation].push(()=>held);const first=h.invoke('linecraft:'+operation,...(operation==='save'?[B,true]:[]));for(let i=0;i<20&&!h.snapshot().busy;i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(h.snapshot().busy,true);assert.deepEqual(await h.invoke('linecraft:open'),{ok:false,error:'Another file operation is already in progress.'});assert.equal(h.snapshot().busy,true);release({canceled:true,filePaths:[]});assert.deepEqual(await first,{ok:false,canceled:true});unchanged(h,before,title);assert.deepEqual(await h.untrusted('linecraft:'+operation,...(operation==='save'?[B,false]:[])),{ok:false,error:'Untrusted file request.'});});
test('Successful Save and native Open preserve exact response shapes',async()=>{const h=await host('success');h.seed(true);assert.deepEqual(await h.invoke('linecraft:save',B,false),{ok:true,name:'existing.linecraft'});assert.equal(await fs.readFile(h.target,'utf8'),B);h.choices.open.push({canceled:false,filePaths:[h.target]});assert.deepEqual(await h.invoke('linecraft:open'),{ok:true,text:B,name:'existing.linecraft'});});
test('Save finalization failure does not claim a rejected write',async()=>{const h=await host('finalize');h.seed(true);h.setPhase('title-error');const response=await h.invoke('linecraft:save',B,false);contract(response,'save','finalize','EIO');assert.equal(await fs.readFile(h.target,'utf8'),B);assert.equal(h.snapshot().text,B);assert.equal(h.snapshot().dirty,false);assert.equal(h.snapshot().busy,false);});
test('Known development restart diagnostics preserve existing units-helper wording without reflecting appended details',async()=>{const h=await host('restart-wording');const message='A modeling, paper, plane or units helper changed. Restart launch-dev.cmd to refresh native validation; the drawing checkpoint is preserved.';const result=h.formatError(Error(message),'save','validation');assert.equal(result.code,'DEVELOPMENT_RESTART_REQUIRED');assert.match(result.error,/units helper changed.*Restart/i);assert.ok(result.error.includes(result.nextStep));contract(h.formatError(Error(message+' SYNTHETIC_PRIVATE_PATH'),'save','validation'),'save','validation');});
test('Open explains empty DXF content without exposing the importer exception',async()=>{
 const h=await host('empty-dxf');
 h.seed(true);
 const before=h.snapshot(),title=h.title;
 h.setImportError(fault('DXF','DXF_NO_EDITABLE_CONTENT'));
 h.choices.open.push({canceled:false,filePaths:[path.join(h.directory,'drawing.DxF')]});
 const reply=await h.invoke('linecraft:open');
 assert.deepEqual(reply,{
  ok:false,code:'FILE_IMPORT_NO_EDITABLE_CONTENT',operation:'import',nextStep:'Choose another drawing.',
  error:'This DXF contains no supported model-space drawing geometry or paper layout content. The current drawing is still open. Choose another drawing.',
  diagnostic:{stage:'import'},
 });
 assert.equal(h.importCalls,1);
 unchanged(h,before,title);
});
test('The empty DXF code in a DWG import or different operation keeps existing diagnostics',async()=>{
 const h=await host('empty-dwg');
 h.seed(true);
 const before=h.snapshot(),title=h.title,error=fault('DWG','DXF_NO_EDITABLE_CONTENT');
 h.setImportError(error);
 h.choices.open.push({canceled:false,filePaths:[path.join(h.directory,'drawing.dwg')]});
 contract(await h.invoke('linecraft:open'),'import','import');
 contract(h.formatError(error,'open','validation','.dxf'),'open','validation');
 assert.equal(h.importCalls,1);
 unchanged(h,before,title);
});
test.after(async()=>{const filename=process.env.LINECRAFT_FILE_DIAGNOSTIC_REPORT;if(filename){assert.ok(path.isAbsolute(filename));await fs.writeFile(filename,JSON.stringify({format:'LinecraftFileDiagnosticReference/1',mainSHA256:hash(await fs.readFile(mainFile)),directories:runs,scope:'Actual main source under fake Electron and owned real files; canned import adapter, no converter or application binary.'},null,2)+'\n',{flag:'wx'});}});
