import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {prepared,released,refused,observer} from './fixtures/editor-preparation/assertions.mjs';
const root=process.env.LINECRAFT_CUSTODY_SOURCE_ROOT||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const core=await import(pathToFileURL(path.join(root,'core.mjs')).href);
const ordinary=JSON.parse(fs.readFileSync(new URL('./fixtures/editor-preparation/ordinary.json',import.meta.url),'utf8'));
const clone=structuredClone,pretty=x=>JSON.stringify(x,null,2),compact=JSON.stringify,ok=r=>assert.equal(r.ok,true);
function api(c=core){for(const k of ['prepareEditorDocumentReplacement','releaseEditorDocumentReplacement'])assert.equal(typeof c[k],'function','PREREQUISITE: core.'+k);return{prepare:c.prepareEditorDocumentReplacement,release:c.releaseEditorDocumentReplacement};}
const make=(options,c=core)=>c.createEditor(clone(ordinary),options);
function again(a,e){const p=prepared(a.prepare(e,clone(ordinary)));released(a.release(e,p.reservation));}
function line(e){ok(e.execute('LINE'));ok(e.submitPoint({x:20,y:0}));ok(e.submitPoint({x:21,y:0}));ok(e.execute(''));return e.state.entities.at(-1).id;}

test('CHILD one private slot, independent owners, release once, older token cannot consume new slot',()=>{
 const a=api(),e=make(),other=make(),p=prepared(a.prepare(e,clone(ordinary))),q=prepared(a.prepare(other,clone(ordinary)));
 refused(a.prepare(e,clone(ordinary)),'DXF_CUSTODY_BUSY');assert.notEqual(p.reservation,q.reservation);
 released(a.release(e,p.reservation));refused(a.release(e,p.reservation),'DXF_CUSTODY_INVALID');
 const r=prepared(a.prepare(e,clone(ordinary)));refused(a.release(e,p.reservation),'DXF_CUSTODY_INVALID');refused(a.prepare(e,clone(ordinary)),'DXF_CUSTODY_BUSY');
 released(a.release(e,r.reservation));released(a.release(other,q.reservation));
});
test('CHILD forged cloned inherited proxy and wrong-owner tickets never inspected or consumed',()=>{
 const a=api(),e=make(),other=make(),p=prepared(a.prepare(e,clone(ordinary)));let calls=0;
 const hostile=new Proxy({},Object.fromEntries(['get','getPrototypeOf','ownKeys','getOwnPropertyDescriptor'].map(k=>[k,()=>{calls++;throw Error('PRIVATE');}])));
 for(const token of [null,{},clone(p.reservation),Object.create(p.reservation),hostile])refused(a.release(e,token),'DXF_CUSTODY_INVALID');
 refused(a.release(other,p.reservation),'DXF_CUSTODY_INVALID');assert.equal(calls,0);released(a.release(e,p.reservation));
});
test('CHILD editor identity refuses fake proxy and null before candidate observation',()=>{
 const a=api(),e=make();let calls=0;const candidate=Object.defineProperty({},'format',{enumerable:true,get(){calls++;throw Error('PRIVATE');}});
 const fake=new Proxy(e,{get(){calls++;throw Error('PRIVATE');},getPrototypeOf(){calls++;throw Error('PRIVATE');},ownKeys(){calls++;throw Error('PRIVATE');}});
 for(const owner of [null,{},Object.create(e),fake])refused(a.prepare(owner,candidate),'DXF_CUSTODY_INVALID');assert.equal(calls,0);again(a,e);
});
const hostileCases={
 'root getter':(n,b)=>Object.defineProperty(n,'format',{enumerable:true,get(){b.calls++;throw Error('PRIVATE');}}),
 'nested getter':(n,b)=>Object.defineProperty(n.entities[0].start,'x',{enumerable:true,get(){b.calls++;throw Error('PRIVATE');}}),
 'nested toJSON':(n,b)=>{n.entities[0].toJSON=()=>{b.calls++;throw Error('PRIVATE');};},
 'hidden':n=>Object.defineProperty(n,'secret',{value:'PRIVATE'}),
 'symbol':n=>{n[Symbol('PRIVATE')]=true;},
 'inherited authority':n=>Object.setPrototypeOf(n,{dxfCustody:{}}),
 'array hole':n=>{delete n.entities[0];},
 'array extra':n=>{n.entities.extra=true;},
 'cycle':n=>{n.entities[0].start.loop=n;},
 'undefined':n=>{n.entities[0].start.z=undefined;},
 'nonfinite':n=>{n.entities[0].start.x=Infinity;},
 'custody':n=>{n.dxfCustody={};},
 'format3':n=>{n.format='Linecraft/3';},
 'transient':n=>{n.architectureDerived={};}
 ,'generic function':n=>{n.entities[0].start.extra=()=>{};}
 ,'generic symbol':n=>{n.entities[0].start.extra=Symbol('PRIVATE');}
 ,'generic bigint':n=>{n.entities[0].start.extra=1n;}
 ,'nested hidden':n=>Object.defineProperty(n.entities[0].start,'extra',{value:true})
 ,'nested symbol':n=>{n.entities[0].start[Symbol('PRIVATE')]=true;}
};
for(const [name,mutate]of Object.entries(hostileCases))test('CHILD invalid candidate '+name+' is callback-free and releases admission',()=>{
 const a=api(),e=make(),n=clone(ordinary),b={calls:0};mutate(n,b);const scan=observer(),before=scan(e,e.state);
 refused(a.prepare(e,n),'DXF_CUSTODY_INVALID');assert.equal(b.calls,0);assert.deepEqual(scan(e,e.state),before);again(a,e);
});
test('CHILD replaced public serializers ignored and colliding future entity ID does not allocate',()=>{
 const a=api(),e=make(),control=make(),n=clone(ordinary);n.entities[0].id='e2';let calls=0;
 e.serialize=()=>{calls++;throw Error('PRIVATE');};e.getModelView=()=>{calls++;throw Error('PRIVATE');};
 const scan=observer(),before=scan(e,e.state),p=prepared(a.prepare(e,n));assert.equal(p.text,pretty(n));released(a.release(e,p.reservation));
 assert.equal(calls,0);assert.deepEqual(scan(e,e.state),before);assert.equal(line(e),line(control));
});
test('CHILD pending ticket does not disable edits imports Undo Redo or release after hostile state',()=>{
 const a=api(),e=make(),p=prepared(a.prepare(e,clone(ordinary)));line(e);ok(e.importJSON(clone(ordinary)));ok(e.undo());ok(e.redo());
 refused(a.prepare(e,clone(ordinary)),'DXF_CUSTODY_BUSY');let calls=0;Object.defineProperty(e,'state',{get(){calls++;throw Error('PRIVATE');}});
 released(a.release(e,p.reservation));assert.equal(calls,0);
});
test('CONTROL partial ordinary input preserves explicit camera and pins omitted camera defaults',()=>{
 const n={entities:clone(ordinary.entities),dxfMetadata:clone(ordinary.dxfMetadata),camera3d:clone(ordinary.camera3d)};assert.equal(core.createEditor(clone(n)).serialize(),pretty(ordinary));
 delete n.camera3d;const expected=clone(ordinary);Object.assign(expected.camera3d,{yaw:45,pitch:35.264389682754654,mode:'iso',renderMode:'shaded'});assert.equal(core.createEditor(n).serialize(),pretty(expected));
});
test('CHILD partial object and JSON input normalize to pinned ordinary text and detach input',()=>{
 const a=api(),e=make(),n={entities:clone(ordinary.entities),dxfMetadata:clone(ordinary.dxfMetadata),camera3d:clone(ordinary.camera3d)},p=prepared(a.prepare(e,n));assert.equal(p.text,pretty(ordinary));n.entities[0].end.x=999;assert.equal(p.text,pretty(ordinary));released(a.release(e,p.reservation));
 const q=prepared(a.prepare(e,JSON.stringify(ordinary)));assert.equal(q.text,pretty(ordinary));released(a.release(e,q.reservation));
});
const architecture={schemaVersion:6,modelUnits:'in',revision:0,buildingFrame:{origin:{x:0,y:0,z:0},rotationDegrees:0},levels:[{id:'level-1',name:'Ground floor',floorElevation:0,defaultBearingElevation:96,defaultCeilingElevation:96}],wallNodes:[],walls:[],openings:[],rooms:[],roofGroups:[],assemblies:[],constraints:[],acceptedAlternativeId:null,costAssumptions:{prefabricatedTrussDesignSurcharge:0,manufacturingComplexitySurcharge:0}};
function architectural(){const n=clone(ordinary);n.format='Linecraft/2';n.settings.units='in';n.architecture=clone(architecture);return n;}
test('CONTROL independently specified empty architecture literal normalizes exactly',()=>{const n=architectural();assert.equal(core.createEditor(clone(n)).serialize(),pretty(n));});
test('CHILD ordinary architecture /2 object and JSON preparation preserve complete source',()=>{
 const a=api(),e=make(),n=architectural();for(const input of [n,pretty(n)]){const p=prepared(a.prepare(e,input));assert.equal(p.text,pretty(n));released(a.release(e,p.reservation));}
 const v1=clone(n);v1.format='Linecraft/1';const p=prepared(a.prepare(e,v1));assert.equal(p.text,pretty(n));released(a.release(e,p.reservation));
 for(const mutate of [n=>delete n.architecture,n=>{n.architecture=null;},n=>{n.architecture.schemaVersion=99;},n=>{n.architecture.modelUnits='ft';}]){const bad=architectural();mutate(bad);refused(a.prepare(e,bad),'DXF_CUSTODY_INVALID');}again(a,e);
});
test('CONTROL Unicode expected UTF8 native and UTF16 transition arithmetic',()=>{const n=clone(ordinary);n.entities[0].id='\u00e9\ud83d\ude42';assert.equal(Buffer.byteLength(pretty(n)),2646);assert.equal(compact(n).length,1734);assert.equal(2*(compact(ordinary).length+compact(n).length),6934);});
for(const [key,bound,code]of [['maxNativeBytes',2646,'DXF_CUSTODY_NATIVE_LIMIT'],['maxHistoryBytes',6934,'DXF_CUSTODY_HISTORY_LIMIT']])for(const offset of [0,-1])test('CHILD Unicode independent '+key+' boundary '+offset,()=>{
 const a=api(),e=make({custodyLimits:{[key]:bound+offset}}),n=clone(ordinary);n.entities[0].id='\u00e9\ud83d\ude42';
 if(offset===0){const p=prepared(a.prepare(e,n));assert.equal(p.text,pretty(n));released(a.release(e,p.reservation));}else refused(a.prepare(e,n),code);
});
test('CHILD options defaults and tightening values captured without changing ordinary operations',()=>{
 const a=api();for(const options of [undefined,{},Object.create(null),{custodyLimits:{}}])again(a,make(options));
 const limits={maxNativeBytes:1,maxHistoryBytes:1,maxHistoryEntries:1},e=make({custodyLimits:limits});limits.maxNativeBytes=26214400;
 ok(e.importJSON(clone(ordinary)));refused(a.prepare(e,clone(ordinary)),'DXF_CUSTODY_NATIVE_LIMIT');
});
test('CHILD hostile or invalid options reject with static own data code and no hooks',()=>{
 api();let calls=0;const getter=Object.defineProperty({},'custodyLimits',{enumerable:true,get(){calls++;throw Error('PRIVATE');}});
 const hidden=Object.defineProperty({},'custodyLimits',{value:{}}),symbol={[Symbol('PRIVATE')]:1};
 const options=[null,[],1,{other:1},{custodyLimits:undefined},getter,hidden,symbol,Object.create({custodyLimits:{}})];
 for(const value of [null,[],1,{x:1},{maxNativeBytes:undefined},{maxNativeBytes:0},{maxNativeBytes:-1},{maxNativeBytes:1.5},{maxNativeBytes:'1'},{maxNativeBytes:NaN},{maxNativeBytes:Infinity},{maxNativeBytes:26214401},{maxHistoryBytes:67108865},{maxHistoryEntries:301},Object.defineProperty({},'maxNativeBytes',{enumerable:true,get(){calls++;throw Error('PRIVATE');}}),Object.defineProperty({},'maxNativeBytes',{value:1}),{[Symbol('PRIVATE')]:1}])options.push({custodyLimits:value});
 for(const value of options)assert.throws(()=>make(value),error=>error.name==='DXFCustodyError'&&Object.getOwnPropertyDescriptor(error,'code')?.value==='DXF_CUSTODY_LIMITS'&&typeof error.message==='string'&&error.message.length<180&&!error.message.includes('PRIVATE'));
 assert.equal(calls,0);
});
async function reduced(){const text=fs.readFileSync(path.join(root,'core.mjs'),'utf8').replaceAll('Number.MAX_SAFE_INTEGER','3').replace(/(from\s*['"])(\.\.?\/[^'"]+)(['"])/g,(_m,a,b,c)=>a+pathToFileURL(path.resolve(root,b)).href+c);return import('data:text/javascript;base64,'+Buffer.from(text).toString('base64'));}
test('CHILD reduced-cap actual core preparation does not reserve or increment generation and release survives cap',async()=>{
 const c=await reduced(),a=api(c),e=make(undefined,c);ok(e.importJSON(clone(ordinary)));ok(e.importJSON(clone(ordinary)));assert.equal(c.getEditorDocumentGeneration(e),2);
 const p=prepared(a.prepare(e,clone(ordinary)));assert.equal(c.getEditorDocumentGeneration(e),2);ok(e.importJSON(clone(ordinary)));assert.equal(c.getEditorDocumentGeneration(e),3);released(a.release(e,p.reservation));
 let calls=0;const n=Object.defineProperty({},'format',{enumerable:true,get(){calls++;throw Error('PRIVATE');}});refused(a.prepare(e,n),'DOCUMENT_GENERATION_EXHAUSTED');assert.equal(calls,0);
});
test('CHILD in-flight ordinary import refuses preparation before candidate hooks',()=>{
 const a=api(),e=make();let calls=0,seen=0;const hostile=Object.defineProperty({},'format',{enumerable:true,get(){calls++;throw Error('PRIVATE');}}),n=clone(ordinary);
 Object.defineProperty(n,'format',{enumerable:true,get(){seen++;refused(a.prepare(e,hostile),'DXF_CUSTODY_BUSY');return'Linecraft/1';}});ok(e.importJSON(n));assert.ok(seen>0);assert.equal(calls,0);again(a,e);
});
test('CHILD active public command refuses before candidate hooks',()=>{
 const a=api(),e=make();ok(e.execute('LINE'));let calls=0;const n=Object.defineProperty({},'format',{enumerable:true,get(){calls++;throw Error('PRIVATE');}});
 refused(a.prepare(e,n),'DXF_CUSTODY_BUSY');assert.equal(calls,0);ok(e.cancel());again(a,e);
});
test('CHILD in-flight existing snapshot callback refuses before candidate hooks',()=>{
 const a=api(),e=make();let entered=0,calls=0;const n=Object.defineProperty({},'format',{enumerable:true,get(){calls++;throw Error('PRIVATE');}});
 Object.defineProperty(e.state.settings,'toJSON',{configurable:true,value(){entered++;refused(a.prepare(e,n),'DXF_CUSTODY_BUSY');return {...this};}});
 ok(e.importJSON(clone(ordinary)));assert.ok(entered>0);assert.equal(calls,0);again(a,e);
});
for(const operation of ['importJSON','undo','redo'])test('CHILD in-flight '+operation+' result callback refuses before candidate hooks',()=>{
 const a=api(),e=make();if(operation!=='importJSON')line(e);if(operation==='redo')ok(e.undo());let entered=0,calls=0;
 const n=Object.defineProperty({},'format',{enumerable:true,get(){calls++;throw Error('PRIVATE');}}),d=Object.getOwnPropertyDescriptor(e.state,'message');let current=d.value;
 Object.defineProperty(e.state,'message',{enumerable:true,configurable:true,get(){return current;},set(value){current=value;entered++;refused(a.prepare(e,n),'DXF_CUSTODY_BUSY');}});
 try{ok(operation==='importJSON'?e.importJSON(clone(ordinary)):e[operation]());assert.ok(entered>0);assert.equal(calls,0);}finally{Object.defineProperty(e.state,'message',{...d,value:current});}again(a,e);
});
test('CHILD proxy reentry is BUSY and failed outer descriptor inspection clears admission',()=>{
 const a=api(),e=make();let nested=0,response;const n=new Proxy(clone(ordinary),{ownKeys(){nested++;response=a.prepare(e,clone(ordinary));throw Error('PRIVATE');}});
 refused(a.prepare(e,n),'DXF_CUSTODY_INVALID');assert.equal(nested,1);refused(response,'DXF_CUSTODY_BUSY');again(a,e);
});
for(const depth of [128,129])test('CHILD container depth root0 boundary '+depth,()=>{
 const a=api(),e=make(),n=clone(ordinary);let node=n.entities[0].start;
 for(let d=4;d<=depth;d++){node.extra={};node=node.extra;}
 if(depth===128){const p=prepared(a.prepare(e,n));assert.equal(p.text,pretty(ordinary));released(a.release(e,p.reservation));}else refused(a.prepare(e,n),'DXF_CUSTODY_INVALID');
});
test('CHILD noncyclic repeated aliases detach and over-budget sparse arrays refuse',()=>{
 const a=api(),e=make(),n=clone(ordinary);n.entities[0].start.extra=n.entities[0].end;
 const p=prepared(a.prepare(e,n));assert.equal(p.text,pretty(ordinary));released(a.release(e,p.reservation));
 n.entities[0].start.extra=new Array(2000001);refused(a.prepare(e,n),'DXF_CUSTODY_INVALID');again(a,e);
});
test('CONTROL descriptor budget counts every native key and repeated alias occurrence',()=>{
 const count=n=>n&&typeof n==='object'?Object.keys(n).length+Object.values(n).reduce((s,v)=>s+count(v),0):0;
 assert.equal(count(ordinary),122);const alias={x:0};assert.equal(count([alias,alias]),4);
 assert.equal(122+1+999938*2+1,2000000);
});
for(const over of [0,1])test('CHILD dense repeated-alias property budget exact2M plus'+over,()=>{
 const a=api(),e=make(),n=clone(ordinary),alias={x:0};n.entities[0].start.extra=Array(999938).fill(alias);n.entities[0].start.extra.push(0);if(over)n.entities[0].start.extra.push(0);
 if(over===0){const p=prepared(a.prepare(e,n));assert.equal(p.text,pretty(ordinary));released(a.release(e,p.reservation));}else refused(a.prepare(e,n),'DXF_CUSTODY_INVALID');
});
