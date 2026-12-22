import {aciColor,parseDXF,parseDXFForImport} from './dxf-source.mjs';
/* Original bounded ASCII DXF importer. DWG decoding is performed separately by GNU LibreDWG. */
import {createEditor as defaultCreateEditor,textLayout,triangulatePolygon,canonicalFontFamily,modelUnitMillimeters,horizontalPolylineElevation,normalizeDXFLinetypeDefinition,DXF_STOCK_LINETYPE_PATTERNS,validateDXFNativeEnvelope,dimensionTextGuideOnLine,validLayerName,LINETYPES,DXF_LINEWEIGHTS_HUNDREDTHS,MAX_BLOCK_DEFINITIONS,MAX_BLOCK_MEMBERS,MAX_TOTAL_BLOCK_MEMBERS,expandedInsertEntities,normalizeCamera3D} from './core.mjs';
import {validateEllipse,validateSpline} from './advanced-geometry.mjs';
import {parseDXFRichText,prepareDXFPercentControls,scaleRichTextSource} from './rich-text.mjs';
import {normalizePaperViewport,normalizeViewportBoundary,viewportFrameFromPoints} from './paper-space.mjs';
import {objectCoordinateAxes,polylineInObjectPlane} from './drawing-plane.mjs';

const MAX_BYTES=50*1024*1024,MAX_RECORDS=1000000,MAX_ENTITIES=100000,MAX_WORK_UNITS=1000000;
const BLOCK_GEOMETRY_FIELDS = [5, 6, 8, 10, 20, 30, 39, 48, 60, 62, 210, 220, 230, 330, 370, 420, 'AcDbEntity'];
const BLOCK_LINE_FIELDS = new Set([...BLOCK_GEOMETRY_FIELDS, 11, 21, 31, 'AcDbLine']);
const BLOCK_CIRCLE_FIELDS = new Set([...BLOCK_GEOMETRY_FIELDS, 40, 'AcDbCircle']);
const BLOCK_ARC_FIELDS = new Set([...BLOCK_CIRCLE_FIELDS, 50, 51, 'AcDbArc']);
const BLOCK_POLYLINE_FIELDS = new Set([
  ...BLOCK_GEOMETRY_FIELDS.filter(code => code !== 30), 38, 40, 41, 42, 43, 70, 90, 'AcDbPolyline',
]);
const POLYLINE_VERTEX_FIELDS = new Set([10, 20, 40, 41, 42]);
const fatalImportErrors=new WeakSet();
function importControlError(code,message,name='Error'){const error=new Error(message);error.code=code;error.name=name;fatalImportErrors.add(error);return error;}
const NON_RECTANGULAR_VIEWPORT_CLIP=65536;
const first=(record,code,fallback)=>record.groups.find(pair=>pair[0]===code)?.[1]??fallback;
const values=(record,code)=>record.groups.filter(pair=>pair[0]===code).map(pair=>pair[1]);
const handleKey=value=>value?.trim().toUpperCase();
const num=(record,code,fallback)=>{const raw=first(record,code,fallback);if(raw===undefined||String(raw).trim()===''||!Number.isFinite(Number(raw)))throw Error(`Invalid ${record.type} coordinate/value ${code}.`);return Number(raw);};
const xyz=(record,code=10)=>({x:num(record,code),y:num(record,code+10),z:num(record,code+20,0)});
const eq=(a,b)=>a.x===b.x&&a.y===b.y&&a.z===b.z;
const add=(a,b)=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z});
const mul=(a,s)=>({x:a.x*s,y:a.y*s,z:a.z*s});
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
const unit=(a,message='Invalid extrusion normal.')=>{const n=Math.hypot(a.x,a.y,a.z);if(!Number.isFinite(n)||!n)throw Error(message);return mul(a,1/n);};
const xy=a=>{if(a.z!==0)throw Error('Non-XY annotation.');return{x:a.x,y:a.y};};
const angle=a=>a*180/Math.PI;
const radians=a=>a*Math.PI/180;
const identity=p=>({...p});

function uniqueBlockFields(record, allowed, repeated) {
  const seen = new Set();
  for (const [code, value] of record.groups) {
    const field = code === 100 ? value.trim() : code;
    if (!allowed.has(field) || (seen.has(field) && !repeated?.has(field))) return null;
    seen.add(field);
  }
  return seen;
}

function ownedPlanarLine(record, local, layer) {
  const seen = uniqueBlockFields(record, BLOCK_LINE_FIELDS);
  if (!seen) return null;
  const linetype = first(record, 6, 'BYLAYER').trim().toLowerCase();
  const weight = num(record, 370, -1);
  const aci = num(record, 62, 256);
  const rgb = seen.has(420) ? num(record, 420) : undefined;
  const byBlock = aci === 0 && rgb === undefined;
  const layerZero = layer === '0';
  const byBlockLinetype = linetype === 'byblock';
  const byLayerWeight = layerZero && weight === -1;
  const byBlockWeight = weight === -2;
  if (num(record, 39, 0) !== 0 || num(record, 48, 1) !== 1 || num(record, 60, 0) !== 0 ||
      (linetype !== 'bylayer' && !byBlockLinetype && !LINETYPES.includes(linetype)) ||
      (weight !== -1 && !byBlockWeight && !DXF_LINEWEIGHTS_HUNDREDTHS.includes(weight)) ||
      (aci !== 256 && aci !== 7 && !byBlock) ||
      (rgb !== undefined && (!Number.isInteger(rgb) || rgb < 0 || rgb > 0xffffff))) return null;
  const start = local(xyz(record));
  const end = local(xyz(record, 11));
  if (start.z !== 0 || end.z !== 0 || eq(start, end)) return null;
  const byLayer = layerZero && aci === 256 && rgb === undefined;
  const colorSource = byBlock ? 'byblock' : byLayer ? 'bylayer' : undefined;
  const lineweightSource = byLayerWeight ? 'bylayer' : !layerZero && byBlockWeight ? 'byblock' : undefined;
  return {type: 'LINE', start: xy(start), end: xy(end),
    ...(colorSource ? {colorSource} : {}),
    ...(lineweightSource ? {lineweightSource} : {}),
    ...(byBlockLinetype ? {linetypeSource: 'byblock'} : {})};
}

function ownedPlanarCurve(record, local, layer) {
  const arc = record.type === 'ARC';
  const seen = uniqueBlockFields(record, arc ? BLOCK_ARC_FIELDS : BLOCK_CIRCLE_FIELDS);
  if (!seen) return null;
  const layerZero = layer === '0';
  const linetype = first(record, 6, 'BYLAYER').trim().toLowerCase();
  const byBlockLinetype = linetype === 'byblock';
  const weight = num(record, 370, -1);
  const byBlockWeight = weight === -2;
  const inheritedWeight = weight === -1 || byBlockWeight;
  const aci = num(record, 62, 256);
  const rgb = seen.has(420) ? num(record, 420) : undefined;
  const byBlockColor = aci === 0 && rgb === undefined;
  const supportedColor = aci === 256 || byBlockColor || (aci === 7 && (!layerZero || rgb === undefined));
  if (num(record, 39, 0) !== 0 || num(record, 48, 1) !== 1 || num(record, 60, 0) !== 0 ||
      (linetype !== 'bylayer' && !byBlockLinetype && !LINETYPES.includes(linetype)) ||
      (!inheritedWeight && !DXF_LINEWEIGHTS_HUNDREDTHS.includes(weight)) || !supportedColor ||
      (rgb !== undefined && (!Number.isInteger(rgb) || rgb < 0 || rgb > 0xffffff))) return null;
  const center = local(xyz(record));
  const radius = num(record, 40);
  if (center.z !== 0 || radius <= 0) return null;
  const colorSource = layerZero && aci === 256 && rgb === undefined ? 'bylayer' : !layerZero && byBlockColor ? 'byblock' : undefined;
  const lineweightSource = layerZero && weight === -1 ? 'bylayer' : !layerZero && byBlockWeight ? 'byblock' : undefined;
  const common = {center: xy(center), radius,
    ...(colorSource ? {colorSource} : {}),
    ...(lineweightSource ? {lineweightSource} : {}),
    ...(byBlockLinetype ? {linetypeSource: 'byblock'} : {})};
  if (arc) {
    const start = num(record, 50) % 360;
    const delta = (num(record, 51) % 360 - start) % 360;
    const sweepAngle = delta < 0 ? delta + 360 : delta;
    if (sweepAngle <= 0 || sweepAngle >= 360) return null;
    const startAngle = start < 0 ? (start + 360) % 360 : start;
    return {type: 'ARC', ...common, startAngle, sweepAngle};
  }
  return {type: 'CIRCLE', ...common};
}

function ownedPlanarPolyline(record, local, layer) {
  const seen = uniqueBlockFields(record, BLOCK_POLYLINE_FIELDS, POLYLINE_VERTEX_FIELDS);
  if (!seen) return null;
  const flags = num(record, 70, 0);
  if ((flags !== 0 && flags !== 1) || num(record, 38, 0) !== 0 || num(record, 43, 0) !== 0 ||
      num(record, 39, 0) !== 0 || num(record, 48, 1) !== 1 || num(record, 60, 0) !== 0) return null;
  const linetype = first(record, 6, 'BYLAYER').trim().toLowerCase();
  const byBlockLinetype = linetype === 'byblock';
  const weight = num(record, 370, -1);
  const aci = num(record, 62, 256);
  const rgb = seen.has(420) ? num(record, 420) : undefined;
  const layerZero = layer === '0';
  const byBlockPaint = aci === 0 && rgb === undefined;
  const supportedPaint = aci === 256 || byBlockPaint || (aci === 7 && (!layerZero || rgb === undefined));
  const supportedLinetype = linetype === 'bylayer' || byBlockLinetype || LINETYPES.includes(linetype);
  if (!supportedPaint || !supportedLinetype ||
      (weight !== -1 && weight !== -2 && !DXF_LINEWEIGHTS_HUNDREDTHS.includes(weight)) ||
      (rgb !== undefined && (!Number.isInteger(rgb) || rgb < 0 || rgb > 0xffffff))) return null;

  const vertices = [], bulges = [];
  let x;
  let lastVertexField = 0;
  for (const [code, raw] of record.groups) {
    if (!POLYLINE_VERTEX_FIELDS.has(code)) continue;
    const value = Number(raw);
    if (!raw.trim() || !Number.isFinite(value)) return null;
    if (code === 10) {
      if (x !== undefined) return null;
      x = value;
    } else if (code === 20) {
      if (x === undefined) return null;
      const vertex = local({x, y: value, z: 0});
      if (!Number.isFinite(vertex.x) || !Number.isFinite(vertex.y)) return null;
      vertices.push(vertex);
      bulges.push(0);
      x = undefined;
    } else if (lastVertexField < 20 || code <= lastVertexField || (value !== 0 && code !== 42)) return null;
    else if (code === 42) bulges[bulges.length - 1] = value;
    lastVertexField = code;
  }
  const count = vertices.length;
  const closed = flags === 1;
  if (x !== undefined || count < (closed ? 3 : 2) || count !== num(record, 90) ||
      compact(vertices, closed).length !== count) return null;
  const colorSource = layerZero && aci === 256 && rgb === undefined ? 'bylayer' : !layerZero && byBlockPaint ? 'byblock' : undefined;
  const lineweightSource = layerZero && weight === -1 ? 'bylayer' : !layerZero && weight === -2 ? 'byblock' : undefined;
  if (!closed) bulges[count - 1] = 0;
  // Arc segments must give a finite circle; anything else keeps the block exploded.
  for (let index = 0; index < count; index++) {
    const bulge = bulges[index]; if (!bulge) continue;
    const a = vertices[index], b = vertices[(index + 1) % count], radius = Math.hypot(b.x - a.x, b.y - a.y) * (1 + bulge * bulge) / (4 * Math.abs(bulge));
    if (!Number.isFinite(radius) || !(radius > 0) || !Number.isFinite(Math.abs(a.x) + radius) || !Number.isFinite(Math.abs(a.y) + radius)) return null;
  }
  return {type: 'PLINE', points: vertices.map(xy), closed,
    ...(bulges.some(bulge => bulge !== 0) ? {bulges: bulges.map(bulge => bulge || 0)} : {}),
    ...(colorSource ? {colorSource} : {}),
    ...(lineweightSource ? {lineweightSource} : {}),
    ...(byBlockLinetype ? {linetypeSource: 'byblock'} : {}),
  };
}

/** Fixed reader's independent JSON layer data avoids its 0.13.4 DXF color-sign defect. */
export function readDWGMetadata(source){
  if(typeof source!=='string'||new TextEncoder().encode(source).length>MAX_BYTES)throw Error('DWG metadata must be bounded UTF-8 JSON.');
  const raw=JSON.parse(source),version=raw?.FILEHEADER?.version;
  if(raw?.created_by!=='LibreDWG 0.13.4'||!/^AC\d{4}$/.test(version)||!Array.isArray(raw.OBJECTS)||raw.OBJECTS.length>MAX_RECORDS)throw Error('Unsupported DWG reader metadata.');
  const modern=['AC1015','AC1018','AC1021','AC1024','AC1027','AC1032'].includes(version),names=new Set(),layers=[];
  const flag=value=>{if(typeof value!=='number'||!Number.isInteger(value)||value<0||value>65535)throw Error('Invalid DWG layer flag metadata.');return value;};
  const boolean=value=>{if(value===true||value===1)return true;if(value===false||value===0)return false;throw Error('Invalid DWG layer boolean metadata.');};
  for(const record of raw.OBJECTS){
    if(record?.object!=='LAYER')continue;
    const name=record.name;if(typeof name!=='string'||!name.trim()||name.length>255||/[<>/\\";:?*|,=\x00-\x1f]/.test(name)||names.has(name))throw Error('Invalid or duplicate DWG layer metadata name.');names.add(name);
    let frozen,off,locked;
    if(modern){const bits=flag(record.flag0);frozen=!!(bits&1);off=!!(bits&2);locked=!!(bits&8);}
    else if(Object.hasOwn(record,'off')){frozen=boolean(record.frozen);off=boolean(record.off);locked=boolean(record.locked);}
    else if(['AC1012','AC1014'].includes(version)){const bits=flag(record.flag0);frozen=!!(bits&1);off=!!(bits&32);locked=!!(bits&4);}
    else{const bits=flag(record.flag),index=record.color?.index;if(!Number.isInteger(index)||Math.abs(index)>32768)throw Error('Unsupported legacy DWG layer metadata.');frozen=!!(bits&1);locked=!!(bits&4);off=index<0;}
    layers.push({name,visible:!frozen&&!off,locked});
  }
  if(!layers.length||layers.length>100000)throw Error('DWG metadata has no bounded layer table.');
  return{version,layers};
}

function readSimpleLinetypes(records){
  const byName=new Map(),duplicateNames=new Set(),retained=new Map();
  for(const record of records){
    if(record.section!=='TABLES'||record.type!=='LTYPE')continue;
    const names=record.groups.filter(([code])=>code===2).map(([,value])=>value.trim().toUpperCase());
    for(const name of names){
      if(names.length!==1||byName.has(name))duplicateNames.add(name);
      else byName.set(name,record);
    }
  }
  const number=value=>/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())?Number(value):NaN;
  for(const [key,record] of byName){
    if(duplicateNames.has(key)||record.groups.some(([code])=>[75,340,46,50,44,45,9].includes(code)))continue;
    const single=code=>{
      const values=record.groups.filter(([tag])=>tag===code);
      return values.length===1?values[0][1].trim():undefined;
    };
    const count=single(73),length=single(40);
    if(count===undefined||length===undefined||single(72)!=='65'||!/^\d+$/.test(count))continue;
    const elements=[];
    let allowsFlags=false,invalid=false;
    for(const [code,value] of record.groups){
      if(code===49){elements.push(number(value));allowsFlags=true;}
      if(code===74){
        if(!allowsFlags||value.trim()!=='0'){invalid=true;break;}
        allowsFlags=false;
      }
    }
    if(invalid||Number(count)!==elements.length)continue;
    const stock=DXF_STOCK_LINETYPE_PATTERNS[key];
    if(stock?.length===elements.length&&stock.every((value,i)=>value===elements[i])&&number(length)===stock.reduce((sum,value)=>sum+Math.abs(value),0))continue;
    try{
      const definition=normalizeDXFLinetypeDefinition({name:single(2),description:single(3),length:number(length),elements});
      retained.set(key,definition);
    }catch{continue;}
  }
  return retained;
}

/** Parse original ASCII records without evaluating values or following file references. */
export function readDXF(source){
  return parseDXF(source);
}

/** Explicit decoded-source capture only; not native custody or an export fallback. */
export function captureDXFSource(source,limits){
  return parseDXF(source,true,limits).capture;
}

/** Explicit detached source/projection composition; never admits custody into an editor. */
export function prepareDXFNativeCustody(source,options){
  return buildDXFNativeCustody(source,options,false);
}

/** Bound Open receives the native custody document and its bounded projection report. */
export function prepareDXFForBoundOpen(source){
  return buildDXFNativeCustody(source,undefined,true);
}

function boundOpenReport(report){
  if(!report.unsupportedEntities&&!report.warnings.length)return null;
  const types=Object.entries(report.unsupportedByType);
  const unsupportedTypes=types.filter(([type])=>/^[A-Z0-9_]{1,48}$/.test(type)).slice(0,24)
    .map(([type,count])=>({type,count}));
  const warnings=report.warnings.slice(0,24).map(({message,count})=>({
    message:message.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,240),count,
  }));
  const modelViewports=report.paperLayouts.reduce((total,layout)=>total+layout.viewports,0);
  return {supportedEntities:report.importedEntities,modelViewports,unsupportedEntities:report.unsupportedEntities,unsupportedTypes,warnings,
    detailsOmitted:unsupportedTypes.length!==types.length||warnings.length!==report.warnings.length||
      report.warnings.slice(0,24).some(({message})=>message.length>240)};
}

