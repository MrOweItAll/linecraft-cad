import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readDXF,importDXF} from '../dwg-import.mjs';
import {createEditor} from '../core.mjs';
import adapter from '../desktop/import-files.cjs';

// Literal envelopes from the 2005 reference, printed pp.164-166 (PDF170-172).
// Reduced records exercise the parser; they are not AutoCAD-qualified files.
const text=pairs=>pairs.flat().join('\n')+'\n';
const line=[[0,'LINE'],[5,'ABCDEF1234567890'],[10,1],[20,2],[11,11],[21,2]];
const section=(name,content=[])=>[[0,'SECTION'],[2,name],...content,[0,'ENDSEC']];
const valid=[...section('HEADER',[[9,'$ACADVER'],[1,'AC1018']]),...section('ENTITIES',line),[0,'EOF']];
const malformed=[
  {name:'EOF inside an unclosed section',pairs:[[0,'SECTION'],[2,'ENTITIES'],...line,[0,'EOF']],code:'DXF_UNCLOSED_SECTION',line:17,section:'ENTITIES',type:'LINE',handle:'ABCDEF1234567890'},
  {name:'nested SECTION',pairs:[[0,'SECTION'],[2,'ENTITIES'],...line,[0,'SECTION'],[2,'OBJECTS'],[0,'ENDSEC'],[0,'EOF']],code:'DXF_NESTED_SECTION',line:17,section:'ENTITIES',type:'LINE'},
  {name:'unmatched ENDSEC',pairs:[[0,'ENDSEC'],[0,'EOF']],code:'DXF_UNEXPECTED_ENDSEC',line:1},
  {name:'record outside any section',pairs:[...line,[0,'EOF']],code:'DXF_OUTSIDE_SECTION',line:1},
  {name:'field outside any section',pairs:[[10,42],[0,'EOF']],code:'DXF_OUTSIDE_SECTION',line:1},
  {name:'blank section name',pairs:[[0,'SECTION'],[2,''],[0,'ENDSEC'],[0,'EOF']],code:'DXF_SECTION_NAME',line:3},
  {name:'section name has wrong code',pairs:[[0,'SECTION'],[1,'ENTITIES'],[0,'ENDSEC'],[0,'EOF']],code:'DXF_SECTION_NAME',line:3},
  {name:'SECTION without a name',pairs:[[0,'SECTION']],code:'DXF_SECTION_NAME',line:3},
  {name:'missing EOF',pairs:section('ENTITIES',line),code:'DXF_MISSING_EOF',line:19},
  {name:'record after EOF',pairs:[...valid,...line],code:'DXF_AFTER_EOF',line:31},
  {name:'second EOF',pairs:[...valid,[0,'EOF']],code:'DXF_AFTER_EOF',line:31},
  {name:'SECTION after EOF',pairs:[...valid,...section('OBJECTS')],code:'DXF_AFTER_EOF',line:31},
];
for(const fixture of malformed)test(`reject ${fixture.name} with a source-located diagnostic`,()=>{
  assert.throws(()=>readDXF(text(fixture.pairs)),error=>{
    assert.equal(error.name,'DXFParseError');assert.equal(error.code,fixture.code);
    assert.equal(error.diagnostics.length,1);const d=error.diagnostics[0];
    assert.equal(d.code,fixture.code);assert.equal(d.severity,'error');assert.equal(d.affectedCapability,'parse/import');
    assert.deepEqual(d.source,{line:fixture.line,pair:(fixture.line+1)/2});
    assert.equal(d.section,fixture.section??null);
    if(fixture.type)assert.equal(d.record.type,fixture.type);
    if(fixture.handle)assert.equal(d.record.handle,fixture.handle);
    return true;
  });
});

