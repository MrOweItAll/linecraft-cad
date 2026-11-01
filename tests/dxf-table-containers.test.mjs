import test from 'node:test';
import assert from 'node:assert/strict';
import * as dxf from '../dwg-import.mjs';
const text=p=>p.flat().join('\n')+'\n';
const section=(n,p)=>[[0,'SECTION'],[2,n],...p,[0,'ENDSEC']];
const file=(sections,version='AC1018')=>text([...(version===null?[]:section('HEADER',[[9,'$ACADVER'],[1,version]])),...sections.flatMap(([n,p])=>section(n,p)),[0,'EOF']]);
const header=(id='F',name='BLOCK_RECORD',fields=[])=>[[0,'TABLE'],...(name===null?[]:[[2,name]]),...(id===null?[]:[[5,id]]),...fields,[100,'AcDbSymbolTable'],[70,'900']];
const block=(id='B',owners=[[330,'F']])=>[[0,'BLOCK_RECORD'],...(id===null?[]:[[5,id]]),...owners,[100,'AcDbSymbolTableRecord'],[100,'AcDbBlockTableRecord'],[2,'MODEL']];
const end=[[0,'ENDTAB']];
const literal=[...header(),...block(),...end];
const run=(p,version)=>dxf.analyzeDXFTableContainers(file([['TABLES',p]],version));
const codes=a=>a.diagnostics.map(d=>d.code);
const row=(record,table,membership,entry,ownerStatus,targetRecord=null)=>({record,table,membership,entry,ownerStatus,targetRecord});
function refused(p,sections){const source=file(sections??[['TABLES',p]]);assert.equal(dxf.captureDXFSource(source).source,source);assert.ok(dxf.readDXF(source));assert.ok(dxf.indexDXFReferences(source));assert.ok(dxf.analyzeDXFOwnerTargets(source));assert.throws(()=>dxf.analyzeDXFTableContainers(source),e=>{assert.equal(e.name,'DXFTableContainerError');assert.equal(e.code,'DXF_TABLE_STRUCTURE');assert.equal(e.diagnostics.length,1);assert.ok(!Object.hasOwn(e,'index'));assert.ok(!JSON.stringify([e.message,e.diagnostics]).includes('PRIVATE'));return true;});}

