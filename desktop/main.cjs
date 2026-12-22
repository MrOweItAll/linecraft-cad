'use strict';

/* Original Electron shell for Linecraft. Geometry and interface remain independent modules. */
const { app, BrowserWindow, Menu, dialog, ipcMain, session, clipboard, ClipboardItem } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { pathToFileURL, fileURLToPath } = require('node:url');
const {parseNativeLaunchArguments,nativeDrawingPath,nativeOpenErrorRequest,createNativeOpenQueue,validateOpenRequestPayload}=require('./open-files.cjs');

const APP_ROOT = path.resolve(__dirname, '..');
const INDEX_PATH = path.join(APP_ROOT, 'index.html');
const INDEX_URL = pathToFileURL(INDEX_PATH).href;
const MAX_TEXT_BYTES = 25 * 1024 * 1024;
// Explicit test CLI only; ordinary launches retain the visible native window.
const HIDDEN_TEST = process.argv.includes('--linecraft-test-hidden');
// Explicit source-development opt-in only; packaged and ordinary launches stay unchanged.
const BOUND_DOCUMENT_BRIDGE = !app.isPackaged && process.argv.includes('--linecraft-bound-documents');
if(HIDDEN_TEST){
  // Harnesses override these fixed methods with owned file destinations. An
  // unstubbed test action must never display an operating-system dialog.
  dialog.showOpenDialog=async()=>({canceled:true,filePaths:[]});
  dialog.showSaveDialog=async()=>({canceled:true});
  dialog.showMessageBox=async()=>({response:2});
  dialog.showErrorBox=(title,message)=>console.error(`${title}: ${message}`);
}
const ACTIONS = new Set(['new', 'open', 'save', 'save-as', 'export-dxf', 'plot', 'publish', 'undo', 'redo', 'fit', 'about', 'close', 'copy', 'cut', 'paste', 'copy-base']);
if (BOUND_DOCUMENT_BRIDGE) ACTIONS.add('recover-dxf-original');
// Fixed main-authored MIME keys; renderer data can never name OS formats or files.
const GEOMETRY_CLIPBOARD_MIME = 'electron application/osclipboard;format="application/x-linecraft-geometry+json"';
const TEXT_EDIT_METHODS = new Map([['copy', 'copy'], ['cut', 'cut'], ['paste', 'paste'], ['select-all', 'selectAll'], ['undo', 'undo'], ['redo', 'redo']]);
const CSP = "default-src 'self' file: data: blob:; script-src 'self' file:; worker-src 'self' file:; style-src 'self' file: 'unsafe-inline'; img-src 'self' file: data: blob:; font-src 'self' file: data:; connect-src 'none'; object-src 'none'; frame-src 'self'; base-uri 'none'; form-action 'none'";

// Separate profiles make automated desktop tests isolated from normal application settings.
const profileArgument = process.argv.find(argument => argument.startsWith('--user-data-dir='));
if (profileArgument) {
  const profilePath = profileArgument.slice('--user-data-dir='.length);
  if (path.isAbsolute(profilePath)) app.setPath('userData', path.resolve(profilePath));
  else throw new Error('--user-data-dir must name an absolute directory.');
}

let mainWindow = null;
let drawingPath = null;
let importSaveName = null;
let allowWindowClose = false;
let fileOperationBusy = false;
let developmentBinding = null, rendererLoadEpoch = 0, recoveryNonce = randomUUID();
let recoveryVerified = false, recoveryConfirmation = null;
const recoveryUUID=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const rendererOwner=event=>({frame:event.senderFrame,epoch:rendererLoadEpoch});
const currentRenderer=owner=>owner.epoch===rendererLoadEpoch&&owner.frame===mainWindow?.webContents.mainFrame;
function rotateRecovery(verified=false){if(app.isPackaged)return;recoveryNonce=randomUUID();recoveryConfirmation=null;recoveryVerified=verified;}
function installDevelopmentBinding(binding,owner){if(app.isPackaged)return;developmentBinding=binding;rotateRecovery(Boolean(binding&&owner&&currentRenderer(owner)));}
function developmentReply(binding=developmentBinding){return app.isPackaged?{}:{developmentBinding:binding};}
let documentState = { dirty: false, name: 'Untitled drawing', text: '' };
// Main-issued authority is private, detached from renderer metadata, and never
// reset by renderer reload. The preload route requires explicit development opt-in.
let acceptedDocument = null, acceptedDocumentGeneration = 0, documentAdoptionPending = false, pendingDocumentAcquisition = null;
let completedDocumentAcquisition = null, acquisitionResolutionChallenge = null;
let releasedDocumentIntent = null, intentResolutionChallenge = null;
let documentReloadWitness=null,completedDocumentResume=null,documentResumeChallenge=null;
let corePromise = null;
let developmentCoreVersion = null;
let importerPromise = null;
let developmentImporterVersion = null;
let developmentModelHelperVersion = null;
let plotPromise = null;
let developmentPlotVersion = null;
let developmentPlotDependencies = null;
let developmentStaticGraphVersion = null;
let clipboardOperationBusy = false;
let discardAuthorization = null;
let fontMetricsServicePromise = null;
let developmentFontMetricsVersion = null;
async function fontMetricsService(){
  const metricsPath=path.join(APP_ROOT,'font-metrics.mjs');
  if(!app.isPackaged){
    const status=await fs.stat(metricsPath),version=`${status.mtimeMs}:${status.size}`;
    if(developmentFontMetricsVersion!==null&&developmentFontMetricsVersion!==version)throw Error('A font metrics helper changed. Restart launch-dev.cmd to refresh registered font measurements; the drawing checkpoint is preserved.');
    developmentFontMetricsVersion=version;
  }
  fontMetricsServicePromise??=import(pathToFileURL(metricsPath).href).then(module=>require('./drawing-resources.cjs').createFontMetricsService({parseTrueTypeMetrics:module.parseTrueTypeMetrics}));
  return fontMetricsServicePromise;
}
const nativeOpenQueue=createNativeOpenQueue({validateDrawing,onPending:request=>{if(mainWindow&&!mainWindow.isDestroyed())mainWindow.webContents.send('linecraft:open-requested',request);}});
function documentAssociation(){return{drawingPath,importSaveName,dirty:documentState.dirty,name:documentState.name,text:documentState.text};}
function sameDocumentAssociation(before){const current=documentAssociation();return Object.keys(current).every(key=>current[key]===before[key]);}
function discardAuthorized(){return discardAuthorization&&sameDocumentAssociation(discardAuthorization);}
async function persistRequestedAssociation(destination,importName=null,binding=developmentBinding){
  if(app.isPackaged)return;
  try{await fs.mkdir(app.getPath('userData'),{recursive:true});await atomicWrite(developmentPathFile(),JSON.stringify({format:'LinecraftDevelopmentPath/2',drawingPath:destination,importSaveName:importName,binding}));}
  catch{throw Error('Requested drawing association could not be saved. The current drawing is unchanged.');}
}
async function adoptRequestedDrawing(candidate,owner){
  if(documentState.dirty&&!discardAuthorized())throw Error('Save or explicitly discard the current drawing before opening the requested file.');
  const before=documentAssociation(),oldBinding=developmentBinding,proposed=app.isPackaged?null:randomUUID();
  await persistRequestedAssociation(candidate.path,null,proposed);
  if(!sameDocumentAssociation(before)||developmentBinding!==oldBinding||!currentRenderer(owner)){
    await persistRequestedAssociation(before.drawingPath,before.importSaveName,oldBinding);
    throw Error('The current drawing changed before the requested file could be opened.');
  }
  drawingPath=candidate.path;importSaveName=null;installDevelopmentBinding(proposed,owner);documentState={dirty:false,name:candidate.name,text:candidate.text};discardAuthorization=null;updateTitle();return proposed;
}

function failure(error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
function canceled() { return { ok: false, canceled: true }; }
function safeName(name) { return typeof name === 'string' ? name.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 255) || 'Untitled drawing' : 'Untitled drawing'; }

function trusted(event) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const contents = mainWindow.webContents;
  return event.sender === contents && event.senderFrame === contents.mainFrame && event.senderFrame.url.split('#')[0] === INDEX_URL;
}

function checkText(text) {
  if (typeof text !== 'string') throw new Error('Drawing contents must be text.');
  if (Buffer.byteLength(text, 'utf8') > MAX_TEXT_BYTES) throw new Error('Drawing exceeds the 25 MiB size limit.');
  return text;
}

async function architectureModuleNames(){return (await fs.readdir(path.join(APP_ROOT,'architecture'))).filter(name=>/^[a-z0-9-]+\.mjs$/.test(name)).sort().map(name=>`architecture/${name}`);}

async function loadCore() {
  const corePath = path.join(APP_ROOT, 'core.mjs'), coreURL = pathToFileURL(corePath).href;
  if (app.isPackaged) corePromise ??= import(coreURL);
  else {
    const helpers=[];
    for(const name of ['core-primitives.mjs','layer-linetypes.mjs','annotation-layout.mjs','document-custody.mjs','dxf-text.mjs','dxf-write.mjs','object-snaps.mjs','trim-geometry.mjs','advanced-geometry.mjs','units.mjs','paper-space.mjs','drawing-plane.mjs','viewport-scales.mjs','font-metrics.mjs','rich-text.mjs',...await architectureModuleNames()]){const helper=await fs.stat(path.join(APP_ROOT,name));helpers.push(`${name}:${helper.mtimeMs}:${helper.size}`);}
    const helperVersion=helpers.join('|');
    if(developmentModelHelperVersion!==null&&developmentModelHelperVersion!==helperVersion)throw Error('A modeling, paper, plane or units helper changed. Restart launch-dev.cmd to refresh native validation; the drawing checkpoint is preserved.');
    developmentModelHelperVersion=helperVersion;
    const status = await fs.stat(corePath), version = `${status.mtimeMs}:${status.size}`;
    if (developmentCoreVersion !== version) {
      corePromise = import(`${coreURL}?development=${encodeURIComponent(version)}`);
      developmentCoreVersion = version;
    }
  }
  return corePromise;
}

async function guardDevelopmentStaticGraph(){
  if(app.isPackaged)return;
  const parts=[];for(const name of ['dxf-source.mjs','core-primitives.mjs','layer-linetypes.mjs','annotation-layout.mjs','document-custody.mjs','dxf-text.mjs','dxf-write.mjs','core.mjs','object-snaps.mjs','trim-geometry.mjs','units.mjs','advanced-geometry.mjs','3d-view.mjs','paper-space.mjs','drawing-plane.mjs','viewport-scales.mjs','font-metrics.mjs','rich-text.mjs',...await architectureModuleNames()]){const status=await fs.stat(path.join(APP_ROOT,name));parts.push(`${name}:${status.mtimeMs}:${status.size}`);}
  const version=parts.join('|');if(developmentStaticGraphVersion!==null&&developmentStaticGraphVersion!==version)throw Error('An imported DWG/PDF modeling dependency changed. Restart launch-dev.cmd to refresh its native module graph; the drawing checkpoint is preserved.');developmentStaticGraphVersion=version;
}

function plotNeedsFontMetrics(sources){
  return sources.some(({text})=>{
    // The plot service has already validated each bounded native document.
    // Plain legacy annotations retain their established approximate advances.
    const document=JSON.parse(text),styles=new Map((document.textStyles??[]).map(style=>[style.name,style])),dimensions=new Map((document.dimStyles??[]).map(style=>[style.name,style])),blocks=new Map((document.blocks??[]).map(block=>[block.name,block])),visited=new Set();
    const pending=[...(document.entities??[]),...(document.layouts??[]).flatMap(layout=>layout.entities??[])];
    while(pending.length){
      const entity=pending.pop();
      if(entity.type==='INSERT'&&!visited.has(entity.blockName)){visited.add(entity.blockName);pending.push(...(blocks.get(entity.blockName)?.entities??[]));}
      if(!['TEXT','MTEXT','DIMENSION','LEADER'].includes(entity.type))continue;
      if(entity.type==='MTEXT'&&entity.richText)return true;
      const name=entity.type==='DIMENSION'?(dimensions.get(entity.style??'Standard')?.textStyle??'Standard'):(entity.style??'Standard'),style=styles.get(name);
      if(style&&(style.metrics==='registered'||!['Arial','Segoe UI','Consolas'].includes(style.fontFamily)))return true;
    }
    return false;
  });
}

async function loadPlotService(){
  await guardDevelopmentStaticGraph();
  const modulePath=path.join(APP_ROOT,'plot-document.mjs'),moduleURL=pathToFileURL(modulePath).href;
  if(app.isPackaged)plotPromise??=import(moduleURL);
  else{
    const status=await fs.stat(modulePath),version=`${status.mtimeMs}:${status.size}`,dependencies=[];
    for(const name of ['core-primitives.mjs','layer-linetypes.mjs','annotation-layout.mjs','document-custody.mjs','dxf-text.mjs','dxf-write.mjs','core.mjs','object-snaps.mjs','trim-geometry.mjs','units.mjs','advanced-geometry.mjs','3d-view.mjs','paper-space.mjs','drawing-plane.mjs','viewport-scales.mjs','font-metrics.mjs','rich-text.mjs',...await architectureModuleNames()]){const item=await fs.stat(path.join(APP_ROOT,name));dependencies.push(`${name}:${item.mtimeMs}:${item.size}`);}
    const dependencyVersion=dependencies.join('|');if(developmentPlotDependencies!==null&&developmentPlotDependencies!==dependencyVersion)throw Error('A PDF modeling dependency changed. Restart launch-dev.cmd before plotting to refresh its native module graph; the drawing checkpoint is preserved.');
    developmentPlotDependencies=dependencyVersion;
    if(developmentPlotVersion!==version){plotPromise=import(`${moduleURL}?development=${encodeURIComponent(version)}`);developmentPlotVersion=version;}
  }
  const module=await plotPromise,core=await loadCore(),{createEditor}=core,{createPlotService}=require('./plot-files.cjs');
  return createPlotService({BrowserWindow,dialog,getMainWindow:()=>mainWindow,getTitle:()=>documentState.name,normalizePlotOptions:module.normalizePlotOptions,fontCalibration:module.PLOT_FONT_CALIBRATION,buildPlotHTML:async(sources,options)=>{
    // Never retain a formerly available profile. Rich/registered annotations
    // refresh the fixed inventory; line-only and legacy plots need no font I/O.
    core.clearFontMetrics();let inventory={fonts:[]};
    if(plotNeedsFontMetrics(sources)){
      inventory=await(await fontMetricsService()).getFontMetrics({families:[...core.FONT_FAMILIES]});
      for(const row of inventory.fonts)if(row.available)core.registerFontMetrics(row.fontFamily,row.metrics,{bold:row.bold,italic:row.italic,sha256:row.sha256});
    }
    const prepared=await module.buildPlotHTML(sources,{options,createEditor});
    prepared.report.fontInventory=inventory.fonts.map(({metrics,...row})=>row);return prepared;
  },atomicWrite,validateDrawing});
}

