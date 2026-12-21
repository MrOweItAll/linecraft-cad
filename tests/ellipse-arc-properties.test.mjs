import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createEditor} from '../core.mjs';
import {createScriptingAPI} from '../linecraft-scripting.mjs';
import {importDXF} from '../dwg-import.mjs';

const arc=(id='arc')=>({id,type:'ELLIPSE',layer:'0',center:{x:60,y:80},major:{x:20,y:10},ratio:.4,startParam:.3,sweepParam:1.2});
const fixture=()=>createEditor({entities:[arc(),{...arc('full'),startParam:undefined,sweepParam:undefined},{id:'line',type:'LINE',layer:'0',start:{x:1,y:2},end:{x:3,y:4}}]});
const step=(patch={startParam:5.5,sweepParam:1.5},id='arc')=>({op:'advancedProperties',id,patch});
const revision=(steps=[step()])=>({label:'Edit analytic arc parameters',steps});
const ok=r=>assert.equal(r.ok,true,r.message||r.error);
test('existing analytic arc parameters can be edited with identity, peer and grouped history retained',()=>{
 const e=fixture(),before=e.serialize(),original=structuredClone(e.state.entities);
 ok(e.setAdvancedProperties('arc',{startParam:5.5,sweepParam:1.5}));
 assert.deepEqual(e.state.entities[0],{...original[0],startParam:5.5,sweepParam:1.5});
 assert.deepEqual(e.state.entities.slice(1),original.slice(1));const after=e.serialize();
 ok(e.undo());assert.equal(e.serialize(),before);ok(e.redo());assert.equal(e.serialize(),after);
});
test('typed staged preview, apply, no-op and atomic rollback reuse ordinary Undo',()=>{
 const e=fixture(),before=e.serialize(),r=revision([step(),{op:'properties',ids:['arc'],patch:{color:'#336699'}}]);
 ok(e.applyRevision({...r,dryRun:true}));assert.equal(e.serialize(),before);assert.equal(e.canUndo,false);
 ok(e.applyRevision(r));const after=e.serialize();assert.equal(e.state.entities[0].color,'#336699');
 const noop=e.applyRevision(r);ok(noop);assert.equal(noop.changed,false);
 ok(e.undo());assert.equal(e.serialize(),before);assert.equal(e.canUndo,false);ok(e.redo());assert.equal(e.serialize(),after);
 const bad=e.applyRevision(revision([step({ratio:.8}),step({ratio:.6},'missing')]));assert.equal(bad.ok,false);assert.equal(e.serialize(),after);
});
test('parameter changes survive native and analytic DXF round trips across zero',()=>{
 const e=fixture();ok(e.applyRevision(revision()));const native=createEditor(JSON.parse(e.serialize()));
 assert.deepEqual(native.state.entities,e.state.entities);
 const dxf=e.exportDXF(),result=importDXF(dxf);assert.ok(result.text);const imported=createEditor(JSON.parse(result.text)).state.entities.find(x=>x.type==='ELLIPSE'&&x.sweepParam!==undefined);
 assert.ok(Math.abs(imported.startParam-5.5)<1e-12);assert.ok(Math.abs(imported.sweepParam-1.5)<1e-12);
});
test('paper parameters require active ownership and preserve model and sheet identity',()=>{
 const model=arc(),paper={...arc('paper'),layoutId:'sheet'};
 const e=createEditor({entities:[model],layouts:[{id:'sheet',name:'Sheet',entities:[(({layoutId,...v})=>v)(paper)],viewports:[]}]});
 assert.equal(e.setAdvancedProperties('paper',{sweepParam:2}).ok,false);
 const before=e.state.entities.find(x=>x.id==='arc');ok(e.applyRevision(revision([{op:'space',space:'paper',layoutId:'sheet'},step({sweepParam:2},'paper')])));
 assert.deepEqual(e.state.entities.find(x=>x.id==='arc'),before);assert.equal(e.getPaperEntities('sheet')[0].layoutId,'sheet');assert.equal(e.getPaperEntities('sheet')[0].sweepParam,2);assert.equal(e.state.activeSpace,'model');
});
test('full ellipses retain base edits and reject implicit conversion; non-ellipses stay outside typed surface',()=>{
 const e=fixture();ok(e.setAdvancedProperties('full',{ratio:.6}));const before=e.serialize();
 for(const patch of [{startParam:0},{sweepParam:2},{startParam:0,sweepParam:2}])assert.equal(e.setAdvancedProperties('full',patch).ok,false);
 assert.equal(e.applyRevision(revision([step({center:{x:2,y:4}},'line')])).ok,false);assert.equal(e.serialize(),before);
});
for(const [name,patch] of Object.entries({zeroSweep:{sweepParam:0},fullSweep:{sweepParam:2*Math.PI},negative:{startParam:-1},fullStart:{startParam:2*Math.PI},nan:{startParam:NaN},infinite:{sweepParam:Infinity},string:{ratio:'.5'},nil:{startParam:null},missing:{startParam:undefined},zeroAxis:{major:{x:0,y:0}},z:{center:{x:0,y:0,z:1}},extraPoint:{major:{x:1,y:2,extra:0}},unknown:{layoutId:'other'},emptyTyped:{}}))test(`invalid ${name} refuses without content or history`,()=>{
 const e=fixture(),before=e.serialize();if(name!=='emptyTyped')assert.equal(e.setAdvancedProperties('arc',patch).ok,false);
 assert.equal(e.applyRevision(revision([step(patch)])).ok,false);assert.equal(e.serialize(),before);assert.equal(e.canUndo,false);
});
test('locked, hidden and busy geometry remain refused',()=>{
 for(const patch of [{locked:true},{visible:false},{modelVisible:false}]){const e=fixture();ok(e.updateLayer('0',patch));const before=e.serialize();assert.equal(e.applyRevision(revision()).ok,false);assert.equal(e.setAdvancedProperties('arc',{sweepParam:2}).ok,false);assert.equal(e.serialize(),before);}
 const e=fixture();ok(e.execute('LINE'));assert.equal(e.applyRevision(revision()).ok,false);assert.equal(e.setAdvancedProperties('arc',{sweepParam:2}).ok,false);
});
test('direct setter and revision envelopes reject accessors without calling them',()=>{
 const e=fixture(),before=e.serialize();let calls=0;const getter=()=>{calls++;return .5;};
 for(const patch of [Object.defineProperty({},'ratio',{enumerable:true,get:getter}),{center:Object.defineProperty({y:1},'x',{enumerable:true,get:getter})},Object.create({ratio:.5}),{ratio:.5,[Symbol('x')]:0},Object.defineProperty({ratio:.5},'hidden',{value:0}),{ratio:.5,toJSON:getter}])assert.equal(e.setAdvancedProperties('arc',patch).ok,false);
 for(const key of ['label','steps','dryRun']){const r=revision();Object.defineProperty(r,key,{enumerable:true,get:getter});assert.equal(e.applyRevision(r).ok,false);}
 assert.equal(calls,0);assert.equal(e.serialize(),before);assert.equal(e.canUndo,false);
});
test('typed API advertises radians, previews, deduplicates, rejects stale/busy and groups edits',async()=>{
 const e=fixture();let busy=false,changes=0;const api=createScriptingAPI({getEditor:()=>e,crypto:webcrypto,canEdit:()=>!busy,onChange:()=>changes++});
 const described=await api.request({version:1,method:'describe'});ok(described);assert.ok(described.capabilities.operations.includes('advancedProperties'));assert.equal(described.capabilities.advancedPropertiesOperations.parameterUnits,'radians');
 const params={...revision(),baseToken:described.baseToken},before=e.serialize();ok(await api.request({version:1,method:'preview',params}));assert.equal(e.serialize(),before);assert.equal(changes,0);
 const request={version:1,method:'apply',requestId:'arc-edit',params},applied=await api.request(request);ok(applied);assert.deepEqual(await api.request(request),applied);assert.equal(changes,1);
 assert.equal((await api.request({...request,params:{...params,label:'different'}})).ok,false);
 assert.equal((await api.request({...request,requestId:'stale'})).ok,false);
 busy=true;assert.equal((await api.request({version:1,method:'preview',params:{...params,baseToken:applied.baseToken}})).ok,false);busy=false;
 ok(await api.request({version:1,method:'undo',requestId:'arc-undo',params:{baseToken:applied.baseToken}}));assert.equal(e.serialize(),before);
});
test('new typed batches reject mixed nested getters and envelopes before clone or JSON size measurement',async()=>{
 const e=fixture(),api=createScriptingAPI({getEditor:()=>e,crypto:webcrypto});const {baseToken}=await api.request({version:1,method:'describe'}),before=e.serialize();let calls=0;
 const trap=()=>{calls++;return 'unsafe';};
 for(const position of ['before','after']){
  const legacy={op:'text',id:'missing',patch:Object.defineProperty({},'text',{enumerable:true,get:trap})},steps=position==='before'?[legacy,step()]:[step(),legacy];
  assert.equal(e.applyRevision(revision(steps)).ok,false);assert.equal((await api.request({version:1,method:'apply',requestId:'bad-'+position,params:{baseToken,...revision(steps)}})).ok,false);
 }
 for(const key of ['version','requestId']){const r={version:1,method:'apply',requestId:'bad-envelope',params:{baseToken,...revision()}};Object.defineProperty(r,key,{enumerable:true,get:trap});assert.equal((await api.request(r)).ok,false);}
 for(const key of ['label','baseToken']){const params={baseToken,...revision()};Object.defineProperty(params,key,{enumerable:true,get:trap});assert.equal((await api.request({version:1,method:'preview',params})).ok,false);}
 const steps=[step()];Object.defineProperty(steps,'0',{enumerable:true,get:trap});assert.equal((await api.request({version:1,method:'preview',params:{baseToken,...revision(steps)}})).ok,false);
 assert.equal(calls,0);assert.equal(e.serialize(),before);assert.equal(e.canUndo,false);
});
