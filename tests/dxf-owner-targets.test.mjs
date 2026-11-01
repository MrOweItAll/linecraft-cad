import test from 'node:test';
import assert from 'node:assert/strict';
import * as dxf from '../dwg-import.mjs';

// Independent literal owner/type expectations frozen before implementation.
const text=p=>p.flat().join('\n')+'\n';
const section=(name,p)=>[[0,'SECTION'],[2,name],...p,[0,'ENDSEC']];
const file=(sections,version='AC1018')=>text([...(version===null?[]:section('HEADER',[[9,'$ACADVER'],[1,version]])),...sections.flatMap(([n,p])=>section(n,p)),[0,'EOF']]);
const line=(id,fields=[])=>[[0,'LINE'],[5,id],...fields,[100,'AcDbEntity'],[100,'AcDbLine']];
const block=(id,fields=[])=>[[0,'BLOCK_RECORD'],[5,id],...fields,[100,'AcDbSymbolTableRecord'],[100,'AcDbBlockTableRecord']];
const source=file([['ENTITIES',line('000a',[[330,'b']])],['TABLES',[...block('B',[[330,'C']]),[2,'MODEL'],[340,'D']]]]);
const analyze=(sections,version)=>dxf.analyzeDXFOwnerTargets(file(sections,version));
const codes=a=>a.diagnostics.map(d=>d.code);
const owner=(record,entry,status,targetRecord=null)=>({record,entry,status,targetRecord});