async function validateDrawing(text) {
  checkText(text);
  require('./drawing-resources.cjs').validateEmbeddedImages(JSON.parse(text));
  const { createEditor } = await loadCore();
  const validation = createEditor().importJSON(text);
  if (!validation.ok) throw new Error(validation.message);
}

async function loadStructuralService(){
  await guardDevelopmentStaticGraph();
  const module=await import(pathToFileURL(path.join(APP_ROOT,'architecture/structural-bridge.mjs')).href);
  const assignments=await import(pathToFileURL(path.join(APP_ROOT,'architecture/structural-assignments.mjs')).href);
  const boundaries=await import(pathToFileURL(path.join(APP_ROOT,'architecture/structural-boundaries.mjs')).href);
  const {createStructuralFileService}=require('./structural-files.cjs');
  return createStructuralFileService({dialog,getMainWindow:()=>mainWindow,getDrawingPath:()=>drawingPath,validateDrawing,createStructuralRoofExport:module.createStructuralRoofExport,validateStructuralRoofExport:module.validateStructuralRoofExport,validateStructuralRoofResult:module.validateStructuralRoofResult,createStructuralRoofAssignmentExport:assignments.createStructuralRoofAssignmentExport,validateStructuralRoofAssignmentExport:assignments.validateStructuralRoofAssignmentExport,validateStructuralRoofAssignmentResult:assignments.validateStructuralRoofAssignmentResult,createStructuralRoofBoundaryExport:boundaries.createStructuralRoofBoundaryExport,validateStructuralRoofBoundaryExport:boundaries.validateStructuralRoofBoundaryExport,validateStructuralRoofBoundaryResult:boundaries.validateStructuralRoofBoundaryResult,structuralBridgeHash:module.structuralBridgeHash,atomicWrite});
}

async function loadDrawingImporter() {
  await guardDevelopmentStaticGraph();
  const importerPath=path.join(APP_ROOT,'dwg-import.mjs'),importerURL=pathToFileURL(importerPath).href;
  if(app.isPackaged)importerPromise??=import(importerURL);
  else{const status=await fs.stat(importerPath),version=`${status.mtimeMs}:${status.size}`;if(developmentImporterVersion!==version){importerPromise=import(`${importerURL}?development=${encodeURIComponent(version)}`);developmentImporterVersion=version;}}
  return await importerPromise;
}

async function importExchangeDrawing(destination) {
  const module=await loadDrawingImporter(),{createEditor}=await loadCore();let metadataEncoding=null,metadataNormalization=null;
  const resourceRoot=app.isPackaged?process.resourcesPath:APP_ROOT;
  if(typeof resourceRoot!=='string')throw new Error('The desktop resource directory is unavailable.');
  const {createDrawingImporter}=require('./import-files.cjs');
  const importer=createDrawingImporter({
    converterPath:path.join(resourceRoot,'third-party','libredwg','runtime','dwgread.exe'),
    converterArguments:(input,output,format='DXF')=>['-O',format,'-o',output,input],
    parseDWGMetadata:bytes=>{const decoded=require('./drawing-resources.cjs').decodeFixedReaderMetadata(bytes);metadataEncoding=decoded.encoding;metadataNormalization=decoded.normalization??null;return module.readDWGMetadata(decoded.text);},
    parseDXF:(bytes,{dwgMetadata})=>module.importDXF(new TextDecoder('utf-8',{fatal:true}).decode(bytes),{sourceName:path.basename(destination),createEditor,dwgMetadata}),
    validateDrawing,
  });
  const imported=await importer.importDrawing(destination);
  const resolved=await require('./drawing-resources.cjs').resolveDrawingImages(JSON.parse(imported.text),{drawingPath:destination});
  const text=resolved.resolved?JSON.stringify(resolved.document):imported.text;
  await validateDrawing(text);
  return{...imported,text,importInfo:{...imported.importInfo,warnings:[...(imported.importInfo.warnings??[]),...resolved.warnings.map(row=>row.message),...(metadataEncoding==='windows-1252'?['The fixed DWG reader metadata used its declared Windows-1252 codepage; Unicode DXF text was retained.']:[]),...(metadataNormalization?[`Ignored ${metadataNormalization.count} non-finite values in unused fixed-reader associative-array metadata; source bytes and DXF geometry are unchanged.`]:[])],imageResourcesResolved:resolved.resolved,...(metadataEncoding?{readerMetadataEncoding:metadataEncoding}:{}),...(metadataNormalization?{readerMetadataNormalization:metadataNormalization}:{})}};
}

async function normalizeClipboard(data) {
  const serialized = typeof data === 'string' ? data : JSON.stringify(data);
  checkText(serialized);
  const { createEditor } = await loadCore();
  const validator = createEditor();
  if (!validator.setClipboard(data).ok) throw new Error('Clipboard geometry is invalid.');
  const normalized = validator.getClipboard();
  if (!normalized || normalized.format !== 'LinecraftClipboard/1') throw new Error('Clipboard geometry is invalid.');
  const text = JSON.stringify(normalized);
  checkText(text);
  return { data: normalized, text };
}

async function clipboardOperation(operation, errorMessage) {
  if (BOUND_DOCUMENT_BRIDGE || acceptedDocument || documentAdoptionPending || pendingDocumentAcquisition) return documentAuthorityUnavailable();
  if (clipboardOperationBusy) return failure('Another clipboard operation is already in progress.');
  clipboardOperationBusy = true;
  try { return await operation(); }
  catch { return failure(errorMessage); }
  finally { clipboardOperationBusy = false; }
}

async function readGeometryClipboardRepresentation() {
  // read() returns lazy readers; only this fixed registered format is retrieved.
  const items = await clipboard.read();
  const item = items.find(item => item.types.includes(GEOMETRY_CLIPBOARD_MIME));
  if (!item) return null;
  const blob = await item.getType(GEOMETRY_CLIPBOARD_MIME);
  if (!(blob instanceof Blob) || blob.size > MAX_TEXT_BYTES) throw new Error('Invalid clipboard data.');
  // Some OS raw-format allocations include a terminating NUL. JSON never does.
  const text = new TextDecoder('utf-8', {fatal: true}).decode(await blob.arrayBuffer()).replace(/\0+$/, '');
  return {text, hasTextRepresentation: item.types.includes('text/plain')};
}

function developmentPathFile() {return path.join(app.getPath('userData'), 'development-document-path.json');}
async function persistDevelopmentPath() {
  if (app.isPackaged) return;
  const association={format:'LinecraftDevelopmentPath/2',drawingPath,importSaveName,binding:developmentBinding};
  try {
    await fs.mkdir(app.getPath('userData'), {recursive: true});
    await atomicWrite(developmentPathFile(), JSON.stringify(association));
  } catch (error) {console.warn(`[Linecraft dev] Could not checkpoint the file association: ${error.message}`);}
}
async function restoreDevelopmentPath() {
  if (app.isPackaged) return;
  try {
    const saved = JSON.parse(await fs.readFile(developmentPathFile(), 'utf8'));
    if (!['LinecraftDevelopmentPath/1','LinecraftDevelopmentPath/2'].includes(saved.format)) return;
    if(typeof saved.importSaveName==='string'&&path.basename(saved.importSaveName)===saved.importSaveName&&saved.importSaveName.endsWith('.linecraft'))importSaveName=safeName(saved.importSaveName);
    if(typeof saved.drawingPath !== 'string' || !path.isAbsolute(saved.drawingPath))return;
    const status = await fs.stat(saved.drawingPath);
    if (!status.isFile() || status.size > MAX_TEXT_BYTES) return;
    await validateDrawing(await fs.readFile(saved.drawingPath, 'utf8'));
    drawingPath = path.resolve(saved.drawingPath);
    developmentBinding=saved.format==='LinecraftDevelopmentPath/2'&&recoveryUUID(saved.binding)?saved.binding:null;
  } catch (error) {if (error.code !== 'ENOENT') console.warn(`[Linecraft dev] File association recovery skipped: ${error.message}`);}
}

function updateTitle() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const name = drawingPath ? path.basename(drawingPath) : safeName(documentState.name);
  mainWindow.setTitle(`${documentState.dirty ? '● ' : ''}${name} — Linecraft CAD`);
}

function sendAction(action) {
  if (ACTIONS.has(action) && mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('linecraft:action', action);
}

// Only ordinary Save/Open diagnostics use this catalog. Other IPC contracts stay unchanged.
const FILE_FAILURES = Object.freeze({
  request: ['FILE_REQUEST_INVALID', 'Review the file request and try again.'],
  validation: ['DRAWING_VALIDATION_FAILED', 'Choose a supported drawing within 25 MiB or recover a known-good backup.'],
  dialog: ['FILE_DIALOG_FAILED', 'Retry the file chooser.'],
  write: ['FILE_WRITE_FAILED', 'Keep the drawing open and try Save As to a writable location with free space.'],
  read: ['FILE_READ_FAILED', 'Choose a readable copy of the drawing.'],
  import: ['FILE_IMPORT_FAILED', 'Review the source drawing or choose another supported file.'],
  finalize: ['FILE_FINALIZATION_FAILED', 'Check the current drawing and saved file before trying again.'],
});
const FILE_SYSTEM_CODES = new Set(['EACCES','EBUSY','EEXIST','EIO','EISDIR','EMFILE','ENAMETOOLONG','ENOENT','ENOSPC','ENOTDIR','EPERM','EROFS']);
function ownErrorValue(error, key) {
  try { return error && Object.getOwnPropertyDescriptor(error, key)?.value; }
  catch { return undefined; }
}
function fileSystemCode(error) {
  const value = ownErrorValue(error, 'code');
  return typeof value === 'string' && FILE_SYSTEM_CODES.has(value) ? value : undefined;
}
function fileFailure(error, operation, stage, extension) {
  const diagnostic = {stage}, systemCode = fileSystemCode(error);
  if (systemCode) diagnostic.systemCode = systemCode;
  if (operation==='import' && stage==='import' && extension==='.dxf' && ownErrorValue(error,'code')==='DXF_NO_EDITABLE_CONTENT') {
    const nextStep = 'Choose another drawing.';
    return {
      ok:false,
      error:`This DXF contains no supported model-space drawing geometry or paper layout content. The current drawing is still open. ${nextStep}`,
      code:'FILE_IMPORT_NO_EDITABLE_CONTENT',operation,nextStep,diagnostic,
    };
  }
  const message = ownErrorValue(error, 'message');
  // Exact authored messages only: appended backend details are never reflected.
  if (message === 'A modeling, paper, plane or units helper changed. Restart launch-dev.cmd to refresh native validation; the drawing checkpoint is preserved.' ||
      message === 'An imported DWG/PDF modeling dependency changed. Restart launch-dev.cmd to refresh its native module graph; the drawing checkpoint is preserved.') {
    const nextStep = 'A modeling, paper, plane or units helper changed. Restart launch-dev.cmd to refresh native validation.';
    return {ok:false, error:`Could not ${operation} the drawing. ${nextStep}`, code:'DEVELOPMENT_RESTART_REQUIRED', operation, nextStep, diagnostic};
  }
  const [code, nextStep] = FILE_FAILURES[stage];
  return {ok:false, error:`Could not ${operation} the drawing. ${nextStep}`, code, operation, nextStep, diagnostic};
}

async function fileOperation(operation, documentAdoption = false) {
  if ((BOUND_DOCUMENT_BRIDGE || acceptedDocument || documentAdoptionPending || pendingDocumentAcquisition) && !documentAdoption) return documentAuthorityUnavailable();
  if (fileOperationBusy) return failure('Another file operation is already in progress.');
  if(acceptedDocument)invalidateDocumentResume();
  fileOperationBusy = true;
  try { return await operation(); }
  catch (error) { return failure(error); }
  finally { fileOperationBusy = false; }
}

/** Write a new sibling, flush it, then rename it into place. Never delete the destination. */
async function atomicWrite(destination, text, beforeRename = null, exclusive = false) {
  if(typeof exclusive!=='boolean')throw Error('Invalid publication mode.');
  if (beforeRename!==null && typeof beforeRename!=='function') throw Error('Invalid write guard.');
  if (!path.isAbsolute(destination)) throw new Error('Choose an absolute file path.');
  const absolute = path.resolve(destination);
  const temporary = path.join(path.dirname(absolute), `.${path.basename(absolute)}.${process.pid}.${randomUUID()}.tmp`);
  let handle = null, created = false;
  try {
    handle = await fs.open(temporary, 'wx', 0o600);
    created = true;
    await handle.writeFile(text, 'utf8');
    await handle.sync();
    await handle.close(); handle = null;
    // Windows readers can briefly hold a completed drawing without delete-share.
    // Retry only the atomic rename; retain the fsynced sibling and prior target.
    const delays = process.platform === 'win32' ? [25,50,100,200,400] : [];
    for (let attempt = 0; ; attempt++) {
      if (beforeRename) beforeRename(); // Synchronous check immediately before every dispatch, including retries.
      try { if(exclusive)await fs.link(temporary,absolute);else await fs.rename(temporary, absolute); break; }
      catch (error) {
        if (!['EPERM','EACCES','EBUSY'].includes(error.code) || attempt >= delays.length) throw error;
        await new Promise(resolve => setTimeout(resolve, delays[attempt]));
      }
    }
  } finally {
    if (handle) { try { await handle.close(); } catch {} }
    // Cleanup is limited to the unique temporary file created by this operation.
    if (created) { try { await fs.unlink(temporary); } catch (error) { if (error.code !== 'ENOENT') console.warn('Could not remove temporary save file.', fileSystemCode(error) ?? 'UNKNOWN'); } }
  }
  return absolute;
}

function withExtension(filename, extension) { return path.extname(filename) ? filename : `${filename}.${extension}`; }

function documentAuthorityUnavailable() {
  return {ok:false,code:'DOCUMENT_BINDING_REQUIRED',error:'This document requires an acknowledged desktop operation.'};
}

function exactDocumentRecord(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype,null].includes(Object.getPrototypeOf(value))) return false;
  const own=Reflect.ownKeys(value);
  return own.length===keys.length && own.every(key=>{
    if (typeof key!=='string' || !keys.includes(key)) return false;
    const descriptor=Object.getOwnPropertyDescriptor(value,key);
    return descriptor?.enumerable===true && Object.hasOwn(descriptor,'value');
  });
}

