'use strict';
// Candidate identity is explicit. The current checkout PUBLIC-SOURCE.json is the
// review baseline; historical qa manifests remain archival records.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function loadManifest(file='PUBLIC-SOURCE.json'){
 const baseBytes=fs.readFileSync(path.join(root,'PUBLIC-SOURCE.json')),base=JSON.parse(baseBytes);
 const resolved=path.resolve(root,file),manifest=JSON.parse(fs.readFileSync(resolved));
 if(resolved!==path.join(root,'PUBLIC-SOURCE.json')){
  assert.equal(manifest.format,'LinecraftCandidateSource/1');
  assert.match(String(manifest.baselineCommit||''),/^[a-f0-9]{40}$/,'Candidate baseline commit must be a full SHA');
  assert.equal(manifest.baselineManifestSHA256,sha(baseBytes),'Immutable review baseline changed');
  assert.equal(manifest.desktopRuntimePin,base.desktopRuntimePin);
  const previous=new Map([...base.runtimeFiles,...base.extraResources].map(row=>[row.file,row]));
  const current=[...manifest.runtimeFiles,...manifest.extraResources];
  assert.deepEqual(current.map(row=>row.file).sort(),[...previous.keys()].sort());
  const changes=current.filter(row=>row.sha256!==previous.get(row.file).sha256||row.bytes!==previous.get(row.file).bytes);
  assert.deepEqual(changes.map(row=>row.file).sort(),(manifest.reviewedChanges||[]).map(row=>row.file).sort());
  for(const change of manifest.reviewedChanges||[]){
   const row=current.find(row=>row.file===change.file);
   assert.equal(change.beforeSHA256,previous.get(change.file).sha256);
   assert.equal(change.afterSHA256,row.sha256);
   assert.ok(change.issue&&change.reason,'Every candidate runtime change requires an issue and reason');
  }
 }
 return{manifest,manifestFile:path.relative(root,resolved).replaceAll('\\','/'),candidate:resolved!==path.join(root,'PUBLIC-SOURCE.json')};
}
module.exports={loadManifest,sha};
