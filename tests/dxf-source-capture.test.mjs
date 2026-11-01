import test from 'node:test';
import assert from 'node:assert/strict';
import * as dxf from '../dwg-import.mjs';

// Independently authored literal text and arithmetic offsets, frozen before the
// capture implementation. These reduced inputs are not AutoCAD-qualified files.
const mixed='\uFEFF999\r\nbefore\r\n 0 \rSECTION\r999\nname-gap\n2\r\nHEADER\r\n9\n$X\n1\rfirst\r0\nENDSEC\n999\r\nbetween\r\n0\nSECTION\n2\nHEADER\n9\n$X\n1\nsecond\n0\nENDSEC\n0\r\r\nSECTION\r\r\n2\r\r\nPRIVATE\r\r\n1\r\r\nraw\r\r\n0\r\r\nENDSEC\r\r\n0\nEOF\n999\rtrail\r \t\n';
const matrix=[[999,1,1,6,12,14],[0,3,14,18,25,26],[999,5,26,30,38,39],[2,7,39,42,48,50],[9,9,50,52,54,55],[1,11,55,57,62,63],[0,13,63,65,71,72],[999,15,72,77,84,86],[0,17,86,88,95,96],[2,19,96,98,104,105],[9,21,105,107,109,110],[1,23,110,112,118,119],[0,25,119,121,127,128],[0,27,128,132,139,142],[2,29,142,146,153,156],[1,31,156,160,163,166],[0,33,166,170,176,179],[0,35,179,181,184,185],[999,37,185,189,194,195]];
const sectionExpected=[{name:'HEADER',startPair:1,namePair:3,endPair:6},{name:'HEADER',startPair:8,namePair:9,endPair:12},{name:'PRIVATE',startPair:13,namePair:14,endPair:16}];
const rows=c=>c.pairs.map(p=>[p.code,p.line,p.start,p.valueStart,p.valueEnd,p.end]);
const values=c=>c.pairs.map(p=>[p.code,c.source.slice(p.valueStart,p.valueEnd)]);
function error(code){return e=>{assert.equal(e.name,'DXFParseError');assert.equal(e.code,code);assert.equal(e.diagnostics[0].code,code);assert.ok(e.message.length<180);return true;};}

