import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import * as core from '../core.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
const main=fs.readFileSync(new URL('../desktop/main.cjs',import.meta.url),'utf8');
const nativeRequire=createRequire(new URL('../desktop/main.cjs',import.meta.url));
const resources=nativeRequire('./drawing-resources.cjs');
const literal=JSON.parse(fs.readFileSync(new URL('./fixtures/dxf-checkpoint-pair/literals.json',import.meta.url),'utf8')).custody.declared;
const clone=structuredClone,plain=x=>JSON.parse(JSON.stringify(x)),ordinary=()=>core.createEditor().serialize();
const B={format:'LinecraftDocumentBinding/1',generation:7,token:'12345678-1234-4123-8123-123456789abc'};
function latch(){let release,enter;const entered=new Promise(r=>enter=r),wait=new Promise(r=>release=r);return{entered,release,async pause(){enter();await wait;}};}
async function entered(gate,operation){await Promise.race([gate.entered,Promise.resolve(operation).then(()=>assert.fail('Expected controlled boundary'))]);}
function prerequisite(value,label){assert.equal(typeof value,'function',label);return value;}
function denied(reply,code){assert.equal(reply?.ok,false);if(code)assert.equal(reply.code,code);const message=reply.error??reply.message;assert.equal(typeof message,'string');assert.ok(message.length>0&&message.length<180);assert.equal(/PRIVATE|synthetic-current|opaque|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(JSON.stringify(reply)),false);}
function mainHarness(){
 const handlers=new Map(),listeners=new Map(),effects=[],calls={core:0,uuids:0};
 let loadHook=null,chooserHook=null,writeHook=null;
 const context=vm.createContext({Buffer,TextDecoder,Blob,URL,console:{warn(){}},path,pathToFileURL,fileURLToPath,MAX_TEXT_BYTES:25*1024*1024,APP_ROOT:root,INDEX_URL:'file:///synthetic/index.html',BOUND_DOCUMENT_BRIDGE:false,ACTIONS:new Set(),GEOMETRY_CLIPBOARD_MIME:'synthetic',TEXT_EDIT_METHODS:new Map(),process:{argv:[],pid:0},app:{isPackaged:true},
  randomUUID:()=>{calls.uuids++;return randomUUID();},
  createNativeOpenQueue:()=>({}),
  require:name=>{assert.equal(name,'./drawing-resources.cjs','Unexpected source dependency must be reviewed, not mocked permissively');return resources;},
  fs:new Proxy({}, {get:(_t,k)=>()=>{throw Error(`Forbidden filesystem effect: ${String(k)}`);}}),
  ipcMain:{handle:(name,fn)=>{assert.ok(!handlers.has(name));handlers.set(name,fn);},on:(name,fn)=>listeners.set(name,fn)},
  dialog:{showSaveDialog:async(_w,options)=>{effects.push(['chooser',plain(options)]);return chooserHook?await chooserHook():{canceled:false,filePath:'C:\\synthetic\\recovered.dxf'};}},
  __loadCore:async()=>{calls.core++;if(loadHook)await loadHook();return core;},
  __write:async(destination,text)=>{effects.push(['write',destination,text]);return writeHook?await writeHook(destination,text):destination;},
  __title:title=>effects.push(['title',title]),
 });
 const a=main.indexOf('let mainWindow = null;'),b=main.indexOf('function configureSecurity()',a);assert.ok(a>=0&&b>a);
 vm.runInContext(main.slice(a,b),context,{timeout:1000});
 vm.runInContext(`loadCore=__loadCore;atomicWrite=__write;mainWindow={isDestroyed:()=>false,setTitle:__title,webContents:{mainFrame:{url:INDEX_URL},send(){}}};drawingPath='C:\\\\synthetic\\\\synthetic-current.linecraft';importSaveName='synthetic-import.linecraft';developmentBinding='synthetic-development';registerIPC();`,context);
 const event=()=>vm.runInContext('({sender:mainWindow.webContents,senderFrame:mainWindow.webContents.mainFrame})',context);
 const materialize=value=>{context.__json=JSON.stringify(value);return vm.runInContext('JSON.parse(__json)',context);};
 const invoke=(name,...args)=>prerequisite(handlers.get(name),name)(event(),...args.map(x=>x===undefined?undefined:materialize(x)));
 return{context,handlers,listeners,effects,calls,event,materialize,invoke,
  state:()=>plain(vm.runInContext('({documentState,drawingPath,importSaveName,developmentBinding,rendererLoadEpoch,discardAuthorization})',context)),
  injectNative:text=>{context.__text=text;vm.runInContext('documentState={dirty:true,name:"synthetic-current",text:__text}',context);},
  setLoadHook:fn=>loadHook=fn,setChooserHook:fn=>chooserHook=fn,setWriteHook:fn=>writeHook=fn,
  newEpoch:()=>vm.runInContext('rendererLoadEpoch++',context),
  newFrame:()=>vm.runInContext('mainWindow.webContents.mainFrame={url:INDEX_URL}',context),
  sendState:value=>prerequisite(listeners.get('linecraft:document-state'),'document-state')(event(),materialize(value)),
  rawInvoke:(name,arg,ev=event())=>prerequisite(handlers.get(name),name)(ev,arg),
  adopt:async(text=ordinary(),expectedBinding=null)=>invoke('linecraft:document-adopt',{version:1,expectedBinding,text}),
 };
}
function binding(b){assert.deepEqual(Object.keys(b).sort(),['format','generation','token']);assert.equal(b.format,'LinecraftDocumentBinding/1');assert.ok(Number.isSafeInteger(b.generation)&&b.generation>0);assert.match(b.token,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);}
async function accepted(h,text=ordinary(),expected=null){const r=await h.adopt(text,expected);assert.equal(r?.ok,true,'PREREQUISITE: actual native acceptance');binding(r.binding);return plain(r.binding);}
function sameAssociation(a,b){for(const key of ['drawingPath','importSaveName','developmentBinding'])assert.deepEqual(a[key],b[key]);}
function noOutput(h){assert.equal(h.effects.some(x=>['chooser','write'].includes(x[0])),false);}

