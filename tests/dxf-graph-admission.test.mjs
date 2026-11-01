import test from 'node:test';
import assert from 'node:assert/strict';
import * as dxf from '../dwg-import.mjs';

// Literal fixtures and results frozen independently before implementation.
const text=p=>p.flat().join('\n')+'\n';
const section=(n,p)=>[[0,'SECTION'],[2,n],...p,[0,'ENDSEC']];
const file=(p,{version='AC1018',space='ENTITIES'}={})=>text([...(version===null?[]:section('HEADER',[[9,'$ACADVER'],[1,version]])),...section(space,p),[0,'EOF']]);
const run=(p,o)=>dxf.analyzeDXFGraph(file(p,o));
const line=(id,refs=[])=>[[0,'LINE'],...(id===null?[]:[[5,id]]),...refs];
const project=a=>a.observations.map(o=>[o.entry,o.canonical,o.status,o.targetRecord,o.targetCount]);
const codes=a=>a.diagnostics.map(d=>d.code);
const fixture=[...line('000a',[[330,'b'],[102,'{ACAD_REACTORS'],[330,'000C'],[102,'}'],[102,'{ACAD_XDICTIONARY'],[360,'D'],[102,'}'],[1001,'APP'],[1005,'0000'],[1005,'A']]),...line('B'),...line('c')];