function validDocumentBinding(value) {
  return exactDocumentRecord(value,['format','generation','token']) && value.format==='LinecraftDocumentBinding/1' &&
    Number.isSafeInteger(value.generation) && value.generation>0 && recoveryUUID(value.token);
}

function sameDocumentBinding(a,b) {
  return a===null ? b===null : b!==null && a.format===b.format && a.generation===b.generation && a.token===b.token;
}

function declaresNativeCustody(text) {
  try {const native=JSON.parse(text);return native && typeof native==='object' && (Object.hasOwn(native,'dxfCustody') || native.format==='Linecraft/3');}
  catch {return false;}
}

async function adoptDocument(event,payload,acquisition=null) {
  const invalid=()=>({ok:false,code:'DOCUMENT_ADOPTION_INVALID',error:'The document adoption request is invalid.'});
  const stale=()=>({ok:false,code:'DOCUMENT_GENERATION_STALE',error:'The document changed before adoption completed.'});
  if (!trusted(event)) return invalid();
  try {
    if (!exactDocumentRecord(payload,['version','expectedBinding','text']) || payload.version!==1 || typeof payload.text!=='string' ||
        (payload.expectedBinding!==null && !validDocumentBinding(payload.expectedBinding))) return invalid();
    const text=checkText(payload.text), expected=payload.expectedBinding===null?null:Object.freeze({...payload.expectedBinding});
    const owner=Object.freeze(rendererOwner(event)), previous=acceptedDocument, before=documentState, association=documentAssociation();
    const stillCurrent=()=>trusted(event) && currentRenderer(owner) && acceptedDocument===previous && documentState===before &&
      sameDocumentAssociation(association) && (!previous || currentRenderer(previous.owner)) && sameDocumentBinding(previous?.binding??null,expected) &&
      (!acquisition || !previous || !documentState.dirty || discardAuthorized()) &&
      (!acquisition?.queueClaim || nativeOpenQueue.claimCurrent(acquisition.queueClaim));
    if (!stillCurrent()) return stale();
    if(pendingDocumentAcquisition&&pendingDocumentAcquisition!==acquisition)return stale();
    if (fileOperationBusy || clipboardOperationBusy) return {ok:false,busy:true,code:'DOCUMENT_ADOPTION_BUSY',error:'Another desktop operation is already in progress.'};
    if (acceptedDocumentGeneration>=Number.MAX_SAFE_INTEGER) return invalid();
    documentAdoptionPending=true;
    try {return await fileOperation(async()=>{
      try {
      await validateDrawing(text);
      if (!stillCurrent()) return stale();
      const binding=Object.freeze({format:'LinecraftDocumentBinding/1',generation:acceptedDocumentGeneration+1,token:randomUUID()});
      const candidate=Object.freeze({text,binding,owner});
      if(acquisition?.queueClaim&&!nativeOpenQueue.markClaimAdopted(acquisition.queueClaim))return stale();
      acceptedDocument=candidate;acceptedDocumentGeneration=binding.generation;
      documentState={dirty:true,name:before.name,text};discardAuthorization=null;
      // Title display cannot turn an already committed adoption into a refusal.
      try {updateTitle();} catch {}
      return {ok:true,binding:{...binding}};
      } catch {return stillCurrent()?invalid():stale();}
    },true);} finally {documentAdoptionPending=false;}
  } catch {return invalid();}
}

function invalidateDocumentResume() {
  documentReloadWitness=null;completedDocumentResume=null;documentResumeChallenge=null;
}
function beginRendererLoad() {
  rendererLoadEpoch++;rotateRecovery();nativeOpenQueue.rendererReset();
}
function resumeWitnessCurrent(event,witness,rebound=false) {
  if(app.isPackaged||!trusted(event)||fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||pendingDocumentAcquisition)return false;
  if(rebound)return completedDocumentResume===witness&&currentRenderer(witness.owner)&&acceptedDocument===witness.accepted&&documentState===witness.state&&
    developmentBinding===witness.developmentBinding&&sameDocumentAssociation(witness.association)&&nativeOpenQueue.reloadEpoch()===witness.queueEpoch;
  return documentReloadWitness===witness&&rendererLoadEpoch===witness.owner.epoch+1&&acceptedDocument===witness.accepted&&documentState===witness.state&&
    developmentBinding===witness.developmentBinding&&sameDocumentAssociation(witness.association)&&nativeOpenQueue.reloadEpoch()===witness.queueEpoch+1;
}
async function resumeDocument(event,payload) {
  const refuse=()=>({ok:false,code:'DOCUMENT_RESUME_UNAVAILABLE',error:'The drawing session could not be acknowledged. Keep its checkpoint.'});
  if(app.isPackaged||!trusted(event))return refuse();
  try{
    const schemas={prepare:['version','action','intent','binding','checkpoint','dirty'],inspect:['version','action','intent','token','binding','checkpoint'],confirm:['version','action','intent','token','binding','checkpoint','challenge'],acknowledge:['version','action','intent','token','binding','checkpoint','challenge']};
    const action=Object.getOwnPropertyDescriptor(payload??{},'action')?.value;
    if(!Object.hasOwn(schemas,action)||!exactDocumentRecord(payload,schemas[action])||payload.version!==1||!recoveryUUID(payload.intent)||!validDocumentBinding(payload.binding)||typeof payload.checkpoint!=='string')return refuse();
    checkText(payload.checkpoint);
    if(payload.action==='prepare'){
      const accepted=acceptedDocument,state=documentState,association=documentAssociation(),owner=Object.freeze(rendererOwner(event)),binding=developmentBinding,queueEpoch=nativeOpenQueue.reloadEpoch();
      const current=()=>trusted(event)&&currentRenderer(owner)&&acceptedDocument===accepted&&documentState===state&&developmentBinding===binding&&sameDocumentAssociation(association)&&
        accepted&&currentRenderer(accepted.owner)&&sameDocumentBinding(accepted.binding,payload.binding)&&!pendingDocumentAcquisition&&!documentAdoptionPending&&!clipboardOperationBusy&&Number.isSafeInteger(owner.epoch)&&owner.epoch<Number.MAX_SAFE_INTEGER&&Number.isSafeInteger(queueEpoch)&&queueEpoch<Number.MAX_SAFE_INTEGER&&nativeOpenQueue.reloadEpoch()===queueEpoch;
      if(!current()||fileOperationBusy||typeof payload.dirty!=='boolean'||payload.dirty!==state.dirty)return refuse();
      const cp=JSON.parse(payload.checkpoint);
      if(!exactDocumentRecord(cp,['version','developmentBinding','text','name','savedFingerprint','importedAwaitingSave','gridEnabled','snapEnabled','orthoEnabled','time','activeCommandCanceled'])||cp.version!==2||
        cp.text!==accepted.text||cp.text!==state.text||cp.name!==state.name||typeof cp.savedFingerprint!=='string'||typeof cp.importedAwaitingSave!=='boolean'||cp.importedAwaitingSave&&!state.dirty||
        cp.developmentBinding!==binding||(binding!==null&&!recoveryUUID(binding))||!['gridEnabled','snapEnabled','orthoEnabled'].every(key=>typeof cp[key]==='boolean')||
        !Number.isFinite(cp.time)||cp.time<0||cp.activeCommandCanceled!==false)return refuse();
      checkText(cp.savedFingerprint);
      return await fileOperation(async()=>{
        try{
          await validateDrawing(cp.text);await validateDrawing(cp.savedFingerprint);
          const {createEditor}=await loadCore(),restoredText=createEditor(JSON.parse(cp.text)).serialize();checkText(restoredText);
          if(!current())return refuse();
          const witness=Object.freeze({intent:payload.intent,token:randomUUID(),checkpoint:payload.checkpoint,restoredText,owner,accepted,state,association:Object.freeze(association),developmentBinding:binding,verified:recoveryVerified,queueEpoch});
          if(!current())return refuse();documentReloadWitness=witness;
          return{ok:true,token:witness.token};
        }catch{return refuse();}
      },true);
    }
    if(!recoveryUUID(payload.token))return refuse();
    const rebound=Boolean(completedDocumentResume&&completedDocumentResume.intent===payload.intent&&completedDocumentResume.token===payload.token);
    const entry=rebound?completedDocumentResume:documentReloadWitness;
    if(!entry||entry.intent!==payload.intent||entry.token!==payload.token||entry.checkpoint!==payload.checkpoint||!sameDocumentBinding(rebound?entry.previousBinding:entry.accepted.binding,payload.binding)||!resumeWitnessCurrent(event,entry,rebound))return refuse();
    if(payload.action==='inspect'){
      const challenge=Object.freeze({token:randomUUID(),entry,rebound,owner:Object.freeze(rendererOwner(event))});
      if(!resumeWitnessCurrent(event,entry,rebound))return refuse();documentResumeChallenge=challenge;
      return{ok:true,challenge:challenge.token,phase:rebound?'rebound':'prepared'};
    }
    const challenge=documentResumeChallenge;
    if(!challenge||!recoveryUUID(payload.challenge)||challenge.token!==payload.challenge||challenge.entry!==entry||challenge.rebound!==rebound||!currentRenderer(challenge.owner)||!resumeWitnessCurrent(event,entry,rebound))return refuse();
    if(payload.action==='acknowledge')return rebound?{...entry.response,binding:{...entry.response.binding}}:refuse();
    if(rebound||acceptedDocumentGeneration>=Number.MAX_SAFE_INTEGER)return refuse();
    // Preallocate every fallible identity and receipt before the one authority transfer.
    const binding=Object.freeze({format:'LinecraftDocumentBinding/1',generation:acceptedDocumentGeneration+1,token:randomUUID()}),nonce=randomUUID(),owner=Object.freeze(rendererOwner(event));
    const accepted=Object.freeze({...entry.accepted,text:entry.restoredText,binding,owner}),state={...entry.state,text:entry.restoredText},association=Object.freeze({...entry.association,text:entry.restoredText});
    const response=Object.freeze({ok:true,binding,developmentBinding:entry.developmentBinding,developmentTargetVerified:entry.verified});
    const receipt=Object.freeze({...entry,owner,accepted,state,association,queueEpoch:entry.queueEpoch+1,previousBinding:entry.accepted.binding,response});
    if(!resumeWitnessCurrent(event,entry,false))return refuse();
    acceptedDocument=accepted;documentState=state;acceptedDocumentGeneration=binding.generation;recoveryNonce=nonce;recoveryConfirmation=null;recoveryVerified=entry.verified;
    completedDocumentResume=receipt;documentReloadWitness=null;documentResumeChallenge=null;discardAuthorization=null;
    return{...response,binding:{...binding}};
  }catch{return refuse();}
}

