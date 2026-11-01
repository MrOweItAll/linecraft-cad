import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor} from '../core.mjs';
import {importDXF,readDXF} from '../dwg-import.mjs';
import {createScriptingAPI} from '../linecraft-scripting.mjs';

// Independent literal source and acceptance contract, frozen before the repair.
// Autodesk HEADER defines $ACADVER as group 1. Duplicate/malformed rejection
// and the native metadata schema are explicit Linecraft admission policies.
// https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-A85E8E67-27CD-4C59-BE61-4DC9FADBE74A.htm
const pairs=rows=>rows.flat().join('\n')+'\n';
const section=(name,body=[])=>[[0,'SECTION'],[2,name],...body,[0,'ENDSEC']];
const geometry=[[0,'LINE'],[5,'ABCDEF1234567890'],[10,1.0000000000000002],[20,-2.75],[11,10.000000000000002],[21,2.5e-7]];
const file=header=>pairs([...(header===undefined?[]:section('HEADER',header)),...section('ENTITIES',geometry),[0,'EOF']]);
const declaration=version=>[[9,'$ACADVER'],[1,version]];
const metadata=inputVersion=>({schemaVersion:1,inputVersion});
const native=version=>JSON.parse(importDXF(file(declaration(version))).text);
const document=e=>JSON.parse(e.serialize());
const ok=r=>assert.equal(r.ok,true,r.message??r.error);
const checkpoint=e=>({text:e.serialize(),revision:e.state.revision,selection:[...e.state.selectionIds],canUndo:e.canUndo,canRedo:e.canRedo});
const addLine={label:'Add line',steps:[{op:'commands',tokens:['LINE','20,30','25,35','']}]};
function reject(source,code,line){
  const check=error=>{assert.equal(error.name,'DXFParseError');assert.equal(error.code,code);assert.equal(error.diagnostics[0].source.line,line);assert.equal(error.diagnostics[0].source.pair,(line+1)/2);assert.ok(error.message.length<160);return true;};
  assert.throws(()=>readDXF(source),check);
  let candidates=0;assert.throws(()=>importDXF(source,{createEditor(){candidates++;throw Error('Candidate must not be created.');}}),check);assert.equal(candidates,0);
}

