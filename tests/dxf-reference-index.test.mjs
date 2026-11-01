import test from 'node:test';
import assert from 'node:assert/strict';
import * as dxf from '../dwg-import.mjs';

// Independent literal source and occurrence/context indices, frozen before code.
// Reduced AC1018 records qualify this read-only index, not AutoCAD acceptance.
const text=pairs=>pairs.flat().join('\n')+'\n';
const fixture=[[0,'SECTION'],[2,'HEADER'],[9,'$ACADVER'],[1,'AC1018'],[0,'ENDSEC'],[0,'SECTION'],[2,'TABLES'],[0,'DIMSTYLE'],[105,'FFFFFFFFFFFFFFFF'],[5,'A'],[330,'D'],[100,'AcDbSymbolTableRecord'],[100,'AcDbDimStyleTableRecord'],[2,'STYLE_A'],[0,'ENDSEC'],[0,'SECTION'],[2,'ENTITIES'],[0,'LINE'],[5,'1000000000000001'],[330,'D'],[102,'{ACAD_REACTORS'],[330,'B'],[102,'}'],[102,'{ACAD_XDICTIONARY'],[360,'C'],[102,'}'],[102,'{VENDOR'],[5,'1111111111111111'],[330,'E'],[102,'}'],[100,'AcDbEntity'],[8,'0'],[100,'AcDbLine'],[10,'1'],[20,'2'],[11,'3'],[21,'4'],[330,'F'],[1001,'APP_A'],[1002,'{'],[1005,'1000000000000002'],[1000,'1000000000000002'],[1002,'}'],[1001,'APP_B'],[1005,'0'],[0,'ENDSEC'],[0,'SECTION'],[2,'OBJECTS'],[0,'XRECORD'],[5,'C'],[330,'D'],[100,'AcDbXrecord'],[280,'1'],[330,'B'],[360,'A'],[1,'1000000000000001'],[0,'ENDSEC'],[0,'EOF']];
const expectedRecords=[{section:1,type:'DIMSTYLE',startPair:7,endPair:13,profile:'AC1018/TABLES/DIMSTYLE'},{section:2,type:'LINE',startPair:17,endPair:44,profile:'AC1018/ENTITIES/LINE'},{section:3,type:'XRECORD',startPair:48,endPair:55,profile:'AC1018/OBJECTS/XRECORD'}];
const expectedEntries=[[8,0,105,'FFFFFFFFFFFFFFFF','handle','identity',null,null],[10,0,330,'D','soft-pointer','owner-backlink',null,null],[18,1,5,'1000000000000001','handle','identity',null,null],[19,1,330,'D','soft-pointer','owner-backlink',null,null],[21,1,330,'B','soft-pointer','reactor',20,null],[24,1,360,'C','hard-owner','extension-dictionary',23,null],[27,1,5,'1111111111111111','handle','unresolved',26,null],[28,1,330,'E','soft-pointer','unresolved',26,null],[37,1,330,'F','soft-pointer','unresolved',32,null],[40,1,1005,'1000000000000002','soft-pointer','xdata-handle',32,38],[44,1,1005,'0','soft-pointer','xdata-handle',32,43],[49,2,5,'C','handle','identity',null,null],[50,2,330,'D','soft-pointer','owner-backlink',null,null],[53,2,330,'B','soft-pointer','unresolved',51,null],[54,2,360,'A','hard-owner','unresolved',51,null]];
const rows=i=>i.entries.map(e=>[e.pair,e.record,e.code,e.raw,e.encoding,e.role,e.contextPair,e.appidPair]);
const section=(name,pairs)=>[[0,'SECTION'],[2,name],...pairs,[0,'ENDSEC']];
const file=(pairs,{type='LINE',space='ENTITIES',version='AC1018'}={})=>text([...(version===null?[]:section('HEADER',[[9,'$ACADVER'],[1,version]])),...section(space,[[0,type],...pairs]),[0,'EOF']]);
const index=(pairs,options)=>dxf.indexDXFReferences(file(pairs,options));
function refused(pairs,code='DXF_INDEX_CONTEXT',options){const source=file(pairs,options);assert.equal(dxf.captureDXFSource(source).source,source);assert.ok(dxf.readDXF(source));assert.throws(()=>dxf.indexDXFReferences(source),e=>{assert.equal(e.name,'DXFReferenceIndexError');assert.equal(e.code,code);assert.equal(e.diagnostics.length,1);assert.equal(e.diagnostics[0].source.line,e.diagnostics[0].source.pair*2-1);assert.ok(e.message.length<180);assert.ok(!JSON.stringify([e.message,e.diagnostics]).includes('PRIVATE_PAYLOAD'));assert.equal(Object.hasOwn(e,'capture'),false);return true;});}