function acquisitionFailure(code='DOCUMENT_ACQUISITION_INVALID') {
  return {ok:false,code,error:code==='DOCUMENT_GENERATION_STALE'?'The drawing changed before acquisition completed. Keep the current drawing open.':'The selected drawing could not be acquired. Keep the current drawing open.'};
}
async function readAcquisitionDrawing(destination, forBoundOpen=false) {
  const extension=path.extname(destination).toLowerCase(),imported=extension==='.dxf';
  if(!['.linecraft','.json','.dxf'].includes(extension)||!path.isAbsolute(destination))throw Error('Unsupported acquisition file.');
  const raw=await require('./open-files.cjs').readNativeDrawing(destination,{fs,maxBytes:imported?4194304:MAX_TEXT_BYTES,stable:true,preserveBOM:imported});
  let native,projectionReport=null;
  if(imported){
    const importer=await loadDrawingImporter();
    if(forBoundOpen)({native,projectionReport}=importer.prepareDXFForBoundOpen(raw));
    else native=importer.prepareDXFNativeCustody(raw);
  }else native=JSON.parse(raw);
  await validateDrawing(typeof native==='string'?native:JSON.stringify(native));
  const {createEditor}=await loadCore(),text=createEditor(native).serialize();
  checkText(text);
  return Object.freeze({path:destination,raw,text,imported,name:safeName(imported?`${path.parse(destination).name}.linecraft`:path.basename(destination)),
    ...(projectionReport?{projectionReport}:{})});
}
function acquisitionDrawingView({text,name,imported,projectionReport}){
  return {text,name,imported,...(projectionReport?{projectionReport}:{})};
}
function acquisitionCurrent(event,entry,adopted=false) {
  return trusted(event)&&pendingDocumentAcquisition===entry&&currentRenderer(entry.owner)&&
    acceptedDocument===(adopted?entry.accepted:entry.previous)&&documentState===entry.state&&
    developmentBinding===entry.developmentBinding&&sameDocumentAssociation(entry.association)&&
    (!entry.queueClaim||nativeOpenQueue.claimCurrent(entry.queueClaim));
}
async function acquireDocument(event,payload) {
  const stale=()=>acquisitionFailure('DOCUMENT_GENERATION_STALE');
  if(!trusted(event))return acquisitionFailure();
  try{
    const action=Object.getOwnPropertyDescriptor(payload??{},'action')?.value;
    const schemas={'inspect-intent':['version','action','intent','expectedBinding'],'confirm-intent':['version','action','intent','expectedBinding','challenge'],'release-intent':['version','action','intent','expectedBinding','challenge'],'inspect-finish':['version','action','ticket','binding'],'confirm-finish':['version','action','ticket','binding','challenge'],'retry-request':['version','action','id','expectedBinding'],'peek-request':['version','action','expectedBinding'],'dismiss-request':['version','action','id','expectedBinding','reason'],'prepare-request':['version','action','id','expectedBinding'],prepare:['version','action','expectedBinding'],'prepare-new':['version','action','expectedBinding'],adopt:['version','action','ticket','expectedBinding','text'],finish:['version','action','ticket','binding'],cancel:['version','action','ticket','binding']};
    const intentPrepare=['prepare','prepare-new','prepare-request'].includes(action)&&Object.hasOwn(payload??{},'intent');
    if(typeof action!=='string'||!Object.hasOwn(schemas,action)||!exactDocumentRecord(payload,[...schemas[action],...(intentPrepare?['intent']:[])])||payload.version!==1||(intentPrepare&&!recoveryUUID(payload.intent)))return acquisitionFailure();
    if(['inspect-intent','confirm-intent','release-intent'].includes(action))return resolveAcquisitionIntent(event,payload);
    if(action==='inspect-finish'||action==='confirm-finish')return resolveAcquisitionFinish(event,payload);
    if(action==='peek-request'||action==='dismiss-request'||action==='retry-request'){
      const current=boundDocumentEntry(event,payload.expectedBinding);if(!current)return stale();
      if(action==='peek-request'){const reply=nativeOpenQueue.peek();return{...reply,blocked:Boolean(pendingDocumentAcquisition||nativeOpenQueue.boundBlocked())};}
      if(typeof payload.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(payload.id)||(action==='dismiss-request'&&!['cancel','terminal-error'].includes(payload.reason)))return acquisitionFailure();
      if(pendingDocumentAcquisition||fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||!current.current())return stale();
      if(action==='retry-request')return nativeOpenQueue.retryHead(payload.id)?{ok:true,id:payload.id}:acquisitionFailure();
      if(!nativeOpenQueue.dismissHead(payload.id,payload.reason==='terminal-error'))return acquisitionFailure();
      discardAuthorization=null;nativeOpenQueue.announce();return{ok:true,id:payload.id};
    }
    if(action==='prepare'||action==='prepare-new'||action==='prepare-request'){
      const newDrawing=action==='prepare-new',queued=action==='prepare-request';
      if(queued&&(typeof payload.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(payload.id)||!acceptedDocument))return acquisitionFailure();
      if(payload.expectedBinding!==null&&!validDocumentBinding(payload.expectedBinding))return acquisitionFailure();
      if(pendingDocumentAcquisition||fileOperationBusy||clipboardOperationBusy||documentAdoptionPending)return acquisitionFailure('DXF_CUSTODY_BUSY');
      if(!sameDocumentBinding(acceptedDocument?.binding??null,payload.expectedBinding)||(acceptedDocument&&!currentRenderer(acceptedDocument.owner)))return stale();
      if((newDrawing&&!acceptedDocument)||(acceptedDocument&&documentState.dirty&&!discardAuthorized()))return acquisitionFailure();
      if(intentPrepare&&(releasedDocumentIntent?.intent===payload.intent||completedDocumentAcquisition?.intent===payload.intent))return stale();
      // Allocate the main ticket before the first chooser/read await. Correlation grants no path authority.
      const ticket=randomUUID(),queueClaim=queued?nativeOpenQueue.claimHead(payload.id):null;
      const entry=Object.freeze({phase:'reading',intent:intentPrepare?payload.intent:null,ticket,owner:Object.freeze(rendererOwner(event)),previous:acceptedDocument,state:documentState,association:documentAssociation(),developmentBinding,queueClaim});
      pendingDocumentAcquisition=entry;
      return await fileOperation(async()=>{
        try{
          let candidate;
          if(newDrawing){
            const {createEditor}=await loadCore(),text=checkText(createEditor().serialize());
            await validateDrawing(text);
            candidate=Object.freeze({path:null,raw:null,text,imported:false,newDrawing:true,name:'Untitled drawing'});
          }else if(queued){
            if(queueClaim.kind!=='file')throw Error('Invalid queued drawing.');
            candidate=await readAcquisitionDrawing(queueClaim.path);
          }else{
            const chosen=await dialog.showOpenDialog(mainWindow,{title:'Open preserved drawing',properties:['openFile'],filters:[{name:'Native drawing or preserved DXF',extensions:['linecraft','json','dxf']}]});
            if(!acquisitionCurrent(event,entry))return stale();
            if(chosen.canceled||!chosen.filePaths?.[0])return canceled();
            candidate=await readAcquisitionDrawing(path.resolve(chosen.filePaths[0]),Boolean(entry.intent));
          }
          if(!acquisitionCurrent(event,entry))return stale();
          pendingDocumentAcquisition=Object.freeze({...entry,phase:'prepared',candidate});
          return {ok:true,ticket,...acquisitionDrawingView(candidate)};
        }catch(error){
          if(queueClaim&&acquisitionCurrent(event,entry)&&nativeOpenQueue.failClaim(queueClaim)){
            if(queueClaim.code==='DOCUMENT_REQUEST_UNSUPPORTED_FORMAT')return {ok:false,code:queueClaim.code,id:queueClaim.id};
            return acquisitionFailure('DOCUMENT_REQUEST_ERROR');
          }
          if(action==='prepare'&&entry.intent&&error?.code==='DXF_NO_EDITABLE_CONTENT'&&acquisitionCurrent(event,entry)){
            discardAuthorization=null;
            return {ok:false,code:'DOCUMENT_ACQUISITION_NO_EDITABLE_CONTENT',intent:entry.intent};
          }
          return acquisitionFailure();
        }
        finally{if(pendingDocumentAcquisition===entry){
          const releasable=entry.intent&&acquisitionCurrent(event,entry),released=!queueClaim||nativeOpenQueue.releaseClaim(queueClaim);
          if(releasable&&released)releasedDocumentIntent=Object.freeze({...entry,phase:'released',candidate:null});
          pendingDocumentAcquisition=null;
        }}
      },true);
    }
    if(!recoveryUUID(payload.ticket))return acquisitionFailure();
    const entry=pendingDocumentAcquisition;
    if(!entry||entry.ticket!==payload.ticket||!currentRenderer(entry.owner))return stale();
    if(fileOperationBusy||clipboardOperationBusy||documentAdoptionPending)return acquisitionFailure('DXF_CUSTODY_BUSY');
    if(action==='cancel'){
      if(payload.binding!==null&&!validDocumentBinding(payload.binding))return acquisitionFailure();
      if(!sameDocumentBinding(acceptedDocument?.binding??null,payload.binding)||!acquisitionCurrent(event,entry,entry.phase==='adopted'))return stale();
      if(entry.queueClaim&&!nativeOpenQueue.releaseClaim(entry.queueClaim))return stale();
      if(entry.intent&&entry.phase==='prepared')releasedDocumentIntent=Object.freeze({...entry,phase:'released',candidate:null});
      pendingDocumentAcquisition=null;return {ok:true,changed:false};
    }
    if(action==='adopt'){
      if(entry.phase!=='prepared'||!acquisitionCurrent(event,entry)||(payload.expectedBinding!==null&&!validDocumentBinding(payload.expectedBinding))||
         !sameDocumentBinding(entry.previous?.binding??null,payload.expectedBinding)||payload.text!==entry.candidate.text)return stale();
      if(entry.previous&&documentState.dirty&&!discardAuthorized())return acquisitionFailure();
      const fresh=entry.candidate.newDrawing?entry.candidate:await fileOperation(async()=>{
        try{return await readAcquisitionDrawing(entry.candidate.path);}catch{return null;}
      },true);
      if(!fresh||fresh.raw!==entry.candidate.raw||fresh.text!==entry.candidate.text||!acquisitionCurrent(event,entry))return stale();
      const reply=await adoptDocument(event,{version:1,expectedBinding:payload.expectedBinding,text:entry.candidate.text},entry);
      if(!reply.ok)return reply;
      // A reset in the adoption completion gap must not authorize the renderer commit.
      pendingDocumentAcquisition=Object.freeze({...entry,phase:'adopted',accepted:acceptedDocument,state:documentState,association:documentAssociation(),developmentBinding});
      return acquisitionCurrent(event,pendingDocumentAcquisition,true)?reply:stale();
    }
    if(entry.phase!=='adopted'||!validDocumentBinding(payload.binding)||!sameDocumentBinding(entry.accepted.binding,payload.binding)||!acquisitionCurrent(event,entry,true))return stale();
    return await fileOperation(async()=>{
      // Allocate all fallible identity before publication. The renderer has already committed.
      try {
      const candidate=entry.candidate,binding=app.isPackaged||candidate.imported||candidate.newDrawing?null:randomUUID(),nonce=app.isPackaged?null:randomUUID();
      const published={dirty:candidate.imported,name:candidate.name,text:entry.accepted.text};
      const response={ok:true,binding:{...entry.accepted.binding},name:candidate.name,imported:candidate.imported,...developmentReply(binding)};
      const association=Object.freeze({drawingPath:candidate.imported?null:candidate.path,importSaveName:candidate.imported?candidate.name:null,dirty:published.dirty,name:published.name,text:published.text});
      const receipt=Object.freeze({ticket:entry.ticket,intent:entry.intent,owner:entry.owner,accepted:entry.accepted,state:published,association,developmentBinding:app.isPackaged?developmentBinding:binding,requestId:entry.queueClaim?.id??null,response:Object.freeze({...response,binding:Object.freeze({...response.binding})})});
      if(!acquisitionCurrent(event,entry,true))return stale();
      if(entry.queueClaim&&!nativeOpenQueue.consumeClaim(entry.queueClaim))return stale();
      drawingPath=candidate.imported?null:candidate.path;importSaveName=candidate.imported?candidate.name:null;
      if(!app.isPackaged){developmentBinding=binding;recoveryNonce=nonce;recoveryConfirmation=null;recoveryVerified=Boolean(binding&&drawingPath);}discardAuthorization=null;
      documentState=published;pendingDocumentAcquisition=null;completedDocumentAcquisition=receipt;acquisitionResolutionChallenge=null;
      try{updateTitle();}catch{}
      await persistDevelopmentPath();
      if(!trusted(event)||!currentRenderer(entry.owner)||acceptedDocument!==entry.accepted||documentState!==published)return stale();
      if(entry.queueClaim)nativeOpenQueue.announce();
      if(!trusted(event)||!currentRenderer(entry.owner)||acceptedDocument!==entry.accepted||documentState!==published)return stale();
      return response;
      }catch{return acquisitionFailure();}
    },true);
  }catch{return acquisitionFailure();}
}

function acquisitionIntentCurrent(event,entry) {
  if(!entry||!trusted(event)||!currentRenderer(entry.owner)||fileOperationBusy||clipboardOperationBusy||documentAdoptionPending)return false;
  if(entry.phase!=='released')return acquisitionCurrent(event,entry,entry.phase==='adopted');
  return releasedDocumentIntent===entry&&!pendingDocumentAcquisition&&acceptedDocument===entry.previous&&documentState===entry.state&&
    developmentBinding===entry.developmentBinding&&sameDocumentAssociation(entry.association)&&
    (!entry.queueClaim||nativeOpenQueue.releasedClaimCurrent(entry.queueClaim));
}
function resolveAcquisitionIntent(event,payload) {
  const refuse=()=>acquisitionFailure('DOCUMENT_GENERATION_STALE');
  try{
    const entry=pendingDocumentAcquisition?.intent===payload.intent?pendingDocumentAcquisition:releasedDocumentIntent?.intent===payload.intent?releasedDocumentIntent:null;
    if(!recoveryUUID(payload.intent)||(payload.expectedBinding!==null&&!validDocumentBinding(payload.expectedBinding))||!entry||
      !sameDocumentBinding(entry.previous?.binding??null,payload.expectedBinding)||!['prepared','adopted','released'].includes(entry.phase)||!acquisitionIntentCurrent(event,entry))return refuse();
    if(payload.action==='inspect-intent'){
      const challenge=Object.freeze({token:randomUUID(),entry,owner:Object.freeze(rendererOwner(event))});
      if(!acquisitionIntentCurrent(event,entry))return refuse();intentResolutionChallenge=challenge;
      return{ok:true,challenge:challenge.token};
    }
    const challenge=intentResolutionChallenge;
    if(!recoveryUUID(payload.challenge)||!challenge||challenge.token!==payload.challenge||challenge.entry!==entry||!currentRenderer(challenge.owner)||!acquisitionIntentCurrent(event,entry))return refuse();
    if(payload.action==='release-intent'){
      if(!['prepared','released'].includes(entry.phase))return refuse();
      if(entry.phase==='prepared'){
        // Preallocate the repeatable receipt before releasing the queue claim.
        const released=Object.freeze({...entry,phase:'released',candidate:null});
        if(!acquisitionIntentCurrent(event,entry)||(entry.queueClaim&&!nativeOpenQueue.releaseClaim(entry.queueClaim)))return refuse();
        pendingDocumentAcquisition=null;releasedDocumentIntent=released;intentResolutionChallenge=null;
      }
      return{ok:true,phase:'released'};
    }
    return{ok:true,phase:entry.phase,ticket:entry.ticket,candidate:entry.phase==='released'?null:acquisitionDrawingView(entry.candidate),
      binding:entry.phase==='adopted'?{...entry.accepted.binding}:null};
  }catch{return refuse();}
}

