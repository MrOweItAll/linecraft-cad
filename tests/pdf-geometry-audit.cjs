'use strict';
// Produce one actual printToPDF sheet through the production plot service, then
// audit the PDF bytes with an independent reader. Plot-document HTML is not the
// measured artifact.
const electron=require('electron'),fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),{pathToFileURL}=require('node:url'),{createHash,randomUUID}=require('node:crypto');
const {createPlotService}=require('../desktop/plot-files.cjs');
if(!process.argv.includes('--linecraft-test-hidden'))throw Error('Only explicitly hidden PDF rendering is permitted.');
const root=path.resolve(__dirname,'..'),work=path.join(root,'work','pdf-geometry-audit-'+Date.now());
const hash=data=>createHash('sha256').update(data).digest('hex');
electron.app.setPath('userData',path.join(work,'isolated-profile'));
electron.app.on('window-all-closed',()=>{});
let destination,prepared,windows=[];
class HiddenWindow extends electron.BrowserWindow{
 constructor(options){assert.equal(options.show,false);super(options);windows.push(this);}
}
async function atomicWrite(filename,data){
 const temporary=path.join(path.dirname(filename),`.${path.basename(filename)}.${randomUUID()}.tmp`);
 let handle;
 try{handle=await fs.open(temporary,'wx');await handle.writeFile(data);await handle.sync();await handle.close();handle=null;await fs.rename(temporary,filename);}
 finally{if(handle)await handle.close();await fs.rm(temporary,{force:true});}
}
async function main(){
 await fs.mkdir(work,{recursive:true});
 const {createEditor}=await import(pathToFileURL(path.join(root,'core.mjs')).href);
 const plot=await import(pathToFileURL(path.join(root,'plot-document.mjs')).href);
 const editor=createEditor({settings:{units:'mm',gridEnabled:false,snapEnabled:false},entities:[{id:'audit-line',type:'LINE',layer:'0',start:{x:0,y:0},end:{x:100,y:0}}]});
 const text=editor.serialize();
 destination=path.join(work,'geometry.pdf');
 const service=createPlotService({
  BrowserWindow:HiddenWindow,
  dialog:{showSaveDialog:async()=>({canceled:false,filePath:destination}),showOpenDialog:async()=>({canceled:true,filePaths:[]})},
  getMainWindow:()=>null,getTitle:()=>'PDF geometry audit',
  normalizePlotOptions:plot.normalizePlotOptions,
  buildPlotHTML:(sources,options)=>{prepared=plot.buildPlotHTML(sources,{options,createEditor});return prepared;},
  fontCalibration:plot.PLOT_FONT_CALIBRATION,atomicWrite,
  validateDrawing:drawing=>{const next=createEditor(),result=next.importJSON(drawing);if(!result.ok)throw Error(result.message);}
 });
 const result=await service.plotPDF({text,options:{paper:'A4',orientation:'landscape',scaleMode:'scale',ratio:1,margin:10,space:'model'}});
 assert.equal(result.ok,true,result.error);
 const bytes=await fs.readFile(destination);
 assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
 const receipt=path.join(work,'pdf-geometry-audit.json');
 const python=process.env.CAD_PYTHON||(process.platform==='win32'?'python':'python3');
 const audit=spawnSync(python,[path.join(root,'tests/audit-pdf-geometry.py'),'--pdf',destination,'--receipt',receipt,'--width-mm','297','--height-mm','210','--line-mm','100'],{encoding:'utf8',windowsHide:true});
 process.stdout.write(audit.stdout||'');process.stderr.write(audit.stderr||'');
 assert.equal(audit.status,0,audit.error?.message||audit.stderr||'Independent PDF geometry audit failed.');
 const report=JSON.parse(await fs.readFile(receipt,'utf8'));
 assert.equal(report.status,'passed');assert.equal(report.passed,2);assert.equal(report.failed,0);
 const summary={format:'LinecraftPdfGeometryAudit/1',status:'passed',pdf:destination,pdfSHA256:hash(bytes),receipt,passed:report.passed,total:report.total,windows:windows.length};
 await fs.writeFile(path.join(root,'tests','pdf-geometry-audit-results.json'),JSON.stringify(summary,null,2)+'\n');
 console.log(`${report.passed}/${report.total} independent PDF geometry checks passed`);
}
electron.app.whenReady().then(main).then(()=>electron.app.exit(0)).catch(error=>{console.error(error.stack||error);for(const window of windows)if(!window.isDestroyed())window.destroy();electron.app.exit(1);});
