import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {core,appSource,editorSnapshot} from './dxf-renderer-harness.mjs';
import {fixture} from './dxf-architecture-wall-field-fixture.mjs';
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const kinds=['NodeY','NodeX','WallEndY','WallEndX','WallStartY','WallStartX','WallThickness','WallBase','WallBearing'];
const field=(f,k)=>({NodeY:f.nodeYFields,NodeX:f.nodeXFields,WallEndY:f.endYFields,WallEndX:f.endXFields,WallStartY:f.startYFields,WallStartX:f.startXFields,WallThickness:f.fields,WallBase:f.baseFields,WallBearing:f.bearingFields}[k]).at(-1);
const snap=e=>{const s=editorSnapshot(e);delete s.state.message;return s;};
const click=(f,id)=>f.$(id).listeners.click();
async function setup(options={}){const f=fixture({selected:true,vertical:true,...options});await f.open();f.$('arch-node-id').value=f.e.state.architecture.wallNodes[0].id;await f.openNodeY();return f;}
for(const value of ['0','-12',"-1 1/2'",'3m',' 4 1/2" '])test(`junction Y parses signed current-unit ${value}`,async()=>{const f=await setup();await f.openNodeY(value);f.$('arch-node-y').value='888';assert.equal(f.r.context.architectureLength('arch-node-y'),core.parseLength(value,f.e.state.settings));});
for(const value of ['','bad','Infinity','1/0'])test(`invalid junction Y ${value} refuses Move atomically and allows wall Apply`,async()=>{const f=await setup();await f.openNodeY(value);const before=snap(f.e),x=field(f,'NodeY');assert.equal(click(f,'arch-node-apply').ok,false);assert.deepEqual(snap(f.e),before);assert.equal(x.retired,false);assert.equal(f.$('arch-wall-apply').disabled,false);assert.equal(click(f,'arch-wall-apply').ok,true);await settle();assert.equal(f.r.context.archNodeYReady(),true);assert.equal(f.r.context.archNodeYValue(),value);});
for(const target of ['blank','missing','duplicate'])test(`${target} node refuses Move without gating Add or Convert`,async()=>{const f=await setup(),old=field(f,'NodeY');if(target==='blank')f.$('arch-node-id').value='';if(target==='missing')f.$('arch-node-id').value='unknown';if(target==='duplicate'){f.e.state.architecture.wallNodes.push({...f.e.state.architecture.wallNodes[0]});await f.open();}f.r.context.loadArchitectureNode();await settle();assert.equal(old.retired,true);assert.equal(f.r.context.archNodeYReady(),false);assert.equal(f.$('arch-node-apply').disabled,true);assert.equal(f.$('arch-wall-add').disabled,false);assert.equal(f.$('arch-wall-convert').disabled,false);const before=f.e.serialize();assert.equal(click(f,'arch-node-apply').ok,false);assert.equal(f.e.serialize(),before);});
test('direct and indirect deliberate node loads bind X/Y to actual selection and preserve four Add originals',async()=>{const f=await setup(),a=f.e.state.architecture.wallNodes[0],b=f.e.state.architecture.wallNodes[1],drafts=kinds.slice(2,6).map(k=>field(f,k));await f.openNodeY('-24');const old=field(f,'NodeY');f.$('arch-node-id').value=b.id;await f.openNodeY();assert.equal(old.retired,true);assert.equal(f.r.context.architectureLength('arch-node-y'),b.y);assert.equal(f.r.context.architectureLength('arch-node-x'),b.x);f.r.context.loadArchitectureWall();await settle();assert.equal(f.$('arch-node-id').value,a.id);assert.equal(f.r.context.architectureLength('arch-node-y'),a.y);for(const [j,k]of kinds.slice(2,6).entries()){assert.equal(field(f,k),drafts[j]);assert.equal(drafts[j].retired,false);}});
for(const missing of ['pending','failed','retired'])test(`${missing} Y never revives through accepted Apply or automatic Add selection`,async()=>{const f=await setup();if(missing==='pending')f.holdNodeY();if(missing==='failed')f.failNodeY();await f.openNodeY('-17');if(missing==='retired')f.r.context.destroyArchNodeY();f.r.context.updateArchitectureWallFields();const count=f.nodeYCalls();assert.equal(f.$('arch-node-apply').disabled,true);assert.equal(click(f,'arch-wall-apply').ok,true);await settle();assert.equal(f.nodeYCalls(),count);assert.equal(f.r.context.archNodeYReady(),false);await f.openStartY('240');await f.openEndY('240');assert.equal(click(f,'arch-wall-add').ok,true);await settle();assert.equal(f.nodeYCalls(),count);assert.equal(f.r.context.archNodeYReady(),false);if(missing==='pending'){f.resolveNodeY();await settle();assert.equal(field(f,'NodeY').retired,true);}f.normalNodeY();await f.openNodeY();assert.equal(f.r.context.archNodeYReady(),true);});
test('ready same-node accepted Move renews exactly captured owner with current value',async()=>{const f=await setup();await f.openNodeY('-12');const old=field(f,'NodeY'),id=f.$('arch-node-id').value;assert.equal(click(f,'arch-node-apply').ok,true);await settle();assert.equal(old.retired,true);assert.equal(f.r.context.archNodeYReady(),true);assert.equal(f.e.state.architecture.wallNodes.find(n=>n.id===id).y,-12);assert.equal(f.r.context.archNodeYValue(),'-12');});
test('Move exact operation identity cannot target another selected node',async()=>{const f=await setup(),before=snap(f.e);assert.equal(f.r.context.applyArchitecture({type:'moveNode',nodeId:f.e.state.architecture.wallNodes[1].id,point:{y:180,x:0}}).ok,false);assert.deepEqual(snap(f.e),before);});
test('failed Y retry preserves eight originals; held child retires after selection and close',async()=>{const f=await setup(),peers=kinds.slice(1).map(k=>field(f,k));f.failNodeY();await f.openNodeY('-17');f.normalNodeY();assert.equal(f.r.context.retryArchNodeY(),true);await settle();for(const [j,k]of kinds.slice(1).entries())assert.equal(field(f,k),peers[j]);f.holdNodeY();await f.openNodeY('-19');const held=field(f,'NodeY');f.$('arch-node-id').value=f.e.state.architecture.wallNodes[1].id;f.r.context.closeArchitecture();f.resolveNodeY();await settle();assert.equal(held.retired,true);assert.equal(f.r.context.archNodeYReady(),false);});
for(const peer of kinds.slice(1))for(const direction of ['forward','reverse'])for(const change of ['value','ABA','replacement'])test(`${direction} junction Y/${peer} refuses peer ${change}`,async()=>{const f=await setup(),actor=direction==='forward'?'NodeY':peer,other=direction==='forward'?peer:'NodeY',a=field(f,actor),b=field(f,other),before=f.r.context['arch'+actor+'TextContext'](a);if(change==='value')b.element.value='19';if(change==='ABA'){b.bump();b.bump();}if(change==='replacement'){f.r.context['replaceArch'+other](b.element.value);await settle();}assert.equal(f.r.context['sameArch'+actor+'TextContext'](before),false);});
test('junction Y excludes only its own content stamp',async()=>{const f=await setup(),x=field(f,'NodeY'),before=f.r.context.archNodeYTextContext(x);x.element.value='29';x.bump();assert.equal(f.r.context.sameArchNodeYTextContext(before),true);});
for(const change of ['revision','source','node','editor','units','selector'])test(`junction Y retires after ${change} change`,async()=>{const f=await setup();await f.openNodeY('-29');if(change==='revision')f.e.state.revision++;if(change==='source')f.e.state.architecture=structuredClone(f.e.state.architecture);if(change==='node')f.e.state.architecture.wallNodes[0]={...f.e.state.architecture.wallNodes[0]};if(change==='editor')f.r.context.editor=core.createEditor();if(change==='units')f.e.state.settings.units='ft';if(change==='selector')f.$('arch-node-id').value=f.e.state.architecture.wallNodes[1].id;f.r.context.updateArchNodeY();assert.equal(f.r.context.archNodeYReady(),false);assert.equal(f.r.context.archNodeYValue(),'-29');});
test('custody defensive source/node copies retain exact value ownership but still reject changes',async()=>{const f=await setup();f.e.getDXFCustodyStatus=()=>({mode:'preserved-only'});await f.openNodeY('-29');f.e.state.architecture=structuredClone(f.e.state.architecture);assert.equal(f.r.context.archNodeYReady(),true);f.e.state.architecture.wallNodes[0].y=1;assert.equal(f.r.context.archNodeYReady(),false);});
for(const scenario of ['zero','diagonal','opening','span','near-node','height-bypass'])test(`actual core ${scenario} Move refusal is atomic`,async()=>{const f=await setup(),source=f.e.state.architecture,wall=source.walls[0],start=source.wallNodes[0],end=source.wallNodes[1];let x='120',y='0',extra={};if(scenario==='diagonal'){x='-12';y='10';}if(scenario==='opening'){assert.equal(f.e.applyArchitecture({type:'addOpening',wallId:wall.id,station:90,width:20,sillElevation:0,headElevation:80}).ok,true);x='30';}if(scenario==='span'){assert.equal(f.e.applyArchitecture({type:'driveSpan',startNodeId:start.id,endNodeId:end.id,axis:'y',value:120,constraintId:'fixed-span'}).ok,true);x='-12';}if(scenario==='near-node'){assert.equal(f.e.applyArchitecture({type:'addWalls',points:[{y:-120,x:0},{y:-60,x:0}],thickness:6,baseElevation:0,bearingElevation:120,role:'exterior'}).ok,true);x='-59.99999999';}if(scenario==='height-bypass'){assert.equal(f.e.applyArchitecture({type:'setWall',wallId:wall.id,values:{heightLocked:true}}).ok,true);x='-12';extra.respectHeightLock=false;}await f.open();f.$('arch-node-id').value=start.id;await f.openNodeY(x);await f.openNodeX(y);const before=snap(f.e),old=field(f,'NodeY'),result=scenario==='height-bypass'?f.r.context.applyArchitecture({type:'moveNode',nodeId:start.id,point:{y:-12,x:0},...extra}):click(f,'arch-node-apply');assert.equal(result.ok,false,result.message);assert.deepEqual(snap(f.e),before);assert.equal(old.retired,false);});
test('exact shared node moves both vertical collinear walls and height locks do not forbid ordinary XY',async()=>{const f=await setup(),a=f.e.state.architecture,mid=a.wallNodes[1].id;assert.equal(f.e.applyArchitecture({type:'addWalls',points:[{y:120,x:0},{y:240,x:0}],thickness:6,baseElevation:0,bearingElevation:120,role:'exterior'}).ok,true);assert.equal(f.e.applyArchitecture({type:'setWall',wallId:f.e.state.architecture.walls[0].id,values:{heightLocked:true}}).ok,true);await f.open();f.$('arch-node-id').value=mid;await f.openNodeY('144');await f.openNodeX('0');assert.equal(click(f,'arch-node-apply').ok,true);await settle();const s=f.e.state.architecture;assert.equal(s.wallNodes.find(n=>n.id===mid).y,144);assert.equal(s.walls.filter(w=>w.startNodeId===mid||w.endNodeId===mid).length,2);const text=f.e.serialize();assert.equal(core.createEditor(JSON.parse(text)).serialize(),text);});
test('junction Y Tab reaches Move or X, and X forward reaches Y; Enter does not move geometry',async()=>{const f=await setup(),y=field(f,'NodeY'),x=field(f,'NodeX'),before=f.e.serialize();y.options.onTab(false);assert.equal(f.r.context.document.activeElement,f.$('arch-node-apply'));y.options.onTab(true);assert.equal(f.r.context.document.activeElement,x.frame);x.options.onTab(false);assert.equal(f.r.context.document.activeElement,y.frame);y.options.onSubmit();assert.equal(f.e.serialize(),before);});
test('junction Y original descriptor and factory retain unconstrained text plus all four revision paths',()=>{const html=fs.readFileSync(new URL('../arch-node-y-editor.html',import.meta.url),'utf8'),factory=fs.readFileSync(new URL('../layer-name-field.mjs',import.meta.url),'utf8');assert.match(html,/id="arch-node-y-editor" type="text"/);assert.doesNotMatch(html,/\b(?:min|max|required|maxlength)=/i);assert.equal((factory.match(/nodeY\|\|nodeX\|\|wallEndY/g)||[]).length,4);const pkg=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8'));assert.equal(pkg.build.files.includes('arch-node-y-editor.html'),true,'packaged app must include its original document');});

test('same-target reopen retains exact Y and paired X while changed target reloads pair',async()=>{const f=await setup();await f.openNodeY(' -3 1/2" ');await f.openNodeX(' -7" ');f.r.context.closeArchitecture();f.$('architecture-dialog').open=true;f.r.context.reopenArchitectureNodeFields();await settle();assert.equal(f.r.context.archNodeYValue(),' -3 1/2" ');assert.equal(f.r.context.archNodeXValue(),' -7" ');f.r.context.closeArchitecture();f.$('arch-node-id').value=f.e.state.architecture.wallNodes[1].id;f.$('architecture-dialog').open=true;f.r.context.reopenArchitectureNodeFields();await settle();assert.equal(f.r.context.architectureLength('arch-node-y'),120);assert.equal(f.r.context.architectureLength('arch-node-x'),0);});

for(const failed of ['NodeX','NodeY'])test(`failed ${failed} does not revive while healthy pair renews and survives same-target reopen`,async()=>{const f=await setup(),healthy=failed==='NodeX'?'NodeY':'NodeX';await f['open'+healthy]('-17');f['fail'+failed]();await f['open'+failed]('-29');assert.equal(click(f,'arch-wall-apply').ok,true);await settle();assert.equal(f.r.context['arch'+failed+'Ready'](),false);assert.equal(f.r.context['arch'+healthy+'Ready'](),true);assert.equal(f.r.context['arch'+healthy+'Value'](),'-17');f['normal'+failed]();f.r.context.closeArchitecture();f.$('architecture-dialog').open=true;f.r.context.reopenArchitectureNodeFields();await settle();assert.equal(f.r.context['arch'+healthy+'Value'](),'-17');assert.equal(f.r.context['arch'+failed+'Ready'](),true);assert.equal(f.r.context['arch'+failed+'Value'](),core.formatLength(0,f.e.state.settings));});
test('late Y birth after deliberate different-node load cannot attach over current pair',async()=>{const f=await setup();f.holdNodeY();await f.openNodeY('-29');const old=field(f,'NodeY');f.normalNodeY();f.$('arch-node-id').value=f.e.state.architecture.wallNodes[1].id;f.r.context.loadArchitectureNode();await settle();const x=field(f,'NodeX'),y=field(f,'NodeY');f.resolveNodeY();await settle();assert.equal(old.retired,true);assert.equal(field(f,'NodeY'),y);assert.equal(field(f,'NodeX'),x);assert.equal(f.r.context.architectureLength('arch-node-x'),0);assert.equal(f.r.context.architectureLength('arch-node-y'),120);});
test('stale X cannot combine with freshly replaced Y for Move',async()=>{const f=await setup(),before=snap(f.e);f.$('arch-node-id').value=f.e.state.architecture.wallNodes[1].id;await f.openNodeY('144');assert.equal(click(f,'arch-node-apply').ok,false);assert.deepEqual(snap(f.e),before);assert.equal(f.r.context.archNodeYReady(),true);assert.equal(f.r.context.archNodeXReady(),false);});


function assertJunctionTabTarget(f,kind,backward,target){
 const sender=field(f,kind),before=snap(f.e),drafts=[f.r.context.archNodeXValue(),f.r.context.archNodeYValue()];
 sender.element.focus();sender.options.onTab(backward);
 if(typeof target==='string'){
  const control=f.$(target);
  assert.equal(control.hidden,false,'Tab target must be visible');
  assert.equal(control.disabled,false,'Tab target must be enabled');
  assert.equal(f.r.context.document.activeElement,control);
 }else{
  assert.equal(target.element.disabled,false,'coordinate target must be enabled');
  assert.equal(target.element.readOnly,false,'coordinate target must be editable');
  assert.equal(f.r.context.document.activeElement,target.frame);
 }
 assert.deepEqual(snap(f.e),before,'Tab must preserve serialized drawing, baseline and history');
 assert.deepEqual([f.r.context.archNodeXValue(),f.r.context.archNodeYValue()],drafts,'Tab must retain both coordinate drafts');
}

test('junction Tab eligibility preserves the healthy selector X Y Move order',async()=>{
 const f=await setup();await f.openNodeX(' -7" ');await f.openNodeY(' -24" ');
 assertJunctionTabTarget(f,'NodeX',true,'arch-node-id');
 assertJunctionTabTarget(f,'NodeX',false,field(f,'NodeY'));
 assertJunctionTabTarget(f,'NodeY',true,field(f,'NodeX'));
 assertJunctionTabTarget(f,'NodeY',false,'arch-node-apply');
});
for(const unavailable of ['NodeX','NodeY'])test(`junction Tab eligibility escapes held ${unavailable} without focusing disabled Move`,async()=>{
 const f=await setup();await f.openNodeX(' -7" ');await f.openNodeY(' -24" ');
 f['hold'+unavailable]();await f['open'+unavailable](' -19" ');
 assert.equal(f.r.context['arch'+unavailable+'Ready'](),false);
 assert.equal(f.$('arch-node-apply').disabled,true);
 assert.equal(f.$(unavailable==='NodeX'?'arch-node-x-retry':'arch-node-y-retry').hidden,true);
 if(unavailable==='NodeY')assertJunctionTabTarget(f,'NodeX',false,'arch-opening-type');
 else{assertJunctionTabTarget(f,'NodeY',true,'arch-node-id');assertJunctionTabTarget(f,'NodeY',false,'arch-opening-type');}
});
for(const unavailable of ['NodeX','NodeY'])test(`junction Tab eligibility reaches failed ${unavailable} Retry and retains drafts on activation`,async()=>{
 const f=await setup(),healthy=unavailable==='NodeX'?'NodeY':'NodeX';
 await f.openNodeX(' -7" ');await f.openNodeY(' -24" ');
 const healthyOriginal=field(f,healthy),before=snap(f.e);
 f['fail'+unavailable]();await f['open'+unavailable](' -19" ');
 const retry=unavailable==='NodeX'?'arch-node-x-retry':'arch-node-y-retry';
 assert.equal(f.$(retry).hidden,false);assert.equal(f.$('arch-node-apply').disabled,true);
 assertJunctionTabTarget(f,healthy,unavailable==='NodeX',retry);
 if(unavailable==='NodeX')assertJunctionTabTarget(f,'NodeY',false,'arch-opening-type');
 f['normal'+unavailable]();assert.equal(click(f,retry),true);await settle();
 assert.equal(f.r.context['arch'+unavailable+'Ready'](),true);
 assert.equal(f.r.context['arch'+unavailable+'Value'](),' -19" ');
 assert.equal(field(f,healthy),healthyOriginal);assert.deepEqual(snap(f.e),before);
 assertJunctionTabTarget(f,'NodeX',false,field(f,'NodeY'));
 assertJunctionTabTarget(f,'NodeY',false,'arch-node-apply');
});
for(const unavailable of ['NodeX','NodeY'])for(const excluded of ['hidden','disabled'])test(`junction Tab eligibility skips ${excluded} Retry for failed ${unavailable}`,async()=>{
 const f=await setup();f['fail'+unavailable]();await f['open'+unavailable]('-19');
 const retry=f.$(unavailable==='NodeX'?'arch-node-x-retry':'arch-node-y-retry');retry[excluded]=true;
 assertJunctionTabTarget(f,unavailable==='NodeX'?'NodeY':'NodeX',unavailable==='NodeX',unavailable==='NodeX'?'arch-node-id':'arch-opening-type');
});
for(const excluded of ['disabled','readOnly'])test(`junction Tab eligibility skips ${excluded} coordinate originals`,async()=>{
 const f=await setup(),x=field(f,'NodeX'),y=field(f,'NodeY');
 y.element[excluded]=true;assertJunctionTabTarget(f,'NodeX',false,'arch-node-apply');y.element[excluded]=false;
 x.element[excluded]=true;assertJunctionTabTarget(f,'NodeY',true,'arch-node-id');
});
test('junction Tab eligibility skips disabled Move with both coordinates ready',async()=>{
 const f=await setup();f.$('arch-node-apply').disabled=true;
 assertJunctionTabTarget(f,'NodeY',false,'arch-opening-type');
 assertJunctionTabTarget(f,'NodeX',false,field(f,'NodeY'));
});