test('older APIs retain opaque TABLE headers and their existing outputs',()=>{
 const source=file([['TABLES',literal]]),i=dxf.indexDXFReferences(source),a=dxf.analyzeDXFOwnerTargets(source);assert.deepEqual(i.records.map(r=>r.profile),[null,null,null]);assert.deepEqual(a.index.records.map(r=>r.profile),[null,'AC1018/TABLES/BLOCK_RECORD',null]);assert.equal(a.observations[2].status,'unobserved-target');assert.equal(a.index.format,'LinecraftDXFOwnerReferenceIndex/1');
});
test('literal container span membership and observed owner agree independently',()=>{
 const a=run(literal);assert.deepEqual(a.tables,[{section:1,tableRecord:0,endRecord:2,namePair:8,nameCount:1,kind:'block-record'}]);assert.deepEqual(a.memberships,[row(1,0,'observed-member',2,'observed-container-owner-match',0)]);assert.deepEqual(a.index.records,[{section:1,type:'TABLE',startPair:7,endPair:11,profile:'AC1018/TABLES/TABLE'},{section:1,type:'BLOCK_RECORD',startPair:12,endPair:17,profile:'AC1018/TABLES/BLOCK_RECORD'},{section:1,type:'ENDTAB',startPair:18,endPair:18,profile:null}]);assert.deepEqual(a.index.entries.map(e=>[e.pair,e.record,e.raw,e.role]),[[9,0,'F','identity'],[13,1,'B','identity'],[14,1,'F','owner-backlink']]);assert.deepEqual(a.diagnostics,[{code:'DXF_GRAPH_INCOMPLETE',source:null}]);
});
test('versioned keysets make full graph admission explicitly blocked',()=>{
 const a=run(literal);assert.equal(a.format,'LinecraftDXFTableContainers/1');assert.equal(a.index.format,'LinecraftDXFTableReferenceIndex/1');assert.equal(a.graphValidation,'partial-table-containers-only');assert.equal(a.graphAdmission,'blocked');assert.deepEqual(Object.keys(a).sort(),['diagnosticCount','diagnostics','diagnosticsTruncated','format','graphAdmission','graphValidation','index','memberships','observations','tables']);assert.deepEqual(Object.keys(a.tables[0]).sort(),['endRecord','kind','nameCount','namePair','section','tableRecord']);assert.deepEqual(Object.keys(a.memberships[0]).sort(),['entry','membership','ownerStatus','record','table','targetRecord']);assert.equal(a.diagnosticCount,1);assert.equal(a.diagnosticsTruncated,false);
});
test('group70 is never a count termination or allocation authority',()=>{
 for(const count of ['0','-1','999999999999999999999999999','PRIVATE_COUNT']){const pairs=literal.map(p=>p[0]===70?[70,count]:p),a=run(pairs);assert.equal(a.tables[0].endRecord,2);assert.equal(a.memberships.length,1);assert.equal(a.memberships[0].ownerStatus,'observed-container-owner-match');}
});
test('empty tables and consecutive table occurrences are preserved',()=>{
 const a=run([...header('F'),...end,...header('E'),...end]);assert.deepEqual(a.tables.map(t=>[t.tableRecord,t.endRecord]),[[0,1],[2,3]]);assert.deepEqual(a.memberships,[]);assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE']);
});
test('repeated TABLES sections remain distinct and reset physical membership',()=>{
 const a=dxf.analyzeDXFTableContainers(file([['TABLES',literal],['TABLES',[...header('E'),...block('C',[[330,'E']]),...end]]]));assert.deepEqual(a.tables.map(t=>t.section),[1,2]);assert.deepEqual(a.memberships,[row(1,0,'observed-member',2,'observed-container-owner-match',0),row(4,1,'observed-member',5,'observed-container-owner-match',3)]);
});
test('stray ENDTAB is explicit-API-only atomic refusal',()=>{refused(end);});
test('nested TABLE is explicit-API-only atomic refusal',()=>{refused([...header(),...header('E'),...end,...end]);});
test('unterminated table refuses at its section boundary',()=>{refused([...header(),...block()]);});
test('later section ENDTAB cannot close an earlier open table',()=>{refused(null,[['TABLES',header()],['TABLES',end]]);});
test('TABLE and ENDTAB in other sections remain unprofiled captured records',()=>{
 const a=dxf.analyzeDXFTableContainers(file([['OBJECTS',[...header(),...end,...end]]]));assert.deepEqual(a.tables,[]);assert.deepEqual(a.memberships,[]);assert.ok(a.index.records.every(r=>r.profile===null));
});
test('unknown and missing versions do not apply structural table grammar',()=>{
 for(const version of [null,'AC1027','AC1032']){const a=run([...header(),...header('E'),...end],version);assert.deepEqual(a.tables,[]);assert.deepEqual(a.memberships,[]);assert.ok(a.index.records.every(r=>r.profile===null));}
});
test('orphan BLOCK_RECORD is a structural finding even with a forward TABLE target',()=>{
 const a=run([...block(),...header(),...end]);assert.deepEqual(a.memberships,[row(0,null,'outside-table',1,'uncontained-table-target',1)]);assert.deepEqual(a.diagnostics,[{code:'DXF_GRAPH_INCOMPLETE',source:null},{code:'DXF_TABLE_MEMBER_OUTSIDE',source:{pair:8,line:15,record:0}}]);
});
test('known other table kind distinguishes mismatched membership from unknown kind',()=>{
 const a=run([...header('F','LAYER'),...block(),...end]);assert.equal(a.tables[0].kind,'other-standard');assert.deepEqual(a.memberships,[row(1,0,'wrong-table-kind',2,'unverified-table-kind',0)]);assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE','DXF_TABLE_MEMBER_KIND']);
});
test('all eight other standard names remain common headers, not BLOCK_RECORD containers',()=>{
 for(const name of ['APPID','DIMSTYLE','LAYER','LTYPE','STYLE','UCS','VIEW','VPORT']){const a=run([...header('F',name),...end]);assert.equal(a.tables[0].kind,'other-standard');assert.equal(a.index.entries[0].role,'identity');assert.deepEqual(a.memberships,[]);}
});
test('unfamiliar empty and case-mismatched table names stay unresolved',()=>{
 for(const name of ['VENDOR_PRIVATE','','block_record']){const a=run([...header('F',name),...block(),...end]);assert.equal(a.tables[0].kind,'unresolved');assert.deepEqual(a.memberships,[row(1,0,'unresolved-table-kind',2,'unverified-table-kind',0)]);assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE','DXF_TABLE_KIND_UNRESOLVED','DXF_TABLE_MEMBER_UNRESOLVED']);}
});
test('missing and duplicate root names cannot choose first or last name',()=>{
 for(const fields of [header('F',null),header('F','BLOCK_RECORD',[[2,'BLOCK_RECORD']]),header('F','BLOCK_RECORD',[[2,'LAYER']])]){const a=run([...fields,...block(),...end]);assert.equal(a.tables[0].kind,'unresolved');assert.equal(a.memberships[0].membership,'unresolved-table-kind');}
 const a=run([...header('F',null),...end]);assert.equal(a.tables[0].namePair,null);assert.equal(a.tables[0].nameCount,0);
});
test('nested private2 and subclass2 cannot name the root table',()=>{
 for(const h of [header('F',null,[[102,'{PRIVATE'],[2,'BLOCK_RECORD'],[102,'}']]),[...header('F',null),[2,'BLOCK_RECORD']]]){const a=run([...h,...block(),...end]);assert.equal(a.tables[0].nameCount,0);assert.equal(a.tables[0].kind,'unresolved');}
});
test('root name may follow the handle and raw spelling remains exact',()=>{
 const a=run([[0,'TABLE'],[5,'000f'],[2,' BLOCK_RECORD '],[100,'AcDbSymbolTable'],...block(),...end]);assert.equal(a.tables[0].namePair,9);assert.equal(a.tables[0].kind,'block-record');assert.equal(a.index.entries[0].raw,'000f');assert.equal(a.memberships[0].ownerStatus,'observed-container-owner-match');
});
test('opaque tail cannot reopen TABLE name context',()=>{
 const a=run([[0,'TABLE'],[5,'F'],[100,'AcDbFuture'],[2,'BLOCK_RECORD'],[100,'AcDbSymbolTable'],...block(),...end]);assert.equal(a.tables[0].nameCount,0);assert.equal(a.tables[0].kind,'unresolved');
});
test('forward pointer to a different physical container is owner mismatch',()=>{
 const a=run([...header('F'),...block('B',[[330,'E']]),...end,...header('E'),...end]);assert.deepEqual(a.memberships,[row(1,0,'observed-member',2,'different-container-owner',3)]);assert.deepEqual(a.diagnostics,[{code:'DXF_GRAPH_INCOMPLETE',source:null},{code:'DXF_TABLE_OWNER_MISMATCH',source:{pair:15,line:29,record:1}}]);
});
test('nonTABLE known target is wrong owner type even if the spelling matches',()=>{
 const a=run([...header('F'),...block('B',[[330,'C']]),...block('C',[[330,'F']]),...end]);assert.equal(a.memberships[0].ownerStatus,'wrong-target-type');assert.equal(a.memberships[0].targetRecord,2);assert.equal(a.memberships[1].ownerStatus,'observed-container-owner-match');assert.equal(codes(a).at(-1),'DXF_TABLE_OWNER_TARGET_TYPE');
});
test('duplicate TABLE identities and mixed table/member identities stay ambiguous',()=>{
 for(const p of [[...header('F'),...block(),...end,...header('F'),...end],[...header('F'),...block('F',[[330,'F']]),...end]]){const a=run(p);assert.equal(a.memberships[0].ownerStatus,'ambiguous-target');assert.equal(a.memberships[0].targetRecord,null);assert.ok(!codes(a).includes('DXF_TABLE_OWNER_MISMATCH'));}
});
test('missing zero and invalid TABLE identities cannot authorize a positive owner',()=>{
 for(const id of [null,'0',' F','PRIVATE_ID']){const a=run([...header(id),...block(),...end]);assert.equal(a.memberships[0].ownerStatus,'unobserved-target');assert.notEqual(a.memberships[0].ownerStatus,'observed-container-owner-match');}
});
test('missing and multiple BLOCK_RECORD owners produce separate scoped findings',()=>{
 const a=run([...header(),...block('B',[]),...block('C',[[330,'F'],[330,'F']]),...end]);assert.deepEqual(a.memberships,[row(1,0,'observed-member',null,'missing-owner'),row(2,0,'observed-member',null,'multiple-owners')]);assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE','DXF_TABLE_OWNER_MISSING','DXF_TABLE_OWNER_MULTIPLE']);
});
test('owner zero lexical error and absent target carry through without duplicate findings',()=>{
 for(const [value,status,code] of [['0','null-unverified','DXF_GRAPH_NULL_UNVERIFIED'],[' F','invalid-lexeme','DXF_GRAPH_LEXEME'],['E','unobserved-target','DXF_GRAPH_TARGET_UNOBSERVED']]){const a=run([...header(),...block('B',[[330,value]]),...end]);assert.equal(a.memberships[0].ownerStatus,status);assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE',code]);}
});
test('TABLE own330 remains generic and never becomes a member owner row',()=>{
 const a=run([...header('F','BLOCK_RECORD',[[330,'0']]),...block(),...end]);assert.equal(a.memberships.length,1);assert.equal(a.memberships[0].ownerStatus,'observed-container-owner-match');assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE','DXF_GRAPH_NULL_UNVERIFIED']);
});
test('nested reactor owner and later subclass330 cannot satisfy BLOCK_RECORD owner',()=>{
 const b=[...block('B',[[102,'{ACAD_REACTORS'],[330,'F'],[102,'}']]),[330,'F']],a=run([...header(),...b,...end]);assert.equal(a.memberships[0].ownerStatus,'missing-owner');assert.equal(codes(a).at(-1),'DXF_TABLE_OWNER_MISSING');
});
test('ENDTAB is structural but its handle-looking payload remains unresolved',()=>{
 const a=run([...literal,[5,'F']]);assert.equal(a.memberships[0].ownerStatus,'observed-container-owner-match');assert.equal(a.index.entries.at(-1).role,'unresolved');assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE','DXF_GRAPH_ROLE_UNRESOLVED']);
});
test('unprofiled member payload is retained and cannot provide target identity',()=>{
 const a=run([...header(),...block('B',[[330,'C']]),[0,'VENDOR_PRIVATE'],[5,'C'],[102,'{UNBALANCED'],...end]);assert.equal(a.memberships.length,1);assert.equal(a.memberships[0].ownerStatus,'unobserved-target');assert.equal(a.index.capture.source.includes('VENDOR_PRIVATE'),true);
});
test('adjacent64bit TABLE handles remain distinct and compare by canonical strings',()=>{
 const a=run([...header('FFFFFFFFFFFFFFFE'),...block('B',[[330,'ffffffffffffffff']]),...end,...header('FFFFFFFFFFFFFFFF'),...end]);assert.equal(a.memberships[0].ownerStatus,'different-container-owner');assert.equal(a.memberships[0].targetRecord,3);assert.equal(a.observations[2].canonical,'FFFFFFFFFFFFFFFF');
});
test('diagnostic cap counts combined owner findings after truncated graph output',()=>{
 const members=[];for(let n=0;n<200;n++)members.push(...block('B',[]));const a=run([...header(),...members,...end]);assert.equal(a.memberships.length,200);assert.equal(a.diagnosticCount,401);assert.equal(a.diagnostics.length,128);assert.equal(a.diagnosticsTruncated,true);assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE',...Array(127).fill('DXF_GRAPH_IDENTITY_DUPLICATE')]);
});
test('exact128/129 diagnostic boundary retains all membership rows',()=>{
 for(const [n,count,truncated] of [[127,128,false],[128,129,true]]){const members=[];for(let i=0;i<n;i++)members.push(...block((i+256).toString(16),[]));const a=run([...header(),...members,...end]);assert.equal(a.diagnosticCount,count);assert.equal(a.diagnostics.length,128);assert.equal(a.diagnosticsTruncated,truncated);assert.equal(a.memberships.length,n);}
});
test('successful diagnostics contain no private names handles or source text',()=>{
 const a=run([...header('PRIVATE_HANDLE','PRIVATE_TABLE'),...block('PRIVATE_MEMBER',[[330,'PRIVATE_TARGET']]),...end]);assert.ok(!JSON.stringify(a.diagnostics).includes('PRIVATE'));for(const d of a.diagnostics)if(d.source)assert.ok(Object.values(d.source).every(Number.isSafeInteger));
});
test('new header grammar errors stay local to the new analyzer',()=>{
 const raw=file([['TABLES',[[0,'TABLE'],[2,'BLOCK_RECORD'],[5,'F'],[102,'{PRIVATE'],...end]]]);assert.ok(dxf.analyzeDXFOwnerTargets(raw));assert.throws(()=>dxf.analyzeDXFTableContainers(raw),e=>e.code==='DXF_INDEX_CONTEXT'&&!Object.hasOwn(e,'index'));
});
test('capture bounds and hostile options are inherited without getter execution',()=>{
 const source=file([['TABLES',literal]]);for(const [limits,code] of [[{maxBytes:1},'DXF_CAPTURE_BYTE_LIMIT'],[{maxPairs:1},'DXF_CAPTURE_PAIR_LIMIT'],[{maxSections:1},'DXF_CAPTURE_SECTION_LIMIT']])assert.throws(()=>dxf.analyzeDXFTableContainers(source,limits),e=>e.code===code&&!Object.hasOwn(e,'index'));let calls=0;assert.throws(()=>dxf.analyzeDXFTableContainers(source,{get maxPairs(){calls++;return 1;}}),e=>e.code==='DXF_CAPTURE_LIMITS');assert.equal(calls,0);
});
test('caller-owned indexes are rejected and returned mutations do not affect future calls',()=>{
 const source=file([['TABLES',literal]]),a=dxf.analyzeDXFTableContainers(source);for(const object of [a,a.index,dxf.indexDXFReferences(source)])assert.throws(()=>dxf.analyzeDXFTableContainers(object),e=>e.code==='DXF_INPUT_LIMIT');a.tables[0].kind='VALID';a.memberships[0].ownerStatus='VALID';a.index.entries[0].raw='BAD';const b=dxf.analyzeDXFTableContainers(source);assert.equal(b.tables[0].kind,'block-record');assert.equal(b.memberships[0].ownerStatus,'observed-container-owner-match');assert.equal(b.index.entries[0].raw,'F');assert.equal(b.graphAdmission,'blocked');
});

test('TABLE reactor and XDATA handles remain unresolved while extension dictionary is pinned',()=>{
 const h=[[0,'TABLE'],[2,'BLOCK_RECORD'],[5,'F'],[102,'{ACAD_REACTORS'],[330,'B'],[102,'}'],[102,'{ACAD_XDICTIONARY'],[360,'B'],[102,'}'],[100,'AcDbSymbolTable'],[1001,'APP'],[1005,'B']],a=run([...h,...block(),...end]);assert.deepEqual(a.index.entries.slice(0,4).map(e=>e.role),['identity','unresolved','extension-dictionary','unresolved']);assert.equal(a.observations[1].canonical,null);assert.equal(a.observations[3].canonical,null);assert.deepEqual(a.index.entries.slice(0,4).map(e=>[e.pair,e.contextPair,e.appidPair]),[[9,null,null],[11,10,null],[14,13,null],[18,16,17]]);assert.equal(a.memberships[0].ownerStatus,'observed-container-owner-match');
});
test('DIMSTYLE TABLE header5 remains distinct from DIMSTYLE entry105 and name5',()=>{
 const a=run([...header('F','DIMSTYLE'),[0,'DIMSTYLE'],[105,'B'],[5,'PRIVATE_NAME'],...end]);assert.deepEqual(a.index.entries.map(e=>[e.code,e.raw,e.role]),[[5,'F','identity'],[105,'B','identity']]);assert.deepEqual(a.memberships,[]);assert.equal(a.tables[0].kind,'other-standard');assert.deepEqual(codes(a),['DXF_GRAPH_INCOMPLETE']);
});
test('structural refusal locations identify stray nested and unclosed boundaries literally',()=>{
 for(const [p,pair,line] of [[end,8,15],[[...header(),...header('E'),...end,...end],13,25],[[...header(),...block()],19,37]])assert.throws(()=>run(p),e=>{assert.equal(e.code,'DXF_TABLE_STRUCTURE');assert.deepEqual(e.diagnostics[0].source,{line,pair});return true;});
});

test('structural refusal excludes actual private header data and pins cross-section boundary',()=>{
 refused([...header('PRIVATE_HANDLE','PRIVATE_TABLE'),...header('E'),...end,...end]);const source=file([['TABLES',header()],['TABLES',end]]);assert.throws(()=>dxf.analyzeDXFTableContainers(source),e=>{assert.equal(e.code,'DXF_TABLE_STRUCTURE');assert.deepEqual(e.diagnostics[0].source,{line:25,pair:13});return true;});
});
test('TABLE and LINE identity collision remains ambiguous before container consistency',()=>{
 const a=dxf.analyzeDXFTableContainers(file([['TABLES',literal],['ENTITIES',[[0,'LINE'],[5,'000f']]]]));assert.equal(a.memberships[0].ownerStatus,'ambiguous-target');assert.equal(a.memberships[0].targetRecord,null);assert.equal(a.observations[2].targetCount,2);assert.ok(!codes(a).includes('DXF_TABLE_OWNER_MISMATCH'));assert.ok(!codes(a).includes('DXF_TABLE_OWNER_TARGET_TYPE'));
});
test('XDATA text cannot supply a TABLE name and illegal root2 crossing still refuses',()=>{
 const h=[[0,'TABLE'],[5,'F'],[100,'AcDbSymbolTable'],[1001,'APP'],[1000,'BLOCK_RECORD']],a=run([...h,...block(),...end]);assert.equal(a.tables[0].nameCount,0);assert.equal(a.tables[0].kind,'unresolved');assert.equal(a.memberships[0].membership,'unresolved-table-kind');assert.throws(()=>run([...h,[2,'BLOCK_RECORD'],...end]),e=>e.code==='DXF_INDEX_CONTEXT');
});
