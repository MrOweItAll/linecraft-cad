import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import * as importer from '../dwg-import.mjs';
import {root,core,mainHarness,rendererHarness,ordinary,literal,clone,plain,line,editorSnapshot} from './dxf-renderer-harness.mjs';

let folder;test.before(async()=>{folder=await fs.mkdtemp(path.join(root,'work','bound-open-'));});
async function fixture({dirty=false,dxf=false,custody=false,source=null,editor=core.createEditor(literal),fsAdapter=fs}={}){
  const filename=path.join(folder,`${crypto.randomUUID()}.${dxf?'dxf':'linecraft'}`);
  const text=source??(dxf?literal.dxfCustody.capture.source:custody?core.createEditor(literal).serialize():ordinary());await fs.writeFile(filename,text);
  const h=mainHarness({fsAdapter,importer,userData:folder});h.setOpenHook(async()=>({canceled:false,filePaths:[filename]}));
  const initial=editor.serialize();let accepted=await h.adopt(initial);assert.equal(accepted.ok,true);
  h.sendState({dirty,name:'before.linecraft',text:initial,binding:accepted.binding});
  const snapshot=()=>plain(vm.runInContext('({drawingPath,documentState,acceptedText:acceptedDocument.text,binding:acceptedDocument.binding,pending:pendingDocumentAcquisition?.phase??null})',h.context));
  const request=p=>h.invoke('linecraft:document-acquire',p),prepare=()=>request({version:1,action:'prepare',expectedBinding:accepted.binding});
  const r=rendererHarness({editor,binding:null,desktop:{adoptDocument:p=>h.invoke('linecraft:document-adopt',p).then(clone),acquireDocument:p=>request(p).then(clone),saveBoundDocument:p=>h.invoke('linecraft:document-save',p).then(clone),confirmBoundDiscard:p=>h.invoke('linecraft:document-confirm-discard',p).then(clone),setDocumentState:p=>h.sendState(p),openDrawing:()=>assert.fail('Bound Open cannot use legacy route')}});
  r.context.documentTransportBinding=clone(accepted.binding);for(const n of ['save','canDiscard','openDrawing','runAction'])r.load(n);
  Object.assign(r.context,{editorDialogOpen:()=>false,hideToolHelp:()=>{},pendingDevelopmentReload:false});if(dirty)r.context.importedAwaitingSave=true;assert.equal((await r.context.synchronizeDocumentBinding()).ok,true);accepted={ok:true,binding:clone(r.context.documentTransportBinding)};
  return {h,r,filename,text,accepted,prepare,request,snapshot};
}
for(const dxf of [false,true])for(const choice of [0,1,2])test(`actual Open dispatcher dirty choice ${choice}, DXF=${dxf}`,async()=>{
  const {h,r,filename,text,snapshot}=await fixture({dirty:true,dxf});h.setMessageHook(async()=>({response:choice}));const editor=r.context.editor,before=editorSnapshot(editor),result=await r.context.runAction('open');
  assert.equal(result,choice!==2);assert.equal(r.context.documentActionBusy,false);assert.equal(r.context.documentActionLease,null);assert.equal(r.context.editor,editor);
  if(choice===2){assert.deepEqual(editorSnapshot(editor),before);assert.equal(h.effects.some(e=>e[0]==='open-chooser'),false);}
  else{assert.equal(r.context.isDirty(),dxf);assert.equal(snapshot().drawingPath,dxf?null:filename);assert.equal(r.context.documentName,path.basename(filename).replace(/\.dxf$/,'.linecraft'));assert.equal(editor.undo().ok,true);assert.equal(editor.serialize(),before.native);assert.equal(editor.redo().ok,true);}
  assert.equal(await fs.readFile(filename,'utf8'),text);
});
test('bound Open clean native custody preserves original recovery and saved baseline',async()=>{
  const {r,snapshot,filename}=await fixture({custody:true});assert.equal(await r.context.runAction('open'),true);assert.equal(r.context.editor.recoverDXFOriginal().source,literal.dxfCustody.capture.source);assert.equal(r.context.isDirty(),false);assert.equal(snapshot().drawingPath,filename);
});
test('direct dirty main Open refuses before chooser',async()=>{
  const {h,prepare,snapshot}=await fixture({dirty:true}),before=snapshot();h.effects.length=0;assert.equal((await prepare()).ok,false);assert.deepEqual(snapshot(),before);assert.deepEqual(h.effects,[]);
});
for(const phase of ['adopt','validation'])test('Open discard authorization remains required at '+phase,async()=>{
  const {h,prepare,request,accepted,snapshot}=await fixture({dirty:true});h.setMessageHook(async()=>({response:1}));await h.invoke('linecraft:document-confirm-discard',{version:1,binding:accepted.binding});const staged=await prepare();assert.equal(staged.ok,true);const before=snapshot();
  if(phase==='adopt')vm.runInContext('discardAuthorization=null',h.context);else h.setLoadHook(()=>vm.runInContext('discardAuthorization=null',h.context));
  assert.equal((await request({version:1,action:'adopt',ticket:staged.ticket,expectedBinding:accepted.binding,text:staged.text})).ok,false);assert.equal(snapshot().acceptedText,before.acceptedText);assert.equal(snapshot().drawingPath,before.drawingPath);
});
test('bound Open refuses drafts before dispatcher cleanup or chooser',async()=>{
  const {h,r}=await fixture();r.context.ordinaryGripStage={phase:'pressed'};h.effects.length=0;assert.equal(await r.context.runAction('open'),false);assert.deepEqual(r.context.ordinaryGripStage,{phase:'pressed'});assert.deepEqual(h.effects,[]);
});
test('chooser cancellation preserves complete current state and allows explicit retry',async()=>{
  const {h,r,filename}=await fixture();const before=editorSnapshot(r.context.editor);h.setOpenHook(async()=>({canceled:true}));assert.equal(await r.context.runAction('open'),false);assert.deepEqual(editorSnapshot(r.context.editor),before);assert.equal(r.context.documentBindingFailure,null);h.setOpenHook(async()=>({canceled:false,filePaths:[filename]}));assert.equal(await r.context.runAction('open'),true);
});
for(const phase of ['adopt','finish'])test('lost Open '+phase+' reply quarantines without retry',async()=>{
  const {r}=await fixture({dxf:true}),route=r.context.desktop.acquireDocument;let calls=0;r.context.desktop.acquireDocument=async p=>{calls++;const reply=await route(p);if(p.action===phase)throw Error('lost');return reply;};assert.equal(await r.context.runAction('open'),false);assert.equal(r.context.documentBindingFailure,'unknown-delivery');const before=calls;assert.equal(await r.context.runAction('open'),false);assert.equal(calls,before);
});
test('Open completion gap cannot retarget same editor in a newer epoch',async()=>{
  const {h,r}=await fixture(),discard=r.context.canDiscard;let chooser=0;h.setOpenHook(async()=>{chooser++;return {canceled:true};});r.context.canDiscard=async lease=>{const result=await discard(lease);r.context.documentBindingEpoch++;return result;};assert.equal(await r.context.runAction('open'),false);assert.equal(chooser,0);
});

