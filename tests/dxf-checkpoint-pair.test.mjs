import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {observer} from './fixtures/dxf-checkpoint-pair/assertions.mjs';
const root=process.env.LINECRAFT_CUSTODY_SOURCE_ROOT||fileURLToPath(new URL('..',import.meta.url));assert.ok(root);
const core=await import(pathToFileURL(path.join(root,'core.mjs')).href);
const app=fs.readFileSync(path.join(root,'app.mjs'),'utf8');
const f=JSON.parse(fs.readFileSync(new URL('./fixtures/dxf-checkpoint-pair/literals.json',import.meta.url),'utf8'));
const FP=JSON.parse(fs.readFileSync(new URL('./fixtures/dxf-checkpoint-pair/expected-fingerprints.json',import.meta.url),'utf8'));
const {A,B,C,Z}=f.ordinary,D=f.custody.declared,F=f.custody.sourceOnly;
const clone=structuredClone,j=x=>JSON.parse(JSON.stringify(x)),pretty=x=>JSON.stringify(x,null,2);
const KEY='linecraft-development-reload';
const OLD='11111111-1111-4111-8111-111111111111',NEW='22222222-2222-4222-8222-222222222222';
function extracted(start,end){const a=app.indexOf(start),b=app.indexOf(end,a);assert.ok(a>=0&&b>a,'Actual source anchors');assert.equal(app.indexOf(start,a+start.length),-1);return app.slice(a,b);}
const fingerprintCode=extracted('function canonicalContent(value) {','savedFingerprint=documentFingerprint();');
const bindingCode=extracted('const validDevelopmentBinding=value=>','function consumeDevelopmentBinding(');
const restoreCode=extracted("const developmentCheckpointKey='linecraft-development-reload';",'function persistDevelopmentCheckpoint(');
const persistCode=extracted('function persistDevelopmentCheckpoint(','if(developmentMode)void negotiateDevelopmentRecovery();');
const ok=r=>{assert.equal(r.ok,true);return r;};
const make=n=>core.createEditor(clone(n));
const native=e=>JSON.parse(e.serialize());
function same(e,n){assert.deepEqual(native(e),n);}
function genuine(n){try{return make(n);}catch(e){if(/Unsupported drawing format/.test(e.message))assert.fail('PREREQUISITE: genuine custody constructor');throw e;}}
function seed(){const e=make(A);ok(e.moveGrip('e1',1,{x:12,y:0}));ok(e.moveGrip('e1',1,{x:14,y:0}));ok(e.undo());ok(e.select(['e1']));ok(e.copySelection());e.setViewSize(800,600);same(e,B);assert.equal(e.canUndo,true);assert.equal(e.canRedo,true);return e;}
function chain(e){for(const [op,n]of [['redo',C],['undo',B],['undo',A],['redo',B],['redo',C]]){ok(e[op]());same(e,n);}assert.equal(e.canRedo,false);}
function storage(entries){const values=new Map(entries),calls=[];return{values,calls,api:{getItem(k){calls.push(['get',k]);return values.get(k)??null;},setItem(k,v){calls.push(['set',k,v]);values.set(k,v);},removeItem(k){calls.push(['remove',k]);values.delete(k);}}};}
function harness({session=[],local=[],developmentMode=true,editor=seed()}={}){
 const ss=storage(session),ls=storage(local),warnings=[];
 const c=vm.createContext({documentBindingPending:false,documentAdoptionPending:false,documentBindingFailure:null,JSON,createEditor:core.createEditor,developmentMode,editor,documentName:'Existing fixture',savedFingerprint:'',importedAwaitingSave:false,gridEnabled:true,snapEnabled:true,orthoEnabled:false,developmentBinding:OLD,developmentTargetVerified:false,developmentState:{restored:false,restoreError:null,historyReset:false,activeCommandCanceled:false},closingApplication:false,sessionStorage:ss.api,localStorage:ls.api,console:{warn(...args){warnings.push(args);}},state:()=>c.editor.state});
 vm.runInContext(fingerprintCode+bindingCode+persistCode,c,{timeout:1000});
 c.savedFingerprint=c.contentFingerprint(A);
 return{c,ss,ls,warnings,restore(){vm.runInContext(restoreCode,c,{timeout:1000});},persist(){return c.persistDevelopmentCheckpoint(false);}};
}
function checkpoint(current=Z,baseline=A,extra={}){return{version:2,text:pretty(current),savedFingerprint:JSON.stringify(baseline),name:'Recovered fixture',importedAwaitingSave:false,developmentBinding:NEW,gridEnabled:false,snapEnabled:false,orthoEnabled:true,time:17,activeCommandCanceled:true,...extra};}
function loaded(cp,options={}){return harness({session:[[KEY,JSON.stringify(cp)]],...options});}
function metadata(c){return{documentName:c.documentName,savedFingerprint:c.savedFingerprint,importedAwaitingSave:c.importedAwaitingSave,gridEnabled:c.gridEnabled,snapEnabled:c.snapEnabled,orthoEnabled:c.orthoEnabled,developmentBinding:c.developmentBinding,developmentTargetVerified:c.developmentTargetVerified};}
function snapshot(h){const scan=observer(),e=h.c.editor;return{editor:e,state:e.state,scan,descriptors:scan(e,e.state),native:e.serialize(),generation:core.getEditorDocumentGeneration(e),clipboard:j(e.getClipboard()),canvas:j(e.state.canvasSize),undo:e.canUndo,redo:e.canRedo,meta:metadata(h.c),developmentState:j(h.c.developmentState),session:[...h.ss.values],local:[...h.ls.values]};}
function reject(h){
 const before=snapshot(h);h.restore();
 assert.equal(typeof h.c.developmentState.restoreError,'string');assert.ok(h.c.developmentState.restoreError.length>0&&h.c.developmentState.restoreError.length<180);
 assert.doesNotMatch(h.c.developmentState.restoreError,/PRIVATE_SENTINEL|file:|[A-Z]:\\|LinecraftDXFSourceCapture/);
 assert.equal(h.warnings.length,1);assert.equal(h.warnings[0].length,2);
 assert.equal(h.c.editor,before.editor,'ATOMIC_PAIR: previous editor identity changed on refused restore');
 assert.deepEqual(metadata(h.c),before.meta,'ATOMIC_PAIR: metadata changed');
 assert.deepEqual(before.scan(h.c.editor,h.c.editor.state),before.descriptors);
 assert.equal(h.c.editor.serialize(),before.native);assert.equal(core.getEditorDocumentGeneration(h.c.editor),before.generation);
 assert.deepEqual(j(h.c.editor.getClipboard()),before.clipboard);assert.deepEqual(j(h.c.editor.state.canvasSize),before.canvas);
 assert.equal(h.c.editor.canUndo,before.undo);assert.equal(h.c.editor.canRedo,before.redo);
 const after=j(h.c.developmentState);after.restoreError=before.developmentState.restoreError;assert.deepEqual(after,before.developmentState);
 assert.deepEqual([...h.ss.values],before.session);assert.deepEqual([...h.ls.values],before.local);
 assert.equal([...h.ss.calls,...h.ls.calls].filter(x=>x[0]!=='get').length,0);
 chain(h.c.editor);
}
function expectedFingerprint(n){const key=n.format==='Linecraft/3'?(n.dxfCustody.capture.source===D.dxfCustody.capture.source?'D':'F'):n.settings.gridEnabled===false?'legacyA':n.entities[0].end.x===53?'Z':n.entities[0].end.x===12?'B':n.entities[0].end.x===14?'C':'A';return FP[key];}
function success(h,current,baseline,{dirty=true,binding=NEW}={}){
 const old=h.c.editor;h.restore();
 assert.equal(h.c.developmentState.restoreError,null);assert.equal(h.c.developmentState.restored,true);
 assert.notEqual(h.c.editor,old);same(h.c.editor,current);
 const saved=JSON.parse(h.c.savedFingerprint);assert.deepEqual(saved.entities,baseline.entities);assert.deepEqual(saved.settings,baseline.settings);assert.deepEqual(saved.dxfMetadata,baseline.dxfMetadata);
 assert.equal(h.c.savedFingerprint,expectedFingerprint(baseline),'Exact independently frozen saved fingerprint');
 if(baseline.format==='Linecraft/3'){assert.equal(saved.format,'Linecraft/3');assert.deepEqual(saved.dxfCustody,baseline.dxfCustody);}
 assert.equal(h.c.isDirty(),dirty);assert.equal(h.c.developmentBinding,binding);
 assert.equal(core.getEditorDocumentGeneration(h.c.editor),0);assert.equal(h.c.editor.canUndo,false);assert.equal(h.c.editor.canRedo,false);
 assert.equal(h.c.editor.state.command,null);assert.deepEqual(j(h.c.editor.state.selectionIds),[]);
 assert.equal(h.c.developmentState.historyReset,true);assert.equal(h.c.developmentState.activeCommandCanceled,true);
 assert.equal(h.c.developmentState.checkpointTime,17);assert.equal(h.c.documentName,'Recovered fixture');assert.equal(h.warnings.length,0);
 return h;
}
const invalidEntities={...clone(A),entities:'PRIVATE_SENTINEL'};
const invalidFormat={...clone(A),format:'Linecraft/999'};