function buildDXFNativeCustody(source,options,forBoundOpen){
  const fail=code=>{
    const messages={DXF_CUSTODY_INVALID:'Native DXF custody envelope is invalid.',DXF_CUSTODY_LIMITS:'Native DXF custody envelope limits are invalid.',DXF_CUSTODY_NATIVE_LIMIT:'Native DXF custody envelope exceeds its byte limit.'};
    const error=new Error(messages[code]);error.name='DXFCustodyError';error.code=code;throw error;
  };
  const captureLimits={maxBytes:4194304,maxPairs:65536,maxSections:4096};
  const custodyLimits={maxNativeBytes:26214400,maxHistoryBytes:67108864,maxHistoryEntries:300};
  // Only two records of known numeric leaves are accepted. Never read a getter,
  // coerce a caller value, or forward caller importer/editor options.
  const fields=(value,allowed)=>{
    if(!value||typeof value!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw Error();
    const keys=Reflect.ownKeys(value),result=Object.create(null);
    if(keys.length>allowed.length)throw Error();
    for(const key of keys){
      if(typeof key!=='string'||!allowed.includes(key))throw Error();
      const descriptor=Object.getOwnPropertyDescriptor(value,key);
      if(!descriptor||!descriptor.enumerable||!Object.hasOwn(descriptor,'value'))throw Error();
      result[key]=descriptor.value;
    }
    return result;
  };
  try{
    if(options!==undefined){
      const data=fields(options,['captureLimits','custodyLimits']);
      for(const [key,bounds]of [['captureLimits',captureLimits],['custodyLimits',custodyLimits]]){
        if(!Object.hasOwn(data,key))continue;
        const limits=fields(data[key],Object.keys(bounds));
        for(const name of Object.keys(limits)){
          const value=limits[name];
          if(!Number.isSafeInteger(value)||value<1||value>bounds[name])throw Error();
          bounds[name]=value;
        }
      }
    }
  }catch{fail('DXF_CUSTODY_LIMITS');}
  // Capture enforces the small source/pair/section and version bounds BEFORE
  // the existing ordinary importer can construct or normalize any editor.
  let capture,inputVersion,projection,report;
  try{
    const parsed=parseDXF(source,true,captureLimits);capture=parsed.capture;
    inputVersion=parsed.header.$ACADVER?.find(([code])=>code===1)?.[1]??null;
    const imported=importDXF(source);
    projection=JSON.parse(imported.text);
    report=imported.report;
    if(projection.dxfMetadata?.inputVersion!==inputVersion)throw Error();
  }catch(error){
    if(forBoundOpen&&error?.code==='DXF_NO_EDITABLE_CONTENT')throw error;
    fail('DXF_CUSTODY_INVALID');
  }
  const native={...projection,format:'Linecraft/3',dxfCustody:{format:'LinecraftDXFNativeCustody/1',mode:'preserved-only',inputVersion,capture}};
  // History options are syntax-only here: this pure call owns no retained history.
  try{
    const checked=validateDXFNativeEnvelope(native,{captureLimits,maxNativeBytes:custodyLimits.maxNativeBytes}).native;
    return forBoundOpen?{native:checked,projectionReport:boundOpenReport(report)}:checked;
  }catch(error){
    const code=Object.getOwnPropertyDescriptor(error,'code')?.value;
    fail(code==='DXF_CUSTODY_NATIVE_LIMIT'?code:'DXF_CUSTODY_INVALID');
  }
}

// Encoding ranges are observations, never permission to resolve or remap a value.
function referenceEncoding(code){
  if(code===5||code===105)return'handle';
  if(code>=320&&code<=329)return'arbitrary-handle';
  if(code>=330&&code<=339||code===1005)return'soft-pointer';
  if(code>=340&&code<=349||code>=390&&code<=399)return'hard-pointer';
  if(code>=350&&code<=359)return'soft-owner';
  if(code>=360&&code<=369)return'hard-owner';
  if(code===480||code===481)return'unverified-range';
  return null;
}

/** Explicit contextual observations; no target resolution, editor or export hookup. */
export function indexDXFReferences(source,limits){
  return buildDXFReferenceIndex(source,limits);
}

function buildDXFReferenceIndex(source,limits,ownerTargets=false,tableNames=null,blockContainers=false,blockMembers=false,layoutLinks=false,layoutBlockAssociations=false){
  const {capture,header}=parseDXF(source,true,limits),inputVersion=header.$ACADVER?.find(([code])=>code===1)?.[1]??null;
  const records=[],entries=[],rawAt=i=>source.slice(capture.pairs[i].valueStart,capture.pairs[i].valueEnd);
  const profiles={'ENTITIES/LINE':['AcDbEntity','AcDbLine'],'TABLES/DIMSTYLE':['AcDbSymbolTableRecord','AcDbDimStyleTableRecord'],'OBJECTS/XRECORD':[]};
  if(ownerTargets)profiles['TABLES/BLOCK_RECORD']=['AcDbSymbolTableRecord','AcDbBlockTableRecord'];
  if(tableNames)profiles['TABLES/TABLE']=['AcDbSymbolTable'];
  if(blockContainers){profiles['BLOCKS/BLOCK']=['AcDbEntity','AcDbBlockBegin'];profiles['BLOCKS/ENDBLK']=['AcDbEntity','AcDbBlockEnd'];}
  if(blockMembers)profiles['BLOCKS/LINE']=['AcDbEntity','AcDbLine'];
  if(layoutLinks)profiles['OBJECTS/LAYOUT']=['AcDbPlotSettings','AcDbLayout'];
  const fail=(code,pair)=>{
    const message=code==='DXF_INDEX_DEPTH'?'DXF reference context exceeds its nesting limit.':code==='DXF_INDEX_IDENTITY'?'DXF record has multiple preamble identity fields.':'DXF reference context is malformed or crosses a namespace boundary.';
    const error=new Error(message);error.name='DXFReferenceIndexError';error.code=code;
    error.diagnostics=[{code,message,severity:'error',affectedCapability:'reference-index',source:{line:capture.pairs[pair].line,pair:pair+1}}];
    throw error;
  };
  // Section occurrences and group0 record boundaries retain their own indices.
  for(let section=0;section<capture.sections.length;section++){
    const span=capture.sections[section];if(span.name==='HEADER')continue;
    let record=null;
    for(let pair=span.namePair+1;pair<span.endPair;pair++){
      if(capture.pairs[pair].code!==0)continue;
      if(record)record.endPair=pair-1;
      const type=rawAt(pair).trim(),key=span.name+'/'+type;
      record={section,type,startPair:pair,endPair:span.endPair-1,profile:inputVersion==='AC1018'&&Object.hasOwn(profiles,key)?'AC1018/'+key:null};
      records.push(record);
    }
  }
  for(let recordIndex=0;recordIndex<records.length;recordIndex++){
    const record=records[recordIndex],controls=[],appids=new Set();
    const tableName=tableNames&&record.profile==='AC1018/TABLES/TABLE'?{pair:null,count:0}:null;
    if(tableName)tableNames.set(recordIndex,tableName);
    let opaque=record.profile===null,subclassPair=null,subclassName=null,appidPair=null,xdepth=0,identitySeen=false;
    const startAppid=pair=>{
      const name=rawAt(pair).trim();
      if(xdepth||!name||appids.has(name))fail('DXF_INDEX_CONTEXT',pair);
      appids.add(name);appidPair=pair;
    };
    for(let pair=record.startPair+1;pair<=record.endPair;pair++){
      const code=capture.pairs[pair].code,raw=rawAt(pair),token=raw.trim();
      if(tableName&&!opaque&&!controls.length&&subclassPair===null&&appidPair===null&&code===2){
        if(tableName.count++===0)tableName.pair=pair;
      }
      if(!opaque){
        if(code===999)continue;
        if(appidPair!==null){
          if(code===1001){startAppid(pair);continue;}
          if(code<1000||code>1071)fail('DXF_INDEX_CONTEXT',pair);
          if(code===1002){
            if(token==='{'){if(++xdepth>64)fail('DXF_INDEX_DEPTH',pair);}
            else if(token==='}'&&xdepth>0)xdepth--;
            else fail('DXF_INDEX_CONTEXT',pair);
            continue;
          }
        }else if(code===102){
          if(token.startsWith('{')&&token.length>1&&!/[{}]/.test(token.slice(1))){
            if(controls.length===64)fail('DXF_INDEX_DEPTH',pair);
            controls.push({pair,token});
          }else if(token==='}'&&controls.length)controls.pop();
          else fail('DXF_INDEX_CONTEXT',pair);
          continue;
        }else if(!controls.length){
          if(code===100){
            subclassPair=pair;subclassName=token;
            // Once private payload starts, later markers cannot restore authority.
            if(!profiles[record.profile.slice(7)].includes(token))opaque=true;
            continue;
          }
          if(code===1001){startAppid(pair);continue;}
          if(code===1002)fail('DXF_INDEX_CONTEXT',pair);
        }
      }
      // DIMSTYLE5 is a block-name field, not its identity handle (105).
      if(record.profile==='AC1018/TABLES/DIMSTYLE'&&code===5)continue;
      const encoding=referenceEncoding(code);if(encoding===null)continue;
      let role='unresolved';
      if(!opaque){
        if(appidPair!==null&&code===1005)role='xdata-handle';
        else if(subclassPair===null&&appidPair===null){
          if(!controls.length){
            if(code===(record.type==='DIMSTYLE'?105:5)){
              if(identitySeen)fail('DXF_INDEX_IDENTITY',pair);
              identitySeen=true;role='identity';
            }else if(code===330)role='owner-backlink';
          }else if(controls.length===1){
            if(controls[0].token==='{ACAD_REACTORS'&&code===330)role='reactor';
            if(controls[0].token==='{ACAD_XDICTIONARY'&&code===360)role='extension-dictionary';
          }
        }else if(layoutLinks&&record.profile==='AC1018/TABLES/BLOCK_RECORD'&&code===340&&subclassName==='AcDbBlockTableRecord'&&appidPair===null&&!controls.length)role='layout-association';
        else if(layoutBlockAssociations&&record.profile==='AC1018/OBJECTS/LAYOUT'&&code===330&&subclassName==='AcDbLayout'&&appidPair===null&&!controls.length)role='block-record-association';
      }
      // The common TABLE header does not grant reactor/XDATA target semantics.
      if(tableName&&(role==='reactor'||role==='xdata-handle'))role='unresolved';
      entries.push({pair,record:recordIndex,code,raw,encoding,role,contextPair:controls.at(-1)?.pair??subclassPair,appidPair});
    }
    if(!opaque&&(controls.length||xdepth))fail('DXF_INDEX_CONTEXT',record.endPair);
  }
  return{format:layoutBlockAssociations?'LinecraftDXFLayoutBlockReferenceIndex/1':layoutLinks?'LinecraftDXFLayoutReferenceIndex/1':blockMembers?'LinecraftDXFBlockMemberReferenceIndex/1':blockContainers?'LinecraftDXFBlockReferenceIndex/1':tableNames?'LinecraftDXFTableReferenceIndex/1':ownerTargets?'LinecraftDXFOwnerReferenceIndex/1':'LinecraftDXFReferenceIndex/1',capture,inputVersion,records,entries,graphValidation:'not-performed'};
}

/** Partial graph observations only; incomplete profiles always block admission. */
export function analyzeDXFGraph(source,limits){
  return analyzeDXFReferenceIndex(indexDXFReferences(source,limits));
}

function analyzeDXFReferenceIndex(index,structuralRecords=new Set()){
  const observations=[],diagnostics=[];
  const identities=new Map(),identifiedRecords=new Set();let diagnosticCount=0;
  const diagnose=(code,pair=null,record=null)=>{
    diagnosticCount++;
    if(diagnostics.length<128)diagnostics.push({code,source:pair===null?null:{pair:pair+1,line:index.capture.pairs[pair].line,record}});
  };
  const canonical=raw=>/^[0-9a-fA-F]{1,16}$/.test(raw)?raw.toUpperCase().replace(/^0+(?=.)/,''):null;
  // Never convert handles through Number, or retain one target list per edge.
  for(let entry=0;entry<index.entries.length;entry++){
    const field=index.entries[entry],key=field.role==='unresolved'?null:canonical(field.raw);
    observations.push({entry,canonical:key,status:'unresolved-role',targetRecord:null,targetCount:0});
    if(field.role!=='identity')continue;
    identifiedRecords.add(field.record);
    if(key===null||key==='0')continue;
    const identity=identities.get(key);
    if(identity)identity.count++;
    else identities.set(key,{count:1,record:field.record});
  }
  diagnose('DXF_GRAPH_INCOMPLETE');
  for(let record=0;record<index.records.length;record++){
    const item=index.records[record];
    if(structuralRecords.has(record))continue;
    if(item.profile===null)diagnose('DXF_GRAPH_PROFILE_UNRESOLVED',item.startPair,record);
    else if(!identifiedRecords.has(record))diagnose('DXF_GRAPH_IDENTITY_MISSING',item.startPair,record);
  }
  for(const observation of observations){
    const field=index.entries[observation.entry],key=observation.canonical;
    let diagnostic=null;
    if(field.role==='unresolved')diagnostic='DXF_GRAPH_ROLE_UNRESOLVED';
    else if(key===null){observation.status='invalid-lexeme';diagnostic='DXF_GRAPH_LEXEME';}
    else if(field.role==='identity'){
      if(key==='0'){observation.status='zero-forbidden';diagnostic='DXF_GRAPH_IDENTITY_ZERO';}
      else if(identities.get(key).count>1){observation.status='duplicate-identity';diagnostic='DXF_GRAPH_IDENTITY_DUPLICATE';}
      else observation.status='identity';
    }else if(key==='0'){
      observation.status=field.role==='xdata-handle'?'null':'null-unverified';
      if(observation.status==='null-unverified')diagnostic='DXF_GRAPH_NULL_UNVERIFIED';
    }else{
      const target=identities.get(key);observation.targetCount=target?.count??0;
      if(!target){observation.status='unobserved-target';diagnostic='DXF_GRAPH_TARGET_UNOBSERVED';}
      else if(target.count>1){observation.status='ambiguous-target';diagnostic='DXF_GRAPH_TARGET_AMBIGUOUS';}
      else{observation.status='observed-match';observation.targetRecord=target.record;}
    }
    if(diagnostic)diagnose(diagnostic,field.pair,field.record);
  }
  return{format:'LinecraftDXFGraphAnalysis/1',index,graphValidation:'partial-observations-only',graphAdmission:'blocked',observations,diagnostics,diagnosticCount,diagnosticsTruncated:diagnosticCount>diagnostics.length};
}

/** Opt-in LINE owner target types; never complete graph or editing admission. */
export function analyzeDXFOwnerTargets(source,limits){
  const analysis=analyzeDXFReferenceIndex(buildDXFReferenceIndex(source,limits,true));
  const {index,observations,diagnostics}=analysis,owners=[],byRecord=new Map();
  for(let entry=0;entry<index.entries.length;entry++){
    const field=index.entries[entry];
    if(field.role!=='owner-backlink'||index.records[field.record].profile!=='AC1018/ENTITIES/LINE')continue;
    const prior=byRecord.get(field.record);
    if(prior)prior.count++;
    else byRecord.set(field.record,{entry,count:1});
  }
  for(let record=0;record<index.records.length;record++){
    const item=index.records[record];if(item.profile!=='AC1018/ENTITIES/LINE')continue;
    const fields=byRecord.get(record),row={record,entry:null,status:'missing-owner',targetRecord:null};
    let code=null,pair=item.startPair;
    if(!fields)code='DXF_OWNER_MISSING';
    else if(fields.count>1){row.status='multiple-owners';code='DXF_OWNER_MULTIPLE';}
    else{
      const observation=observations[fields.entry];
      row.entry=fields.entry;row.status=observation.status;row.targetRecord=observation.targetRecord;
      if(observation.status==='observed-match'){
        if(index.records[row.targetRecord].profile==='AC1018/TABLES/BLOCK_RECORD')row.status='observed-block-record-target';
        else{row.status='wrong-target-type';code='DXF_OWNER_TARGET_TYPE';pair=index.entries[fields.entry].pair;}
      }
    }
    owners.push(row);
    if(code){
      analysis.diagnosticCount++;
      if(diagnostics.length<128)diagnostics.push({code,source:{pair:pair+1,line:index.capture.pairs[pair].line,record}});
    }
  }
  return{...analysis,format:'LinecraftDXFOwnerTargets/1',graphValidation:'partial-owner-types-only',owners,diagnosticsTruncated:analysis.diagnosticCount>diagnostics.length};
}

/** Section-local TABLE containers and limited owner consistency observations. */
export function analyzeDXFTableContainers(source,limits){
  const names=new Map(),index=buildDXFReferenceIndex(source,limits,true,names);
  const tables=[],memberships=[],structuralRecords=new Set();let open=null;
  const otherKinds=new Set(['APPID','DIMSTYLE','LAYER','LTYPE','STYLE','UCS','VIEW','VPORT']);
  const fail=pair=>{
    const code='DXF_TABLE_STRUCTURE',message='DXF TABLE container structure is incomplete or nested.';
    const error=new Error(message);error.name='DXFTableContainerError';error.code=code;
    error.diagnostics=[{code,message,severity:'error',affectedCapability:'table-containers',source:{line:index.capture.pairs[pair].line,pair:pair+1}}];throw error;
  };
  if(index.inputVersion==='AC1018'){
    for(let record=0;record<index.records.length;record++){
      const item=index.records[record];
      if(open!==null&&item.section!==tables[open].section)fail(index.capture.sections[tables[open].section].endPair);
      if(index.capture.sections[item.section].name!=='TABLES')continue;
      if(item.type==='TABLE'){
        if(open!==null)fail(item.startPair);
        const name=names.get(record),span=name.count===1?index.capture.pairs[name.pair]:null;
        const token=span?source.slice(span.valueStart,span.valueEnd).trim():null;
        const kind=token==='BLOCK_RECORD'?'block-record':otherKinds.has(token)?'other-standard':'unresolved';
        open=tables.length;tables.push({section:item.section,tableRecord:record,endRecord:null,namePair:name.pair,nameCount:name.count,kind});
      }else if(item.type==='ENDTAB'){
        if(open===null)fail(item.startPair);
        tables[open].endRecord=record;open=null;structuralRecords.add(record);
      }else if(item.profile==='AC1018/TABLES/BLOCK_RECORD'){
        const membership=open===null?'outside-table':tables[open].kind==='block-record'?'observed-member':tables[open].kind==='other-standard'?'wrong-table-kind':'unresolved-table-kind';
        memberships.push({record,table:open,membership,entry:null,ownerStatus:'missing-owner',targetRecord:null});
      }
    }
    if(open!==null)fail(index.capture.sections[tables[open].section].endPair);
  }
  const analysis=analyzeDXFReferenceIndex(index,structuralRecords),byRecord=new Map();
  const diagnose=(code,record,pair=index.records[record].startPair)=>{
    analysis.diagnosticCount++;
    if(analysis.diagnostics.length<128)analysis.diagnostics.push({code,source:{pair:pair+1,line:index.capture.pairs[pair].line,record}});
  };
  for(let entry=0;entry<index.entries.length;entry++){
    const field=index.entries[entry];
    if(field.role!=='owner-backlink'||index.records[field.record].profile!=='AC1018/TABLES/BLOCK_RECORD')continue;
    const prior=byRecord.get(field.record);
    if(prior)prior.count++;
    else byRecord.set(field.record,{entry,count:1});
  }
  for(const table of tables)if(table.kind==='unresolved')diagnose('DXF_TABLE_KIND_UNRESOLVED',table.tableRecord);
  for(const row of memberships){
    if(row.membership==='outside-table')diagnose('DXF_TABLE_MEMBER_OUTSIDE',row.record);
    else if(row.membership==='wrong-table-kind')diagnose('DXF_TABLE_MEMBER_KIND',row.record);
    else if(row.membership==='unresolved-table-kind')diagnose('DXF_TABLE_MEMBER_UNRESOLVED',row.record);
    const fields=byRecord.get(row.record);let code=null;
    if(!fields)code='DXF_TABLE_OWNER_MISSING';
    else if(fields.count>1){row.ownerStatus='multiple-owners';code='DXF_TABLE_OWNER_MULTIPLE';}
    else{
      const observation=analysis.observations[fields.entry];row.entry=fields.entry;
      row.ownerStatus=observation.status;row.targetRecord=observation.targetRecord;
      if(observation.status==='observed-match'){
        if(index.records[row.targetRecord].profile!=='AC1018/TABLES/TABLE'){row.ownerStatus='wrong-target-type';code='DXF_TABLE_OWNER_TARGET_TYPE';}
        else if(row.table===null)row.ownerStatus='uncontained-table-target';
        else if(row.targetRecord!==tables[row.table].tableRecord){row.ownerStatus='different-container-owner';code='DXF_TABLE_OWNER_MISMATCH';}
        else row.ownerStatus=row.membership==='observed-member'?'observed-container-owner-match':'unverified-table-kind';
      }
    }
    if(code)diagnose(code,row.record,row.entry===null?index.records[row.record].startPair:index.entries[row.entry].pair);
  }
  return{...analysis,format:'LinecraftDXFTableContainers/1',graphValidation:'partial-table-containers-only',tables,memberships,diagnosticsTruncated:analysis.diagnosticCount>analysis.diagnostics.length};
}

/** Section-local BLOCK spans and declared boundary-owner observations only. */
export function analyzeDXFBlockContainers(source,limits){
  return analyzeDXFBlockIndex(buildDXFReferenceIndex(source,limits,true,null,true));
}

function analyzeDXFBlockIndex(index){
  const blocks=[];let open=null;
  const fail=pair=>{
    const code='DXF_BLOCK_STRUCTURE',message='DXF BLOCK container structure is incomplete or nested.';
    const error=new Error(message);error.name='DXFBlockContainerError';error.code=code;
    error.diagnostics=[{code,message,severity:'error',affectedCapability:'block-containers',source:{line:index.capture.pairs[pair].line,pair:pair+1}}];throw error;
  };
  if(index.inputVersion==='AC1018'){
    for(let record=0;record<index.records.length;record++){
      const item=index.records[record];
      if(open!==null&&item.section!==blocks[open].section)fail(index.capture.sections[blocks[open].section].endPair);
      if(index.capture.sections[item.section].name!=='BLOCKS')continue;
      if(item.type==='BLOCK'){
        if(open!==null)fail(item.startPair);
        open=blocks.length;blocks.push({section:item.section,blockRecord:record,endRecord:null,ownerStatus:'unverified-owners',targetRecord:null});
      }else if(item.type==='ENDBLK'){
        if(open===null)fail(item.startPair);
        blocks[open].endRecord=record;open=null;
      }
    }
    if(open!==null)fail(index.capture.sections[blocks[open].section].endPair);
  }
  // ENDBLK retains its identity findings; it is not an identity-free terminator.
  const analysis=analyzeDXFReferenceIndex(index),owners=[],fieldsByRecord=new Map(),ownerByRecord=new Map();
  const boundary=item=>item.profile==='AC1018/BLOCKS/BLOCK'||item.profile==='AC1018/BLOCKS/ENDBLK';
  const diagnose=(code,record,pair=index.records[record].startPair)=>{
    analysis.diagnosticCount++;
    if(analysis.diagnostics.length<128)analysis.diagnostics.push({code,source:{pair:pair+1,line:index.capture.pairs[pair].line,record}});
  };
  for(let entry=0;entry<index.entries.length;entry++){
    const field=index.entries[entry];if(field.role!=='owner-backlink'||!boundary(index.records[field.record]))continue;
    const prior=fieldsByRecord.get(field.record);
    if(prior)prior.count++;else fieldsByRecord.set(field.record,{entry,count:1});
  }
  for(let record=0;record<index.records.length;record++){
    if(!boundary(index.records[record]))continue;
    const fields=fieldsByRecord.get(record),row={record,entry:null,status:'missing-owner',targetRecord:null};let code=null;
    if(!fields)code='DXF_BLOCK_OWNER_MISSING';
    else if(fields.count>1){row.status='multiple-owners';code='DXF_BLOCK_OWNER_MULTIPLE';}
    else{
      const observation=analysis.observations[fields.entry];row.entry=fields.entry;row.status=observation.status;row.targetRecord=observation.targetRecord;
      if(observation.status==='observed-match'){
        if(index.records[row.targetRecord].profile==='AC1018/TABLES/BLOCK_RECORD')row.status='observed-block-record-target';
        else{row.status='wrong-target-type';code='DXF_BLOCK_OWNER_TARGET_TYPE';}
      }
    }
    owners.push(row);ownerByRecord.set(record,row);
    if(code)diagnose(code,record,row.entry===null?index.records[record].startPair:index.entries[row.entry].pair);
  }
  for(const block of blocks){
    const begin=ownerByRecord.get(block.blockRecord),end=ownerByRecord.get(block.endRecord);
    if(begin.status!=='observed-block-record-target'||end.status!=='observed-block-record-target')continue;
    if(begin.targetRecord===end.targetRecord){block.ownerStatus='observed-same-block-record-owner';block.targetRecord=begin.targetRecord;}
    else{block.ownerStatus='different-block-record-owners';diagnose('DXF_BLOCK_OWNER_MISMATCH',end.record,index.entries[end.entry].pair);}
  }
  return{...analysis,format:'LinecraftDXFBlockContainers/1',graphValidation:'partial-block-containers-only',blocks,owners,diagnosticsTruncated:analysis.diagnosticCount>analysis.diagnostics.length};
}

/** Opt-in BLOCKS/LINE membership over a freshly enlarged identity map. */
export function analyzeDXFBlockMembers(source,limits){
  const analysis=analyzeDXFBlockIndex(buildDXFReferenceIndex(source,limits,true,null,true,true));
  const {index,blocks}=analysis,members=[],fieldsByRecord=new Map();let cursor=0;
  const diagnose=(code,record,pair=index.records[record].startPair)=>{
    analysis.diagnosticCount++;
    if(analysis.diagnostics.length<128)analysis.diagnostics.push({code,source:{pair:pair+1,line:index.capture.pairs[pair].line,record}});
  };
  for(let entry=0;entry<index.entries.length;entry++){
    const field=index.entries[entry];if(field.role!=='owner-backlink'||index.records[field.record].profile!=='AC1018/BLOCKS/LINE')continue;
    const prior=fieldsByRecord.get(field.record);
    if(prior)prior.count++;else fieldsByRecord.set(field.record,{entry,count:1});
  }
  for(let record=0;record<index.records.length;record++){
    if(index.records[record].profile!=='AC1018/BLOCKS/LINE')continue;
    while(cursor<blocks.length&&blocks[cursor].endRecord<record)cursor++;
    const span=blocks[cursor],block=span&&span.blockRecord<record&&record<span.endRecord?cursor:null;
    const row={record,block,entry:null,ownerStatus:'missing-owner',targetRecord:null,agreement:block===null?'outside-block':'unverified-owners'};
    if(block===null)diagnose('DXF_BLOCK_MEMBER_OUTSIDE',record);
    const fields=fieldsByRecord.get(record);let code=null;
    if(!fields)code='DXF_BLOCK_MEMBER_OWNER_MISSING';
    else if(fields.count>1){row.ownerStatus='multiple-owners';code='DXF_BLOCK_MEMBER_OWNER_MULTIPLE';}
    else{
      const observation=analysis.observations[fields.entry];row.entry=fields.entry;row.ownerStatus=observation.status;row.targetRecord=observation.targetRecord;
      if(observation.status==='observed-match'){
        if(index.records[row.targetRecord].profile==='AC1018/TABLES/BLOCK_RECORD')row.ownerStatus='observed-block-record-target';
        else{row.ownerStatus='wrong-target-type';code='DXF_BLOCK_MEMBER_OWNER_TARGET_TYPE';}
      }
    }
    if(code)diagnose(code,record,row.entry===null?index.records[record].startPair:index.entries[row.entry].pair);
    if(block!==null&&row.ownerStatus==='observed-block-record-target'&&span.ownerStatus==='observed-same-block-record-owner'){
      if(row.targetRecord===span.targetRecord)row.agreement='observed-boundary-owner-agreement';
      else{row.agreement='different-block-record-owner';diagnose('DXF_BLOCK_MEMBER_OWNER_MISMATCH',record,index.entries[row.entry].pair);}
    }
    members.push(row);
  }
  return{...analysis,format:'LinecraftDXFBlockMembers/1',graphValidation:'partial-block-members-only',members,diagnosticsTruncated:analysis.diagnosticCount>analysis.diagnostics.length};
}

/** Opt-in BLOCK_RECORD associations to declared LAYOUT targets; no reciprocal inference. */
export function analyzeDXFLayoutLinks(source,limits){
  const analysis=analyzeDXFReferenceIndex(buildDXFReferenceIndex(source,limits,true,null,true,true,true));
  const links=collectDXFLayoutAssociationRows(analysis,false);
  return{...analysis,format:'LinecraftDXFLayoutLinks/1',graphValidation:'partial-layout-links-only',links,diagnosticsTruncated:analysis.diagnosticCount>analysis.diagnostics.length};
}

/** Opt-in AcDbLayout330 associations; soft pointers do not imply ownership or reciprocity. */
export function analyzeDXFLayoutBlockAssociations(source,limits){
  const analysis=analyzeDXFReferenceIndex(buildDXFReferenceIndex(source,limits,true,null,true,true,true,true));
  const associations=collectDXFLayoutAssociationRows(analysis,true);
  return{...analysis,format:'LinecraftDXFLayoutBlockAssociations/1',graphValidation:'partial-layout-block-associations-only',associations,diagnosticsTruncated:analysis.diagnosticCount>analysis.diagnostics.length};
}

function collectDXFLayoutAssociationRows(analysis,fromLayout){
  const {index,observations,diagnostics}=analysis,rows=[],fieldsByRecord=new Map();
  const role=fromLayout?'block-record-association':'layout-association';
  const sourceProfile=fromLayout?'AC1018/OBJECTS/LAYOUT':'AC1018/TABLES/BLOCK_RECORD';
  const targetProfile=fromLayout?'AC1018/TABLES/BLOCK_RECORD':'AC1018/OBJECTS/LAYOUT';
  for(let entry=0;entry<index.entries.length;entry++){
    const field=index.entries[entry];if(field.role!==role)continue;
    const prior=fieldsByRecord.get(field.record);
    if(prior)prior.count++;else fieldsByRecord.set(field.record,{entry,count:1});
  }
  for(let record=0;record<index.records.length;record++){
    const item=index.records[record];if(item.profile!==sourceProfile)continue;
    const fields=fieldsByRecord.get(record),row={record,entry:null,status:'unobserved-association',targetRecord:null};
    let code=null,pair=item.startPair;
    if(fields?.count>1){row.status='multiple-associations';code=fromLayout?'DXF_LAYOUT_BLOCK_MULTIPLE':'DXF_LAYOUT_LINK_MULTIPLE';}
    else if(fields){
      const observation=observations[fields.entry];row.entry=fields.entry;row.status=observation.status;row.targetRecord=observation.targetRecord;
      if(observation.status==='observed-match'){
        if(index.records[row.targetRecord].profile===targetProfile)row.status=fromLayout?'observed-block-record-target':'observed-layout-target';
        else{row.status='wrong-target-type';code=fromLayout?'DXF_LAYOUT_BLOCK_TARGET_TYPE':'DXF_LAYOUT_LINK_TARGET_TYPE';pair=index.entries[fields.entry].pair;}
      }
    }
    rows.push(row);
    if(code){
      analysis.diagnosticCount++;
      if(diagnostics.length<128)diagnostics.push({code,source:{pair:pair+1,line:index.capture.pairs[pair].line,record}});
    }
  }
  return rows;
}

/** Compare only two eligible associations; this does not require reciprocal links. */
export function analyzeDXFLayoutReturns(source,limits){
  const analysis=analyzeDXFReferenceIndex(buildDXFReferenceIndex(source,limits,true,null,true,true,true,true));
  const links=collectDXFLayoutAssociationRows(analysis,false),associations=collectDXFLayoutAssociationRows(analysis,true);
  const associationByRecord=new Map(),uniqueIdentities=new Set(),returns=[];
  for(let entry=0;entry<analysis.index.entries.length;entry++){
    const field=analysis.index.entries[entry];
    if(field.role==='identity'&&analysis.observations[entry].status==='identity')uniqueIdentities.add(field.record);
  }
  for(let i=0;i<associations.length;i++)associationByRecord.set(associations[i].record,i);
  for(let link=0;link<links.length;link++){
    const first=links[link],association=first.status==='observed-layout-target'?(associationByRecord.get(first.targetRecord)??null):null;
    const row={record:first.record,link,association,status:'unverified-return',targetRecord:null};
    const second=association===null?null:associations[association];
    if(uniqueIdentities.has(first.record)&&second?.status==='observed-block-record-target'){
      row.targetRecord=second.targetRecord;
      row.status=row.targetRecord===first.record?'observed-return-to-source':'observed-return-to-other';
    }
    returns.push(row);
  }
  return{...analysis,format:'LinecraftDXFLayoutReturns/1',graphValidation:'partial-layout-returns-only',links,associations,returns,diagnosticsTruncated:analysis.diagnosticCount>analysis.diagnostics.length};
}

/** Plain content only; CAD rich formatting is reported separately as flattened. */
export function decodeCADText(source,mtext=false,{standaloneText=false}={}){
  let text='',formatted=false;
  // Direct DXF Unicode digit escapes count as one operand digit in TEXT.
  const decimalControl=standaloneText?/^%%((?:\d|\\U\+003\d){1,3})/i:/^%%(\d{3})/;
  for(let i=0;i<source.length;i++){
    const unicode=/^\\U\+([0-9a-f]{4})/i.exec(source.slice(i));
    if(unicode){text+=String.fromCharCode(parseInt(unicode[1],16));i+=6;continue;}
    if(source.slice(i,i+2)==='%%'){
      const next=source[i+2]?.toLowerCase();
      if(next==='%'){text+='%';i+=2;continue;}
      if('dpc'.includes(next??'!')){text+=({d:'°',p:'±',c:'Ø'})[next];i+=2;continue;}
      if('uok'.includes(next??'!')){formatted=true;i+=2;continue;}
      const code=decimalControl.exec(source.slice(i));
      if(code){
        const character=Number(code[1].replace(/\\U\+003(\d)/gi,'$1'));
        if(standaloneText&&(character<32||character===127))throw Error('TEXT decimal control represents a nonprintable ASCII character.');
        text+=String.fromCharCode(character);i+=1+code[1].length;continue;
      }
      // Standalone TEXT consumes an unmatched prefix without consuming its operand.
      if(standaloneText){i++;continue;}
    }
    if(!mtext){text+=source[i];continue;}
    if(source.slice(i,i+2)==='{}'){i++;continue;}
    if(source[i]==='{'||source[i]==='}'){formatted=true;continue;}
    if(source[i]!=='\\'){text+=source[i];continue;}
    const next=source[++i];
    if(next==='\\'||next==='{'||next==='}')text+=next;
    else if(next==='P')text+='\n';else if(next==='~')text+='\u00a0';
    else if('LlOoKk'.includes(next??'!'))formatted=true;
    else if('fFHWTAQCcp'.includes(next??'!')){const end=source.indexOf(';',i+1);if(end<0)throw Error('Unterminated MTEXT formatting.');formatted=true;i=end;}
    else if(next==='S'){const end=source.indexOf(';',i+1);if(end<0)throw Error('Unterminated MTEXT stack.');text+=source.slice(i+1,end).replace(/[\^#]/g,'/');formatted=true;i=end;}
    else{text+='\\'+(next??'');formatted=true;}
  }
  return{text,formatted};
}

function color(record,fallback){const trueColor=first(record,420);if(trueColor!==undefined)return'#'+(Number(trueColor)>>>0&0xffffff).toString(16).padStart(6,'0');const index=num(record,62,256);return index===256?undefined:index===0?fallback:aciColor(index);}
function colorSource(record){return first(record,420)!==undefined?'true-color':Math.abs(num(record,62,256))===7?'aci-7':undefined;}
function ocs(record){
  const n=unit({x:num(record,210,0),y:num(record,220,0),z:num(record,230,1)});
  const {xAxis:a,yAxis:b}=objectCoordinateAxes(n);
  return{a,b,n,point:p=>add(add(mul(a,p.x),mul(b,p.y)),mul(n,p.z)),standard:n.x===0&&n.y===0&&n.z===1};
}
function hasManualLinearDimensionText(flags){
  return (flags&128)!==0&&(flags&7)<2;
}
function manualDimensionText(record,transform){
  const acad=record.groups.findIndex(([code,value])=>code===1001&&value.trim().toUpperCase()==='ACAD');
  const acadEnd=record.groups.findIndex(([code],index)=>index>acad&&code===1001);
  const overrides=acad>=0&&record.groups.slice(acad+1,acadEnd<0?undefined:acadEnd)
    .some(([code,value])=>code===1000&&value.trim().toUpperCase()==='DSTYLE');
  if(overrides)throw Error('Manual dimension text with entity dimension style overrides is unsupported.');
  const codes=record.groups.filter(([code])=>[11,21,31,51,53,71].includes(code)).map(([code])=>code);
  if(new Set(codes).size!==codes.length)throw Error('Manual dimension text has duplicate position or orientation values.');
  if(num(record,71,5)!==5||num(record,51,0)!==0||num(record,53,0)!==0)throw Error('Manual dimension text requires middle-center attachment and default horizontal direction and rotation.');
  const midpoint=xyz(record,11);
  if(midpoint.z!==0)throw Error('Manual dimension text midpoint must be on the XY plane.');
  return xy(transform(midpoint));
}
function transformedPolylineNormal(basis,transformDirection){
  if(transformDirection===identity)return basis.n;
  // Transform the two in-plane directions so nonuniform scaling changes their normal correctly.
  const a=transformDirection(basis.a),b=transformDirection(basis.b);
  const aLength=Math.hypot(a.x,a.y,a.z),bLength=Math.hypot(b.x,b.y,b.z);
  if(!aLength||!bLength||!Number.isFinite(aLength)||!Number.isFinite(bLength))return;
  const normal=cross({x:a.x/aLength,y:a.y/aLength,z:a.z/aLength},
    {x:b.x/bLength,y:b.y/bLength,z:b.z/bLength});
  const length=Math.hypot(normal.x,normal.y,normal.z);
  if(!length)return;
  return {x:normal.x/length,y:normal.y/length,z:normal.z/length};
}
function compact(points,closed=false){const p=points.filter((v,i)=>!i||!eq(v,points[i-1]));if(closed&&p.length>1&&eq(p[0],p.at(-1)))p.pop();return p;}

function continuousHatchPattern(record,groups,map){
  const name=first(record,2,'').trim().toUpperCase(),ansi31=name==='ANSI31';
  const tail={type:'HATCH pattern',groups};
  if(!ansi31&&name!=='LINECRAFT_PARALLEL')throw Error('Unsupported HATCH pattern name.');
  if(num(record,71,0)!==0||num(tail,76)!==(ansi31?1:0)||num(tail,77,0)!==0||num(tail,78)!==1||num(tail,79)!==0||first(tail,49)!==undefined)throw Error('Patterned HATCH requires one nonassociative, continuous, nondoubled line family.');
  for(const code of [76,78,53,43,44,45,46,79])if(groups.filter(([group])=>group===code).length!==1)throw Error('Patterned HATCH has missing or duplicate line fields.');
  if([75,52,41,77].some(code=>groups.filter(([group])=>group===code).length>1))throw Error('Patterned HATCH has duplicate pattern settings.');
  const style=num(tail,75,0),pathFlags=num(record,92);
  if(![0,1,2].includes(style)||style!==0&&!(pathFlags&1)&&!(style===1&&(pathFlags&16)))throw Error('Patterned HATCH boundary is inactive for its hatch style.');
  const realized=num(tail,53),rotation=num(tail,52,0),scale=num(tail,41,1);
  const delta=radians((realized-rotation-45)%360);
  if(ansi31&&(!(scale>0)||Math.abs(Math.sin(delta))>1e-9||Math.cos(delta)<0))throw Error('ANSI31 HATCH has inconsistent angle or scale.');
  const c=Math.cos(radians(realized)),s=Math.sin(radians(realized));
  const offsetX=num(tail,45),offsetY=num(tail,46),pitch=Math.abs(c*offsetY-s*offsetX);
  if(!(pitch>0&&Number.isFinite(pitch))||Math.abs(c*offsetX+s*offsetY)>1e-8*pitch)throw Error('Patterned HATCH needs finite positive perpendicular spacing.');
  const zero=map({x:0,y:0}),x=map({x:1,y:0}),y=map({x:0,y:1});
  const u={x:x.x-zero.x,y:x.y-zero.y},v={x:y.x-zero.x,y:y.y-zero.y};
  const sx=Math.hypot(u.x,u.y),sy=Math.hypot(v.x,v.y);
  if(!(sx>0&&sy>0)||Math.abs(sx-sy)>1e-10*Math.max(sx,sy)||Math.abs((u.x/sx)*(v.x/sy)+(u.y/sx)*(v.y/sy))>1e-10)throw Error('Patterned HATCH requires a uniform orthogonal XY transform.');
  const transformedAngle=u.y===0&&v.x===0&&u.x>0&&v.y>0?realized:angle(Math.atan2(u.y*c+v.y*s,u.x*c+v.x*s));
  const spacing=pitch*sx,basePitch=pitch/scale;
  if(!(spacing>0&&Number.isFinite(spacing))||ansi31&&!(basePitch>0&&Number.isFinite(basePitch)))throw Error('Patterned HATCH spacing or scale is out of range.');
  return{pattern:'parallel',angle:transformedAngle,spacing,origin:map({x:num(tail,43),y:num(tail,44)}),...(ansi31?{ansi31Pitch:basePitch}:{})};
}

// Deliberately bounded model-space subset. Header, edge and seed coordinates
// share codes, so never read a circular boundary through a whole-record lookup.
function circularHatchBoundary(groups){
  if(groups.length>16384)throw Error('Circular HATCH exceeds its field limit.');
  const one=(pairs,code,fallback)=>{const values=pairs.filter(([c])=>c===code);if(values.length>1||(!values.length&&fallback===undefined))throw Error('Missing or duplicate circular HATCH field.');return num({type:'circular HATCH',groups:values},code,fallback);};
  const start=groups.findIndex(([c])=>c===92),end=groups.findIndex(([c],i)=>i>start&&c===97);
  if(start<0||end<0||groups.filter(([c])=>c===92).length!==1||groups.filter(([c])=>c===97).length!==1)throw Error('Circular HATCH requires one complete boundary path.');
  const header=groups.slice(0,start),edge=groups.slice(start,end+1),tail=groups.slice(end+1);
  if(header.some(([c])=>![10,20,30,210,220,230,2,70,71,91].includes(c)))throw Error('Unsupported circular HATCH header data.');
  const names=header.filter(([c])=>c===2);if(names.length!==1||!String(names[0][1]).trim())throw Error('Missing or duplicate circular HATCH pattern name.');
  if(one(header,70)!==1||one(header,71)!==0||one(header,91)!==1||one(header,10)!==0||one(header,20)!==0||one(header,30)!==0||one(header,210,0)!==0||one(header,220,0)!==0||one(header,230,1)<=0)throw Error('Only nonassociative solid circular HATCH in the zero-elevation XY plane is supported.');
  const fields=[92,93,72,10,20,40,50,51,73,97];
  if(edge.length!==fields.length||edge.some(([c])=>!fields.includes(c)))throw Error('Malformed circular HATCH edge.');
  const values=new Map(fields.map(c=>[c,one(edge,c)]));
  if(values.get(92)!==1||values.get(93)!==1||values.get(72)!==2||values.get(50)!==0||values.get(51)!==360||values.get(73)!==1||values.get(97)!==0||!(values.get(40)>0))throw Error('Only one external complete counterclockwise circular edge without source references is supported.');
  const tailFields=[75,76,47,98,10,20,450,451,452,453,460,461,462,470,463,63,421];
  if(tail.some(([c])=>!tailFields.includes(c)))throw Error('Unsupported circular HATCH trailing data.');
  if(![0,1,2].includes(one(tail,75))||![0,1,2].includes(one(tail,76)))throw Error('Invalid circular HATCH style.');
  one(tail,47,0);
  const seeds=one(tail,98),points=tail.filter(([c])=>c===10||c===20),seedIndex=tail.findIndex(([c])=>c===98);
  if(!Number.isSafeInteger(seeds)||seeds<0||seeds>4096||points.length!==seeds*2||tail.slice(0,seedIndex).some(([c])=>c===10||c===20))throw Error('Malformed circular HATCH seed points.');
  for(let i=0;i<points.length;i++){const [c,v]=points[i];if(tail[seedIndex+1+i]!==points[i]||c!==(i%2?20:10)||String(v).trim()===''||!Number.isFinite(Number(v)))throw Error('Malformed circular HATCH seed coordinate.');}
  const gradientFields=[451,452,453,460,461,462,470,463,63,421],flag=one(tail,450,0),hasFlag=tail.some(([c])=>c===450);
  if(flag!==0||(!hasFlag&&tail.some(([c])=>gradientFields.includes(c))))throw Error('Gradient circular HATCH is unsupported.');
  if(hasFlag){for(const c of [451,452,453,460,461,462])one(tail,c);const names=tail.filter(([c])=>c===470);if(names.length!==1||!String(names[0][1]).trim())throw Error('Incomplete solid HATCH metadata.');for(const pair of tail.filter(([c])=>[463,63,421].includes(c)))num({type:'solid HATCH metadata',groups:[pair]},pair[0]);}
  return{center:{x:values.get(10),y:values.get(20),z:0},radius:values.get(40)};
}

function polylineLeavesSheet(points,project,arcElevation){
  if(points.some(point=>point.z!==0))return true;
  if(arcElevation===undefined)return false;
  // A bulged segment can leave the sheet even when both of its endpoints lie on it.
  return [[0,0],[1,0],[0,1]].some(([x,y])=>project({x,y,z:arcElevation}).z!==0);
}

function activeOwnedViewport(sourceLayout,viewports,records){
  const pointers=sourceLayout.layout.groups.filter(([code])=>code===331);
  if(pointers.length!==1)return;
  const pointer=handleKey(pointers[0][1]);
  const focused=viewports.filter(viewport=>viewport.groups.some(([code,value])=>code===68&&Number(value)===1));
  if(!pointer||focused.length!==1)return;
  const [viewport]=focused;
  const handles=viewport.groups.filter(([code])=>code===5);
  const owners=viewport.groups.filter(([code])=>code===330);
  const statuses=viewport.groups.filter(([code])=>code===68);
  if(handles.length!==1||handleKey(handles[0][1])!==pointer||
     owners.length!==1||!sourceLayout.owner||handleKey(owners[0][1])!==handleKey(sourceLayout.owner)||
     statuses.length!==1||statuses[0][1].trim()!=='1')return;
  if(records.filter(record=>handleKey(first(record,5))===pointer).length===1)return viewport;
}

function viewportClipTargets(records){
  const clips=new Map(),claims=new Map();
  for(const viewport of records){
    if(viewport.type!=='VIEWPORT'||!['ENTITIES','BLOCKS'].includes(viewport.section))continue;
    const pointers=values(viewport,340).map(handleKey);
    const flags=values(viewport,90);
    const enabled=flags.some(raw=>{
      const bits=Number(raw);
      return Number.isInteger(bits)&&bits>=0&&bits<=0xffffffff&&(bits&NON_RECTANGULAR_VIEWPORT_CLIP)!==0;
    });
    if(enabled)clips.set(viewport,flags.length===1&&pointers.length===1?pointers[0]:null);
    for(const pointer of new Set(pointers)){
      if(/^[0-9A-F]+$/.test(pointer)&&/[1-9A-F]/.test(pointer))claims.set(pointer,claims.has(pointer)?null:viewport);
    }
  }
  if(!clips.size)return clips;
  const targets=new Map();
  for(const record of records){
    for(const [code,raw] of record.groups){
      if(code!==5&&(record.type!=='DIMSTYLE'||code!==105))continue;
      const handle=handleKey(raw);
      if(clips.has(claims.get(handle)))targets.set(handle,targets.has(handle)?null:record);
    }
  }
  for(const [viewport,pointer] of clips){
    clips.set(viewport,claims.get(pointer)===viewport?targets.get(pointer):null);
  }
  return clips;
}

const inModelSpace=record=>record.section==='ENTITIES'&&first(record,67,'0').trim()!=='1'&&
  (!first(record,410)||first(record,410).trim()==='Model');
const fullEllipseSpan=(start,end)=>{
  const turn=2*Math.PI,span=end-start;
  // Keep legacy positive rounding tolerance without closing an under-turn sweep.
  return span>=turn&&span-turn<=1e-8;
};

// Common ownership is distinct from reactor references inside group-102 controls.
function placementValues(record,code){
  const result=[];let controls=0;
  for(const [field,value] of record.groups){
    if(field===1001||code===330&&!controls&&field===100&&value!=='AcDbEntity')break;
    if(field===102){if(value.trim().startsWith('{'))controls++;else if(value.trim()==='}')controls=Math.max(0,controls-1);continue;}
    if(!controls&&field===code)result.push(value);
  }
  return result;
}
// One metadata-only placement per source record. Geometry/profile admission is
// separate; ordinary block templates inherit their eventual INSERT context.
function sourceRecordPlacements(records,layouts,blocks,duplicateBlockNames,sectionStarts,skip){
  const byOwner=new Map(),byName=new Map();
  for(const layout of layouts){
    const owner=handleKey(layout.owner),name=layout.name.trim().toLowerCase();
    if(owner)byOwner.set(owner,byOwner.has(owner)?null:layout);
    byName.set(name,byName.has(name)?null:layout);
  }
  const tableBlockNames=new Map();
  for(const record of records){
    if(record.section!=='TABLES'||record.type!=='BLOCK_RECORD')continue;
    const handles=values(record,5).map(handleKey),names=values(record,2);
    for(const handle of handles)if(byOwner.has(handle))tableBlockNames.set(handle,
      handles.length===1&&names.length===1&&!tableBlockNames.has(handle)?names[0].trim().toUpperCase():null);
  }
  const containers=new Map(),validContainers=new Map();
  for(const block of blocks.values()){
    const owners=placementValues(block.source,330).map(handleKey),endOwners=block.end?placementValues(block.end,330).map(handleKey):[];
    const paper=/^\*Paper_Space\d*$/i.test(block.name)||owners.some(owner=>byOwner.has(owner));
    const valid=block.end&&/^\*Paper_Space\d*$/i.test(block.name)&&!duplicateBlockNames.has(block.name.toUpperCase())&&
      owners.length===1&&byOwner.get(owners[0])&&tableBlockNames.get(owners[0])===block.name.toUpperCase()&&
      endOwners.length<=1&&(!endOwners.length||endOwners[0]===owners[0]);
    for(const member of block.records){containers.set(member,{paper});if(valid)validContainers.set(member,owners[0]);}
  }
  const placements=new Map(),structural=new Set(['BLOCK','ENDBLK','VERTEX','SEQEND','ATTRIB','ATTDEF']);
  for(const record of records){
    if(!['ENTITIES','BLOCKS'].includes(record.section)||structural.has(record.type))continue;
    const owners=placementValues(record,330).map(handleKey),tabs=placementValues(record,410).map(value=>value.trim()),spaces=placementValues(record,67).map(value=>value.trim());
    const container=containers.get(record),knownOwner=owners.some(owner=>byOwner.has(owner));
    const claimsPaper=knownOwner||spaces.includes('1')||tabs.some(tab=>tab&&tab.toLowerCase()!=='model')||container?.paper;
    if(!claimsPaper){if(record.section==='ENTITIES')placements.set(record,'model');continue;}
    const ownerLayout=owners.length===1&&byOwner.has(owners[0])?byOwner.get(owners[0]):undefined;
    const tabLayout=tabs.length===1&&tabs[0].toLowerCase()!=='model'?byName.get(tabs[0].toLowerCase()):undefined;
    const layout=knownOwner?ownerLayout:tabLayout;
    if(!layout||owners.length>1||tabs.length>1||spaces.length>1||
      tabs.length===1&&tabs[0].toLowerCase()!==layout.name.trim().toLowerCase()||
      spaces.length===1&&spaces[0]!=='1'||
      record.section==='BLOCKS'&&container&&validContainers.get(record)!==handleKey(layout.owner)){
      placements.set(record,null);skip(record.type,'A paper record needs one unambiguous sheet with consistent owner, space and tab metadata.');continue;
    }
    placements.set(record,layout);
  }
  // POLYLINE structural children travel only with their parent. They are never
  // independent sheet objects or stranded Model records after parent routing.
  for(let i=0;i<records.length;i++){
    const parent=records[i];if(parent.type!=='POLYLINE'||!placements.has(parent))continue;
    let end=i+1;while(!sectionStarts.has(end)&&records[end]?.section===parent.section&&records[end].type==='VERTEX')end++;
    if(!sectionStarts.has(end)&&records[end]?.section===parent.section&&records[end].type==='SEQEND')end++;
    for(let j=i+1;j<end;j++)placements.set(records[j],placements.get(parent));
    i=end-1;
  }
  return {placements,verifiedPaperMembers:new WeakSet(validContainers.keys())};
}

function legacyPaperPolylineSequences(records,sectionStarts,layouts,isModelRecord=inModelSpace){
  const owners=new Set(layouts.map(layout=>handleKey(layout.owner)).filter(Boolean));
  const sequences=new Map();
  for(let index=0;index<records.length;index++){
    const parent=records[index];
    if(parent.type!=='POLYLINE'||!['ENTITIES','BLOCKS'].includes(parent.section)||
       isModelRecord(parent)||!owners.has(handleKey(first(parent,330))))continue;
    let end=index+1;
    while(!sectionStarts.has(end)&&records[end]?.section===parent.section&&records[end].type==='VERTEX')end++;
    if(end>index+1&&!sectionStarts.has(end)&&records[end]?.section===parent.section&&records[end].type==='SEQEND'){
      sequences.set(parent,records.slice(index+1,end+1));
    }
    index=end-1;
  }
  return sequences;
}

function ownedPaperPolylineSequence(parent,layout,sequence,isModelRecord=inModelSpace){
  if(!sequence||isModelRecord(parent))return;
  const owner=handleKey(layout.owner),handles=values(parent,5),owners=values(parent,330);
  const handle=handleKey(handles[0]);
  const sameTab=record=>{
    const tabs=values(record,410);
    return tabs.length<=1&&(!tabs.length||tabs[0].trim()===layout.name);
  };
  if(!owner||!handle||handles.length!==1||owners.length!==1||handleKey(owners[0])!==owner||!sameTab(parent))return;
  // Legacy children may name the POLYLINE or its paper block record.
  if(sequence.every(record=>{
    const links=values(record,330);
    const link=handleKey(links[0]);
    return links.length===1&&(link===handle||link===owner)&&sameTab(record)&&
      (record.type!=='VERTEX'||Number(first(record,70,0))===0);
  }))return sequence;
}

const straightLegacyPolylineFlags=flags=>[0,1,128,129].includes(flags);
const hasNonzeroField=(record,codes)=>record.groups.some(([code,raw])=>
  codes.includes(code)&&(!raw.trim()||Number(raw)!==0));
const hasFiniteNonzeroField=(record,codes)=>record.groups.some(([code,raw])=>{
  if(!codes.includes(code))return false;
  const value=Number(raw);
  return Number.isFinite(value)&&value!==0;
});

function lightweightClipPoints(target,paperFactor){
  const count=num(target,90);
  if(!Number.isInteger(count)||count<3||count>64||
     hasNonzeroField(target,[38,39,40,41,42,43]))return;
  const coordinates=target.groups.filter(([code])=>code===10||code===20);
  if(coordinates.length!==count*2||
     coordinates.some(([code,raw],index)=>code!==(index%2?20:10)||!raw.trim()))return;
  return Array.from({length:count},(_,index)=>({
    x:Number(coordinates[index*2][1])*paperFactor,
    y:Number(coordinates[index*2+1][1])*paperFactor,
  }));
}

function legacyClipPoints(target,layout,sequence,flags,paperFactor,isModelRecord=inModelSpace){
  if(!straightLegacyPolylineFlags(flags)||values(target,70).length!==1||
     hasNonzeroField(target,[10,20,30,38,39,40,41,42,43,75]))return;
  const children=ownedPaperPolylineSequence(target,layout,sequence,isModelRecord);
  // A validated group ends with SEQEND. Use the preceding VERTEX records for the polygon.
  if(!children||children.length<4||children.length>65)return;
  const points=[];
  for(const vertex of children.slice(0,-1)){
    if(values(vertex,10).length!==1||values(vertex,20).length!==1||
       hasNonzeroField(vertex,[30,40,41,42]))return;
    points.push({x:num(vertex,10)*paperFactor,y:num(vertex,20)*paperFactor});
  }
  return points;
}

function paperViewportClip(target,viewport,layout,frame,paperFactor,sequence,isModelRecord=inModelSpace){
  if(!['LWPOLYLINE','POLYLINE'].includes(target?.type)||isModelRecord(target))return;
  const owner=handleKey(layout.owner);
  const owned=record=>{
    const owners=values(record,330),sheet=first(record,410)?.trim();
    return owner&&owners.length===1&&handleKey(owners[0])===owner&&(!sheet||sheet===layout.name);
  };
  if(!owned(target)||!owned(viewport))return;
  try{
    const flags=num(target,70,0);
    if(!Number.isInteger(flags)||!(flags&1)||!ocs(target).standard)return;
    const points=target.type==='LWPOLYLINE'?lightweightClipPoints(target,paperFactor)
      :legacyClipPoints(target,layout,sequence,flags,paperFactor,isModelRecord);
    if(!points)return;
    const boundary=normalizeViewportBoundary(points),bounds=viewportFrameFromPoints(boundary);
    if(['x','y','width','height'].every(key=>
      Math.abs(frame[key]-bounds[key])<=1e-9*Math.max(1,Math.abs(bounds[key]))))return boundary;
  }catch{
    // A malformed clip falls back independently of the otherwise usable viewport.
  }
}

/** Import model space; recursively expand ordinary INSERTs with bounded affine transformations. */
export function importDXF(source,{sourceName='Imported DXF',createEditor=defaultCreateEditor,dwgMetadata=null,workBudget,signal}={}){
  const checkSignal=()=>{if(signal?.aborted)throw importControlError('IMPORT_ABORTED','Drawing import was canceled.','AbortError');};
  checkSignal();const maxUnits=workBudget===undefined?MAX_WORK_UNITS:workBudget?.maxUnits;
  if(!Number.isSafeInteger(maxUnits)||maxUnits<1||maxUnits>MAX_WORK_UNITS)throw importControlError('IMPORT_BUDGET_INVALID','Import work budget must be a positive safe integer at most 1000000.');
  let workUnits=0;const spendWork=(count=1)=>{checkSignal();workUnits+=count;if(workUnits>maxUnits)throw importControlError('IMPORT_WORK_LIMIT','Drawing import exceeded its work limit.');};
  const {records,header,duplicateHeaderNames,sectionStarts}=parseDXFForImport(source),warnings=new Map(),unsupported=new Map(),entities=[],layers=new Map(),blocks=new Map(),styles=new Map(),dimStyles=new Map(),handleStyles=new Map(),imageResources=[],layouts=[];let currentPaperLayout=null,currentPaperSource=null;
  const reportedPolylineWidths=new WeakSet();
  const reportedPolylineThickness=new WeakSet();
  const skippedPaperPolylines=new WeakSet();
  const reportedSpatialModelPolylines=new WeakSet();
  const warn=(key,message)=>{const old=warnings.get(key);warnings.set(key,{message,count:(old?.count??0)+1});};
  const skip=(type,message)=>{unsupported.set(type,(unsupported.get(type)??0)+1);if(message)warn(type,message);};
  const hv=name=>header[name]?.[0]?.[1];
  const insUnitsRaw=hv('$INSUNITS');
  const insUnitsMap={0:'unitless',1:'in',2:'ft',4:'mm',5:'cm',6:'m'};
  let units;
  if(insUnitsRaw===undefined){
    warn('insunits-missing','Drawing $INSUNITS is missing; falling back to unitless.');
    units='unitless';
  }else{
    const mapped=insUnitsMap[Number(insUnitsRaw)];
    if(mapped)units=mapped;
    else{
      warn('insunits-unmapped',`Drawing $INSUNITS value ${String(insUnitsRaw).trim()} is unmapped; falling back to unitless.`);
      units='unitless';
    }
  }
  // Declaration validity is checked before header entries can overwrite each other.
  const inputDXFVersion=header.$ACADVER?.find(([code])=>code===1)?.[1]??null;
  // Match only declared DXF names. An inferred layer must never capture a later
  // reference, and Unicode expansions such as ß -> SS can merge unrelated names.
  const declaredLayers=new Map();
  const layerKey=name=>name.replace(/[a-z]/g,letter=>letter.toUpperCase());
  const ensureLayer=name=>{
    if(layers.has(name))return name;
    const match=declaredLayers.get(layerKey(name));
    if(match===null)warn('ambiguous-layer','Ambiguous layer references were kept separate because declared names differ only by case.');
    else if(match!==undefined)return match;
    layers.set(name,{name,color:'#ffffff',lineweight:.25,visible:true,locked:false});
    return name;
  };
  const linetypeDefinitions=readSimpleLinetypes(records);
  const linetypeFor=(record,entity=false,report=warn)=>{
    const name=first(record,6,entity?'BYLAYER':'CONTINUOUS').trim().toUpperCase();
    if(entity&&['BYLAYER','BYBLOCK'].includes(name))return {};
    if(name==='CONTINUOUS'||Object.hasOwn(DXF_STOCK_LINETYPE_PATTERNS,name))return {linetype:name.toLowerCase()};
    const definition=linetypeDefinitions.get(name);
    if(definition){
      report('retained-linetype','Custom linetypes are retained for exchange. Supported alternating patterns display in 2D model and sheet views.');
      return {linetype:'continuous',dxfLinetype:definition.name};
    }
    report('linetype','Unsupported custom linetypes import with continuous display; native pattern definitions are not copied.');
    return {linetype:'continuous'};
  };
  const safeName=(value,fallback='Standard',report=warn)=>{const name=String(value??fallback).trim();if(!name||name.length>255||/[<>\/:;?*|=,\x00-\x1f]/.test(name)){report('resource-name','Invalid resource names were replaced.');return fallback;}return name;};
  const currentAnnotationStyle = (variable, valueCode, table) => {
    const groups = header[variable]?.filter(([code]) => code !== 999);
    if (!groups) return 'Standard';
    if (groups.length !== 1 || groups[0][0] !== valueCode) {
      warn(variable, `The source ${variable} declaration is malformed. New annotations use Standard.`);
      return 'Standard';
    }
    const name = safeName(groups[0][1]);
    if (table.has(name)) return name;
    const folded = name.toUpperCase();
    const matches = [...table.keys()].filter(styleName => styleName.toUpperCase() === folded);
    if (matches.length === 1) return matches[0];
    warn(variable, `The source ${variable} style could not be resolved. New annotations use Standard.`);
    return 'Standard';
  };
  const optionalTextHeight = (raw, minimum) => {
    if (raw === undefined || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim())) return undefined;
    const value = Number(raw);
    return Number.isFinite(value) && value >= minimum ? value : undefined;
  };
  const textSizeGroups = header.$TEXTSIZE?.filter(([code]) => code !== 999);
  const textSize = textSizeGroups?.length === 1 && textSizeGroups[0][0] === 40
    ? optionalTextHeight(textSizeGroups[0][1], Number.MIN_VALUE) : undefined;
  if (textSizeGroups && textSize === undefined) {
    warn('$TEXTSIZE', 'The source $TEXTSIZE declaration is malformed. New text uses its style height or the default.');
  }
  ensureLayer('0');styles.set('Standard',{name:'Standard',fontFamily:'Arial',defaultHeight:2.5,defaultRotation:0,widthFactor:1});
  for(const record of records.filter(r=>r.section==='TABLES')){
    if(record.type==='LAYER'){
      const name=safeName(first(record,2),'0'),flags=num(record,70,0),source=colorSource(record);
      const signed=num(record,62,7),index=Math.abs(signed);
      // ACI 7 already has adaptive paint semantics. True color takes precedence over 62.
      const indexed=source===undefined&&Number.isInteger(index)&&index>=1&&index<=255&&index!==7;
      layers.set(name,{name,color:color(record)??aciColor(signed),...(source?{colorSource:source}:{}),
        ...(indexed?{dxfColorIndex:index}:{}),lineweight:Math.max(0,num(record,370,25))/100,
        visible:signed>=0&&!(flags&1),locked:!!(flags&4),...linetypeFor(record),plot:num(record,290,1)!==0});
    }
    if(record.type==='STYLE'){
      const name=safeName(first(record,2)),file=first(record,3,'').toLowerCase().replace(/^.*[\\/]/,'');
      let fontFamily;
      try{fontFamily=canonicalFontFamily(file.replace(/\.ttf$/i,'').replace(/^times$/i,'Times New Roman').replace(/^technic_$/i,'Technic').replace(/^consola$/i,'Consolas').replace(/^segoeui$/i,'Segoe UI'));}
      catch{fontFamily=file.includes('arial')?'Arial':file.includes('consola')?'Consolas':file.includes('segoe')?'Segoe UI':'Arial';if(!/arial|consola|segoe/.test(file))warn('font','Unsupported source fonts use installed Arial; native font metrics are not retained.');}
      const rawFixedHeight=first(record,40),rawLastHeight=first(record,42);
      const fixedHeight=optionalTextHeight(rawFixedHeight,0),lastHeight=optionalTextHeight(rawLastHeight,0);
      if((rawFixedHeight!==undefined&&fixedHeight===undefined)||(rawLastHeight!==undefined&&lastHeight===undefined)){
        warn('style-height','A source STYLE contains an invalid height. Usable text heights are retained.');
      }
      styles.set(name,{name,fontFamily,defaultHeight:fixedHeight||lastHeight||2.5,defaultRotation:0,widthFactor:num(record,41,1),
        ...(fixedHeight?{dxfFixedHeight:true}:{}),...(lastHeight!==undefined?{dxfLastHeight:lastHeight}:{})});
      if(first(record,5))handleStyles.set(first(record,5).trim(),name);
    }
  }
  // The trusted DWG adapter verifies exact layer names independently.
  if(dwgMetadata===null){
    for(const name of layers.keys()){
      const key=layerKey(name);
      declaredLayers.set(key,declaredLayers.has(key)?null:name);
    }
  }
  if(dwgMetadata!==null){
    if(!dwgMetadata||!Array.isArray(dwgMetadata.layers)||dwgMetadata.layers.length>100000)throw Error('Invalid trusted DWG layer metadata.');
    const seen=new Set();for(const sourceLayer of dwgMetadata.layers){
      if(!sourceLayer||typeof sourceLayer.name!=='string'||typeof sourceLayer.visible!=='boolean'||typeof sourceLayer.locked!=='boolean'||seen.has(sourceLayer.name))throw Error('Invalid trusted DWG layer state.');seen.add(sourceLayer.name);
      const layer=layers.get(sourceLayer.name);if(!layer)throw Error('DWG layer metadata does not match the converted layer table.');
      if(layer.visible!==sourceLayer.visible||layer.locked!==sourceLayer.locked)warn('dwg-layer-state','Layer visibility and locking were restored from decoded DWG metadata because this fixed reader changes layer color signs in its DXF output.');
      layer.visible=sourceLayer.visible;layer.locked=sourceLayer.locked;
    }
    if([...layers.keys()].some(name=>!seen.has(name)))throw Error('Converted drawing contains a layer absent from DWG source metadata.');
  }
  const aboveLineTextStyles=new Set();
  dimStyles.set('Standard',{name:'Standard',textStyle:'Standard',textHeight:2.5,arrowSize:2.5,extensionOffset:1,extensionOvershoot:1.25,gap:1,precision:2,scale:1,prefix:'',suffix:''});
  for(const record of records.filter(r=>r.section==='TABLES'&&r.type==='DIMSTYLE')){
    const name=safeName(first(record,2)),post=decodeCADText(first(record,3,'<>'),true).text,parts=post.split('<>');let textStyle=handleStyles.get(first(record,340,'').trim())??'Standard';if(!styles.has(textStyle))textStyle='Standard';
    const dimensionPrecision=Math.max(0,Math.min(8,num(record,271,2))),dimensionFormat=num(record,277,2),angularFormat=num(record,275,Number(hv('$AUNITS')??0)),angularPlaces=num(record,179,-1),unitOverrides={};
    if(dimensionFormat===4)unitOverrides.fractionPrecision=dimensionPrecision;
    if(angularPlaces>=0)unitOverrides.angularPrecision=Math.max(0,Math.min(8,[1,4].includes(angularFormat)?angularPlaces-4:angularPlaces));
    if(![0,1,3].includes(angularFormat))warn('dimension-angular-display','Unsupported source dimension angle presentation follows the drawing display format.');
    const expectedLinear=({2:'decimal',3:'engineering',4:'architectural'})[dimensionFormat],drawingLinear=({2:'decimal',3:'engineering',4:'architectural'})[Number(hv('$LUNITS')??2)]??'decimal';
    if(expectedLinear&&expectedLinear!==drawingLinear)warn('dimension-linear-display','Source dimension-specific linear format follows the drawing display format; geometric measurements are retained.');
    const physicalFactor=['engineering','architectural'].includes(expectedLinear)?({0:1,1:1,2:12,4:1/25.4,5:1/2.54,6:1/.0254})[Number(hv('$INSUNITS')??0)]??1:1;
    if(Math.abs(num(record,144,1)-physicalFactor)>1e-10*Math.max(1,Math.abs(physicalFactor)))warn('dimension-measurement-factor','Source alternate dimension measurement factor is not retained; dimensions measure their original definition geometry in the assigned drawing units.');
    const movement=record.groups.filter(([code])=>code===279);
    if(movement.length===1&&/^[012]$/.test(movement[0][1].trim()))unitOverrides.textMovement=Number(movement[0][1]);
    else if(movement.length)warn('dimension-text-movement','Invalid dimension style text movement was disregarded.');
    const aboveLine=first(record,77,'0').trim()==='1'&&[73,74].every(code=>first(record,code,'0').trim()==='0');
    if(aboveLine&&(!movement.length||[0,1].includes(unitOverrides.textMovement)))aboveLineTextStyles.add(name);
    else aboveLineTextStyles.delete(name);
    const tick=num(record,142,0);dimStyles.set(name,{name,textStyle,textHeight:num(record,140,2.5),arrowSize:tick>0?tick:num(record,41,2.5),...(tick>0?{arrowType:'architectural-tick'}:{}),extensionOffset:num(record,42,1),extensionOvershoot:num(record,44,1.25),gap:num(record,147,1),precision:dimensionPrecision,...unitOverrides,scale:num(record,40,1)||1,prefix:parts.length===2?parts[0]:'',suffix:parts.length===2?parts[1]:''});
  }
  const currentTextStyle = currentAnnotationStyle('$TEXTSTYLE', 7, styles);
  const selectedTextStyle = styles.get(currentTextStyle);
  if (textSize !== undefined && !selectedTextStyle.dxfFixedHeight) selectedTextStyle.defaultHeight = textSize;
  const currentDimStyle = currentAnnotationStyle('$DIMSTYLE', 2, dimStyles);
  const scaledDimensionStyles = new Map();
  const styleNameForScaledDimension = (name, scale) => {
    if (scale === 1) return name;
    const dimensionStyle = dimStyles.get(name), textStyle = styles.get(dimensionStyle.textStyle);
    if (!textStyle.dxfFixedHeight) return name;
    const key = JSON.stringify([name, scale]);
    if (scaledDimensionStyles.has(key)) return scaledDimensionStyles.get(key);
    const height = textStyle.defaultHeight * scale;
    if (!Number.isFinite(height) || height <= 0) throw Error('Invalid fixed text height after coordinate scaling.');
    // A block transform or paper-unit conversion changes physical lengths.
    // Give the converted dimension a matching fixed STYLE without changing the original.
    let textName = `ImportedFixedText${styles.size + 1}`;
    while (styles.has(textName)) textName += 'x';
    let dimensionName = `ImportedFixedDim${dimStyles.size + 1}`;
    while (dimStyles.has(dimensionName)) dimensionName += 'x';
    styles.set(textName, {...textStyle, name: textName, defaultHeight: height});
    dimStyles.set(dimensionName, {...dimensionStyle, name: dimensionName, textStyle: textName});
    scaledDimensionStyles.set(key, dimensionName);
    return dimensionName;
  };
  let current=null;
  const seenBlockNames=new Set(),duplicateBlockNames=new Set(),physicalBlocks=[];
  for(const [index,record] of records.entries()){
    if(sectionStarts.has(index))current=null;
    if(record.section!=='BLOCKS')continue;
    if(record.type==='BLOCK'){
      const name=first(record,2,'').trim(),folded=name.toUpperCase();
      if(seenBlockNames.has(folded))duplicateBlockNames.add(folded);
      seenBlockNames.add(folded);
      current={name,base:xyz(record),flags:num(record,70,0),records:[],source:record};
      physicalBlocks.push(current);blocks.set(name,current);
    }
    else if(record.type==='ENDBLK'){
      if(current)current.end=record;
      current=null;
    }else current?.records.push(record);
  }
  const publish=entity=>{if(entities.length>=MAX_ENTITIES)throw Error('Imported drawing exceeds 100000 objects.');entities.push({id:`e${entities.length+1}`,...entity,...(currentPaperLayout?{layoutId:currentPaperLayout.id}:{})});};
  const styleFor=(record,context,report=warn)=>{const layer=ensureLayer(safeName(first(record,8,'0'),'0',report)==='0'&&context.layer?context.layer:safeName(first(record,8,'0'),'0',report)),ink=color(record,context.color),source=colorSource(record)??(num(record,62,256)===0?context.colorSource:undefined),linetype=linetypeFor(record,true,report);return{layer,...(ink?{color:ink,...(source?{colorSource:source}:{})}:{}),...linetype,...(num(record,370,-1)>=0?{lineweight:num(record,370)/100}:{})};};
  const entityLinetypeScale=record=>{
    const scale=Number(first(record,48));
    if(Number.isFinite(scale)&&scale>0&&scale!==1)return scale;
  };
  const path=(points,closed,common,{continuousLinetype,sourcePlane,explicit3D=false,dxfLinetypeScale,width}={})=>{
    const p=compact(points,closed);
    if(p.length<(closed?3:2))throw Error('Collapsed imported path.');
    if(!explicit3D&&p.every(v=>v.z===0)){
      const normal=sourcePlane?.normal;
      const reversed=normal?.z===-1&&normal.x===0&&normal.y===0;
      publish({...common,type:'PLINE',points:p.map(xy),closed,
        ...(continuousLinetype!==undefined?{continuousLinetype}:{}),...(reversed?{dxfReversedExtrusion:true}:{}),
        ...(dxfLinetypeScale!==undefined?{dxfLinetypeScale}:{}),...(width>0?{width}:{})});
      return false;
    }
    const fitsPlane=sourcePlane&&(sourcePlane.normal?polylineInObjectPlane(p,sourcePlane.normal,closed):
      horizontalPolylineElevation(p)!==undefined);
    const dxfPolyline2D=fitsPlane?sourcePlane:undefined;
    publish({...common,type:'POLY3D',points:p,closed,...(dxfPolyline2D?{dxfPolyline2D}:{}),
      ...(explicit3D&&continuousLinetype?{dxf3DContinuousLinetype:true}:{})});
    return !dxfPolyline2D;
  };
  // A mapping that keeps circles circular in world XY: returns its scale and
  // whether it reflects, or null when arcs or widths would not survive it.
  const conformalXY=(apply,a)=>{
    const o=apply(a),minus=(p,q)=>({x:p.x-q.x,y:p.y-q.y,z:(p.z??0)-(q.z??0)}),u=minus(apply({...a,x:a.x+1}),o),v=minus(apply({...a,y:a.y+1}),o),ru=Math.hypot(u.x,u.y,u.z),rv=Math.hypot(v.x,v.y,v.z);
    if(!(ru>0&&rv>0&&Number.isFinite(ru)&&Number.isFinite(rv))||Math.abs(u.z)>1e-10*ru||Math.abs(v.z)>1e-10*rv||Math.abs(ru-rv)>1e-9*Math.max(ru,rv)||Math.abs(u.x*v.x+u.y*v.y)>1e-9*ru*rv)return null;
    return{scale:ru,sign:u.x*v.y-u.y*v.x<0?-1:1};
  };
  const line=(a,b,common,dxfLinetypeScale)=>{
    if(eq(a,b))throw Error('Collapsed imported line.');
    if(a.z===0&&b.z===0)publish({...common,type:'LINE',start:xy(a),end:xy(b),
      ...(dxfLinetypeScale!==undefined?{dxfLinetypeScale}:{})});
    else publish({...common,type:'POLY3D',points:[a,b],closed:false});
  };
  const curve=(center,radius,start,sweep,isCircle,transform,common,dxfLinetypeScale)=>{
    if(!(radius>0&&Number.isFinite(radius)))throw Error('Invalid curve radius.');
    const c=transform(center),ux=transform(add(center,{x:radius,y:0,z:0})),uy=transform(add(center,{x:0,y:radius,z:0})),u={x:ux.x-c.x,y:ux.y-c.y,z:ux.z-c.z},v={x:uy.x-c.x,y:uy.y-c.y,z:uy.z-c.z},ru=Math.hypot(u.x,u.y,u.z),rv=Math.hypot(v.x,v.y,v.z),orthogonal=Math.abs(u.x*v.x+u.y*v.y+u.z*v.z)<=1e-10*ru*rv;
    if(c.z===0&&u.z===0&&v.z===0&&Math.abs(ru-rv)<=1e-10*Math.max(ru,rv)&&orthogonal){
      const style=dxfLinetypeScale===undefined?common:{...common,dxfLinetypeScale};
      if(isCircle)publish({...style,type:'CIRCLE',center:xy(c),radius:ru});
      else{const sign=u.x*v.y-u.y*v.x<0?-1:1;publish({...style,type:'ARC',center:xy(c),radius:ru,startAngle:angle(Math.atan2(u.y,u.x))+sign*start,sweepAngle:sign*sweep});}
    }else if(ru>0&&rv>0&&Number.isFinite(ru)&&Number.isFinite(rv)&&Math.abs(ru-rv)<=1e-10*Math.max(ru,rv)&&orthogonal){
      const basis={center:c,radius:ru,xAxis:mul(u,1/ru),yAxis:mul(v,1/rv)};
      publish({...common,type:isCircle?'CIRCLE3D':'ARC3D',...basis,...(isCircle?{}:{startAngle:start,sweepAngle:sweep})});
    }else{
      const count=Math.max(8,Math.ceil(Math.abs(sweep)/5)),points=Array.from({length:isCircle?count:count+1},(_,i)=>transform(add(center,{x:radius*Math.cos(radians(start+sweep*i/count)),y:radius*Math.sin(radians(start+sweep*i/count)),z:0})));
      path(points,isCircle,common);warn('tessellated-curve','Nonuniformly scaled circles/arcs are polygonal approximations with at most 5-degree angular steps.');
    }
  };
  const retainedBlocks=new Map(),examinedBlocks=new Map();
  let retainedMemberCount=0;
  const mtextSource=record=>record.groups.filter(([code])=>code===1||code===3).map(([,raw])=>raw).join('');
  const hasByBlockRuns=parsed=>parsed.paragraphs.some(paragraph=>paragraph.runs.some(run=>run.colorSource==='byblock'));
  const hasOpaqueData=record=>record.groups.some(([code])=>code===101||code===102||code===360||code>=1000);
  const decodeAnnotation=(record,common,transform,{exactSource=false,expandedBlock=false,standaloneModelSpace=false,report=warn}={})=>{
    const embedded=record.groups.findIndex(([code])=>code===101),main={...record,groups:embedded<0?record.groups:record.groups.slice(0,embedded)},basis=ocs(main),horizontal=num(main,72,0),vertical=num(main,73,0),anchor=record.type==='TEXT'&&first(main,11)!==undefined&&(![0,3,5].includes(horizontal)||vertical!==0)?xyz(main,11):xyz(main);
    const directionIndex=main.groups.findLastIndex(([code])=>code===11),rotationIndex=main.groups.findLastIndex(([code])=>code===50),rotation=record.type==='MTEXT'?num(main,50,0):radians(num(main,50,0));
    const explicitMtextDirection = record.type === 'MTEXT' && directionIndex > rotationIndex;
    // Standalone MTEXT stores its insertion and explicit baseline in WCS.
    const negativeZFrame = standaloneModelSpace && record.type === 'MTEXT'
      && basis.n.x === 0 && basis.n.y === 0 && basis.n.z < 0;
    const apply = negativeZFrame ? transform : point => transform(basis.point(point));
    const inputDirection = explicitMtextDirection ? unit(xyz(main,11)) : {x:Math.cos(rotation),y:Math.sin(rotation),z:0};
    // Convert a rotation-only baseline through the OCS. The omitted direction defaults to world +X.
    const direction = negativeZFrame && !explicitMtextDirection && rotationIndex >= 0
      ? basis.point(inputDirection) : inputDirection;
    const sourceUp = negativeZFrame ? cross(basis.n,direction) : {x:-direction.y,y:direction.x,z:0};
    const position = apply(anchor), tip = apply(add(anchor,direction)), up = apply(add(anchor,sourceUp));
    if(position.z!==0||tip.z!==0||up.z!==0)throw Error('Non-XY text is unsupported.');const hScale=exactSource?1:Math.hypot(up.x-position.x,up.y-position.y),widthScale=exactSource?1:Math.hypot(tip.x-position.x,tip.y-position.y);
    let style=safeName(first(main,7),'Standard',report);if(!styles.has(style)){style='Standard';report('missing-style','Missing annotation styles use Standard.');}
    const sourceStyle=styles.get(style),factor=(record.type==='TEXT'?num(main,41,sourceStyle.widthFactor):sourceStyle.widthFactor)*widthScale/hScale;
    if(Math.abs(factor-sourceStyle.widthFactor)>1e-12){let derived=`ImportedText${styles.size+1}`;while(styles.has(derived))derived+='x';styles.set(derived,{...sourceStyle,name:derived,widthFactor:factor});style=derived;}
    const rawContent=record.type==='MTEXT'?mtextSource(main):first(main,1,'');
    if(record.type==='TEXT'&&(horizontal!==0||vertical!==0))report('text-alignment','Source TEXT alignment uses the shared text-box metrics.');
    if(Math.abs(widthScale-hScale)>1e-10*Math.max(widthScale,hScale))report('text-nonuniform','Nonuniform text scaling cannot retain native glyph proportions.');
    const rotationRadians=exactSource?Math.atan2(direction.y,direction.x):Math.atan2(tip.y-position.y,tip.x-position.x);
    const entity={...common,type:record.type,position:xy(position),height:num(main,40)*hScale,rotation:angle(rotationRadians),style};
    if(record.type==='MTEXT'){
      // Relative controls scale naturally with base height. Absolute height
      // controls must follow a paper-unit/block scale exactly once.
      const scaledRaw=exactSource?rawContent:scaleRichTextSource(rawContent,hScale);
      const parsed=parseDXFRichText(scaledRaw,{...styles.get(style),height:entity.height});
      if(!parsed.text.trim())throw Error('Empty imported text.');
      entity.text=parsed.text;entity.richText={version:1,source:scaledRaw,attachment:num(main,71,1),lineSpacingStyle:num(main,73,1),lineSpacingFactor:num(main,44,1),...parsed.interpretation};
      entity.width=Math.max(0,num(main,41,0))*widthScale;
      if(entity.width===0){
        entity.unboundedWidth=true;
        entity.width=textLayout(entity,{textStyles:[styles.get(style)]}).width;
      }
      if (negativeZFrame) {
        report('negative-z-mtext', 'Negative-Z MTEXT is imported as editable text with its text-up direction reversed.');
      }
      if (expandedBlock) {
        const baselineX = (tip.x - position.x) / widthScale, baselineY = (tip.y - position.y) / widthScale;
        const upX = (up.x - position.x) / hScale, upY = (up.y - position.y) / hScale;
        if (baselineX * upY < baselineY * upX) {
          report('mirrored-mtext-expanded', 'Mirrored block MTEXT is imported as rotated editable text, with changed glyph orientation.');
        }
      }
      parsed.warnings.forEach(w=>report(`rich-${w}`,`MTEXT retains unsupported formatting source: ${w}.`));return{entity,byBlock:hasByBlockRuns(parsed)};
    }
    entity.text=decodeCADText(prepareDXFPercentControls(rawContent),false,{standaloneText:true}).text;
    if(!entity.text.trim())throw Error('Empty imported text.');
    const layout=textLayout(entity,{textStyles:[...styles.values()]}),c=Math.cos(radians(entity.rotation)),s=Math.sin(radians(entity.rotation));let dx=0,dy=0;
    if(record.type==='TEXT'){dx=horizontal===1||horizontal===4?-layout.width/2:horizontal===2?-layout.width:0;dy=horizontal===4||vertical===2?-.325*entity.height:vertical===3?-entity.height:vertical===1?.35*entity.height:0;}
    else{const attachment=num(main,71,1);dx=(attachment-1)%3===1?-entity.width/2:(attachment-1)%3===2?-entity.width:0;dy=Math.floor((attachment-1)/3)*layout.height/2;}
    entity.position={x:entity.position.x+dx*c-dy*s,y:entity.position.y+dx*s+dy*c};return{entity};
  };
  const byBlockDefinition=block=>{
    const name=block.name,members=block.records;
    if(members.some(member=>paperPlacements.has(member)&&paperPlacements.get(member)!=='model'))return null;
    if(!retainedBlocks.has(name)&&(retainedBlocks.size>=MAX_BLOCK_DEFINITIONS||
      retainedMemberCount+members.length>MAX_TOTAL_BLOCK_MEMBERS))return null;
    if(examinedBlocks.has(name))return examinedBlocks.get(name);
    examinedBlocks.set(name,null);
    const owner=first(block.source,330)?.trim().toUpperCase();
    if(duplicateBlockNames.has(name.toUpperCase())||block.flags!==0||!validLayerName(name)||block.base.z!==0||
      !members.length||members.length>MAX_BLOCK_MEMBERS||hasOpaqueData(block.source)||
      members.some(member=>!['MTEXT','LINE','CIRCLE','ARC','LWPOLYLINE'].includes(member.type)||hasOpaqueData(member)||
        first(member,330)?.trim().toUpperCase()!==owner))return null;

    const sources=members.map(member=>{
      spendWork();
      if(member.type!=='MTEXT')return {member};
      const raw=mtextSource(member),rawColor=first(member,62,'256').trim(),hasRGB=first(member,420)!==undefined;
      const entityByBlock=!hasRGB&&rawColor!==''&&Number(rawColor)===0;
      return {member,rawColor,hasRGB,entityByBlock,possibleByBlock:entityByBlock||/\\C0+;/.test(raw)};
    });

    // Collect diagnostics until an intact definition is used. Fallback
    // expansion emits its own warnings for the instances it actually reads.
    const diagnostics=[],report=(key,message)=>diagnostics.push([key,message]);
    const local=p=>({x:p.x-block.base.x,y:p.y-block.base.y,z:p.z});
    const entities=[];
    try{
      for(const {member,rawColor,hasRGB,entityByBlock} of sources){
        const layer=first(member,8,'0').trim();
        if(!validLayerName(layer)||!ocs(member).standard)return null;
        if(member.type!=='MTEXT'){
          let geometry;
          if (member.type === 'LINE') geometry = ownedPlanarLine(member, local, layer);
          else if (member.type === 'LWPOLYLINE') geometry = ownedPlanarPolyline(member, local, layer);
          else geometry = ownedPlanarCurve(member, local, layer);
          if(!geometry)return null;
          if (geometry.type === 'PLINE') spendWork(geometry.points.length);
          entities.push({...styleFor(member,{layer:null,color:null},report),...geometry});
          continue;
        }
        const common=styleFor(member,{layer:null,color:null},report);
        if(!hasRGB){
          if(layer==='0'&&Number(rawColor)===256)common.colorSource='bylayer';
          if(layer!=='0'&&entityByBlock)common.colorSource='byblock';
        }
        const {entity,byBlock}=decodeAnnotation(member,common,local,{exactSource:true,report});
        entities.push(entity);
      }
      const validationWork = entities.reduce((total, member) => total + (member.type === 'PLINE' ? member.points.length : 1), 0);
      const candidate={definition:{name,base:xy(block.base),entities},diagnostics,validationWork};
      examinedBlocks.set(name,candidate);
      return candidate;
    }catch(error){
      if(fatalImportErrors.has(error))throw error;
      return null;
    }
  };
  const retainByBlockReference=(reference,block)=>{
    const candidate=byBlockDefinition(block);
    if(!candidate)return false;
    const {definition,diagnostics,validationWork}=candidate;
    if(reference.scale!==1||definition.entities.length>1){
      spendWork(validationWork);
      const names=new Set(definition.entities.filter(member=>member.type==='MTEXT').map(member=>member.style));
      const textStyles=[...names].map(name=>styles.get(name));
      try{expandedInsertEntities(reference,{blocks:[definition],textStyles});}
      catch{return false;}
    }
    if(!retainedBlocks.has(block.name)){
      retainedBlocks.set(block.name,definition);
      retainedMemberCount+=definition.entities.length;
      for(const [key,message] of diagnostics)warn(key,message);
    }
    publish(reference);
    return true;
  };
  const decodeRecords=(list,context={transform:identity,layer:null,color:null,circularHatchScale:1},depth=0,ancestry=[])=>{
    if(depth>16)throw Error('Block nesting exceeds 16 levels.');
    const {transform,transformDirection=identity}=context;
    for(let i=0;i<list.length;i++){
      spendWork();const record=list[i];if(['VERTEX','SEQEND','ATTRIB','ATTDEF'].includes(record.type)){if(record.type==='ATTRIB'||record.type==='ATTDEF')skip(record.type,'Block attributes are not editable/imported annotations.');continue;}
      const placement=paperPlacements.get(record);
      if(paperPlacements.has(record)&&(placement===null||placement!=='model'&&(depth!==0||placement!==currentPaperSource)))continue;
      const common=styleFor(record,context);
      try{
        if(record.type==='LEADER'){
          if(num(record,72,0)!==0)throw Error('Spline leaders are unsupported.');const points=[];let p=null;for(const[c,raw]of record.groups){if(c===10){if(p)points.push(p);p={x:Number(raw),y:NaN,z:0};}else if(p&&c===20)p.y=Number(raw);else if(p&&c===30)p.z=Number(raw);}if(p)points.push(p);if(points.length!==num(record,76))throw Error('Leader vertex count is malformed.');const annotation=records.find(r=>first(r,5)===first(record,340)&&r.type==='MTEXT');if(!annotation)throw Error('Only text-annotated leaders are supported.');const primary=annotation.groups.findIndex(([c])=>c===101),a={...annotation,groups:primary<0?annotation.groups:annotation.groups.slice(0,primary)},content=decodeCADText(a.groups.filter(([c])=>c===1||c===3).map(([,v])=>v).join(''),true).text;if(/[\r\n]/.test(content))throw Error('Only single-line leader annotations are supported.');let style=safeName(first(a,7));if(!styles.has(style))style='Standard';const dim=dimStyles.get(safeName(first(record,3)))??dimStyles.get('Standard'),origin=transform({x:0,y:0,z:0}),up=transform({x:0,y:1,z:0}),scale=Math.hypot(up.x-origin.x,up.y-origin.y);publish({...common,type:'LEADER',points:points.map(p=>xy(transform(p))),text:content,style,height:num(a,40)*scale,arrowSize:dim.arrowSize*dim.scale*scale,arrowType:dim.arrowType??'closed-filled'});warn('leader-landing','Leader vertices and annotation text are editable; native automatic annotation gap/attachment is represented by the explicit Linecraft endpoint baseline.');continue;
        }
        if(record.type==='MTEXT'&&list.some(r=>r.type==='LEADER'&&first(r,340)===first(record,5)))continue;
        if(record.type==='VIEWPORT'){continue;}
        if(record.type==='IMAGE'){
          const def=records.find(item=>item.type==='IMAGEDEF'&&first(item,5)===first(record,340));if(!def)throw Error('IMAGE definition is missing.');const width=num(record,13,num(def,10)),height=num(record,23,num(def,20)),id=`image-${first(def,5,'resource')}`;let resource=imageResources.find(r=>r.id===id);if(!resource){const sourceName=first(def,1,'');resource={id,name:sourceName.replace(/^.*[\\/]/,'')||id,width,height,sourceName:sourceName||`${id}.jpg`};imageResources.push(resource);}
          const origin=transform(xyz(record)),zero=transform({x:0,y:0,z:0}),u=transform(mul(xyz(record,11),width)),v=transform(mul(xyz(record,12),height));publish({...common,type:'IMAGE',resourceId:id,position:xy(origin),uVector:{x:u.x-zero.x,y:u.y-zero.y},vVector:{x:v.x-zero.x,y:v.y-zero.y}});warn('image-sidecar','Raster images retain their placement and linked resource; the safe desktop resource resolver must supply the matching JPEG/PNG.');continue;
        }
        if(record.type==='LINE'){line(transform(xyz(record)),transform(xyz(record,11)),common,entityLinetypeScale(record));continue;}
        if(record.type==='CIRCLE'||record.type==='ARC'){
          const basis=ocs(record),apply=p=>transform(basis.point(p)),start=num(record,50,0),sweep=record.type==='CIRCLE'?360:((num(record,51)-start)%360+360)%360;
          curve(xyz(record),num(record,40),start,sweep,record.type==='CIRCLE',apply,common,entityLinetypeScale(record));continue;
        }
        if(record.type==='ELLIPSE'){
          const center=xyz(record),major=xyz(record,11),normal=ocs(record).n,ratio=num(record,40),start=num(record,41,0),end=num(record,42,2*Math.PI);
          const turn=2*Math.PI;
          if(!(ratio>0&&ratio<=1))throw Error('Ellipse axis ratio must be greater than zero through one.');
          if(!fullEllipseSpan(start,end)){
            const owners=placementValues(record,330);
            if(currentPaperSource&&(owners.length!==1||handleKey(owners[0])!==handleKey(currentPaperSource.owner)||record.section==='BLOCKS'&&!verifiedPaperMembers.has(record)))throw Error('A paper elliptical arc needs one known owner with matching sheet metadata.');
            if(depth!==0||dwgMetadata!==null||center.z!==0||major.z!==0||normal.x!==0||normal.y!==0||normal.z!==1){
              throw Error('Partial ellipses require a top-level World XY DXF entity.');
            }
            if(start<0||start>=turn||end<0||end>turn||start===end)throw Error('Invalid partial ellipse parameters.');
            const sweepParam=end>start?end-start:turn-start+end;
            // At top level the model transform is identity and the paper transform is a unit scale.
            const entity={...common,type:'ELLIPSE',center:xy(transform(center)),major:xy(transform(major)),ratio,startParam:start,sweepParam};
            validateEllipse(entity);publish(entity);continue;
          }
          const minor=mul(cross(normal,major),ratio),c=transform(center),a=transform(add(center,major)),b=transform(add(center,minor)),u={x:a.x-c.x,y:a.y-c.y,z:a.z-c.z},v={x:b.x-c.x,y:b.y-c.y,z:b.z-c.z};
          if(c.z===0&&u.z===0&&v.z===0){
            // Singular axes of the transformed conic retain exact ellipses even under shear.
            const s=Math.max(Math.abs(u.x),Math.abs(u.y),Math.abs(v.x),Math.abs(v.y));if(!s||!Number.isFinite(s))throw Error('Collapsed ellipse axes.');
            const ux=u.x/s,uy=u.y/s,vx=v.x/s,vy=v.y/s,qx=ux*ux+vx*vx,qy=uy*uy+vy*vy,qxy=ux*uy+vx*vy,trace=qx+qy,disc=Math.hypot(qx-qy,2*qxy),large=(trace+disc)/2,small=(ux*vy-uy*vx)**2/large,theta=.5*Math.atan2(2*qxy,qx-qy),length=s*Math.sqrt(large);
            const entity={...common,type:'ELLIPSE',center:xy(c),major:{x:length*Math.cos(theta),y:length*Math.sin(theta)},ratio:Math.sqrt(small/large)};validateEllipse(entity);publish(entity);
          }else{
            path(Array.from({length:128},(_,n)=>transform(add(center,add(mul(major,Math.cos(n*2*Math.PI/128)),mul(minor,Math.sin(n*2*Math.PI/128)))))),true,common);warn('ellipse-tessellated','Non-XY ellipses import as 128-segment spatial approximations.');
          }continue;
        }
        if(record.type==='SPLINE'){
          const flags=num(record,70,0);if(num(record,71)!==3||flags&7)throw Error('Only open, nonrational clamped cubic splines are supported.');
          const vertices=[];let vertex=null;for(const[code,raw]of record.groups){if(code===10){if(vertex)vertices.push(vertex);vertex={x:Number(raw),y:NaN,z:0};}else if(vertex&&code===20)vertex.y=Number(raw);else if(vertex&&code===30)vertex.z=Number(raw);}if(vertex)vertices.push(vertex);
          const weights=record.groups.filter(([code])=>code===41).map(([,v])=>Number(v));if(weights.some(v=>v!==1))throw Error('Rational weights are unsupported.');
          const rawKnots=record.groups.filter(([code])=>code===40).map(([,v])=>Number(v)),a=rawKnots[3],b=rawKnots.at(-4);if(!(b>a))throw Error('Invalid spline parameter range.');
          const entity={...common,type:'SPLINE',degree:3,closed:false,controlPoints:vertices.map(p=>xy(transform(p))),knots:rawKnots.map(k=>(k-a)/(b-a))};validateSpline(entity);publish(entity);continue;
        }
        if(record.type==='HATCH'){
          const marker=record.groups.findIndex(([code,value])=>code===100&&value==='AcDbHatch'),hatch={type:'HATCH',groups:record.groups.slice(marker+1)};
          if(marker>=0&&!(num(hatch,92,0)&2)){
            const owners=placementValues(record,330);
            if(currentPaperSource&&(owners.length!==1||handleKey(owners[0])!==handleKey(currentPaperSource.owner)||record.section==='BLOCKS'&&!verifiedPaperMembers.has(record)))throw Error('A circular paper HATCH needs one known owner with matching sheet metadata.');
            if(currentPaperLayout&&(depth!==0||dwgMetadata!==null))throw Error('Circular paper HATCH requires a top-level ordinary DXF entity.');
            if(record.groups.filter(([code,value])=>code===100&&value==='AcDbHatch').length!==1||!(context.circularHatchScale>0&&Number.isFinite(context.circularHatchScale)))throw Error('Circular HATCH requires a circle-preserving model transform or a top-level DXF sheet.');
            const source=circularHatchBoundary(hatch.groups),center=xy(transform(source.center)),radius=source.radius*context.circularHatchScale;
            if(!(radius>0&&Number.isFinite(radius))||!Number.isFinite(center.x)||!Number.isFinite(center.y))throw Error('Circular HATCH transform is out of range.');
            publish({...common,type:'HATCH',boundary:{type:'CIRCLE',center,radius},pattern:'solid',angle:0,spacing:1,origin:center});warn('hatch-circle-import','Supported circular solid hatches retain analytic nonassociative boundaries.');continue;
          }
          const solid=num(record,70,0);
          if(![0,1].includes(solid)||num(record,91)!==1||!(num(record,92,0)&2))throw Error('Only hatches with one straight polyline boundary are supported here.');
          const begin=record.groups.findIndex(([code])=>code===92),end=record.groups.findIndex(([code],index)=>index>begin&&code===97),groups=record.groups.slice(begin+1,end<0?undefined:end),loop={type:'HATCH-boundary',groups};
          if(num(loop,73,0)!==1||groups.some(([code,raw])=>code===42&&Number(raw)!==0))throw Error('Open or curved hatch loops are unsupported.');
          const points=[];let vertex=null;for(const[code,raw]of groups){if(code===10){if(vertex)points.push(vertex);vertex={x:Number(raw),y:NaN,z:0};}else if(vertex&&code===20)vertex.y=Number(raw);}if(vertex)points.push(vertex);
          if(points.length!==num(loop,93)||points.length<3||points.length>4096)throw Error('Malformed hatch boundary or exceeds the 4096-vertex limit.');
          // Remove only exact zero-length source edges, before any OCS/block transform.
          const boundary=compact(points,true),basis=ocs(record),elevation=num(record,30,0);
          const map=p=>xy(transform(basis.point({...p,z:elevation}))),polygon=boundary.map(map);
          triangulatePolygon(polygon);
          let settings={pattern:'solid',angle:0,spacing:1,origin:polygon[0]};
          if(!solid){
            if([91,92,97].some(code=>record.groups.filter(([group])=>group===code).length!==1))throw Error('Patterned HATCH requires exactly one declared and encoded loop.');
            if(!basis.standard||elevation!==0||end<0||num(record,97)!==0)throw Error('Patterned HATCH requires a nonassociative +Z boundary at zero elevation.');
            settings=continuousHatchPattern(record,record.groups.slice(end+1),map);
          }
          if(boundary.length!==points.length)warn('hatch-redundant-vertices',`Exact duplicate adjacent/closing vertices were removed from straight ${solid?'solid':'patterned'} HATCH boundaries; all other vertices were retained.`);
          publish({...common,type:'HATCH',boundary:{type:'PLINE',points:polygon,closed:true},...settings});
          if(solid)warn('hatch-import','Supported solid hatches retain captured nonassociative boundaries.');
          else warn('hatch-pattern-import','Supported continuous patterned hatches retain captured nonassociative boundaries and pattern phase.');
          continue;
        }
        if(record.type==='LWPOLYLINE'||record.type==='POLYLINE'){
          const flags=num(record,70,0),closed=!!(flags&1),basis=ocs(record),vertices=[];
          let hasWidth;
          if(record.type==='LWPOLYLINE'){
            hasWidth=hasFiniteNonzeroField(record,[40,41,43]);
            let vertex=null;for(const[code,raw]of record.groups){if(code===10){if(vertex)vertices.push(vertex);vertex={x:Number(raw),y:NaN,z:num(record,38,0),bulge:0};}else if(vertex&&code===20)vertex.y=Number(raw);else if(vertex&&code===42)vertex.bulge=Number(raw);}if(vertex)vertices.push(vertex);
          }else{
            const legacy2D=!(flags&(8|16|64));
            hasWidth=legacy2D&&hasFiniteNonzeroField(record,[40,41]);
            while(list[i+1]?.type==='VERTEX'){
              const child=list[++i];
              if(flags&64){vertices.push({record:child});continue;}
              const p=xyz(child);
              if(!(flags&8))p.z=num(record,30,0);
              vertices.push({...p,bulge:num(child,42,0)});
              if(legacy2D&&!hasWidth)hasWidth=hasFiniteNonzeroField(child,[40,41]);
            }
            if(list[i+1]?.type==='SEQEND')i++;
            if(flags&64){
              const points=vertices.filter(v=>!(num(v.record,70,0)&128)||num(v.record,70,0)&64).map(v=>transform(xyz(v.record))),faces=vertices.filter(v=>num(v.record,70,0)&128&&!(num(v.record,70,0)&64)).map(v=>[71,72,73,74].map(code=>Math.abs(num(v.record,code,0))-1).filter(index=>index>=0));
              publish({...common,type:'MESH',vertices:points,faces});continue;
            }
            if(flags&16){skip('POLYLINE-mesh','Legacy rectangular polygon meshes are not decoded.');continue;}
          }
          if(vertices.some(v=>!['x','y','z','bulge'].every(key=>Number.isFinite(v[key]))))throw Error('Malformed polyline vertex.');
          const legacy3D=record.type==='POLYLINE'&&!!(flags&8);
          // One constant LWPOLYLINE width (code 43, or equal 40/41 on every vertex) is kept.
          let constantWidth;
          if(record.type==='LWPOLYLINE'&&hasWidth){
            const given=code=>record.groups.filter(([group])=>group===code).map(([,raw])=>Number(raw)),overall=given(43),start=given(40),end=given(41),values=[...overall,...start,...end];
            const complete=overall.length===1&&!start.length&&!end.length||!overall.length&&start.length===vertices.length&&end.length===vertices.length;
            if(complete&&values.every(value=>Number.isFinite(value)&&value>=0&&value===values[0]))constantWidth=values[0];
          }
          let widthKept=false;
          const hasThickness=!legacy3D&&hasFiniteNonzeroField(record,[39]);
          const apply=legacy3D?transform:p=>transform(basis.point(p));
          const bulged=vertices.some(vertex=>vertex.bulge);
          const projected=currentPaperLayout||!bulged?vertices.map(apply):null;
          if(currentPaperLayout){
            const arc=vertices.find((vertex,index)=>vertex.bulge&&(closed||index+1<vertices.length));
            if(polylineLeavesSheet(projected,apply,arc?.z)){
              if(!skippedPaperPolylines.has(record)){
                skippedPaperPolylines.add(record);
                skip(record.type);
                warn('paper-polyline-plane','Paper-space polylines outside the sheet plane were skipped.');
              }
              continue;
            }
          }
          const entityCount=entities.length;
          try{
            if(!bulged){
              const explicit3D=legacy3D&&!currentPaperLayout;
              const continuousLinetype=!legacy3D||explicit3D?(flags&128)!==0:undefined;
              const preservePlane=!currentPaperLayout&&!legacy3D&&
                (record.type==='LWPOLYLINE'||(flags&6)===0);
              const normal=preservePlane?transformedPolylineNormal(basis,transformDirection):undefined;
              const standard=normal?.x===0&&normal.y===0&&normal.z===1;
              const sourcePlane=normal?{continuousLinetype,...(standard?{}:{normal})}:undefined;
              const supportsLinetypeScale=record.type==='LWPOLYLINE'||
                (currentPaperLayout?!legacy3D:straightLegacyPolylineFlags(flags));
              const dxfLinetypeScale=supportsLinetypeScale?entityLinetypeScale(record):undefined;
              const widthMapping=constantWidth>0&&!legacy3D?conformalXY(apply,vertices[0]):null,width=widthMapping?constantWidth*widthMapping.scale:undefined;
              const normalizedSpatial=path(projected,closed,common,{continuousLinetype,sourcePlane,explicit3D,dxfLinetypeScale,width});
              widthKept=width>0&&entities.length>entityCount&&entities.at(-1)?.type==='PLINE';
              if(normalizedSpatial&&!legacy3D&&!currentPaperLayout&&!reportedSpatialModelPolylines.has(record)){
                reportedSpatialModelPolylines.add(record);
                warn('model-polyline-spatial','2D model polylines outside the XY plane were imported as 3D paths with their world coordinates.');
                if(continuousLinetype)warn('model-polyline-generation','The continuous linetype setting was omitted from converted 2D model polylines.');
              }
              continue;
            }
            // A flat LWPOLYLINE keeps its arcs as one PLINE with bulges when the
            // mapping keeps circles circular; anything else is split as before.
            if(record.type==='LWPOLYLINE'&&vertices.every(vertex=>vertex.z===vertices[0].z)){
              const mapping=conformalXY(apply,vertices[0]),mapped=mapping?vertices.map(apply):null,count=vertices.length;
              const distinct=mapped&&mapped.every((p,n)=>p.z===0&&(n===0||!eq(mapped[n-1],p)))&&!(closed&&eq(mapped[0],mapped.at(-1)));
              const arcsValid=distinct&&vertices.every((vertex,n)=>{if(!vertex.bulge||!closed&&n===count-1)return true;const q=mapped[(n+1)%count],d=Math.hypot(q.x-mapped[n].x,q.y-mapped[n].y),r=d*(1+vertex.bulge*vertex.bulge)/(4*Math.abs(vertex.bulge));return Number.isFinite(r)&&r>0&&Number.isFinite(mapped[n].x+r)&&Number.isFinite(mapped[n].y+r);});
              if(arcsValid&&count>=(closed?3:2)){
                const dxfLinetypeScale=entityLinetypeScale(record),width=constantWidth>0?constantWidth*mapping.scale:undefined;
                publish({...common,type:'PLINE',points:mapped.map(xy),closed,bulges:vertices.map((vertex,n)=>closed||n<count-1?(mapping.sign*vertex.bulge||0):0),continuousLinetype:(flags&128)!==0,
                  ...(dxfLinetypeScale!==undefined?{dxfLinetypeScale}:{}),...(width>0?{width}:{})});
                widthKept=width>0;continue;
              }
            }
            for(let n=0;n<(closed?vertices.length:vertices.length-1);n++){
              const a=vertices[n],b=vertices[(n+1)%vertices.length],bulge=a.bulge;if(!bulge){line(apply(a),apply(b),common);continue;}
              if(a.z!==b.z)throw Error('Nonplanar bulged path.');const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(!d)throw Error('Collapsed bulged segment.');
              const offset=d*(1-bulge*bulge)/(4*bulge),c={x:(a.x+b.x)/2-dy/d*offset,y:(a.y+b.y)/2+dx/d*offset,z:a.z};curve(c,d*(1+bulge*bulge)/(4*Math.abs(bulge)),angle(Math.atan2(a.y-c.y,a.x-c.x)),angle(4*Math.atan(bulge)),false,apply,common);
            }
            warn('bulged-polyline','Bulged polylines import as individual analytic line/arc segments.');continue;
          }finally{
            // A bulged path can publish a segment before a later segment is rejected.
            // Repeated block instances share the same source record.
            const published=entities.length>entityCount;
            if(published&&hasWidth&&!widthKept&&!reportedPolylineWidths.has(record)){
              reportedPolylineWidths.add(record);
              warn('polyline-geometric-width','Polyline geometric widths were omitted.');
            }
            if(published&&hasThickness&&!reportedPolylineThickness.has(record)){
              reportedPolylineThickness.add(record);
              warn('polyline-thickness','Polyline extrusion thickness was omitted.');
            }
          }
        }
        if(record.type==='3DFACE'||record.type==='SOLID'||record.type==='TRACE'){
          const basis=ocs(record),p=[10,11,12,13].map(code=>record.type==='3DFACE'?transform(xyz(record,code)):transform(basis.point(xyz(record,code))));
          if(record.type!=='3DFACE'){[p[2],p[3]]=[p[3],p[2]];}else if(num(record,70,0))warn('face-hidden-edges','Source face edge invisibility is not retained in wireframe display.');const vertices=compact(p,true);
          if(currentPaperLayout&&record.type==='SOLID'&&record.groups.filter(([code])=>code===39).every(([,value])=>String(value).trim()!==''&&Number.isFinite(Number(value))&&Number(value)===0)&&vertices.every(point=>point.z===0)){
            // Defer polygon validation to the final document check, so a bad
            // paper fill rejects the import rather than becoming a skipped item.
            const points=vertices.map(({x,y})=>({x,y}));publish({...common,type:'HATCH',boundary:{type:'PLINE',points,closed:true},pattern:'solid',angle:0,spacing:1,origin:points[0]});
            warn('paper-solid-import','Planar zero-thickness paper SOLIDs import as nonassociative solid fills.');continue;
          }
          publish({...common,type:'MESH',vertices,faces:[vertices.map((_,index)=>index)]});continue;
        }
        if(record.type==='INSERT'){
          const name=first(record,2,'').trim(),block=blocks.get(name);if(!block){skip('INSERT-missing','An INSERT references a missing block.');continue;}if(block.flags&4){skip('INSERT-xref','External reference files are not followed or loaded.');continue;}if(ancestry.includes(name))throw Error('Cyclic block references.');
          const basis=ocs(record),position=basis.point(xyz(record)),sx=num(record,41,1),sy=num(record,42,1),sz=num(record,43,1),degrees=num(record,50,0),columns=num(record,70,1),rows=num(record,71,1);
          if(!sx||!sy||!sz||!Number.isInteger(columns)||!Number.isInteger(rows)||columns<1||rows<1||columns*rows>10000)throw Error('Invalid block scale or array.');
          if(depth===0&&currentPaperLayout===null&&basis.standard&&position.z===0&&
            sx>0&&sx===sy&&sx===sz&&columns===1&&rows===1&&first(record,66,'0').trim()==='0'&&list[i+1]?.type!=='ATTRIB'&&
            !hasOpaqueData(record)&&(first(record,420)!==undefined||num(record,62,256)!==0)){
            const reference={...common,type:'INSERT',blockName:name,position:xy(position),scale:sx,rotation:degrees};
            if(retainByBlockReference(reference,block))continue;
          }
          const rotation=radians(degrees),c=Math.cos(rotation),s=Math.sin(rotation);
          const orient=(x,y,z)=>add(add(mul(basis.a,x*c-y*s),mul(basis.b,x*s+y*c)),mul(basis.n,z));
          const applyDirection=p=>transformDirection(orient(p.x*sx,p.y*sy,p.z*sz));
          for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
            spendWork();
            const apply=p=>{
              const x=(p.x-block.base.x)*sx+column*num(record,44,0);
              const y=(p.y-block.base.y)*sy+row*num(record,45,0);
              const z=(p.z-block.base.z)*sz;
              return transform(add(position,orient(x,y,z)));
            };
            // Preserve the admitted scale without subtracting offset endpoints.
            const circularHatchScale=basis.standard&&position.z===0&&block.base.z===0&&Math.abs(sx)===Math.abs(sy)?context.circularHatchScale*Math.abs(sx):undefined;
            decodeRecords(block.records,{transform:apply,transformDirection:applyDirection,
              layer:common.layer,color:common.color??layers.get(common.layer)?.color,
              colorSource:common.colorSource??layers.get(common.layer)?.colorSource,circularHatchScale},depth+1,[...ancestry,name]);
          }
          warn('block-expanded','Ordinary blocks are expanded into editable primitives; block identities and attributes are not retained.');continue;
        }
        if(record.type==='TEXT'||record.type==='MTEXT'){
          const {entity,byBlock}=decodeAnnotation(record,common,transform,{
            expandedBlock:depth>0&&dwgMetadata===null,
            standaloneModelSpace:depth===0&&!currentPaperLayout,
          });
          if(depth>0&&byBlock){
            warn('rich-byblock-expanded','MTEXT ByBlock text uses adaptive ink after ordinary DXF block expansion removes the insertion context. The inline color code is retained.');
          }
          publish(entity);continue;
        }
        if(record.type==='DIMENSION'){
          const flags=num(record,70),manualText=hasManualLinearDimensionText(flags);
          const kind=({0:'linear',1:'aligned',3:'diameter',4:'radius',5:'angular'})[flags&7];
          const obliqueGroups=record.groups.filter(([code])=>code===52);
          let obliqueAngle, orientation=1;
          if(obliqueGroups.length){
            const value=obliqueGroups[0][1].trim();
            obliqueAngle=Number(value);
            if(obliqueGroups.length!==1||!value||!Number.isFinite(obliqueAngle)||!['linear','aligned'].includes(kind))throw importControlError('DXF_DIMENSION_OBLIQUE','DXF dimension group 52 requires one finite angle on a linear or aligned dimension.');
            if(obliqueAngle!==0&&obliqueAngle%180===0)throw importControlError('DXF_DIMENSION_OBLIQUE','DXF dimension group 52 makes the extension lines parallel to the dimension line.');
          }
          if(!kind){const block=blocks.get(first(record,2,''));if(block){decodeRecords(block.records,context,depth+1,ancestry);warn('dimension-exploded','Unsupported dimension types import as cached picture primitives.');}else skip('DIMENSION','Dimension subtype has no supported definition or picture block.');continue;}
          let style=safeName(first(record,3));if(!dimStyles.has(style)){
            if(manualText)throw Error('Manual dimension text references a missing dimension style.');
            style='Standard';
          }
          const textMovement=dimStyles.get(style).textMovement??0;
          if(manualText&&textMovement!==2&&!aboveLineTextStyles.has(style))throw Error('Manual dimension text requires free movement (DIMTMOVE=2) or a supported above-line style with DIMTMOVE 0 or 1.');
          const base=xyz(record), origin=transform(base),xAxis=transform(add(base,{x:1,y:0,z:0})),yAxis=transform(add(base,{x:0,y:1,z:0}));
          const xVector={x:xAxis.x-origin.x,y:xAxis.y-origin.y,z:xAxis.z-origin.z}, yVector={x:yAxis.x-origin.x,y:yAxis.y-origin.y,z:yAxis.z-origin.z};
          const sx=Math.hypot(xVector.x,xVector.y), sy=Math.hypot(yVector.x,yVector.y);
          const planar=origin.z===0&&xAxis.z===0&&yAxis.z===0&&Math.abs(sx-sy)<=1e-10*Math.max(sx,sy);
          if(obliqueAngle!==undefined||manualText){
            const x=mul(xVector,1/sx),y=mul(yVector,1/sy);
            if(!planar||!sx||!sy||Math.abs(x.x*y.x+x.y*y.y)>1e-10||num(record,210,0)!==0||num(record,220,0)!==0||num(record,230,1)<=0){
              if(manualText)throw Error('Manual dimension text requires a +Z drawing plane and a uniform orthogonal transform.');
              throw importControlError('DXF_DIMENSION_OBLIQUE','DXF dimension group 52 requires a +Z drawing plane and a uniform orthogonal transform.');
            }
            orientation=Math.sign(cross(x,y).z);
          }
          if(!planar)throw Error('Nonplanar/nonuniform dimension is unsupported.');
          if(depth>0)style=styleNameForScaledDimension(style,sx);
          else if(currentPaperLayout?.plotSettings.sourcePaperUnits==='in')style=styleNameForScaledDimension(style,25.4);
          const entity={...common,type:'DIMENSION',kind,placement:xy(origin),style,scale:sx};
          if(['linear','aligned','angular'].includes(kind)){entity.p1=xy(transform(xyz(record,13)));entity.p2=xy(transform(xyz(record,14)));if(kind==='angular')entity.vertex=xy(transform(xyz(record,15)));if(kind==='linear')entity.axisAngle=orientation*num(record,50,0)+angle(Math.atan2(xVector.y,xVector.x));}
          else{const opposite=transform(xyz(record,15)),center=kind==='radius'?origin:mul(add(origin,opposite),.5);entity.center=xy(center);entity.radius=Math.hypot(opposite.x-center.x,opposite.y-center.y);entity.placement=xy(opposite);}
          if(obliqueAngle!==undefined)entity.obliqueAngle=orientation*obliqueAngle;
          if(manualText){
            entity.textMidpoint=manualDimensionText(record,transform);
            if(textMovement===0&&!dimensionTextGuideOnLine(entity))throw Error('The DIMTMOVE=0 text guide must lie on the dimension line.');
          }
          const override=decodeCADText(first(record,1,'')).text;if(override&&override!=='<>')entity.textOverride=override;publish(entity);warn('dimension-layout','Imported dimensions retain nonassociative definitions; native automatic label layout may differ.');continue;
        }
        if(record.type==='POINT'){skip('POINT','Standalone points are unsupported.');continue;}
        skip(record.type,`Unsupported ${record.type} objects were not imported.`);
      }catch(error){
        if(fatalImportErrors.has(error)||/nesting exceeds|Cyclic block|exceeds 100000/.test(error.message))throw error;
        if(record.type==='DIMENSION'&&hasManualLinearDimensionText(Number(first(record,70))))throw importControlError('DXF_DIMENSION_TEXT_POSITION',`DXF manual dimension text could not be preserved. ${error.message}`);
        if(record.type==='DIMENSION'&&record.groups.some(([code])=>code===52))throw importControlError('DXF_DIMENSION_OBLIQUE',`DXF dimension group 52 could not be preserved. ${error.message}`);
        skip(record.type,`Some ${record.type} objects cannot be represented: ${error.message}`);
      }
    }
  };
  // Paper geometry is owned by its persisted block record, including inactive
  // layouts stored in BLOCKS. Do not relocate it to Model or invent geometry.
  const layoutRecords=records.filter(r=>r.type==='LAYOUT').map(record=>{const split=record.groups.findIndex(([c,v])=>c===100&&v==='AcDbLayout'),plot={...record,groups:record.groups.slice(0,split)},layout={...record,groups:record.groups.slice(split+1)};return{record,plot,layout,name:first(layout,1,''),owner:layout.groups.filter(([c])=>c===330).at(-1)?.[1],order:num(layout,71,0)};}).filter(r=>r.name&&r.name!=='Model').sort((a,b)=>a.order-b.order);
  const {placements:paperPlacements,verifiedPaperMembers}=sourceRecordPlacements(records,layoutRecords,physicalBlocks,duplicateBlockNames,sectionStarts,skip);
  const isModelRecord=record=>paperPlacements.has(record)?paperPlacements.get(record)==='model':inModelSpace(record);
  const modelRecords=records.filter(isModelRecord);
  decodeRecords(modelRecords);
  const legacySequences=layoutRecords.length?legacyPaperPolylineSequences(records,sectionStarts,layoutRecords,isModelRecord):new Map();
  const isModelViewportId=id=>Number.isSafeInteger(id)&&id>1;
  const clipTargets=layoutRecords.length?viewportClipTargets(records):new Map();
  const acceptedViewportIds=new Set();
  let viewportLayers=[],hasUsableLayout=false;
  let activePaperSource,activePaperId,activeModelViewportId;
  const tileMode=header.$TILEMODE?.filter(([code])=>code!==999);
  const explicitTileMode=!duplicateHeaderNames.has('$TILEMODE')&&
    tileMode?.length===1&&tileMode[0][0]===70?tileMode[0][1].trim():null;
  if(explicitTileMode==='0'){
    const blockRecords=records.filter(record=>record.section==='TABLES'&&record.type==='BLOCK_RECORD');
    const activeBlocks=blockRecords.filter(record=>first(record,2,'').trim().toUpperCase()==='*PAPER_SPACE');
    if(activeBlocks.length===1){
      const handleOf=record=>first(record,5,'').trim().toUpperCase();
      const activeOwner=handleOf(activeBlocks[0]);
      const matchingLayouts=layoutRecords.filter(layout=>layout.owner?.trim().toUpperCase()===activeOwner);
      if(activeOwner&&matchingLayouts.length===1&&blockRecords.filter(record=>handleOf(record)===activeOwner).length===1){
        activePaperSource=matchingLayouts[0];
      }
    }
  }
  for(const sourceLayout of layoutRecords){
    const owned=records.filter(r=>{
      if(paperPlacements.has(r))return !['VERTEX','SEQEND','ATTRIB','ATTDEF'].includes(r.type)&&paperPlacements.get(r)===sourceLayout;
      if(dwgMetadata===null)return false;
      return ['ENTITIES','BLOCKS'].includes(r.section)&&!['BLOCK','ENDBLK','VERTEX','SEQEND'].includes(r.type)&&
        ((sourceLayout.owner&&first(r,330)===sourceLayout.owner)||first(r,410)===sourceLayout.name);
    });
    const paperRecords=owned.filter(r=>r.type!=='VIEWPORT'),viewports=owned.filter(r=>r.type==='VIEWPORT');
    // The overall navigation viewport alone does not supply a model view.
    if(!paperRecords.length&&!viewports.some(viewport=>isModelViewportId(num(viewport,69,1))))continue;
    if(layouts.length>=32)throw Error('Imported drawing exceeds 32 paper layouts.');
    const activeViewport=sourceLayout===activePaperSource?activeOwnedViewport(sourceLayout,viewports,records):null;
    const inch=num(sourceLayout.plot,72,1)===0,paperFactor=inch?25.4:1,sourceWidth=num(sourceLayout.plot,44,420),sourceHeight=num(sourceLayout.plot,45,297),media=first(sourceLayout.plot,4,''),canonical=/ARCH_D_\(36\.00_x_24\.00_Inches\)/i.test(media)&&Math.abs(sourceWidth-914.4)<.001&&Math.abs(sourceHeight-609.6)<.001;
    const width=canonical?914.4:sourceWidth,height=canonical?609.6:sourceHeight,marginsMm={left:num(sourceLayout.plot,40,0),bottom:num(sourceLayout.plot,41,0),right:num(sourceLayout.plot,42,0),top:num(sourceLayout.plot,43,0)},originMm={x:num(sourceLayout.plot,46,0),y:num(sourceLayout.plot,47,0)},layout={id:`layout${layouts.length+1}`,name:safeName(sourceLayout.name,`Imported sheet ${layouts.length+1}`),paper:{size:'Custom',orientation:width>=height?'landscape':'portrait',widthMm:width,heightMm:height},entities:[],viewports:[],plotSettings:{marginsMm,originMm,renderOffsetMm:{x:marginsMm.left+originMm.x,y:marginsMm.bottom+originMm.y},sourcePaperUnits:inch?'in':'mm',sourceMediaMm:{width:sourceWidth,height:sourceHeight},deviceName:first(sourceLayout.plot,2,''),mediaName:media}};currentPaperLayout=layout;currentPaperSource=sourceLayout;
    const paperContext={transform:p=>mul(p,paperFactor),layer:null,color:null,circularHatchScale:dwgMetadata===null?paperFactor:undefined};
    const hasClips=viewports.some(viewport=>clipTargets.has(viewport)),consumedClips=new Set();
    const owner=handleKey(sourceLayout.owner);
    const sharedLayoutOwner=layoutRecords.some(layout=>layout!==sourceLayout&&handleKey(layout.owner)===owner);
    const decodePaper=()=>{
      const recordsForSheet=paperRecords.flatMap(record=>{
        if(consumedClips.has(record))return [];
        if(record.type!=='POLYLINE')return [record];
        const flags=Number(first(record,70,0));
        if(!straightLegacyPolylineFlags(flags)){
          skip('POLYLINE','Unsupported legacy paper polyline type.');
          return [];
        }
        const children=!sharedLayoutOwner&&ownedPaperPolylineSequence(record,sourceLayout,legacySequences.get(record),isModelRecord);
        if(children)return [record,...children];
        skip('POLYLINE','A legacy paper polyline has no complete owned vertex sequence.');
        return [];
      });
      decodeRecords(recordsForSheet,paperContext);
    };
    if(!hasClips)decodePaper();
    let retainForReplacement=false;
    for(const viewport of viewports){
      const sourceViewportId=num(viewport,69,1);
      if(sourceViewportId===1){warn('overall-paper-viewport','The overall paper navigation viewport is represented by the layout itself and written as one overall viewport on export.');continue;}
      if(!paperRecords.length&&!isModelViewportId(sourceViewportId)){
        skip('VIEWPORT','A paper viewport without a valid model viewport ID was skipped.');
        continue;
      }
      if(layout.viewports.length>=16)throw Error('Imported layout exceeds 16 model viewports.');
      const canReplace=isModelViewportId(sourceViewportId);
      try{
        const readSize=(code,name)=>{
          const value=canReplace?Number(first(viewport,code)):num(viewport,code);
          if(canReplace&&(!Number.isFinite(value)||value<=0))throw Error(name+' (DXF group '+code+') must be positive and finite.');
          return value;
        };
        const center=xyz(viewport),w=readSize(40,'Paper-space width')*paperFactor,h=readSize(41,'Paper-space height')*paperFactor,viewHeight=readSize(45,'Model-space view height');
        const normal=unit({x:num(viewport,16,0),y:num(viewport,26,0),z:num(viewport,36,1)},
          canReplace?'View direction (DXF groups 16, 26 and 36) must be finite and nonzero.':undefined);
        const yaw=angle(Math.atan2(normal.y,normal.x)),pitch=angle(Math.asin(normal.z)),roll=num(viewport,51,0);
        const cy=Math.cos(radians(yaw)),sy=Math.sin(radians(yaw)),cp=Math.cos(radians(pitch)),sp=Math.sin(radians(pitch)),cr=Math.cos(radians(roll)),sr=Math.sin(radians(roll));
        const right={x:-sy*cr-cy*sp*sr,y:cy*cr-sy*sp*sr,z:cp*sr};
        const up={x:-cy*sp*cr+sy*sr,y:-sy*sp*cr-cy*sr,z:cp*cr};
        const target={x:num(viewport,17,0),y:num(viewport,27,0),z:num(viewport,37,0)};
        const viewCenter={x:num(viewport,12,0),y:num(viewport,22,0),z:0};
        const top=Math.abs(normal.x)<1e-12&&Math.abs(normal.y)<1e-12&&normal.z>0&&roll===0;
        const modelCenter=add(target,top?viewCenter:add(mul(right,viewCenter.x),mul(up,viewCenter.y)));
        const scaleDenominator=modelUnitMillimeters({units})*viewHeight/h;
        const frame={x:center.x*paperFactor-w/2,y:center.y*paperFactor-h/2,width:w,height:h},frozenLayers=viewport.groups.filter(([c])=>c===331).map(([,handle])=>records.find(r=>r.type==='LAYER'&&first(r,5)===handle)).filter(Boolean).map(r=>safeName(first(r,2),'0')),view={id:`viewport-${first(viewport,5,`${layout.id}-${layout.viewports.length+1}`)}`,frame,modelCenter,scaleDenominator,locked:!!(num(viewport,90,0)&16384),frozenLayers,layer:ensureLayer(safeName(first(viewport,8,'0'),'0')),workspace:top?'2d':'3d',camera3d:{yaw:top?-90:yaw,pitch:top?90:pitch,roll,mode:top?'top':'custom',projection:'orthographic'},plotBorder:false};
        let consumedClip;
        const viewportWarnings=[];
        if(clipTargets.has(viewport)){
          const target=clipTargets.get(viewport);
          const boundary=!sharedLayoutOwner&&isModelViewportId(sourceViewportId)&&paperRecords.includes(target)
            ?paperViewportClip(target,viewport,sourceLayout,frame,paperFactor,legacySequences.get(target),isModelRecord):null;
          if(boundary){
            view.boundary=boundary;
            const outlineWarnings=[];
            const {layer:clipLayer,color,colorSource,lineweight,linetype,dxfLinetype}=styleFor(target,paperContext,(...warning)=>outlineWarnings.push(warning));
            const layerStyle=layers.get(clipLayer),plots=layerStyle.plot!==false;
            const hasPattern=dxfLinetype||(!linetype&&layerStyle.dxfLinetype)||entityLinetypeScale(target)!==undefined;
            if(!plots||clipLayer===view.layer&&!hasPattern){
              consumedClip=target;
              viewportWarnings.push(...outlineWarnings);
              if(plots)Object.assign(view,{plotBorder:true,color,colorSource,lineweight,linetype});
            }else viewportWarnings.push(['viewport-clip-outline','The viewport clip was restored and its plotted outline was retained as paper geometry.']);
          }else viewportWarnings.push(['viewport-clip','A viewport clipping boundary could not be restored. The viewport uses its rectangular frame. Any available outline follows ordinary paper import.']);
        }
        if(canReplace){
          if(viewportLayers.length!==layers.size)viewportLayers=[...layers.values()];
          normalizePaperViewport(view,layout.paper,viewportLayers,normalizeCamera3D);
          if(acceptedViewportIds.has(view.id))throw Error('Viewport handle (DXF group 5) duplicates another viewport.');
          acceptedViewportIds.add(view.id);
        }
        // The clip remains ordinary paper content until its viewport is accepted.
        if(consumedClip)consumedClips.add(consumedClip);
        for(const warning of viewportWarnings)warn(...warning);
        layout.viewports.push(view);
        if(viewport===activeViewport&&isModelViewportId(sourceViewportId))activeModelViewportId=view.id;
      }catch(error){
        if(!canReplace){
          skip('VIEWPORT','A paper viewport could not be represented: '+error.message);
          continue;
        }
        retainForReplacement=true;
        skip('VIEWPORT');
        warn('viewport-replacement:'+layout.id+':'+error.message,
          'Skipped a viewport on '+layout.name+'. '+error.message+' Correct the parameter in the source DXF or create a replacement on the sheet.');
      }
    }
    if(hasClips)decodePaper();
    currentPaperLayout=null;currentPaperSource=null;
    const layoutHasContent=paperRecords.length>0||layout.viewports.length>0;
    hasUsableLayout ||= layoutHasContent;
    if(layoutHasContent||retainForReplacement){
      layouts.push(layout);
      if(sourceLayout===activePaperSource)activePaperId=layout.id;
    }
  }
  if(!entities.length&&!hasUsableLayout){
    throw Object.assign(Error('The file has no supported model-space drawing geometry or paper layout content.'),{
      code:'DXF_NO_EDITABLE_CONTENT',
    });
  }
  const rawPrecision=Number(hv('$LUPREC')??4),currentLayer=ensureLayer(safeName(hv('$CLAYER'),'0'));
  const linearCode=Number(hv('$LUNITS')??2),angularCode=Number(hv('$AUNITS')??0),rawAngularPrecision=Number(hv('$AUPREC')??([1,4].includes(angularCode)?0:4)),precision=Number.isInteger(rawPrecision)&&rawPrecision>=0&&rawPrecision<=8?rawPrecision:4;
  const linearFormat=({2:'decimal',3:'engineering',4:'architectural'})[linearCode]??'decimal',angularFormat=({0:'decimal-degrees',1:'dms',3:'radians',4:'dms'})[angularCode]??'decimal-degrees';
  if(![2,3,4].includes(linearCode))warn('linear-display','Unsupported source linear display format uses decimal output; coordinates and assigned units are retained.');
  if(![0,1,3,4].includes(angularCode))warn('angular-display','Unsupported source angular display format uses decimal degrees; geometric angles are retained.');
  if(angularCode===4)warn('surveyor-bearings','Source survey bearings use degrees/minutes/seconds display; north/south bearing presentation is not retained.');
  const nativeAngularPrecision=Number.isInteger(rawAngularPrecision)&&rawAngularPrecision>=0&&rawAngularPrecision<=8?rawAngularPrecision:4;
  if(angularFormat==='dms'&&nativeAngularPrecision<4)warn('coarse-dms','Source degrees-only or degree/minute precision uses whole-second DMS display; geometric angles are retained.');
  const settings={units,precision,linearFormat,fractionPrecision:linearFormat==='architectural'?precision:4,angularInputUnit:angularCode===3?'radians':'degrees',angularFormat,angularPrecision:angularFormat==='dms'?Math.max(0,nativeAngularPrecision-4):nativeAngularPrecision,...(textSize!==undefined?{textSize}:{})};
  const linetypeScale=header.$LTSCALE?.filter(([code])=>code!==999);
  if(!duplicateHeaderNames.has('$LTSCALE')&&linetypeScale?.length===1&&linetypeScale[0][0]===40){
    const scale=Number(linetypeScale[0][1]);
    if(Number.isFinite(scale)&&scale>0&&scale!==1)settings.dxfGlobalLinetypeScale=scale;
  }
  const paperScale=header.$PSLTSCALE?.filter(([code])=>code!==999);
  if(!duplicateHeaderNames.has('$PSLTSCALE')&&paperScale?.length===1&&paperScale[0][0]===70){
    const token=paperScale[0][1].trim();
    const mode=/^[+-]?\d+$/.test(token)?Number(token):NaN;
    if(mode===0||mode===1)settings.dxfPaperLinetypeScale=mode;
  }
  // Keep viewport-only drawings on a visible paper sheet even if the header names Model.
  const openModel=explicitTileMode==='1'&&entities.some(entity=>!entity.layoutId);
  const layoutState=layouts.length?{
    layouts,activeSpace:openModel||activeModelViewportId?'model':'paper',
    activeLayoutId:openModel?null:(activePaperId??layouts[0].id),
    ...(activeModelViewportId?{activeViewportId:activeModelViewportId}:{}),
  }:{};
  const document={format:'Linecraft/1',dxfMetadata:{schemaVersion:1,inputVersion:inputDXFVersion},entities,dxfLinetypes:[...linetypeDefinitions.values()],...(retainedBlocks.size?{blocks:[...retainedBlocks.values()]}:{}),layers:[...layers.values()],currentLayer,currentTextStyle,currentDimStyle,textStyles:[...styles.values()],dimStyles:[...dimStyles.values()],settings,workspace:entities.some(entity=>['MESH','POLY3D','CIRCLE3D','ARC3D'].includes(entity.type))?'3d':'2d',...layoutState,...(imageResources.length?{imageResources,rasterSettings:{frame:num(records.find(record=>record.type==='RASTERVARIABLES')??{groups:[]},70,1)}}:{})};
  checkSignal();const editor=createEditor();checkSignal();const accepted=editor.importJSON(JSON.stringify(document));checkSignal();if(!accepted.ok)throw Error(`Imported geometry did not pass document validation: ${accepted.message}`);
  const text=editor.serialize();checkSignal();if(new TextEncoder().encode(text).length>25*1024*1024)throw Error('Normalized drawing exceeds the 25MiB document limit.');
  const paperLayouts=editor.state.layouts.map(layout=>({
    id:layout.id,name:layout.name,
    entities:editor.state.entities.filter(entity=>entity.layoutId===layout.id).length,
    viewports:layout.viewports.length,paper:layout.paper,plotSettings:layout.plotSettings,
  }));
  const report={sourceFormat:'DXF',inputDXFVersion,inputDXFVersionCoverage:'unverified',sourceName:String(sourceName).slice(0,1024),modelSourceEntities:modelRecords.filter(record=>!['VERTEX','SEQEND'].includes(record.type)).length,importedEntities:editor.state.entities.length,unsupportedByType:Object.fromEntries(unsupported),unsupportedEntities:[...unsupported.values()].reduce((sum,n)=>sum+n,0),warnings:[...warnings.values()],modelSpaceOnly:!paperLayouts.length,paperLayouts,sourceLayerStatesFromDWG:dwgMetadata!==null,sourceAssociationAdopted:false,originalFileWritten:false,
    scope: 'Imports supported model-space and owned paper-space primitives, editable rich MTEXT, and linked raster resources. ' +
      'Model-space references at one uniform scale to planar blocks keep their shared definition when every member is MTEXT or an eligible LINE, CIRCLE, ARC, or open or closed LWPOLYLINE (arcs included, widths excluded). ' +
      'Other references can expand individually into editable primitives, with limitations reported. ' +
      'The report flags unsupported objects, missing image or font resources, and rich-text layout limitations. ' +
      'Scope excludes proprietary solids, external references, and unrestricted native compatibility.',
  };
  checkSignal();return{text,report};
}