test('CONTROL actual main validator accepts ordinary native through actual core',async()=>{const h=mainHarness();await h.context.validateDrawing(ordinary());assert.equal(h.calls.core,1);assert.deepEqual(h.effects,[]);});
test('CONTROL actual main validator rejects unsupported ordinary format without effects',async()=>{const h=mainHarness();await assert.rejects(h.context.validateDrawing('{"format":"Linecraft/999"}'));assert.equal(h.calls.core,1);assert.deepEqual(h.effects,[]);});
test('CONTROL actual embedded-raster validator refuses before core loading',async()=>{const h=mainHarness(),n=JSON.parse(ordinary());n.imageResources=[{id:'raster-1',dataURL:'data:image/png;base64,NOT_IMAGE',width:1,height:1}];await assert.rejects(h.context.validateDrawing(JSON.stringify(n)),/Malformed inline raster/);assert.equal(h.calls.core,0);assert.deepEqual(h.effects,[]);});
test('CONTROL actual trusted boundary rejects foreign sender before ordinary Save',async()=>{const h=mainHarness(),before=h.state();const r=await h.rawInvoke('linecraft:save',ordinary(),{});assert.equal(r.ok,false);assert.deepEqual(h.state(),before);assert.deepEqual(h.effects,[]);assert.equal(h.calls.core,0);});
test('CONTROL ordinary document-state updates existing metadata',()=>{const h=mainHarness(),text=ordinary();h.sendState({dirty:true,name:'Ordinary',text});assert.deepEqual(h.state().documentState,{dirty:true,name:'Ordinary',text});});

