'use strict';
// Original main-only vector PDF adapter. Renderer input is drawing JSON/options,
// never executable markup, filesystem destinations, or printer instructions.
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const MAX_DRAWING=25*1024*1024,MAX_BATCH=100*1024*1024,MAX_HTML=50*1024*1024,MAX_PDF=50*1024*1024,PRINT_TIMEOUT=30000;
const CSP="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'none'; connect-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
function payloadShape(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!keys.includes(key)))throw Error('Invalid PDF request.');}
function drawingText(text){if(typeof text!=='string'||Buffer.byteLength(text,'utf8')>MAX_DRAWING)throw Error('PDF input must be a drawing within the 25 MiB size limit.');return text;}
function checkGuard(guard){if(guard){if(typeof guard.check!=='function'||typeof guard.beforeRename!=='function'||typeof guard.written!=='function')throw Error('Invalid PDF operation guard.');guard.check();}}
async function readDrawing(filename,guard=null){
  checkGuard(guard);const handle=await fs.open(filename,'r');
  try{
    checkGuard(guard);const status=await handle.stat();checkGuard(guard);
    if(!status.isFile()||status.size>MAX_DRAWING)throw Error('Publish input must be a drawing file within the 25 MiB size limit.');
    const chunks=[];let total=0,position=0;
    while(true){checkGuard(guard);const buffer=Buffer.allocUnsafe(Math.min(65536,MAX_DRAWING-total+1)),{bytesRead}=await handle.read(buffer,0,buffer.length,position);checkGuard(guard);if(!bytesRead)break;total+=bytesRead;if(total>MAX_DRAWING)throw Error('Publish drawing grew beyond its size limit.');chunks.push(buffer.subarray(0,bytesRead));position+=bytesRead;}
    const after=await handle.stat();checkGuard(guard);
    if(!after.isFile()||total!==status.size||['dev','ino','size','mtimeMs','ctimeMs'].some(key=>status[key]!==after[key]))throw Error('Publish drawing changed while it was being read.');
    return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,total));
  }finally{await handle.close();}
}
function pdfPath(filename){if(typeof filename!=='string'||!path.isAbsolute(filename)||/[\x00-\x1f\x7f]/.test(filename)||filename.replace(/^[a-z]:/i,'').includes(':')||/^[\\/]{2}[?.][\\/]/.test(filename))throw Error('Choose an absolute PDF destination.');return path.extname(filename).toLowerCase()==='.pdf'?path.resolve(filename):`${path.resolve(filename)}.pdf`;}