test('old APIs retain the three-profile opaque BLOCK_RECORD contract',()=>{
 const i=dxf.indexDXFReferences(source),g=dxf.analyzeDXFGraph(source);assert.equal(i.format,'LinecraftDXFReferenceIndex/1');assert.deepEqual(i.records.map(r=>r.profile),['AC1018/ENTITIES/LINE',null]);assert.deepEqual(i.entries.map(e=>e.role),['identity','owner-backlink','unresolved','unresolved','unresolved']);assert.equal(g.observations[1].status,'unobserved-target');assert.equal(g.graphAdmission,'blocked');
});
test('literal forward BLOCK_RECORD target and extended index are explicit',()=>{
 const a=dxf.analyzeDXFOwnerTargets(source);assert.deepEqual(a.owners,[owner(0,1,'observed-block-record-target',1)]);assert.equal(a.index.format,'LinecraftDXFOwnerReferenceIndex/1');assert.deepEqual(a.index.records,[{section:1,type:'LINE',startPair:7,endPair:11,profile:'AC1018/ENTITIES/LINE'},{section:2,type:'BLOCK_RECORD',startPair:15,endPair:21,profile:'AC1018/TABLES/BLOCK_RECORD'}]);
 assert.deepEqual(a.index.entries.map(e=>[e.pair,e.record,e.code,e.raw,e.role,e.contextPair]),[[8,0,5,'000a','identity',null],[9,0,330,'b','owner-backlink',null],[16,1,5,'B','identity',null],[17,1,330,'C','owner-backlink',null],[21,1,340,'D','unresolved',19]]);
 assert.deepEqual(a.observations.map(o=>[o.canonical,o.status,o.targetRecord,o.targetCount]),[['A','identity',null,0],['B','observed-match',1,1],['B','identity',null,0],['C','unobserved-target',null,0],[null,'unresolved-role',null,0]]);
 assert.deepEqual(a.diagnostics,[{code:'DXF_GRAPH_INCOMPLETE',source:null},{code:'DXF_GRAPH_TARGET_UNOBSERVED',source:{pair:18,line:35,record:1}},{code:'DXF_GRAPH_ROLE_UNRESOLVED',source:{pair:22,line:43,record:1}}]);
});
test('exact API and owner keysets carry no accepted editing graph',()=>{
 const a=dxf.analyzeDXFOwnerTargets(source);assert.deepEqual(Object.keys(a).sort(),['diagnosticCount','diagnostics','diagnosticsTruncated','format','graphAdmission','graphValidation','index','observations','owners']);assert.equal(a.format,'LinecraftDXFOwnerTargets/1');assert.equal(a.graphValidation,'partial-owner-types-only');assert.equal(a.graphAdmission,'blocked');assert.deepEqual(Object.keys(a.owners[0]).sort(),['entry','record','status','targetRecord']);assert.equal(a.diagnosticCount,3);assert.equal(a.diagnosticsTruncated,false);
});
test('missing owner gets a numeric record-start finding',()=>{
 const a=analyze([['ENTITIES',line('A')]]);assert.deepEqual(a.owners,[owner(0,null,'missing-owner')]);assert.deepEqual(a.diagnostics,[{code:'DXF_GRAPH_INCOMPLETE',source:null},{code:'DXF_OWNER_MISSING',source:{pair:8,line:15,record:0}}]);
});
test('duplicate equal owner fields are cardinality failure rather than first-wins',()=>{
 const a=analyze([['ENTITIES',line('A',[[330,'B'],[330,'b']])],['TABLES',block('B')]]);assert.deepEqual(a.owners,[owner(0,null,'multiple-owners')]);assert.deepEqual(a.diagnostics,[{code:'DXF_GRAPH_INCOMPLETE',source:null},{code:'DXF_OWNER_MULTIPLE',source:{pair:8,line:15,record:0}}]);
});
test('different multiple owner fields are not silently selected',()=>{
 const a=analyze([['ENTITIES',line('A',[[330,'B'],[330,'C']])],['TABLES',[...block('B'),...block('C')]]]);assert.deepEqual(a.owners,[owner(0,null,'multiple-owners')]);assert.equal(codes(a).at(-1),'DXF_OWNER_MULTIPLE');
});
test('wrong LINE target is distinguished from spelling match and missing target owner',()=>{
 const a=analyze([['ENTITIES',[...line('A',[[330,'B']]),...line('B')]]]);assert.deepEqual(a.owners,[owner(0,1,'wrong-target-type',1),owner(1,null,'missing-owner')]);assert.deepEqual(a.diagnostics,[{code:'DXF_GRAPH_INCOMPLETE',source:null},{code:'DXF_OWNER_TARGET_TYPE',source:{pair:10,line:19,record:0}},{code:'DXF_OWNER_MISSING',source:{pair:13,line:25,record:1}}]);
});
test('DIMSTYLE and XRECORD identities are known wrong owner types',()=>{
 for(const [space,record] of [['TABLES',[[0,'DIMSTYLE'],[105,'B']]],['OBJECTS',[[0,'XRECORD'],[5,'B'],[100,'AcDbXrecord']]]]){const a=analyze([['ENTITIES',line('A',[[330,'B']])],[space,record]]);assert.deepEqual(a.owners,[owner(0,1,'wrong-target-type',1)]);assert.equal(codes(a).at(-1),'DXF_OWNER_TARGET_TYPE');}
});
test('same canonical identity across BLOCK_RECORD and LINE is ambiguous before type',()=>{
 const a=analyze([['ENTITIES',[...line('A',[[330,'000b']]),...line('B',[[330,'C']])]],['TABLES',[...block('b'),...block('C')]]]);assert.equal(a.owners[0].status,'ambiguous-target');assert.equal(a.owners[0].targetRecord,null);assert.equal(a.observations[1].targetCount,2);assert.equal(a.owners[1].status,'observed-block-record-target');assert.ok(!codes(a).includes('DXF_OWNER_TARGET_TYPE'));
});
test('duplicate BLOCK_RECORD identities across sections remain ambiguous',()=>{
 const a=analyze([['TABLES',block('B')],['ENTITIES',line('A',[[330,'b']])],['TABLES',block('000B')]]);assert.deepEqual(a.owners,[owner(1,2,'ambiguous-target')]);assert.equal(a.observations[2].targetCount,2);
});
test('unobserved owner is not asserted dangling',()=>{
 const a=analyze([['ENTITIES',line('A',[[330,'B']])]]);assert.deepEqual(a.owners,[owner(0,1,'unobserved-target')]);assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE','DXF_GRAPH_TARGET_UNOBSERVED']);
});
test('zero owner is unverified and never substituted or accepted',()=>{
 const a=analyze([['ENTITIES',line('A',[[330,'000']])],['TABLES',block('0')]]);assert.deepEqual(a.owners,[owner(0,1,'null-unverified')]);assert.equal(a.index.entries[1].raw,'000');assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE','DXF_GRAPH_NULL_UNVERIFIED','DXF_GRAPH_IDENTITY_ZERO']);
});
test('malformed owner and target identities retain strict lexical policy',()=>{
 for(const raw of [' B','B ','0xB','G','FFFFFFFFFFFFFFFFF','PRIVATE_TARGET']){const a=analyze([['ENTITIES',line('A',[[330,raw]])],['TABLES',block('B')]]);assert.deepEqual(a.owners,[owner(0,1,'invalid-lexeme')]);assert.equal(a.index.entries[1].raw,raw);}
 const a=analyze([['ENTITIES',line('A',[[330,'B']])],['TABLES',block(' B')]]);assert.equal(a.owners[0].status,'unobserved-target');
});
test('adjacent64-bit targets and leading-zero case equality remain exact',()=>{
 const a=analyze([['ENTITIES',[...line('A',[[330,'fffffffffffffffe']]),...line('C',[[330,'FFFFFFFFFFFFFFFF']])]],['TABLES',[...block('FFFFFFFFFFFFFFFE'),...block('FFFFFFFFFFFFFFFF')]]]);assert.deepEqual(a.owners,[owner(0,1,'observed-block-record-target',2),owner(1,3,'observed-block-record-target',3)]);assert.notEqual(a.observations[1].canonical,a.observations[3].canonical);
});
test('nested reactor330 and extension dictionary360 do not satisfy main owner',()=>{
 const a=analyze([['ENTITIES',line('A',[[102,'{ACAD_REACTORS'],[330,'B'],[102,'}'],[102,'{ACAD_XDICTIONARY'],[360,'B'],[102,'}']])],['TABLES',block('B')]]);assert.deepEqual(a.owners,[owner(0,null,'missing-owner')]);assert.equal(codes(a).at(-1),'DXF_OWNER_MISSING');
});
test('reactor and ordinary owner have independent types and no false multiplicity',()=>{
 const a=analyze([['ENTITIES',line('A',[[330,'B'],[102,'{ACAD_REACTORS'],[330,'C'],[102,'}']])],['TABLES',block('B')],['OBJECTS',[[0,'XRECORD'],[5,'C']]]]);assert.deepEqual(a.owners,[owner(0,1,'observed-block-record-target',1)]);assert.ok(!codes(a).includes('DXF_OWNER_TARGET_TYPE'));
});
test('subclass330 and XDATA1005 cannot satisfy main owner',()=>{
 const a=analyze([['ENTITIES',[...line('A'),[330,'B'],[1001,'APP'],[1005,'B']]],['TABLES',block('B')]]);assert.deepEqual(a.owners,[owner(0,null,'missing-owner')]);assert.equal(a.index.entries[1].role,'unresolved');assert.equal(a.index.entries[2].role,'xdata-handle');
});
test('unknown102 and unknown subclass tails cannot reopen owner context',()=>{
 for(const fields of [[[102,'{PRIVATE'],[330,'B'],[102,'}']],[[100,'AcDbFuture'],[330,'B'],[100,'AcDbEntity'],[330,'B']]]){const a=analyze([['ENTITIES',[[0,'LINE'],[5,'A'],...fields]],['TABLES',block('B')]]);assert.deepEqual(a.owners,[owner(0,null,'missing-owner')]);}
});
test('BLOCK_RECORD own330 remains generic and its340 is not promoted',()=>{
 const a=analyze([['ENTITIES',line('A',[[330,'B']])],['TABLES',[...block('B',[[330,'A']]),[340,'A']]]]);assert.deepEqual(a.owners,[owner(0,1,'observed-block-record-target',1)]);assert.equal(a.observations[3].status,'observed-match');assert.equal(a.index.entries[4].role,'unresolved');assert.equal(a.observations[4].status,'unresolved-role');assert.equal(a.graphAdmission,'blocked');
});
test('BLOCK_RECORD opaque tail retains preamble identity without validating its payload',()=>{
 const a=analyze([['ENTITIES',line('A',[[330,'B']])],['TABLES',[[0,'BLOCK_RECORD'],[5,'B'],[100,'AcDbFuture'],[102,'{UNBALANCED'],[5,'A'],[330,'A']]]]);assert.deepEqual(a.owners,[owner(0,1,'observed-block-record-target',1)]);assert.ok(a.index.entries.slice(3).every(e=>e.role==='unresolved'));assert.equal(a.graphAdmission,'blocked');
});
test('wrong section and unprofiled record cannot supply trusted BLOCK_RECORD identity',()=>{
 for(const record of [[[0,'BLOCK_RECORD'],[5,'B']],[[0,'VENDOR'],[5,'B']]]){const a=analyze([['ENTITIES',line('A',[[330,'B']])],['OBJECTS',record]]);assert.equal(a.owners[0].status,'unobserved-target');assert.equal(a.index.records[1].profile,null);}
});
test('absent and other versions never infer owner rows or new profile identities',()=>{
 for(const version of [null,'AC1027','AC1032']){const a=analyze([['ENTITIES',line('A',[[330,'B']])],['TABLES',block('B')]],version);assert.deepEqual(a.owners,[]);assert.ok(a.index.records.every(r=>r.profile===null));assert.equal(a.graphAdmission,'blocked');}
});
test('BLOCKS LINE and non-LINE entities do not acquire this owner rule',()=>{
 const a=analyze([['BLOCKS',line('A',[[330,'B']])],['ENTITIES',[[0,'CIRCLE'],[5,'C'],[330,'B']]],['TABLES',block('B')]]);assert.deepEqual(a.owners,[]);assert.ok(!codes(a).includes('DXF_OWNER_MISSING'));
});
test('new profile refuses malformed contexts while old APIs and capture still succeed',()=>{
 const raw=file([['TABLES',[[0,'BLOCK_RECORD'],[5,'B'],[102,'{PRIVATE']]]]);assert.equal(dxf.captureDXFSource(raw).source,raw);assert.equal(dxf.indexDXFReferences(raw).records[0].profile,null);assert.ok(dxf.analyzeDXFGraph(raw));assert.throws(()=>dxf.analyzeDXFOwnerTargets(raw),e=>e.code==='DXF_INDEX_CONTEXT'&&!Object.hasOwn(e,'index'));
});
test('multiple new-profile identities refuse without affecting ordinary read',()=>{
 const raw=file([['TABLES',[[0,'BLOCK_RECORD'],[5,'B'],[5,'C']]]]);assert.ok(dxf.readDXF(raw));assert.ok(dxf.indexDXFReferences(raw));assert.throws(()=>dxf.analyzeDXFOwnerTargets(raw),e=>e.code==='DXF_INDEX_IDENTITY');
});
test('diagnostic128/129 boundary combines graph and owner findings without losing rows',()=>{
 for(const [n,count,truncated] of [[127,128,false],[128,129,true]]){const records=[];for(let i=1;i<=n;i++)records.push(...line(i.toString(16)));const a=analyze([['ENTITIES',records]]);assert.equal(a.owners.length,n);assert.equal(a.diagnostics.length,128);assert.equal(a.diagnosticCount,count);assert.equal(a.diagnosticsTruncated,truncated);assert.ok(a.owners.every(o=>o.status==='missing-owner'));}
});
test('large ambiguous fan-in stays counted without expanded target lists',()=>{
 const entities=[],tables=[];for(let i=0;i<1000;i++){entities.push(...line((i+256).toString(16),[[330,'B']]));tables.push(...block('B'));}const a=analyze([['ENTITIES',entities],['TABLES',tables]]);assert.equal(a.owners.length,1000);assert.ok(a.owners.every(o=>o.status==='ambiguous-target'&&o.targetRecord===null));assert.equal(a.diagnosticCount,2001);assert.equal(a.diagnostics.length,128);assert.equal(a.observations[1].targetCount,1000);
});
test('diagnostics are numeric/static and never leak private values or names',()=>{
 const a=analyze([['ENTITIES',line('PRIVATE_SECRET',[[330,'PRIVATE_TARGET']])],['TABLES',[[0,'VENDOR_PRIVATE'],[5,'PRIVATE_HANDLE']]]]);assert.ok(!JSON.stringify(a.diagnostics).includes('PRIVATE'));for(const d of a.diagnostics)if(d.source)assert.ok(Object.values(d.source).every(Number.isSafeInteger));
});
test('capture limits and hostile options remain atomic without getter invocation',()=>{
 for(const [limits,code] of [[{maxBytes:1},'DXF_CAPTURE_BYTE_LIMIT'],[{maxPairs:1},'DXF_CAPTURE_PAIR_LIMIT'],[{maxSections:1},'DXF_CAPTURE_SECTION_LIMIT']])assert.throws(()=>dxf.analyzeDXFOwnerTargets(source,limits),e=>e.code===code&&!Object.hasOwn(e,'index'));
 let calls=0;assert.throws(()=>dxf.analyzeDXFOwnerTargets(source,{get maxPairs(){calls++;return 1;}}),e=>e.code==='DXF_CAPTURE_LIMITS');assert.equal(calls,0);
});
test('caller-owned results are rejected and mutation cannot affect later calls',()=>{
 const a=dxf.analyzeDXFOwnerTargets(source);for(const obj of [a,a.index,dxf.indexDXFReferences(source)])assert.throws(()=>dxf.analyzeDXFOwnerTargets(obj),e=>e.code==='DXF_INPUT_LIMIT');a.owners[0].status='VALID';a.index.entries[0].raw='BAD';a.diagnostics.length=0;const b=dxf.analyzeDXFOwnerTargets(source);assert.deepEqual(b.owners,[owner(0,1,'observed-block-record-target',1)]);assert.equal(b.index.entries[0].raw,'000a');assert.equal(b.diagnosticCount,3);assert.equal(b.graphAdmission,'blocked');
});