test('literal profile records and contextual observations match the independent oracle',()=>{
  const source=text(fixture),i=dxf.indexDXFReferences(source);assert.equal(i.format,'LinecraftDXFReferenceIndex/1');assert.equal(i.inputVersion,'AC1018');assert.equal(i.graphValidation,'not-performed');assert.equal(i.capture.source,source);assert.equal(i.capture.pairs.length,58);assert.deepEqual(i.records,expectedRecords);assert.deepEqual(rows(i),expectedEntries);
});
test('API keysets contain occurrences and context pointers without resolved graph claims',()=>{
  const i=dxf.indexDXFReferences(text(fixture));assert.deepEqual(Object.keys(i).sort(),['capture','entries','format','graphValidation','inputVersion','records']);for(const r of i.records)assert.deepEqual(Object.keys(r).sort(),['endPair','profile','section','startPair','type']);for(const e of i.entries)assert.deepEqual(Object.keys(e).sort(),['appidPair','code','contextPair','encoding','pair','raw','record','role']);
});
test('DIMSTYLE5 and handle-looking ordinary text do not become handles',()=>{
  const i=dxf.indexDXFReferences(text(fixture));for(const pair of [9,41,55])assert.equal(i.entries.some(e=>e.pair===pair),false);assert.equal(i.entries.find(e=>e.pair===8).role,'identity');
});
test('lexical values remain exact without numeric conversion or canonical equality',()=>{
  const i=index([[5,' 000a '],[330,'not-hex'],[1001,'APP'],[1005,'0'],[1005,'1000000000000001'],[1005,'1000000000000002']]);assert.deepEqual(i.entries.map(e=>e.raw),[' 000a ','not-hex','0','1000000000000001','1000000000000002']);assert.ok(i.entries.every(e=>typeof e.raw==='string'));assert.deepEqual(i.entries.map(e=>e.role),['identity','owner-backlink','xdata-handle','xdata-handle','xdata-handle']);assert.equal(i.graphValidation,'not-performed');
});
test('numeric encoding hints remain distinct from semantic roles',()=>{
  const codes=[320,329,330,339,340,349,350,359,360,369,390,399,480,481,1005],i=index(codes.map(code=>[code,'A']),{type:'FUTURE'});assert.deepEqual(i.entries.map(e=>e.encoding),['arbitrary-handle','arbitrary-handle','soft-pointer','soft-pointer','hard-pointer','hard-pointer','soft-owner','soft-owner','hard-owner','hard-owner','hard-pointer','hard-pointer','unverified-range','unverified-range','soft-pointer']);assert.ok(i.entries.every(e=>e.role==='unresolved'));
});
test('missing and other versions leave familiar records and malformed private contexts opaque',()=>{
  for(const version of [null,'AC1027','AC9999']){const i=index([[5,'A'],[102,'{PRIVATE_PAYLOAD'],[1001,'APP'],[1005,'B']],{version});assert.equal(i.inputVersion,version);assert.equal(i.records[0].profile,null);assert.ok(i.entries.every(e=>e.role==='unresolved'&&e.contextPair===null&&e.appidPair===null));}
});
test('wrong sections, case and unknown types cannot acquire a known profile',()=>{
  for(const options of [{space:'PRIVATE'},{space:'BLOCKS'},{type:'line'},{type:'FUTURE'},{type:'DIMSTYLE',space:'ENTITIES'},{type:'XRECORD',space:'TABLES'}]){const i=index([[5,'A'],[100,'AcDbEntity'],[102,'{ACAD_REACTORS'],[330,'B']],options);assert.equal(i.records[0].profile,null);assert.ok(i.entries.every(e=>e.role==='unresolved'));}
});
test('a standard control nested inside an unknown control stays unresolved',()=>{
  const i=index([[5,'A'],[102,'{VENDOR'],[102,'{ACAD_REACTORS'],[330,'B'],[102,'}'],[102,'}']]);assert.equal(i.entries[1].role,'unresolved');assert.equal(i.entries[1].contextPair,10);assert.equal(i.entries[1].appidPair,null);
});
test('1001 inside102 cannot open XDATA and1002 cannot close102',()=>{
  const i=index([[102,'{VENDOR'],[1001,'APP'],[1002,'}'],[1005,'B'],[102,'}'],[330,'D']]);assert.equal(i.entries[0].role,'unresolved');assert.equal(i.entries[0].appidPair,null);assert.equal(i.entries[1].role,'owner-backlink');
});
test('subclass references and controls never become preamble references',()=>{
  const i=index([[100,'AcDbEntity'],[100,'AcDbLine'],[330,'F'],[102,'{ACAD_REACTORS'],[330,'B'],[102,'}']]);assert.ok(i.entries.every(e=>e.role==='unresolved'));assert.equal(i.entries[0].contextPair,9);assert.equal(i.entries[1].contextPair,11);
});
test('unknown subclass tails cannot reopen trusted contexts',()=>{
  const i=index([[5,'A'],[100,'AcDbFuture'],[102,'{UNBALANCED'],[100,'AcDbEntity'],[1001,'APP'],[1005,'B'],[330,'C']]);assert.equal(i.entries[0].role,'identity');assert.ok(i.entries.slice(1).every(e=>e.role==='unresolved'&&e.contextPair===9&&e.appidPair===null));
});
test('XRECORD payload is irreversibly opaque after its first subclass marker',()=>{
  for(const subclass of ['AcDbXrecord','AcDbFuture']){const i=index([[5,'A'],[330,'D'],[100,subclass],[102,'{UNBALANCED'],[100,'AcDbEntity'],[1001,'APP'],[1005,'B'],[330,'C']],{type:'XRECORD',space:'OBJECTS'});assert.deepEqual(i.entries.map(e=>e.role),['identity','owner-backlink','unresolved','unresolved']);assert.ok(i.entries.slice(2).every(e=>e.contextPair===10&&e.appidPair===null));}
});
test('balanced nested XDATA retains one APPID pointer and subclass context',()=>{
  const i=index([[100,'AcDbEntity'],[100,'AcDbLine'],[1001,'APP'],[1002,'{'],[1002,'{'],[1005,'B'],[1002,'}'],[1000,'}'],[1002,'}'],[999,'comment'],[1001,'SECOND'],[1005,'0']]);assert.deepEqual(i.entries.map(e=>[e.role,e.contextPair,e.appidPair,e.raw]),[['xdata-handle',9,10,'B'],['xdata-handle',9,18,'0']]);
});
test('repeated sections and duplicate observed identities remain separate occurrences',()=>{
  const source=text([...section('HEADER',[[9,'$ACADVER'],[1,'AC1018']]),...section('ENTITIES',[[0,'LINE'],[5,'A']]),...section('ENTITIES',[[0,'LINE'],[5,'A']]),[0,'EOF']]),i=dxf.indexDXFReferences(source);assert.deepEqual(i.records.map(r=>r.section),[1,2]);assert.deepEqual(i.entries.map(e=>[e.record,e.raw,e.role]),[[0,'A','identity'],[1,'A','identity']]);assert.equal(i.graphValidation,'not-performed');
});
test('consecutive records reset identity, control, subclass and APPID context',()=>{
  const source=text([...section('HEADER',[[9,'$ACADVER'],[1,'AC1018']]),...section('ENTITIES',[
    [0,'LINE'],[5,'A'],[102,'{ACAD_REACTORS'],[330,'B'],[102,'}'],[100,'AcDbEntity'],[100,'AcDbLine'],[1001,'APP_A'],[1005,'C'],
    [0,'LINE'],[5,'A'],[330,'D'],[102,'{ACAD_XDICTIONARY'],[360,'E'],[102,'}'],[1001,'APP_A'],[1005,'F'],[1001,'APP_B'],[1005,'0']]),[0,'EOF']]);
  const i=dxf.indexDXFReferences(source);
  assert.deepEqual(i.records,[{section:1,type:'LINE',startPair:7,endPair:15,profile:'AC1018/ENTITIES/LINE'},{section:1,type:'LINE',startPair:16,endPair:25,profile:'AC1018/ENTITIES/LINE'}]);
  assert.deepEqual(rows(i),[[8,0,5,'A','handle','identity',null,null],[10,0,330,'B','soft-pointer','reactor',9,null],[15,0,1005,'C','soft-pointer','xdata-handle',13,14],[17,1,5,'A','handle','identity',null,null],[18,1,330,'D','soft-pointer','owner-backlink',null,null],[20,1,360,'E','hard-owner','extension-dictionary',19,null],[23,1,1005,'F','soft-pointer','xdata-handle',null,22],[25,1,1005,'0','soft-pointer','xdata-handle',null,24]]);
});
test('section data and HEADER handles remain captured without record observations',()=>{
  const source=text([...section('HEADER',[[9,'$ACADVER'],[1,'AC1018'],[9,'$HANDSEED'],[5,'FF']]),...section('PRIVATE',[[5,'A'],[330,'B']]),[0,'EOF']]),i=dxf.indexDXFReferences(source);assert.deepEqual(i.records,[]);assert.deepEqual(i.entries,[]);assert.equal(i.capture.source,source);
});
test('recognized102 underflow, missing close and malformed markers refuse only the index',()=>{
  for(const fields of [[[102,'}']],[[102,'{PRIVATE_PAYLOAD'],[330,'B']],[[102,'PRIVATE_PAYLOAD']]])refused(fields);
});
test('recognized XDATA underflow, unclosed list and invalid brace values refuse the index',()=>{
  for(const fields of [[[1002,'}']],[[1001,'APP'],[1002,'}']],[[1001,'APP'],[1002,'{'],[1005,'B']],[[1001,'APP'],[1002,'PRIVATE_PAYLOAD']]])refused(fields);
});
test('crossed APPID boundaries and empty or duplicate namespaces are refused',()=>{
  for(const fields of [[[1001,'']],[[1001,'APP'],[1002,'{'],[1001,'SECOND']],[[1001,'APP'],[1005,'A'],[1001,'APP']],[[1001,'APP'],[102,'{VENDOR']],[[1001,'APP'],[100,'AcDbEntity']],[[1001,'APP'],[330,'D']]])refused(fields);
});
test('multiple preamble identities refuse the index without diagnosing global uniqueness',()=>{
  refused([[5,'A'],[5,'B']],'DXF_INDEX_IDENTITY');refused([[105,'A'],[105,'B']],'DXF_INDEX_IDENTITY',{type:'DIMSTYLE',space:'TABLES'});const i=index([[105,'A'],[5,'B'],[5,'C']],{type:'DIMSTYLE',space:'TABLES'});assert.equal(i.entries.length,1);
});
test('index diagnostic pair is one-based while entry locations are zero-based',()=>{
  const source=file([[5,'A'],[102,'}']]);assert.throws(()=>dxf.indexDXFReferences(source),e=>{assert.equal(e.code,'DXF_INDEX_CONTEXT');assert.deepEqual(e.diagnostics[0].source,{line:19,pair:10});return true;});
});
test('102 depth64 is inclusive and65 is refused without a partial index',()=>{
  const groups=n=>[...Array.from({length:n},()=>[102,'{V']),[330,'B'],...Array.from({length:n},()=>[102,'}'])];assert.equal(index(groups(64)).entries[0].role,'unresolved');refused(groups(65),'DXF_INDEX_DEPTH');assert.equal(index(groups(65),{type:'FUTURE'}).entries[0].role,'unresolved');
});
test('1002 depth64 is inclusive and65 is refused',()=>{
  const groups=n=>[[1001,'APP'],...Array.from({length:n},()=>[1002,'{']),[1005,'B'],...Array.from({length:n},()=>[1002,'}'])];assert.equal(index(groups(64)).entries[0].role,'xdata-handle');refused(groups(65),'DXF_INDEX_DEPTH');
});
test('capture limits and existing malformed-source errors propagate unchanged',()=>{
  const source=text(fixture);assert.equal(dxf.indexDXFReferences(source,{maxPairs:58}).capture.pairs.length,58);for(const [input,limits,code]of [[source,{maxPairs:57},'DXF_CAPTURE_PAIR_LIMIT'],[source,{maxPairs:65537},'DXF_CAPTURE_LIMITS'],['0\nSECTION\n2\nENTITIES\n0\nEOF\n',undefined,'DXF_UNCLOSED_SECTION']])assert.throws(()=>dxf.indexDXFReferences(input,limits),e=>e.name==='DXFParseError'&&e.code===code);
});
test('caller-supplied capture objects are rejected and result mutations are isolated',()=>{
  const source=text(fixture),capture=dxf.captureDXFSource(source);assert.throws(()=>dxf.indexDXFReferences(capture),e=>e.code==='DXF_INPUT_LIMIT');const a=dxf.indexDXFReferences(source),b=dxf.indexDXFReferences(source);a.capture.source='changed';a.records[0].type='changed';a.entries[0].raw='changed';assert.equal(b.capture.source,source);assert.deepEqual(b.records,expectedRecords);assert.deepEqual(rows(b),expectedEntries);
});
test('ordinary import retains literal geometry and gains no contextual index',()=>{
  const source=file([[5,'1000000000000001'],[10,'1.0000000000000002'],[20,'-2.75'],[11,'10.000000000000002'],[21,'0.00000025']]),result=dxf.importDXF(source),native=JSON.parse(result.text);assert.deepEqual(native.entities[0].start,{x:1.0000000000000002,y:-2.75});assert.deepEqual(native.entities[0].end,{x:10.000000000000002,y:0.00000025});for(const object of [native,result.report])for(const key of ['capture','records','entries','graphValidation'])assert.equal(Object.hasOwn(object,key),false);assert.deepEqual(Object.keys(dxf.readDXF(source)).sort(),['header','records']);
});
