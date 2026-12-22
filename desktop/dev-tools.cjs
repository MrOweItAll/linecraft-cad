'use strict';
// Bounded public qualification. Private native recordings are never required or
// replaced with generated expected values. Historical suites are not globbed.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),pins={electron:'44.9.3','electron-builder':'26.15.3',playwright:'1.62.1'};
const suites=[
 'ordinary-grip-input.test.mjs','perpendicular-independent.test.mjs','command-completion.test.mjs','trim-comprehensive.test.mjs',
 'units-independent.test.mjs','advanced-independent.test.mjs','layouts-independent.test.mjs','viewport-object-independent.test.mjs',
 'viewport-scales-independent.test.mjs','roof-hip.test.mjs','clearance-independent.test.mjs',
 'arc-quadrant-snaps.test.mjs',
 'command-aliases.test.mjs',
 'dimcontinue-dimbaseline.test.mjs',
 'dwg-import.test.mjs',
 'dxf-roundtrip.test.mjs',
 'dxf-layer-color-index.test.mjs',
 'dxf-layer-name-matching.test.mjs',
 'dxf-mtext-block-ownership.test.mjs',
 'dxf-mtext-multiple-block-members.test.mjs',
 'dxf-paper-placement.test.mjs',
 'dxf-planar-line-block-member.test.mjs',
 'ellipse-arc-command.test.mjs',
 'ellipse-arc-properties.test.mjs',
 'hatch-circle-reference.test.mjs',
 'intersection-nearest-snap.test.mjs',
 'matchprop-properties.test.mjs',
 'mesh-v14.test.mjs',
 'offset-arc-pline-through.test.mjs',
 'paper-circular-hatch.test.mjs',
 'paper-geometry-clipboard.test.mjs',
 'pickadd-selection.test.mjs',
 'pline-arc-width.test.mjs',
 'plot-document.test.mjs',
 'rotate-scale-reference.test.mjs',
 'transform-displacement.test.mjs'
].map(n=>'tests/'+n);
const supplementalSuites=['tests/desktop-unit.test.cjs','tests/import-files.test.cjs'];
const auxiliaries=[
 'tests/hatch-circle-reference-fixture.mjs','tests/paper-circular-hatch-fixture.mjs','tests/viewport-only-fixture.mjs',
 'tests/mesh-reference.mjs','tests/reference-annotations.mjs','samples/roof-space-H-v19.linecraft','samples/ceiling-space-v110.linecraft','samples/tray-ceiling-v111.linecraft',
 'tests/core.test.mjs','tests/public-core-exclusions.json','tests/export-advanced-sample.mjs','tests/historical-native-fixture.mjs','tests/historical-trim-defaults.cjs','tests/viewport-fixtures-v17.mjs','tests/viewport-scales-fixtures-v18.mjs','tests/ordinary-grip-desktop.cjs','tests/ordinary-grip-confirm.cjs','tests/electron-test-options.cjs','tests/audit-drafting-pdf.py','tests/audit-pdf-geometry.py','tests/pdf-geometry-audit.cjs','tests/dxf-roundtrip.test.mjs','tests/requirements-dev.txt','desktop/dev-tools.cjs','package.json','package-lock.json','PUBLIC-SOURCE.json','tools/verify-public-source.cjs','tests/desktop-unit.test.cjs','tests/import-files.test.cjs'];