test('CONTROL exact literals admit ordinary and pure custody; malformed candidates are truly invalid',()=>{
 for(const n of [A,B,C,Z])same(make(n),n);
 assert.throws(()=>make(invalidEntities),/Entities must be an array/);
 assert.throws(()=>make(invalidFormat),/Unsupported drawing format/);
 for(const n of [D,F])assert.deepEqual(core.validateDXFNativeEnvelope(clone(n)).native,n);
});
test('CONTROL live history observer traverses seeded current B with both Undo and Redo',()=>{const h=harness(),b=snapshot(h);assert.equal(b.undo,true);assert.equal(b.redo,true);assert.equal(b.canvas.width,800);chain(h.c.editor);});
test('ORDINARY distinct current Z and saved A restore dirty with fresh history and current views',()=>{
 const h=success(loaded(checkpoint()),Z,A);assert.equal(h.c.gridEnabled,true);assert.equal(h.c.snapEnabled,true);assert.equal(h.c.orthoEnabled,false);
 ok(h.c.editor.moveGrip('e4',1,{x:60,y:0}));ok(h.c.editor.undo());same(h.c.editor,Z);assert.equal(h.c.isDirty(),true);
});
test('ORDINARY equal current saved pair restores clean',()=>success(loaded(checkpoint(B,B)),B,B,{dirty:false}));
test('ORDINARY saved camera differences are excluded from content fingerprint',()=>{
 const saved=clone(Z);saved.viewport.center={x:71,y:-52};saved.viewport.scale=3;saved.camera3d.yaw=29;
 success(loaded(checkpoint(Z,saved)),Z,saved,{dirty:false});
});
test('ORDINARY imported awaiting save forces dirty and drops binding',()=>{
 const h=success(loaded(checkpoint(B,B,{importedAwaitingSave:true})),B,B,{dirty:true,binding:null});assert.equal(h.c.importedAwaitingSave,true);
});
test('ORDINARY invalid binding stays absent without replacing valid document content',()=>success(loaded(checkpoint(B,B,{developmentBinding:'invalid'})),B,B,{dirty:false,binding:null}));
test('ORDINARY v1 omitted settings restores legacy drafting flags for both members',()=>{
 const a=clone(A);delete a.settings;const cp=checkpoint(a,a,{version:1,gridEnabled:false,snapEnabled:false,orthoEnabled:true});
 const expected=clone(A);Object.assign(expected.settings,{gridEnabled:false,snapEnabled:false,orthoEnabled:true});
 const h=success(loaded(cp),expected,expected,{dirty:false,binding:null});assert.equal(h.c.gridEnabled,false);assert.equal(h.c.snapEnabled,false);assert.equal(h.c.orthoEnabled,true);
});
test('ORDINARY session pair wins and only consumed session record is removed',()=>{
 const local=JSON.stringify(checkpoint(C,C)),h=loaded(checkpoint(B,A),{local:[[KEY,local],['unrelated','retain']]});
 success(h,B,A);assert.equal(h.ss.values.has(KEY),false);assert.equal(h.ls.values.get(KEY),local);assert.equal(h.ls.values.get('unrelated'),'retain');assert.deepEqual(h.ss.calls.filter(x=>x[0]==='remove'),[['remove',KEY]]);assert.equal(h.ls.calls.filter(x=>x[0]!=='get').length,0);
});
test('ORDINARY local-only pair remains stored after successful restoration',()=>{
 const raw=JSON.stringify(checkpoint(B,A)),h=harness({local:[[KEY,raw]]});success(h,B,A);assert.equal(h.ls.values.get(KEY),raw);assert.equal(h.ls.calls.filter(x=>x[0]!=='get').length,0);
});
test('CONTROL disabled development mode neither reads nor publishes checkpoint',()=>{
 const h=loaded(checkpoint(invalidEntities,invalidFormat),{developmentMode:false}),before=snapshot(h);h.restore();assert.equal(h.c.editor,before.editor);assert.deepEqual(metadata(h.c),before.meta);assert.deepEqual(j(h.c.developmentState),before.developmentState);assert.deepEqual(h.ss.calls,[]);assert.deepEqual(h.ls.calls,[]);
});
test('CONTROL absent checkpoint leaves current editor and actual history unchanged',()=>{
 const h=harness(),before=snapshot(h);h.restore();assert.equal(h.c.editor,before.editor);assert.deepEqual(before.scan(h.c.editor,h.c.editor.state),before.descriptors);assert.deepEqual(metadata(h.c),before.meta);assert.equal(h.c.developmentState.restoreError,null);chain(h.c.editor);
});
for(const [name,cp]of [
 ['malformed current JSON',checkpoint(Z,A,{text:'{'})],
 ['malformed saved JSON',checkpoint(Z,A,{savedFingerprint:'{'})],
 ['invalid checkpoint version',checkpoint(Z,A,{version:9})],
 ['invalid current entities',checkpoint(invalidEntities,A)],
 ['invalid saved entities',checkpoint(Z,invalidEntities)],
 ['invalid saved native format',checkpoint(Z,invalidFormat)],
 ['both schema-invalid',checkpoint(invalidEntities,invalidFormat)],
 ['null saved root',checkpoint(Z,null)]
])test('REFUSAL '+name+' preserves whole prior pair and actual history',()=>reject(loaded(cp)));
test('REFUSAL invalid saved session candidate keeps both records without local fallback',()=>{
 const local=JSON.stringify(checkpoint(B,B));reject(loaded(checkpoint(Z,invalidEntities),{local:[[KEY,local]]}));
});
test('ORDINARY actual persistence preserves distinct current and saved members through restore',()=>{
 const h=harness();h.restore();h.c.documentName='Recovered fixture';h.c.developmentBinding=NEW;
 const text=h.c.editor.serialize(),saved=h.c.savedFingerprint,raw=h.persist();assert.equal(typeof raw,'string');
 const cp=JSON.parse(raw);assert.equal(cp.text,text);assert.equal(cp.savedFingerprint,saved);assert.equal(cp.version,2);assert.equal(cp.importedAwaitingSave,false);
 assert.equal(h.ls.values.get(KEY),raw);assert.equal(h.c.developmentState.checkpointError,null);
 // Freeze nondeterministic checkpoint metadata only, retaining the actual persisted pair.
 cp.time=17;cp.activeCommandCanceled=true;const next=loaded(cp);success(next,B,A);assert.equal(next.c.isDirty(),true);
});
test('CONTROL restore error disables persistence without overwriting retained checkpoint',()=>{
 const raw=JSON.stringify(checkpoint(invalidEntities,A)),h=harness({local:[[KEY,raw]]});h.restore();assert.ok(h.c.developmentState.restoreError);assert.equal(h.persist(),false);assert.equal(h.ls.values.get(KEY),raw);assert.equal(h.ls.calls.filter(x=>x[0]==='set').length,0);
});
for(const [name,current,baseline,dirty]of [
 ['source-only current F saved D',F,D,true],
 ['identical custody pair',D,D,false],
 ['ordinary current custody saved',A,D,true],
 ['custody current ordinary saved',D,A,true]
])test('CUSTODY '+name+' retains independent pair authority',()=>{
 for(const n of [current,baseline])if(n.format==='Linecraft/3')genuine(n);
 success(loaded(checkpoint(current,baseline)),current,baseline,{dirty});
});
for(const side of ['current','saved'])test('CUSTODY invalid '+side+' capsule refuses before pair publication',()=>{
 genuine(D);const bad=clone(D);bad.dxfCustody.capture.source='PRIVATE_SENTINEL';assert.throws(()=>core.validateDXFNativeEnvelope(clone(bad)));
 reject(loaded(checkpoint(side==='current'?bad:D,side==='saved'?bad:D)));
});
test('CUSTODY actual persistence keeps source-only dirty pair distinct',()=>{
 const ed=genuine(F);genuine(D);const h=harness({editor:ed});h.restore();h.c.savedFingerprint=h.c.contentFingerprint(D);h.c.documentName='Recovered fixture';h.c.developmentBinding=NEW;
 assert.equal(h.c.isDirty(),true);const raw=h.persist();assert.equal(typeof raw,'string');const cp=JSON.parse(raw);
 assert.deepEqual(JSON.parse(cp.text).dxfCustody,F.dxfCustody);assert.equal(JSON.parse(cp.savedFingerprint).format,'Linecraft/3');assert.deepEqual(JSON.parse(cp.savedFingerprint).dxfCustody,D.dxfCustody);
 cp.time=17;cp.activeCommandCanceled=true;success(loaded(cp),F,D);
});


