'use strict';
// Candidate identity is explicit. The published baseline is never rewritten.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function loadManifest(file='PUBLIC-SOURCE.json'){
 const baseBytes=fs.readFileSync(path.join(root,'PUBLIC-SOURCE.json')),base=JSON.parse(baseBytes);
 assert.equal(sha(baseBytes),'c7cb2c46702e7e88b7ddd84aa83b038bf52aa0a5901d3154bf3fb60bba41b5c7','Published v1.36 baseline manifest bytes changed');
 const resolved=path.resolve(root,file),manifest=JSON.parse(fs.readFileSync(resolved));
 if(resolved!==path.join(root,'PUBLIC-SOURCE.json')){
  assert.equal(manifest.format,'LinecraftCandidateSource/1');
  assert.equal(manifest.baselineCommit,'f37aba5ebe19f27088847cd8f983ecf5facf8eac');
  assert.equal(manifest.baselineManifestSHA256,sha(baseBytes),'Immutable release baseline changed');
  assert.notEqual(manifest.version,base.version,'Candidate needs a distinct application version');
  assert.equal(manifest.desktopRuntimePin,base.desktopRuntimePin);
  const previous=new Map([...base.runtimeFiles,...base.extraResources].map(row=>[row.file,row]));
  const current=[...manifest.runtimeFiles,...manifest.extraResources];
  const additions=Object.hasOwn(manifest,'reviewedRuntimeAdditions')?manifest.reviewedRuntimeAdditions:[];
  assert.ok(Array.isArray(additions),'Reviewed runtime additions must be an array');
  const names=current.map(row=>row.file);assert.ok(names.every(name=>typeof name==='string'));
  assert.equal(new Set(names.map(name=>name.toLowerCase())).size,names.length,'Duplicate or aliased runtime/resource name');
  const added=manifest.runtimeFiles.filter(row=>!previous.has(row.file));
  assert.deepEqual(manifest.extraResources.map(row=>row.file).sort(),base.extraResources.map(row=>row.file).sort(),'Resources cannot be added, removed or reclassified');
  assert.deepEqual(manifest.runtimeFiles.filter(row=>previous.has(row.file)).map(row=>row.file).sort(),base.runtimeFiles.map(row=>row.file).sort(),'Baseline runtime membership must be retained');
  assert.equal(new Set(additions.map(row=>row.file?.toLowerCase())).size,additions.length,'Duplicate runtime addition review');
  assert.deepEqual(added.map(row=>row.file).sort(),additions.map(row=>row.file).sort(),'Every added runtime module needs exactly one review');
  for(const addition of additions){
   assert.deepEqual(Object.keys(addition).sort(),['afterSHA256','file','issue','reason']);
   assert.ok(typeof addition.file==='string'&&(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*\.mjs$/.test(addition.file)||['layer-name-editor.html','annotation-content-editor.html','command-editor.html','reference-search-editor.html','layout-name-editor.html','viewport-scale-editor.html','text-style-name-editor.html','dim-style-name-editor.html','dim-prefix-editor.html','dim-suffix-editor.html','dim-tick-width-editor.html','dim-arrow-size-editor.html','dim-gap-editor.html','dim-extension-offset-editor.html','dim-extension-overshoot-editor.html','dim-scale-editor.html','dim-precision-editor.html','dim-text-height-editor.html','text-style-height-editor.html','text-style-rotation-editor.html','text-style-width-editor.html','grid-spacing-editor.html','linear-precision-editor.html','angular-precision-editor.html','structural-label-editor.html','structural-area-editor.html','assignment-area-editor.html','assignment-label-editor.html','dead-load-label-editor.html','dead-load-psf-editor.html','boundary-x-editor.html','boundary-y-editor.html','arch-wall-thickness-editor.html','arch-wall-base-editor.html','arch-wall-bearing-editor.html','arch-wall-x1-editor.html','arch-wall-y1-editor.html','arch-wall-x2-editor.html','arch-wall-y2-editor.html','arch-node-x-editor.html','arch-node-y-editor.html','arch-opening-station-editor.html','arch-opening-width-editor.html','arch-opening-sill-editor.html','arch-opening-head-editor.html','arch-span-value-editor.html','arch-room-label-editor.html','arch-room-ceiling-editor.html','arch-room-target-editor.html','arch-roof-min-x-editor.html'].includes(addition.file))&&addition.file.length<=120,'Only canonical top-level runtime modules or the reviewed layer-name editor document may be added');
   assert.ok(!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])\./i.test(addition.file),'Windows device names are not runtime modules');
   assert.ok(!previous.has(addition.file),'A baseline file is not an addition');
   assert.ok(typeof addition.afterSHA256==='string'&&/^[a-f0-9]{64}$/.test(addition.afterSHA256));
   for(const key of ['issue','reason'])assert.ok(typeof addition[key]==='string'&&addition[key].trim().length>0&&addition[key].length<=1000,'Every addition requires a bounded issue and reason');
   const row=added.find(item=>item.file===addition.file);assert.equal(row.sha256,addition.afterSHA256);assert.ok(Number.isSafeInteger(row.bytes)&&row.bytes>0);
  }
  const changes=current.filter(row=>previous.has(row.file)&&(row.sha256!==previous.get(row.file).sha256||row.bytes!==previous.get(row.file).bytes));
  assert.deepEqual(changes.map(row=>row.file).sort(),manifest.reviewedChanges.map(row=>row.file).sort());
  for(const change of manifest.reviewedChanges){
   const row=current.find(row=>row.file===change.file);
   assert.equal(change.beforeSHA256,previous.get(change.file).sha256);
   assert.equal(change.afterSHA256,row.sha256);
   assert.ok(change.issue&&change.reason,'Every candidate runtime change requires an issue and reason');
  }
 }
 return{manifest,manifestFile:path.relative(root,resolved),candidate:resolved!==path.join(root,'PUBLIC-SOURCE.json')};
}
function verifySourcePaths(manifest){
 const realRoot=fs.realpathSync(root);
 for(const row of [...manifest.runtimeFiles,...manifest.extraResources]){
  const parts=row.file.split(/[\\/]/);let component=root;for(const part of parts){component=path.join(component,part);assert.ok(!fs.lstatSync(component).isSymbolicLink(),'Manifest source path must not contain links');}
  const file=path.join(root,row.file),status=fs.lstatSync(file),real=fs.realpathSync(file),relative=path.relative(realRoot,real);
  assert.ok(status.isFile()&&!status.isSymbolicLink(),'Manifest source entries must be regular files');
  assert.ok(relative&&!relative.startsWith(`..${path.sep}`)&&relative!=='..'&&!path.isAbsolute(relative),'Manifest source entry escapes its real root');
 }
}
function verifyArchiveNames(manifest,names){assert.equal(JSON.stringify([...names].sort()),JSON.stringify(manifest.runtimeFiles.map(row=>row.file).concat('package.json').sort()),'Archive leaf membership differs from the reviewed manifest');}
module.exports={loadManifest,sha,verifySourcePaths,verifyArchiveNames};