test('ADOPT actual ordinary acceptance commits one binding and preserves file association',async()=>{const h=mainHarness(),before=h.state(),text=ordinary(),b=await accepted(h,text);const after=h.state();sameAssociation(after,before);assert.equal(after.documentState.text,text);assert.equal(after.documentState.dirty,true);assert.ok(b.generation>0);noOutput(h);});
test('ADOPT identical bytes rotate generation/token and stale binding cannot replace them',async()=>{const h=mainHarness(),text=ordinary(),b1=await accepted(h,text),b2=await accepted(h,text,b1);assert.ok(b2.generation>b1.generation);assert.notEqual(b2.token,b1.token);const before=h.state(),count=h.calls.core;denied(await h.adopt(text,b1),'DOCUMENT_GENERATION_STALE');assert.deepEqual(h.state(),before);assert.equal(h.calls.core,count);denied(await h.adopt(text,null),'DOCUMENT_GENERATION_STALE');assert.deepEqual(h.state(),before);noOutput(h);});
test('ADOPT exact request descriptors reject before core, UUID or state effects',async()=>{
 const h=mainHarness();prerequisite(h.handlers.get('linecraft:document-adopt'),'linecraft:document-adopt');h.context.__native=ordinary();h.context.__getters=0;
 const factories=[
  '({version:2,expectedBinding:null,text:__native})',
  '({version:1,expectedBinding:null,text:__native,owner:{frame:1,epoch:0}})',
  '({version:1,expectedBinding:null,text:__native,trusted:true})',
  '({version:1,expectedBinding:null,get text(){__getters++;return __native;}})',
  'Object.assign(Object.create({trusted:true}),{version:1,expectedBinding:null,text:__native})',
  'Object.defineProperty({version:1,expectedBinding:null},"text",{value:__native})',
  'Object.assign({version:1,expectedBinding:null,text:__native},{[Symbol("authority")]:1})',
  '({version:1,text:__native})',
  '({version:1,expectedBinding:{format:"LinecraftDocumentBinding/1",generation:9007199254740992,token:"12345678-1234-4123-8123-123456789abc"},text:__native})',
 ];
 for(const code of factories){const before=h.state(),counts={...h.calls};denied(await h.rawInvoke('linecraft:document-adopt',vm.runInContext(code,h.context)),'DOCUMENT_ADOPTION_INVALID');assert.deepEqual(h.state(),before);assert.deepEqual(h.calls,counts);assert.deepEqual(h.effects,[]);}
 assert.equal(h.context.__getters,0);
 await accepted(h); // Null authority was not silently consumed by any rejection.
});
test('ADOPT full native validation refuses malformed envelope and semantic projection atomically',async()=>{
 const h=mainHarness(),b=await accepted(h),before=h.state();
 const mutations=[n=>delete n.dxfCustody,n=>delete n.dxfMetadata,n=>n.dxfCustody.capture.pairs[0].start=9,n=>n.dxfCustody.inputVersion='AC1027',n=>n.dxfCustody.trusted=true,n=>n.entities[0].type='NOT_A_REAL_ENTITY',n=>n.entities[0].start.x='not-a-number'];
 // Establish real /3 support first, so unsupported format cannot masquerade as deep validation.
 const probe=core.createEditor(clone(literal));assert.equal(JSON.parse(probe.serialize()).format,'Linecraft/3');
 const uuids=h.calls.uuids;for(const mutate of mutations){const n=clone(literal);mutate(n);denied(await h.adopt(JSON.stringify(n),b),'DOCUMENT_ADOPTION_INVALID');assert.deepEqual(h.state(),before);assert.equal(h.calls.uuids,uuids);noOutput(h);}await accepted(h,ordinary(),b);
});
test('ADOPT accepted custody retains complete essential envelope and full-precision projection',async()=>{const h=mainHarness(),text=JSON.stringify(literal),b=await accepted(h,text);assert.deepEqual(JSON.parse(h.state().documentState.text),literal);assert.equal(h.state().documentState.text,text);assert.equal(typeof b.token,'string');noOutput(h);});
for(const change of ['epoch','frame'])test(`ADOPT actual ${change} changes during validator await reject before commit`,async()=>{
 const h=mainHarness(),b=await accepted(h),gate=latch(),before=h.state();h.setLoadHook(()=>gate.pause());const pending=h.adopt(ordinary(),b);await entered(gate,pending);if(change==='epoch')h.newEpoch();else h.newFrame();const afterReplacement=h.state();gate.release();denied(await pending,'DOCUMENT_GENERATION_STALE');assert.deepEqual(h.state(),afterReplacement);sameAssociation(h.state(),before);noOutput(h);
});
test('ADOPT concurrent same-expected requests have at most one successful CAS',async()=>{
 const h=mainHarness(),b=await accepted(h),gate=latch();let loads=0;h.setLoadHook(async()=>{if(++loads===1)await gate.pause();});const first=h.adopt(ordinary(),b);await entered(gate,first);const second=h.adopt(ordinary(),b);gate.release();const results=await Promise.all([first,second]);assert.equal(results.filter(x=>x.ok).length,1);const refusal=results.find(x=>!x.ok);assert.ok(refusal&&(refusal.busy===true||refusal.code==='DOCUMENT_GENERATION_STALE'));const winner=results.find(x=>x.ok);binding(winner.binding);assert.ok(winner.binding.generation>b.generation);assert.notEqual(winner.binding.token,b.token);noOutput(h);
});
test('ADOPT wrong frame cannot use a copied binding before validation',async()=>{const h=mainHarness(),b=await accepted(h),before=h.state(),count=h.calls.core;const arg=h.materialize({version:1,expectedBinding:b,text:ordinary()}),ev=h.event();ev.senderFrame={url:'file:///synthetic/index.html'};const r=await h.rawInvoke('linecraft:document-adopt',arg,ev);assert.equal(r.ok,false);assert.deepEqual(h.state(),before);assert.equal(h.calls.core,count);noOutput(h);});