// Complete-native custody identity: ordinary fingerprints retain their legacy exclusions.
for(const field of ['viewport','camera3d','workspace','paperViewport'])test('FULL NATIVE saved '+field+' differs and survives checkpoint persistence',()=>{
 const saved=clone(D);
 if(field==='viewport')saved.viewport.center={x:81,y:-19};
 if(field==='camera3d')saved.camera3d.yaw=29;
 if(field==='workspace')saved.workspace='3d';
 if(field==='paperViewport')saved.paperViewport={center:{x:83,y:71},scale:3};
 assert.deepEqual(core.validateDXFNativeEnvelope(saved).native,saved);
 const h=loaded(checkpoint(D,saved));h.restore();assert.equal(h.c.developmentState.restoreError,null);same(h.c.editor,D);
 assert.deepEqual(JSON.parse(h.c.savedFingerprint),saved);assert.equal(h.c.isDirty(),true);
 const cp=JSON.parse(h.persist()),next=loaded(cp);next.restore();assert.equal(next.c.developmentState.restoreError,null);same(next.c.editor,D);assert.deepEqual(JSON.parse(next.c.savedFingerprint),saved);assert.equal(next.c.isDirty(),true);
});
test('FULL NATIVE live custody inspection remains clean against private saved native',()=>{
 const e=genuine(D),h=harness({editor:e});h.c.savedFingerprint=h.c.contentFingerprint(D);const before=e.serialize();
 ok(e.setPaperView({center:{x:37,y:49},scale:2}));assert.deepEqual(e.state.paperViewport,{center:{x:37,y:49},scale:2});e.setViewSize(1400,900);
 assert.equal(e.serialize(),before);assert.equal(h.c.isDirty(),false);assert.deepEqual(JSON.parse(h.c.documentFingerprint()),D);
});
const saveCode=extracted('async function save(saveAs=false,actionLease=null) {','function replaceDrawing(');
function saveHarness(){
 const h=harness({editor:genuine(D),developmentMode:false});h.c.savedFingerprint=h.c.contentFingerprint(D);h.calls=[];h.logs=[];
 h.c.desktop={async saveDrawing(text,saveAs){h.calls.push({text,saveAs});return{ok:true,name:'Saved fixture'};},async confirmDiscard(){return 'save';}};
 h.c.update=()=>{};h.c.toast=()=>{};h.c.addLog=(message)=>h.logs.push(message);vm.runInContext(saveCode,h.c,{timeout:1000});return h;
}
test('SAVE complete custody native and saved identity retain every saved field',async()=>{
 const h=saveHarness();h.c.importedAwaitingSave=true;assert.equal(await h.c.save(),true);assert.deepEqual(JSON.parse(h.calls[0].text),D);assert.deepEqual(JSON.parse(h.c.savedFingerprint),D);assert.equal(h.c.isDirty(),false);assert.equal(h.c.importedAwaitingSave,false);
});
for(const result of [{canceled:true},{ok:false,error:'Synthetic failure'}])test('SAVE refused custody preserves both members '+JSON.stringify(result),async()=>{
 const h=saveHarness();ok(h.c.editor.importJSON(clone(F)));h.c.importedAwaitingSave=true;const before=metadata(h.c),text=h.c.editor.serialize();h.c.desktop.saveDrawing=async()=>result;
 assert.equal(await h.c.save(),false);assert.deepEqual(metadata(h.c),before);assert.equal(h.c.editor.serialize(),text);assert.equal(h.c.isDirty(),true);
});
test('SAVE in flight retains captured full baseline and later custody source stays dirty',async()=>{
 const h=saveHarness();let finish;h.c.desktop.saveDrawing=(text)=>{h.calls.push({text});return new Promise(resolve=>{finish=resolve;});};const pending=h.c.save();assert.equal(typeof finish,'function');ok(h.c.editor.importJSON(clone(F)));finish({ok:true,name:'Saved fixture'});assert.equal(await pending,true);
 assert.deepEqual(JSON.parse(h.calls[0].text),D);assert.deepEqual(JSON.parse(h.c.savedFingerprint),D);same(h.c.editor,F);assert.equal(h.c.isDirty(),true);
});
test('DISCARD refuses after source changes during successful custody Save',async()=>{
 const h=saveHarness();h.c.importedAwaitingSave=true;h.c.desktop.saveDrawing=async text=>{h.calls.push({text});ok(h.c.editor.importJSON(clone(F)));return{ok:true};};assert.equal(await h.c.canDiscard(),false);assert.deepEqual(JSON.parse(h.calls[0].text),D);assert.deepEqual(JSON.parse(h.c.savedFingerprint),D);same(h.c.editor,F);assert.equal(h.c.isDirty(),true);assert.ok(h.logs.some(x=>x.includes('changed while saving')));
});
for(const side of ['current','saved'])test('PRIVACY malformed '+side+' JSON redacts restore and warning diagnostics',()=>{
 const payload='PRIVATE_SENTINEL C:\\fixture-private\\drawing';const cp=checkpoint(D,D,side==='current'?{text:payload}:{savedFingerprint:payload});const h=loaded(cp);reject(h);
 assert.doesNotMatch(JSON.stringify(h.warnings),/PRIVATE_SENTINEL|fixture-private|C:\\\\/);assert.equal(h.c.developmentState.restoreError,'Drawing checkpoint restoration failed.');
});