function resolveAcquisitionFinish(event,payload) {
  const refuse=()=>acquisitionFailure('DOCUMENT_GENERATION_STALE');
  try{
    const receipt=completedDocumentAcquisition;
    const current=()=>trusted(event)&&receipt&&completedDocumentAcquisition===receipt&&currentRenderer(receipt.owner)&&
      acceptedDocument===receipt.accepted&&documentState===receipt.state&&developmentBinding===receipt.developmentBinding&&sameDocumentAssociation(receipt.association)&&
      !pendingDocumentAcquisition&&!fileOperationBusy&&!clipboardOperationBusy&&!documentAdoptionPending;
    if(!recoveryUUID(payload.ticket)||!validDocumentBinding(payload.binding)||!receipt||receipt.ticket!==payload.ticket||!sameDocumentBinding(receipt.accepted.binding,payload.binding)||!current())return refuse();
    if(payload.action==='inspect-finish'){
      const challenge=Object.freeze({token:randomUUID(),receipt,owner:Object.freeze(rendererOwner(event))});
      if(!current())return refuse();acquisitionResolutionChallenge=challenge;
      return{ok:true,challenge:challenge.token};
    }
    const challenge=acquisitionResolutionChallenge;
    if(!recoveryUUID(payload.challenge)||!challenge||challenge.token!==payload.challenge||challenge.receipt!==receipt||!currentRenderer(challenge.owner)||!current())return refuse();
    // Read-only and repeatable: an acknowledgment never repeats publication or retires the only receipt.
    return{...receipt.response,binding:{...receipt.response.binding}};
  }catch{return refuse();}
}

function boundSaveFailure(code='DOCUMENT_SAVE_INVALID',writeState='not-written') {
  return {ok:false,code,writeState,error:writeState==='not-written'?'The drawing was not saved. Keep it open and try again after checking its current state.':'The save may have reached disk. Keep this drawing open; its saved state could not be acknowledged.'};
}
function boundDocumentEntry(event,binding) {
  if(!trusted(event)||!validDocumentBinding(binding)||!acceptedDocument||!sameDocumentBinding(acceptedDocument.binding,binding)||!currentRenderer(acceptedDocument.owner))return null;
  const entry={accepted:acceptedDocument,owner:acceptedDocument.owner,state:documentState,association:documentAssociation(),developmentBinding};
  entry.current=()=>trusted(event)&&currentRenderer(entry.owner)&&acceptedDocument===entry.accepted&&documentState===entry.state&&sameDocumentAssociation(entry.association)&&developmentBinding===entry.developmentBinding;
  return entry;
}
function boundNativeDestination(filename) {
  if(typeof filename!=='string'||!path.isAbsolute(filename)||/[\x00-\x1f\x7f]/.test(filename))throw Error('Invalid native save target.');
  // Windows streams and device namespaces are not ordinary native drawing targets.
  if(filename.replace(/^[a-z]:/i,'').includes(':')||/^[\\/]{2}[?.][\\/]/.test(filename))throw Error('Invalid native save target.');
  const extension=path.extname(filename).toLowerCase();
  if(extension&&!['.linecraft','.json'].includes(extension))throw Error('Choose a native drawing target.');
  return path.resolve(extension?filename:`${filename}.linecraft`);
}
async function saveBoundDocument(event,payload) {
  if(!trusted(event))return boundSaveFailure();
  try{
    if(!exactDocumentRecord(payload,['version','binding','saveAs'])||payload.version!==1||typeof payload.saveAs!=='boolean')return boundSaveFailure();
    const entry=boundDocumentEntry(event,payload.binding);if(!entry)return boundSaveFailure('DOCUMENT_GENERATION_STALE');
    if(fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||pendingDocumentAcquisition)return boundSaveFailure('DXF_CUSTODY_BUSY');
    return await fileOperation(async()=>{
      let attempted=false,written=false;
      const failure=()=>boundSaveFailure(!entry.current()?'DOCUMENT_GENERATION_STALE':attempted?'DOCUMENT_SAVE_UNCERTAIN':'DOCUMENT_SAVE_NOT_WRITTEN',written?'written':attempted?'uncertain':'not-written');
      try{
        let destination=!app.isPackaged&&!recoveryVerified?null:entry.association.drawingPath;
        if(!destination||payload.saveAs){
          const chosen=await dialog.showSaveDialog(mainWindow,{title:payload.saveAs?'Save Linecraft drawing as':'Save Linecraft drawing',defaultPath:entry.association.drawingPath??entry.association.importSaveName??'Untitled.linecraft',filters:[{name:'Linecraft drawing',extensions:['linecraft']}]});
          if(!entry.current())return failure();
          if(chosen.canceled||!chosen.filePath)return canceled();
          destination=chosen.filePath;
        }
        destination=boundNativeDestination(destination);
        // All identity allocation precedes temporary-file creation and replacement.
        const binding=app.isPackaged?null:randomUUID(),nonce=app.isPackaged?null:randomUUID();
        if(!entry.current())return failure();
        const writtenPath=await atomicWrite(destination,entry.accepted.text,()=>{
          if(!entry.current())throw Error('Document ownership changed before replacement.');
          attempted=true;
        });written=true;
        if(!entry.current())return failure();
        drawingPath=writtenPath;importSaveName=null;discardAuthorization=null;
        if(!app.isPackaged){developmentBinding=binding;recoveryNonce=nonce;recoveryConfirmation=null;recoveryVerified=true;}
        documentState={dirty:false,name:safeName(path.basename(writtenPath)),text:entry.accepted.text};
        const published=documentState;try{updateTitle();}catch{}
        await persistDevelopmentPath();
        if(!trusted(event)||!currentRenderer(entry.owner)||acceptedDocument!==entry.accepted||documentState!==published)return boundSaveFailure('DOCUMENT_GENERATION_STALE','written');
        return {ok:true,binding:{...entry.accepted.binding},name:published.name,...developmentReply(binding)};
      }catch{return failure();}
    },true);
  }catch{return boundSaveFailure();}
}
async function confirmBoundDiscard(event,payload) {
  const invalid=()=>({ok:false,code:'DOCUMENT_DISCARD_INVALID',error:'The current drawing could not be confirmed. Keep it open.'});
  if(!trusted(event))return invalid();
  try{
    if(!exactDocumentRecord(payload,['version','binding'])||payload.version!==1)return invalid();
    const entry=boundDocumentEntry(event,payload.binding);if(!entry||fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||pendingDocumentAcquisition)return invalid();
    return await fileOperation(async()=>{
      discardAuthorization=null;
      try{
        const answer=await dialog.showMessageBox(mainWindow,{type:'question',title:'Unsaved drawing',message:`Save changes to ${safeName(entry.state.name)}?`,detail:'Your drawing has unsaved changes.',buttons:['Save','Discard','Cancel'],defaultId:0,cancelId:2,noLink:true});
        if(!entry.current())return invalid();
        const choice=['save','discard','cancel'][answer.response]??'cancel';
        if(choice==='discard')discardAuthorization=entry.association;
        return {ok:true,choice,binding:{...entry.accepted.binding}};
      }catch{return invalid();}
    },true);
  }catch{return invalid();}
}

async function closeBoundDocument(event,payload) {
  const refusal=(code='DOCUMENT_CLOSE_INVALID')=>({ok:false,code,error:code==='DOCUMENT_CLOSE_UNCERTAIN'?'The close request may have reached the window. Keep any remaining drawing and recovery data.':'The drawing was not closed. Keep it open and check its current state.'});
  if(!trusted(event))return refusal();
  try{
    if(!exactDocumentRecord(payload,['version','binding'])||payload.version!==1)return refusal();
    const entry=boundDocumentEntry(event,payload.binding);
    if(!entry)return refusal();
    if(fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||pendingDocumentAcquisition||allowWindowClose)return entry.current()?refusal('DOCUMENT_CLOSE_NOT_DISPATCHED'):refusal();
    return await fileOperation(async()=>{
      const reply={ok:true,dispatched:true,binding:{...entry.accepted.binding}},target=mainWindow;
      // No await or checkpoint deletion between this authority check and dispatch.
      if(!entry.current())return refusal();
      if(documentState.dirty&&!discardAuthorized())return refusal('DOCUMENT_CLOSE_NOT_DISPATCHED');
      allowWindowClose=true;
      try{target.close();return reply;}
      catch{return refusal('DOCUMENT_CLOSE_UNCERTAIN');}
      finally{allowWindowClose=false;}
    },true);
  }catch{return refusal();}
}

function originalRecoveryFailure(writeState='not-written',current=false) {
  return {ok:false,code:writeState==='not-written'?(current?'DXF_ORIGINAL_RECOVERY_NOT_WRITTEN':'DXF_ORIGINAL_RECOVERY_INVALID'):writeState==='written'?'DXF_ORIGINAL_RECOVERY_WRITTEN_UNACKNOWLEDGED':'DXF_ORIGINAL_RECOVERY_UNCERTAIN',error:writeState==='not-written'?'Original-source recovery did not create a file. Choose a new DXF filename.':'Original-source recovery may have created a file. Keep the current drawing open and check that output.'};
}
async function recoverBoundOriginal(event,payload) {
  if(!trusted(event))return originalRecoveryFailure();
  try{
    if(!validDocumentBinding(payload))return originalRecoveryFailure();
    const entry=boundDocumentEntry(event,payload);if(!entry)return {ok:false,code:'DOCUMENT_GENERATION_STALE',error:'The drawing changed before original-source recovery.'};
    if(fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||pendingDocumentAcquisition)return originalRecoveryFailure();
    return await fileOperation(async()=>{
      let attempted=false,written=false;
      const fail=()=>{const reply=originalRecoveryFailure(written?'written':attempted?'uncertain':'not-written',entry.current());if(!entry.current())reply.code='DOCUMENT_GENERATION_STALE';return reply;};
      try{
        const {createEditor}=await loadCore(),native=createEditor(JSON.parse(entry.accepted.text));
        if(!entry.current())return fail();
        if(!native.getDXFCustodyStatus())return {ok:false,code:'DXF_CUSTODY_ABSENT',error:'This drawing has no preserved DXF source.'};
        const recovery=native.recoverDXFOriginal();
        if(!entry.current()||recovery.format!=='LinecraftRecoveredDXFSource/1'||recovery.kind!=='unmodified-decoded-original'||typeof recovery.source!=='string')return fail();
        checkText(recovery.source);
        const chosen=await dialog.showSaveDialog(mainWindow,{title:'Recover unmodified decoded original DXF source',defaultPath:`${path.parse(entry.state.name).name||'Drawing'}-original-source.dxf`,filters:[{name:'Recovered original DXF source',extensions:['dxf']}]});
        if(!entry.current())return fail();
        if(chosen.canceled||!chosen.filePath)return canceled();
        const file=chosen.filePath;
        if(typeof file!=='string'||!path.isAbsolute(file)||/[\x00-\x1f\x7f]/.test(file)||file.replace(/^[a-z]:/i,'').includes(':')||/^[\\/]{2}[?.][\\/]/.test(file))return fail();
        const extension=path.extname(file).toLowerCase();if(extension&&extension!=='.dxf')return fail();
        const destination=path.resolve(extension?file:`${file}.dxf`);
        // Friendly early refusal; exclusive publication below also closes the existence race.
        try{await fs.lstat(destination);return fail();}catch(error){if(error.code!=='ENOENT')return fail();}
        if(!entry.current())return fail();
        await atomicWrite(destination,recovery.source,()=>{if(!entry.current())throw Error('Recovery ownership changed before publication.');attempted=true;},true);written=true;
        if(!entry.current())return fail();
        return {ok:true,name:safeName(path.basename(destination)),kind:'unmodified-decoded-original'};
      }catch{return fail();}
    },true);
  }catch{return originalRecoveryFailure();}
}

function boundClipboardFailure(writeState='not-written',stale=false,reading=false) {
  return {ok:false,code:stale?'DOCUMENT_GENERATION_STALE':reading?'DOCUMENT_CLIPBOARD_NOT_READ':writeState==='not-written'?'DOCUMENT_CLIPBOARD_NOT_WRITTEN':'DOCUMENT_CLIPBOARD_UNACKNOWLEDGED',writeState,error:reading?'Clipboard geometry could not be safely read.':writeState==='not-written'?'Geometry was not written to the clipboard.':'Clipboard publication could not be acknowledged. Keep the source geometry.'};
}
async function readBoundClipboard(entry,verifyText=false) {
  const check=()=>{if(!entry.current())throw Error('Clipboard owner changed.');};
  check();const items=await clipboard.read();check();
  if(!Array.isArray(items)||items.length>64)throw Error('Invalid clipboard representations.');
  const item=items.find(item=>Array.isArray(item.types)&&item.types.includes(GEOMETRY_CLIPBOARD_MIME));
  if(!item)throw Error('No native geometry representation.');
  const read=async type=>{check();const blob=await item.getType(type);check();if(!(blob instanceof Blob)||blob.size>MAX_TEXT_BYTES)throw Error('Invalid clipboard size.');const bytes=await blob.arrayBuffer();check();return new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/\0+$/,'');};
  const text=await read(GEOMETRY_CLIPBOARD_MIME);check();
  if(verifyText){if(!item.types.includes('text/plain')||await read('text/plain')!==text)throw Error('Clipboard representations differ.');check();}
  return text;
}
async function boundGeometryClipboard(event,payload,reading=false) {
  if(!trusted(event))return boundClipboardFailure('not-written',false,reading);
  try{
    if(!exactDocumentRecord(payload,reading?['version','binding']:['version','binding','ids','base'])||payload.version!==1)return boundClipboardFailure('not-written',false,reading);
    const entry=boundDocumentEntry(event,payload.binding);if(!entry)return boundClipboardFailure('not-written',true,reading);
    if(fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||pendingDocumentAcquisition)return boundClipboardFailure('not-written',false,reading);
    let attempted=false;clipboardOperationBusy=true;invalidateDocumentResume();
    const fail=()=>boundClipboardFailure(attempted?'uncertain':'not-written',!entry.current(),reading);
    const check=()=>{if(!entry.current())throw Error('Clipboard owner changed.');};
    try{
      check();const {createEditor}=await loadCore();check();const native=createEditor(JSON.parse(entry.accepted.text));
      if(native.getDXFCustodyStatus())return fail();
      if(reading){
        const text=await readBoundClipboard(entry);check();const normalized=await normalizeClipboard(text);check();
        return {ok:true,binding:{...entry.accepted.binding},data:normalized.data};
      }
      const ids=payload.ids,base=payload.base;
      if(!Array.isArray(ids)||ids.length<1||ids.length>100000||ids.some(id=>typeof id!=='string'||!id.length||id.length>255)||new Set(ids).size!==ids.length)return fail();
      if(base!==null&&(!exactDocumentRecord(base,Object.hasOwn(base??{},'z')?['x','y','z']:['x','y'])||Object.values(base).some(value=>!Number.isFinite(value))))return fail();
      if(!native.select(ids).ok||native.state.selectionIds.length!==ids.length||ids.some(id=>!native.state.selectionIds.includes(id))||!native.copySelection(base).ok)return fail();
      const normalized=await normalizeClipboard(native.getClipboard());check();
      const reply={ok:true,binding:{...entry.accepted.binding},data:normalized.data},item=new ClipboardItem({[GEOMETRY_CLIPBOARD_MIME]:normalized.text,'text/plain':normalized.text});
      check();attempted=true;await clipboard.write([item]);check();
      const verification=await readBoundClipboard(entry,true);check();if(verification!==normalized.text)throw Error('Clipboard readback mismatch.');
      return reply;
    }catch{return fail();}
    finally{clipboardOperationBusy=false;}
  }catch{return boundClipboardFailure('not-written',false,reading);}
}