test('Open completion gap cannot retarget same editor with a newer binding',async()=>{
  const {h,r}=await fixture(),discard=r.context.canDiscard;let chooser=0;h.setOpenHook(async()=>{chooser++;return {canceled:true};});r.context.canDiscard=async lease=>{const result=await discard(lease);const replacement=clone(r.context.documentTransportBinding);replacement.generation++;r.context.documentTransportBinding=replacement;r.context.documentBinding=replacement;return result;};assert.equal(await r.context.runAction('open'),false);assert.equal(chooser,0);
});

test('Open discard is rechecked after adoption validation itself awaits',async()=>{
  const {h,prepare,request,accepted,snapshot}=await fixture({dirty:true});h.setMessageHook(async()=>({response:1}));await h.invoke('linecraft:document-confirm-discard',{version:1,binding:accepted.binding});const staged=await prepare();assert.equal(staged.ok,true);const before=snapshot();let loads=0;
  h.setLoadHook(()=>{if(++loads===3)vm.runInContext('discardAuthorization=null',h.context);});
  const reply=await request({version:1,action:'adopt',ticket:staged.ticket,expectedBinding:accepted.binding,text:staged.text});assert.equal(loads,3);assert.equal(reply.ok,false);assert.equal(reply.code,'DOCUMENT_GENERATION_STALE');assert.equal(snapshot().acceptedText,before.acceptedText);assert.equal(snapshot().drawingPath,before.drawingPath);
});