function createPlotService({BrowserWindow,dialog,getMainWindow,getTitle,buildPlotHTML,normalizePlotOptions,fontCalibration,atomicWrite,validateDrawing,readSource=readDrawing,timeoutMs=PRINT_TIMEOUT}){
  async function prepare(sources,options,guard=null){
    checkGuard(guard);
    const normalized=normalizePlotOptions(options);if(!Array.isArray(sources)||sources.length<1||sources.length>20)throw Error('PDF output requires 1 through 20 drawings.');let total=0;
    for(const source of sources){drawingText(source.text);total+=Buffer.byteLength(source.text,'utf8');if(total>MAX_BATCH)throw Error('Publish batch exceeds the 100 MiB input limit.');checkGuard(guard);await validateDrawing(source.text);checkGuard(guard);}
    checkGuard(guard);const prepared=await buildPlotHTML(sources,normalized);checkGuard(guard);if(!prepared||typeof prepared.html!=='string'||Buffer.byteLength(prepared.html,'utf8')>MAX_HTML)throw Error('Vector PDF markup exceeds its size limit.');
    const expectedPages=normalized.space==='layouts'?normalized.layoutIds.length:sources.length;
    if(!prepared.report||prepared.report.pages!==expectedPages)throw Error('Vector PDF sheet count is invalid.');
    if(normalized.space==='layouts'&&(!Array.isArray(prepared.report.sheets)||prepared.report.sheets.length!==expectedPages||prepared.report.sheets.some((sheet,index)=>sheet.layoutId!==normalized.layoutIds[index]||sheet.space!=='layout'||sheet.sourceIndex!==0)))throw Error('Vector PDF layout order or source binding is invalid.');
    return prepared;
  }
  async function renderPDF(prepared,guard=null){
    checkGuard(guard);
    // Keep the bounded markup in memory. Encoding a whole supported sheet in a
    // data URL crosses Chromium's URL-length limit well before our HTML limit.
    // This handler belongs only to this one nonpersistent renderer session.
    const html=prepared.html.replace(/<head(?:\s[^>]*)?>/i,match=>`${match}<meta http-equiv="Content-Security-Policy" content="${CSP}">`),scheme='linecraft-plot',url=`${scheme}://${randomUUID()}/document`;
    let window,timer,protocol,registered=false,finished=false;
    try{
      window=new BrowserWindow({show:false,paintWhenInitiallyHidden:true,width:800,height:600,skipTaskbar:true,focusable:false,webPreferences:{partition:`linecraft-plot-${randomUUID()}`,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,devTools:false,backgroundThrottling:false,focusOnNavigation:false}});
      const contents=window.webContents,session=contents.session;
      if(!session?.webRequest)throw Error('The isolated PDF renderer session is unavailable.');
      protocol=session.protocol;if(typeof protocol?.handle!=='function'||typeof protocol?.unhandle!=='function')throw Error('The isolated PDF document transport is unavailable.');
      session.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));session.setPermissionCheckHandler(()=>false);
      session.webRequest.onBeforeRequest({urls:['<all_urls>']},(details,callback)=>callback({cancel:details.url!==url||details.method!=='GET'}));
      contents.setWindowOpenHandler(()=>({action:'deny'}));for(const event of ['will-navigate','will-frame-navigate','will-attach-webview'])contents.on(event,event=>event.preventDefault());
      const headers={'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':CSP,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
      protocol.handle(scheme,request=>request.url===url&&request.method==='GET'&&!finished?new Response(html,{headers}):new Response(null,{status:403,headers}));registered=true;
      const active=()=>{checkGuard(guard);if(finished||window.isDestroyed())throw Error('PDF rendering was canceled.');};
      const timeout=new Promise((_resolve,reject)=>{timer=setTimeout(()=>reject(Error('PDF generation exceeded its time limit.')),timeoutMs);});
      const render=async()=>{active();await window.loadURL(url);active();if(typeof fontCalibration!=='string'||fontCalibration.length>32768)throw Error('Fixed PDF font calibration is unavailable.');await contents.executeJavaScript(fontCalibration);active();const bytes=await contents.printToPDF(prepared.pdfOptions);active();if(!Buffer.isBuffer(bytes)||bytes.length<8||bytes.length>MAX_PDF||bytes.subarray(0,5).toString('ascii')!=='%PDF-')throw Error('The PDF renderer returned invalid or oversized output.');return bytes;};
      return await Promise.race([render(),timeout]);
    }finally{finished=true;clearTimeout(timer);try{if(window&&!window.isDestroyed())window.destroy();}finally{if(registered)protocol.unhandle(scheme);}}
  }
  async function savePrepared(prepared,defaultName,guard=null){
    checkGuard(guard);
    const chosen=await dialog.showSaveDialog(getMainWindow(),{title:prepared.report.pages>1?'Publish combined PDF':'Plot drawing to PDF',defaultPath:defaultName,filters:[{name:'PDF document',extensions:['pdf']}]});
    checkGuard(guard);if(chosen.canceled||!chosen.filePath)return{ok:false,canceled:true};const destination=pdfPath(chosen.filePath),bytes=await renderPDF(prepared,guard);checkGuard(guard);
    await atomicWrite(destination,bytes,guard?()=>{checkGuard(guard);guard.beforeRename();}:null);if(guard)guard.written();checkGuard(guard);
    return{ok:true,name:path.basename(destination),pages:prepared.report.pages,report:prepared.report,warnings:prepared.report.warnings??[]};
  }
  async function plotPDF(payload,guard=null){checkGuard(guard);payloadShape(payload,['text','options']);const title=String((guard?guard.title:getTitle())||'Untitled drawing').replace(/[\x00-\x1f\x7f]/g,'').slice(0,255),prepared=await prepare([{title,text:payload.text}],payload.options,guard);return savePrepared(prepared,`${path.parse(title).name||'Untitled'}.pdf`,guard);}
  async function publishPDF(payload,guard=null){
    checkGuard(guard);
    payloadShape(payload,['options']);const options=normalizePlotOptions(payload.options);if(options.space==='layouts')throw Error('Publish ordered layouts from one current drawing; saved-drawing publishing does not accept a layout-ID list.');const chosen=await dialog.showOpenDialog(getMainWindow(),{title:'Choose drawings to publish',properties:['openFile','multiSelections'],filters:[{name:'Linecraft drawings',extensions:['linecraft','json']}]});
    checkGuard(guard);if(chosen.canceled||!chosen.filePaths?.length)return{ok:false,canceled:true};if(chosen.filePaths.length>20)throw Error('Publish accepts at most 20 drawings.');
    const sources=[];let total=0;
    for(const filename of chosen.filePaths){if(typeof filename!=='string'||!path.isAbsolute(filename)||!['.linecraft','.json'].includes(path.extname(filename).toLowerCase()))throw Error('Publish requires native Linecraft drawing files.');checkGuard(guard);const text=await readSource(filename,guard);checkGuard(guard);drawingText(text);total+=Buffer.byteLength(text,'utf8');if(total>MAX_BATCH)throw Error('Publish batch exceeds the 100 MiB input limit.');sources.push({title:path.basename(filename),text});}
    const prepared=await prepare(sources,options,guard);return savePrepared(prepared,'Published drawings.pdf',guard);
  }
  return Object.freeze({plotPDF,publishPDF});
}
module.exports={createPlotService};