test('incomplete final code/value pair is rejected instead of ignored',()=>{
  assert.throws(()=>readDXF(text(valid)+'10'),e=>e.code==='DXF_INCOMPLETE_PAIR'&&e.diagnostics[0].source.line===31);
});
test('invalid group code reports its exact line and current record',()=>{
  const input=text([[0,'SECTION'],[2,'ENTITIES'],...line])+ 'not-a-code\n5\n';
  assert.throws(()=>readDXF(input),e=>e.code==='DXF_GROUP_CODE'&&e.diagnostics[0].source.line===17&&e.diagnostics[0].record.handle==='ABCDEF1234567890');
});
test('out-of-range group code is structured',()=>{
  assert.throws(()=>readDXF(text([[0,'SECTION'],[2,'ENTITIES'],...line,[1072,1],[0,'ENDSEC'],[0,'EOF']])),e=>e.code==='DXF_GROUP_CODE_RANGE');
});
test('ordinary BOM and four established transports preserve exact geometry',()=>{
  for(const ending of ['\n','\r','\r\n','\r\r\n'])for(const bom of ['', '\uFEFF']){
    const result=importDXF(bom+text(valid).replaceAll('\n',ending)),e=JSON.parse(result.text).entities[0];
    assert.equal(e.type,'LINE');assert.deepEqual(e.start,{x:1,y:2});assert.deepEqual(e.end,{x:11,y:2});
  }
});
test('whitespace-only suffix and a file without a final newline are admitted',()=>{
  for(const suffix of ['', '\n', '\n \t\n'])assert.equal(readDXF(text(valid)+suffix).records.length,1);
  assert.equal(readDXF(text(valid).slice(0,-1)).records.length,1);
});
test('comments may appear before sections, between SECTION and name, and between sections',()=>{
  const pairs=[[999,'before'],[0,'SECTION'],[999,'between marker and name'],[2,'ENTITIES'],...line,[999,'inside'],[0,'ENDSEC'],[999,'between sections'],[0,'EOF']];
  const parsed=readDXF(text(pairs));assert.equal(parsed.records.length,1);
  assert.equal(JSON.parse(importDXF(text(pairs)).text).entities.length,1);
});
test('EOF-only and external comments retain the established parser admission',()=>{
  assert.equal(readDXF('999\nx\n0\nEOF\n').records.length,0);
});
test('comments following EOF are ignored but cannot conceal a later record',()=>{
  assert.equal(readDXF(text([...valid,[999,'trailing comment']])).records.length,1);
  assert.throws(()=>readDXF(text([...valid,[999,'trailing comment'],...line])),e=>e.code==='DXF_AFTER_EOF');
});
test('comment marker words and empty comment values do not change structure',()=>{
  const pairs=[[999,'SECTION'],[0,'SECTION'],[999,'EOF'],[2,'ENTITIES'],...line,[999,'ENDSEC'],[0,'ENDSEC'],[0,'EOF'],[999,'']];
  assert.equal(readDXF(text(pairs)).records.length,1);
});
test('blank string fields and marker words remain literal record values',()=>{
  const groups=[[1,''],[3,'SECTION'],[3,'EOF'],[3,'ENDSEC']];
  const parsed=readDXF(text([...section('ENTITIES',[[0,'TEXT'],...groups]),[0,'EOF']]));assert.deepEqual(parsed.records[0].groups,groups);
});
test('section-level thumbnail and unknown payloads do not require entity markers',()=>{
  assert.deepEqual(readDXF(text([...section('THUMBNAILIMAGE',[[90,2],[310,'0011']]),...section('PRIVATE',[[1,'raw']]),[0,'EOF']])).records,[]);
  // Envelope admission is not preservation through semantic import/native save.
});
test('blank code rows inside data are rejected rather than removed',()=>{
  assert.throws(()=>readDXF(text([[0,'SECTION'],[2,'ENTITIES'],...line,[' ',1],[0,'ENDSEC'],[0,'EOF']])),e=>e.code==='DXF_GROUP_CODE'&&e.diagnostics[0].source.line===17);
});
test('DIMSTYLE diagnostic identity reads handle code 105 without numeric conversion',()=>{
  assert.throws(()=>readDXF(text([[0,'SECTION'],[2,'TABLES'],[0,'DIMSTYLE'],[5,'A'],[105,'FFFFFFFFFFFFFFFF'],[0,'EOF']])),e=>e.diagnostics[0].record.handle==='FFFFFFFFFFFFFFFF');
});
test('missing EOF retains the terminal line after comments and CRCRLF transport',()=>{
  assert.throws(()=>readDXF(text([...section('ENTITIES',line),[999,'EOF']]).replaceAll('\n','\r\r\n')),e=>e.code==='DXF_MISSING_EOF'&&e.diagnostics[0].source.line===21);
});
test('diagnostic identities are bounded and cannot echo arbitrary source paths or payloads',()=>{
  for(const unsafe of ['C:\\private\\client.dwg','/private/client.dwg','SECRET '.repeat(1000),'A'.repeat(1000)]){
    const input=text([[0,'SECTION'],[2,unsafe],[0,unsafe],[5,'A'],[0,'EOF']]);
    assert.throws(()=>readDXF(input),e=>{
      const d=e.diagnostics[0];assert.equal(d.section,'(unrecognized)');assert.equal(d.record.type,'(unrecognized)');assert.equal(d.record.handle,'A');assert.ok(JSON.stringify(d).length<512);assert.ok(!JSON.stringify(d).includes(unsafe));return true;
    });
  }
});
test('repeated tags, subclasses, control groups and unknown records remain ordered',()=>{
  const groups=[[5,'1000000000000001'],[100,'AcDbEntity'],[102,'{APP'],[330,'A'],[102,'}'],[100,'Custom'],[10,1],[20,2],[10,3],[20,4],[1001,'TEST'],[1002,'{'],[1000,'a'],[1000,'b'],[1002,'}']];
  const input=text([...section('PRIVATE',[[0,'UNKNOWN'],...groups]),[0,'EOF']]);
  assert.deepEqual(readDXF(input).records,[{section:'PRIVATE',type:'UNKNOWN',groups:groups.map(([c,v])=>[c,String(v)])}]);
});
test('TABLE advisory count does not limit record parsing',()=>{
  const parsed=readDXF(text([...section('TABLES',[[0,'TABLE'],[2,'LAYER'],[70,0],[0,'LAYER'],[2,'0'],[0,'ENDTAB']]),[0,'EOF']]));
  assert.deepEqual(parsed.records.map(r=>r.type),['TABLE','LAYER','ENDTAB']);
});
test('BOM-prefixed binary sentinel is explicitly unsupported',()=>{
  assert.throws(()=>readDXF('\uFEFFAutoCAD Binary DXF\r\n\x1a\0'),e=>e.code==='DXF_BINARY_UNSUPPORTED'&&/Binary DXF/.test(e.message));
});
test('malformed input rejects before creating a candidate editor',()=>{
  let calls=0;assert.throws(()=>importDXF(text(malformed[0].pairs),{createEditor:()=>{calls++;throw Error('Unexpected candidate');}}));assert.equal(calls,0);
});
test('desktop adapter preserves original bytes and existing editor when malformed DXF fails',async()=>{
  const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','work');await fs.mkdir(root,{recursive:true});
  const directory=await fs.mkdtemp(path.join(root,'dxf-section-')),filename=path.join(directory,'owned.dxf'),bytes=Buffer.from(text(malformed[0].pairs));
  await fs.writeFile(filename,bytes);const editor=createEditor();assert.equal(editor.execute('LINE').ok,true);assert.equal(editor.execute('2,3').ok,true);assert.equal(editor.execute('12,3').ok,true);assert.equal(editor.execute('').ok,true);
  editor.state.selectionIds=[editor.state.entities[0].id];
  const before=editor.serialize(),revision=editor.state.revision,selection=[...editor.state.selectionIds],canUndo=editor.canUndo,canRedo=editor.canRedo;let validations=0,spawns=0,closed=0;
  assert.equal(typeof revision,'number');assert.equal(canUndo,true);
  const sourceFS={...fs,async open(...args){const handle=await fs.open(...args);return{stat:()=>handle.stat(),read:(...args)=>handle.read(...args),close:async()=>{closed++;await handle.close();}};}};
  const importer=adapter.createDrawingImporter({converterPath:path.join(directory,'unused.exe'),converterArguments:()=>[],parseDXF:bytes=>importDXF(bytes.toString('utf8')),validateDrawing:text=>{validations++;assert.equal(createEditor().importJSON(text).ok,true);},spawn:()=>{spawns++;throw Error('Unexpected converter');},fs:sourceFS,tempRoot:directory});
  await assert.rejects(importer.importDrawing(filename),e=>e.code==='DXF_UNCLOSED_SECTION');
  assert.equal(validations,0);assert.equal(spawns,0);assert.equal(closed,1);assert.equal(editor.serialize(),before);assert.equal(editor.state.revision,revision);assert.deepEqual(editor.state.selectionIds,selection);assert.equal(editor.canUndo,canUndo);assert.equal(editor.canRedo,canRedo);assert.deepEqual(await fs.readFile(filename),bytes);
  await fs.writeFile(filename,text(valid));const candidate=await importer.importDrawing(filename);assert.equal(validations,1);assert.equal(closed,2);assert.equal(spawns,0);assert.equal(candidate.importInfo.importedEntities,1);assert.equal(editor.serialize(),before);assert.equal(editor.state.revision,revision);assert.deepEqual(editor.state.selectionIds,selection);
});