function authorizeFocusedTextHistory(event,payload) {
  const fail=(stale=false)=>({ok:false,code:stale?'DOCUMENT_GENERATION_STALE':'DOCUMENT_TEXT_HISTORY_NOT_DISPATCHED',writeState:'not-written',error:'Text history authorization refused. Keep the current field.'});
  if(!trusted(event))return fail();
  try{
    if(!exactDocumentRecord(payload,['version','binding','action'])||payload.version!==1||!['undo','redo'].includes(payload.action))return fail();
    const entry=boundDocumentEntry(event,payload.binding);
    if(!entry||!entry.current())return fail(true);
    if(fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||pendingDocumentAcquisition)return fail();
    invalidateDocumentResume();
    return {ok:true,binding:{...entry.accepted.binding},action:payload.action};
  }catch{return fail();}
}

async function boundFocusedText(event,payload) {
  const fail=(writeState='not-written',stale=false)=>({ok:false,code:stale?'DOCUMENT_GENERATION_STALE':writeState==='not-written'?'DOCUMENT_TEXT_NOT_DISPATCHED':'DOCUMENT_TEXT_UNACKNOWLEDGED',writeState,error:'Text clipboard access could not be safely acknowledged. Keep the current field.'});
  if(!trusted(event))return fail();
  try{
    if(!exactDocumentRecord(payload,['version','binding','action','text'])||payload.version!==1||!['copy','cut','paste'].includes(payload.action)||typeof payload.text!=='string'||Buffer.byteLength(payload.text,'utf8')>1048576||Buffer.from(payload.text,'utf8').toString('utf8')!==payload.text)return fail();
    if(payload.action==='paste'?payload.text!=='':payload.text==='')return fail();
    const entry=boundDocumentEntry(event,payload.binding);if(!entry)return fail('not-written',true);
    if(fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||pendingDocumentAcquisition)return fail();
    let attempted=false;clipboardOperationBusy=true;invalidateDocumentResume();
    const check=()=>{if(!entry.current())throw Error('Text clipboard owner changed.');};
    const read=async()=>{
      check();const items=await clipboard.read();check();
      if(!Array.isArray(items)||items.length>64)throw Error('Invalid text clipboard items.');
      const item=items.find(value=>Array.isArray(value.types)&&value.types.includes('text/plain'));
      if(!item)return '';
      const blob=await item.getType('text/plain');check();if(!(blob instanceof Blob)||blob.size>1048576)throw Error('Invalid text clipboard size.');
      const bytes=await blob.arrayBuffer();check();return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
    };
    try{
      check();let text;
      if(payload.action==='paste')text=await read();
      else{const item=new ClipboardItem({'text/plain':payload.text});check();attempted=true;await clipboard.write([item]);check();text=await read();if(text!==payload.text)throw Error('Text clipboard readback differs.');}
      check();return {ok:true,binding:{...entry.accepted.binding},action:payload.action,text,writeState:attempted?'written':'not-written'};
    }catch{return fail(attempted?'uncertain':'not-written',!entry.current());}
    finally{clipboardOperationBusy=false;}
  }catch{return fail();}
}

async function exportBoundStructuralRequest(event,payload){
  let attempted=false;
  const fail=(stale=false)=>({ok:false,code:stale?'DOCUMENT_GENERATION_STALE':attempted?'DOCUMENT_STRUCTURAL_UNACKNOWLEDGED':'DOCUMENT_STRUCTURAL_NOT_WRITTEN',writeState:attempted?'uncertain':'not-written',error:attempted?'Structural JSON publication could not be acknowledged. Check the selected output before trying again.':'No structural JSON was published. Keep the current drawing and structural inputs.'});
  if(!trusted(event))return fail();
  try{
    if(!exactDocumentRecord(payload,['version','binding','options'])||payload.version!==1)return fail();
    const entry=boundDocumentEntry(event,payload.binding);if(!entry)return fail(true);
    if(fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||pendingDocumentAcquisition)return fail();
    const json=JSON.stringify(payload.options);if(typeof json!=='string'||Buffer.byteLength(json,'utf8')>2*1024*1024)return fail();const options=JSON.parse(json);
    return await fileOperation(async()=>{
      const check=()=>{if(!entry.current())throw Error('Structural export owner changed.');};
      try{
        check();const {createEditor}=await loadCore();check();if(createEditor(JSON.parse(entry.accepted.text)).getDXFCustodyStatus())return fail();
        const service=await loadStructuralService();check();
        const result=await service.exportBoundRequest({text:entry.accepted.text,options},{checkCurrent:check,beforePublish:()=>{check();attempted=true;}});check();
        if(result?.exists===true){attempted=false;return fail();}
        if(result?.canceled&&!attempted)return{ok:false,canceled:true,binding:{...entry.accepted.binding},writeState:'not-written'};
        if(result?.ok!==true||!attempted)return fail();
        return{ok:true,binding:{...entry.accepted.binding},name:safeName(result.name),record:result.record,writeState:'written'};
      }catch{return fail(!entry.current());}
    },true);
  }catch{return fail();}
}

async function importBoundStructuralResult(event,payload){
  const fail=(stale=false)=>({ok:false,code:stale?'DOCUMENT_GENERATION_STALE':'DOCUMENT_STRUCTURAL_NOT_IMPORTED',error:'The structural result was not imported. Keep the current drawing and structural inputs.'});
  if(!trusted(event))return fail();
  try{
    if(!exactDocumentRecord(payload,['version','binding','exportRecord'])||payload.version!==1)return fail();
    const entry=boundDocumentEntry(event,payload.binding);if(!entry)return fail(true);
    if(fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||pendingDocumentAcquisition)return fail();
    const json=JSON.stringify(payload.exportRecord);if(typeof json!=='string'||Buffer.byteLength(json,'utf8')>2*1024*1024)return fail();const exportRecord=JSON.parse(json);
    return await fileOperation(async()=>{
      const check=()=>{if(!entry.current())throw Error('Structural result owner changed.');};
      try{
        check();const {createEditor}=await loadCore();check();if(createEditor(JSON.parse(entry.accepted.text)).getDXFCustodyStatus())return fail();
        const service=await loadStructuralService();check();
        const result=await service.importResult({text:entry.accepted.text,exportRecord},{checkCurrent:check});check();
        if(result?.canceled)return{ok:false,canceled:true,binding:{...entry.accepted.binding}};
        if(result?.ok!==true)return fail();
        return{ok:true,binding:{...entry.accepted.binding},name:safeName(result.name),record:result.record};
      }catch{return fail(!entry.current());}
    },true);
  }catch{return fail();}
}

async function loadBoundStructuralRequest(event,payload){
  const fail=(stale=false)=>({ok:false,code:stale?'DOCUMENT_GENERATION_STALE':'DOCUMENT_STRUCTURAL_NOT_LOADED',error:'The structural request was not loaded. Keep the current drawing and structural inputs.'});
  if(!trusted(event))return fail();
  try{
    if(!exactDocumentRecord(payload,['version','binding'])||payload.version!==1)return fail();
    const entry=boundDocumentEntry(event,payload.binding);if(!entry)return fail(true);
    if(fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||pendingDocumentAcquisition)return fail();
    return await fileOperation(async()=>{
      const check=()=>{if(!entry.current())throw Error('Structural request owner changed.');};
      try{
        check();const {createEditor}=await loadCore();check();if(createEditor(JSON.parse(entry.accepted.text)).getDXFCustodyStatus())return fail();
        const service=await loadStructuralService();check();
        const result=await service.loadRequest({text:entry.accepted.text},{checkCurrent:check});check();
        if(result?.canceled)return{ok:false,canceled:true,binding:{...entry.accepted.binding}};
        if(result?.ok!==true)return fail();
        return{ok:true,binding:{...entry.accepted.binding},name:safeName(result.name),record:result.record};
      }catch{return fail(!entry.current());}
    },true);
  }catch{return fail();}
}

function boundPDFFailure(writeState='not-written',stale=false) {
  return {ok:false,code:stale?'DOCUMENT_GENERATION_STALE':writeState==='not-written'?'DOCUMENT_PDF_NOT_WRITTEN':'DOCUMENT_PDF_UNACKNOWLEDGED',writeState,error:writeState==='not-written'?'No PDF was published. Keep the drawing open and check its current state.':'PDF publication could not be acknowledged. Keep the drawing open and check the chosen output.'};
}
async function outputBoundPDF(event,payload,publish=false) {
  if(!trusted(event))return boundPDFFailure();
  try{
    if(!exactDocumentRecord(payload,['version','binding','options'])||payload.version!==1)return boundPDFFailure();
    const entry=boundDocumentEntry(event,payload.binding);if(!entry)return boundPDFFailure('not-written',true);
    if(fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||pendingDocumentAcquisition)return boundPDFFailure();
    return await fileOperation(async()=>{
      let attempted=false,written=false;
      const fail=()=>boundPDFFailure(written?'written':attempted?'uncertain':'not-written',!entry.current());
      const check=()=>{if(!entry.current())throw Error('PDF document ownership changed.');};
      const guard=Object.freeze({check,title:entry.state.name,beforeRename:()=>{check();attempted=true;},written:()=>{written=true;}});
      try{
        check();const service=await loadPlotService();check();
        const result=publish?await service.publishPDF({options:payload.options},guard):await service.plotPDF({text:entry.accepted.text,options:payload.options},guard);
        check();if(result?.canceled&&!attempted&&!written)return canceled();
        if(!result?.ok||!written||typeof result.name!=='string'||!Number.isSafeInteger(result.pages)||result.pages<1||result.pages>32)return fail();
        const warnings=Array.isArray(result.warnings)?result.warnings.map(value=>String(value)):[];
        if(warnings.length>64||warnings.some(value=>value.length>2048))return fail();
        return {ok:true,binding:{...entry.accepted.binding},name:safeName(result.name),pages:result.pages,warnings};
      }catch{return fail();}
    },true);
  }catch{return boundPDFFailure();}
}

async function chooseBoundImageResource(event,payload) {
 const failure=(stale=false)=>({ok:false,code:stale?'DOCUMENT_GENERATION_STALE':'DOCUMENT_IMAGE_NOT_RESOLVED',error:'The image was not resolved. Keep the current drawing and try again after checking its state.'});
 if(!trusted(event))return failure();
 try{
  if(!exactDocumentRecord(payload,['version','binding','resourceId'])||payload.version!==1)return failure();
  const resources=require('./drawing-resources.cjs'),id=resources.validateChooseImagePayload({resourceId:payload.resourceId}),entry=boundDocumentEntry(event,payload.binding);
  if(!entry)return failure(true);
  if(fileOperationBusy||clipboardOperationBusy||documentAdoptionPending||pendingDocumentAcquisition)return failure();
  return await fileOperation(async()=>{
   const check=()=>{if(!entry.current())throw Error('Image resource ownership changed.');};
   try{
    check();const {createEditor}=await loadCore();check();const native=createEditor(JSON.parse(entry.accepted.text));
    if(native.getDXFCustodyStatus())return failure();
    const existing=native.state.imageResources.find(row=>row.id===id);if(!existing)return failure();
    check();const chosen=await dialog.showOpenDialog(mainWindow,{title:'Resolve drawing image',properties:['openFile'],filters:[{name:'Raster image',extensions:['png','jpg','jpeg']}]});check();
    if(chosen.canceled)return{ok:false,canceled:true,binding:{...entry.accepted.binding}};
    if(!Array.isArray(chosen.filePaths)||chosen.filePaths.length!==1)return failure();
    const resource=await resources.readBoundImageResource(chosen.filePaths[0],existing,{fs,checkCurrent:check});check();
    const {id:resourceId,name,...patch}=resource;
    if(resourceId!==id||name!==existing.name||!native.updateImageResource(id,patch).ok)return failure();
    const text=checkText(native.serialize());resources.validateEmbeddedImages(JSON.parse(text));
    check();await validateDrawing(text);check();
    return{ok:true,binding:{...entry.accepted.binding},resource};
   }catch{return failure(!entry.current());}
  },true);
 }catch{return failure();}
}