test('METADATA accepted binding changes only dirty/name with exact native text',async()=>{const h=mainHarness(),text=JSON.stringify(literal),b=await accepted(h,text),before=h.state();h.sendState({dirty:false,name:'Preserved',text,binding:b});assert.deepEqual(h.state().documentState,{dirty:false,name:'Preserved',text});sameAssociation(h.state(),before);});
test('METADATA unchanged custody capsule cannot authorize changed semantic fields',async()=>{
 const h=mainHarness(),text=JSON.stringify(literal),b=await accepted(h,text),before=h.state();
 for(const change of [n=>n.entities[0].end.x=20,n=>n.dxfMetadata.inputVersion='AC1027',n=>n.viewport={scale:2,offset:{x:0,y:0}},n=>n.settings={gridSpacing:99},n=>n.imageResources=[{id:'forged'}],n=>n.camera3d={distance:77},n=>delete n.dxfCustody]){const n=clone(literal);change(n);h.sendState({dirty:false,name:'Forged',text:JSON.stringify(n),binding:b});assert.deepEqual(h.state(),before);}
 h.sendState({dirty:false,name:'Unbound',text,binding:null});assert.deepEqual(h.state(),before);
 // Reuse proves the previously issued binding still owns the accepted authority.
 const next=await accepted(h,text,b);assert.ok(next.generation>b.generation);
});
test('BOUNDARY unbound metadata cannot establish essential custody authority',()=>{const h=mainHarness(),before=h.state();h.sendState({dirty:true,name:'Forged',text:JSON.stringify(literal),binding:B});assert.deepEqual(h.state(),before);assert.deepEqual(h.effects,[]);});
test('BOUNDARY injected custody metadata cannot replace its projection under unchanged capsule',()=>{const h=mainHarness();h.injectNative(JSON.stringify(literal));const before=h.state(),n=clone(literal);n.entities[0].end.x=20;h.sendState({dirty:false,name:'Forged',text:JSON.stringify(n),binding:B});assert.deepEqual(h.state(),before);assert.deepEqual(h.effects,[]);});

test('ordinary accepted text cannot be replaced by metadata, even with the correct binding',async()=>{
 const h=mainHarness(),text=ordinary(),b=await accepted(h,text),before=h.state();
 for(const change of [{dirty:false,name:'Changed',text:text+' ',binding:b},{dirty:false,name:'Changed',text,binding:null},{dirty:false,name:'Changed',text}]){h.sendState(change);assert.deepEqual(h.state(),before);}
 h.sendState({dirty:false,name:'Acknowledged',text,binding:b});assert.deepEqual(h.state().documentState,{dirty:false,name:'Acknowledged',text});
});

test('returned binding is detached from private authority',async()=>{
 const h=mainHarness(),r=await h.adopt(),rightful=clone(r.binding);r.binding.generation++;r.binding.token='00000000-0000-4000-8000-000000000000';
 denied(await h.adopt(ordinary(),r.binding),'DOCUMENT_GENERATION_STALE');assert.equal((await h.adopt(ordinary(),rightful)).ok,true);
});