const refusalCode = 'DOCUMENT_ACQUISITION_NO_EDITABLE_CONTENT';
const refusalNotice = 'This DXF contains no supported model-space drawing geometry or paper layout content. The current drawing is still open.';
const openNotices = renderer => renderer.effects.filter(([kind]) => ['log','toast'].includes(kind));
function mtextDXF({elevation=0,normal=[0,0,1]}={}){
  return [
    [0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1015'],[0,'ENDSEC'],
    [0,'SECTION'],[2,'ENTITIES'],[0,'MTEXT'],[5,'30'],[8,'0'],
    [10,12],[20,7],[30,elevation],[40,2],[41,18],[71,5],[1,'SPATIAL NOTE'],
    [210,normal[0]],[220,normal[1]],[230,normal[2]],[0,'ENDSEC'],[0,'EOF'],
  ].flat().join('\n')+'\n';
}
function mixedMtextDXF(placement){
  const line=[0,'LINE',5,'31',8,'0',10,2,20,3,11,9,21,5].join('\n');
  return mtextDXF(placement).replace('0\nMTEXT\n',line+'\n0\nMTEXT\n');
}
function observeProjectionReport(renderer){
  const reports=[];
  Object.assign(renderer.context,{fileOpenOperation:null,fileOpenChecking:false,scheduleFileOpen:()=>{},
    showImportReport:(report,preserved)=>reports.push({report:plain(report),preserved})});
  return reports;
}
test('Bound Open reports omitted MTEXT after successful finish and keeps its exact source',async()=>{
  const {r,text}=await fixture({dxf:true,source:mixedMtextDXF({elevation:5})});
  const reports=observeProjectionReport(r),state=r.context,route=state.desktop.acquireDocument,actions=[];
  state.desktop.acquireDocument=async request=>{
    const reply=await route(request);
    assert.deepEqual(reports,[]);
    actions.push(request.action);
    return reply;
  };
  assert.equal(await state.runAction('open'),true);
  assert.deepEqual(actions,['prepare','adopt','finish']);
  assert.equal(reports.length,1);
  assert.equal(reports[0].preserved,true);
  const report=reports[0].report;
  assert.equal(report.supportedEntities,1);
  assert.equal(report.modelViewports,0);
  assert.equal(report.unsupportedEntities,1);
  assert.deepEqual(report.unsupportedTypes,[{type:'MTEXT',count:1}]);
  assert.ok(report.warnings.some(warning=>warning.message.includes('Non-XY text is unsupported')));
  assert.deepEqual(state.editor.getModelEntities().map(entity=>entity.type),['LINE']);
  assert.equal(state.editor.recoverDXFOriginal().source,text);
});

for(const phase of ['prepare','adopt','finish']){
  test(`DXF projection report stays quiet until lost ${phase} is resolved`,async()=>{
    const {r}=await fixture({dxf:true,source:mixedMtextDXF({elevation:5})});
    const reports=observeProjectionReport(r),state=r.context,route=state.desktop.acquireDocument;
    state.desktop.acquireDocument=async request=>{
      const reply=await route(request);
      if(request.action===phase)throw Error('Synthetic lost reply');
      return reply;
    };
    assert.equal(await state.runAction('open'),false);
    assert.deepEqual(reports,[]);
    assert.equal(state.documentBindingFailure,'unknown-delivery');
    state.desktop.acquireDocument=route;
    assert.equal(await state.runAction('check-acquired-open'),true);
    assert.equal(reports.length,phase==='prepare'?0:1);
    assert.equal(await state.runAction('check-acquired-open'),false);
    assert.equal(reports.length,phase==='prepare'?0:1);
  });
}

test('a malformed projection report blocks adoption without invoking its getter',async()=>{
  const {r}=await fixture({dxf:true,source:mixedMtextDXF({elevation:5})});
  const reports=observeProjectionReport(r),state=r.context,route=state.desktop.acquireDocument;
  const before=editorSnapshot(state.editor),actions=[];
  let reads=0;
  state.desktop.acquireDocument=async request=>{
    actions.push(request.action);
    const reply=await route(request);
    Object.defineProperty(reply.projectionReport.warnings[0],'message',{enumerable:true,get(){reads++;return 'Unexpected';}});
    return reply;
  };
  assert.equal(await state.runAction('open'),false);
  assert.equal(reads,0);
  assert.deepEqual(actions,['prepare']);
  assert.deepEqual(reports,[]);
  assert.deepEqual(editorSnapshot(state.editor),before);
  assert.equal(state.documentBindingFailure,'unacknowledged');
});

test('a stale finish does not display the tentative DXF report',async()=>{
  const {r}=await fixture({dxf:true,source:mixedMtextDXF({elevation:5})});
  const reports=observeProjectionReport(r),state=r.context,route=state.desktop.acquireDocument;
  state.desktop.acquireDocument=async request=>{
    const reply=await route(request);
    if(request.action==='finish')reply.binding.token=crypto.randomUUID();
    return reply;
  };
  assert.equal(await state.runAction('open'),false);
  assert.equal(state.documentBindingFailure,'unacknowledged');
  assert.deepEqual(reports,[]);
});

test('invalid DXF report viewport counts keep the current drawing',async()=>{
  for(const count of [-1,1.5,513]){
    const {r}=await fixture({dxf:true,source:mixedMtextDXF({elevation:5})});
    const reports=observeProjectionReport(r),state=r.context,route=state.desktop.acquireDocument;
    const before=editorSnapshot(state.editor),actions=[];
    state.desktop.acquireDocument=async request=>{
      actions.push(request.action);
      const reply=await route(request);
      if(request.action==='prepare')reply.projectionReport.modelViewports=count;
      return reply;
    };
    assert.equal(await state.runAction('open'),false);
    assert.deepEqual(actions,['prepare']);
    assert.deepEqual(reports,[]);
    assert.deepEqual(editorSnapshot(state.editor),before);
    assert.equal(state.documentBindingFailure,'unacknowledged');
  }
});

test('canceled DXF Open and ordinary native Open have no projection report',async()=>{
  const dxf=await fixture({dxf:true,source:mixedMtextDXF({elevation:5})});
  const canceled=observeProjectionReport(dxf.r);
  dxf.h.setOpenHook(async()=>({canceled:true}));
  assert.equal(await dxf.r.context.runAction('open'),false);
  assert.deepEqual(canceled,[]);
  const native=await fixture({custody:true});
  const nativeReports=observeProjectionReport(native.r);
  assert.equal(await native.r.context.runAction('open'),true);
  assert.deepEqual(nativeReports,[]);
});

for(const [label,placement] of [['tilted',{normal:[0,0.6,0.8]}],['elevated',{elevation:5}]]){
  test(`Bound Open gives an acknowledged refusal for ${label} MTEXT and can open a planar DXF next`,async()=>{
    const editor=core.createEditor();
    line(editor,10);
    line(editor,20);
    assert.equal(editor.undo().ok,true);
    const {h,r,filename,text,snapshot}=await fixture({dirty:true,dxf:true,editor,source:mtextDXF(placement)});
    h.setMessageHook(async()=>({response:1}));
    const before=editorSnapshot(editor),beforeMain=snapshot(),state=r.context;
    const previousBinding=clone(state.documentBinding),previousName=state.documentName,previousFingerprint=state.savedFingerprint;
    const calls=[],route=state.desktop.acquireDocument;
    state.desktop.acquireDocument=async request=>{
      const reply=await route(request);
      calls.push({request,reply});
      return reply;
    };

    assert.equal(await state.runAction('open'),false);
    assert.deepEqual(editorSnapshot(editor),before);
    assert.deepEqual(snapshot(),beforeMain);
    assert.equal(state.documentName,previousName);
    assert.equal(state.savedFingerprint,previousFingerprint);
    assert.equal(state.isDirty(),true);
    assert.equal(await fs.readFile(filename,'utf8'),text);
    assert.deepEqual(calls.map(row=>row.request.action),['prepare']);
    assert.deepEqual(calls[0].reply,{ok:false,code:refusalCode,intent:calls[0].request.intent});
    assert.deepEqual(state.documentBinding,previousBinding);
    assert.equal(state.documentBindingFailure,null);
    assert.equal(h.state().discardAuthorization,null);
    assert.deepEqual(openNotices(r),[['log',refusalNotice,'error'],['toast',refusalNotice]]);

    const planar=path.join(folder,`${crypto.randomUUID()}.dxf`),original=mtextDXF();
    await fs.writeFile(planar,original);
    h.setOpenHook(async()=>({canceled:false,filePaths:[planar]}));
    assert.equal(await state.runAction('open'),true);
    assert.deepEqual(calls.map(row=>row.request.action),['prepare','prepare','adopt','finish']);
    assert.equal(h.effects.filter(([kind])=>kind==='confirm').length,2);
    const [note]=editor.getModelEntities();
    assert.equal(editor.getModelEntities().length,1);
    assert.deepEqual([note.type,note.text,note.position],['MTEXT','SPATIAL NOTE',{x:12,y:7}]);
    assert.equal(editor.recoverDXFOriginal().source,original);
    const adopted=editor.serialize();
    assert.equal(editor.undo().ok,true);
    assert.equal(editor.serialize(),before.native);
    assert.equal(editor.redo().ok,true);
    assert.equal(editor.serialize(),adopted);
    assert.equal(await fs.readFile(planar,'utf8'),original);
    assert.equal(h.effects.some(([kind])=>kind==='write'),false);
  });
}

for(const mode of ['foreign intent','extra field','lost reply','local edit','stale main state','invalid DXF']){
  test(`Bound Open still guards an unsupported-content response with ${mode}`,async()=>{
    const editor=core.createEditor();
    let advanceMainEpoch=null;
    const fsAdapter={open:async(...args)=>{
      const handle=await fs.open(...args);
      advanceMainEpoch?.();
      return handle;
    }};
    const {h,r}=await fixture({dxf:true,editor,fsAdapter,source:mode==='invalid DXF'?'invalid file':mtextDXF({elevation:5})});
    const state=r.context,route=state.desktop.acquireDocument,before=editorSnapshot(editor);
    let calls=0;
    if(mode==='stale main state')advanceMainEpoch=()=>h.newEpoch();
    state.desktop.acquireDocument=async request=>{
      calls++;
      const reply=await route(request);
      if(['stale main state','invalid DXF'].includes(mode))assert.equal(reply.code,'DOCUMENT_ACQUISITION_INVALID');
      if(mode==='foreign intent')return {...reply,intent:crypto.randomUUID()};
      if(mode==='extra field')return {...reply,extra:true};
      if(mode==='lost reply')throw Error('lost reply');
      if(mode==='local edit')line(editor,30);
      return reply;
    };
    assert.equal(await state.runAction('open'),false);
    const failure=mode==='lost reply'?'unknown-delivery':mode==='local edit'?'local-conflict':'unacknowledged';
    assert.equal(state.documentBindingFailure,failure);
    assert.equal(state.documentBinding,null);
    assert.deepEqual(openNotices(r),[]);
    if(mode==='local edit')assert.deepEqual(editor.getModelEntities().map(entity=>entity.start.x),[30]);
    else assert.deepEqual(editorSnapshot(editor),before);
    assert.equal(await state.runAction('open'),false);
    assert.equal(calls,1);
  });
}