test('BLOCK_RECORD missing preamble identity cannot satisfy an owner by name',()=>{
 const a=analyze([['ENTITIES',line('A',[[330,'B']])],['TABLES',[[0,'BLOCK_RECORD'],[100,'AcDbSymbolTableRecord'],[100,'AcDbBlockTableRecord'],[2,'B']]]]);assert.deepEqual(a.owners,[owner(0,1,'unobserved-target')]);assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE','DXF_GRAPH_IDENTITY_MISSING','DXF_GRAPH_TARGET_UNOBSERVED']);assert.equal(a.index.entries.length,2);
});
test('already-truncated graph still counts later owner findings without replacing retained diagnostics',()=>{
 const records=[];for(let i=0;i<200;i++)records.push(...line('A'));const a=analyze([['ENTITIES',records]]);assert.equal(a.diagnosticCount,401);assert.equal(a.diagnostics.length,128);assert.equal(a.diagnosticsTruncated,true);assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE',...Array(127).fill('DXF_GRAPH_IDENTITY_DUPLICATE')]);assert.equal(a.owners.length,200);assert.ok(a.owners.every(o=>o.status==='missing-owner'));
});
test('combined graph and owner findings cross the cap in deterministic phase order',()=>{
 const records=[];for(let i=0;i<65;i++)records.push(...line('A'));const a=analyze([['ENTITIES',records]]);assert.equal(a.diagnosticCount,131);assert.equal(a.diagnostics.length,128);assert.equal(a.diagnosticsTruncated,true);assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE',...Array(65).fill('DXF_GRAPH_IDENTITY_DUPLICATE'),...Array(62).fill('DXF_OWNER_MISSING')]);assert.equal(a.owners.length,65);
});