function registerIPC() {
  ipcMain.handle('linecraft:document-structural-request-export',(event,payload)=>exportBoundStructuralRequest(event,payload));
  ipcMain.handle('linecraft:document-structural-result-import',(event,payload)=>importBoundStructuralResult(event,payload));
  ipcMain.handle('linecraft:document-structural-request-load',(event,payload)=>loadBoundStructuralRequest(event,payload));
  ipcMain.handle('linecraft:document-text-history',(event,payload)=>authorizeFocusedTextHistory(event,payload));
  ipcMain.handle('linecraft:document-text-clipboard',(event,payload)=>boundFocusedText(event,payload));
  ipcMain.handle('linecraft:document-image-resource-choose',chooseBoundImageResource);
  ipcMain.handle('linecraft:document-clipboard-write',(event,payload)=>boundGeometryClipboard(event,payload));
  ipcMain.handle('linecraft:document-clipboard-read',(event,payload)=>boundGeometryClipboard(event,payload,true));
  ipcMain.handle('linecraft:document-plot-pdf',(event,payload)=>outputBoundPDF(event,payload));
  ipcMain.handle('linecraft:document-publish-pdf',(event,payload)=>outputBoundPDF(event,payload,true));
  ipcMain.handle('linecraft:recover-dxf-original',recoverBoundOriginal);
  ipcMain.handle('linecraft:document-save',saveBoundDocument);
  ipcMain.handle('linecraft:document-confirm-discard',confirmBoundDiscard);
  ipcMain.handle('linecraft:document-close',closeBoundDocument);
  ipcMain.handle('linecraft:document-adopt',(event,payload)=>adoptDocument(event,payload));
  ipcMain.handle('linecraft:document-acquire',acquireDocument);
  ipcMain.handle('linecraft:document-resume',resumeDocument);
  if(!app.isPackaged)ipcMain.handle('linecraft:development-recovery',(event,payload)=>{
    if(!trusted(event))return failure('Untrusted recovery request.');
    if(acceptedDocument || documentAdoptionPending || pendingDocumentAcquisition)return documentAuthorityUnavailable();
    try{
    const record=payload&&typeof payload==='object'&&!Array.isArray(payload)&&[Object.prototype,null].includes(Object.getPrototypeOf(payload))&&Reflect.ownKeys(payload).every(key=>typeof key==='string'&&Object.getOwnPropertyDescriptor(payload,key).enumerable&&Object.hasOwn(Object.getOwnPropertyDescriptor(payload,key),'value'));
    if(!record||payload.version!==1)return failure('Invalid recovery request.');
    const keys=Object.keys(payload).sort().join(',');
    if(payload.action==='challenge'&&keys==='action,version')return{ok:true,challenge:recoveryNonce};
    if(payload.action!=='confirm'||keys!=='action,binding,challenge,version'||!recoveryUUID(payload.challenge)||(payload.binding!==null&&!recoveryUUID(payload.binding))||payload.challenge!==recoveryNonce)return failure('Invalid recovery request.');
    if(recoveryConfirmation){if(recoveryConfirmation.binding!==payload.binding)return failure('Conflicting recovery request.');return{ok:true,matched:recoveryConfirmation.matched};}
    const matched=Boolean(drawingPath&&developmentBinding&&payload.binding===developmentBinding);
    recoveryConfirmation={binding:payload.binding,matched};if(matched)recoveryVerified=true;
    return{ok:true,matched};
    }catch{return failure('Invalid recovery request.');}
  });
  ipcMain.handle('linecraft:open-request',(event,payload)=>{
    if(!trusted(event))return failure('Untrusted native open request.');
    if(BOUND_DOCUMENT_BRIDGE || acceptedDocument || documentAdoptionPending || pendingDocumentAcquisition)return documentAuthorityUnavailable();
    try{
      const request=validateOpenRequestPayload(payload);
      if(request.action==='peek')return nativeOpenQueue.peek();
      // Cancel is queue-only and need not wait behind an unrelated file dialog.
      if(request.action==='cancel'){const response=nativeOpenQueue.cancel(request.id);discardAuthorization=null;return response;}
      if(fileOperationBusy)return{ok:false,busy:true,error:'Another file operation is already in progress.'};
      const owner=rendererOwner(event);
      return fileOperation(async()=>{
        try{if(request.action==='prepare')return await nativeOpenQueue.prepare(request.id);
          let acceptedBinding;const reply=await nativeOpenQueue.commit(request.id,async candidate=>{acceptedBinding=await adoptRequestedDrawing(candidate,owner);});
          return{...reply,...developmentReply(acceptedBinding)};}
        catch(error){return{...failure(error),...(error.code==='OPEN_REQUEST_BUSY'?{busy:true}:{})};}
      });
    }catch(error){return{...failure(error),...(error.code==='OPEN_REQUEST_BUSY'?{busy:true}:{})};}
  });
  ipcMain.handle('linecraft:structural-export',(event,payload)=>{
    if(!trusted(event))return failure('Untrusted structural request.');
    return fileOperation(async()=>{const service=await loadStructuralService();return service.exportRequest(payload);});
  });
  ipcMain.handle('linecraft:structural-import',(event,payload)=>{
    if(!trusted(event))return failure('Untrusted structural request.');
    return fileOperation(async()=>{const service=await loadStructuralService();return service.importResult(payload);});
  });
  ipcMain.handle('linecraft:structural-request-load',(event,payload)=>{
    if(!trusted(event))return failure('Untrusted structural request.');
    return fileOperation(async()=>{const service=await loadStructuralService();return service.loadRequest(payload);});
  });
  ipcMain.handle('linecraft:plot-pdf',(event,payload)=>{
    if(!trusted(event))return failure('Untrusted PDF request.');
    return fileOperation(async()=>{const plot=await loadPlotService();return plot.plotPDF(payload);});
  });
  ipcMain.handle('linecraft:publish-pdf',(event,payload)=>{
    if(!trusted(event))return failure('Untrusted PDF request.');
    return fileOperation(async()=>{const plot=await loadPlotService();return plot.publishPDF(payload);});
  });
  ipcMain.handle('linecraft:clipboard-write', (event, data) => {
    if (!trusted(event)) return failure('Untrusted clipboard request.');
    return clipboardOperation(async () => {
      const normalized = await normalizeClipboard(data);
      // Electron 44 commits all representations in one atomic native write.
      await clipboard.write([new ClipboardItem({
        [GEOMETRY_CLIPBOARD_MIME]: normalized.text,
        'text/plain': normalized.text,
      })]);
      const verification = await readGeometryClipboardRepresentation();
      if (!verification?.hasTextRepresentation || verification.text !== normalized.text) throw new Error('Clipboard write could not be verified.');
      return { ok: true };
    }, 'Geometry could not be copied to the clipboard.');
  });

  ipcMain.handle('linecraft:clipboard-read', event => {
    if (!trusted(event)) return failure('Untrusted clipboard request.');
    return clipboardOperation(async () => {
      const representation = await readGeometryClipboardRepresentation();
      if (!representation) return failure('Clipboard does not contain Linecraft geometry.');
      const normalized = await normalizeClipboard(representation.text);
      return { ok: true, data: normalized.data };
    }, 'Clipboard does not contain valid Linecraft geometry.');
  });

  ipcMain.handle('linecraft:text-edit', (event, action) => {
    if (!trusted(event)) return failure('Untrusted text editing request.');
    if (BOUND_DOCUMENT_BRIDGE || acceptedDocument || documentAdoptionPending || pendingDocumentAcquisition) return documentAuthorityUnavailable();
    const method = typeof action === 'string' ? TEXT_EDIT_METHODS.get(action) : null;
    if (!method) return failure('Unknown text editing action.');
    try {mainWindow.webContents[method](); return {ok: true};}
    catch {return failure('Text editing is not available.');}
  });

  ipcMain.handle('linecraft:font-metrics', async (event,payload) => {
    if(!trusted(event))return failure('Untrusted font metric request.');
    try{return await(await fontMetricsService()).getFontMetrics(payload);}catch(error){return failure(error);}
  });
  ipcMain.handle('linecraft:image-resource-choose',(event,payload)=>{
    if(!trusted(event))return failure('Untrusted raster resource request.');
    return fileOperation(async()=>{
      const resources=require('./drawing-resources.cjs'),id=resources.validateChooseImagePayload(payload),beforeAssociation=documentAssociation(),document=JSON.parse(checkText(documentState.text)),existing=document.imageResources?.find(row=>row.id===id);
      if(!existing)throw Error('The selected drawing image resource no longer exists.');
      const chosen=await dialog.showOpenDialog(mainWindow,{title:'Resolve drawing image',properties:['openFile'],filters:[{name:'Raster image',extensions:['png','jpg','jpeg']}]});
      if(chosen.canceled||!chosen.filePaths[0])return canceled();
      const filename=path.resolve(chosen.filePaths[0]),before=await fs.stat(filename);if(!before.isFile()||before.size>resources.LIMITS.imageBytes)throw Error('Choose a PNG/JPEG within the 8 MiB limit.');
      const bytes=await fs.readFile(filename),after=await fs.stat(filename);if(before.size!==after.size||before.mtimeMs!==after.mtimeMs||bytes.length!==before.size)throw Error('The selected raster changed during reading.');
      const info=resources.imageMetadata(bytes),resource={...existing,...info,sourceName:path.basename(filename),sha256:require('node:crypto').createHash('sha256').update(bytes).digest('hex'),dataURL:`data:${info.mimeType};base64,${bytes.toString('base64')}`};
      document.imageResources=document.imageResources.map(row=>row.id===id?resource:row);await validateDrawing(JSON.stringify(document));
      if(!sameDocumentAssociation(beforeAssociation))throw Error('The drawing changed while the raster chooser was open.');
      return{ok:true,resource};
    });
  });

  ipcMain.handle('linecraft:open', event => {
    if (!trusted(event)) return failure('Untrusted file request.');
    const owner=rendererOwner(event);
    return fileOperation(async () => {
      let operation = 'open', stage = 'dialog', extension;
      try {
      const chosen = await dialog.showOpenDialog(mainWindow, {
        title: 'Open drawing', properties: ['openFile'],
        filters: [{ name: 'Supported drawings', extensions: ['linecraft','json','dwg','dxf'] },{name:'Linecraft drawing',extensions:['linecraft','json']},{name:'DWG/DXF drawing',extensions:['dwg','dxf']}],
      });
      if (chosen.canceled || !chosen.filePaths[0]) return canceled();
      const destination = path.resolve(chosen.filePaths[0]);
      extension = path.extname(destination).toLowerCase();
      if(['.dwg','.dxf'].includes(extension)){
        operation = 'import'; stage = 'import';
        const imported=await importExchangeDrawing(destination);
        stage = 'finalize';
        // Import is complete and validated before changing any private association.
        // A source DWG/DXF is never an eligible native Save destination.
        drawingPath=null;importSaveName=`${path.parse(destination).name}.linecraft`;installDevelopmentBinding(null,owner);discardAuthorization=null;
        await persistDevelopmentPath();documentState={dirty:true,name:importSaveName,text:imported.text};updateTitle();
        return {ok:true,text:imported.text,name:importSaveName,imported:true,importInfo:imported.importInfo,...developmentReply(null)};
      }
      stage = 'read';
      const status = await fs.stat(destination);
      stage = 'validation';
      if (!status.isFile()) throw new Error('Select a drawing file.');
      if (status.size > MAX_TEXT_BYTES) throw new Error('Drawing exceeds the 25 MiB size limit.');
      stage = 'read';
      const text = await fs.readFile(destination, 'utf8');
      stage = 'validation';
      await validateDrawing(text);
      stage = 'finalize';
      drawingPath = destination;
      importSaveName = null;
      const acceptedBinding=app.isPackaged?null:randomUUID();installDevelopmentBinding(acceptedBinding,owner);
      discardAuthorization = null;
      await persistDevelopmentPath();
      documentState = { dirty: false, name: path.basename(destination), text };
      updateTitle();
      return { ok: true, text, name: path.basename(destination),...developmentReply(acceptedBinding) };
      } catch (error) { return fileFailure(error, operation, stage, extension); }
    });
  });

  ipcMain.handle('linecraft:save', (event, text, saveAs = false) => {
    if (!trusted(event)) return failure('Untrusted file request.');
    const owner=rendererOwner(event),entryPath=drawingPath,entryBinding=developmentBinding;
    const requireChooser=!app.isPackaged&&!recoveryVerified;
    return fileOperation(async () => {
      let stage = 'request';
      try {
      if (typeof saveAs !== 'boolean') throw new Error('Save As must be true or false.');
      stage = 'validation';
      await validateDrawing(text);
      let destination = requireChooser?null:entryPath;
      if (!destination || saveAs) {
        stage = 'dialog';
        const chosen = await dialog.showSaveDialog(mainWindow, {
          title: saveAs ? 'Save Linecraft drawing as' : 'Save Linecraft drawing',
          defaultPath: drawingPath ?? importSaveName ?? 'Untitled.linecraft',
          filters: [{ name: 'Linecraft drawing', extensions: ['linecraft'] }],
        });
        if (chosen.canceled || !chosen.filePath) return canceled();
        destination = withExtension(chosen.filePath, 'linecraft');
      }
      stage = 'write';
      const writtenPath = await atomicWrite(destination, text);
      stage = 'finalize';
      drawingPath = writtenPath;
      importSaveName = null;
      const acceptedBinding=app.isPackaged?null:(saveAs||requireChooser||!entryPath?randomUUID():entryBinding);
      if(saveAs||requireChooser||!entryPath)installDevelopmentBinding(acceptedBinding,owner);
      discardAuthorization = null;
      await persistDevelopmentPath();
      documentState = { dirty: false, name: path.basename(writtenPath), text };
      updateTitle();
      return { ok: true, name: path.basename(writtenPath),...developmentReply(acceptedBinding) };
      } catch (error) { return fileFailure(error, 'save', stage); }
    });
  });

  ipcMain.handle('linecraft:export-dxf', (event, text,assetPayload) => {
    if (!trusted(event)) return failure('Untrusted file request.');
    const declaresCustody=()=>{try{const current=JSON.parse(documentState.text);return current&&typeof current==='object'&&(Object.hasOwn(current,'dxfCustody')||(Object.hasOwn(current,'format')&&current.format==='Linecraft/3'));}catch{return false;}};
    const readOnly=()=>({ok:false,code:'DXF_CUSTODY_READ_ONLY',error:'This drawing preserves original DXF source in read-only mode.'});
    if(declaresCustody())return readOnly();
    return fileOperation(async () => {
      if(declaresCustody())return readOnly();
      checkText(text);
      const resources=require('./drawing-resources.cjs'),assets=resources.validateDXFImageAssets(assetPayload,Buffer.byteLength(text,'utf8'));
      const defaultPath = drawingPath ? path.join(path.dirname(drawingPath), `${path.parse(drawingPath).name}.dxf`) : 'Untitled.dxf';
      const chosen = await dialog.showSaveDialog(mainWindow, {
        title: 'Export DXF', defaultPath, filters: [{ name: 'DXF drawing', extensions: ['dxf'] }],
      });
      if (chosen.canceled || !chosen.filePath) return canceled();
      if(declaresCustody())return readOnly();
      const destination=withExtension(chosen.filePath,'dxf'),sidecars=assets.length?await resources.writeDXFImageAssets(path.dirname(destination),assets):{files:[],createdPaths:[]};
      if(declaresCustody()){await resources.rollbackDXFImageAssets(sidecars);return readOnly();}
      let writtenPath;try{writtenPath=await atomicWrite(destination,text);}catch(error){await resources.rollbackDXFImageAssets(sidecars);throw error;}
      return { ok: true, name: path.basename(writtenPath),...(assets.length?{imageAssets:sidecars.files}:{} ) };
    });
  });

  ipcMain.handle('linecraft:confirm-discard', async (event, name) => {
    if (!trusted(event)) return 'cancel';
    if (BOUND_DOCUMENT_BRIDGE || acceptedDocument || documentAdoptionPending || pendingDocumentAcquisition) return 'cancel';
    const before=documentAssociation();discardAuthorization=null;
    try {
      const choice = await dialog.showMessageBox(mainWindow, {
        type: 'question', title: 'Unsaved drawing',
        message: `Save changes to ${safeName(name)}?`,
        detail: 'Your drawing has unsaved changes.',
        buttons: ['Save', 'Discard', 'Cancel'], defaultId: 0, cancelId: 2, noLink: true,
      });
      const decision=['save', 'discard', 'cancel'][choice.response] ?? 'cancel';
      if(BOUND_DOCUMENT_BRIDGE || acceptedDocument || documentAdoptionPending || pendingDocumentAcquisition)return 'cancel';
      if(decision==='discard'&&sameDocumentAssociation(before))discardAuthorization=before;
      return decision;
    } catch { return 'cancel'; }
  });

  ipcMain.handle('linecraft:reset-path', event => {
    if (!trusted(event)) return failure('Untrusted document request.');
    return fileOperation(async()=>{
      drawingPath = null; importSaveName=null;installDevelopmentBinding(null,rendererOwner(event));discardAuthorization=null;documentState = { dirty: false, name: 'Untitled drawing', text: '' }; updateTitle();
      await persistDevelopmentPath();return { ok: true,...developmentReply(null) };
    });
  });

  ipcMain.on('linecraft:document-state', (event, value) => {
    if (!trusted(event)) return;
    if (BOUND_DOCUMENT_BRIDGE && !acceptedDocument) return;
    try {
      const keys=acceptedDocument?['dirty','name','text','binding']:['dirty','name','text',...['developmentRecovery','developmentBinding'].filter(key=>Object.prototype.hasOwnProperty.call(value||{},key))];
      // Legacy ordinary metadata stays compatible, but cannot introduce custody
      // or replace any accepted native text. Authority never comes from metadata.
      if (!exactDocumentRecord(value,keys) || typeof value.dirty!=='boolean' || typeof value.name!=='string' || typeof value.text!=='string') return;
      checkText(value.text);
      if (acceptedDocument) {
        if (!currentRenderer(acceptedDocument.owner) || !validDocumentBinding(value.binding) ||
            !sameDocumentBinding(acceptedDocument.binding,value.binding) || value.text!==acceptedDocument.text) return;
      } else if (declaresNativeCustody(value.text) || declaresNativeCustody(documentState.text)) return;
      documentState = { dirty: value.dirty, name: safeName(value.name), text: value.text };
      if(discardAuthorization&&!discardAuthorized())discardAuthorization=null;
      updateTitle();
    } catch {}
  });

  ipcMain.on('linecraft:allow-close', event => {
    if (!trusted(event)) return;
    if (BOUND_DOCUMENT_BRIDGE || acceptedDocument || documentAdoptionPending || pendingDocumentAcquisition) return;
    allowWindowClose = true;
    mainWindow.close();
  });
}

