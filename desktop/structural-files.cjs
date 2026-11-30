'use strict';
// Original, main-only optional JSON exchange. No executable paths or process
// requests come from the drawing, renderer, exported request or imported result.
const fs=require('node:fs/promises');
const path=require('node:path');
const MAX_EXCHANGE=2*1024*1024;
const samePath=(a,b)=>typeof a==='string'&&typeof b==='string'&&path.resolve(a).toLowerCase()===path.resolve(b).toLowerCase();
function shape(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!keys.includes(key)))throw Error('Invalid structural exchange request.');}
function boundedJSON(value){const text=JSON.stringify(value);if(typeof text!=='string'||Buffer.byteLength(text,'utf8')>MAX_EXCHANGE)throw Error('Structural exchange exceeds the 2 MiB limit.');return text;}
async function readExchange(file){
  if(typeof file!=='string'||!path.isAbsolute(file)||path.extname(file).toLowerCase()!=='.json')throw Error('Choose a structural JSON file.');
  const handle=await fs.open(file,'r');
  try{
    const info=await handle.stat();if(!info.isFile()||info.size>MAX_EXCHANGE)throw Error('Structural exchange must be a file within the 2 MiB limit.');
    const chunks=[];let count=0;
    while(true){const buffer=Buffer.allocUnsafe(Math.min(65536,MAX_EXCHANGE-count+1)),{bytesRead}=await handle.read(buffer,0,buffer.length,count);if(!bytesRead)break;count+=bytesRead;if(count>MAX_EXCHANGE)throw Error('Structural exchange grew beyond its 2 MiB limit.');chunks.push(buffer.subarray(0,bytesRead));}
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,count)));
  }finally{await handle.close();}
}
async function readBoundExchange(file,{fs:io=fs,checkCurrent}={}){
  if(typeof checkCurrent!=='function'||typeof file!=='string'||!path.isAbsolute(file)||path.extname(file).toLowerCase()!=='.json'||/[\x00-\x1f\x7f]/.test(file))throw Error('Choose a structural JSON file.');
  const check=()=>{if(checkCurrent()===false)throw Error('Structural request owner changed.');};
  const same=(a,b)=>b.isFile()&&['dev','ino','size','mtimeNs','ctimeNs'].every(key=>a[key]===b[key]);let handle;
  try{
    check();handle=await io.open(file,'r');check();const before=await handle.stat({bigint:true});check();
    if(!before.isFile()||before.size<1n||before.size>BigInt(MAX_EXCHANGE))throw Error('Structural exchange must be a file within the 2 MiB limit.');
    const bytes=Buffer.alloc(Number(before.size)+1);let count=0;
    while(count<bytes.length){
      const size=Math.min(65536,bytes.length-count);check();const part=await handle.read(bytes,count,size,count);check();
      if(!Number.isSafeInteger(part.bytesRead)||part.bytesRead<0||part.bytesRead>size)throw Error('Invalid structural read.');
      if(part.bytesRead===0)break;count+=part.bytesRead;if(count>Number(before.size))throw Error('Structural request grew during reading.');
    }
    const after=await handle.stat({bigint:true});check();const named=await io.stat(file,{bigint:true});check();
    if(count!==Number(before.size)||!same(before,after)||!same(before,named))throw Error('Structural request changed during reading.');
    const record=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,count)));check();
    await handle.close();handle=null;check();return record;
  }finally{if(handle)await handle.close();}
}
function createStructuralFileService({dialog,getMainWindow,getDrawingPath,validateDrawing,createStructuralRoofExport,validateStructuralRoofExport,validateStructuralRoofResult,createStructuralRoofAssignmentExport,validateStructuralRoofAssignmentExport,validateStructuralRoofAssignmentResult,createStructuralRoofBoundaryExport,validateStructuralRoofBoundaryExport,validateStructuralRoofBoundaryResult,structuralBridgeHash,atomicWrite,readSource=readExchange,readBoundSource=readBoundExchange}){
  const validateRequest=(text,record)=>record?.version===3?validateStructuralRoofBoundaryExport(text,record):record?.version===2?validateStructuralRoofAssignmentExport(text,record):validateStructuralRoofExport(text,record);
  async function exportRequest(payload){
    shape(payload,['text','options']);await validateDrawing(payload.text);
    const assignmentMode=payload.options&&Object.hasOwn(payload.options,'assignments');
    const boundaryMode=Array.isArray(payload.options?.assignments)&&payload.options.assignments.some(row=>row&&Object.hasOwn(row,'areaDefinition'));
    const record=await (boundaryMode?createStructuralRoofBoundaryExport:assignmentMode?createStructuralRoofAssignmentExport:createStructuralRoofExport)(payload.text,payload.options);
    await validateRequest(payload.text,record);
    const text=boundedJSON(record)+'\n';
    const chosen=await dialog.showSaveDialog(getMainWindow(),{title:'Export structural roof request',defaultPath:'Roof-region.linecraft-structural.json',filters:[{name:'Structural roof request',extensions:['json']}]});
    if(chosen.canceled||!chosen.filePath)return{ok:false,canceled:true};
    if(!path.isAbsolute(chosen.filePath))throw Error('Choose an absolute structural JSON destination.');
    const destination=path.extname(chosen.filePath)?path.resolve(chosen.filePath):path.resolve(chosen.filePath)+'.json';
    if(path.extname(destination).toLowerCase()!=='.json'||samePath(destination,getDrawingPath()))throw Error('Choose a separate structural JSON file; the drawing cannot be replaced.');
    // Replacing an older source request is allowed. Its top-level protocol and
    // self-integrity are checked, without claiming its old source is current.
    // A native drawing or unrelated JSON cannot be replaced by this exporter.
    try{
      const existing=await readExchange(destination),assignmentRequest=existing?.version===2||existing?.version===3,requestKeys=['version','kind','status','source','selection','regionId','region',assignmentRequest?'assignments':'member','assumptions','warnings','exportHash'],kinds={1:'linecraft-structural-roof-region',2:'linecraft-structural-roof-assignments',3:'linecraft-structural-roof-boundaries'};
      if(!existing||Array.isArray(existing)||Object.keys(existing).length!==requestKeys.length||Object.keys(existing).some(key=>!requestKeys.includes(key))||![1,2,3].includes(existing.version)||existing.kind!==kinds[existing.version]||existing.status!=='calculation-only')throw Error('That file is not a structural roof request. Choose a new destination.');
      const {exportHash,...body}=existing;if(typeof exportHash!=='string'||structuralBridgeHash(body)!==exportHash)throw Error('The existing structural request failed its integrity check. Choose a new destination.');
    }
    catch(error){if(error.code!=='ENOENT')throw error;}
    await atomicWrite(destination,text);
    return{ok:true,name:path.basename(destination),record};
  }
  async function importResult(payload,guard=null){
    const check=()=>{if(guard&&(typeof guard.checkCurrent!=='function'||guard.checkCurrent()===false))throw Error('Structural result owner changed.');};
    check();shape(payload,['text','exportRecord']);await validateDrawing(payload.text);check();
    boundedJSON(payload.exportRecord);await validateRequest(payload.text,payload.exportRecord);check();
    const chosen=await dialog.showOpenDialog(getMainWindow(),{title:'Import structural roof result',properties:['openFile'],filters:[{name:'Structural roof result',extensions:['json']}]});
    check();if(chosen.canceled||!chosen.filePaths?.length)return{ok:false,canceled:true};
    if(chosen.filePaths.length!==1)throw Error('Choose one structural result.');
    const record=guard?await readBoundSource(chosen.filePaths[0],{checkCurrent:check}):await readSource(chosen.filePaths[0]);check();boundedJSON(record);
    const validated=await (payload.exportRecord.version===3?validateStructuralRoofBoundaryResult:payload.exportRecord.version===2?validateStructuralRoofAssignmentResult:validateStructuralRoofResult)(payload.text,payload.exportRecord,record);
    check();return{ok:true,name:path.basename(chosen.filePaths[0]),record:validated};
  }
  async function exportBoundRequest(payload,guard){
    if(!guard||typeof guard.checkCurrent!=='function'||typeof guard.beforePublish!=='function')throw Error('A current structural export owner is required.');
    const check=()=>{if(guard.checkCurrent()===false)throw Error('Structural export owner changed.');};
    check();shape(payload,['text','options']);boundedJSON(payload.options);await validateDrawing(payload.text);check();
    const assigned=payload.options&&Object.hasOwn(payload.options,'assignments'),boundary=Array.isArray(payload.options?.assignments)&&payload.options.assignments.some(row=>row&&Object.hasOwn(row,'areaDefinition'));
    const record=await (boundary?createStructuralRoofBoundaryExport:assigned?createStructuralRoofAssignmentExport:createStructuralRoofExport)(payload.text,payload.options);check();
    await validateRequest(payload.text,record);check();const text=boundedJSON(record)+'\n';
    const chosen=await dialog.showSaveDialog(getMainWindow(),{title:'Export structural roof request to a new JSON file',buttonLabel:'Export new request',defaultPath:'Roof-region-new.linecraft-structural.json',filters:[{name:'New structural roof request',extensions:['json']}]});check();
    if(chosen.canceled||!chosen.filePath)return{ok:false,canceled:true};
    if(typeof chosen.filePath!=='string'||!path.isAbsolute(chosen.filePath)||/[\x00-\x1f\x7f]/.test(chosen.filePath))throw Error('Choose an absolute structural JSON destination.');
    const destination=path.extname(chosen.filePath)?path.resolve(chosen.filePath):path.resolve(chosen.filePath)+'.json';
    if(path.extname(destination).toLowerCase()!=='.json'||samePath(destination,getDrawingPath()))throw Error('Choose a separate new JSON file; the drawing cannot be replaced.');
    check();try{await atomicWrite(destination,text,()=>{check();guard.beforePublish();},true);}
    catch(error){check();if(error?.code==='EEXIST')return{ok:false,exists:true};throw error;}check();
    return{ok:true,name:path.basename(destination),record};
  }
  async function loadRequest(payload,guard=null){
    const check=()=>{if(guard&&(typeof guard.checkCurrent!=='function'||guard.checkCurrent()===false))throw Error('Structural request owner changed.');};
    check();shape(payload,['text']);await validateDrawing(payload.text);check();
    const chosen=await dialog.showOpenDialog(getMainWindow(),{title:'Load structural roof request',properties:['openFile'],filters:[{name:'Structural roof request',extensions:['json']}]});
    check();if(chosen.canceled||!chosen.filePaths?.length)return{ok:false,canceled:true};
    if(chosen.filePaths.length!==1)throw Error('Choose one structural request.');
    const record=guard?await readBoundSource(chosen.filePaths[0],{checkCurrent:check}):await readSource(chosen.filePaths[0]);check();boundedJSON(record);
    const validated=await validateRequest(payload.text,record);check();
    return{ok:true,name:path.basename(chosen.filePaths[0]),record:validated};
  }
  return Object.freeze({exportRequest,exportBoundRequest,importResult,loadRequest});
}
module.exports={createStructuralFileService,readExchange,readBoundExchange,MAX_EXCHANGE};