const manifest=JSON.parse(fs.readFileSync(path.join(root,'PUBLIC-SOURCE.json'),'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const hashFiles=names=>Object.fromEntries(names.map(n=>[n,sha(fs.readFileSync(path.join(root,n)))]));
const fingerprintNames=[...new Set([...manifest.runtimeFiles,...manifest.extraResources].map(r=>r.file).concat(suites,auxiliaries))].sort();
function dependency(name,entry){
 const base=path.join(root,'node_modules',name);assert.ok(fs.existsSync(base),`Run npm ci: local ${name} is missing.`);
 assert.equal(JSON.parse(fs.readFileSync(path.join(base,'package.json'),'utf8')).version,pins[name],`${name} pin`);
 assert.ok(!fs.lstatSync(path.join(root,'node_modules')).isSymbolicLink(),'node_modules must be an independent local install, not a junction.');
 const file=path.join(base,entry);assert.ok(fs.existsSync(file),`Local ${name} install is incomplete; enable npm install scripts.`);return file;
}
function runtime(){assert.equal(process.platform,'win32','Desktop, installer and production PDF qualification require Windows.');assert.equal(process.arch,'x64');const exe=dependency('electron','dist/electron.exe');assert.equal(fs.readFileSync(path.join(path.dirname(exe),'version'),'utf8').trim().replace(/^v/,''),pins.electron);return exe;}
function childEnvironment(){const env={...process.env};for(const n of ['ELECTRON_RUN_AS_NODE','ELECTRON_OVERRIDE_DIST_PATH','CAD_ELECTRON_RUNTIME','CAD_PLAYWRIGHT_MODULE','NODE_PATH'])delete env[n];return env;}
function run(executable,args,log){return new Promise((resolve,reject)=>{
 const output=fs.createWriteStream(log,{flags:'wx'}),child=spawn(executable,args,{cwd:root,env:childEnvironment(),windowsHide:true,stdio:['ignore','pipe','pipe']});
 child.stdout.pipe(output,{end:false});child.stderr.pipe(output,{end:false});
 let failed=false;child.once('error',error=>{failed=true;output.end();reject(error);});
 child.once('close',(code,signal)=>{output.end(()=>{if(failed)return;const text=fs.readFileSync(log,'utf8');if(code===0)resolve(text);else reject(Error(`Stage exited ${code??signal}; see ${path.relative(root,log)}\n${text.split(/\r?\n/).slice(-60).join('\n')}`));});});
 const stop=()=>child.kill();process.once('SIGINT',stop);process.once('SIGTERM',stop);child.once('close',()=>{process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);});
});}
function counts(tap){const result={};for(const key of ['tests','pass','fail','cancelled','skipped']){const matches=[...tap.matchAll(new RegExp('^# '+key+' (\\d+)\\s*$','gm'))];assert.ok(matches.length,`Missing TAP ${key} summary`);result[key]=Number(matches.at(-1)[1]);}assert.equal(result.fail,0);assert.equal(result.cancelled,0);return result;}
function verifySource(){assert.equal(manifest.desktopRuntimePin,pins.electron);assert.equal(manifest.version,require('../package.json').version);assert.equal(manifest.runtimeFiles.length,113);assert.equal(manifest.extraResources.length,12);
 const names=[...manifest.runtimeFiles,...manifest.extraResources].map(item=>item.file);
 assert.equal(new Set(names).size,names.length,'Duplicate manifest path');
 const architecture=fs.readdirSync(path.join(root,'architecture')).filter(name=>name.endsWith('.mjs')).map(name=>'architecture/'+name);
 const included=require('../package.json').build.files.flatMap(name=>name==='architecture/*.mjs'?architecture:[name]);
 assert.deepEqual(manifest.runtimeFiles.map(item=>item.file).sort(),included.sort(),'Package inputs must match the runtime manifest');
 for(const item of [...manifest.runtimeFiles,...manifest.extraResources]){assert.ok(!path.isAbsolute(item.file)&&!item.file.split(/[\\/]/).includes('..'));const bytes=fs.readFileSync(path.join(root,item.file));assert.equal(bytes.length,item.bytes,item.file);assert.equal(sha(bytes),item.sha256,item.file);}return{runtimeFiles:113,extraResources:12};}
function verifyPackaged(executable){
 verifySource();const asar=require('@electron/asar'),resources=path.join(path.dirname(path.resolve(executable)),'resources'),archive=path.join(resources,'app.asar');
 for(const item of manifest.runtimeFiles)assert.equal(sha(asar.extractFile(archive,item.file)),item.sha256,item.file);
 for(const item of manifest.extraResources){const target=item.file.startsWith('third-party/')?item.file:'structural/linecraft-structural-adapter.py';assert.equal(sha(fs.readFileSync(path.join(resources,target))),item.sha256,target);}
 const metadata=JSON.parse(asar.extractFile(archive,'package.json'));assert.equal(metadata.version,manifest.version);assert.equal(metadata.main,'desktop/main.cjs');return{runtimeFiles:113,extraResources:12,archiveSHA256:sha(fs.readFileSync(archive))};
}
function stable(report){const after=hashFiles(fingerprintNames),changed=Object.keys(after).filter(n=>after[n]!==report.sourceSHA256[n]);report.changedSource=changed;assert.deepEqual(changed,[],'Bound public inputs changed during qualification.');}
async function stage(report,name,executable,args,validate){
 const row={name,status:'running',command:[path.relative(root,executable)||executable,...args],log:path.join(report.logDirectory,String(report.stages.length+1).padStart(2,'0')+'-'+name.replace(/[^a-z0-9-]+/gi,'-').toLowerCase()+'.log'),startedAt:new Date().toISOString()};report.stages.push(row);console.log(`[Public ${report.stages.length}] ${name}`);
 try{const text=await run(executable,args,row.log);if(validate)row.evidence=await validate(text);row.status='passed';console.log('PASS '+name);}catch(error){row.status='failed';row.error=error.message;throw error;}finally{row.completedAt=new Date().toISOString();}
}
async function pure(report){
 fs.mkdirSync(path.join(root,'samples'),{recursive:true});
 await stage(report,'generate original numerical advanced exchange sample',process.execPath,['tests/export-advanced-sample.mjs'],()=>Object.fromEntries(['samples/advanced-v14-reference.linecraft','samples/advanced-v14-reference.dxf'].map(file=>[file,sha(fs.readFileSync(path.join(root,file)))])));
 const exclusions=JSON.parse(fs.readFileSync(path.join(root,'tests/public-core-exclusions.json'),'utf8'));assert.equal(exclusions.exactExcludedCases.length,12);
 const core=fs.readFileSync(path.join(root,'tests/core.test.mjs'),'utf8');for(const item of exclusions.exactExcludedCases)assert.ok(core.includes(item.name),`Exclusion disappeared: ${item.name}`);
 const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),pattern='^(?:'+exclusions.exactExcludedCases.map(item=>escape(item.name)).join('|')+')$';
 await stage(report,'generated core; twelve explicitly unavailable private reference cases',process.execPath,['--test','--test-reporter=tap','--test-skip-pattern',pattern,'tests/core.test.mjs'],text=>{const c=counts(text);assert.equal(c.tests,307);assert.equal(c.pass,307);assert.equal(c.skipped,0);return{...c,declaredOriginalCases:319,excludedCount:12,excluded:exclusions.exactExcludedCases.map(item=>item.name),accounting:'Node24 omits excluded selections from TAP totals.307 executed plus12 explicitly unavailable references accounts for319 original declarations.'};});
 for(const file of suites)await stage(report,file,process.execPath,['--test','--test-reporter=tap',file],text=>{const c=counts(text);assert.equal(c.skipped,0);assert.ok(c.tests>0);assert.equal(c.pass,c.tests);return c;});
 for(const file of supplementalSuites)await stage(report,file,process.execPath,[file],text=>{
  if(file.endsWith('desktop-unit.test.cjs')){const reportJSON=JSON.parse(fs.readFileSync(path.join(root,'tests/desktop-security-results.json'),'utf8'));assert.equal(reportJSON.failed,0);assert.ok(reportJSON.passed>0);return{tests:reportJSON.passed+reportJSON.failed,pass:reportJSON.passed,fail:reportJSON.failed};}
  const match=text.match(/(\d+)\/(\d+) passed/);assert.ok(match,`Missing import-files summary in ${file}`);assert.equal(match[1],match[2]);return{tests:Number(match[2]),pass:Number(match[1]),fail:0};
 });
  if(process.platform==='win32')await independentPdfAudit(report);
 const summary={format:'LinecraftPublicPureSummary/1',scope:'Generated public cases; private native-recording cases explicitly excluded, not passed.',version:report.version,node:report.node,status:'passed',core:report.stages.find(row=>row.name.startsWith('generated core;')).evidence,suites:report.stages.filter(row=>suites.includes(row.name)).map(row=>({file:row.name,...row.evidence})),sourceSHA256:report.sourceSHA256,completedAt:new Date().toISOString()};
 fs.writeFileSync(path.join(root,'work/public-pure-results.json'),JSON.stringify(summary,null,2)+'\n');
}
async function independentPdfAudit(report){
 if(!fs.existsSync(path.join(root,'node_modules/electron/dist/electron.exe')))await stage(report,'bootstrap pinned local Electron runtime',process.execPath,[dependency('electron','install.js')]);
 const exe=runtime();
 await stage(report,'independent PDF geometry audit of production printToPDF output',exe,['tests/pdf-geometry-audit.cjs','--linecraft-test-hidden'],()=>{
  const file=path.join(root,'tests/pdf-geometry-audit-results.json'),result=JSON.parse(fs.readFileSync(file,'utf8'));
  assert.equal(result.status,'passed');assert.equal(result.passed,2);assert.equal(result.total,2);
  return{passed:result.passed,total:result.total,pdfSHA256:result.pdfSHA256,scope:'Actual production PDF bytes measured by an independent PyMuPDF reader; plot-document HTML is not the audited artifact.'};
 });
}
async function desktop(report,executable,entry,prefix){
 dependency('playwright','index.js');if(!entry)report.packagedBefore=verifyPackaged(executable);
 await stage(report,`actual hidden ${prefix}:32 checks and independent PDF9`,process.execPath,['tests/ordinary-grip-desktop.cjs',path.resolve(executable),entry,prefix],()=>{
  const file=path.join(root,'tests',prefix+'-results.json'),result=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(result.total,32);assert.equal(result.passed,32);assert.equal(result.failed,0);assert.equal(result.sourceUnchangedDuringRun,true);assert.equal(result.outputs.pdfAudit.total,9);assert.equal(result.outputs.pdfAudit.passed,9);assert.equal(result.hiddenWindowVerified,true);assert.equal(result.application.packaged,!entry);
  return{application:result.application,report:path.relative(root,file),reportSHA256:sha(fs.readFileSync(file)),passed:32,total:32,pdf:result.outputs.pdf,pdfSHA256:result.outputs.pdfSHA256,pdfAudit:result.outputs.pdfAudit,scope:result.evidenceClass};
 });if(!entry)report.packagedAfter=verifyPackaged(executable);
}
function assertQaLock(){
 const lock=path.join(root,'work','quality-gate.lock.json');
 if(!fs.existsSync(lock))return;
 const held=JSON.parse(fs.readFileSync(lock,'utf8'));
 if(process.env.LINECRAFT_QA_LOCK_ID&&held.id===process.env.LINECRAFT_QA_LOCK_ID)return;
 const error=Error('EEXIST: another quality-gate lock is held; refuse overlapping public qualification.');
 error.code='EEXIST';
 throw error;
}
async function main(){
 const[command='test',installed]=process.argv.slice(2);assert.ok(['test','test-desktop','unpacked','release','dev','test-installed'].includes(command),'Commands: dev | test | test-desktop | unpacked | release | test-installed <exe>');
 if(command!=='dev')assertQaLock();
 if(command==='dev'){fs.mkdirSync(path.join(root,'work'),{recursive:true});if(!fs.existsSync(path.join(root,'node_modules/electron/dist/electron.exe')))await run(process.execPath,[dependency('electron','install.js')],path.join(root,'work/electron-bootstrap-'+Date.now()+'.log'));const exe=runtime();return run(exe,[path.join(root,'desktop/main.cjs'),`--user-data-dir=${path.join(root,'work/development-profile')}`],path.join(root,'work/dev-'+Date.now()+'.log'));}
 const work=path.join(root,'work');fs.mkdirSync(work,{recursive:true});const logDirectory=path.join(work,'public-gate-'+command+'-'+Date.now());fs.mkdirSync(logDirectory,{recursive:false});
 const report={format:'LinecraftPublicGate/1',scope:'Generated public qualification only. No private native recordings, client drawings, ordinary installed desktop input, OS choosers or real clipboard access. Installed command means hidden runner acceptance, not native human review.',command,version:require('../package.json').version,node:process.version,platform:process.platform,arch:process.arch,startedAt:new Date().toISOString(),logDirectory,sourceSHA256:hashFiles(fingerprintNames),stages:[]};
 try{
  report.runtimeBefore=verifySource();
  if(command==='test-installed'){assert.ok(installed,'test-installed requires the installed executable path');await desktop(report,installed,'','ordinary-grip-public-installed');}
  else{
   if(command!=='test-desktop')await pure(report);
   if(command!=='test'){
    if(!fs.existsSync(path.join(root,'node_modules/electron/dist/electron.exe')))await stage(report,'bootstrap pinned local Electron runtime',process.execPath,[dependency('electron','install.js')]);
    const exe=runtime();report.dependencies=Object.fromEntries(Object.keys(pins).map(name=>{dependency(name,name==='electron'?'dist/electron.exe':name==='playwright'?'index.js':'cli.js');return[name,pins[name]];}));
    if(command==='test-desktop')await independentPdfAudit(report);
    await desktop(report,exe,path.join(root,'desktop/main.cjs'),'ordinary-grip-public-source');
    if(['unpacked','release'].includes(command)){
     const builder=dependency('electron-builder','cli.js'),unpacked=path.join(root,'Windows-Release/win-unpacked'),builtExe=path.join(unpacked,'Linecraft CAD.exe');stable(report);
     await stage(report,'build Windows x64 unpacked application',process.execPath,[builder,'--publish','never','--win','--x64','--dir','--projectDir',root,`-c.electronDist=${path.dirname(exe)}`]);
     await desktop(report,builtExe,'','ordinary-grip-public-unpacked');stable(report);
     if(command==='release')await stage(report,'compile NSIS from tested unpacked application',process.execPath,[builder,'--publish','never','--win','nsis','--x64','--projectDir',root,'--prepackaged',unpacked],()=>{const file=path.join(root,'Windows-Release',`Linecraft-CAD-${report.version}-Setup.exe`),bytes=fs.readFileSync(file);report.installer={file,bytes:bytes.length,sha256:sha(bytes),installed:false};return report.installer;});
    }
   }
  }
  report.runtimeAfter=verifySource();stable(report);report.status='passed';
 }catch(error){report.status='failed';report.error=error.stack||String(error);process.exitCode=1;}
 finally{
  report.completedAt=new Date().toISOString();report.passed=report.stages.filter(r=>r.status==='passed').length;report.total=report.stages.length;
  const filename=path.join(work,`public-${command==='test'?'test':command}-results.json`);fs.writeFileSync(path.join(logDirectory,'results.json'),JSON.stringify(report,null,2)+'\n');fs.writeFileSync(filename,JSON.stringify(report,null,2)+'\n');console.log(`${report.status}: ${report.passed}/${report.total} public stages; ${path.relative(root,filename)}`);if(report.error)console.error(report.error);
 }
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