test('trust URL change during real validator await prevents publication',async()=>{
 const h=mainHarness(),gate=latch(),before=h.state();h.setLoadHook(()=>gate.pause());const pending=h.adopt();await entered(gate,pending);
 vm.runInContext('mainWindow.webContents.mainFrame.url="file:///foreign.html"',h.context);gate.release();denied(await pending,'DOCUMENT_GENERATION_STALE');assert.deepEqual(h.state(),before);assert.deepEqual(h.effects,[]);
});

test('ordinary metadata edit and restore during validation still invalidates pending adoption',async()=>{
 const h=mainHarness(),text=ordinary(),gate=latch();h.sendState({dirty:false,name:'Ordinary',text});h.effects.length=0;h.setLoadHook(()=>gate.pause());const pending=h.adopt();await entered(gate,pending);
 h.sendState({dirty:true,name:'Changed',text:text+' '});h.sendState({dirty:false,name:'Ordinary',text});const before=h.state();gate.release();denied(await pending,'DOCUMENT_GENERATION_STALE');assert.deepEqual(h.state(),before);noOutput(h);
});

for(const native of [false,true])test('accepted authority blocks every legacy effect route custody='+native,async()=>{
 const h=mainHarness();await accepted(h,native?JSON.stringify(literal):ordinary());h.effects.length=0;const before=h.state(),loads=h.calls.core;
 for(const route of ['linecraft:open','linecraft:open-request','linecraft:save','linecraft:reset-path','linecraft:plot-pdf','linecraft:publish-pdf','linecraft:structural-export','linecraft:structural-import','linecraft:structural-request-load','linecraft:image-resource-choose','linecraft:clipboard-write','linecraft:clipboard-read','linecraft:text-edit']){
  denied(await h.invoke(route,{action:'cancel',id:'synthetic'}),'DOCUMENT_BINDING_REQUIRED');assert.deepEqual(h.state(),before);assert.deepEqual(h.effects,[]);assert.equal(h.calls.core,loads);
 }
 denied(await h.invoke('linecraft:export-dxf','0\nEOF\n'),native?'DXF_CUSTODY_READ_ONLY':'DOCUMENT_BINDING_REQUIRED');assert.equal(await h.invoke('linecraft:confirm-discard','Ordinary'),'cancel');h.listeners.get('linecraft:allow-close')(h.event());assert.deepEqual(h.state(),before);assert.deepEqual(h.effects,[]);
});

test('adoption lease blocks clipboard and immediate effects during validation',async()=>{
 const h=mainHarness(),gate=latch();h.setLoadHook(()=>gate.pause());const pending=h.adopt();await entered(gate,pending);const before=h.state(),loads=h.calls.core;
 for(const route of ['linecraft:clipboard-write','linecraft:clipboard-read','linecraft:open-request','linecraft:text-edit'])denied(await h.invoke(route,{action:'cancel'}),'DOCUMENT_BINDING_REQUIRED');
 assert.equal(await h.invoke('linecraft:confirm-discard','Ordinary'),'cancel');h.listeners.get('linecraft:allow-close')(h.event());assert.deepEqual(h.state(),before);assert.deepEqual(h.effects,[]);assert.equal(h.calls.core,loads);gate.release();assert.equal((await pending).ok,true);
});

test('real legacy Save excludes adoption throughout its validation',async()=>{
 const h=mainHarness(),gate=latch();h.setLoadHook(()=>gate.pause());h.setChooserHook(async()=>({canceled:true}));const pending=h.invoke('linecraft:save',ordinary(),true);await entered(gate,pending);const before=h.state(),loads=h.calls.core;
 const r=await h.adopt();denied(r,'DOCUMENT_ADOPTION_BUSY');assert.equal(r.busy,true);assert.deepEqual(h.state(),before);assert.equal(h.calls.core,loads);gate.release();assert.equal((await pending).canceled,true);h.setLoadHook(null);assert.equal((await h.adopt()).ok,true);
});

test('real clipboard operation excludes adoption and releases its lease',async()=>{
 const h=mainHarness(),gate=latch(),pending=h.context.clipboardOperation(()=>gate.pause(),'Clipboard unavailable.');await entered(gate,pending);const before=h.state();denied(await h.adopt(),'DOCUMENT_ADOPTION_BUSY');assert.deepEqual(h.state(),before);gate.release();await pending;assert.equal((await h.adopt()).ok,true);
});