test('literal source versions retain full precision and the writer stays AC1027',()=>{
  for(const version of ['AC1009','AC1018','AC1027']){
    const imported=importDXF(file(declaration(version))),e=createEditor(JSON.parse(imported.text));
    assert.deepEqual(e.state.dxfMetadata,metadata(version));assert.equal(imported.report.inputDXFVersion,version);assert.equal(imported.report.inputDXFVersionCoverage,'unverified');
    assert.deepEqual(e.state.entities[0].start,{x:1.0000000000000002,y:-2.75});assert.deepEqual(e.state.entities[0].end,{x:10.000000000000002,y:2.5e-7});
    assert.equal(readDXF(e.exportDXF()).header.$ACADVER.find(([code])=>code===1)[1],'AC1027');
  }
});
test('missing declarations are explicit unknown input versions',()=>{
  for(const header of [undefined,[],[[9,'$INSUNITS'],[70,1]]]){const r=importDXF(file(header));assert.deepEqual(JSON.parse(r.text).dxfMetadata,metadata(null));assert.equal(r.report.inputDXFVersion,null);assert.equal(r.report.inputDXFVersionCoverage,'unverified');}
});
test('comments do not become the declared version and remain ordered',()=>{
  const header=[[9,'$ACADVER'],[999,'AC9999'],[1,'AC1018'],[999,'']];
  assert.deepEqual(readDXF(file(header)).header.$ACADVER,header.slice(1));assert.deepEqual(JSON.parse(importDXF(file(header)).text).dxfMetadata,metadata('AC1018'));
});
test('malformed declaration values fail with bounded diagnostics before candidate creation',()=>{
  for(const value of ['', 'ac1018',' AC1018','AC1018 ','AC101','AC10180','AC10x8','AC10\0x','PRIVATE_VALUE_'.repeat(1000)]){
    const source=file(declaration(value));reject(source,'DXF_ACADVER_INVALID',7);
    try{readDXF(source);}catch(error){assert.ok(!JSON.stringify(error.diagnostics).includes('PRIVATE_VALUE_'));}
  }
});
test('wrong or extra noncomment declaration fields are rejected',()=>{
  for(const code of [3,70]){reject(file([[9,'$ACADVER'],[code,'AC1018']]),'DXF_ACADVER_INVALID',7);reject(file([...declaration('AC1018'),[code,'ignored']]),'DXF_ACADVER_INVALID',9);}
});
test('missing version values point to the variable declaration',()=>{
  for(const tail of [[],[[9,'$INSUNITS'],[70,1]],[[999,'comment']]])reject(file([[9,'$ACADVER'],...tail]),'DXF_ACADVER_INVALID',5);
});
test('repeated group1 values are rejected even when identical',()=>{
  for(const value of ['AC1018','AC1027']){reject(file([...declaration('AC1018'),[1,value]]),'DXF_ACADVER_INVALID',9);reject(file([...declaration('AC1018'),[999,''],[1,value]]),'DXF_ACADVER_INVALID',11);}
});
test('duplicate declarations are rejected within or across HEADER sections',()=>{
  for(const value of ['AC1018','AC1027']){
    reject(file([...declaration('AC1018'),...declaration(value)]),'DXF_ACADVER_DUPLICATE',9);
    reject(pairs([...section('HEADER',declaration('AC1018')),...section('HEADER',declaration(value)),...section('ENTITIES',geometry),[0,'EOF']]),'DXF_ACADVER_DUPLICATE',15);
  }
});
test('unknown syntactic versions survive native reopening and ordinary edits without coverage claims',()=>{
  const r=importDXF(file(declaration('AC9999'))),e=createEditor(JSON.parse(r.text));ok(e.applyRevision(addLine));const reopened=createEditor(document(e));
  assert.deepEqual(reopened.state.dxfMetadata,metadata('AC9999'));assert.equal(r.report.inputDXFVersionCoverage,'unverified');assert.equal(r.report.inputDXFVersion,'AC9999');
});
test('unrelated unknown fields and record groups keep existing parser behavior',()=>{
  const source=pairs([...section('HEADER',[[9,'$FUTURE'],[1,'AC1018'],[1,'duplicate']]),...section('ENTITIES',[[0,'FUTURE'],[9,'$ACADVER'],[1,'not-a-version'],[1,'ordered']]),[0,'EOF']]);
  const parsed=readDXF(source);assert.deepEqual(Object.keys(parsed).sort(),['header','records']);assert.deepEqual(parsed.header.$FUTURE,[[1,'AC1018'],[1,'duplicate']]);assert.deepEqual(parsed.records[0].groups,[[9,'$ACADVER'],[1,'not-a-version'],[1,'ordered']]);
});
test('valid native metadata is cloned and accepts plain or null-prototype records',()=>{
  for(const source of [metadata('AC1018'),metadata(null),Object.assign(Object.create(null),metadata('AC1018'))]){
    const expected={...source},e=createEditor({dxfMetadata:source});source.inputVersion='AC1027';assert.deepEqual(e.state.dxfMetadata,expected);assert.deepEqual(document(e).dxfMetadata,expected);
  }
  const e=createEditor();assert.equal(e.state.dxfMetadata,null);assert.equal(Object.hasOwn(document(e),'dxfMetadata'),false);
});
test('malformed native metadata rejects atomically',()=>{
  const invalid=[undefined,1,'AC1018',[],{}, {schemaVersion:1},{inputVersion:'AC1018'},{...metadata('AC1018'),extra:true},...['1',0,2].map(schemaVersion=>({schemaVersion,inputVersion:'AC1018'})),...[1,{},'', 'ac1018',' AC1018'].map(inputVersion=>({schemaVersion:1,inputVersion}))];
  for(const value of invalid){const raw={dxfMetadata:value},e=createEditor(native('AC1018')),before=checkpoint(e);assert.throws(()=>createEditor(raw),/DXF metadata/);assert.equal(e.importJSON(raw).ok,false);assert.deepEqual(checkpoint(e),before);}
});
test('native descriptors reject without invoking getters or inherited fields',()=>{
  let calls=0;const getter=()=>{calls++;return metadata('AC1018');};
  const cases=[Object.defineProperty({},'dxfMetadata',{enumerable:true,get:getter}),Object.defineProperty({},'dxfMetadata',{value:metadata('AC1018')}),Object.create({dxfMetadata:metadata('AC1018')})];
  for(const key of ['schemaVersion','inputVersion']){
    const access=metadata('AC1018');Object.defineProperty(access,key,{get(){calls++;return key==='schemaVersion'?1:'AC1018';},enumerable:true});cases.push({dxfMetadata:access});
    const hidden=metadata('AC1018');Object.defineProperty(hidden,key,{enumerable:false});cases.push({dxfMetadata:hidden});
  }
  cases.push({dxfMetadata:{...metadata('AC1018'),[Symbol('opaque')]:true}},{dxfMetadata:Object.create(metadata('AC1018'))},{dxfMetadata:new Date(0)});
  for(const raw of cases){const e=createEditor(native('AC1018')),before=checkpoint(e);assert.throws(()=>createEditor(raw),/DXF metadata/);assert.equal(e.importJSON(raw).ok,false);assert.deepEqual(checkpoint(e),before);}
  assert.equal(calls,0);
});
test('native reopen and normalizing settings edit retain provenance through history',()=>{
  const e=createEditor(native('AC1018'));ok(e.updateDrawingSettings({units:'in'}));assert.deepEqual(e.state.dxfMetadata,metadata('AC1018'));ok(e.undo());ok(e.redo());
  assert.deepEqual(createEditor(document(e)).state.dxfMetadata,metadata('AC1018'));
});
test('metadata-only replacement creates one reversible document revision',()=>{
  const e=createEditor(native('AC1018')),next=document(e),rev=e.state.revision;next.dxfMetadata=metadata('AC1027');const r=e.importJSON(next);ok(r);assert.equal(r.changed,true);assert.equal(e.state.revision,rev+1);
  ok(e.undo());assert.deepEqual(e.state.dxfMetadata,metadata('AC1018'));assert.equal(e.canUndo,false);ok(e.redo());assert.deepEqual(e.state.dxfMetadata,metadata('AC1027'));
});
test('absent and null native fields clear provenance without stale restore',()=>{
  for(const explicit of [false,true]){const e=createEditor(native('AC1018')),next=document(e);if(explicit)next.dxfMetadata=null;else delete next.dxfMetadata;ok(e.importJSON(next));assert.equal(e.state.dxfMetadata,null);assert.equal(Object.hasOwn(document(e),'dxfMetadata'),false);ok(e.undo());assert.deepEqual(e.state.dxfMetadata,metadata('AC1018'));ok(e.redo());assert.equal(e.state.dxfMetadata,null);}
  const e=createEditor({dxfMetadata:metadata(null)});assert.deepEqual(createEditor(document(e)).state.dxfMetadata,metadata(null));
});
test('staged revisions preserve metadata with one grouped Undo/Redo',()=>{
  const e=createEditor(native('AC1018')),before=e.serialize(),r=e.applyRevision(addLine);ok(r);assert.equal(r.changes.documentFields.includes('dxfMetadata'),false);assert.deepEqual(e.state.dxfMetadata,metadata('AC1018'));const after=e.serialize();ok(e.undo());assert.equal(e.serialize(),before);ok(e.redo());assert.equal(e.serialize(),after);
});
test('dry run, failed revision and no-op preserve metadata and existing redo history',()=>{
  for(const value of [null,metadata(null),metadata('AC1018')]){
    const e=createEditor({...native('AC1018'),dxfMetadata:value});assert.deepEqual(e.state.dxfMetadata,value);ok(e.applyRevision(addLine));ok(e.undo());const before=checkpoint(e);
    ok(e.applyRevision({...addLine,dryRun:true}));assert.deepEqual(checkpoint(e),before);assert.deepEqual(e.state.dxfMetadata,value);
    const bad=e.applyRevision({...addLine,steps:[...addLine.steps,{op:'radius',id:'missing',radius:-1}]});assert.equal(bad.ok,false);assert.deepEqual(checkpoint(e),before);assert.deepEqual(e.state.dxfMetadata,value);
    ok(e.applyRevision({label:'Selection only',steps:[{op:'select',ids:[e.state.entities[0].id]}]}));assert.deepEqual(checkpoint(e),before);assert.deepEqual(e.state.dxfMetadata,value);
  }
});
test('metadata-only changes invalidate a previously issued scripting token',async()=>{
  const e=createEditor(native('AC1018')),api=createScriptingAPI({getEditor:()=>e}),description=await api.request({version:1,method:'describe'});ok(description);
  const next=document(e);next.dxfMetadata=metadata('AC1027');ok(e.importJSON(next));const before=checkpoint(e);
  const response=await api.request({version:1,method:'apply',requestId:'source-version-stale',params:{baseToken:description.baseToken,...addLine}});assert.equal(response.ok,false);assert.match(response.error,/Stale/);assert.deepEqual(checkpoint(e),before);
});