test('literal mixed transport capture retains every ordered span and section occurrence',()=>{
  assert.equal(mixed.length,198);assert.equal(new TextEncoder().encode(mixed).length,200);
  const c=dxf.captureDXFSource(mixed);assert.equal(c.format,'LinecraftDXFSourceCapture/1');assert.equal(c.source,mixed);assert.equal(c.bomLength,1);assert.equal(c.eofPair,17);assert.equal(c.trailingStart,195);assert.deepEqual(rows(c),matrix);assert.deepEqual(c.sections,sectionExpected);assert.equal(c.source.slice(c.trailingStart),' \t\n');assert.deepEqual(Object.keys(c).sort(),['bomLength','eofPair','format','pairs','sections','source','trailingStart']);for(const p of c.pairs)assert.deepEqual(Object.keys(p).sort(),['code','end','line','start','valueEnd','valueStart']);for(const section of c.sections)assert.deepEqual(Object.keys(section).sort(),['endPair','name','namePair','startPair']);
});
test('capture recovers fields lost by the unchanged semantic projection',()=>{
  const c=dxf.captureDXFSource(mixed),parsed=dxf.readDXF(mixed);assert.deepEqual(Object.keys(parsed).sort(),['header','records']);assert.deepEqual(parsed.records,[]);assert.deepEqual(parsed.header.$X,[[1,'second']]);assert.deepEqual(values(c).filter(([code])=>code===1),[[1,'first'],[1,'second'],[1,'raw']]);assert.deepEqual(values(c).filter(([code])=>code===999),[[999,'before'],[999,'name-gap'],[999,'between'],[999,'trail']]);
});
test('UTF16 offsets and UTF8 byte limits differ for astral characters',()=>{
  const source='999\n💡\n0\nEOF',c=dxf.captureDXFSource(source,{maxBytes:14});assert.equal(c.source.length,12);assert.deepEqual(rows(c),[[999,1,0,4,6,7],[0,3,7,9,12,12]]);assert.equal(c.trailingStart,12);assert.equal(c.eofPair,1);assert.deepEqual(c.sections,[]);assert.throws(()=>dxf.captureDXFSource(source,{maxBytes:13}),error('DXF_CAPTURE_BYTE_LIMIT'));
});
test('final empty comment is a complete pair without a final newline',()=>{
  const c=dxf.captureDXFSource('0\nEOF\n999\n');assert.deepEqual(rows(c),[[0,1,0,2,5,6],[999,3,6,10,10,10]]);assert.equal(c.trailingStart,10);assert.equal(c.eofPair,0);assert.equal(values(c)[1][1],'');
});
test('BOM and all established transport spellings remain original source',()=>{
  for(const ending of ['\n','\r','\r\n','\r\r\n'])for(const bom of ['', '\uFEFF']){const source=bom+'0'+ending+'EOF'+ending,c=dxf.captureDXFSource(source);assert.equal(c.source,source);assert.equal(c.bomLength,bom.length);assert.equal(c.pairs[0].start,bom.length);assert.equal(c.pairs[0].valueStart,bom.length+1+ending.length);assert.equal(c.pairs[0].end,source.length);assert.equal(c.trailingStart,source.length);assert.deepEqual(values(c),[[0,'EOF']]);}
});
test('pair spans partition accepted source without gaps or suffix loss',()=>{
  const c=dxf.captureDXFSource(mixed);let cursor=c.bomLength,recovered=c.source.slice(0,cursor);for(const p of c.pairs){assert.equal(p.start,cursor);assert.ok(p.start<p.valueStart&&p.valueStart<=p.valueEnd&&p.valueEnd<=p.end);recovered+=c.source.slice(p.start,p.end);cursor=p.end;}assert.equal(cursor,c.trailingStart);recovered+=c.source.slice(c.trailingStart);assert.equal(recovered,mixed);
});
test('thumbnail and unknown section payload remain ordered without record markers',()=>{
  const source='0\nSECTION\n2\nTHUMBNAILIMAGE\n90\n2\n310\n0011\n0\nENDSEC\n0\nSECTION\n2\n PRIVATE \n1\n raw \n0\nENDSEC\n0\nEOF\n',c=dxf.captureDXFSource(source);assert.deepEqual(c.sections,[{name:'THUMBNAILIMAGE',startPair:0,namePair:1,endPair:4},{name:'PRIVATE',startPair:5,namePair:6,endPair:8}]);assert.deepEqual(values(c).filter(([code])=>[90,310,1].includes(code)),[[90,'2'],[310,'0011'],[1,' raw ']]);assert.equal(values(c)[6][1],' PRIVATE ');
});
test('opaque handles and contextual tags remain lexical data with no graph claim',()=>{
  const source='0\nSECTION\n2\nOBJECTS\n0\nXRECORD\n5\n1000000000000001\n102\n{VENDOR\n330\n1000000000000002\n102\n}\n1001\nAPP_A\n1002\n{\n1005\nFFFFFFFFFFFFFFFF\n1000\nFFFFFFFFFFFFFFFF\n1002\n}\n1001\nAPP_B\n1005\n0\n0\nENDSEC\n0\nEOF\n',c=dxf.captureDXFSource(source);assert.deepEqual(values(c).filter(([code])=>[5,330,1005,1000].includes(code)),[[5,'1000000000000001'],[330,'1000000000000002'],[1005,'FFFFFFFFFFFFFFFF'],[1000,'FFFFFFFFFFFFFFFF'],[1005,'0']]);assert.equal(Object.hasOwn(c,'references'),false);assert.equal(c.source,source);
});
test('capture limits are inclusive and count structure, comments and EOF',()=>{
  assert.equal(dxf.captureDXFSource(mixed,{maxBytes:200,maxPairs:19,maxSections:3}).pairs.length,19);
  for(const [key,value,code]of [['maxBytes',199,'DXF_CAPTURE_BYTE_LIMIT'],['maxPairs',18,'DXF_CAPTURE_PAIR_LIMIT'],['maxSections',2,'DXF_CAPTURE_SECTION_LIMIT']])assert.throws(()=>dxf.captureDXFSource(mixed,{[key]:value}),e=>{error(code)(e);assert.equal(e.diagnostics[0].source.line,{maxBytes:1,maxPairs:37,maxSections:27}[key]);return true;});
});
test('terminal whitespace does not consume admitted capture pairs',()=>{
  const c=dxf.captureDXFSource('0\nEOF\n \t\n\r\n',{maxPairs:1});assert.equal(c.pairs.length,1);assert.equal(c.trailingStart,6);assert.equal(c.source.slice(6),' \t\n\r\n');
});
test('default byte ceiling accepts exact boundary and refuses one byte more',()=>{
  const source='999\n'+'Q'.repeat(4*1024*1024-11)+'\n0\nEOF\n';assert.equal(dxf.captureDXFSource(source).source.length,4*1024*1024);assert.throws(()=>dxf.captureDXFSource(source+' '),error('DXF_CAPTURE_BYTE_LIMIT'));
});
test('default pair ceiling accepts 65536 pairs and refuses 65537',()=>{
  const source='999\nx\n'.repeat(65535)+'0\nEOF\n';assert.equal(dxf.captureDXFSource(source).pairs.length,65536);assert.throws(()=>dxf.captureDXFSource(source+'999\nx\n'),error('DXF_CAPTURE_PAIR_LIMIT'));
});
test('default section ceiling counts repeated empty sections',()=>{
  const section='0\nSECTION\n2\nPRIVATE\n0\nENDSEC\n',source=section.repeat(4096)+'0\nEOF\n';assert.equal(dxf.captureDXFSource(source).sections.length,4096);assert.throws(()=>dxf.captureDXFSource(section+source),error('DXF_CAPTURE_SECTION_LIMIT'));
});
test('limits reject invalid values and attempts to raise any ceiling',()=>{
  for(const key of ['maxBytes','maxPairs','maxSections'])for(const value of [undefined,null,0,-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER,'1'])assert.throws(()=>dxf.captureDXFSource('0\nEOF',{[key]:value}),error('DXF_CAPTURE_LIMITS'));
  for(const limits of [{maxBytes:4194305},{maxPairs:65537},{maxSections:4097}])assert.throws(()=>dxf.captureDXFSource('0\nEOF',limits),error('DXF_CAPTURE_LIMITS'));
});
test('limit descriptors reject without invoking getters or echoing unknown keys',()=>{
  let calls=0;const getter=Object.defineProperty({},'maxBytes',{enumerable:true,get(){calls++;return 20;}}),bad=[null,[],1,'x',Object.create({maxBytes:20}),Object.defineProperty({},'maxPairs',{value:1}),getter,{[Symbol('limit')]:1},{PRIVATE_PAYLOAD_KEY:1}];
  for(const limits of bad)assert.throws(()=>dxf.captureDXFSource('0\nEOF',limits),e=>{error('DXF_CAPTURE_LIMITS')(e);assert.ok(!JSON.stringify(e.diagnostics).includes('PRIVATE_PAYLOAD'));return true;});assert.equal(calls,0);assert.equal(dxf.captureDXFSource('0\nEOF',Object.assign(Object.create(null),{maxPairs:1})).pairs.length,1);
});
const rejected=[['0\nSECTION\n2\nENTITIES\n0\nEOF\n','DXF_UNCLOSED_SECTION'],['0\nENDSEC\n0\nEOF\n','DXF_UNEXPECTED_ENDSEC'],['0\nEOF\n1\nPRIVATE_PAYLOAD\n','DXF_AFTER_EOF'],['0\nEOF\n999','DXF_INCOMPLETE_PAIR'],['AutoCAD Binary DXF\r\n','DXF_BINARY_UNSUPPORTED'],['0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1018\n9\n$ACADVER\n1\nAC1018\n0\nENDSEC\n0\nEOF\n','DXF_ACADVER_DUPLICATE'],['0\nSECTION\n2\nHEADER\n9\n$ACADVER\n0\nENDSEC\n0\nEOF\n','DXF_ACADVER_INVALID']];
for(const [source,code]of rejected)test(`shared parser refuses ${code} without raw payload`,()=>{
  let ordinary;try{dxf.readDXF(source);}catch(e){ordinary=e;}assert.equal(ordinary.code,code);assert.throws(()=>dxf.captureDXFSource(source),e=>{error(code)(e);assert.deepEqual(e.diagnostics,ordinary.diagnostics);assert.ok(!JSON.stringify(e.diagnostics).includes('PRIVATE_PAYLOAD'));return true;});
});
test('nonstring input retains bounded existing input rejection',()=>{
  for(const source of [null,undefined,1,{},new Uint8Array([0])])assert.throws(()=>dxf.captureDXFSource(source),error('DXF_INPUT_LIMIT'));
});
test('caller mutation and later captures do not alter prior or semantic results',()=>{
  const a=dxf.captureDXFSource(mixed),b=dxf.captureDXFSource(mixed);a.pairs[0].code=1;a.sections[0].name='CHANGED';a.source='changed';assert.deepEqual(rows(b),matrix);assert.deepEqual(b.sections,sectionExpected);assert.equal(b.source,mixed);assert.deepEqual(dxf.readDXF(mixed).header.$X,[[1,'second']]);
});
test('ordinary import retains literal geometry and does not gain raw custody',()=>{
  const source='0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1018\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nLINE\n10\n1.0000000000000002\n20\n-2.75\n11\n10.000000000000002\n21\n0.00000025\n0\nENDSEC\n0\nEOF\n',result=dxf.importDXF(source),native=JSON.parse(result.text);assert.deepEqual(native.entities[0].start,{x:1.0000000000000002,y:-2.75});assert.deepEqual(native.entities[0].end,{x:10.000000000000002,y:0.00000025});assert.deepEqual(native.dxfMetadata,{schemaVersion:1,inputVersion:'AC1018'});assert.deepEqual(Object.keys(dxf.readDXF(source)).sort(),['header','records']);for(const value of [native,result.report])for(const key of ['source','capture','sourceCapture','pairs','sections'])assert.equal(Object.hasOwn(value,key),false);
});

test('capture does not add typed validation to unresolved opaque payload',()=>{
  const source='0\nSECTION\n2\nOBJECTS\n0\nXRECORD\n102\n{UNBALANCED\n1005\nnot-a-hex-handle\n0\nENDSEC\n0\nEOF\n',c=dxf.captureDXFSource(source);assert.equal(c.source,source);assert.deepEqual(values(c).filter(([code])=>code===102||code===1005),[[102,'{UNBALANCED'],[1005,'not-a-hex-handle']]);assert.equal(dxf.readDXF(source).records.length,1);
});