test('literal forward lookup and field-specific null observations',()=>{
 const a=run(fixture);assert.deepEqual(project(a),[[0,'A','identity',null,0],[1,'B','observed-match',1,1],[2,'C','observed-match',2,1],[3,'D','unobserved-target',null,0],[4,'0','null',null,0],[5,'A','observed-match',0,1],[6,'B','identity',null,0],[7,'C','identity',null,0]]);
 assert.deepEqual(a.diagnostics,[{code:'DXF_GRAPH_INCOMPLETE',source:null},{code:'DXF_GRAPH_TARGET_UNOBSERVED',source:{pair:15,line:29,record:0}}]);
});
test('versioned keysets expose no accepted graph or edit authority',()=>{
 const a=run(fixture);assert.equal(a.format,'LinecraftDXFGraphAnalysis/1');assert.equal(a.graphValidation,'partial-observations-only');assert.equal(a.graphAdmission,'blocked');assert.deepEqual(Object.keys(a).sort(),['diagnosticCount','diagnostics','diagnosticsTruncated','format','graphAdmission','graphValidation','index','observations']);
 for(const o of a.observations)assert.deepEqual(Object.keys(o).sort(),['canonical','entry','status','targetCount','targetRecord']);
 assert.equal(a.diagnosticCount,2);assert.equal(a.diagnosticsTruncated,false);
});
test('index projection and exact raw source remain unchanged',()=>{
 const source=file(fixture),a=dxf.analyzeDXFGraph(source);assert.deepEqual(a.index,dxf.indexDXFReferences(source));assert.equal(a.index.capture.source,source);assert.equal(a.index.graphValidation,'not-performed');assert.equal(a.index.entries[0].raw,'000a');
});
test('adjacent full-precision 64-bit handles stay distinct',()=>{
 const a=run([...line('FFFFFFFFFFFFFFFE',[[330,'ffffffffffffffff']]),...line('FFFFFFFFFFFFFFFF'),...line('1000000000000001',[[330,'1000000000000002']]),...line('1000000000000002')]);
 assert.deepEqual(a.observations.filter(o=>o.targetRecord!==null).map(o=>[o.canonical,o.targetRecord]),[['FFFFFFFFFFFFFFFF',1],['1000000000000002',3]]);assert.ok(a.observations.every(o=>typeof o.canonical==='string'));assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE']);
});
test('case and leading-zero equality finds every duplicate and ambiguous target',()=>{
 const a=run([...line('a',[[330,'000A']]),...line('000A'),...line('b',[[330,'A']])]);assert.deepEqual(project(a),[[0,'A','duplicate-identity',null,0],[1,'A','ambiguous-target',null,2],[2,'A','duplicate-identity',null,0],[3,'B','identity',null,0],[4,'A','ambiguous-target',null,2]]);
 assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE','DXF_GRAPH_IDENTITY_DUPLICATE','DXF_GRAPH_TARGET_AMBIGUOUS','DXF_GRAPH_IDENTITY_DUPLICATE','DXF_GRAPH_TARGET_AMBIGUOUS']);
});
test('duplicate identity across section occurrences is still ambiguous',()=>{
 const source=text([...section('HEADER',[[9,'$ACADVER'],[1,'AC1018']]),...section('ENTITIES',line('A')), ...section('ENTITIES',line('000a',[[330,'A']])),[0,'EOF']]);assert.deepEqual(dxf.analyzeDXFGraph(source).observations.map(o=>o.status),['duplicate-identity','duplicate-identity','ambiguous-target']);
});
test('identity zero is never registered as a target',()=>{
 const a=run([...line('0000',[[330,'0'],[1001,'APP'],[1005,'0']]),...line('0')]);assert.deepEqual(project(a),[[0,'0','zero-forbidden',null,0],[1,'0','null-unverified',null,0],[2,'0','null',null,0],[3,'0','zero-forbidden',null,0]]);
});
test('owner reactor and extension dictionary zero remain unverified individually',()=>{
 const a=run(line('A',[[330,'0'],[102,'{ACAD_REACTORS'],[330,'000'],[102,'}'],[102,'{ACAD_XDICTIONARY'],[360,'0'],[102,'}']]));assert.deepEqual(a.observations.slice(1).map(o=>o.status),['null-unverified','null-unverified','null-unverified']);assert.equal(codes(a).filter(c=>c==='DXF_GRAPH_NULL_UNVERIFIED').length,3);
});
test('strict lexical policy rejects whitespace prefixes signs unicode and oversize handles',()=>{
 for(const raw of ['', ' A','A ','\tA','+A','-A','0xA','A_A','G','Ａ','10000000000000000','00000000000000000']){const a=run(line(raw,[[330,raw]]));assert.deepEqual(a.observations.map(o=>[o.canonical,o.status]),[[null,'invalid-lexeme'],[null,'invalid-lexeme']],raw);assert.equal(a.index.entries[0].raw,raw);}
});
test('nonzero one-digit and padded16-digit handles are accepted lexically',()=>{
 const a=run([...line('1'),...line('000000000000000a',[[330,'1']])]);assert.deepEqual(a.observations.map(o=>o.canonical),['1','A','1']);assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE']);
});
test('missing known identity is diagnosed without synthesizing a node',()=>{
 const a=run(line(null,[[330,'A']]));assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE','DXF_GRAPH_IDENTITY_MISSING','DXF_GRAPH_TARGET_UNOBSERVED']);assert.deepEqual(a.diagnostics[1].source,{pair:8,line:15,record:0});
});
test('DIMSTYLE105 is identity and DIMSTYLE5 stays an ordinary name',()=>{
 const a=run([[0,'DIMSTYLE'],[105,'a'],[5,'PRIVATE_NAME'],[330,'A']],{space:'TABLES'});assert.deepEqual(project(a),[[0,'A','identity',null,0],[1,'A','observed-match',0,1]]);
});
test('unknown record handle never supplies a target or duplicate',()=>{
 const a=run([...line('A',[[330,'B']]),[0,'VENDOR'],[5,'B'],[330,'A']]);assert.deepEqual(project(a),[[0,'A','identity',null,0],[1,'B','unobserved-target',null,0],[2,null,'unresolved-role',null,0],[3,null,'unresolved-role',null,0]]);assert.equal(codes(a)[1],'DXF_GRAPH_PROFILE_UNRESOLVED');
});
test('unknown or absent version keeps every role unresolved',()=>{
 for(const version of [null,'AC1027','AC1032']){const a=run(line('A',[[330,'A']]),{version});assert.ok(a.observations.every(o=>o.status==='unresolved-role'&&o.canonical===null));assert.equal(a.graphAdmission,'blocked');assert.equal(codes(a)[1],'DXF_GRAPH_PROFILE_UNRESOLVED');}
});
test('opaque controls and arbitrary encodings are never lexically promoted',()=>{
 const a=run(line('A',[[102,'{VENDOR'],[330,'A'],[5,'PRIVATE'],[102,'}'],[320,'A'],[480,'A'],[100,'AcDbEntity'],[100,'AcDbLine'],[330,'A']]));assert.ok(a.observations.slice(1).every(o=>o.status==='unresolved-role'&&o.canonical===null));
});
test('XRECORD preamble can match while its payload remains opaque',()=>{
 const a=run([[0,'XRECORD'],[5,'A'],[330,'A'],[100,'AcDbXrecord'],[330,'A'],[360,'0'],[5,'A']],{space:'OBJECTS'});assert.deepEqual(a.observations.map(o=>o.status),['identity','observed-match','unresolved-role','unresolved-role','unresolved-role']);
});
test('bad lexical identities cannot satisfy later references',()=>{
 const a=run([...line(' A '),...line('B',[[330,'A']])]);assert.equal(a.observations[2].status,'unobserved-target');assert.equal(a.observations[2].targetCount,0);
});
test('observed owner matches do not validate class ownership self-links or cycles',()=>{
 const a=run([...line('A',[[330,'B']]),...line('B',[[330,'A'],[102,'{ACAD_XDICTIONARY'],[360,'B'],[102,'}']])]);assert.equal(a.graphAdmission,'blocked');assert.equal(a.graphValidation,'partial-observations-only');assert.equal(a.observations.filter(o=>o.status==='observed-match').length,3);
});
test('empty and out-of-record-only inputs never gain graph admission',()=>{
 for(const source of [text([[0,'EOF']]),text([...section('PRIVATE',[[5,'A'],[330,'B']]),[0,'EOF']])]){const a=dxf.analyzeDXFGraph(source);assert.deepEqual(a.observations,[]);assert.deepEqual(a.diagnostics,[{code:'DXF_GRAPH_INCOMPLETE',source:null}]);assert.equal(a.graphAdmission,'blocked');}
});
test('diagnostics contain only static codes and numeric locations, never private values',()=>{
 const a=run([...line('PRIVATE_PATH_PASSWORD',[[330,'PRIVATE_TARGET']]),[0,'PRIVATE_RECORD'],[5,'PRIVATE_HANDLE']]);assert.ok(!JSON.stringify(a.diagnostics).includes('PRIVATE'));for(const d of a.diagnostics){assert.deepEqual(Object.keys(d).sort(),['code','source']);if(d.source)assert.ok(Object.values(d.source).every(Number.isSafeInteger));}
});
test('diagnostics cap at128 but retain full count and all observations',()=>{
 const p=line('A',Array.from({length:300},()=>[330,'B'])),a=run(p);assert.equal(a.diagnostics.length,128);assert.equal(a.diagnosticCount,301);assert.equal(a.diagnosticsTruncated,true);assert.equal(a.observations.length,301);assert.equal(a.diagnostics[127].source.pair,136);
});
test('large duplicate fan-in returns counts without expanded target arrays',()=>{
 const p=[];for(let n=0;n<2000;n++)p.push(...line('A',[[330,'A']]));const a=run(p);assert.equal(a.observations.length,4000);assert.ok(a.observations.filter(o=>o.status==='ambiguous-target').every(o=>o.targetCount===2000&&o.targetRecord===null));assert.equal(a.diagnosticCount,4001);assert.equal(a.diagnostics.length,128);
});
test('tight capture limits fail atomically through the unchanged parser',()=>{
 const source=file(fixture);assert.throws(()=>dxf.analyzeDXFGraph(source,{maxPairs:1}),e=>e.code==='DXF_CAPTURE_PAIR_LIMIT'&&!Object.hasOwn(e,'index'));assert.throws(()=>dxf.analyzeDXFGraph(source,{maxBytes:1}),e=>e.code==='DXF_CAPTURE_BYTE_LIMIT');assert.throws(()=>dxf.analyzeDXFGraph(source,{maxSections:1}),e=>e.code==='DXF_CAPTURE_SECTION_LIMIT');
});
test('hostile capture options are refused without getter execution',()=>{
 let calls=0;const options={get maxPairs(){calls++;return 1;}};assert.throws(()=>dxf.analyzeDXFGraph(file(fixture),options),e=>e.code==='DXF_CAPTURE_LIMITS');assert.equal(calls,0);
});
test('malformed context fails atomically and does not alter ordinary read/capture',()=>{
 const source=file(line('A',[[102,'{PRIVATE']]));assert.equal(dxf.captureDXFSource(source).source,source);assert.ok(dxf.readDXF(source));assert.throws(()=>dxf.analyzeDXFGraph(source),e=>e.code==='DXF_INDEX_CONTEXT'&&!Object.hasOwn(e,'index'));
});
test('multiple identities in one record preserve existing index refusal',()=>{
 assert.throws(()=>run(line('A',[[5,'B']])),e=>e.code==='DXF_INDEX_IDENTITY');
});
test('fresh results isolate caller mutation and preserve old read keyset',()=>{
 const source=file(fixture),a=dxf.analyzeDXFGraph(source);a.observations[0].canonical='BAD';a.index.entries[0].raw='BAD';a.diagnostics.length=0;const b=dxf.analyzeDXFGraph(source);assert.equal(b.observations[0].canonical,'A');assert.equal(b.index.entries[0].raw,'000a');assert.equal(b.diagnostics.length,2);assert.deepEqual(Object.keys(dxf.readDXF(source)).sort(),['header','records']);
});

test('exact diagnostic128 and129 boundary has no off-by-one truncation',()=>{
 for(const [refs,count,truncated] of [[127,128,false],[128,129,true]]){const a=run(line('A',Array.from({length:refs},()=>[330,'B'])));assert.equal(a.diagnostics.length,128);assert.equal(a.diagnosticCount,count);assert.equal(a.diagnosticsTruncated,truncated);assert.equal(a.observations.length,refs+1);}
});

test('caller-supplied index and previous analysis are never trusted as source',()=>{
 const source=file(fixture),index=dxf.indexDXFReferences(source),analysis=dxf.analyzeDXFGraph(source);
 for(const object of [index,analysis])assert.throws(()=>dxf.analyzeDXFGraph(object),e=>e.code==='DXF_INPUT_LIMIT'&&!Object.hasOwn(e,'index'));
});