test('reload cannot reset accepted authority to null or authorize old binding metadata',async()=>{
 const h=mainHarness(),text=ordinary(),b=await accepted(h,text);h.newEpoch();h.effects.length=0;const before=h.state(),loads=h.calls.core;
 denied(await h.adopt(text,null),'DOCUMENT_GENERATION_STALE');denied(await h.adopt(text,b),'DOCUMENT_GENERATION_STALE');h.sendState({dirty:false,name:'Reloaded',text,binding:b});denied(await h.invoke('linecraft:reset-path'),'DOCUMENT_BINDING_REQUIRED');assert.deepEqual(h.state(),before);assert.deepEqual(h.effects,[]);assert.equal(h.calls.core,loads);
});

test('generation exhaustion preserves authority and rejects without validation or UUID allocation',async()=>{
 const h=mainHarness(),b=await accepted(h),before=h.state(),counts={...h.calls};vm.runInContext('acceptedDocumentGeneration=Number.MAX_SAFE_INTEGER',h.context);denied(await h.adopt(ordinary(),b),'DOCUMENT_ADOPTION_INVALID');assert.deepEqual(h.state(),before);assert.deepEqual(h.calls,counts);
});

test('metadata descriptors do not invoke getters or replace accepted authority',async()=>{
 const h=mainHarness(),text=ordinary(),b=await accepted(h,text);h.context.__text=text;h.context.__binding=h.materialize(b);h.context.__calls=0;const before=h.state();h.effects.length=0;
 for(const expr of ['({dirty:false,name:"Forged",get text(){__calls++;return __text;},binding:__binding})','Object.assign(Object.create({trusted:true}),{dirty:false,name:"Forged",text:__text,binding:__binding})','Object.defineProperty({dirty:false,name:"Forged",text:__text},"binding",{value:__binding})'])h.listeners.get('linecraft:document-state')(h.event(),vm.runInContext(expr,h.context));
 assert.equal(h.context.__calls,0);assert.deepEqual(h.state(),before);assert.deepEqual(h.effects,[]);
});

test('unexpected staging failure is static and leaves both authority and leases usable',async()=>{
 const h=mainHarness(),b=await accepted(h),before=h.state(),uuid=h.context.randomUUID;h.context.randomUUID=()=>{throw Error('PRIVATE synthetic-current opaque');};
 denied(await h.adopt(ordinary(),b),'DOCUMENT_ADOPTION_INVALID');assert.deepEqual(h.state(),before);h.context.randomUUID=uuid;assert.equal((await h.adopt(ordinary(),b)).ok,true);
});

test('title display failure cannot report an accepted document as refused',async()=>{
 const h=mainHarness(),text=ordinary();h.context.__title=()=>{throw Error('PRIVATE');};vm.runInContext('mainWindow.setTitle=__title',h.context);const b=await accepted(h,text);assert.equal(h.state().documentState.text,text);assert.equal((await h.adopt(text,b)).ok,true);
});


test('unbound historical recovery metadata remains inert ordinary metadata',()=>{
 const both=mainHarness(),text=ordinary();both.sendState({dirty:true,name:'Legacy',text,developmentRecovery:{version:1,binding:B},developmentBinding:B});assert.equal(vm.runInContext('acceptedDocument',both.context),null);assert.equal(both.state().developmentBinding,'synthetic-development');
 for(const key of ['developmentRecovery','developmentBinding']){
  const h=mainHarness();h.sendState({dirty:true,name:'Ordinary',text,[key]:{notAuthority:'ignored'}});assert.deepEqual(h.state().documentState,{dirty:true,name:'Ordinary',text});const before=h.state();h.context.__text=text;h.context.__key=key;h.context.__calls=0;
  for(const expr of ['Object.defineProperty({dirty:false,name:"Getter",text:__text},__key,{enumerable:true,get(){__calls++;return null;}})','Object.defineProperty({dirty:false,name:"Hidden",text:__text},__key,{value:null})','({dirty:false,name:"Symbol",text:__text,[Symbol("unknown")]:null})'])h.listeners.get('linecraft:document-state')(h.event(),vm.runInContext(expr,h.context));
  assert.equal(h.context.__calls,0);assert.deepEqual(h.state(),before);assert.equal(vm.runInContext('acceptedDocument',h.context),null);
 }
});