function configureSecurity() {
  const contentsSession = session.defaultSession;
  contentsSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  contentsSession.setPermissionCheckHandler(() => false);
  contentsSession.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
    let allowed = false;
    try {
      const url = new URL(details.url);
      if (url.protocol === 'file:') {
        const resource = path.resolve(fileURLToPath(url));
        const relative = path.relative(APP_ROOT, resource);
        allowed = relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
      } else allowed = url.protocol === 'data:' || url.protocol === 'blob:';
    } catch {}
    callback({ cancel: !allowed });
  });
  contentsSession.webRequest.onHeadersReceived((details, callback) => {
    const headers = { ...details.responseHeaders };
    for (const name of Object.keys(headers)) if (name.toLowerCase() === 'content-security-policy') delete headers[name];
    headers['Content-Security-Policy'] = [CSP];
    callback({ responseHeaders: headers });
  });
}

async function showAbout() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  await dialog.showMessageBox(mainWindow, {
    type: 'info', title: 'About Linecraft CAD', message: 'Linecraft CAD',
    detail: `Version ${app.getVersion()}\n\nIndependent 2D drafting and polygonal 3D modeling.\nOriginal application code and interface artwork.\nDWG input uses the separately distributed GNU LibreDWG converter.\n\nDrawings are stored locally.`,
    buttons: ['OK'], noLink: true,
  });
}

function installMenu() {
  const action = (label, command, accelerator) => ({ label, accelerator, click: () => sendAction(command) });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: '&File', submenu: [
      action('&New drawing', 'new', 'CmdOrCtrl+N'), action('&Open…', 'open', 'CmdOrCtrl+O'),
      { type: 'separator' }, action('&Save', 'save', 'CmdOrCtrl+S'), action('Save &As…', 'save-as', 'CmdOrCtrl+Shift+S'),
      action('&Export DXF…', 'export-dxf'), action('&Plot to PDF…','plot','CmdOrCtrl+P'),
      ...(BOUND_DOCUMENT_BRIDGE ? [action('Recover original &DXF…', 'recover-dxf-original')] : []),
      action('P&ublish combined PDF…','publish'), { type: 'separator' }, action('E&xit', 'close', 'Alt+F4'),
    ] },
    { label: '&Edit', submenu: [
      action('&Undo', 'undo', 'CmdOrCtrl+Z'), action('&Redo', 'redo', 'CmdOrCtrl+Y'),
      { label: 'Redo (alternate)', visible: false, accelerator: 'CmdOrCtrl+Shift+Z', acceleratorWorksWhenHidden: true, click: () => sendAction('redo') },
      { type: 'separator' },
      // Context is resolved in the renderer. No menu accelerators duplicate DOM C/X/V.
      action('&Cut\tCtrl+X', 'cut'), action('&Copy\tCtrl+C', 'copy'), action('&Paste\tCtrl+V', 'paste'),
      action('Copy with &base point\tCtrl+Shift+C', 'copy-base'), { role: 'selectAll' },
    ] },
    { label: '&View', submenu: [action('&Fit drawing', 'fit', 'CmdOrCtrl+0'), { type: 'separator' }, { role: 'togglefullscreen' }] },
    { label: '&Help', submenu: [{ label: '&About Linecraft CAD', click: () => { void showAbout(); } }] },
  ]));
}

function createWindow() {
  allowWindowClose = false;
  mainWindow = new BrowserWindow({
    width: 1380, height: 880, minWidth: 950, minHeight: 620, show: false,paintWhenInitiallyHidden:true,
    title: 'Linecraft CAD', backgroundColor: '#111b22', icon: path.join(__dirname, 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false,
      sandbox: true, webSecurity: true, allowRunningInsecureContent: false, devTools: !app.isPackaged,
      additionalArguments: app.isPackaged ? [] : ['--linecraft-development', ...(BOUND_DOCUMENT_BRIDGE ? ['--linecraft-bound-documents'] : [])],
      backgroundThrottling: !HIDDEN_TEST,
      focusOnNavigation: !HIDDEN_TEST,
      // Hidden regression windows still produce current compositor frames.
      // Normal desktop launches retain the standard visible-window renderer.
      offscreen: HIDDEN_TEST,
    },
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('did-start-navigation',(details)=>{if(details.isMainFrame&&!details.isSameDocument)beginRendererLoad();});
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || (!input.control && !input.meta) || input.alt) return;
    const key = String(input.key).toLowerCase();
    const action = key === 'n' ? 'new' : key === 'o' ? 'open' : key === 's' ? (input.shift ? 'save-as' : 'save')
      : key === 'z' ? (input.shift ? 'redo' : 'undo') : key === 'y' ? 'redo' : key === 'p' ? 'plot' : key === '0' ? 'fit' : null;
    if (!action) return;
    // Consume both DOM and menu delivery, then route one explicit application action.
    event.preventDefault();
    if (!input.isAutoRepeat) sendAction(action);
  });
  mainWindow.webContents.on('will-navigate', (event, destination) => {
    const next = typeof destination === 'string' ? destination : destination?.url ?? event.url ?? '';
    if (!app.isPackaged && next.split('#')[0] === INDEX_URL) return;
    event.preventDefault();
  });
  mainWindow.webContents.on('will-attach-webview', event => event.preventDefault());
  mainWindow.webContents.on('devtools-opened', () => { if (app.isPackaged) mainWindow.webContents.closeDevTools(); });
  mainWindow.once('ready-to-show', () => { if(!HIDDEN_TEST)mainWindow?.show(); updateTitle(); });
  mainWindow.on('close', event => {
    if (allowWindowClose) return;
    event.preventDefault();
    // Every attempt is forwarded; a canceled save must not disable a later close attempt.
    sendAction('close');
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.loadFile(INDEX_PATH).catch(error => {
    dialog.showErrorBox('Linecraft could not start', error.message);
    allowWindowClose = true;
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  });
}

// Electron locks are scoped to the selected userData directory. The explicit
// test profile is selected above, so it never forwards to a normal-profile app.
// Legacy Node-only Electron mocks omit this API; a real Electron runtime cannot
// bypass the production lock through that compatibility branch or a user flag.
let primaryInstance=true;
if(typeof app.requestSingleInstanceLock==='function'){
  const profile=path.resolve(app.getPath('userData'));
  const launch=parseNativeLaunchArguments(process.argv,{packaged:app.isPackaged,entry:__filename,cwd:process.cwd()});
  primaryInstance=app.requestSingleInstanceLock({format:'LinecraftNativeLaunch/1',profile,requests:launch.requests});
  if(primaryInstance){
    nativeOpenQueue.enqueueRequests(launch.requests);
    app.on('second-instance',(_event,argv,cwd,additionalData)=>{
      try{
        let requests;
        if(additionalData&&typeof additionalData==='object'&&!Array.isArray(additionalData)&&additionalData.format==='LinecraftNativeLaunch/1'){
          if(Object.keys(additionalData).some(key=>!['format','profile','requests'].includes(key))||typeof additionalData.profile!=='string'||path.resolve(additionalData.profile).toLowerCase()!==profile.toLowerCase())throw Error('A drawing request from a different application profile was rejected.');
          requests=additionalData.requests;
        }else requests=parseNativeLaunchArguments(argv,{packaged:app.isPackaged,entry:__filename,cwd}).requests;
        nativeOpenQueue.enqueueRequests(requests);
      }catch{nativeOpenQueue.enqueueRequests([{kind:'error',name:'Open drawing',error:'The external drawing open request was invalid or belonged to another profile.'}]);}
      if(!HIDDEN_TEST&&mainWindow&&!mainWindow.isDestroyed()){if(mainWindow.isMinimized())mainWindow.restore();if(!mainWindow.isVisible())mainWindow.show();mainWindow.focus();}
    });
    app.on('open-file',(event,filename)=>{
      event.preventDefault();try{const destination=nativeDrawingPath(filename,process.cwd());nativeOpenQueue.enqueueRequests([{kind:'file',path:destination}]);}catch(error){nativeOpenQueue.enqueueRequests([nativeOpenErrorRequest(error)]);}
    });
  }else app.quit();
}else if(process.versions.electron)throw Error('Electron single-instance support is required.');

if(primaryInstance)app.whenReady().then(async () => {
  await restoreDevelopmentPath(); configureSecurity(); registerIPC(); installMenu(); createWindow();
  // Scripting is opt-in. An ordinary launch never creates a control endpoint.
  const controlArgument=process.argv.find(argument=>argument.startsWith('--linecraft-control-file='));
  if(controlArgument){
    const {startScriptControl,createWindowDispatcher}=require('./script-control.cjs');
    try{
      const service=await startScriptControl({connectionFile:controlArgument.slice('--linecraft-control-file='.length),dispatch:createWindowDispatcher(()=>mainWindow)});
      console.log(`[Linecraft] Local scripting enabled: ${service.connectionFile}`);
      // close removes its owned descriptor synchronously before Electron can exit.
      app.once('will-quit',()=>{void service.close();});
    }catch(error){console.error(`[Linecraft] Local scripting unavailable: ${error.message}`);}
  }
  if (!app.isPackaged && !process.argv.includes('--linecraft-no-watch')) {
    const watcher = require('./dev-watch.cjs').watchDevelopment(APP_ROOT, () => mainWindow);
    app.once('will-quit', () => watcher.close());
  }
});
app.on('window-all-closed', () => app.quit());
