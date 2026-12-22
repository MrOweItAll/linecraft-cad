/* Linecraft geometry and command engine. Original implementation; no external dependencies. */
import {validateEllipse,ellipsePoint,ellipseBoundsPoints,ellipseContainsParameter,wrapEllipseParameter,validateSpline,makeClampedKnots,splinePoint,splineBezierSegments,splineBoundsPoints,sampleCurve,boundaryPolygon,boundaryContains,hatchGeometry,filletLines,chamferLines} from './advanced-geometry.mjs';
import {parseLength,parseAngle,formatLength,formatAngle,formatArea,UNIT_PRESETS,UNIT_SETTINGS_DEFAULTS,normalizeUnitSettings,dxfUnitFormat} from './units.mjs';
import {PAPER_SIZES,LINETYPES,modelUnitMillimeters,normalizePaper,normalizeLayouts,normalizePaperViewport,normalizePaperView,normalizeFrame,viewportModelToPaper,viewportPaperToModel,pointInViewport,isEntityVisible,viewportBoundaryPoints,viewportFrameFromPoints,normalizeViewportBoundary,viewportAsObject,compensateViewportResize,worldToScreen,screenToWorld,zoomAt,pan} from './paper-space.mjs';
import {presetUCS,normalizeUCS,ucsFromThreePoints,constructionPlane,planeToWorld,worldToPlane,intersectPlaneRay,planeCamera,spatialCurvePoint,spatialAngleOnArc,spatialCurveBounds,validateSpatialCurve,sampleSpatialCurve,spatialCurveOCS,polylineInObjectPlane} from './drawing-plane.mjs';
import {parseViewportZoomFactor} from './viewport-scales.mjs';
import {FONT_FAMILIES,canonicalFontFamily,measureFontText,registeredFontMetrics} from './font-metrics.mjs';
import {parseRichText,normalizeRichText,layoutRichText,scaleRichTextSource} from './rich-text.mjs';
export {FONT_FAMILIES,canonicalFontFamily,registerFontMetrics,measureFontText,clearFontMetrics} from './font-metrics.mjs';
export {parseRichText} from './rich-text.mjs';
import {normalizeArchitecture,ARCHITECTURE_SCHEMA_VERSION} from './architecture/model.mjs';
import {applyArchitectureEdit,generateArchitecture} from './architecture/editor-adapter.mjs';
import {buildRoomSection} from './architecture/sections.mjs';
import {physicalScale} from './architecture/units-adapter.mjs';
import {TRIM_TARGET_TYPES,trimEntityGeometry,trimFenceHits,trimProjection,trimTargetDistance} from './trim-geometry.mjs';
import {perpendicularSnapCandidates,intersectionSnapCandidates,nearestSnapCandidate,arcContains} from './object-snaps.mjs';
import {aciColor,validateDXFSourceCapture} from './dxf-source.mjs';
export {roofBoundaryFromWalls} from './architecture/plan-topology.mjs';
export {fromWorld as architectureWorldToLocal,toWorld as architectureLocalToWorld} from './architecture/units-adapter.mjs';
const ARCHITECTURE_PREFIX='@architecture/';
const architecturalEntity=entity=>typeof entity?.id==='string'&&entity.id.startsWith(ARCHITECTURE_PREFIX);
export {PAPER_SIZES,LINETYPES,modelUnitMillimeters,viewportModelToPaper,viewportPaperToModel,pointInViewport,isEntityVisible,viewportBoundaryPoints,viewportFrameFromPoints,normalizeViewportBoundary,viewportAsObject,compensateViewportResize,worldToScreen,screenToWorld,zoomAt,pan,presetUCS,normalizeUCS,ucsFromThreePoints,constructionPlane,planeToWorld,worldToPlane,intersectPlaneRay,planeCamera};
export {spatialCurvePoint,spatialCurveBounds,validateSpatialCurve,sampleSpatialCurve};
export {parseLength,parseAngle,formatLength,formatAngle,formatArea,UNIT_PRESETS,dxfUnitFormat};
export {VIEWPORT_SCALE_GROUPS,VIEWPORT_SCALES,MIN_VIEWPORT_SCALE_DENOMINATOR,MAX_VIEWPORT_SCALE_DENOMINATOR,getViewportScale,parseViewportScale,matchViewportScale,formatViewportScale,parseViewportZoomFactor} from './viewport-scales.mjs';
export {ellipsePoint,ellipseBoundsPoints,splinePoint,splineBezierSegments,sampleCurve,hatchGeometry,filletLines,chamferLines};
export const ADVANCED_COMMANDS=Object.freeze(['HATCH','DIMANGULAR','BLOCK','INSERT','ARRAYRECT','FILLET','CHAMFER','ELLIPSE','SPLINE','STRETCH','PEDIT']);
const NUMBER = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?';
const CARTESIAN = new RegExp(`^(${NUMBER})\\s*,\\s*(${NUMBER})(?:\\s*,\\s*(${NUMBER}))?$`);
const POLAR = new RegExp(`^(${NUMBER})\\s*<\\s*(${NUMBER})$`);
const EPS = 1e-10;
const clone = value => JSON.parse(JSON.stringify(value));
const finite = value => typeof value === 'number' && Number.isFinite(value);
const samePoint = (a, b) => a.x === b.x && a.y === b.y;
const TRANSFORMS = new Set(['MOVE', 'COPY', 'ROTATE', 'SCALE', 'MIRROR','ROTATE3D']);
export const MAX_BLOCK_DEFINITIONS=64,MAX_BLOCK_MEMBERS=10000,MAX_TOTAL_BLOCK_MEMBERS=50000;
export const DXF_LINEWEIGHTS_HUNDREDTHS = Object.freeze([0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211]);
const SELECT_COMMANDS = new Set([...TRANSFORMS, 'ERASE', 'COPYCLIP', 'COPYBASE', 'CUTCLIP', 'TRIM', 'EXTEND', 'BREAK', 'JOIN', 'EXPLODE','TEXTEDIT','EXTRUDE','ARRAYRECT','PEDIT','BLOCK']);
const TYPES3D=new Set(['MESH','POLY3D','CIRCLE3D','ARC3D']),SPATIAL_CURVES=new Set(['CIRCLE3D','ARC3D']),DRAW3D=new Set(['BOX','CYLINDER','SPHERE','3DPOLY']);
const DXF_LINETYPE_SCALE_TYPES=new Set(['LINE','PLINE','CIRCLE','ARC']);
const MAX_MESH_VERTICES=100000,MAX_MESH_FACES=200000,MAX_EXTRUSION_VERTICES=4096;
const REPEATED_EDITS = new Set(['TRIM', 'EXTEND', 'OFFSET']);
// Command aliases apply only at idle. Active prompt letters retain their own
// meanings (for example COPY Mode and LINE Close/Undo).
// The one command alias table, in acad.pgp shape: alias -> command. The core
// dispatcher, the app's command lookup, the command reference and completion
// all read it. Order within a command is the order the reference shows.
export const COMMAND_ALIASES=Object.freeze({
  L:'LINE',PL:'PLINE',POLYLINE:'PLINE',A:'ARC',REC:'RECTANG',RECTANGLE:'RECTANG',C:'CIRCLE',EL:'ELLIPSE',SPL:'SPLINE',H:'HATCH',BH:'HATCH',
  DAN:'DIMANGULAR',DLI:'DIMLINEAR',DAL:'DIMALIGNED',DRA:'DIMRADIUS',DDI:'DIMDIAMETER',
  B:'BLOCK',I:'INSERT',AR:'ARRAYRECT',F:'FILLET',CHA:'CHAMFER',S:'STRETCH',PE:'PEDIT',
  CYL:'CYLINDER',EXT:'EXTRUDE',ORBIT:'3DORBIT',LO:'LAYOUT',LA:'LAYER',P:'PAN',MV:'MVIEW',MS:'MSPACE',PS:'PSPACE',
  DT:'TEXT',DTEXT:'TEXT',T:'MTEXT',MT:'MTEXT','-MTEXT':'MTEXT',LE:'LEADER',ED:'TEXTEDIT',DDEDIT:'TEXTEDIT',
  ST:'STYLE',D:'DIMSTYLE',UN:'UNITS',DI:'DIST',AA:'AREA',LI:'LIST',
  M:'MOVE',CO:'COPY',CP:'COPY',RO:'ROTATE',SC:'SCALE',MI:'MIRROR',O:'OFFSET',TR:'TRIM',EX:'EXTEND',BR:'BREAK',J:'JOIN',X:'EXPLODE',E:'ERASE',DELETE:'ERASE',
  DCO:'DIMCONTINUE',DIMCONT:'DIMCONTINUE',DBA:'DIMBASELINE',DIMBASE:'DIMBASELINE',MA:'MATCHPROP',PAINTER:'MATCHPROP',PR:'PROPERTIES',CH:'PROPERTIES',MO:'PROPERTIES',PROPS:'PROPERTIES',
  PRINT:'PLOT',U:'UNDO',MREDO:'REDO',Z:'ZOOM','?':'HELP'
});
const ALIASES_BY_COMMAND=Object.entries(COMMAND_ALIASES).reduce((map,[alias,command])=>{(map[command]??=[]).push(alias);return map;},{});
// PICKADD is a user-profile preference, not drawing content: one value for every
// open drawing. 0 replaces on pick (Shift toggles); 1 and 2 add, and Shift removes.
let userPickAdd=2;
export function getPickAdd(){return userPickAdd;}
export function setPickAdd(value){const n=Number(value);if(!Number.isInteger(n)||n<0||n>2)throw Error('PICKADD requires 0, 1 or 2.');userPickAdd=n;return n;}
/** Selection options for a pick or window at Command: or a Select objects prompt. */
export function pickSelectionOptions({pickAdd=userPickAdd,shift=false,selecting=false,window=false}={}){
  if(pickAdd===0)return selecting?(window?{add:true}:shift?{toggle:true}:{add:true}):window?(shift?{add:true}:{}):shift?{toggle:true}:{};
  return shift?{remove:true}:{add:true};
}
/** Whether an empty pick clears the selection. AutoCAD keeps it under PICKADD 1 and 2; Esc clears. */
export function emptyPickClears({pickAdd=userPickAdd,shift=false,selecting=false}={}){return pickAdd===0&&!shift&&!selecting;}
export function commandAliasesFor(name){return[...(ALIASES_BY_COMMAND[String(name).toUpperCase()]??[])];}
export function resolveCommandAlias(raw){const token=String(raw??'').trim().toUpperCase().replace(/^[_.]+/,'');return Object.hasOwn(COMMAND_ALIASES,token)?COMMAND_ALIASES[token]:token;}
const TEXT_TYPES=new Set(['TEXT','MTEXT']);
const DIM_COMMANDS=new Set(['DIMLINEAR','DIMALIGNED','DIMRADIUS','DIMDIAMETER','DIMANGULAR']);
const DIM_CHAIN_COMMANDS=new Set(['DIMCONTINUE','DIMBASELINE']);
const insertedDimensionScale=Symbol('inserted dimension scale');
const MIN_SCALE = 1e-6, MAX_SCALE = 1e6;
const DEFAULT_SETTINGS={units:'unitless',precision:4,...UNIT_SETTINGS_DEFAULTS,gridEnabled:true,snapEnabled:true,orthoEnabled:false,snapModes:['endpoint','midpoint','center','quadrant'],gridAdaptive:true,gridSpacing:10,constructionElevation:0,constructionPlane:'XY',trimExtendMode:'quick',trimProject:'ucs',trimEdgeExtend:false};
const DEFAULT_CAMERA3D={target:{x:0,y:0,z:0},orbitCenter:null,scale:10,yaw:45,pitch:35.264389682754654,roll:0,mode:'iso',renderMode:'shaded',projection:'orthographic',distance:200,fov:45,autoTarget:true};
const DEFAULT_TEXT_STYLE={name:'Standard',fontFamily:'Arial',defaultHeight:2.5,defaultRotation:0,widthFactor:1};
const DEFAULT_DIM_STYLE={name:'Standard',textStyle:'Standard',textHeight:2.5,arrowSize:2.5,gap:1,extensionOffset:1,extensionOvershoot:1.25,precision:2,scale:1,prefix:'',suffix:''};

function positive(value,label){if(!finite(value)||value<=0)throw new Error(`${label} must be positive and finite.`);return value;}
function normalizeTextStyle(raw){
  const style={...DEFAULT_TEXT_STYLE,...raw};
  if(!validLayerName(style.name))throw new Error('Text style name is invalid.');
  style.fontFamily=canonicalFontFamily(style.fontFamily);
  positive(style.defaultHeight,'Default text height');if(!finite(style.defaultRotation))throw new Error('Default text rotation must be finite.');style.defaultRotation%=360;
  if(!finite(style.widthFactor)||style.widthFactor<.01||style.widthFactor>100)throw new Error('Text width factor must be between 0.01 and 100.');
  if(raw?.metrics!==undefined&&raw.metrics!=='registered')throw Error('Text metric mode must be registered.');
  if(raw?.dxfFixedHeight!==undefined&&raw.dxfFixedHeight!==true)throw Error('DXF fixed text height must be marked true when present.');
  if(raw?.dxfLastHeight!==undefined&&(!finite(raw.dxfLastHeight)||raw.dxfLastHeight<0))throw Error('DXF last-used text height must be nonnegative and finite.');
  return {name:style.name,fontFamily:style.fontFamily,defaultHeight:style.defaultHeight,defaultRotation:style.defaultRotation,widthFactor:style.widthFactor,
    ...(raw?.metrics!==undefined?{metrics:raw.metrics}:{}),
    ...(raw?.dxfFixedHeight?{dxfFixedHeight:true}:{}),
    ...(raw?.dxfLastHeight!==undefined?{dxfLastHeight:raw.dxfLastHeight}:{})};
}
function normalizeDimStyle(raw,textStyles){
  const style={...DEFAULT_DIM_STYLE,...raw};
  if(!validLayerName(style.name)||!textStyles.some(item=>item.name===style.textStyle))throw new Error('Dimension style name or text style reference is invalid.');
  for(const key of ['textHeight','arrowSize','scale'])positive(style[key],key);
  for(const key of ['gap','extensionOffset','extensionOvershoot'])if(!finite(style[key])||style[key]<0)throw new Error(`${key} must be nonnegative and finite.`);
  if(!Number.isInteger(style.precision)||style.precision<0||style.precision>8)throw new Error('Dimension precision must be an integer from 0 through 8.');
  for(const key of ['prefix','suffix'])if(typeof style[key]!=='string'||style[key].length>256||/[\r\n\x00-\x1f]/.test(style[key])||style[key].includes('<>'))throw new Error('Dimension prefix/suffix must be plain single-line text of at most 256 characters without a measurement placeholder.');
  if(new TextEncoder().encode(`${escapeDXFMText(style.prefix)}<>${escapeDXFMText(style.suffix)}`).length>2048)throw new Error('Dimension prefix/suffix exceed the encoded exchange limit.');
  for(const key of ['fractionPrecision','angularPrecision'])if(raw?.[key]!==undefined&&(!Number.isInteger(raw[key])||raw[key]<0||raw[key]>8))throw new Error(`${key} must be an integer from zero through eight.`);
  if(raw?.arrowType!==undefined&&!['closed-filled','architectural-tick'].includes(raw.arrowType))throw Error('Unsupported dimension arrow type.');
  if(raw?.tickWidth!=null)positive(raw.tickWidth,'Tick width');
  if(raw?.textMovement!==undefined&&![0,1,2].includes(raw.textMovement))throw Error('Dimension text movement must be 0, 1 or 2.');
  return {...Object.fromEntries(Object.keys(DEFAULT_DIM_STYLE).map(key=>[key,style[key]])),...Object.fromEntries(['fractionPrecision','angularPrecision','arrowType','textMovement'].filter(key=>raw?.[key]!==undefined).map(key=>[key,raw[key]])),...(raw?.tickWidth!=null?{tickWidth:raw.tickWidth}:{})};
}
function normalizeSettings(raw={}){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Drawing settings must be an object.');
  const settings={...clone(DEFAULT_SETTINGS),...raw};
  Object.assign(settings,normalizeUnitSettings(settings));
  if(!['unitless','mm','cm','m','in','ft'].includes(settings.units))throw new Error('Unsupported drawing unit.');
  if(!Number.isInteger(settings.precision)||settings.precision<0||settings.precision>8)throw new Error('Drawing precision must be an integer from 0 through 8.');
  for(const key of ['gridEnabled','snapEnabled','orthoEnabled','gridAdaptive'])if(typeof settings[key]!=='boolean')throw new Error(`${key} must be boolean.`);
  positive(settings.gridSpacing,'Grid spacing');
  if(!finite(settings.constructionElevation)||!['XY','XZ','YZ','custom'].includes(settings.constructionPlane))throw new Error('Construction plane must be XY, XZ, YZ or custom with a finite elevation.');
  if(!['quick','standard'].includes(settings.trimExtendMode)||!['none','ucs','view'].includes(settings.trimProject)||typeof settings.trimEdgeExtend!=='boolean')throw new Error('Trim settings require Quick/Standard, None/UCS/View and a boolean implied-edge choice.');
  if(!Array.isArray(settings.snapModes)||settings.snapModes.some(mode=>!['endpoint','midpoint','center','quadrant','perpendicular','intersection','nearest'].includes(mode)))throw new Error('Snap modes must be a supported subset.');
  settings.snapModes=[...new Set(settings.snapModes)];
  const normalized=Object.fromEntries(Object.keys(DEFAULT_SETTINGS).map(key=>[key,settings[key]]));
  const scale=settings.dxfGlobalLinetypeScale;
  if(scale!==undefined&&positive(scale,'Drawing linetype scale')!==1)normalized.dxfGlobalLinetypeScale=scale;
  const paperScale=settings.dxfPaperLinetypeScale;
  if(paperScale!==undefined){
    if(paperScale!==0&&paperScale!==1)throw new Error('Paper-space linetype scale must be 0 or 1.');
    normalized.dxfPaperLinetypeScale=paperScale===1?1:0;
  }
  if(settings.textSize!==undefined)normalized.textSize=positive(settings.textSize,'Drawing text size');
  return normalized;
}
function validateText(entity,document){
  point(entity.position);positive(entity.height,'Text height');if(!finite(entity.rotation))throw new Error('Text rotation must be finite.');
  if(typeof entity.text!=='string'||!entity.text.length||entity.text.length>65536||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(entity.text))throw new Error('Text must contain 1 through 65536 printable characters.');
  if(entity.type==='TEXT'&&/[\r\n\t]/.test(entity.text))throw new Error('TEXT is single-line; use MTEXT for multiline content.');
  if(entity.type==='TEXT'&&new TextEncoder().encode(escapeDXFText(entity.text)).length>2048)throw new Error('TEXT exceeds the 2048-byte encoded exchange limit; use MTEXT for longer content.');
  if(entity.type==='MTEXT')positive(entity.width,'MTEXT width');
  if(entity.unboundedWidth!==undefined&&(entity.type!=='MTEXT'||entity.unboundedWidth!==true))throw new Error('Only MTEXT can have unbounded width.');
  if(!document.textStyles.some(style=>style.name===entity.style))throw new Error('Entity text style does not exist.');
  if(entity.richText!==undefined){if(entity.type!=='MTEXT')throw Error('Rich formatting is supported only by MTEXT.');entity.richText=normalizeRichText(entity.richText,entity,document.textStyles.find(s=>s.name===entity.style));}
  const layout=textLayout(entity,document);
  if(entity.unboundedWidth)entity.width=positive(layout.width,'MTEXT width');
  layout.corners.forEach(point);
}
function styleContext(document={}){return{...document,textStyles:document.textStyles??[DEFAULT_TEXT_STYLE],dimStyles:document.dimStyles??[DEFAULT_DIM_STYLE],settings:document.settings??DEFAULT_SETTINGS};}
function glyphAdvance(character,font){
  if(font==='Consolas')return .6;
  if(character===' ')return .34;if(/[ilI.,'!|]/.test(character))return .28;if(/[MW@#]/.test(character))return .9;
  return character.codePointAt(0)>0x2ff?.8:.62;
}
function fallbackTextWidth(text,height,style){return Array.from(text).reduce((sum,c)=>sum+glyphAdvance(c,style.fontFamily),0)*height*style.widthFactor;}
function usesFontMetrics(style){return style.metrics==='registered'||!['Arial','Segoe UI','Consolas'].includes(style.fontFamily);}
function textWidth(text,height,style,heightMode='cap'){return(usesFontMetrics(style)?measureFontText(text,height,style.fontFamily,{widthFactor:style.widthFactor,heightMode})?.width:undefined)??fallbackTextWidth(text,height,style);}
function textWorld(entity,x,y){const[c,s]=angleBasis(entity.rotation??0);return point({x:entity.position.x+x*c-y*s,y:entity.position.y+x*s+y*c});}

/** Deterministic original metric approximation; Canvas and selection share wrapping and line positions. */
export function textLayout(entity,rawDocument={}){
  const document=styleContext(rawDocument),style=document.textStyles.find(item=>item.name===entity.style)??DEFAULT_TEXT_STYLE;
  if(entity.richText)return layoutRichText(entity,style,fallbackTextWidth);
  // In receiving CAD, Arial TEXT gives C1 controls no glyph or advance.
  // Keep their Unicode values in the drawing while deriving visible text.
  const visibleText=entity.type==='TEXT'&&style.fontFamily==='Arial'?entity.text.replace(/[\u0080-\u009f]/g,''):entity.text;
  const content=visibleText.replace(/\r\n?/g,'\n').replace(/\t/g,'    '),lines=[];
  for(const paragraph of content.split('\n')){
    if(entity.type!=='MTEXT'||entity.unboundedWidth){lines.push(paragraph);continue;}
    let current='',currentWidth=0;
    const flush=()=>{lines.push(current);current='';currentWidth=0;};
    for(const token of paragraph.match(/\S+|\s+/gu)??[]){
      const tokenWidth=textWidth(token,entity.height,style,entity.type==='MTEXT'?'mtext':'cap');
      if(current&&currentWidth+tokenWidth>entity.width)flush();
      if(tokenWidth<=entity.width){current+=token;currentWidth+=tokenWidth;continue;}
      for(const character of Array.from(token)){
        const advance=textWidth(character,entity.height,style,entity.type==='MTEXT'?'mtext':'cap');
        if(current&&currentWidth+advance>entity.width)flush();current+=character;currentWidth+=advance;
      }
    }
    lines.push(current);
  }
  const widths=lines.map(line=>textWidth(line,entity.height,style,entity.type==='MTEXT'?'mtext':'cap')),width=Math.max(entity.type==='MTEXT'?(entity.unboundedWidth?entity.height:entity.width):0,...widths),height=entity.height*(entity.type==='MTEXT'?Math.max(1,lines.length)*1.35:1.35);
  const top=entity.type==='MTEXT'?0:entity.height,bottom=entity.type==='MTEXT'?-height:-entity.height*.35;
  const warnings=new Set();
  return{lines:lines.map((text,index)=>{const m=usesFontMetrics(style)?measureFontText(text,entity.height,style.fontFamily,{widthFactor:style.widthFactor,heightMode:entity.type==='MTEXT'?'mtext':'cap'}):null;if(m?.missingGlyphs)warnings.add(`missing-glyph:${style.fontFamily}`);return{text,position:textWorld(entity,0,entity.type==='MTEXT'?-entity.height*(index*1.35+1):0),width:widths[index],height:entity.height,rotation:entity.rotation??0,fontFamily:style.fontFamily,widthFactor:style.widthFactor,align:'left',...(usesFontMetrics(style)?{metricStatus:m?'registered':'fallback',...(m?{fontCapRatio:m.capHeight/m.unitsPerEm,fontSHA256:m.fontSHA256,renderText:m.renderText}:{})}:{})};}),corners:[[0,bottom],[width,bottom],[width,top],[0,top]].map(([x,y])=>textWorld(entity,x,y)),width,height,origin:{...entity.position},rotation:entity.rotation??0,fontFamily:style.fontFamily,widthFactor:style.widthFactor,...(warnings.size?{warnings:[...warnings]}:{})};
}
function linearDimensionAngle(entity){
  return entity.kind==='linear'?entity.axisAngle:Math.atan2(entity.p2.y-entity.p1.y,entity.p2.x-entity.p1.x)*180/Math.PI;
}
function projectAlongDimensionNormal(entity,value,reference){
  const [c,s]=angleBasis(linearDimensionAngle(entity));
  const normal=(value.y-reference.y)*c-(value.x-reference.x)*s;
  return point({x:value.x+normal*s,y:value.y-normal*c});
}
export function dimensionTextGuideOnLine(entity){
  const guide=entity.textMidpoint,projected=projectAlongDimensionNormal(entity,guide,entity.placement);
  const scale=Math.max(Math.abs(guide.x),Math.abs(guide.y),Math.abs(entity.placement.x),Math.abs(entity.placement.y),1);
  return Math.hypot(projected.x-guide.x,projected.y-guide.y)<=1e-9+8*Number.EPSILON*scale;
}
function validateDimension(entity,document){
  if(!['linear','aligned','radius','diameter','angular'].includes(entity.kind))throw new Error('Unsupported dimension kind.');
  if(entity.obliqueAngle!==undefined&&(!['linear','aligned'].includes(entity.kind)||!finite(entity.obliqueAngle)))throw new Error('Oblique angle must be finite and belong to a linear or aligned dimension.');
  point(entity.placement);positive(entity.scale,'Dimension scale');
  const style=document.dimStyles.find(style=>style.name===entity.style);
  if(!style)throw new Error('Dimension style does not exist.');
  if(['linear','aligned'].includes(entity.kind)){
    point(entity.p1);point(entity.p2);if(samePoint(entity.p1,entity.p2))throw new Error('Dimension origins must differ.');
    if(entity.kind==='linear'&&!finite(entity.axisAngle))throw new Error('Linear dimension angle must be finite.');
  }else if(entity.kind==='angular'){point(entity.vertex);point(entity.p1);point(entity.p2);angularDefinition(entity);}
  else validateCircle(entity.center,entity.radius);
  if(entity.textMidpoint!==undefined){
    const movement=style.textMovement??0;
    if(!['linear','aligned'].includes(entity.kind))throw new Error('Manual dimension text requires a linear or aligned dimension.');
    point(entity.textMidpoint);
    if(movement===0&&!dimensionTextGuideOnLine(entity))throw new Error('Dimension text guide must lie on the dimension line when DIMTMOVE is 0.');
  }
  if(entity.textOverride!==undefined&&(typeof entity.textOverride!=='string'||entity.textOverride.length>2048||/[\r\n\x00-\x1f]/.test(entity.textOverride)))throw new Error('Dimension override must be single-line text of at most 2048 characters.');
  const geometry=annotationPrimitives(entity,document);positive(geometry.measurement,'Dimension measurement');geometry.boundsPoints.forEach(point);
  if(new TextEncoder().encode(escapeDXFText(geometry.label)).length>2048||entity.textOverride!=null&&new TextEncoder().encode(escapeDXFMText(entity.textOverride)).length>2048)throw new Error('Dimension label exceeds the encoded exchange limit.');
}
export function formatDimension(entity,rawDocument={}){
  const document=styleContext(rawDocument),style=document.dimStyles.find(item=>item.name===entity.style)??DEFAULT_DIM_STYLE;
  let measurement;
  if(entity.kind==='aligned')measurement=Math.hypot(entity.p2.x-entity.p1.x,entity.p2.y-entity.p1.y);
  else if(entity.kind==='linear'){const[c,s]=angleBasis(entity.axisAngle);measurement=Math.abs((entity.p2.x-entity.p1.x)*c+(entity.p2.y-entity.p1.y)*s);}
  else if(entity.kind==='angular')measurement=Math.abs(angularDefinition(entity).sweep);
  else measurement=entity.radius*(entity.kind==='diameter'?2:1);
  if(!finite(measurement))throw new Error('Dimension measurement exceeds the supported numeric range.');
  const settings=entity.layoutId?{...document.settings,units:'mm',linearFormat:'decimal'}:document.settings;
  const numeric=entity.kind==='angular'?formatAngle(measurement,settings,{precision:style.angularPrecision??style.precision}):formatLength(measurement,settings,{precision:style.precision,fractionPrecision:style.fractionPrecision??settings.fractionPrecision}),automatic=`${style.prefix}${entity.kind==='radius'?'R':entity.kind==='diameter'?'Ø':''}${numeric}${style.suffix}`;
  return{measurement,label:entity.textOverride?entity.textOverride.replaceAll('<>',automatic):automatic};
}
function angularDefinition(entity){
  const vertex=entity.vertex,a=point({x:entity.p1.x-vertex.x,y:entity.p1.y-vertex.y}),b=point({x:entity.p2.x-vertex.x,y:entity.p2.y-vertex.y}),d=point({x:entity.placement.x-vertex.x,y:entity.placement.y-vertex.y}),radius=Math.hypot(d.x,d.y);
  if(Math.hypot(a.x,a.y)===0||Math.hypot(b.x,b.y)===0||!finite(radius)||radius===0)throw new Error('Angular rays and placement must differ from the vertex.');
  const start=Math.atan2(a.y,a.x)*180/Math.PI,end=Math.atan2(b.y,b.x)*180/Math.PI,ccw=positiveAngle(end-start),placement=positiveAngle(Math.atan2(d.y,d.x)*180/Math.PI-start);if(ccw<1e-10||360-ccw<1e-10)throw new Error('Angular dimension rays cannot have the same direction.');
  return{start,sweep:placement<=ccw+1e-10?ccw:ccw-360,radius};
}
export function annotationPrimitives(entity,rawDocument={}){
  const document=styleContext(rawDocument);
  if(TEXT_TYPES.has(entity.type)){const layout=textLayout(entity,document);return{segments:layout.corners.map((p,index)=>[p,layout.corners[(index+1)%4]]),arrows:[],texts:layout.lines,boundsPoints:layout.corners,...(layout.segments?{decorationSegments:layout.segments}:{}),...(layout.decorationColors?{decorationColors:layout.decorationColors}:{}),...(layout.decorationColorSources?{decorationColorSources:layout.decorationColorSources}:{}),...(layout.warnings?{warnings:layout.warnings}:{})};}
  if(entity.type==='LEADER'){
    const segments=entity.points.slice(0,-1).map((p,i)=>[p,entity.points[i+1]]),arrows=[],a=entity.points[0],b=entity.points[1],length=Math.hypot(b.x-a.x,b.y-a.y),u={x:(b.x-a.x)/length,y:(b.y-a.y)/length},v={x:-u.y,y:u.x},size=entity.arrowSize;
    if(entity.arrowType==='architectural-tick'){const k=size;segments.push([{x:a.x-k*(u.x+v.x),y:a.y-k*(u.y+v.y)},{x:a.x+k*(u.x+v.x),y:a.y+k*(u.y+v.y)}]);}
    else arrows.push([a,{x:a.x+u.x*size+v.x*size*.35,y:a.y+u.y*size+v.y*size*.35},{x:a.x+u.x*size-v.x*size*.35,y:a.y+u.y*size-v.y*size*.35}]);
    const layout=textLayout({type:entity.type,position:entity.points.at(-1),text:entity.text,height:entity.height,rotation:0,style:entity.style},document);
    return{segments,arrows,texts:layout.lines,boundsPoints:[...segments.flat(),...arrows.flat(),...layout.corners],definitionPoints:entity.points,...(layout.warnings?.length?{warnings:layout.warnings}:{})};
  }
  if(entity.type!=='DIMENSION')return{segments:[],arrows:[],texts:[],boundsPoints:[]};
  const style=document.dimStyles.find(item=>item.name===entity.style)??DEFAULT_DIM_STYLE;
  const textStyle=document.textStyles.find(item=>item.name===style.textStyle)??DEFAULT_TEXT_STYLE;
  const factor=style.scale*entity.scale,arrow=style.arrowSize*factor,gap=style.gap*factor;
  // Fixed heights ignore DIMSCALE. A block instance still scales its whole picture.
  const h=textStyle.dxfFixedHeight?textStyle.defaultHeight*(entity[insertedDimensionScale]??1):style.textHeight*factor;
  const{measurement,label}=formatDimension(entity,document),segments=[],arrows=[],definition=[],tickSegmentIndices=[];
  const width=textWidth(label,h,textStyle),linearOrAligned=['linear','aligned'].includes(entity.kind);
  const moveLine=entity.textMidpoint!==undefined&&(style.textMovement??0)===0;
  const leaderStyle=entity.textMidpoint!==undefined&&style.textMovement===1;
  let q1,q2,u,v,labelPosition,textMidpoint,rotation,outsideLabel,leader,projectedGuide;
  let useNominalLabelAnchor=false;
  const shifted=(p,direction,amount)=>point({x:p.x+direction.x*amount,y:p.y+direction.y*amount});
  if(entity.kind==='angular'){
    const{start,sweep,radius}=angularDefinition(entity),count=Math.max(16,Math.ceil(Math.abs(sweep)/3)),arc=Array.from({length:count+1},(_,i)=>{const[c,s]=angleBasis(start+sweep*i/count);return shifted(entity.vertex,{x:c,y:s},radius);});q1=arc[0];q2=arc.at(-1);segments.push(...arc.slice(0,-1).map((p,i)=>[p,arc[i+1]]));
    for(const[p,angle]of[[entity.p1,start],[entity.p2,start+sweep]]){const[c,s]=angleBasis(angle),ray={x:c,y:s},length=Math.hypot(p.x-entity.vertex.x,p.y-entity.vertex.y),side=Math.sign(radius-length)||1;segments.push([shifted(entity.vertex,ray,length+side*style.extensionOffset*factor),shifted(entity.vertex,ray,radius+side*style.extensionOvershoot*factor)]);}
    for(const[p,angle,direction]of[[q1,start,Math.sign(sweep)],[q2,start+sweep,-Math.sign(sweep)]]){const[c,s]=angleBasis(angle),tangent={x:-s*direction,y:c*direction},normal={x:c,y:s};arrows.push([p,shifted(shifted(p,tangent,arrow),normal,arrow*.35),shifted(shifted(p,tangent,arrow),normal,-arrow*.35)]);}
    const middle=start+sweep/2,[c,s]=angleBasis(middle);labelPosition=shifted(entity.vertex,{x:c,y:s},radius+gap+h*.6);rotation=middle+90;definition.push(entity.vertex,entity.p1,entity.p2,entity.placement);
  }else if(linearOrAligned){
    const angle=linearDimensionAngle(entity),[c,s]=angleBasis(angle);u={x:c,y:s};v={x:-s,y:c};rotation=angle;
    // The extension step is per unit measured normal to the dimension line.
    // An explicit zero is AutoCAD's default perpendicular direction.
    const [obliqueCos,obliqueSin]=angleBasis(entity.obliqueAngle===0?90:entity.obliqueAngle??90);
    if(!obliqueSin)throw new Error('Dimension extension lines cannot be parallel to the dimension line.');
    const slope=obliqueCos/obliqueSin;
    const extension=slope===0?v:{x:v.x+u.x*slope,y:v.y+u.y*slope};
    const tip=p=>shifted(p,extension,(entity.placement.x-p.x)*v.x+(entity.placement.y-p.y)*v.y);
    q1=tip(entity.p1);q2=tip(entity.p2);
    const span=(q2.x-q1.x)*u.x+(q2.y-q1.y)*u.y;
    if(slope!==0&&span===0)throw new Error('Oblique dimension extension lines must meet the dimension line at distinct points.');
    for(const[p,q]of [[entity.p1,q1],[entity.p2,q2]]){
      const side=Math.sign((q.x-p.x)*v.x+(q.y-p.y)*v.y)||1;
      segments.push([shifted(p,extension,side*style.extensionOffset*factor),shifted(q,extension,side*style.extensionOvershoot*factor)]);
    }
    if(span<0)[q1,q2]=[q2,q1];
    definition.push(entity.p1,entity.p2,entity.placement);
    const modelFit=!entity.layoutId&&style.arrowType!=='architectural-tick'&&span!==0;
    const measured=usesFontMetrics(textStyle)&&registeredFontMetrics(textStyle.fontFamily);
    const glyphWidth=measured?width:width*1.1875,textFootprint=glyphWidth+2*gap;
    const manual=entity.textMidpoint;
    const distanceAlong=(from,to)=>(to.x-from.x)*u.x+(to.y-from.y)*u.y;
    const guideDistance=manual?(manual.x-q1.x)*v.x+(manual.y-q1.y)*v.y:0;
    // The above-line text center clears the extension-line tips before a leader is drawn.
    if(leaderStyle&&Math.abs(guideDistance)>h/2+gap+style.extensionOvershoot*factor){
      leader={origin:{x:midpoint(q1.x,q2.x),y:midpoint(q1.y,q2.y)},glyphWidth};
    }
    const crossesLine=manual&&!moveLine&&!leaderStyle&&Math.abs(guideDistance)<=h/2+gap;
    const addDimensionSegment=(start,end)=>{
      if(!crossesLine){segments.push([start,end]);return;}
      const length=distanceAlong(start,end),middle=distanceAlong(start,manual);
      const cutStart=middle-textFootprint/2,cutEnd=middle+textFootprint/2;
      if(cutStart>=length||cutEnd<=0){segments.push([start,end]);return;}
      if(cutStart>0)segments.push([start,shifted(start,u,cutStart)]);
      if(cutEnd<length)segments.push([shifted(start,u,cutEnd),end]);
    };
    const manualTail=(tip,side)=>{
      const outward=moveLine||leaderStyle&&!leader?side*distanceAlong(tip,manual):0;
      return outward>0?outward+textFootprint/2:0;
    };
    const leftGuide=manualTail(q1,-1),rightGuide=manualTail(q2,1);
    if(leaderStyle&&(leftGuide||rightGuide))projectedGuide=shifted(manual,v,-guideDistance);
    // Fit uses the distance between the arrow tips. The label still measures
    // the original definition points projected onto the dimension axis.
    const available=(slope===0?measurement:Math.abs(span))*(1+4*Number.EPSILON);
    const arrowsInside=!modelFit||available>=2*(arrow+gap);
    const along=arrowsInside?arrow:-arrow;
    const base1=shifted(q1,u,along),base2=shifted(q2,u,-along);
    useNominalLabelAnchor=modelFit;
    const halfArrowWidth=useNominalLabelAnchor?arrow/6:arrow*.35;
    arrows.push([q1,shifted(base1,v,halfArrowWidth),shifted(base1,v,-halfArrowWidth)],[q2,shifted(base2,v,halfArrowWidth),shifted(base2,v,-halfArrowWidth)]);
    if(modelFit){
      // Above-line text and arrows can fit independently. Reserve room for both
      // gaps and account for the simplified font advance when no metrics are used.
      const outsideSide=!manual&&available<textFootprint?Math.sign(span):0;
      if(arrowsInside&&!samePoint(base1,base2))addDimensionSegment(base1,base2);
      for(const [side,tip,base,guideTail] of [[-1,q1,base1,leftGuide],[1,q2,base2,rightGuide]]){
        const carriesText=side===outsideSide;
        if(arrowsInside&&!carriesText&&!guideTail)continue;
        const tail=arrowsInside?arrow:2*arrow;
        const end=shifted(tip,u,side*Math.max(guideTail,tail+(carriesText?textFootprint:0)));
        const start=arrowsInside?tip:base;
        if(!samePoint(start,end)){if(side>0)addDimensionSegment(start,end);else addDimensionSegment(end,start);}
        if(carriesText)outsideLabel=shifted(tip,u,side*(tail+textFootprint/2));
      }
    }else{
      addDimensionSegment(q1,q2);
      if(leftGuide)addDimensionSegment(shifted(q1,u,-leftGuide),q1);
      if(rightGuide)addDimensionSegment(q2,shifted(q2,u,rightGuide));
    }
  }else{
    const dx=entity.placement.x-entity.center.x,dy=entity.placement.y-entity.center.y,length=Math.hypot(dx,dy);if(!finite(length)||!length)throw new Error('Radial dimension placement must differ from the center.');
    u={x:dx/length,y:dy/length};v={x:-u.y,y:u.x};q2=shifted(entity.center,u,entity.radius);q1=entity.kind==='diameter'?shifted(entity.center,u,-entity.radius):entity.center;
    segments.push([q1,q2],[q2,entity.placement]);arrows.push([q2,shifted(shifted(q2,u,arrow),v,arrow*.35),shifted(shifted(q2,u,arrow),v,-arrow*.35)]);
    if(entity.kind==='diameter')arrows.push([q1,shifted(shifted(q1,u,-arrow),v,arrow*.35),shifted(shifted(q1,u,-arrow),v,-arrow*.35)]);
    labelPosition=entity.placement;rotation=0;definition.push(entity.center,entity.placement);
  }
  rotation=readableAngle(rotation);
  if(useNominalLabelAnchor&&rotation===-90)rotation=90;
  if(style.arrowType==='architectural-tick'&&entity.kind!=='angular'){
    const triangles=[...arrows];arrows.length=0;
    const halfWidth=style.tickWidth===undefined?null:positive(positive(style.tickWidth*factor,'Effective tick width')/2,'Half tick width');
    for(const triangle of triangles){const p=triangle[0],bx=midpoint(triangle[1].x,triangle[2].x)-p.x,by=midpoint(triangle[1].y,triangle[2].y)-p.y,length=Math.hypot(bx,by),dx=arrow*(bx-by)/length,dy=arrow*(by+bx)/length;
      const a=point({x:p.x-dx,y:p.y-dy}),b=point({x:p.x+dx,y:p.y+dy});segments.push([a,b]);
      if(halfWidth!==null){
        const length=positive(Math.hypot(b.x-a.x,b.y-a.y),'Tick direction length'),ox=-(b.y-a.y)/length*halfWidth,oy=(b.x-a.x)/length*halfWidth;
        const corners=[point({x:a.x+ox,y:a.y+oy}),point({x:b.x+ox,y:b.y+oy}),point({x:b.x-ox,y:b.y-oy}),point({x:a.x-ox,y:a.y-oy})];
        tickSegmentIndices.push(segments.length-1);arrows.push([corners[0],corners[1],corners[2]],[corners[0],corners[2],corners[3]]);
      }
    }
  }
  const[c,s]=angleBasis(rotation);
  if(linearOrAligned){
    const center=outsideLabel??{x:midpoint(q1.x,q2.x),y:midpoint(q1.y,q2.y)},normal={x:-s,y:c};
    // A moved label uses a guide in modes 0 and 1, and a midpoint in free movement.
    if(entity.textMidpoint){
      textMidpoint=entity.textMidpoint;
      labelPosition=shifted(projectedGuide??textMidpoint,normal,moveLine||leaderStyle?gap:-h/2);
      if(leader){
        const axis={x:c,y:s},origin=leader.origin;
        const projection=(textMidpoint.x-origin.x)*c+(textMidpoint.y-origin.y)*s;
        const rounding=8*Number.EPSILON*Math.max(1,Math.abs(textMidpoint.x),Math.abs(textMidpoint.y),Math.abs(origin.x),Math.abs(origin.y));
        const side=projection< -rounding?-1:1;
        const elbow=shifted(textMidpoint,axis,-side*gap);
        const landing=shifted(textMidpoint,axis,side*(leader.glyphWidth+gap));
        segments.push([origin,elbow],[elbow,landing]);
        labelPosition=shifted(labelPosition,axis,side*leader.glyphWidth/2);
      }
    }else{
      labelPosition=shifted(center,normal,useNominalLabelAnchor?gap:gap+h*.6);
      if(useNominalLabelAnchor)textMidpoint=shifted(labelPosition,normal,h/2);
    }
  }
  const textOrigin=point({x:labelPosition.x-width/2*c,y:labelPosition.y-width/2*s});
  const layout=textLayout({type:entity.type,position:textOrigin,text:label,height:h,rotation,style:style.textStyle},document);
  const fontFields=layout.lines[0].metricStatus?Object.fromEntries(['metricStatus','fontCapRatio','fontSHA256','renderText'].filter(k=>layout.lines[0][k]!==undefined).map(k=>[k,layout.lines[0][k]])):{};
  return{segments,arrows,texts:[{text:label,position:labelPosition,width,height:h,rotation,fontFamily:textStyle.fontFamily,widthFactor:textStyle.widthFactor,align:'center',...fontFields}],boundsPoints:[...segments.flat(),...arrows.flat(),...layout.corners],definitionPoints:definition,measurement,label,dimensionLine:[q1,q2],...(textMidpoint?{textMidpoint}:{}),...(tickSegmentIndices.length?{tickSegmentIndices}:{}),...(layout.warnings?.length?{warnings:layout.warnings}:{})};
}
export const dimensionGeometry=annotationPrimitives;
function validateLeader(entity,document){
  if(!Array.isArray(entity.points)||entity.points.length<2||entity.points.length>64)throw Error('LEADER requires 2 through 64 points.');entity.points.forEach(point);for(let i=1;i<entity.points.length;i++)if(samePoint(entity.points[i-1],entity.points[i]))throw Error('Adjacent LEADER points must differ.');
  if(!['closed-filled','architectural-tick'].includes(entity.arrowType))throw Error('Unsupported leader arrow type.');positive(entity.arrowSize,'Leader arrow size');
  validateText({type:'TEXT',position:entity.points.at(-1),text:entity.text,height:entity.height,rotation:0,style:entity.style},document);annotationPrimitives(entity,document).boundsPoints.forEach(point);
}
function normalizeImageResources(raw){
  if(raw===undefined)return[];if(!Array.isArray(raw)||raw.length>64)throw Error('Image resources must be an array of at most 64 items.');let total=0;const ids=new Set();return raw.map(item=>{
    if(!item||typeof item!=='object'||Array.isArray(item))throw Error('Malformed image resource.');for(const key of Object.keys(item))if(!['id','name','width','height','sourceName','mimeType','sha256','dataURL'].includes(key))throw Error('Unsupported image resource field.');
    for(const key of ['id','name','sourceName'])if(typeof item[key]!=='string'||!item[key]||item[key].length>(key==='sourceName'?2048:255)||/[\x00-\x1f]/.test(item[key]))throw Error('Invalid image resource identity.');if(ids.has(item.id))throw Error('Duplicate image resource ID.');ids.add(item.id);
    if(!Number.isInteger(item.width)||!Number.isInteger(item.height)||item.width<1||item.height<1||item.width>32768||item.height>32768||item.width*item.height>40000000)throw Error('Image dimensions exceed the 40M-pixel budget.');
    if(item.mimeType!==undefined&&!['image/jpeg','image/png'].includes(item.mimeType))throw Error('Only JPEG/PNG image resources are supported.');if(item.sha256!==undefined&&!/^[a-f0-9]{64}$/i.test(item.sha256))throw Error('Invalid image resource SHA256.');
    if(item.dataURL!==undefined){if(typeof item.dataURL!=='string'||item.dataURL.length>Math.ceil(8*1024*1024/3)*4+64)throw Error('Image resource exceeds 8MiB.');const match=/^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/]*={0,2})$/.exec(item.dataURL);if(!match||match[2].length%4||item.mimeType!==undefined&&item.mimeType!==match[1])throw Error('Malformed inline JPEG/PNG resource.');const bytes=match[2].length*3/4-(match[2].endsWith('==')?2:match[2].endsWith('=')?1:0);total+=bytes;if(total>16*1024*1024)throw Error('Inline image resources exceed 16MiB.');const raw=Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0)),view=new DataView(raw.buffer);let width,height;
      if(match[1]==='image/png'){if(raw.length<33||![137,80,78,71,13,10,26,10].every((b,i)=>raw[i]===b)||view.getUint32(8)!==13||String.fromCharCode(...raw.slice(12,16))!=='IHDR')throw Error('Inline PNG header is invalid.');width=view.getUint32(16);height=view.getUint32(20);}
      else{if(raw.length<4||raw[0]!==255||raw[1]!==216)throw Error('Inline JPEG header is invalid.');let p=2,segments=0;while(p<raw.length&&++segments<4096){if(raw[p++]!==255)throw Error('Malformed JPEG marker.');while(raw[p]===255)p++;const marker=raw[p++];if(marker===217||marker===218)break;if(marker===1||marker>=208&&marker<=215)continue;if(p+2>raw.length)throw Error('Truncated JPEG segment.');const length=view.getUint16(p);if(length<2||p+length>raw.length)throw Error('Truncated JPEG payload.');if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){if(length<8)throw Error('Invalid JPEG size segment.');height=view.getUint16(p+3);width=view.getUint16(p+5);break;}p+=length;}}
      if(width!==item.width||height!==item.height)throw Error('Inline image dimensions disagree with the resource metadata.');}
    return{...clone(item),...(item.dataURL&&item.mimeType===undefined?{mimeType:item.dataURL.startsWith('data:image/png;')?'image/png':'image/jpeg'}:{})};
  });
}
function normalizeRasterSettings(raw){scriptRecordFields(raw,['frame'],['frame'],'Raster settings');if(!Number.isInteger(raw.frame)||raw.frame<0||raw.frame>2)throw Error('Image frame must be0(hidden),1(display and plot),or2(display only).');return{frame:raw.frame};}
function imageCorners(entity){return[entity.position,point({x:entity.position.x+entity.uVector.x,y:entity.position.y+entity.uVector.y}),point({x:entity.position.x+entity.uVector.x+entity.vVector.x,y:entity.position.y+entity.uVector.y+entity.vVector.y}),point({x:entity.position.x+entity.vVector.x,y:entity.position.y+entity.vVector.y})];}
function validateImage(entity,document){point(entity.position);point(entity.uVector);point(entity.vVector);const u=Math.hypot(entity.uVector.x,entity.uVector.y),v=Math.hypot(entity.vVector.x,entity.vVector.y);if(!u||!v||!finite(u)||!finite(v)||Math.abs(entity.uVector.x/u*entity.vVector.y/v-entity.uVector.y/u*entity.vVector.x/v)<1e-10)throw Error('IMAGE vectors must span a finite noncollapsed parallelogram.');if(!document.imageResources?.some(r=>r.id===entity.resourceId))throw Error('IMAGE resource does not exist.');imageCorners(entity);}
export function dxfImageFileName(resource){return resource.sha256?`linecraft-image-${resource.sha256.toLowerCase()}.${resource.mimeType==='image/png'?'png':'jpg'}`:`linecraft-unresolved-${resource.id.replace(/[^a-z0-9_-]/gi,'_')}.${resource.mimeType==='image/png'?'png':'jpg'}`;}

function midpoint(a, b) {
  if (a === b) return a;
  return Math.sign(a) === Math.sign(b) ? a + (b - a) / 2 : a / 2 + b / 2;
}

function validateRectangle(points) {
  const [a, b, c, d] = points;
  const ux = b.x - a.x, uy = b.y - a.y, vx = d.x - a.x, vy = d.y - a.y;
  const uLength = Math.hypot(ux, uy), vLength = Math.hypot(vx, vy);
  if (!finite(uLength) || !finite(vLength) || uLength === 0 || vLength === 0) throw new Error('RECTANG needs finite, nonzero edge lengths.');
  const magnitude = Math.max(...points.flatMap(p => [Math.abs(p.x), Math.abs(p.y)]));
  // World-coordinate rounding grows with the origin, independently of the rectangle size.
  const ulp = Math.max(Number.MIN_VALUE, magnitude === 0 ? Number.MIN_VALUE : 2 ** (Math.floor(Math.log2(magnitude)) - 52));
  const spatialTolerance = Math.max(Math.max(uLength, vLength) * 1e-8, ulp * 4);
  const angularTolerance = Math.max(1e-8, 4 * (ulp / uLength + ulp / vLength));
  const cosine = (ux / uLength) * (vx / vLength) + (uy / uLength) * (vy / vLength);
  const closureX = ux + vx - (c.x - a.x), closureY = uy + vy - (c.y - a.y);
  if (!finite(cosine) || !finite(closureX) || !finite(closureY) || Math.abs(cosine) > angularTolerance || Math.abs(closureX) > spatialTolerance || Math.abs(closureY) > spatialTolerance) throw new Error('RECTANG must have four ordered rectangular corners.');
}

function angleBasis(degrees) {
  if (!finite(degrees)) throw new Error('Angle must be finite.');
  const normalized = degrees % 360;
  const radians = normalized * Math.PI / 180;
  return normalized === 0 ? [1, 0] : normalized === 90 || normalized === -270 ? [0, 1] : normalized === 180 || normalized === -180 ? [-1, 0] : normalized === 270 || normalized === -90 ? [0, -1] : [Math.cos(radians), Math.sin(radians)];
}
function readableAngle(angle){angle%=360;if(angle>180)angle-=360;if(angle<=-180)angle+=360;if(angle>90)angle-=180;if(angle<-90)angle+=180;return angle;}

function scalar(text, label) {
  if (typeof text === 'number' && finite(text)) return text;
  if (typeof text !== 'string' || !new RegExp(`^${NUMBER}$`).test(text.trim()) || !finite(Number(text))) throw new Error(`${label} must be a finite number.`);
  return Number(text);
}

function point(value) {
  if (!value || !finite(value.x) || !finite(value.y)) throw new Error('Enter finite X and Y coordinates.');
  if (value.z != null && value.z !== 0) throw new Error('Only the XY plane is supported; Z must be 0.');
  return { x: value.x, y: value.y };
}

/** Parse absolute Cartesian/polar or @relative coordinates. Angles use degrees CCW from +X. */
export function parseCoordinate(text, base = { x: 0, y: 0 },settings={}) {
  if (typeof text === 'object') return point(text);
  if (typeof text !== 'string') throw new Error('Enter a coordinate pair, such as 10,20 or @5,0.');
  let source = text.trim();
  const relative = source.startsWith('@');
  if (relative || source.startsWith('#')) source = source.slice(1).trim();
  const origin = relative ? point(base) : { x: 0, y: 0 };
  const components=source.split(',');
  if (components.length===2||components.length===3) {
    const x = parseLength(components[0],settings);
    const y = parseLength(components[1],settings);
    const z = components[2] == null ? 0 : parseLength(components[2],settings);
    if (!finite(z) || z !== 0) throw new Error('Only the XY plane is supported; Z must be 0.');
    return point({ x: origin.x + x, y: origin.y + y });
  }
  const polar=source.split('<');
  if (polar.length===2) {
    const distance = parseLength(polar[0],settings);
    const angle = parseAngle(polar[1],settings);
    if (!finite(distance) || !finite(angle)) throw new Error('Enter finite distance and angle values.');
    const cardinal = angleBasis(angle);
    return point({ x: origin.x + distance * cardinal[0], y: origin.y + distance * cardinal[1] });
  }
  throw new Error('Invalid point. Use X,Y, #X,Y, @dX,dY, or @distance<angle.');
}
const parsePoint2D=parseCoordinate;

function point3(value){
  if(!value||!finite(value.x)||!finite(value.y)||value.z!==undefined&&!finite(value.z))throw new Error('Enter finite X,Y,Z coordinates.');
  return{x:value.x,y:value.y,z:value.z===undefined?0:value.z};
}
const samePoint3=(a,b)=>a.x===b.x&&a.y===b.y&&(a.z??0)===(b.z??0);
export function parseCoordinate3D(text,base={x:0,y:0,z:0},settings={}){
  if(typeof text==='object')return point3(text);
  if(typeof text!=='string')throw new Error('Enter X,Y,Z or @dX,dY,dZ.');
  let source=text.trim();const relative=source.startsWith('@');if(relative||source.startsWith('#'))source=source.slice(1).trim();
  const components=source.split(',');if(![2,3].includes(components.length)||source.includes('<'))throw new Error('3D points use Cartesian X,Y,Z or @dX,dY,dZ; 3D polar input is not supported.');
  const origin=relative?point3(base):{x:0,y:0,z:0};return point3({x:origin.x+parseLength(components[0],settings),y:origin.y+parseLength(components[1],settings),z:origin.z+(components[2]===undefined?0:parseLength(components[2],settings))});
}
export function normalizeCamera3D(raw=DEFAULT_CAMERA3D){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('3D camera must be an object.');
  const camera={...DEFAULT_CAMERA3D,...raw,target:point3(raw.target===undefined?DEFAULT_CAMERA3D.target:raw.target),orbitCenter:raw.orbitCenter==null?null:point3(raw.orbitCenter)};
  if(!finite(camera.scale)||camera.scale<MIN_SCALE||camera.scale>MAX_SCALE||!finite(camera.yaw)||!finite(camera.pitch)||!finite(camera.roll)||camera.pitch<-90||camera.pitch>90)throw new Error('3D camera needs finite angles, pitch -90..90, and scale 0.000001..1000000.');
  if(!['iso','seiso','neiso','swiso','nwiso','top','bottom','front','back','left','right','custom'].includes(camera.mode)||!['shaded','wireframe'].includes(camera.renderMode)||!['orthographic','perspective'].includes(camera.projection)||typeof camera.autoTarget!=='boolean'||!finite(camera.distance)||camera.distance<1e-6||camera.distance>1e12||!finite(camera.fov)||camera.fov<5||camera.fov>150)throw new Error('Unsupported 3D camera mode, projection, distance, FOV or AutoTarget (distance 0.000001..1000000000000).');
  camera.yaw%=360;camera.roll%=360;return Object.fromEntries(Object.keys(DEFAULT_CAMERA3D).map(key=>[key,camera[key]]));
}
function faceNormal(vertices,face){
  const a=vertices[face[0]],b=vertices[face[1]],c=vertices[face[2]],u=[b.x-a.x,b.y-a.y,b.z-a.z],v=[c.x-a.x,c.y-a.y,c.z-a.z];
  const scale=Math.max(...u.map(Math.abs),...v.map(Math.abs));if(!finite(scale)||!scale)throw new Error('MESH face span is degenerate or exceeds the numeric range.');
  const [ux,uy,uz]=u.map(value=>value/scale),[vx,vy,vz]=v.map(value=>value/scale),normal={x:uy*vz-uz*vy,y:uz*vx-ux*vz,z:ux*vy-uy*vx};
  if(!finite(Math.hypot(normal.x,normal.y,normal.z))||Math.hypot(normal.x,normal.y,normal.z)<=Number.EPSILON*8)throw new Error('MESH contains a degenerate face.');return normal;
}
export function validateMesh(entity){
  if(!Array.isArray(entity.vertices)||entity.vertices.length<3||entity.vertices.length>MAX_MESH_VERTICES)throw new Error('MESH requires 3..100000 vertices.');
  if(!Array.isArray(entity.faces)||!entity.faces.length||entity.faces.length>MAX_MESH_FACES)throw new Error('MESH requires 1..200000 faces.');
  entity.vertices.forEach(point3);const used=new Set();
  for(const face of entity.faces){
    if(!Array.isArray(face)||![3,4].includes(face.length)||new Set(face).size!==face.length||face.some(index=>!Number.isInteger(index)||index<0||index>=entity.vertices.length))throw new Error('MESH faces require 3 or 4 distinct valid vertex indices.');
    face.forEach(index=>used.add(index));faceNormal(entity.vertices,face);if(face.length===4)faceNormal(entity.vertices,[face[0],face[2],face[3]]);
  }
  if(used.size!==entity.vertices.length)throw new Error('MESH vertices must belong to a face.');
  if(entity.primitive!==undefined&&!['BOX','CYLINDER','SPHERE','EXTRUDE'].includes(entity.primitive))throw new Error('Unsupported MESH primitive label.');return entity;
}
function validatePolyline3D(points,closed){
  if(!Array.isArray(points)||points.length<(closed?3:2)||points.length>MAX_MESH_VERTICES)throw new Error('3DPOLY requires 2..100000 points, or at least 3 when closed.');
  if(typeof closed!=='boolean')throw new Error('3DPOLY closed flag must be boolean.');points.forEach(point3);
  for(let i=1;i<points.length;i++)if(samePoint3(points[i-1],points[i]))throw new Error('Adjacent 3DPOLY vertices must differ.');
  if(closed&&samePoint3(points[0],points.at(-1)))throw new Error('Closed 3DPOLY stores distinct terminal vertices.');
}
function meshResult(vertices,faces,primitive){return validateMesh({type:'MESH',vertices:vertices.map(point3),faces,primitive});}
function signedHeight(value){if(!finite(value)||value===0)throw new Error('Height must be nonzero and finite.');return value;}
function validateBoxBase(a,b){
  if(a.z!==b.z)throw new Error('BOX opposite corner must lie in the first corner XY plane.');if(a.x===b.x||a.y===b.y)throw new Error('BOX needs nonzero length and width.');
  validateRectangle([{x:a.x,y:a.y},{x:b.x,y:a.y},{x:b.x,y:b.y},{x:a.x,y:b.y}]);
}
function validateCylinderRadius(center,radius){
  positive(radius,'Cylinder radius');const ring=Array.from({length:32},(_,i)=>{const[x,y]=angleBasis(i*360/32);return point3({x:center.x+radius*x,y:center.y+radius*y,z:center.z});});
  for(let i=0;i<ring.length;i++)faceNormal([center,ring[i],ring[(i+1)%ring.length]],[0,1,2]);return radius;
}
export function makeBoxMesh(rawFirst,rawOpposite,height){
  const a=point3(rawFirst),b=point3(rawOpposite);signedHeight(height);validateBoxBase(a,b);
  const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y),vertices=[];
  for(const z of [a.z,a.z+height])vertices.push({x:x0,y:y0,z},{x:x1,y:y0,z},{x:x1,y:y1,z},{x:x0,y:y1,z});
  const faces=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];if(height<0)faces.forEach(face=>face.reverse());return meshResult(vertices,faces,'BOX');
}
export function makeCylinderMesh(rawCenter,radius,height,segmentsCount=32){
  const c=point3(rawCenter);positive(radius,'Cylinder radius');signedHeight(height);if(!Number.isInteger(segmentsCount)||segmentsCount<3||segmentsCount>128)throw new Error('Cylinder segments must be an integer from 3 through 128.');
  const vertices=[],faces=[];for(const z of [c.z,c.z+height])for(let j=0;j<segmentsCount;j++){const[x,y]=angleBasis(j*360/segmentsCount);vertices.push({x:c.x+radius*x,y:c.y+radius*y,z});}
  const bottom=vertices.length;vertices.push({...c},{...c,z:c.z+height});
  for(let j=0;j<segmentsCount;j++){const next=(j+1)%segmentsCount;faces.push([j,next,next+segmentsCount,j+segmentsCount],[bottom,next,j],[bottom+1,j+segmentsCount,next+segmentsCount]);}
  if(height<0)faces.forEach(face=>face.reverse());return meshResult(vertices,faces,'CYLINDER');
}
export function makeSphereMesh(rawCenter,radius,latitudeSegments=16,longitudeSegments=32){
  const c=point3(rawCenter);positive(radius,'Sphere radius');if(!Number.isInteger(latitudeSegments)||latitudeSegments<3||latitudeSegments>64||!Number.isInteger(longitudeSegments)||longitudeSegments<3||longitudeSegments>128)throw new Error('Sphere subdivisions are bounded integers: latitude 3..64, longitude 3..128.');
  const vertices=[{...c,z:c.z+radius}],faces=[];
  for(let i=1;i<latitudeSegments;i++){const polar=i*Math.PI/latitudeSegments;for(let j=0;j<longitudeSegments;j++){const[x,y]=angleBasis(j*360/longitudeSegments);vertices.push({x:c.x+radius*Math.sin(polar)*x,y:c.y+radius*Math.sin(polar)*y,z:c.z+radius*Math.cos(polar)});}}
  const south=vertices.length;vertices.push({...c,z:c.z-radius});const ring=(i,j)=>1+(i-1)*longitudeSegments+(j+longitudeSegments)%longitudeSegments;
  for(let j=0;j<longitudeSegments;j++){faces.push([0,ring(1,j),ring(1,j+1)]);for(let i=1;i<latitudeSegments-1;i++)faces.push([ring(i,j),ring(i+1,j),ring(i+1,j+1),ring(i,j+1)]);faces.push([south,ring(latitudeSegments-1,j+1),ring(latitudeSegments-1,j)]);}
  return meshResult(vertices,faces,'SPHERE');
}
/** Normalize locally, reject self intersections, and ear-clip a simple concave XY polygon. */
export function triangulatePolygon(rawPoints,{preserveVertices=false}={}){
  if(!Array.isArray(rawPoints)||rawPoints.length<3||rawPoints.length>MAX_EXTRUSION_VERTICES)throw new Error('EXTRUDE profiles require 3..4096 vertices.');
  const original=rawPoints.map(point),origin=original[0],scale=Math.max(...original.flatMap(p=>[Math.abs(p.x-origin.x),Math.abs(p.y-origin.y)]));
  if(!finite(scale)||scale===0)throw new Error('EXTRUDE profile span is degenerate or exceeds the numeric range.');
  let vertices=original.map((p,index)=>({x:(p.x-origin.x)/scale,y:(p.y-origin.y)/scale,index}));const tolerance=Number.EPSILON*64;
  const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x),on=(a,b,p)=>Math.abs(cross(a,b,p))<=tolerance&&p.x>=Math.min(a.x,b.x)-tolerance&&p.x<=Math.max(a.x,b.x)+tolerance&&p.y>=Math.min(a.y,b.y)-tolerance&&p.y<=Math.max(a.y,b.y)+tolerance;
  for(let i=0;i<vertices.length;i++)for(let j=i+1;j<vertices.length;j++){if(j===i+1||i===0&&j===vertices.length-1)continue;const a=vertices[i],b=vertices[(i+1)%vertices.length],c=vertices[j],d=vertices[(j+1)%vertices.length],abC=cross(a,b,c),abD=cross(a,b,d),cdA=cross(c,d,a),cdB=cross(c,d,b);if(on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)||abC*abD<0&&cdA*cdB<0)throw new Error('EXTRUDE profile must be simple, without self-intersections or touching edges.');}
  let changed=!preserveVertices;while(changed&&vertices.length>3){changed=false;for(let i=0;i<vertices.length;i++)if(on(vertices[(i-1+vertices.length)%vertices.length],vertices[(i+1)%vertices.length],vertices[i])){vertices.splice(i,1);changed=true;break;}}
  let twiceArea=0;vertices.forEach((p,i)=>{const q=vertices[(i+1)%vertices.length];twiceArea+=p.x*q.y-q.x*p.y;});if(Math.abs(twiceArea)<=tolerance)throw new Error('EXTRUDE profile has zero or numerically unresolved area.');if(twiceArea<0)vertices.reverse();
  const remaining=vertices.map((_,i)=>i),triangles=[];
  while(remaining.length>3){let clipped=false;for(let i=0;i<remaining.length;i++){const ia=remaining[(i-1+remaining.length)%remaining.length],ib=remaining[i],ic=remaining[(i+1)%remaining.length],a=vertices[ia],b=vertices[ib],c=vertices[ic];if(cross(a,b,c)<=tolerance)continue;
    if(remaining.some(index=>![ia,ib,ic].includes(index)&&cross(a,b,vertices[index])>=-tolerance&&cross(b,c,vertices[index])>=-tolerance&&cross(c,a,vertices[index])>=-tolerance))continue;
    triangles.push([ia,ib,ic]);remaining.splice(i,1);clipped=true;break;}
    if(!clipped)throw new Error('EXTRUDE triangulation could not resolve this polygon.');
  }triangles.push([...remaining]);return{points:vertices.map(vertex=>({...original[vertex.index]})),triangles,...(preserveVertices?{indices:vertices.map(vertex=>vertex.index)}:{})};
}
export function extrudeProfile(entity,height){
  signedHeight(height);if(!['RECTANG','PLINE'].includes(entity.type)||entity.type==='PLINE'&&!entity.closed)throw new Error('EXTRUDE requires a closed planar RECTANG or PLINE.');straightOnly(entity,'EXTRUDE');
  const{points,triangles}=triangulatePolygon(entity.points),n=points.length,vertices=[...points.map(p=>({...p,z:0})),...points.map(p=>({...p,z:height}))],faces=[];
  for(const t of triangles)faces.push([...t].reverse(),t.map(index=>index+n));
  for(let i=0;i<n;i++)faces.push([i,(i+1)%n,(i+1)%n+n,i+n]);if(height<0)faces.forEach(face=>face.reverse());
  return{...meshResult(vertices,faces,'EXTRUDE'),layer:entity.layer,...(entity.color?{color:entity.color}:{}),...(entity.lineweight!==undefined?{lineweight:entity.lineweight}:{})};
}
export function spatialProfilePlane(entity){
  if(entity.type!=='POLY3D'||!entity.closed||entity.points.length<3)throw new Error('EXTRUDE spatial profiles must be closed planar POLY3D paths.');
  const origin=point3(entity.points[0]);let ucs=null;
  for(let i=1;i<entity.points.length-1&&!ucs;i++)try{ucs=ucsFromThreePoints(origin,entity.points[i],entity.points[i+1]);}catch{}
  if(!ucs)throw new Error('Spatial profile needs three noncollinear vertices.');
  let span=0;for(const p of entity.points)span=Math.max(span,Math.hypot(p.x-origin.x,p.y-origin.y,p.z-origin.z));
  if(!finite(span)||entity.points.some(p=>Math.abs(worldToPlane(p,ucs).z)>Math.max(1,span)*1e-9))throw new Error('EXTRUDE spatial profile must be planar.');
  triangulatePolygon(entity.points.map(p=>{const q=worldToPlane(p,ucs);return{x:q.x,y:q.y};}));return ucs;
}
export function extrudeSpatialProfile(entity,height){const ucs=spatialProfilePlane(entity),local={...entity,type:'PLINE',points:entity.points.map(p=>{const q=worldToPlane(p,ucs);return{x:q.x,y:q.y};}),closed:true},mesh=extrudeProfile(local,height);mesh.vertices=mesh.vertices.map(p=>planeToWorld(p,ucs));validateMesh(mesh);return mesh;}

/** Project for connectivity decisions only; stored surface coordinates are exact copies. */
export function makePlanarSurface(points){
  validatePolyline3D(points,true);
  if(points.length>MAX_EXTRUSION_VERTICES)throw Error('Surface creation is limited to 4096 boundary vertices.');
  const plane=spatialProfilePlane({type:'POLY3D',points,closed:true});
  const local=points.map(p=>{const q=worldToPlane(p,plane);return{x:q.x,y:q.y};});
  const {triangles,indices}=triangulatePolygon(local,{preserveVertices:true});
  return validateMesh({type:'MESH',vertices:points.map(point3),faces:triangles.map(face=>face.map(i=>indices[i]))});
}

/** A bounded, planar disk with one simple boundary; no holes or overlapping faces. */
export function planarMeshSurface(entity){
  if(entity.type!=='MESH')throw Error('Choose a planar mesh surface.');
  if(entity.vertices?.length>MAX_EXTRUSION_VERTICES||entity.faces?.length>MAX_EXTRUSION_VERTICES*2)throw Error('Surface extrusion is limited to 4096 vertices and 8192 faces.');
  validateMesh(entity);
  const triangles=entity.faces.flatMap(f=>f.length===3?[[...f]]:[[f[0],f[1],f[2]],[f[0],f[2],f[3]]]);
  if(triangles.length>MAX_EXTRUSION_VERTICES*2)throw Error('Surface extrusion is limited to 8192 triangles.');
  const plane=ucsFromThreePoints(...triangles[0].map(i=>entity.vertices[i])),origin=entity.vertices[0];
  // Use the direct face cross product for the offset, avoiding a second basis cross.
  const normal=faceNormal(entity.vertices,triangles[0]),normalLength=Math.hypot(normal.x,normal.y,normal.z);
  plane.zAxis={x:normal.x/normalLength,y:normal.y/normalLength,z:normal.z/normalLength};
  const local=entity.vertices.map(p=>worldToPlane(p,plane));
  let span=0;for(const p of entity.vertices)span=Math.max(span,Math.hypot(p.x-origin.x,p.y-origin.y,p.z-origin.z));
  if(!finite(span)||local.some(p=>Math.abs(p.z)>Math.max(1,span)*1e-9))throw Error('EXTRUDE requires a planar surface.');
  const scale=Math.max(...local.flatMap(p=>[Math.abs(p.x),Math.abs(p.y)]));
  if(!finite(scale)||!scale)throw Error('Surface span is numerically unresolved.');
  const points=local.map(p=>({x:p.x/scale,y:p.y/scale})),tolerance=Number.EPSILON*64;
  const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const on=(a,b,p)=>Math.abs(cross(a,b,p))<=tolerance&&p.x>=Math.min(a.x,b.x)-tolerance&&p.x<=Math.max(a.x,b.x)+tolerance&&p.y>=Math.min(a.y,b.y)-tolerance&&p.y<=Math.max(a.y,b.y)+tolerance;
  const edges=new Map();
  for(const face of triangles){
    if(cross(...face.map(i=>points[i]))<=tolerance)throw Error('Surface faces must have consistent nondegenerate orientation.');
    for(let i=0;i<3;i++){const a=face[i],b=face[(i+1)%3],key=a<b?`${a}:${b}`:`${b}:${a}`,uses=edges.get(key)||[];uses.push([a,b]);edges.set(key,uses);}
  }
  const boundaryEdges=[];
  for(const uses of edges.values()){
    if(uses.length===1)boundaryEdges.push(uses[0]);
    else if(uses.length!==2||uses[0][0]!==uses[1][1]||uses[0][1]!==uses[1][0])throw Error('Surface must be manifold without overlapping or reversed faces.');
  }
  if(boundaryEdges.length<3)throw Error('Surface needs one open boundary, not a closed solid.');
  const next=new Map(),incoming=new Set();
  for(const [a,b]of boundaryEdges){if(next.has(a)||incoming.has(b))throw Error('Surface boundary cannot branch or touch itself.');next.set(a,b);incoming.add(b);}
  const boundary=[],seen=new Set();let vertex=boundaryEdges[0][0];
  while(!seen.has(vertex)){if(!next.has(vertex))throw Error('Surface boundary must close.');seen.add(vertex);boundary.push(vertex);vertex=next.get(vertex);}
  if(vertex!==boundary[0]||boundary.length!==boundaryEdges.length||entity.vertices.length-edges.size+triangles.length!==1)throw Error('Surface must be connected with one boundary and no holes.');
  // Validate the boundary independently from its stored triangulation.
  triangulatePolygon(boundary.map(i=>points[i]),{preserveVertices:true});
  const unique=[...edges.values()].map(uses=>uses[0]);
  for(let i=0;i<unique.length;i++)for(let j=i+1;j<unique.length;j++){
    const [ai,bi]=unique[i],[ci,di]=unique[j],a=points[ai],b=points[bi],c=points[ci],d=points[di];
    if(Math.max(a.x,b.x)<Math.min(c.x,d.x)-tolerance||Math.max(c.x,d.x)<Math.min(a.x,b.x)-tolerance||Math.max(a.y,b.y)<Math.min(c.y,d.y)-tolerance||Math.max(c.y,d.y)<Math.min(a.y,b.y)-tolerance)continue;
    const shared=[ai,bi].filter(v=>v===ci||v===di);
    if(shared.length){const v=points[shared[0]],p=points[ai===shared[0]?bi:ai],q=points[ci===shared[0]?di:ci];if(on(v,p,q)||on(v,q,p))throw Error('Surface edges overlap.');continue;}
    if(on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)||cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)throw Error('Surface edges intersect or overlap.');
  }
  return{plane,triangles,boundary};
}

export function extrudeMeshSurface(entity,height){
  return extrudePreparedMeshSurface(entity,height,planarMeshSurface(entity));
}
function extrudePreparedMeshSurface(entity,height,{plane,triangles,boundary}){
  signedHeight(height);const n=entity.vertices.length,normal=plane.zAxis;
  const vertices=[...entity.vertices.map(point3),...entity.vertices.map(p=>point3({x:p.x+height*normal.x,y:p.y+height*normal.y,z:p.z+height*normal.z}))],faces=[];
  for(const f of triangles)faces.push([...f].reverse(),f.map(i=>i+n));
  for(let i=0;i<boundary.length;i++){const a=boundary[i],b=boundary[(i+1)%boundary.length];faces.push([a,b,b+n,a+n]);}
  if(height<0)faces.forEach(f=>f.reverse());
  const {id,vertices:discardVertices,faces:discardFaces,primitive:discardPrimitive,...properties}=entity;
  return validateMesh({...properties,type:'MESH',vertices,faces,primitive:'EXTRUDE'});
}
export function extrudeCircleProfile(entity,height){const spatial=entity.type==='CIRCLE3D',plane=spatial?{origin:entity.center,xAxis:entity.xAxis,yAxis:entity.yAxis,normal:normalizeUCS({origin:entity.center,xAxis:entity.xAxis,yAxis:entity.yAxis}).zAxis}:constructionPlane(presetUCS('XY',{...entity.center,z:0})),mesh=makeCylinderMesh({x:0,y:0,z:0},entity.radius,height,32);mesh.vertices=mesh.vertices.map(p=>planeToWorld(p,plane));mesh.primitive='EXTRUDE';mesh.layer=entity.layer;if(entity.color)mesh.color=entity.color;if(entity.lineweight!==undefined)mesh.lineweight=entity.lineweight;validateMesh(mesh);return mesh;}
export function entityEdges(entity,document={}){
  if(SPATIAL_CURVES.has(entity.type)){const points=sampleSpatialCurve(entity);return points.slice(0,-1).map((p,i)=>[p,points[i+1]]);}
  if(entity.type==='MESH'){const seen=new Set(),edges=[];for(const face of entity.faces)face.forEach((index,i)=>{const next=face[(i+1)%face.length],key=index<next?`${index}:${next}`:`${next}:${index}`;if(!seen.has(key)){seen.add(key);edges.push([entity.vertices[index],entity.vertices[next]]);}});return edges;}
  if(entity.type==='POLY3D')return entity.points.slice(0,entity.closed?undefined:-1).map((p,i)=>[p,entity.points[(i+1)%entity.points.length]]);
  return segments(entity,document);
}
export function bounds3D(entities,document={}){
  let result=null;for(const entity of entities)for(const p of entityPoints(entity,document)){const z=p.z??0;if(!result)result={minX:p.x,maxX:p.x,minY:p.y,maxY:p.y,minZ:z,maxZ:z};else{result.minX=Math.min(result.minX,p.x);result.maxX=Math.max(result.maxX,p.x);result.minY=Math.min(result.minY,p.y);result.maxY=Math.max(result.maxY,p.y);result.minZ=Math.min(result.minZ,z);result.maxZ=Math.max(result.maxZ,z);}}return result;
}
export function rotateEntity3D(entity,rawBase,axis,degrees){
  if(!TYPES3D.has(entity.type))throw new Error('ROTATE3D supports MESH and POLY3D only.');
  const base=point3(rawBase);
  if(!['X','Y','Z'].includes(axis)||!finite(degrees))throw new Error('ROTATE3D requires world axis X/Y/Z and a finite angle.');
  const [c,s]=angleBasis(degrees);
  const mapping=p=>{
    const x=p.x-base.x,y=p.y-base.y,z=p.z-base.z;
    if(axis==='X')return {x:p.x,y:base.y+y*c-z*s,z:base.z+y*s+z*c};
    if(axis==='Y')return {x:base.x+x*c+z*s,y:p.y,z:base.z-x*s+z*c};
    return {x:base.x+x*c-y*s,y:base.y+x*s+y*c,z:p.z};
  };
  const rotateDirection=({x,y,z})=>{
    if(axis==='X')return {x,y:y*c-z*s,z:y*s+z*c};
    if(axis==='Y')return {x:x*c+z*s,y,z:-x*s+z*c};
    return {x:x*c-y*s,y:x*s+y*c,z};
  };
  const source=clone(entity);
  if(SPATIAL_CURVES.has(entity.type)){
    source.xAxis=rotateDirection(entity.xAxis);
    source.yAxis=rotateDirection(entity.yAxis);
  }else if(source.type==='POLY3D'&&source.dxfPolyline2D){
    const plane=source.dxfPolyline2D;
    const normal=rotateDirection(plane.normal??{x:0,y:0,z:1});
    if(normal.x===0&&normal.y===0&&normal.z===1)delete plane.normal;
    else plane.normal=normal;
  }
  return mapEntity(source,mapping);
}

export function entityPoints(entity,document={}) {
  if(entity.type==='VIEWPORT')return viewportBoundaryPoints(entity);
  if(SPATIAL_CURVES.has(entity.type))return spatialCurveBounds(entity);
  if(entity.type==='ELLIPSE')return ellipseBoundsPoints(entity);
  if(entity.type==='SPLINE')return splineBoundsPoints(entity);
  if(entity.type==='HATCH')return entityPoints(entity.boundary,document);
  if(entity.type==='INSERT')return visibleInsertEntities(entity,document).flatMap(child=>entityPoints(child,document));
  if(entity.type==='MESH')return entity.vertices;
  if(entity.type==='POLY3D')return entity.points;
  if(entity.type==='IMAGE')return imageCorners(entity);
  if(TEXT_TYPES.has(entity.type)||entity.type==='DIMENSION'||entity.type==='LEADER')return annotationPrimitives(entity,document).boundsPoints;
  if (entity.type === 'ARC') return [arcPoint(entity,0), arcPoint(entity,1), ...arcQuadrantPoints(entity)];
  if (entity.type === 'CIRCLE') {
    const { center: c, radius: r } = entity;
    return [{ x: c.x + r, y: c.y }, { x: c.x, y: c.y + r }, { x: c.x - r, y: c.y }, { x: c.x, y: c.y - r }];
  }
  if(hasPolylineArcs(entity))return[...entity.points,...polylinePieces(entity).flatMap(({arc})=>arc?[0,90,180,270].filter(angle=>angleOnArc(arc,angle)).map(angle=>{const[x,y]=angleBasis(angle);return{x:arc.center.x+arc.radius*x,y:arc.center.y+arc.radius*y};}):[])];
  return entity.type === 'LINE' ? [entity.start, entity.end] : ['RECTANG', 'PLINE'].includes(entity.type) ? entity.points : [];
}

export function entityGripPoints(entity,document={}) {
  if(entity.type==='VIEWPORT'){const points=viewportBoundaryPoints(entity);return[...points,...points.map((a,i)=>{const b=points[(i+1)%points.length];return{x:midpoint(a.x,b.x),y:midpoint(a.y,b.y)};})];}
  if(entity.type==='CIRCLE3D')return[entity.center,...[0,.25,.5,.75].map(t=>spatialCurvePoint(entity,t))];
  if(entity.type==='ARC3D')return[spatialCurvePoint(entity,0),spatialCurvePoint(entity,.5),spatialCurvePoint(entity,1),entity.center];
  if(entity.type==='ELLIPSE')return[entity.center,ellipsePoint(entity,0),ellipsePoint(entity,.25)];
  if(entity.type==='SPLINE')return entity.controlPoints;
  if(entity.type==='HATCH')return entityGripPoints(entity.boundary,document);
  if(entity.type==='INSERT')return[entity.position];
  if(entity.type==='IMAGE')return imageCorners(entity);
  if(entity.type==='LEADER'||entity.type==='PLINE')return entity.points;
  if(TEXT_TYPES.has(entity.type))return entity.type==='MTEXT'?[entity.position,textWorld(entity,entity.width,0)]:[entity.position];
  if(entity.type==='DIMENSION')return entity.kind==='angular'?[entity.vertex,entity.p1,entity.p2,entity.placement]:['linear','aligned'].includes(entity.kind)?[entity.p1,entity.p2,entity.placement]:[entity.center,entity.placement];
  return entity.type === 'ARC' ? [arcPoint(entity,0),arcPoint(entity,0.5),arcPoint(entity,1),{...entity.center}] : entity.type === 'CIRCLE' ? [{ ...entity.center }, ...entityPoints(entity,document)] : entityPoints(entity,document);
}

function validateCircle(center, radius) {
  point(center);
  if (!finite(radius) || radius <= 0) throw new Error('CIRCLE radius must be positive and finite.');
  for (const value of [center.x + radius, center.x - radius, center.y + radius, center.y - radius]) if (!finite(value)) throw new Error('CIRCLE extents must be finite.');
}

const positiveAngle = angle => {const value=angle%360;return value<0?value+360:value;};
function validateArc(entity) {
  validateCircle(entity.center,entity.radius);
  if (!finite(entity.startAngle) || !finite(entity.sweepAngle) || entity.sweepAngle === 0 || Math.abs(entity.sweepAngle) >= 360) throw new Error('ARC needs a finite start angle and a nonzero sweep smaller than 360 degrees.');
}

export function arcPoint(entity, fraction) {
  const [cosine,sine]=angleBasis(entity.startAngle%360+entity.sweepAngle*fraction);
  return {x:entity.center.x+entity.radius*cosine,y:entity.center.y+entity.radius*sine};
}

// Share the swept cardinal points between bounds and quadrant snaps.
function arcQuadrantPoints(entity, forSnap=false) {
  const points = [];
  for (const angle of [0,90,180,270]) {
    if (!(forSnap ? arcContains(entity,angle) : angleOnArc(entity,angle))) continue;
    const [x,y] = angleBasis(angle);
    points.push({x:entity.center.x+entity.radius*x, y:entity.center.y+entity.radius*y});
  }
  return points;
}

function angleOnArc(entity, angle) {
  const start=entity.startAngle%360;
  const difference=entity.sweepAngle>0?positiveAngle(angle%360-start):positiveAngle(start-angle%360);
  return difference<=Math.abs(entity.sweepAngle)+1e-11;
}

/** Original circumcircle calculation anchored at the first point to limit origin cancellation. */
export function arcThroughPoints(rawFirst,rawMiddle,rawLast) {
  const a=point(rawFirst),b=point(rawMiddle),c=point(rawLast);
  if(samePoint(a,b)||samePoint(a,c)||samePoint(b,c))throw new Error('ARC requires three distinct points.');
  const scale=Math.max(Math.hypot(b.x-a.x,b.y-a.y),Math.hypot(c.x-a.x,c.y-a.y));
  if(!finite(scale)||!scale)throw new Error('ARC point span exceeds the supported numeric range.');
  const bx=(b.x-a.x)/scale,by=(b.y-a.y)/scale,cx=(c.x-a.x)/scale,cy=(c.y-a.y)/scale;
  const determinant=bx*cy-by*cx;
  if(Math.abs(determinant)<=Number.EPSILON*16)throw new Error('ARC points are collinear or numerically indistinguishable from collinear.');
  const bSquared=bx*bx+by*by,cSquared=cx*cx+cy*cy;
  const center=point({x:a.x+scale*(bSquared*cy-cSquared*by)/(2*determinant),y:a.y+scale*(bx*cSquared-cx*bSquared)/(2*determinant)});
  const radius=Math.hypot(a.x-center.x,a.y-center.y),startAngle=Math.atan2(a.y-center.y,a.x-center.x)*180/Math.PI,endAngle=Math.atan2(c.y-center.y,c.x-center.x)*180/Math.PI;
  const sweepAngle=determinant>0?positiveAngle(endAngle-startAngle):-positiveAngle(startAngle-endAngle);
  const entity={type:'ARC',center,radius,startAngle,sweepAngle}; validateArc(entity); return entity;
}

function validatePolyline(points, closed) {
  if (!Array.isArray(points) || points.length < (closed ? 3 : 2)) throw new Error('PLINE requires two points, or three points when closed.');
  points.forEach(point);
  for (let index = 1; index < points.length; index++) if (samePoint(points[index - 1], points[index])) throw new Error('Adjacent PLINE vertices must differ.');
  if (closed && samePoint(points[0], points.at(-1))) throw new Error('Closed PLINE stores distinct end vertices.');
}


// PLINE arc segments use DXF bulges: bulges[i] belongs to the segment from
// vertex i to the next, and is tan(sweep/4), positive counterclockwise. A
// PLINE without arcs stores no bulges; width is one constant global width.
export const hasPolylineArcs=entity=>entity?.type==='PLINE'&&Array.isArray(entity.bulges)&&entity.bulges.some(bulge=>bulge!==0);
export function bulgeArc(a,b,bulge){
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),offset=d*(1-bulge*bulge)/(4*bulge),center={x:(a.x+b.x)/2-dy/d*offset,y:(a.y+b.y)/2+dx/d*offset};
  return{center,radius:d*(1+bulge*bulge)/(4*Math.abs(bulge)),startAngle:Math.atan2(a.y-center.y,a.x-center.x)*180/Math.PI,sweepAngle:4*Math.atan(bulge)*180/Math.PI};
}
export function polylinePieces(entity){
  const points=entity.points,n=points.length;return Array.from({length:entity.closed?n:n-1},(_,index)=>{const start=points[index],end=points[(index+1)%n],bulge=entity.bulges?.[index]??0;return{index,start,end,bulge,arc:bulge?bulgeArc(start,end,bulge):null};});
}
export function polylineDisplayPoints(entity,stepDegrees=4){
  if(!hasPolylineArcs(entity))return entity.points;const out=[];
  for(const piece of polylinePieces(entity)){out.push(piece.start);if(piece.arc){const steps=Math.max(2,Math.ceil(Math.abs(piece.arc.sweepAngle)/stepDegrees));for(let k=1;k<steps;k++)out.push(arcPoint(piece.arc,k/steps));}}
  if(!entity.closed)out.push(entity.points.at(-1));return out;
}
export function polylineMeasure(entity){
  let length=0,area=0;const origin=entity.points[0];
  for(const {start:a,end:b,arc} of polylinePieces(entity)){
    area+=(a.x-origin.x)*(b.y-origin.y)-(b.x-origin.x)*(a.y-origin.y);
    if(arc){const theta=arc.sweepAngle*Math.PI/180;length+=arc.radius*Math.abs(theta);area+=arc.radius*arc.radius*(theta-Math.sin(theta));}else length+=Math.hypot(b.x-a.x,b.y-a.y);
  }
  return{length,area:entity.closed?Math.abs(area)/2:undefined};
}
function validatePolylineExtras(entity){
  if(entity.bulges!==undefined){
    if(!Array.isArray(entity.bulges)||entity.bulges.length!==entity.points.length||entity.bulges.some(bulge=>!finite(bulge)))throw new Error('PLINE bulges must hold one finite number per vertex.');
    for(const {arc} of polylinePieces(entity))if(arc){validateCircle(arc.center,arc.radius);if(!finite(arc.startAngle))throw new Error('PLINE arc segment is out of range.');}
  }
  if(entity.width!==undefined&&(!finite(entity.width)||entity.width<0))throw new Error('PLINE width must be zero or positive and finite.');
}
const straightOnly=(entity,action)=>{if(hasPolylineArcs(entity))throw new Error(`${action} does not yet accept polylines with arc segments; EXPLODE the polyline first.`);};

export function horizontalPolylineElevation(points){
  const first=points[0]?.z;
  return finite(first)&&points.every(point=>point.z===first)?first:undefined;
}

export function vertexAlignedPolylinePaths(points,closed,pattern){
  const period=pattern.reduce((total,length)=>total+length,0);
  const segments=points.slice(0,closed?undefined:-1).map((start,index)=>{
    const end=points[(index+1)%points.length];
    const dx=end.x-start.x,dy=end.y-start.y,length=Math.hypot(dx,dy);
    if(length<period)return {end};
    // Split the excess equally between the two half-dashes at the ends.
    const inset=(pattern[0]+length%period)/(2*length);
    const interior=[{x:start.x+dx*inset,y:start.y+dy*inset},{x:end.x-dx*inset,y:end.y-dy*inset}];
    return {end,interior};
  });
  const interiors=segments.flatMap(segment=>segment.interior?[segment.interior]:[]);
  // Use a gap as the seam of a closed path to leave its vertices joined.
  const seamIndex=closed?segments.findIndex(segment=>segment.interior):-1;
  const seam=segments[seamIndex];
  const ordered=seam?segments.slice(seamIndex+1).concat(segments.slice(0,seamIndex)):
    closed?segments.slice(0,-1):segments;
  let run=[seam?.interior[1]??points[0]];
  const vertexPaths=[run];
  if(seam)run.push(seam.end);
  for(const {end,interior} of ordered){
    if(interior){
      run.push(interior[0]);
      run=[interior[1]];
      vertexPaths.push(run);
    }
    run.push(end);
  }
  if(seam)run.push(seam.interior[0]);
  return {vertexPaths,interiors,closeVertexPath:closed&&!seam};
}

function mapEntity(entity, mapping, radiusFactor = 1,rawDocument={}) {
  const transformed = clone(entity);
  if(entity.type==='VIEWPORT'){const points=normalizeViewportBoundary(viewportBoundaryPoints(entity).map(p=>point(mapping(p))));transformed.frame=viewportFrameFromPoints(points);transformed.points=points;const f=transformed.frame,corners=viewportBoundaryPoints({frame:f});if(entity.boundary||points.some((p,i)=>p.x!==corners[i]?.x||p.y!==corners[i]?.y))transformed.boundary=points;else delete transformed.boundary;}
  else if(SPATIAL_CURVES.has(entity.type)){transformed.center=point3(mapping(entity.center));transformed.radius*=radiusFactor;validateSpatialCurve(transformed);}
  else if(entity.type==='ELLIPSE'){
    transformed.center=point(mapping(entity.center));transformed.major=point({x:entity.major.x*radiusFactor,y:entity.major.y*radiusFactor});validateEllipse(transformed);
  }else if(entity.type==='SPLINE'){
    transformed.controlPoints=entity.controlPoints.map(p=>point(mapping(p)));validateSpline(transformed);splineBoundsPoints(transformed).forEach(point);
  }else if(entity.type==='HATCH'){
    transformed.boundary=mapEntity(entity.boundary,mapping,radiusFactor,rawDocument);transformed.origin=point(mapping(entity.origin));transformed.spacing*=radiusFactor;validateHatch(transformed);
  }else if(entity.type==='INSERT'){
    transformed.position=point(mapping(entity.position));transformed.scale*=radiusFactor;validateInsert(transformed,rawDocument);
  }else if(entity.type==='MESH'){
    transformed.vertices=entity.vertices.map(p=>point3(mapping(p)));validateMesh(transformed);
  }else if(entity.type==='POLY3D'){
    transformed.points=entity.points.map(p=>point3(mapping(p)));validatePolyline3D(transformed.points,transformed.closed);
  }else if(entity.type==='IMAGE'){
    transformed.position=point(mapping(entity.position));const u=point(mapping({x:entity.position.x+entity.uVector.x,y:entity.position.y+entity.uVector.y})),v=point(mapping({x:entity.position.x+entity.vVector.x,y:entity.position.y+entity.vVector.y}));transformed.uVector=point({x:u.x-transformed.position.x,y:u.y-transformed.position.y});transformed.vVector=point({x:v.x-transformed.position.x,y:v.y-transformed.position.y});validateImage(transformed,rawDocument);
  }else if(entity.type==='LEADER'){
    transformed.points=entity.points.map(p=>point(mapping(p)));transformed.height*=radiusFactor;transformed.arrowSize*=radiusFactor;validateLeader(transformed,styleContext(rawDocument));
  }else if(TEXT_TYPES.has(entity.type)){
    transformed.position=point(mapping(entity.position));transformed.height*=radiusFactor;if(entity.type==='MTEXT')transformed.width*=radiusFactor;
    if(transformed.richText&&radiusFactor!==1)transformed.richText.source=scaleRichTextSource(transformed.richText.source,radiusFactor);
    validateText(transformed,styleContext(rawDocument));
  }else if(entity.type==='DIMENSION'){
    transformed.placement=point(mapping(entity.placement));transformed.scale*=radiusFactor;
    if(entity.textMidpoint)transformed.textMidpoint=point(mapping(entity.textMidpoint));
    if(['linear','aligned','angular'].includes(entity.kind)){transformed.p1=point(mapping(entity.p1));transformed.p2=point(mapping(entity.p2));if(entity.kind==='angular')transformed.vertex=point(mapping(entity.vertex));}
    else{transformed.center=point(mapping(entity.center));transformed.radius*=radiusFactor;}
    validateDimension(transformed,styleContext(rawDocument));
  }else if (entity.type === 'LINE') {
    transformed.start = point(mapping(entity.start)); transformed.end = point(mapping(entity.end));
    if (samePoint(transformed.start, transformed.end)) throw new Error('Transformation collapses LINE endpoints.');
  } else if (['RECTANG', 'PLINE'].includes(entity.type)) {
    transformed.points = entity.points.map(p => point(mapping(p)));
    if (entity.type === 'RECTANG') validateRectangle(transformed.points); else {validatePolyline(transformed.points, transformed.closed);if(entity.width!==undefined)transformed.width=entity.width*radiusFactor;validatePolylineExtras(transformed);}
  } else if (['CIRCLE','ARC'].includes(entity.type)) {
    transformed.center = point(mapping(entity.center)); transformed.radius *= radiusFactor; validateCircle(transformed.center, transformed.radius);
  } else throw new Error('Unsupported entity type.');
  return transformed;
}

export function translateEntity(entity, rawDelta,document={}) {
  const is3D=TYPES3D.has(entity.type),delta = is3D?point3(rawDelta):point(rawDelta);
  return mapEntity(entity, p => ({ x: p.x + delta.x, y: p.y + delta.y,...(is3D?{z:p.z+delta.z}:{}) }),1,document);
}

export function rotateEntity(entity, rawBase, degrees,document={}) {
  if(TYPES3D.has(entity.type))return rotateEntity3D(entity,rawBase,'Z',degrees);
  const base = point(rawBase), [cosine, sine] = angleBasis(degrees);
  const rotated = p => {
    const x = p.x - base.x, y = p.y - base.y;
    return point({ x: base.x + (x * cosine - y * sine), y: base.y + (x * sine + y * cosine) });
  };
  const source=clone(entity);
  const rotateMetadata=shape=>{if(shape.type==='ELLIPSE')shape.major=point({x:shape.major.x*cosine-shape.major.y*sine,y:shape.major.x*sine+shape.major.y*cosine});if(shape.type==='HATCH'){shape.angle=(shape.angle+degrees)%180;rotateMetadata(shape.boundary);}if(shape.type==='INSERT')shape.rotation=(shape.rotation+degrees)%360;};rotateMetadata(source);
  if(TEXT_TYPES.has(entity.type))source.rotation=(entity.rotation%360+degrees%360)%360;
  if(entity.type==='DIMENSION'&&entity.kind==='linear')source.axisAngle=(entity.axisAngle%360+degrees%360)%360;
  const transformed=mapEntity(source, rotated,1,document);
  if(entity.type==='ARC')transformed.startAngle=(entity.startAngle%360+degrees%360)%360;
  return transformed;
}

export function scaleEntity(entity, rawBase, factor,document={}) {
  const is3D=TYPES3D.has(entity.type),base = is3D?point3(rawBase):point(rawBase);
  if (!finite(factor) || factor <= 0) throw new Error('Scale factor must be positive and finite.');
  const transformed=mapEntity(entity,p=>({x:base.x+(p.x-base.x)*factor,y:base.y+(p.y-base.y)*factor,...(is3D?{z:base.z+(p.z-base.z)*factor}:{})}),factor,document);return entity.type==='VIEWPORT'?compensateViewportResize(entity,transformed,document.settings):transformed;
}

export function mirrorEntity(entity, rawFirst, rawSecond,document={}) {
  if(TYPES3D.has(entity.type))throw new Error('MIRROR supports planar 2D entities; use ROTATE3D or 3D MOVE for meshes and paths.');
  const a = point(rawFirst), b = point(rawSecond), length = Math.hypot(b.x - a.x, b.y - a.y);
  if (!finite(length) || length === 0) throw new Error('Mirror axis needs two distinct finite points.');
  const ux = (b.x - a.x) / length, uy = (b.y - a.y) / length;
  const cosine=ux*ux-uy*uy,sine=2*ux*uy;
  const source=clone(entity),reflectAngle=angle=>{const[x,y]=angleBasis(angle);return Math.atan2(x*sine-y*cosine,x*cosine+y*sine)*180/Math.PI;};
  if(entity.type==='INSERT')throw new Error('MIRROR of INSERT requires a reflected block scale and is outside the supported positive-scale block workflow.');
  const reflectMetadata=shape=>{
    if(shape.type==='ELLIPSE'){
      shape.major=point({x:shape.major.x*cosine+shape.major.y*sine,y:shape.major.x*sine-shape.major.y*cosine});
      if(shape.sweepParam!==undefined)shape.startParam=wrapEllipseParameter(-shape.startParam-shape.sweepParam);
    }
    if(shape.type==='HATCH'){shape.angle=reflectAngle(shape.angle);reflectMetadata(shape.boundary);}
  };
  reflectMetadata(source);
  if(hasPolylineArcs(entity))source.bulges=entity.bulges.map(bulge=>-bulge||0);
  if(TEXT_TYPES.has(entity.type))source.rotation=reflectAngle(entity.rotation);
  if(entity.type==='DIMENSION'&&entity.kind==='linear')source.axisAngle=reflectAngle(entity.axisAngle);
  if(entity.type==='DIMENSION'&&entity.obliqueAngle!==undefined)source.obliqueAngle=-entity.obliqueAngle;
  const reflectedPoint=p=>{
    const x = p.x - a.x, y = p.y - a.y;
    return point({ x: a.x + (x*cosine+y*sine), y: a.y + (x*sine-y*cosine) });
  };
  const transformed=mapEntity(source,reflectedPoint,1,document);
  if(TEXT_TYPES.has(entity.type)){
    const original=textLayout(entity,document),target=reflectedPoint({x:midpoint(original.corners[0].x,original.corners[2].x),y:midpoint(original.corners[0].y,original.corners[2].y)});
    transformed.rotation=readableAngle(transformed.rotation);const layout=textLayout(transformed,document),center={x:midpoint(layout.corners[0].x,layout.corners[2].x),y:midpoint(layout.corners[0].y,layout.corners[2].y)};
    transformed.position=point({x:transformed.position.x+(target.x-center.x),y:transformed.position.y+(target.y-center.y)});validateText(transformed,styleContext(document));
  }
  if(entity.type==='ARC') {
    const [x,y]=angleBasis(entity.startAngle),along=x*ux+y*uy;
    transformed.startAngle=Math.atan2(2*along*uy-y,2*along*ux-x)*180/Math.PI; transformed.sweepAngle=-entity.sweepAngle;
  }
  return transformed;
}

/** Offset supports lines, arcs, circles, oriented rectangles and straight polylines. */
export function offsetEntity(entity, distance, rawSide) {
  const side = point(rawSide);
  if (!finite(distance) || distance <= 0) throw new Error('Offset distance must be positive and finite.');
  const changedGeometry=changed=>{
    if(JSON.stringify(entity)===JSON.stringify(changed))throw new Error('Offset distance is smaller than the coordinate precision at this geometry.');
    return changed;
  };
  if (entity.type === 'LINE') {
    const dx = entity.end.x - entity.start.x, dy = entity.end.y - entity.start.y, length = Math.hypot(dx, dy);
    if (!finite(length) || !length) throw new Error('LINE has no usable direction.');
    const nx = -dy / length, ny = dx / length, signed = (side.x - entity.start.x) * nx + (side.y - entity.start.y) * ny;
    if (!finite(signed) || signed === 0) throw new Error('Pick a point to one side of the LINE.');
    return changedGeometry(translateEntity(entity, { x: nx * distance * Math.sign(signed), y: ny * distance * Math.sign(signed) }));
  }
  if (entity.type === 'CIRCLE') {
    const separation = Math.hypot(side.x - entity.center.x, side.y - entity.center.y);
    if (!finite(separation) || separation === entity.radius) throw new Error('Pick inside or outside the CIRCLE.');
    const changed = clone(entity); changed.radius += separation < entity.radius ? -distance : distance;
    validateCircle(changed.center, changed.radius); return changedGeometry(changed);
  }
  if (entity.type === 'RECTANG') {
    const [a, b, , d] = entity.points, width = Math.hypot(b.x - a.x, b.y - a.y), height = Math.hypot(d.x - a.x, d.y - a.y);
    const ux = (b.x - a.x) / width, uy = (b.y - a.y) / width, vx = (d.x - a.x) / height, vy = (d.y - a.y) / height;
    const x = (side.x - a.x) * ux + (side.y - a.y) * uy, y = (side.x - a.x) * vx + (side.y - a.y) * vy;
    if(!finite(x)||!finite(y))throw new Error('Offset side point exceeds the supported numeric range.');
    if(((x===0||x===width)&&y>=0&&y<=height)||((y===0||y===height)&&x>=0&&x<=width))throw new Error('Pick inside or outside the RECTANG, away from its edge.');
    const inside = x > 0 && x < width && y > 0 && y < height, signed = inside ? distance : -distance;
    if (width - 2 * signed <= 0 || height - 2 * signed <= 0) throw new Error('Offset would collapse the RECTANG.');
    const origin = { x: a.x + signed * ux + signed * vx, y: a.y + signed * uy + signed * vy };
    const w = width - 2 * signed, h = height - 2 * signed;
    const changed = clone(entity);
    changed.points = [origin, { x: origin.x + w * ux, y: origin.y + w * uy }, { x: origin.x + w * ux + h * vx, y: origin.y + w * uy + h * vy }, { x: origin.x + h * vx, y: origin.y + h * vy }].map(point);
    validateRectangle(changed.points); return changedGeometry(changed);
  }
  if (entity.type === 'ARC') {
    const separation = Math.hypot(side.x - entity.center.x, side.y - entity.center.y);
    if (!finite(separation) || separation === entity.radius) throw new Error('Pick inside or outside the ARC.');
    const changed = clone(entity); changed.radius += separation < entity.radius ? -distance : distance;
    if (!(changed.radius > 0)) throw new Error('Offset would collapse the ARC.');
    validateArc(changed); return changedGeometry(changed);
  }
  if (entity.type === 'PLINE' && Array.isArray(entity.points) && entity.points.every(p => p.z === undefined || p.z === 0)) {
    straightOnly(entity,'OFFSET');
    const changed = clone(entity); changed.points = offsetPolylinePoints(entity.points, entity.closed === true, distance, side);
    validatePolyline(changed.points, changed.closed === true); return changedGeometry(changed);
  }
  throw new Error('OFFSET supports LINE, ARC, CIRCLE, RECTANG and straight PLINE.');
}
export const OFFSET_TYPES = Object.freeze(['LINE', 'ARC', 'CIRCLE', 'RECTANG', 'PLINE']);
/** Mitred straight-polyline offset: each segment moves by the distance toward the
 * picked side (judged against the nearest segment) and neighbours meet at their
 * extended intersection. A segment that would reverse is refused. */
function offsetPolylinePoints(points, closed, distance, side) {
  const count = points.length, segmentCount = closed ? count : count - 1, segments = [];
  for (let index = 0; index < segmentCount; index++) {
    const a = points[index], b = points[(index + 1) % count], dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    if (!finite(length) || !length) throw new Error('PLINE has a zero-length segment.');
    segments.push({ a, b, ux: dx / length, uy: dy / length, length });
  }
  let nearest = null;
  for (const s of segments) {
    const t = Math.max(0, Math.min(s.length, (side.x - s.a.x) * s.ux + (side.y - s.a.y) * s.uy)), foot = { x: s.a.x + s.ux * t, y: s.a.y + s.uy * t }, gap = Math.hypot(side.x - foot.x, side.y - foot.y);
    if (!nearest || gap < nearest.gap) nearest = { s, gap, foot };
  }
  // The picked side is judged against the nearest segment.
  const cross = nearest.s.ux * (side.y - nearest.foot.y) - nearest.s.uy * (side.x - nearest.foot.x);
  const sign = Math.sign(cross);
  if (!finite(cross) || !sign) throw new Error('Pick a point to one side of the PLINE.');
  const shifted = segments.map(s => { const nx = -s.uy * distance * sign, ny = s.ux * distance * sign; return { a: { x: s.a.x + nx, y: s.a.y + ny }, b: { x: s.b.x + nx, y: s.b.y + ny }, ux: s.ux, uy: s.uy }; });
  const meet = (p, q) => {
    const denominator = p.ux * q.uy - p.uy * q.ux;
    if (Math.abs(denominator) < 1e-12) return { ...p.b };
    const t = ((q.a.x - p.a.x) * q.uy - (q.a.y - p.a.y) * q.ux) / denominator;
    return { x: p.a.x + p.ux * t, y: p.a.y + p.uy * t };
  };
  const result = [];
  for (let index = 0; index < count; index++) {
    const before = index > 0 ? shifted[index - 1] : closed ? shifted.at(-1) : null, after = index < segmentCount ? shifted[index] : null;
    result.push(before && after ? meet(before, after) : after ? { ...after.a } : { ...before.b });
  }
  for (let index = 0; index < segmentCount; index++) {
    const a = result[index], b = result[(index + 1) % count], s = segments[index];
    if ((b.x - a.x) * s.ux + (b.y - a.y) * s.uy <= 0) throw new Error('Offset would fold the PLINE back on itself at this distance.');
  }
  return result.map(point);
}
/** The distance from p to the nearest point of an offsettable entity (OFFSET Through). */
export function offsetThroughDistance(entity, rawPoint) {
  const p = point(rawPoint);
  if (['CIRCLE', 'ARC'].includes(entity.type)) return Math.abs(Math.hypot(p.x - entity.center.x, p.y - entity.center.y) - entity.radius);
  if (entity.type === 'LINE') { const dx = entity.end.x - entity.start.x, dy = entity.end.y - entity.start.y, length = Math.hypot(dx, dy); return Math.abs(((p.x - entity.start.x) * dy - (p.y - entity.start.y) * dx) / length); }
  const foot = nearestSnapCandidate(entity, p); if (!foot) throw new Error('OFFSET Through cannot measure this object.');
  return Math.hypot(p.x - foot.point.x, p.y - foot.point.y);
}

/** Preview and commit share the same constrained grip geometry. */
export function previewGrip(entity, index, rawPoint,document={}) {
  const p = TYPES3D.has(entity.type)?point3(rawPoint):point(rawPoint), edited = clone(entity);
  if(entity.type==='VIEWPORT'){
    const points=viewportBoundaryPoints(entity),n=points.length;if(!Number.isInteger(index)||index<0||index>=2*n)throw Error('Viewport grip index is invalid.');
    if(entity.boundary){if(index<n)points[index]=p;else{const i=index-n,j=(i+1)%n,a=points[i],b=points[j],dx=p.x-midpoint(a.x,b.x),dy=p.y-midpoint(a.y,b.y);points[i]={x:a.x+dx,y:a.y+dy};points[j]={x:b.x+dx,y:b.y+dy};}edited.boundary=normalizeViewportBoundary(points);edited.frame=viewportFrameFromPoints(edited.boundary);}
    else{const f=entity.frame;let left=f.x,right=f.x+f.width,bottom=f.y,top=f.y+f.height;if(index<n){const opposite=points[(index+2)%4];left=Math.min(p.x,opposite.x);right=Math.max(p.x,opposite.x);bottom=Math.min(p.y,opposite.y);top=Math.max(p.y,opposite.y);}else{if(index===4)bottom=p.y;if(index===5)right=p.x;if(index===6)top=p.y;if(index===7)left=p.x;if(right<=left||top<=bottom)throw Error('Viewport edge grip would collapse or cross its opposite edge.');}edited.frame=viewportFrameFromPoints([{x:left,y:bottom},{x:right,y:top}]);}
    edited.points=viewportBoundaryPoints(edited);
  }else if(entity.type==='ELLIPSE'){
    if(index===0)edited.center=p;else if(index===1)edited.major=point({x:p.x-entity.center.x,y:p.y-entity.center.y});else if(index===2){const length=Math.hypot(entity.major.x,entity.major.y),minor=Math.abs((p.x-entity.center.x)*(-entity.major.y/length)+(p.y-entity.center.y)*(entity.major.x/length));edited.ratio=minor/length;}else throw new Error('ELLIPSE grip index is invalid.');validateEllipse(edited);
  }else if(entity.type==='SPLINE'){
    if(!Number.isInteger(index)||index<0||index>=edited.controlPoints.length)throw new Error('SPLINE control grip index is invalid.');edited.controlPoints[index]=p;validateSpline(edited);splineBoundsPoints(edited).forEach(point);
  }else if(entity.type==='HATCH'){edited.boundary=previewGrip(entity.boundary,index,p,document);validateHatch(edited);}
  else if(entity.type==='INSERT'){if(index!==0)throw new Error('INSERT has one insertion grip.');edited.position=p;validateInsert(edited,document);}
  else if(entity.type==='LEADER'){if(!Number.isInteger(index)||index<0||index>=entity.points.length)throw Error('LEADER grip index is invalid.');edited.points[index]=p;validateLeader(edited,styleContext(document));}
  else if(entity.type==='IMAGE'){
    if(![0,1,2,3].includes(index))throw Error('IMAGE grip index is invalid.');if(index===0)edited.position=p;else if(index===1)edited.uVector=point({x:p.x-entity.position.x,y:p.y-entity.position.y});else if(index===3)edited.vVector=point({x:p.x-entity.position.x,y:p.y-entity.position.y});else{const old=imageCorners(entity)[2],scale=Math.hypot(p.x-entity.position.x,p.y-entity.position.y)/Math.hypot(old.x-entity.position.x,old.y-entity.position.y);edited.uVector={x:entity.uVector.x*scale,y:entity.uVector.y*scale};edited.vVector={x:entity.vVector.x*scale,y:entity.vVector.y*scale};}validateImage(edited,document);
  }
  else if(SPATIAL_CURVES.has(entity.type)){
    const plane={origin:entity.center,xAxis:entity.xAxis,yAxis:entity.yAxis,normal:{x:entity.xAxis.y*entity.yAxis.z-entity.xAxis.z*entity.yAxis.y,y:entity.xAxis.z*entity.yAxis.x-entity.xAxis.x*entity.yAxis.z,z:entity.xAxis.x*entity.yAxis.y-entity.xAxis.y*entity.yAxis.x}};
    if(entity.type==='CIRCLE3D'){if(![0,1,2,3,4].includes(index))throw new Error('Spatial CIRCLE grip index is invalid.');if(index===0)edited.center=p;else{const local=worldToPlane(p,plane);if(Math.abs(local.z)>1e-9*Math.max(1,entity.radius))throw new Error('Radius grip must stay in the circle plane.');edited.radius=Math.hypot(local.x,local.y);}}
    else{if(![0,1,2,3].includes(index))throw new Error('Spatial ARC grip index is invalid.');if(index===3)edited.center=p;else{const grips=entityGripPoints(entity);grips[index]=p;const local=grips.slice(0,3).map(p=>worldToPlane(p,plane));if(local.some(p=>Math.abs(p.z)>1e-9*Math.max(1,entity.radius)))throw new Error('ARC grips must remain in its plane.');const arc=arcThroughPoints(...local.map(({x,y})=>({x,y})));edited.center=planeToWorld({...arc.center,z:0},plane);edited.radius=arc.radius;edited.startAngle=arc.startAngle;edited.sweepAngle=arc.sweepAngle;}}
    validateSpatialCurve(edited);
  }
  else if(TYPES3D.has(entity.type)){
    const key=entity.type==='MESH'?'vertices':'points';if(!Number.isInteger(index)||index<0||index>=edited[key].length)throw new Error('3D grip index is invalid.');edited[key][index]=p;
    if(entity.type==='MESH'){delete edited.primitive;edited.faces=edited.faces.flatMap(face=>face.length===4?[[face[0],face[1],face[2]],[face[0],face[2],face[3]]]:[face]);validateMesh(edited);}else validatePolyline3D(edited.points,edited.closed);
  }else if(TEXT_TYPES.has(entity.type)){
    if(index===0)edited.position=p;
    else if(entity.type==='MTEXT'&&index===1){const[c,s]=angleBasis(entity.rotation);edited.width=(p.x-entity.position.x)*c+(p.y-entity.position.y)*s;delete edited.unboundedWidth;}
    else throw new Error('Text grip index is invalid.');
    validateText(edited,styleContext(document));
  }else if(entity.type==='DIMENSION'){
    const keys=entity.kind==='angular'?['vertex','p1','p2','placement']:['linear','aligned'].includes(entity.kind)?['p1','p2','placement']:['center','placement'];
    if(!keys[index])throw new Error('Dimension grip index is invalid.');
    edited[keys[index]]=p;
    const context=styleContext(document);
    const style=context.dimStyles.find(style=>style.name===edited.style);
    if(edited.textMidpoint&&(style?.textMovement??0)===0)edited.textMidpoint=projectAlongDimensionNormal(edited,edited.textMidpoint,edited.placement);
    validateDimension(edited,context);
  }else if (entity.type === 'LINE') {
    if (![0, 1].includes(index)) throw new Error('LINE grip index must be 0 or 1.');
    if (samePoint(p, index === 0 ? entity.end : entity.start)) throw new Error('LINE endpoints must differ.');
    edited[index === 0 ? 'start' : 'end'] = p;
  } else if (entity.type === 'CIRCLE') {
    if (![0, 1, 2, 3, 4].includes(index)) throw new Error('CIRCLE grip index must be 0 through 4.');
    if (index === 0) edited.center = p;
    else edited.radius = Math.hypot(p.x - entity.center.x, p.y - entity.center.y);
    validateCircle(edited.center, edited.radius);
  } else if (entity.type === 'ARC') {
    if(![0,1,2,3].includes(index))throw new Error('ARC grip index must be 0 through 3.');
    if(index===3)edited.center=p;
    else {
      const grips=entityGripPoints(entity);grips[index]=p;Object.assign(edited,arcThroughPoints(grips[0],grips[1],grips[2]));
    }
    validateArc(edited);
  } else if (entity.type === 'PLINE') {
    if (!Number.isInteger(index) || index < 0 || index >= entity.points.length) throw new Error('PLINE grip index is invalid.');
    edited.points[index] = p; validatePolyline(edited.points, edited.closed);
  } else if (entity.type === 'RECTANG') {
    if (![0, 1, 2, 3].includes(index)) throw new Error('RECTANG grip index must be 0 through 3.');
    const current = entity.points[index], opposite = entity.points[(index + 2) % 4];
    const next = (index + 1) % 4, previous = (index + 3) % 4;
    const edgeU = { x: entity.points[next].x - current.x, y: entity.points[next].y - current.y };
    const edgeV = { x: entity.points[previous].x - current.x, y: entity.points[previous].y - current.y };
    const lenU = Math.hypot(edgeU.x, edgeU.y), lenV = Math.hypot(edgeV.x, edgeV.y);
    const ux = edgeU.x / lenU, uy = edgeU.y / lenU, vx = edgeV.x / lenV, vy = edgeV.y / lenV;
    const delta = { x: p.x - opposite.x, y: p.y - opposite.y };
    const alongU = delta.x * ux + delta.y * uy, alongV = delta.x * vx + delta.y * vy;
    if (!finite(alongU) || !finite(alongV) || alongU === 0 || alongV === 0) throw new Error('RECTANG needs nonzero width and height.');
    edited.points[index] = p;
    edited.points[next] = point({ x: opposite.x + alongV * vx, y: opposite.y + alongV * vy });
    edited.points[previous] = point({ x: opposite.x + alongU * ux, y: opposite.y + alongU * uy });
    validateRectangle(edited.points);
  } else throw new Error('Unsupported entity type.');
  return entity.type==='VIEWPORT'?compensateViewportResize(entity,edited,document.settings):edited;
}

function segments(entity,document={}) {
  if(entity.type==='VIEWPORT'){const points=viewportBoundaryPoints(entity);return points.map((a,i)=>[a,points[(i+1)%points.length]]);}
  if(['ELLIPSE','SPLINE'].includes(entity.type)){const points=sampleCurve(entity,128);return points.slice(0,-1).map((p,i)=>[p,points[i+1]]);}
  if(entity.type==='HATCH')return hatchGeometry(entity).segments;
  if(entity.type==='INSERT')return visibleInsertEntities(entity,document).flatMap(child=>segments(child,document));
  if(TYPES3D.has(entity.type))return entityEdges(entity,document);
  if(entity.type==='IMAGE'){const p=imageCorners(entity);return p.map((a,i)=>[a,p[(i+1)%4]]);}
  if(TEXT_TYPES.has(entity.type)||entity.type==='DIMENSION'||entity.type==='LEADER'){const picture=annotationPrimitives(entity,document);return[...picture.segments,...picture.arrows.flatMap(triangle=>triangle.map((p,index)=>[p,triangle[(index+1)%3]]))];}
  if (entity.type === 'LINE') return [[entity.start, entity.end]];
  if (entity.type === 'RECTANG') return entity.points.map((p, index) => [p, entity.points[(index + 1) % 4]]);
  if(hasPolylineArcs(entity)){const points=polylineDisplayPoints(entity);return points.slice(0,entity.closed?undefined:-1).map((p,index)=>[p,points[(index+1)%points.length]]);}
  if (entity.type === 'PLINE') return entity.points.slice(0, entity.closed ? undefined : -1).map((p, index) => [p, entity.points[(index + 1) % entity.points.length]]);
  return [];
}

export function expandedInsertEntities(entity,document={}){
  if(entity.type!=='INSERT')return[clone(entity)];const block=document.blocks?.find(block=>block.name===entity.blockName);if(!block)throw new Error(`Block definition ${entity.blockName} does not exist.`);
  return block.entities.map((child,index)=>{
    const source=entity.layoutId?{...child,layoutId:entity.layoutId}:child;
    let expanded=translateEntity(rotateEntity(scaleEntity(source,{x:0,y:0},entity.scale,document),{x:0,y:0},entity.rotation,document),entity.position,document);
    if(expanded.type==='DIMENSION')expanded[insertedDimensionScale]=entity.scale;
    expanded.id=`${entity.id??'insert'}/${index}`;
    if(child.layer==='0'){
      expanded.layer=entity.layer;
      if(child.color===undefined&&child.colorSource!=='bylayer'&&entity.color!==undefined){
        expanded.color=entity.color;
        if(entity.colorSource)expanded.colorSource=entity.colorSource;
      }
      if(['LINE','CIRCLE','ARC','PLINE'].includes(child.type)&&child.colorSource==='bylayer')delete expanded.colorSource;
      if(child.lineweightSource==='bylayer')delete expanded.lineweightSource;
      else if(child.lineweight===undefined&&entity.lineweight!==undefined)expanded.lineweight=entity.lineweight;
    }
    if(child.colorSource==='byblock'){
      const layer=entity.color===undefined?document.layers?.find(row=>row.name===entity.layer):undefined;
      const color=entity.color??layer?.color,colorSource=entity.colorSource??layer?.colorSource;
      delete expanded.colorSource;
      if(color!==undefined)expanded.color=color;
      if(colorSource!==undefined)expanded.colorSource=colorSource;
    }
    if (child.linetypeSource === 'byblock') {
      const style=entity.linetype===undefined?document.layers?.find(layer=>layer.name===entity.layer):entity;
      expanded.linetype=style?.linetype??'continuous';
      if(style?.dxfLinetype!==undefined)expanded.dxfLinetype=style.dxfLinetype;
      delete expanded.linetypeSource;
    }
    if (child.lineweightSource === 'byblock') {
      expanded.lineweight = entity.lineweight ?? document.layers?.find(layer => layer.name === entity.layer)?.lineweight ?? 0.25;
      delete expanded.lineweightSource;
    }
    return expanded;
  });
}
export function expandedEntities(entities,document={}){return entities.flatMap(entity=>entity.type==='INSERT'?expandedInsertEntities(entity,document):[entity]);}
export function visibleInsertEntities(entity,document={}){return expandedInsertEntities(entity,document).filter(child=>isEntityVisible({...child,...(entity.layoutId?{layoutId:entity.layoutId}:{})},document));}
export function entityDisplayPrimitives(entity,document={}){
  const empty={segments:[],paths:[],fills:[],texts:[]};
  if(entity.type==='VIEWPORT')return{...empty,paths:[{points:viewportBoundaryPoints(entity),closed:true}]};
  if(entity.type==='INSERT'){const all=visibleInsertEntities(entity,document).map(child=>entityDisplayPrimitives(child,document));return Object.fromEntries(Object.keys(empty).map(key=>[key,all.flatMap(item=>item[key])]));}
  if(entity.type==='HATCH')return hatchGeometry(entity);
  if(['ELLIPSE','SPLINE'].includes(entity.type))return{...empty,paths:[{points:sampleCurve(entity,128),closed:entity.type==='ELLIPSE'&&entity.sweepParam===undefined}],...(entity.type==='SPLINE'?{beziers:splineBezierSegments(entity)}:{})};
  if(TEXT_TYPES.has(entity.type))return{...empty,texts:textLayout(entity,document).lines};
  if(entity.type==='DIMENSION'){const p=annotationPrimitives(entity,document);return{...empty,segments:p.segments.filter((_,index)=>!p.tickSegmentIndices?.includes(index)),texts:p.texts,fills:p.arrows.map(points=>({points,closed:true}))};}
  if(entity.type==='MESH')return{...empty,segments:entityEdges(entity,document),fills:entity.faces.map(face=>({points:face.map(index=>entity.vertices[index]),closed:true}))};
  if(entity.type==='PLINE')return{...empty,paths:[{points:polylineDisplayPoints(entity),closed:entity.closed,...(entity.width?{width:entity.width}:{})}]};
  if(['RECTANG','POLY3D'].includes(entity.type))return{...empty,paths:[{points:entity.points,closed:entity.type==='RECTANG'||entity.closed}]};
  if(entity.type==='CIRCLE'){const points=boundaryPolygon(entity,128);return{...empty,paths:[{points,closed:true}]};}
  if(entity.type==='ARC')return{...empty,paths:[{points:Array.from({length:65},(_,i)=>arcPoint(entity,i/64)),closed:false}]};
  if(entity.type==='LINE')return{...empty,segments:[[entity.start,entity.end]]};throw new Error(`No display geometry for ${entity.type}.`);
}

export function bounds(entities,document={}) {
  const points = entities.flatMap(entity=>entityPoints(entity,document));
  if (!points.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
  return { minX, minY, maxX, maxY };
}

export function zoomExtents(entities, viewport, width, height, padding = 40,document={}) {
  const box = bounds(entities,document);
  if (!box) return { center: { x: 0, y: 0 }, scale: 10 };
  const drawingWidth = box.maxX - box.minX, drawingHeight = box.maxY - box.minY;
  const fits = [];
  if (drawingWidth > 0) fits.push(Math.max(1, width - padding * 2) / drawingWidth);
  if (drawingHeight > 0) fits.push(Math.max(1, height - padding * 2) / drawingHeight);
  const intendedScale = fits.length ? Math.min(...fits) : 10;
  const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, intendedScale));
  return { center: { x: midpoint(box.minX, box.maxX), y: midpoint(box.minY, box.maxY) }, scale };
}

function distanceToSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (!length) return Math.hypot(p.x - a.x, p.y - a.y);
  const ux = dx / length, uy = dy / length;
  const projection = Math.max(0, Math.min(length, (p.x - a.x) * ux + (p.y - a.y) * uy));
  return Math.hypot(p.x - a.x - projection * ux, p.y - a.y - projection * uy);
}

function lineBasis(line) {
  if (line?.type !== 'LINE') throw new Error('This operation requires a LINE target.');
  const dx = line.end.x - line.start.x, dy = line.end.y - line.start.y, length = Math.hypot(dx, dy);
  if (!finite(length) || length === 0) throw new Error('LINE needs a finite, nonzero length.');
  return { length, ux: dx / length, uy: dy / length };
}

function lineParameter(line, raw) {
  const p = point(raw), { length, ux, uy } = lineBasis(line);
  const value = ((p.x - line.start.x) * ux + (p.y - line.start.y) * uy) / length;
  if (!finite(value)) throw new Error('Point projection exceeds the supported numeric range.');
  return value;
}

function pointOnLine(line, t) {
  return point({ x: line.start.x + (line.end.x - line.start.x) * t, y: line.start.y + (line.end.y - line.start.y) * t });
}

/** Parameters on an infinite LINE intersecting finite boundary segments or circles. */
export function lineIntersections(line, boundaries) {
  const { length, ux, uy } = lineBasis(line), values = [];
  for (const boundary of boundaries) {
    if (boundary.id != null && boundary.id === line.id) continue;
    if (['CIRCLE','ARC'].includes(boundary.type)) {
      const x = boundary.center.x - line.start.x, y = boundary.center.y - line.start.y;
      const along = x * ux + y * uy, perpendicular = Math.abs(x * uy - y * ux), radius = boundary.radius;
      if (!finite(along) || !finite(perpendicular)) throw new Error('Intersection exceeds the supported numeric range.');
      const radialTolerance=Math.max(Number.MIN_VALUE,Number.EPSILON*16*Math.max(perpendicular,radius));
      if (perpendicular-radius > radialTolerance) continue;
      const radialDistance=Math.abs(perpendicular-radius)<=radialTolerance?radius:perpendicular;
      const halfChord = radius * Math.sqrt(Math.max(0, 1 - (radialDistance / radius) ** 2));
      for(const distance of [along-halfChord,along+halfChord]) {
        const t=distance/length,p=pointOnLine(line,t);
        if(boundary.type==='CIRCLE'||angleOnArc(boundary,Math.atan2(p.y-boundary.center.y,p.x-boundary.center.x)*180/Math.PI))values.push(t);
      }
    } else {
      for (const [a, b] of segments(boundary)) {
        const boundaryLength = Math.hypot(b.x - a.x, b.y - a.y);
        if (!finite(boundaryLength) || !boundaryLength) continue;
        const vx = (b.x - a.x) / boundaryLength, vy = (b.y - a.y) / boundaryLength, denominator = ux * vy - uy * vx;
        if (Math.abs(denominator) <= Number.EPSILON * 16) continue; // Collinear boundaries have no unique cut.
        const x = a.x - line.start.x, y = a.y - line.start.y;
        const targetDistance = (x * vy - y * vx) / denominator, boundaryDistance = (x * uy - y * ux) / denominator;
        const s = boundaryDistance / boundaryLength;
        const tolerance=Number.EPSILON*16*Math.max(1,Math.abs(s));
        if (s >= -tolerance && s <= 1 + tolerance) values.push(targetDistance / length);
      }
    }
  }
  if (values.some(value => !finite(value))) throw new Error('Intersection exceeds the supported numeric range.');
  values.sort((a, b) => a - b);
  return values.filter((value,index)=>!index||Math.abs(value-values[index-1])>Number.EPSILON*8*Math.max(Number.MIN_VALUE,Math.abs(value),Math.abs(values[index-1])));
}

function fragmentsOutside(line, low, high) {
  const fragments = [];
  if (low > 0) fragments.push({ ...clone(line), end: pointOnLine(line, low) });
  if (high < 1) fragments.push({ ...clone(line), start: pointOnLine(line, high) });
  return fragments;
}

/** Remove the picked interval between cutting edges; a middle cut can produce two LINEs. */
export function trimLine(line, boundaries, rawPick) {
  const projected = lineParameter(line, rawPick), q = Math.max(0, Math.min(1, projected)), cuts = lineIntersections(line, boundaries).filter(t => t > 0 && t < 1 && !samePoint(pointOnLine(line,t),line.start) && !samePoint(pointOnLine(line,t),line.end));
  if (!cuts.length) throw new Error('No cutting edge intersects the interior of that LINE.');
  if (projected < -1e-12 || projected > 1 + 1e-12) throw new Error('Pick a point on the LINE segment to remove.');
  if (cuts.some(t => samePoint(pointOnLine(line,q),pointOnLine(line,t)))) throw new Error('Pick a segment away from the cutting edge.');
  const partitions = [0, ...cuts, 1];
  const interval = partitions.findIndex((t, index) => index < partitions.length - 1 && q >= t && q <= partitions[index + 1]);
  return fragmentsOutside(line, partitions[interval], partitions[interval + 1]);
}

export function extendLine(line, boundaries, rawPick) {
  const q = lineParameter(line, rawPick), intersections = lineIntersections(line, boundaries), changed = clone(line);
  if (q <= 0.5) {
    const candidates = intersections.filter(t => t < 0 && !samePoint(pointOnLine(line,t),line.start));
    if (!candidates.length) throw new Error('No boundary intersects beyond the start of that LINE.');
    changed.start = pointOnLine(line, Math.max(...candidates));
  } else {
    const candidates = intersections.filter(t => t > 1 && !samePoint(pointOnLine(line,t),line.end));
    if (!candidates.length) throw new Error('No boundary intersects beyond the end of that LINE.');
    changed.end = pointOnLine(line, Math.min(...candidates));
  }
  return changed;
}

export function breakLine(line, rawFirst, rawSecond) {
  const first = lineParameter(line, rawFirst), second = lineParameter(line, rawSecond);
  if ([first, second].some(t => t < -1e-12 || t > 1 + 1e-12)) throw new Error('BREAK points must project onto the LINE segment.');
  const low = Math.max(0, Math.min(first, second)), high = Math.min(1, Math.max(first, second));
  return fragmentsOutside(line, low, high);
}

function entityAttributes(entity) {
  const {start,end,points,closed,center,radius,startAngle,sweepAngle,bulges,width,...attributes}=clone(entity);return attributes;
}

/** JOIN requires exact shared endpoints and rejects disconnected or branching selections atomically. */
export function joinEntities(entities) {
  if(!entities.length)throw new Error('Select connected LINE or open PLINE objects to JOIN.');
  const paths=entities.map(entity=>{
    if(entity.type==='LINE'){lineBasis(entity);return [clone(entity.start),clone(entity.end)];}
    if(entity.type==='PLINE'&&!entity.closed){straightOnly(entity,'JOIN');return clone(entity.points);}
    throw new Error('JOIN currently accepts LINE and open straight PLINE objects.');
  });
  const key=p=>JSON.stringify([p.x,p.y]),connections=new Map();
  paths.forEach((path,index)=>{
    for(const endpoint of [path[0],path.at(-1)]){
      const token=key(endpoint),connected=connections.get(token)??[];connected.push(index);connections.set(token,connected);
      if(connected.length>2)throw new Error('JOIN selection has branching paths.');
    }
  });
  const first=paths[0],used=new Set([0]),right=[],left=[];
  const extend=(initial,forward,pieces)=>{
    let endpoint=initial;
    while(true){
      const index=(connections.get(key(endpoint))??[]).find(candidate=>!used.has(candidate));
      if(index==null)break;
      used.add(index);const path=paths[index];
      const oriented=(forward?samePoint(path[0],endpoint):samePoint(path.at(-1),endpoint))?path:[...path].reverse();
      pieces.push(forward?oriented.slice(1):oriented.slice(0,-1));endpoint=forward?oriented.at(-1):oriented[0];
    }
  };
  extend(first.at(-1),true,right);extend(first[0],false,left);
  if(used.size!==paths.length)throw new Error('JOIN objects must share exact endpoints in one connected path.');
  const vertices=[...left.reverse().flat(),...first,...right.flat()];
  const closed=samePoint(vertices[0],vertices.at(-1));if(closed)vertices.pop();
  validatePolyline(vertices,closed);
  return {...entityAttributes(entities[0]),type:'PLINE',points:vertices,closed};
}

export function explodeEntity(entity) {
  if(!['RECTANG','PLINE'].includes(entity.type))throw new Error('EXPLODE currently accepts RECTANG and PLINE objects.');
  if(hasPolylineArcs(entity))return polylinePieces(entity).map(({start,end,arc})=>{
    const attributes=entityAttributes(entity);delete attributes.continuousLinetype;delete attributes.dxfReversedExtrusion;
    return arc?{...attributes,type:'ARC',center:arc.center,radius:arc.radius,startAngle:positiveAngle(arc.startAngle),sweepAngle:arc.sweepAngle}:{...attributes,type:'LINE',start:clone(start),end:clone(end)};
  });
  return segments(entity).map(([start,end])=>{
    const attributes=entityAttributes(entity);
    delete attributes.continuousLinetype;
    delete attributes.dxfReversedExtrusion;
    return {...attributes,type:'LINE',start:clone(start),end:clone(end)};
  });
}

export function hitTest(entities, p, tolerance,document={}) {
  let winner = null, best = tolerance;
  // Last-drawn entity wins ties, matching visual stacking.
  for (let index = entities.length - 1; index >= 0; index--) {
    const entity = entities[index];
    if(entity.type==='INSERT'&&hitTest(visibleInsertEntities(entity,document),p,tolerance,document)!==null&&winner===null){winner=entity.id;best=0;}
    if(entity.type==='IMAGE'&&boundaryContains({type:'PLINE',points:imageCorners(entity),closed:true},p)&&winner===null){winner=entity.id;best=0;}
    if(entity.type==='HATCH'&&entity.pattern==='solid'&&boundaryContains(entity.boundary,p)&&winner===null){winner=entity.id;best=0;}
    if(TEXT_TYPES.has(entity.type)){
      const layout=textLayout(entity,document);if(boundaryContains({type:'PLINE',points:layout.corners,closed:true},p)&&winner===null){winner=entity.id;best=0;}
    }
    if(entity.type==='DIMENSION'||entity.type==='LEADER'){
      const picture=annotationPrimitives(entity,document);
      const insideText=picture.texts.some(text=>{const dx=p.x-text.position.x,dy=p.y-text.position.y,[c,s]=angleBasis(text.rotation),x=dx*c+dy*s,y=-dx*s+dy*c;return x>=(text.align==='center'?-text.width/2:0)-tolerance&&x<=(text.align==='center'?text.width/2:text.width)+tolerance&&y>=-text.height*.35-tolerance&&y<=text.height+tolerance;});
      const insideArrow=picture.arrows.some(triangle=>{
        const[a,b,c]=triangle,area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
        if(!finite(area)||area===0)return false;
        const signs=triangle.map((a,index)=>{const b=triangle[(index+1)%3];return (b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);});return signs.every(sign=>finite(sign)&&sign>=0)||signs.every(sign=>finite(sign)&&sign<=0);
      });
      if((insideText||insideArrow)&&winner===null){winner=entity.id;best=0;}
    }
    if(entity.type==='ARC'){
      const angle=Math.atan2(p.y-entity.center.y,p.x-entity.center.x)*180/Math.PI;
      const distance=angleOnArc(entity,angle)?Math.abs(Math.hypot(p.x-entity.center.x,p.y-entity.center.y)-entity.radius):Math.min(...[arcPoint(entity,0),arcPoint(entity,1)].map(endpoint=>Math.hypot(p.x-endpoint.x,p.y-endpoint.y)));
      if(distance<=best&&(winner===null||distance<best)){winner=entity.id;best=distance;}
    }
    if (entity.type === 'CIRCLE') {
      const distance = Math.abs(Math.hypot(p.x - entity.center.x, p.y - entity.center.y) - entity.radius);
      if (distance <= best && (winner === null || distance < best)) { winner = entity.id; best = distance; }
    }
    for (const [a, b] of segments(entity,document)) {
      const distance = distanceToSegment(p, a, b);
      if (distance <= best && (winner === null || distance < best)) { winner = entity.id; best = distance; }
    }
  }
  return winner;
}

function inBox(p, box) { return p.x >= box.minX && p.x <= box.maxX && p.y >= box.minY && p.y <= box.maxY; }

function segmentCrossesBox(a, b, box) {
  // Slab clipping handles parallel and zero-length segments without slope division.
  let low = 0, high = 1;
  for (const axis of ['x', 'y']) {
    const delta = b[axis] - a[axis];
    const min = axis === 'x' ? box.minX : box.minY, max = axis === 'x' ? box.maxX : box.maxY;
    if (delta === 0) { if (a[axis] < min || a[axis] > max) return false; continue; }
    const first = (min - a[axis]) / delta, second = (max - a[axis]) / delta;
    low = Math.max(low, Math.min(first, second));
    high = Math.min(high, Math.max(first, second));
    if (low > high) return false;
  }
  return true;
}

/** Window requires full containment. Crossing also includes edges intersecting the box. */
export function entitiesInBox(entities, start, end, crossing = end.x < start.x,document={}) {
  const box = { minX: Math.min(start.x, end.x), maxX: Math.max(start.x, end.x), minY: Math.min(start.y, end.y), maxY: Math.max(start.y, end.y) };
  return entities.filter(entity => {
    if(entity.type==='INSERT'&&crossing)return entitiesInBox(visibleInsertEntities(entity,document),start,end,true,document).length>0;
    if(entity.type==='HATCH'&&entity.pattern==='solid'&&crossing&&(boundaryContains(entity.boundary,{x:midpoint(box.minX,box.maxX),y:midpoint(box.minY,box.maxY)})||entitiesInBox([{...entity.boundary,id:entity.id}],start,end,true,document).length))return true;
    if(entity.type==='ARC'&&crossing){
      if(entityPoints(entity).some(p=>inBox(p,box)))return true;
      const corners=[{x:box.minX,y:box.minY},{x:box.maxX,y:box.minY},{x:box.maxX,y:box.maxY},{x:box.minX,y:box.maxY}];
      return corners.some((start,index)=>{
        const edge={type:'LINE',start,end:corners[(index+1)%4]};if(samePoint(edge.start,edge.end))return hitTest([entity],edge.start,0)!=null;
        return lineIntersections(edge,[entity]).some(t=>t>=0&&t<=1);
      });
    }
    if (entity.type === 'CIRCLE' && crossing) {
      const c = entity.center;
      const dx = Math.max(box.minX - c.x, 0, c.x - box.maxX), dy = Math.max(box.minY - c.y, 0, c.y - box.maxY);
      const nearest = Math.hypot(dx, dy);
      const farthest = Math.hypot(Math.max(Math.abs(box.minX - c.x), Math.abs(box.maxX - c.x)), Math.max(Math.abs(box.minY - c.y), Math.abs(box.maxY - c.y)));
      return nearest <= entity.radius && farthest >= entity.radius;
    }
    const points = entityPoints(entity,document);
    return crossing ? points.some(p => inBox(p, box)) || segments(entity,document).some(([a, b]) => segmentCrossesBox(a, b, box)) || (TEXT_TYPES.has(entity.type)||entity.type==='DIMENSION')&&hitTest([entity],{x:midpoint(box.minX,box.maxX),y:midpoint(box.minY,box.maxY)},0,document)!=null : points.length > 0 && points.every(p => inBox(p, box));
  }).map(entity => entity.id);
}

/** Snap candidates use drawing coordinates. Mode and proximity filtering happen at the pick. */
export function snapCandidates(entity,document={},options={}){
    const anchor=options.anchor??document.snapAnchor,perpendicular=anchor?perpendicularSnapCandidates(entity,anchor):[];
    if(entity.type==='INSERT'){const children=visibleInsertEntities(entity,document);return children.length?[{point:entity.position,type:'endpoint'},...children.flatMap(child=>snapCandidates(child,document,{anchor}))]:[];}
    if(entity.type==='HATCH')return snapCandidates(entity.boundary,document,{anchor});
    return[...staticSnapCandidates(entity,document),...perpendicular];
}
function staticSnapCandidates(entity,document={}){
    if(entity.type==='CIRCLE3D')return[{point:entity.center,type:'center'},...[0,.25,.5,.75].map(t=>({point:spatialCurvePoint(entity,t),type:'quadrant'}))];
    if(entity.type==='ARC3D')return[{point:entity.center,type:'center'},{point:spatialCurvePoint(entity,0),type:'endpoint'},{point:spatialCurvePoint(entity,.5),type:'midpoint'},{point:spatialCurvePoint(entity,1),type:'endpoint'}];
    if(entity.type==='ELLIPSE'){
      const quadrants=[0,.25,.5,.75].filter(f=>ellipseContainsParameter(entity,f*Math.PI*2))
        .map(f=>({point:ellipsePoint(entity,f),type:'quadrant'}));
      const endpoints=entity.sweepParam===undefined?[]:[entity.startParam,entity.startParam+entity.sweepParam]
        .map(parameter=>({point:ellipsePoint(entity,parameter/(Math.PI*2)),type:'endpoint'}));
      return [{point:entity.center,type:'center'},...endpoints,...quadrants];
    }
    if(entity.type==='SPLINE')return[{point:splinePoint(entity,0),type:'endpoint'},{point:splinePoint(entity,1),type:'endpoint'}];
    const candidates = TEXT_TYPES.has(entity.type)?[{point:entity.position,type:'endpoint'}]:entity.type==='DIMENSION'?entityGripPoints(entity,document).map(point=>({point,type:'endpoint'})):entity.type === 'ARC'
      ? [{point:arcPoint(entity,0),type:'endpoint'},{point:arcPoint(entity,1),type:'endpoint'},
        {point:arcPoint(entity,0.5),type:'midpoint'},{point:entity.center,type:'center'},
        // Bounding boxes allow a small angular margin. Snaps must lie on the arc.
        ...arcQuadrantPoints(entity,true).map(point=>({point,type:'quadrant'}))]
      : entity.type === 'CIRCLE'
      ? [{ point: entity.center, type: 'center' }, ...entityPoints(entity).map(p => ({ point: p, type: 'quadrant' }))]
      : entityPoints(entity).map(p => ({ point: p, type: 'endpoint' }));
    if(hasPolylineArcs(entity))return[...entity.points.map(p=>({point:p,type:'endpoint'})),...polylinePieces(entity).map(({start:a,end:b,arc})=>({point:arc?arcPoint(arc,.5):{x:midpoint(a.x,b.x),y:midpoint(a.y,b.y)},type:'midpoint'}))];
    if(!TEXT_TYPES.has(entity.type)&&entity.type!=='DIMENSION')for (const [a, b] of segments(entity)) candidates.push({ point: { x: midpoint(a.x, b.x), y: midpoint(a.y, b.y),...(TYPES3D.has(entity.type)?{z:midpoint(a.z,b.z)}:{}) }, type: 'midpoint' });
    return candidates;
}
function snapCurveEntities(entities,document){return entities.flatMap(entity=>entity.type==='INSERT'?snapCurveEntities(visibleInsertEntities(entity,document),document):[entity]);}
function curveSampler(entity){
  if(entity.type==='ELLIPSE')return entity.sweepParam===undefined?t=>ellipsePoint(entity,t):t=>ellipsePoint(entity,(entity.startParam+t*entity.sweepParam)/(Math.PI*2));
  if(entity.type==='SPLINE')return t=>splinePoint(entity,t);
  return undefined;
}
/** Intersection and Nearest are opt-in modes; Nearest wins only when nothing more specific is in the aperture. */
export function curveSnap(entities,p,tolerance,modes,document={}){
  const curves=snapCurveEntities(entities,document);let winner=null;
  if(modes.includes('intersection'))for(const candidate of intersectionSnapCandidates(curves,p,tolerance)){const distance=Math.hypot(p.x-candidate.point.x,p.y-candidate.point.y);if(!winner||distance<winner.distance)winner={...candidate,distance};}
  if(winner)return winner;
  if(modes.includes('nearest'))for(const entity of curves){const candidate=nearestSnapCandidate(entity,p,{sample:curveSampler(entity)});if(!candidate)continue;const distance=Math.hypot(p.x-candidate.point.x,p.y-candidate.point.y);if(distance<=tolerance&&(!winner||distance<winner.distance))winner={...candidate,distance};}
  return winner;
}
export function findSnap(entities, p, tolerance,document={}) {
  const explicit=document.settings?.snapModes??[],curve=explicit.includes('intersection')?curveSnap(entities,p,tolerance,['intersection'],document):null;
  let best = curve?curve.distance:tolerance, winner = curve?{point:{...curve.point},type:curve.type,entityId:curve.entityId}:null;
  for (const entity of entities) {
    const candidates=snapCandidates(entity,document);
    for (const candidate of candidates) {
      if(document.settings?.snapModes&&!document.settings.snapModes.includes(candidate.type))continue;
      const distance = Math.hypot(p.x - candidate.point.x, p.y - candidate.point.y);
      if (distance <= best && (winner === null || distance < best - EPS || (Math.abs(distance - best) < EPS && candidate.type === 'endpoint' && winner.type !== 'endpoint'))) {
        best = distance; winner = { point: { ...candidate.point }, type: candidate.type, entityId: entity.id };
      }
    }
  }
  if(!winner&&explicit.includes('nearest')){const near=curveSnap(entities,p,tolerance,['nearest'],document);if(near)winner={point:{...near.point},type:'nearest',entityId:near.entityId};}
  return winner;
}

export function validLayerName(name) {
  return typeof name === 'string' && name.trim().length > 0 && name.length <= 255 && !/[<>/\\";:?*|,=\x00-\x1f]/.test(name);
}

export const DXF_STOCK_LINETYPE_PATTERNS=Object.freeze({
  DASHED:Object.freeze([6,-3]),HIDDEN:Object.freeze([3,-1.5]),CENTER:Object.freeze([8,-2,1,-2]),
});
const reservedDxfLinetypeNames=new Set(['BYLAYER','BYBLOCK','CONTINUOUS']);
export function normalizeDXFLinetypeDefinition(raw){
  if(!raw||!validLayerName(raw.name))throw Error('Invalid DXF linetype name.');
  const name=raw.name.trim();
  if(reservedDxfLinetypeNames.has(name.toUpperCase()))throw Error('Invalid DXF linetype name.');
  const {length,elements,description=''}=raw;
  if(typeof description!=='string'||/[\x00-\x1f\x7f]/.test(description))throw Error('Invalid DXF linetype description.');
  if(!finite(length)||length<=0||!Array.isArray(elements)||!elements.length||!Array.from(elements).every(finite)){
    throw Error('DXF linetype requires finite signed elements and a positive length.');
  }
  const total=elements.reduce((sum,element)=>sum+Math.abs(element),0);
  if(!finite(total)||Math.abs(total-length)>Math.max(total,length)*1e-10)throw Error('DXF linetype length must match its elements.');
  return {name,description,length,elements:[...elements]};
}
function normalizeDXFLinetypes(input=[]){
  if(!Array.isArray(input))throw Error('DXF linetypes must be a list.');
  const definitions=new Map();
  for(const raw of input){
    const definition=normalizeDXFLinetypeDefinition(raw),key=definition.name.toUpperCase();
    if(definitions.has(key))throw Error('Duplicate DXF linetype name.');
    definitions.set(key,definition);
  }
  return definitions;
}
function validateDXFLinetypeReference(name,display){
  if(!validLayerName(name)||display!=='continuous'||reservedDxfLinetypeNames.has(name.trim().toUpperCase())||
      Object.hasOwn(DXF_STOCK_LINETYPE_PATTERNS,name.trim().toUpperCase()))throw Error('Invalid DXF linetype reference.');
}
function resolveDXFLinetypeReference(name,display,definitions){
  validateDXFLinetypeReference(name,display);
  const definition=definitions.get(name.trim().toUpperCase());
  if(!definition)throw Error('DXF linetype reference has no definition.');
  return definition.name;
}
function normalizeLayer(layer) {
  if (!layer || !validLayerName(layer.name)) throw new Error('Layer name is invalid.');
  const color = layer.color ?? '#e5e7eb';
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Color must be a six-digit hex value.');
  const lineweight = layer.lineweight ?? 0.25;
  if (!finite(lineweight) || lineweight < 0 || lineweight > 10) throw new Error('Lineweight must be between 0 and 10 mm.');
  for(const key of ['visible','locked','modelVisible','paperVisible','plot'])if(layer[key]!==undefined&&typeof layer[key]!=='boolean')throw new Error(`${key} must be boolean.`);
  const linetype=layer.linetype===undefined?'continuous':layer.linetype;if(!LINETYPES.includes(linetype))throw new Error('Unsupported layer linetype.');
  if(layer.colorSource!==undefined&&!['aci-7','true-color'].includes(layer.colorSource))throw Error('Unsupported color-source metadata.');if(layer.colorSource==='aci-7'&&color.toLowerCase()!=='#ffffff')throw Error('Adaptive ACI7 requires its white RGB fallback.');
  const {dxfColorIndex}=layer;
  if(dxfColorIndex!==undefined&&(!Number.isInteger(dxfColorIndex)||dxfColorIndex<1||dxfColorIndex>255||
    dxfColorIndex===7||layer.colorSource!==undefined||aciColor(dxfColorIndex)!==color.toLowerCase())){
    throw Error('Invalid DXF layer color index or mismatched RGB value.');
  }
  if(layer.dxfLinetype!==undefined)validateDXFLinetypeReference(layer.dxfLinetype,linetype);
  return {name:layer.name, color, visible:layer.visible!==false, locked:layer.locked===true, lineweight,
    modelVisible:layer.modelVisible??true, paperVisible:layer.paperVisible??true, plot:layer.plot??true, linetype,
    ...(dxfColorIndex!==undefined?{dxfColorIndex}:{}),
    ...(layer.colorSource!==undefined?{colorSource:layer.colorSource}:{}),
    ...(layer.dxfLinetype!==undefined?{dxfLinetype:layer.dxfLinetype}:{})};
}
const SCRIPT_LAYER_PROPERTIES=Object.freeze(['color','visible','locked','lineweight','modelVisible','paperVisible','linetype','plot']);
const SCRIPT_LAYER_BOOLEANS=Object.freeze(['visible','locked','modelVisible','paperVisible','plot']);
const plainScriptRecord=value=>{
  if(!value||typeof value!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(value)))return false;
  return Reflect.ownKeys(value).every(key=>{const descriptor=Object.getOwnPropertyDescriptor(value,key);return typeof key==='string'&&descriptor.enumerable&&Object.hasOwn(descriptor,'value');});
};
// Staging re-normalizes objects and may change their key insertion order.
// Revision equality follows data values while preserving ordered arrays.
const sameScriptData=(a,b)=>{
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  if(Array.isArray(a))return a.length===b.length&&a.every((value,index)=>sameScriptData(value,b[index]));
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&sameScriptData(a[key],b[key]));
};
function validateScriptLayerStep(step){
  if(!plainScriptRecord(step)||Object.keys(step).some(key=>!['op','action','name','patch'].includes(key))||!['op','action','name'].every(key=>Object.hasOwn(step,key)))throw Error('Layer operation must be a plain record with op, action and name.');
  if(!['create','update','set-current'].includes(step.action))throw Error('Layer action must be create, update or set-current.');
  if(!validLayerName(step.name))throw Error('Layer name is invalid.');
  if(step.action==='set-current'){
    if(Object.hasOwn(step,'patch'))throw Error('set-current accepts only op, action and name.');
    return;
  }
  if(!Object.hasOwn(step,'patch')||!plainScriptRecord(step.patch))throw Error('Layer patch must be a plain record.');
  const fields=step.action==='update'?['name',...SCRIPT_LAYER_PROPERTIES]:SCRIPT_LAYER_PROPERTIES;
  if(Object.keys(step.patch).some(key=>!fields.includes(key)))throw Error('Unsupported layer patch property.');
  for(const [key,value] of Object.entries(step.patch)){
    if(key==='name'&&!validLayerName(value))throw Error('Layer name is invalid.');
    if(key==='color'&&(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value)))throw Error('Layer color must be a six-digit hex string.');
    if(key==='lineweight'&&(!finite(value)||value<0||value>10))throw Error('Layer lineweight must be a finite number between 0 and 10 mm.');
    if(key==='linetype'&&(typeof value!=='string'||!LINETYPES.includes(value)))throw Error('Unsupported layer linetype.');
    if(SCRIPT_LAYER_BOOLEANS.includes(key)&&typeof value!=='boolean')throw Error(`Layer ${key} must be boolean.`);
  }
}
const SCRIPT_LAYOUT_PAPER_FIELDS=Object.freeze(['size','orientation','widthMm','heightMm']);
const validScriptLayoutName=name=>validLayerName(name)&&name.toLowerCase()!=='model';
/** Validate structured layout steps before serialization or request cloning. */
export function validateScriptLayoutStep(step,currentPaper){
  if(!plainScriptRecord(step)||!['op','action','patch'].every(key=>Object.hasOwn(step,key))||step.op!=='layout')throw Error('Layout operation must be a plain record with op, action and patch.');
  if(!['create','update'].includes(step.action))throw Error('Layout action must be create or update.');
  const fields=step.action==='create'?['op','action','name','patch']:['op','action','layoutId','patch'];
  if(Object.keys(step).some(key=>!fields.includes(key)))throw Error('Unsupported layout operation field.');
  if(step.action==='create'&&(!Object.hasOwn(step,'name')||!validScriptLayoutName(step.name)))throw Error('Layout name is invalid.');
  if(step.action==='update'&&(!Object.hasOwn(step,'layoutId')||typeof step.layoutId!=='string'||!step.layoutId.length||step.layoutId.length>255))throw Error('An existing layoutId string is required.');
  if(!plainScriptRecord(step.patch))throw Error('Layout patch must be a plain record.');
  const patchFields=step.action==='create'?['paper']:['name','paper'];
  if(Object.keys(step.patch).some(key=>!patchFields.includes(key)))throw Error('Unsupported layout patch property.');
  if(Object.hasOwn(step.patch,'name')&&!validScriptLayoutName(step.patch.name))throw Error('Layout name is invalid.');
  if(Object.hasOwn(step.patch,'paper')){
    const paper=step.patch.paper;if(!plainScriptRecord(paper))throw Error('Layout paper must be a plain record.');
    if(Object.keys(paper).some(key=>!SCRIPT_LAYOUT_PAPER_FIELDS.includes(key)))throw Error('Unsupported layout paper property.');
    for(const [key,value] of Object.entries(paper)){
      if(key==='size'&&(typeof value!=='string'||value!=='Custom'&&!Object.hasOwn(PAPER_SIZES,value)))throw Error('Unsupported paper size.');
      if(key==='orientation'&&!['portrait','landscape'].includes(value))throw Error('Paper orientation must be portrait or landscape.');
      if(['widthMm','heightMm'].includes(key)&&(!finite(value)||value<10||value>5000))throw Error('Paper dimensions must be finite numbers between 10 and 5000 mm.');
    }
    if(step.action==='create'||currentPaper!==undefined){
      const size=paper.size??currentPaper?.size??'A3',orientation=paper.orientation??currentPaper?.orientation??'landscape';
      if(size!=='Custom'){
        const preset=PAPER_SIZES[size],width=orientation==='portrait'?preset.widthMm:preset.heightMm,height=orientation==='portrait'?preset.heightMm:preset.widthMm;
        if(Object.hasOwn(paper,'widthMm')&&paper.widthMm!==width||Object.hasOwn(paper,'heightMm')&&paper.heightMm!==height)throw Error('Explicit preset paper dimensions must match the selected size and orientation.');
      }
    }
  }
}
const SCRIPT_VIEWPORT_FIELDS=Object.freeze(['frame','boundary','modelCenter','scaleDenominator','locked','frozenLayers','view','plotBorder','layer','color','lineweight','linetype']);
const SCRIPT_VIEWPORT_VIEWS=Object.freeze(Object.fromEntries(Object.entries({top:[-90,90],bottom:[-90,-90],front:[-90,0],back:[90,0],left:[180,0],right:[0,0],iso:[45,35.264389682754654],neiso:[45,35.264389682754654],seiso:[-45,35.264389682754654],swiso:[-135,35.264389682754654],nwiso:[135,35.264389682754654]}).map(([name,angles])=>[name,Object.freeze({yaw:angles[0],pitch:angles[1],roll:0})])));
const scriptRecordFields=(value,fields,required,label)=>{
  if(!plainScriptRecord(value)||Object.keys(value).some(key=>!fields.includes(key))||required.some(key=>!Object.hasOwn(value,key)))throw Error(`${label} must be a plain record with only ${fields.join(', ')}.`);
};
const scriptDataArray=(value,label,maximum)=>{
  if(!Array.isArray(value)||Object.getPrototypeOf(value)!==Array.prototype||value.length>maximum)throw Error(`${label} must be a bounded plain array.`);
  if(Reflect.ownKeys(value).some(key=>typeof key!=='string'||key!=='length'&&(!/^(0|[1-9]\d*)$/.test(key)||Number(key)>=value.length)))throw Error(`${label} must contain only indexed plain data.`);
  for(let i=0;i<value.length;i++){const descriptor=Object.getOwnPropertyDescriptor(value,String(i));if(!descriptor?.enumerable||!Object.hasOwn(descriptor,'value'))throw Error(`${label} must contain dense plain data, without accessors.`);}
};
const SCRIPT_ELLIPSE_FIELDS=Object.freeze(['center','major','ratio','startParam','sweepParam']);
function validateEllipsePropertyPatch(patch,nonempty=false){
  scriptRecordFields(patch,SCRIPT_ELLIPSE_FIELDS,[],'Ellipse property patch');
  if(nonempty&&!Object.keys(patch).length)throw Error('An ellipse property patch must not be empty.');
  for(const [key,value] of Object.entries(patch)){
    if(['center','major'].includes(key)){
      scriptRecordFields(value,['x','y','z'],['x','y'],'Ellipse planar point');
      if(!finite(value.x)||!finite(value.y)||Object.hasOwn(value,'z')&&value.z!==0)throw Error('Ellipse points require finite XY and optional zero Z.');
    }else if(!finite(value)||key==='ratio'&&(value<=0||value>1)||key==='startParam'&&(value<0||value>=2*Math.PI)||key==='sweepParam'&&(value<=0||value>=2*Math.PI))throw Error('Ellipse ratio and radian parameters are outside their supported range.');
  }
}
/** Validate the explicit ELLIPSE-only operation without invoking supplied accessors. */
export function validateScriptAdvancedPropertiesStep(step){
  scriptRecordFields(step,['op','id','patch'],['op','id','patch'],'Advanced geometry operation');
  if(step.op!=='advancedProperties'||typeof step.id!=='string'||!step.id.length)throw Error('An exact existing object ID is required.');
  validateEllipsePropertyPatch(step.patch,true);
}
// The entire participating batch must be own plain data before JSON measurement or
// structuredClone. Otherwise an earlier legacy step could run a nested getter.
function validateAdvancedRevisionData(input){
  const stack=[{value:input,depth:0}],ancestors=new WeakSet();let examined=0;
  while(stack.length){
    const {value,depth,exit}=stack.pop();
    if(exit){ancestors.delete(value);continue;}
    if(++examined>100000||depth>64)throw Error('Advanced geometry revision exceeds plain-data limits.');
    if(value===null||typeof value==='string'||typeof value==='boolean'||finite(value))continue;
    if(!value||typeof value!=='object'||ancestors.has(value))throw Error('Advanced geometry revisions require finite, noncyclic plain data.');
    if(Array.isArray(value))scriptDataArray(value,'Revision data array',100000);
    else if(!plainScriptRecord(value))throw Error('Advanced geometry revisions require own plain data without accessors.');
    ancestors.add(value);stack.push({value,exit:true});
    const keys=Array.isArray(value)?Array.from({length:value.length},(_,i)=>String(i)):Object.keys(value);
    for(let i=keys.length-1;i>=0;i--)stack.push({value:Object.getOwnPropertyDescriptor(value,keys[i]).value,depth:depth+1});
  }
}
/** Detect the new operation by descriptors before any legacy step validator reads data. */
export function validateScriptAdvancedPropertiesBatch(steps,envelope){
  if(!Array.isArray(steps))return false;
  if(steps.length>500)throw Error('A revision supports at most 500 steps.');
  let advanced=false;
  for(let i=0;i<steps.length;i++){
    const entry=Object.getOwnPropertyDescriptor(steps,String(i));
    if(entry&&!Object.hasOwn(entry,'value'))throw Error('Revision steps must not contain accessors.');
    const step=entry?.value;if(!step||typeof step!=='object')continue;
    let op=Object.getOwnPropertyDescriptor(step,'op');
    for(let owner=Object.getPrototypeOf(step);owner&&!op;owner=Object.getPrototypeOf(owner))op=Object.getOwnPropertyDescriptor(owner,'op');
    if(op&&!Object.hasOwn(op,'value'))throw Error('Revision operations must not contain accessors.');
    if(op?.value==='advancedProperties')advanced=true;
  }
  if(advanced){validateScriptStepList(steps);validateAdvancedRevisionData(envelope);}
  return advanced;
}
const validSheetSetId=value=>typeof value==='string'&&value.length>0&&value.length<=255&&!/[\x00-\x1f\x7f]/.test(value);
const validSheetSetName=value=>validLayerName(value)&&!/[\x7f]/.test(value);
/** Native definitions retain missing references; only explicit user repair replaces them. */
export function normalizeSheetSets(raw){
  if(Array.isArray(raw)&&raw.length>32)throw Error('Drawing supports at most 32 sheet sets.');
  scriptDataArray(raw,'Sheet sets',32);const ids=new Set(),names=new Set();
  return raw.map(source=>{
    scriptRecordFields(source,['id','name','entries'],['id','name','entries'],'Sheet set');
    if(!validSheetSetId(source.id)||ids.has(source.id))throw Error('Sheet-set IDs must be distinct nonempty strings of at most 255 characters.');
    if(!validSheetSetName(source.name)||names.has(source.name.toLowerCase()))throw Error('Sheet-set names must be valid and distinct without regard to case.');
    ids.add(source.id);names.add(source.name.toLowerCase());if(Array.isArray(source.entries)&&source.entries.length>32)throw Error('A sheet set supports at most 32 ordered layouts.');scriptDataArray(source.entries,'Sheet-set entries',32);
    if(!source.entries.length)throw Error('A sheet set requires 1 through 32 ordered layouts.');
    const references=new Set();return{id:source.id,name:source.name,entries:source.entries.map(entry=>{
      scriptRecordFields(entry,['layoutId','lastKnownName'],['layoutId','lastKnownName'],'Sheet-set entry');
      if(!validSheetSetId(entry.layoutId)||references.has(entry.layoutId))throw Error('Sheet-set layout IDs must be distinct exact nonempty strings.');
      if(!validSheetSetName(entry.lastKnownName))throw Error('A sheet-set entry requires a valid last-known layout name.');
      references.add(entry.layoutId);return{layoutId:entry.layoutId,lastKnownName:entry.lastKnownName};
    })};
  });
}
function sheetSetEntries(layoutIds,layouts){
  scriptDataArray(layoutIds,'Sheet-set layout IDs',32);if(!layoutIds.length)throw Error('A sheet set requires 1 through 32 ordered layouts.');
  const chosen=new Set();return layoutIds.map(layoutId=>{if(!validSheetSetId(layoutId)||chosen.has(layoutId))throw Error('Sheet-set layout IDs must be distinct exact strings.');const layout=layouts.find(layout=>layout.id===layoutId);if(!layout)throw Error(`Sheet-set layout ID does not exist: ${layoutId}`);chosen.add(layoutId);return{layoutId,lastKnownName:layout.name};});
}
/** Validate new publication-resource operations before cloning or measuring them. */
export function validateScriptSheetSetStep(step){
  scriptRecordFields(step,['op','action','sheetSetId','patch'],['op','action'],'Sheet-set operation');
  if(step.op!=='sheetSet'||!['create','update','delete'].includes(step.action))throw Error('Sheet-set action must be create, update or delete.');
  if(step.action==='delete'){
    scriptRecordFields(step,['op','action','sheetSetId'],['op','action','sheetSetId'],'Sheet-set deletion');
    if(!validSheetSetId(step.sheetSetId))throw Error('An existing exact sheetSetId string is required.');
    return;
  }
  if(step.action==='create'&&Object.hasOwn(step,'sheetSetId'))throw Error('Sheet-set creation allocates its own ID.');
  if(step.action==='update'&&(!Object.hasOwn(step,'sheetSetId')||!validSheetSetId(step.sheetSetId)))throw Error('An existing exact sheetSetId string is required.');
  scriptRecordFields(step.patch,['name','layoutIds'],step.action==='create'?['name','layoutIds']:[],'Sheet-set patch');
  if(Object.hasOwn(step.patch,'name')&&!validSheetSetName(step.patch.name))throw Error('Sheet-set name is invalid.');
  if(Object.hasOwn(step.patch,'layoutIds')){
    scriptDataArray(step.patch.layoutIds,'Sheet-set layout IDs',32);
    if(!step.patch.layoutIds.length||step.patch.layoutIds.some(id=>!validSheetSetId(id))||new Set(step.patch.layoutIds).size!==step.patch.layoutIds.length)throw Error('A sheet set requires 1 through 32 distinct exact layout IDs.');
  }
}
export function validateScriptStepList(steps){scriptDataArray(steps,'Revision steps',500);}
const TEXT_STYLE_FIELDS=Object.freeze(['fontFamily','defaultHeight','defaultRotation','widthFactor','metrics']);
const DIM_STYLE_FIELDS=Object.freeze([...Object.keys(DEFAULT_DIM_STYLE).filter(k=>k!=='name'),'fractionPrecision','angularPrecision','arrowType','tickWidth','textMovement']);
export function validateScriptAnnotationStyleStep(step){
  scriptRecordFields(step,['op','action','name','patch'],['op','action','name'],'Annotation style operation');
  if(!['textStyle','dimStyle'].includes(step.op)||!['create','update','current'].includes(step.action)||!validLayerName(step.name))throw Error('Annotation style requires textStyle/dimStyle, create/update/current and an exact valid name.');
  if(step.action==='current'){scriptRecordFields(step,['op','action','name'],['op','action','name'],'Current style operation');return;}
  scriptRecordFields(step.patch,step.op==='textStyle'?TEXT_STYLE_FIELDS:DIM_STYLE_FIELDS,[],'Annotation style patch');
  if(step.op==='textStyle')normalizeTextStyle({name:step.name,...step.patch});else normalizeDimStyle({name:step.name,...step.patch},[{name:step.patch.textStyle??'Standard'}]);
}
// Replacement identity is private and separate from ordinary edit revisions.
const editorDocumentGenerations=new WeakMap();
export function getEditorDocumentGeneration(editor) {
  const generation=editorDocumentGenerations.get(editor);
  if(!generation){
    const error=new Error('Editor document generation is unavailable.');
    error.name='DXFCustodyError';error.code='DXF_CUSTODY_INVALID';throw error;
  }
  return generation.value;
}
const exhaustedDocumentGeneration=()=>({ok:false,changed:false,code:'DOCUMENT_GENERATION_EXHAUSTED',message:'Document generation is exhausted.'});
// Explicit preflight: private identity, release-only slots and staged commit authority.
const editorDocumentPreparations=new WeakMap();
const custodyCeilings=Object.freeze({maxNativeBytes:26214400,maxHistoryBytes:67108864,maxHistoryEntries:300});
const custodyNativeFields=new Set(['format','entities','layers','currentLayer','viewport','textStyles','dimStyles','imageResources','dxfLinetypes','rasterSettings','currentTextStyle','currentDimStyle','settings','blocks','workspace','camera3d','layouts','sheetSets','activeSpace','activeLayoutId','activeViewportId','paperViewport','ucs','architecture','dxfMetadata']);
const custodyMessages={DXF_CUSTODY_INVALID:'Document preparation is invalid.',DXF_CUSTODY_BUSY:'Editor document preparation is busy.',DXF_CUSTODY_NATIVE_LIMIT:'Prepared native document exceeds its fixed limit.',DXF_CUSTODY_HISTORY_LIMIT:'Prepared document exceeds retained history limits.'};
const custodyRefusal=code=>({ok:false,changed:false,code,message:custodyMessages[code]});
const invalidCustodyData=()=>{throw Error('Invalid preparation data.');};
// Iterative own-data copy. Ancestor tracking permits detached noncyclic aliases.
function copyCustodyData(input,allowUndefined=false){
  let examined=0;const ancestors=new WeakSet(),frames=[];
  const copy=(value,depth)=>{
    if(value===null||typeof value==='string'||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value)||allowUndefined&&value===undefined)return value;
    if(typeof value!=='object'||depth>128||ancestors.has(value))return invalidCustodyData();
    const array=Array.isArray(value),proto=Object.getPrototypeOf(value);
    if(array?proto!==Array.prototype:proto!==Object.prototype&&proto!==null)return invalidCustodyData();
    let length=0;
    if(array){const d=Object.getOwnPropertyDescriptor(value,'length');if(!d||!Object.hasOwn(d,'value')||d.enumerable||!Number.isSafeInteger(d.value)||d.value<0||d.value>2000000-examined)return invalidCustodyData();length=d.value;}
    const keys=Reflect.ownKeys(value);
    if(keys.length>(array?2000001:2000000)-examined||array&&keys.length!==length+1)return invalidCustodyData();
    const output=array?new Array(length):{};
    ancestors.add(value);frames.push({value,output,keys,index:0,depth,array,length});return output;
  };
  const output=copy(input,0);
  while(frames.length){
    const frame=frames.at(-1);
    if(frame.index===frame.keys.length){ancestors.delete(frame.value);frames.pop();continue;}
    const key=frame.keys[frame.index++];if(frame.array&&key==='length')continue;
    if(typeof key!=='string'||key==='toJSON'||frame.array&&(!/^(0|[1-9][0-9]*)$/.test(key)||Number(key)>=frame.length)||++examined>2000000)return invalidCustodyData();
    const d=Object.getOwnPropertyDescriptor(frame.value,key);
    if(!d||!d.enumerable||!Object.hasOwn(d,'value'))return invalidCustodyData();
    Object.defineProperty(frame.output,key,{value:copy(d.value,frame.depth+1),enumerable:true,writable:true,configurable:true});
  }
  return output;
}
function captureCustodyLimits(options){
  try{
    if(options===undefined)return {...custodyCeilings};
    const data=copyCustodyData(options);
    if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(key=>key!=='custodyLimits'))return invalidCustodyData();
    if(!Object.hasOwn(data,'custodyLimits'))return {...custodyCeilings};
    const limits=data.custodyLimits;
    if(!limits||typeof limits!=='object'||Array.isArray(limits))return invalidCustodyData();
    for(const key of Object.keys(limits))if(!Object.hasOwn(custodyCeilings,key)||!Number.isSafeInteger(limits[key])||limits[key]<=0||limits[key]>custodyCeilings[key])return invalidCustodyData();
    return {...custodyCeilings,...limits};
  }catch{
    const error=new Error('Invalid fixed document preparation limits.');error.name='DXFCustodyError';error.code='DXF_CUSTODY_LIMITS';throw error;
  }
}
/** Pure full-envelope validation; no editor admission or custody attachment. */
export function validateDXFNativeEnvelope(native,options){
  const fail=code=>{
    const messages={DXF_CUSTODY_INVALID:'Native DXF custody envelope is invalid.',DXF_CUSTODY_LIMITS:'Native DXF custody envelope limits are invalid.',DXF_CUSTODY_NATIVE_LIMIT:'Native DXF custody envelope exceeds its byte limit.'};
    const error=new Error(messages[code]);error.name='DXFCustodyError';error.code=code;throw error;
  };
  let maxNativeBytes=custodyCeilings.maxNativeBytes,captureLimits;
  try{
    if(options!==undefined){
      const data=copyCustodyData(options);
      if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(key=>!['captureLimits','maxNativeBytes'].includes(key)))invalidCustodyData();
      if(Object.hasOwn(data,'maxNativeBytes')){
        if(!Number.isSafeInteger(data.maxNativeBytes)||data.maxNativeBytes<1||data.maxNativeBytes>custodyCeilings.maxNativeBytes)invalidCustodyData();
        maxNativeBytes=data.maxNativeBytes;
      }
      if(Object.hasOwn(data,'captureLimits')){
        captureLimits=data.captureLimits;
        const ceilings={maxBytes:4194304,maxPairs:65536,maxSections:4096};
        if(!captureLimits||typeof captureLimits!=='object'||Array.isArray(captureLimits))invalidCustodyData();
        for(const key of Object.keys(captureLimits))if(!Object.hasOwn(ceilings,key)||!Number.isSafeInteger(captureLimits[key])||captureLimits[key]<1||captureLimits[key]>ceilings[key])invalidCustodyData();
      }
    }
  }catch{fail('DXF_CUSTODY_LIMITS');}
  let document,text,inputVersion;
  try{
    // Preserve numeric identity (including -0) until fresh capture comparison.
    const input=copyCustodyData(typeof native==='string'?JSON.parse(native):native);
    if(!input||typeof input!=='object'||Array.isArray(input)||!['format','dxfMetadata','dxfCustody'].every(key=>Object.hasOwn(input,key))||input.format!=='Linecraft/3'||Object.keys(input).some(key=>key!=='dxfCustody'&&!custodyNativeFields.has(key)))invalidCustodyData();
    const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
    const metadata=input.dxfMetadata,custody=input.dxfCustody;
    if(!exact(metadata,['schemaVersion','inputVersion'])||metadata.schemaVersion!==1||!exact(custody,['format','mode','inputVersion','capture'])||custody.format!=='LinecraftDXFNativeCustody/1'||custody.mode!=='preserved-only')invalidCustodyData();
    const fresh=validateDXFSourceCapture(custody.capture,captureLimits);inputVersion=fresh.inputVersion;
    if(metadata.inputVersion!==inputVersion||custody.inputVersion!==inputVersion)invalidCustodyData();
    const projection={...input,format:input.architecture==null?'Linecraft/1':'Linecraft/2'};delete projection.dxfCustody;
    const normalized=normalizeDocument(projection);
    document=documentEnvelope(documentSnapshot(normalized),{viewport:normalized.viewport,workspace:normalized.workspace,camera3d:normalized.camera3d},normalized);
    document={...document,format:'Linecraft/3',dxfCustody:{format:'LinecraftDXFNativeCustody/1',mode:'preserved-only',inputVersion,capture:fresh.capture}};
    text=JSON.stringify(document,null,2);
  }catch{fail('DXF_CUSTODY_INVALID');}
  if(new TextEncoder().encode(text).length>maxNativeBytes)fail('DXF_CUSTODY_NATIVE_LIMIT');
  return{native:document,text,status:{mode:'preserved-only',inputVersion,projectionEquivalence:'unverified',graphAdmission:'blocked'}};
}
export function prepareEditorDocumentReplacement(editor,native){
  const owner=editorDocumentPreparations.get(editor);
  return owner?owner.prepare(native):custodyRefusal('DXF_CUSTODY_INVALID');
}
export function releaseEditorDocumentReplacement(editor,reservation){
  const owner=editorDocumentPreparations.get(editor);
  return owner?owner.release(reservation):custodyRefusal('DXF_CUSTODY_INVALID');
}
// Only the explicit reserve route creates staged commit authority.
export function reserveEditorDocumentReplacement(editor,native){
  const owner=editorDocumentPreparations.get(editor);
  return owner?owner.reserve(native):custodyRefusal('DXF_CUSTODY_INVALID');
}
export function commitEditorDocumentReplacement(editor,reservation){
  const owner=editorDocumentPreparations.get(editor);
  return owner?owner.commit(reservation):custodyRefusal('DXF_CUSTODY_INVALID');
}
const staleDocumentReservation=()=>({ok:false,changed:false,code:'DOCUMENT_GENERATION_STALE',message:'Prepared document replacement is stale.'});
const documentMutationMethods=new Set(["setTrimProjectionView","trimPick","trimFence","applyRevision","applyArchitecture","addRoomSection","detachArchitectureSelection","execute","submitPoint","setStretchWindow","submitObject","submitText","updateDrawingSettings","updateDraftingSettings","updateTextStyle","updateDimensionStyle","setTextProperties","setDimensionProperties","setLeaderProperties","setImageProperties","updateRasterSettings","updateImageResource","setAdvancedProperties","setClipboard","copySelection","cutSelection","finishClipboardCut","deleteSelected","moveGrip","setCircleRadius","setSelectionProperties","addLayer","updateLayer","renameLayer","deleteLayer","setCurrentLayer","createSheetSet","updateSheetSet","deleteSheetSet","addLayout","updateLayout","deleteLayout","addViewport","updateViewport","deleteViewport","freezeViewportLayer","submitFace","setUCS","setUCSFromFace","moveMeshVertices","select","clearSelection","setViewSize","cancel","setPaperView","setSpace","setWorkspace","set3DView","fitView","importJSON","undo","redo"]);
// Descriptor identity, not serialization equality. Functions are identity leaves.
function captureDocumentGuard(roots){
  const pending=[...roots],seen=new WeakSet(),nodes=[];let properties=0;
  for(let i=0;i<pending.length;i++){
    const object=pending[i];if(!object||typeof object!=='object'||seen.has(object))continue;seen.add(object);
    const keys=Reflect.ownKeys(object);properties+=keys.length;if(properties>6000100)throw Error('Guard exceeds admitted graph bounds.');
    const descriptors=keys.map(key=>{
      const d=Object.getOwnPropertyDescriptor(object,key);if(!d)throw Error('Unstable document descriptor.');
      if(Object.hasOwn(d,'value')&&d.value&&typeof d.value==='object')pending.push(d.value);
      return d;
    });
    nodes.push({object,prototype:Object.getPrototypeOf(object),extensible:Object.isExtensible(object),keys,descriptors});
  }
  return nodes;
}
function matchesDocumentGuard(nodes){
  for(const n of nodes){
    if(Object.getPrototypeOf(n.object)!==n.prototype||Object.isExtensible(n.object)!==n.extensible)return false;
    const keys=Reflect.ownKeys(n.object);if(keys.length!==n.keys.length||keys.some((key,i)=>key!==n.keys[i]))return false;
    for(let i=0;i<keys.length;i++){
      const a=n.descriptors[i],b=Object.getOwnPropertyDescriptor(n.object,keys[i]);
      if(!b||a.enumerable!==b.enumerable||a.configurable!==b.configurable||Object.hasOwn(a,'value')!==Object.hasOwn(b,'value'))return false;
      if(Object.hasOwn(a,'value')?a.writable!==b.writable||!Object.is(a.value,b.value):a.get!==b.get||a.set!==b.set)return false;
    }
  }
  return true;
}
// Ignore harmless object key order, but never erase fields or coerce values.
function sameNativeData(a,b){
  const pending=[[a,b]];
  while(pending.length){
    const [left,right]=pending.pop();if(left===right)continue;
    if(!left||!right||typeof left!=='object'||typeof right!=='object'||Array.isArray(left)!==Array.isArray(right))return false;
    const keys=Object.keys(left);if(keys.length!==Object.keys(right).length)return false;
    for(const key of keys){if(!Object.hasOwn(right,key))return false;pending.push([left[key],right[key]]);}
  }
  return true;
}
function restorableNativeDocument(native){
  if(native.format==='Linecraft/3'){
    const validated=validateDXFNativeEnvelope(native).native;
    const projection={...validated,format:validated.architecture==null?'Linecraft/1':'Linecraft/2'};delete projection.dxfCustody;
    return restorableNativeDocument(projection);
  }
  const data=normalizeDocument(native);
  const projected=documentEnvelope(documentSnapshot(data),{viewport:data.viewport,workspace:data.workspace,camera3d:data.camera3d},data);
  if(!sameNativeData(projected,native))throw Error('Current native endpoint cannot be restored without loss.');
  // The validated original ordering is retained; derived geometry stays generated.
  for(const key of Object.keys(data))if(!['entities','layouts','architectureDerived'].includes(key)&&Object.hasOwn(native,key))data[key]=clone(native[key]);
  data.layouts=native.layouts.map(layout=>({...clone(layout),entities:[]}));
  data.entities=[...clone(native.entities),...native.layouts.flatMap(layout=>layout.entities.map(entity=>({...clone(entity),layoutId:layout.id}))),...data.architectureDerived.entities];
  return data;
}
function documentSnapshot(state){
  const saved=clone({entities:state.entities.filter(entity=>!architecturalEntity(entity)),layers:state.layers,currentLayer:state.currentLayer,textStyles:state.textStyles,dimStyles:state.dimStyles,imageResources:state.imageResources,...(state.dxfLinetypes.length?{dxfLinetypes:state.dxfLinetypes}:{}),rasterSettings:state.rasterSettings,currentTextStyle:state.currentTextStyle,currentDimStyle:state.currentDimStyle,settings:state.settings,blocks:state.blocks,layouts:state.layouts,sheetSets:state.sheetSets,ucs:state.ucs,architecture:state.architecture,dxfMetadata:state.dxfMetadata});
  saved.rasterSettings=state.rasterSettings===undefined?undefined:clone(state.rasterSettings);return saved;
}
function documentEnvelope(data,view,state){
  if(data.dxfMetadata===null)delete data.dxfMetadata;if(!data.sheetSets.length)delete data.sheetSets;if(!data.imageResources.length)delete data.imageResources;if(!data.dxfLinetypes?.length)delete data.dxfLinetypes;if(data.rasterSettings===undefined)delete data.rasterSettings;
  data.layouts=data.layouts.map(layout=>({...layout,entities:data.entities.filter(entity=>entity.layoutId===layout.id).map(({layoutId,...entity})=>entity)}));data.entities=data.entities.filter(entity=>!entity.layoutId);
  return {format:state.architecture?'Linecraft/2':'Linecraft/1',...data,...view,activeSpace:state.activeSpace,activeLayoutId:state.activeLayoutId,activeViewportId:state.activeViewportId,paperViewport:clone(state.paperViewport)};
}
const editorLayoutReservations=new WeakMap();
const editorSheetSetReservations=new WeakMap();
/** Validate before JSON measurement or structuredClone can invoke user accessors. */
export function validateScriptViewportStep(step){
  if(!plainScriptRecord(step)||!['op','action','layoutId','patch'].every(key=>Object.hasOwn(step,key))||step.op!=='viewport')throw Error('Viewport operation must be a plain record with op, action, layoutId and patch.');
  if(!['create','update'].includes(step.action))throw Error('Viewport action must be create or update.');
  const fields=step.action==='create'?['op','action','layoutId','patch']:['op','action','layoutId','viewportId','patch'];
  if(Object.keys(step).some(key=>!fields.includes(key)))throw Error('Unsupported viewport operation field.');
  for(const key of step.action==='create'?['layoutId']:['layoutId','viewportId'])if(!Object.hasOwn(step,key)||typeof step[key]!=='string'||!step[key].length||step[key].length>255)throw Error(`An existing ${key} string is required.`);
  scriptRecordFields(step.patch,SCRIPT_VIEWPORT_FIELDS,[],'Viewport patch');const patch=step.patch;
  if(step.action==='create'&&!Object.hasOwn(patch,'frame')&&!Object.hasOwn(patch,'boundary'))throw Error('Viewport creation requires a frame or polygon boundary.');
  if(Object.hasOwn(patch,'frame')){scriptRecordFields(patch.frame,['x','y','width','height'],['x','y','width','height'],'Viewport frame');normalizeFrame(patch.frame);}
  if(Object.hasOwn(patch,'boundary')){
    scriptDataArray(patch.boundary,'Viewport boundary',64);
    for(const p of patch.boundary){scriptRecordFields(p,['x','y'],['x','y'],'Viewport boundary point');if(!finite(p.x)||!finite(p.y))throw Error('Viewport boundary coordinates must be finite numbers.');}
    const boundary=normalizeViewportBoundary(patch.boundary),bounds=viewportFrameFromPoints(boundary);
    if(patch.frame&&['x','y','width','height'].some(key=>Math.abs(patch.frame[key]-bounds[key])>Number.EPSILON*64*Math.max(1,Math.abs(bounds[key]))))throw Error('Viewport frame must equal its polygon boundary bounds.');
  }
  if(Object.hasOwn(patch,'modelCenter')){scriptRecordFields(patch.modelCenter,['x','y','z'],['x','y'],'Viewport model center');if(Object.values(patch.modelCenter).some(value=>!finite(value)))throw Error('Viewport model center coordinates must be finite numbers.');point3(patch.modelCenter);}
  if(Object.hasOwn(patch,'scaleDenominator')&&(!finite(patch.scaleDenominator)||patch.scaleDenominator<1e-6||patch.scaleDenominator>1e9))throw Error('Viewport scale denominator must be between 0.000001 and 1000000000.');
  for(const key of ['locked','plotBorder'])if(Object.hasOwn(patch,key)&&typeof patch[key]!=='boolean')throw Error(`Viewport ${key} must be boolean.`);
  if(Object.hasOwn(patch,'frozenLayers')){scriptDataArray(patch.frozenLayers,'Viewport freeze list',100000);if(patch.frozenLayers.some(name=>typeof name!=='string'||!validLayerName(name))||new Set(patch.frozenLayers).size!==patch.frozenLayers.length)throw Error('Viewport freeze list must contain distinct existing layer names.');}
  if(Object.hasOwn(patch,'view')&&(typeof patch.view!=='string'||!Object.hasOwn(SCRIPT_VIEWPORT_VIEWS,patch.view)))throw Error('Viewport view must be a supported named orthographic orientation.');
  if(Object.hasOwn(patch,'layer')&&!validLayerName(patch.layer))throw Error('Viewport border layer name is invalid.');
  if(Object.hasOwn(patch,'color')&&(typeof patch.color!=='string'||!/^#[0-9a-f]{6}$/i.test(patch.color)))throw Error('Viewport color must be a six-digit hex string.');
  if(Object.hasOwn(patch,'lineweight')&&(!finite(patch.lineweight)||patch.lineweight<0||patch.lineweight>10))throw Error('Viewport lineweight must be a finite number between 0 and 10 mm.');
  if(Object.hasOwn(patch,'linetype')&&!LINETYPES.includes(patch.linetype))throw Error('Unsupported viewport linetype.');
}
function normalizeHatchBoundary(raw){
  if(!raw||!['RECTANG','PLINE','CIRCLE','ELLIPSE'].includes(raw.type)||
    (raw.type==='ELLIPSE'&&(raw.startParam!==undefined||raw.sweepParam!==undefined))){
    throw new Error('HATCH supports one closed RECTANG/PLINE, CIRCLE or ELLIPSE boundary.');
  }
  if(['RECTANG','PLINE'].includes(raw.type)&&(!Array.isArray(raw.points)||raw.points.length>4096))throw new Error('HATCH boundary exceeds the 4096-vertex limit or has malformed vertices.');
  const boundary={type:raw.type};if(['RECTANG','PLINE'].includes(raw.type)){boundary.points=Array.isArray(raw.points)?raw.points.map(point):null;if(raw.type==='RECTANG'){if(boundary.points?.length!==4)throw new Error('RECTANG boundary needs four vertices.');validateRectangle(boundary.points);}else{if(raw.closed!==true)throw new Error('HATCH PLINE boundary must be closed.');boundary.closed=true;validatePolyline(boundary.points,true);}triangulatePolygon(boundary.points);}
  else{boundary.center=point(raw.center);if(raw.type==='CIRCLE'){boundary.radius=raw.radius;validateCircle(boundary.center,boundary.radius);}else{boundary.major=point(raw.major);boundary.ratio=raw.ratio;validateEllipse(boundary);}}return boundary;
}
function validateHatch(entity){
  normalizeHatchBoundary(entity.boundary);point(entity.origin);if(!['solid','parallel'].includes(entity.pattern)||!finite(entity.angle))throw new Error('HATCH needs solid/parallel pattern and a finite angle.');positive(entity.spacing,'Hatch spacing');
  if(entity.ansi31Pitch!==undefined){
    positive(entity.ansi31Pitch,'ANSI31 base pitch');
    positive(entity.spacing/entity.ansi31Pitch,'ANSI31 pattern scale');
  }
  hatchGeometry(entity);return entity;
}
// Bound actual display work, including definitions and each referenced instance.
function validateHatchResources(document){
  let total=0;const blockCounts=new Map(),cost=entity=>{if(entity.type!=='HATCH')return 0;const geometry=hatchGeometry(entity);return geometry.segments.length+geometry.fills.reduce((sum,fill)=>sum+fill.points.length,0);},add=count=>{total+=count;if(total>100000)throw new Error('Drawing exceeds the 100000 aggregate HATCH-segment/solid-edge resource limit.');};
  for(const block of document.blocks??[]){let count=0;for(const entity of block.entities){const value=cost(entity);add(value);count+=value;}blockCounts.set(block.name,count);}
  for(const entity of document.entities??[])add(entity.type==='INSERT'?(blockCounts.get(entity.blockName)??0):cost(entity));return total;
}
// Count dispatch and bounded curve work without expanding INSERT geometry. Hatch
// pattern complexity and XYZ topology have separate, stricter geometry budgets.
function validateExpandedResources(document){
  let total=0;const counts=new Map(),add=value=>{total+=value;if(!Number.isSafeInteger(total)||total>100000)throw new Error('Drawing exceeds the 100000 expanded planar-primitive/curve-work resource limit.');};
  const cost=entity=>{
    if(!entity||typeof entity!=='object')throw new Error('Unsupported entity type.');
    if(entity.type==='LINE')return 1;if(entity.type==='RECTANG')return 4;
    if(entity.type==='PLINE')return Math.max(1,(entity.points?.length??0)-(entity.closed?0:1));
    if(['CIRCLE','ELLIPSE',...SPATIAL_CURVES].includes(entity.type))return 128;if(entity.type==='ARC')return 64;
    if(entity.type==='SPLINE')return 128+(entity.controlPoints?.length??0);
    if(TEXT_TYPES.has(entity.type)||entity.type==='LEADER')return 1+Math.ceil((entity.text?.length??0)/16);
    if(entity.type==='DIMENSION'){const style=document.dimStyles?.find(item=>item.name===entity.style)??DEFAULT_DIM_STYLE;return(entity.kind==='angular'?128:10)+Math.ceil(((entity.textOverride?.length??0)+(style.prefix?.length??0)+(style.suffix?.length??0)+32)/16);}
    if(entity.type==='HATCH')return 1;return 0;
  };
  for(const block of document.blocks??[]){if(!block||!Array.isArray(block.entities))throw new Error('Malformed block definition.');let count=0;for(const entity of block.entities){const value=cost(entity);add(value);count+=value;}counts.set(block.name,count);}
  for(const entity of document.entities??[]){if(entity?.type==='INSERT'){const count=counts.get(entity.blockName);if(count===undefined)throw new Error(`Block definition ${entity.blockName} does not exist.`);add(1+count);}else add(cost(entity));}return total;
}
function validateInsert(entity,document){
  point(entity.position);positive(entity.scale,'Block scale');if(!finite(entity.rotation)||!document.blocks?.some(block=>block.name===entity.blockName))throw new Error('INSERT needs an existing block definition and a finite rotation.');expandedInsertEntities(entity,document).flatMap(child=>entityPoints(child,document)).forEach(point);return entity;
}

function normalizeDXFMetadata(input){
  const field=Object.getOwnPropertyDescriptor(input,'dxfMetadata');
  if(!field){if('dxfMetadata' in input)throw Error('DXF metadata must be an own enumerable plain-data field.');return null;}
  if(!field.enumerable||!Object.hasOwn(field,'value'))throw Error('DXF metadata must be an own enumerable plain-data field.');
  const value=field.value;if(value===null)return null;
  scriptRecordFields(value,['schemaVersion','inputVersion'],['schemaVersion','inputVersion'],'DXF metadata');
  if(value.schemaVersion!==1||value.inputVersion!==null&&(typeof value.inputVersion!=='string'||!/^AC[0-9]{4}$/.test(value.inputVersion)))throw Error('DXF metadata requires schemaVersion 1 and a null or AC-plus-four-digits inputVersion.');
  return{schemaVersion:1,inputVersion:value.inputVersion};
}

function normalizeDocument(input = {}, {blockMembers=false}={}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid drawing document.');
  const sheetSetsField=Object.getOwnPropertyDescriptor(input,'sheetSets');
  if(sheetSetsField&&(!sheetSetsField.enumerable||!Object.hasOwn(sheetSetsField,'value'))||!sheetSetsField&&'sheetSets' in input)throw Error('Sheet sets must be an own enumerable plain-data field.');
  const sheetSets=normalizeSheetSets(sheetSetsField?sheetSetsField.value:[]),dxfMetadata=normalizeDXFMetadata(input);
  if (input.format != null && !['Linecraft/1','Linecraft/2'].includes(input.format)) throw new Error('Unsupported drawing format.');
  if(input.format==='Linecraft/2'&&input.architecture==null)throw new Error('Linecraft/2 requires a versioned architectural source section.');
  const linetypeDefinitions=normalizeDXFLinetypes(input.dxfLinetypes);
  const dxfLinetypes=[...linetypeDefinitions.values()];
  const layers = (input.layers ?? [{ name: '0' }]).map(normalizeLayer);
  for(const layer of layers)if(layer.dxfLinetype!==undefined){
    layer.dxfLinetype=resolveDXFLinetypeReference(layer.dxfLinetype,layer.linetype,linetypeDefinitions);
  }
  if (!layers.some(layer => layer.name === '0')) layers.unshift(normalizeLayer({ name: '0' }));
  if (new Set(layers.map(layer => layer.name)).size !== layers.length) throw new Error('Duplicate layer names.');
  const currentLayer = input.currentLayer ?? '0';
  if (!layers.some(layer => layer.name === currentLayer)) throw new Error('Current layer does not exist.');
  const layouts=normalizeLayouts(input.layouts===undefined?[]:input.layouts,layers,normalizeCamera3D);
  const rawEntities=[...(input.entities??[]),...layouts.flatMap(layout=>layout.entities.map(entity=>{if(entity.layoutId!==undefined&&entity.layoutId!==layout.id)throw new Error('Paper entity ownership does not match its layout.');return{...entity,layoutId:layout.id};}))];
  if(rawEntities.length>100000)throw new Error('Drawing exceeds the 100000 model/paper entity limit.');
  layouts.forEach(layout=>{layout.entities=[];});
  const textStyles=(input.textStyles===undefined?[DEFAULT_TEXT_STYLE]:input.textStyles).map(normalizeTextStyle);
  if(!textStyles.some(style=>style.name==='Standard'))textStyles.unshift({...DEFAULT_TEXT_STYLE});
  if(new Set(textStyles.map(style=>style.name)).size!==textStyles.length)throw new Error('Duplicate text style names.');
  const dimStyles=(input.dimStyles===undefined?[DEFAULT_DIM_STYLE]:input.dimStyles).map(style=>normalizeDimStyle(style,textStyles));
  if(!dimStyles.some(style=>style.name==='Standard'))dimStyles.unshift(normalizeDimStyle(DEFAULT_DIM_STYLE,textStyles));
  if(new Set(dimStyles.map(style=>style.name)).size!==dimStyles.length)throw new Error('Duplicate dimension style names.');
  const settings=normalizeSettings(input.settings===undefined?{}:input.settings),currentTextStyle=input.currentTextStyle===undefined?'Standard':input.currentTextStyle,currentDimStyle=input.currentDimStyle===undefined?'Standard':input.currentDimStyle;
  if(rawEntities.some(architecturalEntity))throw new Error('Generated architectural IDs are reserved. Native files must contain architectural source, not derived caches.');
  const architecture=input.architecture==null?null:normalizeArchitecture(input.architecture,settings);
  const architectureDerived=architecture?generateArchitecture(architecture,settings):{entities:[],owners:{},diagnostics:[],rooms:[],roofs:[],quantities:{},validation:{}};
  rawEntities.push(...architectureDerived.entities);
  if(rawEntities.length>100000)throw new Error('Drawing and architectural derivatives exceed the 100000 entity limit.');
  if(!textStyles.some(style=>style.name===currentTextStyle)||!dimStyles.some(style=>style.name===currentDimStyle))throw new Error('Current annotation style does not exist.');
  const imageResources=normalizeImageResources(input.imageResources),rasterSettings=input.rasterSettings===undefined?undefined:normalizeRasterSettings(input.rasterSettings);
  const rawBlocks=input.blocks===undefined?[]:input.blocks;if(!Array.isArray(rawBlocks)||rawBlocks.length>MAX_BLOCK_DEFINITIONS)throw new Error('Drawing supports up to 64 flat block definitions.');const names=new Set();
  if(!Array.isArray(input.entities??[]))throw new Error('Entities must be an array.');
  for(const block of rawBlocks)if(!block||!Array.isArray(block.entities)||!block.entities.length||block.entities.length>MAX_BLOCK_MEMBERS||block.entities.some(entity=>!entity||TYPES3D.has(entity.type)||entity.type==='INSERT'))throw new Error('Blocks require 1..10000 flat planar entities; nested INSERT and 3D content are unsupported.');
  validateExpandedResources({entities:rawEntities,blocks:rawBlocks,dimStyles});
  const blocks=rawBlocks.map(block=>{
    if(!block||!validLayerName(block.name)||names.has(block.name))throw new Error('Block names must be valid and unique.');names.add(block.name);const base=point(block.base);
    if(!Array.isArray(block.entities)||!block.entities.length||block.entities.length>MAX_BLOCK_MEMBERS||block.entities.some(entity=>!entity||TYPES3D.has(entity.type)||entity.type==='INSERT'))throw new Error('Blocks require 1..10000 flat planar entities; nested INSERT and 3D content are unsupported.');
    const normalized=normalizeDocument({layers,textStyles,dimStyles,settings,imageResources,dxfLinetypes,entities:block.entities.map((entity,i)=>({...entity,id:`block${i}`}))},{blockMembers:true});return{name:block.name,base,entities:normalized.entities.map(({id,...entity})=>entity)};
  });if(blocks.reduce((sum,block)=>sum+block.entities.length,0)>MAX_TOTAL_BLOCK_MEMBERS)throw new Error('Total block geometry exceeds 50000 entities.');
  const annotationContext={textStyles,dimStyles,settings,blocks,imageResources};
  const ids = new Set();
  if (!Array.isArray(input.entities ?? [])) throw new Error('Entities must be an array.');
  const entities = rawEntities.map((raw, index) => {
    if (!raw || !['LINE', 'RECTANG', 'CIRCLE', 'PLINE','ARC','TEXT','MTEXT','LEADER','IMAGE','DIMENSION','MESH','POLY3D','ELLIPSE','SPLINE','HATCH','INSERT',...SPATIAL_CURVES].includes(raw.type)) throw new Error('Unsupported entity type.');
    const id = raw.id ?? `e${index + 1}`;
    if (typeof id !== 'string' || !id || ids.has(id)) throw new Error('Entity IDs must be unique nonempty strings.');
    ids.add(id);
    const layer = raw.layer ?? '0';
    if (!layers.some(item => item.name === layer)) throw new Error(`Entity layer ${layer} does not exist.`);
    const entity = { id, type: raw.type, layer };
    if(raw.layoutId!==undefined){if(typeof raw.layoutId!=='string'||!layouts.some(layout=>layout.id===raw.layoutId))throw new Error('Paper entity layout does not exist.');if(TYPES3D.has(raw.type))throw new Error('Paper entities must be planar 2D geometry.');entity.layoutId=raw.layoutId;}
    if(SPATIAL_CURVES.has(raw.type)){entity.center=point3(raw.center);entity.radius=raw.radius;entity.xAxis=point3(raw.xAxis);entity.yAxis=point3(raw.yAxis);if(raw.type==='ARC3D'){entity.startAngle=raw.startAngle;entity.sweepAngle=raw.sweepAngle;}validateSpatialCurve(entity);}
    else if(raw.type==='ELLIPSE'){
      entity.center=point(raw.center);entity.major=point(raw.major);entity.ratio=raw.ratio;
      if(raw.startParam!==undefined||raw.sweepParam!==undefined){
        if(blockMembers)throw Error('Elliptical arcs are supported only outside block definitions.');
        entity.startParam=raw.startParam;entity.sweepParam=raw.sweepParam;
      }
      validateEllipse(entity);
    }
    else if(raw.type==='SPLINE'){entity.controlPoints=Array.isArray(raw.controlPoints)&&raw.controlPoints.length<=1024?raw.controlPoints.map(point):null;entity.degree=raw.degree;entity.knots=Array.isArray(raw.knots)?[...raw.knots]:null;entity.closed=raw.closed;validateSpline(entity);splineBoundsPoints(entity).forEach(point);}
    else if(raw.type==='HATCH'){entity.boundary=normalizeHatchBoundary(raw.boundary);entity.pattern=raw.pattern;entity.angle=raw.angle;entity.spacing=raw.spacing;entity.origin=point(raw.origin);if(raw.pattern==='parallel'&&raw.ansi31Pitch!==undefined)entity.ansi31Pitch=raw.ansi31Pitch;validateHatch(entity);}
    else if(raw.type==='INSERT'){entity.blockName=raw.blockName;entity.position=point(raw.position);entity.scale=raw.scale;entity.rotation=raw.rotation;validateInsert(entity,annotationContext);}
    else if(raw.type==='MESH'){
      if(!Array.isArray(raw.vertices)||raw.vertices.length>MAX_MESH_VERTICES||!Array.isArray(raw.faces)||raw.faces.length>MAX_MESH_FACES)throw new Error('MESH exceeds its vertex/face resource limits or has malformed arrays.');
      entity.vertices=Array.isArray(raw.vertices)?raw.vertices.map(point3):raw.vertices;entity.faces=Array.isArray(raw.faces)?raw.faces.map(face=>Array.isArray(face)?[...face]:face):raw.faces;if(raw.primitive!==undefined)entity.primitive=raw.primitive;validateMesh(entity);
    }else if(raw.type==='POLY3D'){
      if(!Array.isArray(raw.points)||raw.points.length>MAX_MESH_VERTICES)throw new Error('3DPOLY points exceed the resource limit or are malformed.');
      entity.points=Array.isArray(raw.points)?raw.points.map(point3):raw.points;entity.closed=raw.closed;validatePolyline3D(entity.points,entity.closed);
      if(raw.dxf3DContinuousLinetype!==undefined){
        if(raw.dxf3DContinuousLinetype!==true||raw.dxfPolyline2D!==undefined){
          throw Error('Invalid DXF 3D polyline linetype generation metadata.');
        }
        entity.dxf3DContinuousLinetype=true;
      }
      if(raw.dxfPolyline2D!==undefined){
        const source=raw.dxfPolyline2D;
        if(!source||typeof source!=='object'||Array.isArray(source)||!Object.hasOwn(source,'continuousLinetype')||
           typeof source.continuousLinetype!=='boolean')throw Error('Invalid DXF 2D polyline source metadata.');
        entity.dxfPolyline2D={continuousLinetype:source.continuousLinetype};
        if(source.normal!==undefined){
          const normal=source.normal;
          if(!normal||typeof normal!=='object'||Array.isArray(normal)||
             ![normal.x,normal.y,normal.z].every(finite)||Math.abs(Math.hypot(normal.x,normal.y,normal.z)-1)>1e-12){
            throw Error('Invalid DXF 2D polyline source normal.');
          }
          entity.dxfPolyline2D.normal=point3(normal);
        }
      }
    }else if(TEXT_TYPES.has(raw.type)){
      entity.position=point(raw.position);entity.text=raw.text;entity.height=raw.height;entity.rotation=raw.rotation===undefined?0:raw.rotation;entity.style=raw.style===undefined?'Standard':raw.style;if(raw.unboundedWidth!==undefined)entity.unboundedWidth=raw.unboundedWidth;if(raw.type==='MTEXT'){entity.width=raw.width;if(raw.richText!==undefined)entity.richText=clone(raw.richText);}
      validateText(entity,annotationContext);entity.rotation%=360;
    }else if(raw.type==='LEADER'){entity.points=Array.isArray(raw.points)?raw.points.map(point):null;entity.text=raw.text;entity.style=raw.style===undefined?'Standard':raw.style;entity.height=raw.height;entity.arrowSize=raw.arrowSize;entity.arrowType=raw.arrowType===undefined?'closed-filled':raw.arrowType;validateLeader(entity,annotationContext);
    }else if(raw.type==='IMAGE'){entity.resourceId=raw.resourceId;entity.position=point(raw.position);entity.uVector=point(raw.uVector);entity.vVector=point(raw.vVector);validateImage(entity,annotationContext);
    }else if(raw.type==='DIMENSION'){
      entity.kind=raw.kind;entity.placement=point(raw.placement);entity.style=raw.style===undefined?'Standard':raw.style;entity.scale=raw.scale===undefined?1:raw.scale;
      if(['linear','aligned','angular'].includes(raw.kind)){entity.p1=point(raw.p1);entity.p2=point(raw.p2);if(raw.kind==='linear')entity.axisAngle=raw.axisAngle===undefined?0:raw.axisAngle;if(raw.kind==='angular')entity.vertex=point(raw.vertex);}
      else{entity.center=point(raw.center);entity.radius=raw.radius;}
      if(raw.obliqueAngle!==undefined)entity.obliqueAngle=raw.obliqueAngle;
      if(raw.textMidpoint!==undefined)entity.textMidpoint=point(raw.textMidpoint);
      if(raw.textOverride!==undefined)entity.textOverride=raw.textOverride;validateDimension(entity,annotationContext);if(entity.kind==='linear')entity.axisAngle%=360;
    }else if (raw.type === 'LINE') {
      entity.start = point(raw.start); entity.end = point(raw.end);
      if(samePoint(entity.start,entity.end))throw new Error('LINE endpoints must differ.');
    }
    else if (raw.type === 'CIRCLE'||raw.type==='ARC') {
      entity.center = point(raw.center); entity.radius = raw.radius; validateCircle(entity.center, entity.radius);
      if(raw.type==='ARC'){entity.startAngle=raw.startAngle;entity.sweepAngle=raw.sweepAngle;validateArc(entity);entity.startAngle%=360;}
    } else if (raw.type === 'PLINE') {
      if (typeof raw.closed !== 'boolean') throw new Error('PLINE closed flag must be boolean.');
      entity.points = Array.isArray(raw.points) ? raw.points.map(point) : null; entity.closed = raw.closed;
      validatePolyline(entity.points, entity.closed);
      if (raw.continuousLinetype !== undefined) {
        if (typeof raw.continuousLinetype !== 'boolean') throw new Error('PLINE linetype generation must be boolean.');
        entity.continuousLinetype = raw.continuousLinetype;
      }
      if (raw.dxfReversedExtrusion !== undefined) {
        if (raw.dxfReversedExtrusion !== true) throw new Error('PLINE reversed DXF extrusion must be true when present.');
        entity.dxfReversedExtrusion = true;
      }
      if(raw.bulges!==undefined){
        if(!Array.isArray(raw.bulges)||raw.bulges.length!==entity.points.length||raw.bulges.some(bulge=>!finite(bulge)))throw new Error('PLINE bulges must hold one finite number per vertex.');
        const bulges=raw.bulges.map((bulge,index)=>entity.closed||index<entity.points.length-1?bulge:0);if(bulges.some(bulge=>bulge!==0))entity.bulges=bulges;
      }
      if(raw.width!==undefined){if(!finite(raw.width)||raw.width<0)throw new Error('PLINE width must be zero or positive and finite.');if(raw.width>0)entity.width=raw.width;}
      validatePolylineExtras(entity);
    } else {
      if (!Array.isArray(raw.points) || raw.points.length !== 4) throw new Error('RECTANG requires four corners.');
      entity.points = raw.points.map(point);
      validateRectangle(entity.points);
    }
    if (raw.color != null) {
      if (!/^#[0-9a-f]{6}$/i.test(raw.color)) throw new Error('Entity color is invalid.');
      entity.color = raw.color;
    }
    const blockPolyline = blockMembers && entity.type === 'PLINE';
    const layerZeroBlockPolyline = blockPolyline && entity.layer === '0';
    if(raw.colorSource!==undefined){
      const uncoloredText=entity.type==='MTEXT'&&entity.color===undefined;
      const inheritedText=uncoloredText&&(raw.colorSource==='bylayer'||blockMembers&&raw.colorSource==='byblock');
      const inheritedBlockLine=blockMembers&&entity.type==='LINE'&&entity.color===undefined&&
        (raw.colorSource==='byblock'||entity.layer==='0'&&raw.colorSource==='bylayer');
      const inheritedBlockCurve=blockMembers&&['CIRCLE','ARC'].includes(entity.type)&&entity.color===undefined&&
        (entity.layer==='0'
          ? raw.colorSource==='bylayer'&&(raw.lineweight==null||
            DXF_LINEWEIGHTS_HUNDREDTHS.some(weight=>weight/100===raw.lineweight))
          : raw.colorSource==='byblock');
      const inheritedBlockPolyline = blockPolyline && entity.color === undefined &&
        (entity.layer === '0'
          ? layerZeroBlockPolyline && raw.colorSource === 'bylayer' &&
            (raw.lineweight == null || DXF_LINEWEIGHTS_HUNDREDTHS.some(weight => weight / 100 === raw.lineweight))
          : raw.colorSource === 'byblock');
      if(!inheritedText&&!inheritedBlockLine&&!inheritedBlockCurve&&!inheritedBlockPolyline&&(!['aci-7','true-color'].includes(raw.colorSource)||!entity.color||
        raw.colorSource==='aci-7'&&entity.color.toLowerCase()!=='#ffffff'))throw Error('Invalid entity color-source metadata.');
      entity.colorSource=raw.colorSource;
    }
    if (raw.lineweight != null) {
      if (!finite(raw.lineweight) || raw.lineweight < 0 || raw.lineweight > 10) throw new Error('Entity lineweight is invalid.');
      entity.lineweight = raw.lineweight;
    }
    const supportsBlockStrokeStyle = blockMembers && ['LINE', 'CIRCLE', 'ARC'].includes(entity.type);
    if (raw.lineweightSource !== undefined) {
      const inheritedWeight = entity.layer === '0' ? raw.lineweightSource === 'bylayer' : raw.lineweightSource === 'byblock';
      const supportsPolylineWeight = blockPolyline && (entity.layer !== '0' ||
        (layerZeroBlockPolyline && (entity.color === undefined || ['true-color', 'aci-7'].includes(entity.colorSource))));
      if (!inheritedWeight || raw.lineweight != null || (!supportsBlockStrokeStyle && !supportsPolylineWeight)) {
        throw new Error('Invalid entity lineweight-source metadata.');
      }
      entity.lineweightSource = raw.lineweightSource;
    }
    if(raw.linetype!==undefined){if(!LINETYPES.includes(raw.linetype))throw new Error('Entity linetype is invalid.');entity.linetype=raw.linetype;}
    if (raw.linetypeSource !== undefined) {
      const supportsByBlockLinetype = supportsBlockStrokeStyle || blockPolyline;
      if (raw.linetypeSource !== 'byblock' || raw.linetype !== undefined || !supportsByBlockLinetype) {
        throw new Error('Invalid entity linetype-source metadata.');
      }
      entity.linetypeSource = raw.linetypeSource;
    }
    if(raw.dxfLinetype!==undefined)entity.dxfLinetype=resolveDXFLinetypeReference(raw.dxfLinetype,entity.linetype,linetypeDefinitions);
    if(DXF_LINETYPE_SCALE_TYPES.has(raw.type)&&raw.dxfLinetypeScale!==undefined){
      const scale=raw.dxfLinetypeScale;
      if(!finite(scale)||scale<=0)throw new Error('DXF entity linetype scale must be positive and finite.');
      if(scale!==1)entity.dxfLinetypeScale=scale;
    }
    return entity;
  });
  if(entities.reduce((sum,entity)=>sum+(entity.type==='MESH'?entity.vertices.length:entity.type==='POLY3D'?entity.points.length:0),0)>MAX_MESH_VERTICES||entities.reduce((sum,entity)=>sum+(entity.type==='MESH'?entity.faces.length:0),0)>MAX_MESH_FACES)throw new Error('Drawing exceeds the 100000 3D-vertex or 200000 face resource limit.');
  validateHatchResources({entities,blocks});
  const rawViewport = input.viewport ?? { center: { x: 0, y: 0 }, scale: 10 };
  if (!finite(rawViewport.scale) || rawViewport.scale < MIN_SCALE || rawViewport.scale > MAX_SCALE) throw new Error('Viewport scale must be between 0.000001 and 1000000 pixels per unit.');
  const viewport = { center: point(rawViewport.center), scale: rawViewport.scale };
  const workspace=input.workspace===undefined?'2d':input.workspace;if(!['2d','3d'].includes(workspace))throw new Error('Workspace must be 2d or 3d.');
  const camera3d=normalizeCamera3D(input.camera3d===undefined?DEFAULT_CAMERA3D:input.camera3d);
  const ucs=normalizeUCS(input.ucs===undefined?presetUCS(settings.constructionPlane==='custom'?'XY':settings.constructionPlane):input.ucs);
  if(settings.constructionPlane==='custom'&&input.ucs===undefined)throw new Error('Custom construction plane requires a saved UCS.');
  if(settings.constructionPlane!=='custom'){const expected=presetUCS(settings.constructionPlane);for(const key of ['xAxis','yAxis','zAxis'])if(Math.hypot(ucs[key].x-expected[key].x,ucs[key].y-expected[key].y,ucs[key].z-expected[key].z)>1e-10)throw new Error('Named construction plane does not match the saved UCS basis.');}
  const activeSpace=input.activeSpace===undefined?'model':input.activeSpace,activeLayoutId=input.activeLayoutId??null,activeViewportId=input.activeViewportId??null;
  if(!['model','paper'].includes(activeSpace)||activeLayoutId!==null&&!layouts.some(layout=>layout.id===activeLayoutId)||activeLayoutId===null&&(activeSpace==='paper'||activeViewportId!==null)||activeSpace==='paper'&&activeViewportId!==null||activeViewportId!==null&&!layouts.find(layout=>layout.id===activeLayoutId)?.viewports.some(view=>view.id===activeViewportId))throw new Error('Active paper/model space or viewport reference is invalid.');
  const paperViewport=normalizePaperView(input.paperViewport===undefined?{center:{x:210,y:148.5},scale:2}:input.paperViewport);
  return { entities, layers, currentLayer, viewport,dxfMetadata,textStyles,dimStyles,imageResources,dxfLinetypes,rasterSettings,currentTextStyle,currentDimStyle,settings,blocks,workspace,camera3d,layouts,sheetSets,activeSpace,activeLayoutId,activeViewportId,paperViewport,ucs,architecture,architectureDerived };
}

const dxfLinetypeKey=style=>(style.dxfLinetype??style.linetype??'').toUpperCase();

export function projectDXFLinetypePattern(entity,layer,document,outputUnitsPerModelUnit){
  if(!DXF_LINETYPE_SCALE_TYPES.has(entity.type)||!document.dxfLinetypes?.length)return undefined;
  const entityKey=dxfLinetypeKey(entity);
  const key=entityKey&&entityKey!=='BYLAYER'?entityKey:layer?dxfLinetypeKey(layer):'';
  const definition=document.dxfLinetypes.find(item=>item.name.toUpperCase()===key);
  if(!definition)return undefined;
  const {elements}=definition;
  // Canvas and SVG dash arrays alternate a mark (including a zero-length dot) and a gap.
  if(elements.length%2||elements.some((value,index)=>index%2?value>=0:value<0))return undefined;
  const scale=(outputUnitsPerModelUnit*(document.settings.dxfGlobalLinetypeScale??1))*(entity.dxfLinetypeScale??1);
  if(!finite(scale)||scale<=0)return undefined;
  const pattern=elements.map(value=>Math.abs(value)*scale);
  if(pattern.some((length,index)=>!finite(length)||length===0&&elements[index]!==0))return undefined;
  return finite(pattern.reduce((sum,length)=>sum+length,0))?pattern:undefined;
}

function normalizeClipboard(input) {
  const raw = typeof input === 'string' ? JSON.parse(input) : input;
  if (!raw || raw.format !== 'LinecraftClipboard/1') throw new Error('Unsupported clipboard geometry format.');
  if (!Array.isArray(raw.entities) || !raw.entities.length) throw new Error('Clipboard contains no geometry.');
  const base=raw.entities.some(entity=>TYPES3D.has(entity?.type))?point3(raw.base):point(raw.base);
  if (raw.entities.length > 100000) throw new Error('Clipboard entity count exceeds 100000.');
  const layerNames = [...new Set(raw.entities.map(entity => entity?.layer ?? '0'))];
  const layers = raw.layers == null ? layerNames.map(name => normalizeLayer({ name })) : raw.layers;
  const normalized = normalizeDocument({ layers,textStyles:raw.textStyles,dimStyles:raw.dimStyles,imageResources:raw.imageResources,dxfLinetypes:raw.dxfLinetypes,blocks:raw.blocks, entities: raw.entities.map((entity, index) => ({ ...entity, id: `clipboard${index}` })) });
  normalized.blocks.forEach(block=>block.entities.forEach(entity=>{if(entity.layer!=='0')layerNames.push(entity.layer);}));
  return { format: 'LinecraftClipboard/1', base, entities: normalized.entities.map(({ id, ...entity }) => entity), layers: normalized.layers.filter(layer=>layerNames.includes(layer.name)),textStyles:normalized.textStyles,dimStyles:normalized.dimStyles,blocks:normalized.blocks,...(normalized.dxfLinetypes.length?{dxfLinetypes:normalized.dxfLinetypes}:{}),...(normalized.imageResources.length?{imageResources:normalized.imageResources}:{}) };
}

function escapeDXFText(text){
  // Adjacent Unicode-escaped percent signs can become a control prefix in
  // receiving TEXT. Encode runs with the native literal-percent control.
  return text.replace(/%+|[\\^]/g,token=>token.length>1?'%%%'.repeat(token.length):`\\U+${token.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0')}`);
}
function escapeDXFMText(text){
  // Empty formatting groups keep literal control-token characters separated
  // through native DXF decoding and MTEXT's subsequent formatting pass.
  return Array.from(text.replace(/\r\n?/g,'\n'),character=>{
    if(character==='\\')return '\\\\{}';
    if(character==='%')return '%{}';
    if(character==='{')return '\\{';if(character==='}')return '\\}';
    if(character==='^')return '\\U+005E';
    if(character==='\n')return '\\P';if(character==='\t')return '    ';
    return character;
  }).join('');
}
function assertExportableSingleLineText(text,kind){
  const token=text.match(/%%(?:[dpcuok%]|\d{3})|\\U\+[0-9a-f]{4}/i)?.[0];
  if(token)throw new Error(`DXF export cannot preserve the literal ${kind} control sequence "${token}". ${kind==='TEXT'?'Use MTEXT for this text.':'Edit the dimension label to avoid this sequence.'} The drawing is unchanged.`);
}

/** Original DXF serializer using the published R2013 database record schema. */
function writeDXF(document) {
  // The existing DXF path has no independent geometric tick-width representation.
  if(document.dimStyles.some(style=>style.tickWidth!==undefined))document={...document,dimStyles:document.dimStyles.map(({tickWidth,...style})=>style)};
  const unitFormat=dxfUnitFormat(document.settings);
  // Reject before serialization or a native file chooser can adopt a path.
  // Source/JSON annotation content is broader than plain native TEXT exchange.
  for(const entity of [...document.entities,...document.blocks.flatMap(block=>block.entities)]){
    if(entity.type==='TEXT')assertExportableSingleLineText(entity.text,'TEXT');
    if(entity.type==='DIMENSION')assertExportableSingleLineText(formatDimension(entity,document).label,'dimension label');
  }
  const rows = [], pair = (code, value) => rows.push(String(code), String(value));
  const exportLayers=document.layers.map(layer=>({...layer}));
  let clippingNoPlotLayer=null;
  const viewports=document.layouts.flatMap(layout=>layout.viewports);
  if(viewports.some(view=>view.boundary&&!view.plotBorder&&document.layers.find(layer=>layer.name===view.layer)?.plot!==false)){
    const prefix='LinecraftViewportClipNoPlot';
    const template={...document.layers[0],visible:true,modelVisible:true,paperVisible:true,locked:false,plot:false};
    const styleOf=({name,color,colorSource,...properties})=>({
      ...properties,color:color.toLowerCase(),colorSource:colorSource??'true-color',
    });
    const expectedStyle=styleOf(template);
    // The imported clip helper can leave its layer behind after becoming a viewport boundary.
    // Keep any layer already used by ordinary drawing content or viewport properties independent.
    const referenced=new Set([document.currentLayer,
      ...document.entities.map(entity=>entity.layer),
      ...document.blocks.flatMap(block=>block.entities.map(entity=>entity.layer)),
      ...viewports.flatMap(view=>[view.layer,...view.frozenLayers])]);
    const occupied=new Map();
    for(const layer of exportLayers){
      const key=layer.name.toUpperCase();
      occupied.set(key,occupied.has(key)?null:layer);
    }
    const existing=exportLayers.find(layer=>
      /^LinecraftViewportClipNoPlot[1-9]\d*$/.test(layer.name)&&!referenced.has(layer.name)&&
      occupied.get(layer.name.toUpperCase())===layer&&sameScriptData(styleOf(layer),expectedStyle));
    if(existing)clippingNoPlotLayer=existing.name;
    else{
      let number=1;
      do{clippingNoPlotLayer=`${prefix}${number++}`;}while(occupied.has(clippingNoPlotLayer.toUpperCase()));
      exportLayers.push({...template,name:clippingNoPlotLayer});
    }
  }
  let next = 1;
  const allocate = () => (next++).toString(16).toUpperCase();
  const tableNames = ['VPORT', 'LTYPE', 'LAYER', 'STYLE', 'VIEW', 'UCS', 'APPID', 'DIMSTYLE', 'BLOCK_RECORD'];
  const tableIds = Object.fromEntries(tableNames.map(name => [name, allocate()]));
  const activeView=allocate();
  const definitions=new Map(document.dxfLinetypes.map(definition=>[definition.name.toUpperCase(),definition]));
  const builtinNames=[...document.layers.map(layer=>layer.linetype),...document.entities.map(entity=>entity.linetype),
    ...document.layouts.flatMap(layout=>layout.viewports.map(view=>view.linetype)),
    ...document.blocks.flatMap(block=>block.entities.map(entity=>entity.linetype))].filter(type=>type&&type!=='continuous').map(type=>type.toUpperCase());
  const lineTypes=[...new Set(['BYBLOCK','BYLAYER','CONTINUOUS',...builtinNames,...definitions.keys()])].map(key=>{
    const definition=definitions.get(key);
    return {name:definition?.name??key,id:allocate(),definition};
  });
  const exportLinetype=style=>style.dxfLinetype??definitions.get(style.linetype?.toUpperCase())?.name??style.linetype?.toUpperCase();
  const layerIds = new Map(exportLayers.map(layer => [layer.name, allocate()]));
  const textStyleIds=new Map(document.textStyles.map(style=>[style.name,allocate()]));
  const appId=allocate(),exportDimStyles=document.dimStyles.map(style=>({...style})),dimensionPictures=[];
  const allDimensionSources=[...document.entities.map((entity,index)=>({entity,key:`model:${index}`,index})),...document.blocks.flatMap(block=>block.entities.map((entity,index)=>({entity,key:`block:${block.name}:${index}`,index:index+document.entities.length})))];
  allDimensionSources.forEach(({entity,index,key})=>{
    if(entity.type!=='DIMENSION')return;
    let styleName=entity.style;
    if(entity.scale!==1){
      let number=index+1;do{styleName=`LinecraftDimensionScale${number++}`;}while(exportDimStyles.some(style=>style.name===styleName));
      const source=document.dimStyles.find(style=>style.name===entity.style);exportDimStyles.push({...source,name:styleName,scale:source.scale*entity.scale});
    }
    if(entity.layoutId){const source=exportDimStyles.find(style=>style.name===styleName);let number=index+1;do{styleName=`LinecraftPaperDimension${number++}`;}while(exportDimStyles.some(style=>style.name===styleName));exportDimStyles.push({...source,name:styleName,paper:true});}
    const geometry=annotationPrimitives(entity,document),picture={entity,index,key,name:`*D${dimensionPictures.length+1}`,styleName,record:allocate(),begin:allocate(),end:allocate(),geometry,parts:[]};
    geometry.segments.forEach(([start,end])=>picture.parts.push({type:'LINE',id:allocate(),start,end}));
    geometry.arrows.forEach(points=>picture.parts.push({type:'SOLID',id:allocate(),points}));
    geometry.texts.forEach(text=>picture.parts.push({type:'TEXT',id:allocate(),...text,style:document.dimStyles.find(style=>style.name===entity.style).textStyle}));
    dimensionPictures.push(picture);
  });
  const leaderInfo=new Map();for(const{entity,key}of allDimensionSources)if(entity.type==='LEADER'){let n=leaderInfo.size+1,name;do{name=`LinecraftLeader${n++}`;}while(exportDimStyles.some(s=>s.name===name));exportDimStyles.push({...DEFAULT_DIM_STYLE,name,textStyle:entity.style,textHeight:entity.height,arrowSize:entity.arrowSize,arrowType:entity.arrowType});leaderInfo.set(key,{annotation:allocate(),styleName:name});}
  const dimStyleIds=new Map(exportDimStyles.map(style=>[style.name,allocate()]));
  const userBlocks=document.blocks.map(block=>({...block,record:allocate(),begin:allocate(),end:allocate(),handles:block.entities.map(()=>allocate())}));
  const modelRecord = allocate(), paperRecord = allocate();
  const modelBegin = allocate(), modelEnd = allocate(), paperBegin = allocate(), paperEnd = allocate();
  const rootDictionary = allocate(), groupDictionary = allocate(), layoutDictionary = allocate(), plotDictionary = allocate();
  const plotStyleDictionary = allocate(), normalPlotStyle = allocate();
  const modelLayout = allocate(), paperLayout = allocate();
  const activeLayoutIndex=document.layouts.findIndex(layout=>layout.id===document.activeLayoutId);
  const activeLayout=document.layouts[activeLayoutIndex];
  const selectedModelViewportIndex=document.activeSpace==='model'
    ?(activeLayout?.viewports.findIndex(view=>view.id===document.activeViewportId)??-1):-1;
  const selectedPaperIndex=document.activeSpace==='paper'||selectedModelViewportIndex>=0?activeLayoutIndex:-1;
  const exportPaperIndex=Math.max(0,selectedPaperIndex);
  // Keep tab order while assigning the active paper block to the selected sheet.
  const sheets=document.layouts.length?document.layouts.map((layout,index)=>{
    const active=index===exportPaperIndex;
    const inactiveIndex=index<exportPaperIndex?index:index-1;
    return {...layout,record:active?paperRecord:allocate(),begin:active?paperBegin:allocate(),
      end:active?paperEnd:allocate(),layoutHandle:active?paperLayout:allocate(),
      blockName:active?'*Paper_Space':`*Paper_Space${inactiveIndex}`,overallViewport:allocate(),
      viewportHandles:layout.viewports.map(()=>allocate()),
      viewportClips:layout.viewports.map(view=>view.boundary?allocate():null)};
  }):[{id:null,name:'Layout1',paper:{widthMm:420,heightMm:297},viewports:[],record:paperRecord,begin:paperBegin,end:paperEnd,layoutHandle:paperLayout,blockName:'*Paper_Space'}];
  const exportPaperSheet=sheets[exportPaperIndex];
  const entityIds = document.entities.map(() => allocate());
  const rasterVariables=document.rasterSettings?allocate():null,imageDictionary=document.imageResources.length?allocate():null,imageDefs=new Map(document.imageResources.map(resource=>[resource.id,{resource,handle:allocate(),reactors:[]}])),imageInstances=new Map();
  for(const{entity,key,index}of allDimensionSources)if(entity.type==='IMAGE'){const def=imageDefs.get(entity.resourceId),handle=key.startsWith('model:')?entityIds[index]:userBlocks.find(b=>key.startsWith(`block:${b.name}:`))?.handles[Number(key.split(':').at(-1))],reactor=allocate();def.reactors.push(reactor);imageInstances.set(key,{reactor,handle});}
  const threeDHandles=document.entities.map((entity,index)=>entity.type==='MESH'?entity.faces.map((_,faceIndex)=>faceIndex===0?entityIds[index]:allocate()):entity.type==='POLY3D'?{vertices:entity.points.map(()=>allocate()),end:allocate()}:null);
  const box = bounds3D(document.entities.filter(entity=>!entity.layoutId),document) ?? { minX: 0, minY: 0,minZ:0, maxX: 1, maxY: 1,maxZ:0 };
  const middle = { x: midpoint(box.minX, box.maxX), y: midpoint(box.minY, box.maxY) };
  const point3 = (code, p) => { pair(code, p.x); pair(code + 10, p.y); pair(code + 20, p.z ?? 0); };
  const beginSection = name => { pair(0, 'SECTION'); pair(2, name); };
  const endSection = () => pair(0, 'ENDSEC');
  const beginTable = (name, count) => { pair(0, 'TABLE'); pair(2, name); pair(5, tableIds[name]); pair(330, '0'); pair(100, 'AcDbSymbolTable'); pair(70, count); };
  const symbol = (type, id, table, subclass, name) => {
    pair(0, type); pair(5, id); pair(330, tableIds[table]); pair(100, 'AcDbSymbolTableRecord'); pair(100, subclass); pair(2, name);
  };
  const lineweight = value => {
    const hundredths = value * 100;
    return DXF_LINEWEIGHTS_HUNDREDTHS.reduce((best, candidate) => Math.abs(candidate - hundredths) < Math.abs(best - hundredths) ? candidate : best);
  };
  const fontFiles={'Arial':'Arial.ttf','Segoe UI':'segoeui.ttf','Consolas':'consola.ttf','Times New Roman':'times.ttf','Technic':'technic_.ttf','ARCHITXT':'ARCHITXT.TTF'};
  const entityHeader=(type,handle,entity,owner=modelRecord)=>{
    const byBlockWeight = entity.lineweightSource === 'byblock' ||
      (owner !== modelRecord && entity.layer === '0' && entity.lineweightSource !== 'bylayer');
    pair(0,type);pair(5,handle);pair(330,owner);pair(100,'AcDbEntity');pair(8,entity.layer);if(owner===modelRecord)pair(410,'Model');
    pair(370, entity.lineweight == null ? (byBlockWeight ? -2 : -1) : lineweight(entity.lineweight));
    if(entity.colorSource==='aci-7')pair(62,7);else if(entity.color)pair(420,Number.parseInt(entity.color.slice(1),16));
    const sheet=sheets.find(sheet=>sheet.record===owner);if(sheet){pair(67,1);pair(410,sheet.name);if(document.layers.find(layer=>layer.name===entity.layer)?.paperVisible===false)pair(60,1);}
    if (entity.linetypeSource === 'byblock') pair(6, 'BYBLOCK');
    else { const linetype=exportLinetype(entity); if(linetype)pair(6,linetype); }
    if(DXF_LINETYPE_SCALE_TYPES.has(entity.type)&&entity.dxfLinetypeScale!==undefined)pair(48,entity.dxfLinetypeScale);
    if(entity.colorSource==='byblock')pair(62,0);
    else if(userBlocks.some(block=>block.record===owner)&&entity.layer==='0'&&!entity.color)pair(62,entity.colorSource==='bylayer'?256:0);
  };
  const textRecord=(entity)=>{
    pair(100,'AcDbText');point3(10,entity.position);pair(40,entity.height);pair(1,escapeDXFText(entity.text));pair(50,positiveAngle(entity.rotation));pair(41,1);pair(7,entity.style);pair(71,0);pair(72,entity.align==='center'?1:0);
    if(entity.align==='center')point3(11,entity.position);pair(100,'AcDbText');pair(73,0);
  };

  beginSection('HEADER');
  pair(9, '$ACADVER'); pair(1, 'AC1027'); pair(9, '$DWGCODEPAGE'); pair(3, 'ANSI_1252');
  pair(9, '$HANDSEED'); pair(5, next.toString(16).toUpperCase());
  if (document.currentLayer !== '0') {
    pair(9, '$CLAYER'); pair(8, document.currentLayer);
  }
  pair(9, '$INSBASE'); point3(10, { x: 0, y: 0 });
  pair(9, '$EXTMIN'); point3(10, { x: box.minX, y: box.minY,z:box.minZ }); pair(9, '$EXTMAX'); point3(10, { x: box.maxX, y: box.maxY,z:box.maxZ });
  pair(9, '$TILEMODE'); pair(70, selectedPaperIndex>=0?0:1); pair(9, '$INSUNITS'); pair(70,({unitless:0,in:1,ft:2,mm:4,cm:5,m:6})[document.settings.units]);pair(9,'$LUNITS');pair(70,unitFormat.lunits);pair(9,'$LUPREC');pair(70,unitFormat.luprec);pair(9,'$TEXTSTYLE');pair(7,document.currentTextStyle);pair(9,'$DIMSTYLE');pair(2,document.currentDimStyle);if(document.settings.angularFormat!=='decimal-degrees'||document.settings.angularPrecision!==4){pair(9,'$AUNITS');pair(70,unitFormat.aunits);pair(9,'$AUPREC');pair(70,unitFormat.auprec);}
  const currentTextStyle=document.textStyles.find(style=>style.name===document.currentTextStyle);
  const textSize=currentTextStyle.dxfFixedHeight?document.settings.textSize:currentTextStyle.defaultHeight;
  const explicitTextSize=document.settings.textSize!==undefined||textSize!==DEFAULT_TEXT_STYLE.defaultHeight||['in','ft'].includes(document.settings.units);
  if(textSize!==undefined&&explicitTextSize){pair(9,'$TEXTSIZE');pair(40,textSize);}
  // Published HEADER coordinates are WCS. Keep the historic World/zero export
  // byte sequence while preserving an explicitly positioned/oriented UCS.
  const worldUCS=presetUCS();
  if(['origin','xAxis','yAxis'].some(key=>['x','y','z'].some(axis=>document.ucs[key][axis]!==worldUCS[key][axis]))){
    for(const [name,key]of [['$UCSORG','origin'],['$UCSXDIR','xAxis'],['$UCSYDIR','yAxis']]){pair(9,name);point3(10,document.ucs[key]);}
  }
  if(document.settings.constructionElevation!==0){pair(9,'$ELEVATION');pair(40,document.settings.constructionElevation);}
  if(document.settings.dxfGlobalLinetypeScale!==undefined){pair(9,'$LTSCALE');pair(40,document.settings.dxfGlobalLinetypeScale);}
  if(document.settings.dxfPaperLinetypeScale!==undefined){pair(9,'$PSLTSCALE');pair(70,document.settings.dxfPaperLinetypeScale);}
  pair(9, '$PSTYLEMODE'); pair(290, 1); endSection();
  beginSection('CLASSES');
  for (const [name, subclass, instances] of [['ACDBDICTIONARYWDFLT', 'AcDbDictionaryWithDefault', 1], ['ACDBPLACEHOLDER', 'AcDbPlaceHolder', 1], ['LAYOUT', 'AcDbLayout', 1+sheets.length]]) {
    pair(0, 'CLASS'); pair(1, name); pair(2, subclass); pair(3, 'ObjectDBX Classes'); pair(90, 0); pair(91, instances); pair(280, 0); pair(281, 0);
  }
  endSection();
  beginSection('TABLES');
  beginTable('VPORT', 1); symbol('VPORT', activeView, 'VPORT', 'AcDbViewportTableRecord', '*ACTIVE'); pair(70, 0);
  pair(10, 0); pair(20, 0); pair(11, 1); pair(21, 1); pair(12, middle.x); pair(22, middle.y);
  pair(13, 0); pair(23, 0); pair(14, 10); pair(24, 10); pair(15, 10); pair(25, 10);
  point3(16, { x: 0, y: 0, z: 1 }); point3(17, { x: 0, y: 0 });
  const viewHeight = Math.max(box.maxY - box.minY, box.maxX / 1.6 - box.minX / 1.6, 1);
  pair(40, finite(viewHeight) && viewHeight <= Number.MAX_VALUE / 1.2 ? viewHeight * 1.2 : Number.MAX_VALUE); pair(41, 1.6);
  pair(42, 50); pair(43, 0); pair(44, 0); pair(50, 0); pair(51, 0); pair(71, 0); pair(72, 1000); pair(73, 1); pair(74, 3); pair(75, 0); pair(76, 0); pair(77, 0); pair(78, 0); pair(0, 'ENDTAB');
  beginTable('LTYPE', lineTypes.length);
  for (const type of lineTypes) {
    const pattern=type.definition?.elements??DXF_STOCK_LINETYPE_PATTERNS[type.name]??[];
    const length=type.definition?.length??pattern.reduce((sum,value)=>sum+Math.abs(value),0);
    const description=type.definition?.description??(type.name==='CONTINUOUS'?'Solid line':'');
    symbol('LTYPE',type.id,'LTYPE','AcDbLinetypeTableRecord',type.name);
    pair(70,0);pair(3,description);pair(72,65);pair(73,pattern.length);pair(40,length);
    for(const element of pattern){pair(49,element);pair(74,0);}
  }
  pair(0, 'ENDTAB');
  beginTable('LAYER', exportLayers.length);
  for (const layer of exportLayers) {
    symbol('LAYER', layerIds.get(layer.name), 'LAYER', 'AcDbLayerTableRecord', layer.name); pair(70, layer.locked ? 4 : 0);
    const index=layer.dxfColorIndex??7;
    pair(62, layer.visible ? index : -index); pair(6,exportLinetype(layer)??'CONTINUOUS');
    if(layer.dxfColorIndex===undefined&&layer.colorSource!=='aci-7')pair(420, Number.parseInt(layer.color.slice(1), 16));
    pair(290, layer.plot===false?0:1); pair(370, lineweight(layer.lineweight)); pair(390, normalPlotStyle); pair(347, '0');
  }
  pair(0, 'ENDTAB');
  beginTable('STYLE', document.textStyles.length);
  for(const style of document.textStyles){
    symbol('STYLE',textStyleIds.get(style.name),'STYLE','AcDbTextStyleTableRecord',style.name);
    pair(70,0);pair(40,style.dxfFixedHeight?style.defaultHeight:0);pair(41,style.widthFactor);
    // Some receivers restore the active variable style's next-text height from group 42 on DXF open.
    const priorHeight=style===currentTextStyle&&!style.dxfFixedHeight?style.defaultHeight:style.dxfLastHeight??style.defaultHeight;
    pair(50,0);pair(71,0);pair(42,priorHeight);pair(3,fontFiles[style.fontFamily]);pair(4,'');
  }
  pair(0,'ENDTAB');
  for (const name of ['VIEW', 'UCS']) { beginTable(name, 0); pair(0, 'ENDTAB'); }
  beginTable('APPID', 1); symbol('APPID', appId, 'APPID', 'AcDbRegAppTableRecord', 'ACAD'); pair(70, 0); pair(0, 'ENDTAB');
  beginTable('DIMSTYLE', exportDimStyles.length); pair(100, 'AcDbDimStyleTable'); pair(71, 0);
  for(const style of exportDimStyles){
    const format=style.paper?dxfUnitFormat({...document.settings,units:'mm',linearFormat:'decimal'}):unitFormat;
    pair(0,'DIMSTYLE');pair(105,dimStyleIds.get(style.name));pair(330,tableIds.DIMSTYLE);pair(100,'AcDbSymbolTableRecord');pair(100,'AcDbDimStyleTableRecord');pair(2,style.name);pair(70,0);pair(3,`${escapeDXFMText(style.prefix)}<>${escapeDXFMText(style.suffix)}`);
    pair(40,style.scale);pair(41,style.arrowSize);pair(42,style.extensionOffset);pair(44,style.extensionOvershoot);if(style.arrowType==='architectural-tick')pair(142,style.arrowSize);pair(140,style.textHeight);pair(147,style.gap);pair(144,format.dimlfac);pair(271,!style.paper&&document.settings.linearFormat==='architectural'?(style.fractionPrecision??document.settings.fractionPrecision):style.precision);pair(277,format.dimlunit);pair(278,46);pair(73,0);pair(74,0);pair(77,1);pair(340,textStyleIds.get(style.textStyle));pair(371,-1);pair(372,-1);if(!style.paper&&document.settings.linearFormat!=='decimal'){pair(276,2);pair(78,0);}if(document.settings.angularFormat!=='decimal-degrees'||style.angularPrecision!==undefined){const p=style.angularPrecision??style.precision;pair(275,format.dimaunit);pair(179,document.settings.angularFormat==='dms'?Math.min(8,p+4):p);pair(79,0);}
    if(style.textMovement!==undefined)pair(279,style.textMovement);
  }
  pair(0,'ENDTAB');
  beginTable('BLOCK_RECORD', 1+sheets.length+dimensionPictures.length+userBlocks.length);
  for (const [name, id, layout] of [['*Model_Space', modelRecord, modelLayout], ...sheets.map(sheet=>[sheet.blockName,sheet.record,sheet.layoutHandle])]) {
    symbol('BLOCK_RECORD', id, 'BLOCK_RECORD', 'AcDbBlockTableRecord', name); pair(340, layout); pair(70, 0); pair(280, 1); pair(281, 0);
  }
  for(const picture of dimensionPictures){symbol('BLOCK_RECORD',picture.record,'BLOCK_RECORD','AcDbBlockTableRecord',picture.name);pair(70,0);pair(280,1);pair(281,0);}
  for(const block of userBlocks){symbol('BLOCK_RECORD',block.record,'BLOCK_RECORD','AcDbBlockTableRecord',block.name);pair(70,0);pair(280,1);pair(281,0);}
  pair(0, 'ENDTAB'); endSection();
  beginSection('BLOCKS');
  for (const [name, owner, begin, end] of [['*Model_Space', modelRecord, modelBegin, modelEnd], ...sheets.map(sheet=>[sheet.blockName,sheet.record,sheet.begin,sheet.end])]) {
    pair(0, 'BLOCK'); pair(5, begin); pair(330, owner); pair(100, 'AcDbEntity'); pair(8, '0'); pair(100, 'AcDbBlockBegin'); pair(2, name); pair(70, 0); point3(10, { x: 0, y: 0 }); pair(3, name); pair(1, '');
    const sheet=sheets.find(sheet=>sheet.record===owner);if(sheet?.id&&sheet!==exportPaperSheet){document.entities.forEach((entity,index)=>{if(entity.layoutId===sheet.id)writeEntity(entity,index,sheet.record);});sheetViewports(sheet);}
    pair(0, 'ENDBLK'); pair(5, end); pair(330, owner); pair(100, 'AcDbEntity'); pair(8, '0'); pair(100, 'AcDbBlockEnd');
  }
  for(const picture of dimensionPictures){
    pair(0,'BLOCK');pair(5,picture.begin);pair(330,picture.record);pair(100,'AcDbEntity');pair(8,'0');pair(100,'AcDbBlockBegin');pair(2,picture.name);pair(70,1);point3(10,{x:0,y:0});pair(3,picture.name);pair(1,'');
    for(const part of picture.parts){
      pair(0,part.type);pair(5,part.id);pair(330,picture.record);pair(100,'AcDbEntity');pair(8,'0');pair(62,0);pair(370,-2);
      if(part.type==='LINE'){pair(100,'AcDbLine');point3(10,part.start);point3(11,part.end);}
      else if(part.type==='SOLID'){pair(100,'AcDbTrace');point3(10,part.points[0]);point3(11,part.points[1]);point3(12,part.points[2]);point3(13,part.points[2]);}
      else textRecord(part);
    }
    pair(0,'ENDBLK');pair(5,picture.end);pair(330,picture.record);pair(100,'AcDbEntity');pair(8,'0');pair(100,'AcDbBlockEnd');
  }
  function writeLightweightPolyline(points,closed,continuousLinetype,elevation=0,normal,bulges,width){
    const closure=closed?1:0;
    const generation=continuousLinetype===true?128:0;
    pair(100,'AcDbPolyline');pair(90,points.length);pair(70,closure|generation);
    if(width)pair(43,width);
    if(elevation!==0)pair(38,elevation);
    points.forEach((p,index)=>{pair(10,p.x);pair(20,p.y);if(bulges?.[index])pair(42,bulges[index]);});
    if(normal)point3(210,normal);
  }
  function writeEntity(entity,index,owner=modelRecord,key=`model:${index}`,handle=entityIds[index],resources=threeDHandles[index]){
    if(SPATIAL_CURVES.has(entity.type)){const ocs=spatialCurveOCS(entity);entityHeader(entity.type==='CIRCLE3D'?'CIRCLE':'ARC',handle,entity,owner);pair(100,'AcDbCircle');point3(10,ocs.center);pair(40,entity.radius);point3(210,ocs.normal);if(entity.type==='ARC3D'){pair(100,'AcDbArc');pair(50,positiveAngle(ocs.angleOffset+entity.startAngle+(entity.sweepAngle<0?entity.sweepAngle:0)));pair(51,positiveAngle(ocs.angleOffset+entity.startAngle+(entity.sweepAngle>0?entity.sweepAngle:0)));}return;}
    if(entity.type==='MESH'){
      entity.faces.forEach((face,faceIndex)=>{entityHeader('3DFACE',resources[faceIndex],entity,owner);pair(100,'AcDbFace');for(let corner=0;corner<4;corner++)point3(10+corner,entity.vertices[face[Math.min(corner,face.length-1)]]);pair(70,0);});return;
    }
    if(entity.type==='POLY3D'){
      const source=entity.dxfPolyline2D;
      if(source){
        const elevation=source.normal?undefined:horizontalPolylineElevation(entity.points);
        const plane=source.normal?polylineInObjectPlane(entity.points,source.normal,entity.closed):
          elevation===undefined?undefined:{points:entity.points,elevation};
        if(plane){
          entityHeader('LWPOLYLINE',handle,entity,owner);
          writeLightweightPolyline(plane.points,entity.closed,source.continuousLinetype,plane.elevation,plane.normal);
          return;
        }
      }
      const flags=8|(entity.closed?1:0)|(entity.dxf3DContinuousLinetype?128:0);
      entityHeader('POLYLINE',handle,entity,owner);pair(100,'AcDb3dPolyline');pair(66,1);point3(10,{x:0,y:0,z:0});pair(70,flags);
      entity.points.forEach((p,vertexIndex)=>{entityHeader('VERTEX',resources.vertices[vertexIndex],entity,handle);pair(100,'AcDbVertex');pair(100,'AcDb3dPolylineVertex');point3(10,p);pair(70,32);});
      entityHeader('SEQEND',resources.end,entity,handle);return;
    }
    entityHeader(['RECTANG','PLINE'].includes(entity.type)?'LWPOLYLINE':entity.type,handle,entity,owner);
    if(entity.type==='ELLIPSE'){
      pair(100,'AcDbEllipse');point3(10,entity.center);point3(11,entity.major);point3(210,{x:0,y:0,z:1});pair(40,entity.ratio);
      const start=entity.startParam??0,remaining=2*Math.PI-start,sweep=entity.sweepParam;
      const end=sweep===undefined?2*Math.PI:sweep<remaining?start+sweep:sweep-remaining;
      pair(41,start);pair(42,end);
    }
    else if(entity.type==='SPLINE'){pair(100,'AcDbSpline');point3(210,{x:0,y:0,z:1});pair(70,8);pair(71,3);pair(72,entity.knots.length);pair(73,entity.controlPoints.length);pair(74,0);pair(42,1e-7);pair(43,1e-7);pair(44,1e-10);entity.knots.forEach(k=>pair(40,k));entity.controlPoints.forEach(p=>point3(10,p));}
    else if(entity.type==='HATCH'){
      const boundary=entity.boundary,ansi31=entity.ansi31Pitch!==undefined;pair(100,'AcDbHatch');point3(10,{x:0,y:0,z:0});point3(210,{x:0,y:0,z:1});pair(2,entity.pattern==='solid'?'SOLID':ansi31?'ANSI31':'LINECRAFT_PARALLEL');pair(70,entity.pattern==='solid'?1:0);pair(71,0);pair(91,1);
      if(['RECTANG','PLINE'].includes(boundary.type)){pair(92,3);pair(72,0);pair(73,1);pair(93,boundary.points.length);boundary.points.forEach(p=>{pair(10,p.x);pair(20,p.y);});}
      else{pair(92,1);pair(93,1);pair(72,boundary.type==='CIRCLE'?2:3);pair(10,boundary.center.x);pair(20,boundary.center.y);if(boundary.type==='CIRCLE')pair(40,boundary.radius);else{pair(11,boundary.major.x);pair(21,boundary.major.y);pair(40,boundary.ratio);}pair(50,0);pair(51,360);pair(73,1);}
      pair(97,0);pair(75,0);pair(76,entity.pattern==='solid'||ansi31?1:0);
      if(entity.pattern==='parallel'){const[c,s]=angleBasis(entity.angle);pair(52,ansi31?positiveAngle(entity.angle-45):0);pair(41,ansi31?entity.spacing/entity.ansi31Pitch:1);pair(77,0);pair(78,1);pair(53,entity.angle);pair(43,entity.origin.x);pair(44,entity.origin.y);pair(45,-s*entity.spacing);pair(46,c*entity.spacing);pair(79,0);}pair(98,0);
    }
    else if(entity.type==='INSERT'){pair(100,'AcDbBlockReference');pair(2,entity.blockName);point3(10,entity.position);pair(41,entity.scale);pair(42,entity.scale);pair(43,entity.scale);pair(50,positiveAngle(entity.rotation));point3(210,{x:0,y:0,z:1});}
    else if(entity.type==='TEXT')textRecord(entity);
    else if(entity.type==='MTEXT'){
      pair(100,'AcDbMText');point3(10,entity.position);pair(40,entity.height);pair(41,entity.unboundedWidth?0:entity.width);pair(71,entity.richText?.attachment??1);pair(72,1);pair(7,entity.style);const[c,s]=angleBasis(entity.rotation);point3(11,{x:c,y:s});pair(73,entity.richText?.lineSpacingStyle??2);pair(44,entity.richText?.lineSpacingFactor??1);
      const characters=Array.from(entity.richText?.source??escapeDXFMText(entity.text));while(characters.length>=250)pair(3,characters.splice(0,250).join(''));pair(1,characters.join(''));
    }else if(entity.type==='LEADER'){
      const info=leaderInfo.get(key);pair(100,'AcDbLeader');pair(3,info.styleName);pair(71,1);pair(72,0);pair(73,0);pair(74,0);pair(75,0);pair(40,entity.height);pair(41,textWidth(entity.text,entity.height,document.textStyles.find(s=>s.name===entity.style)));pair(76,entity.points.length);entity.points.forEach(p=>point3(10,p));pair(77,256);pair(340,info.annotation);point3(210,{x:0,y:0,z:1});point3(211,{x:1,y:0,z:0});point3(212,{x:0,y:0,z:0});point3(213,{x:0,y:0,z:0});
      writeEntity({...entity,type:'MTEXT',position:entity.points.at(-1),width:Math.max(entity.height,textWidth(entity.text,entity.height,document.textStyles.find(s=>s.name===entity.style))),rotation:0},-1,owner,`${key}:annotation`,info.annotation,null);
    }else if(entity.type==='IMAGE'){
      const resource=imageDefs.get(entity.resourceId),instance=imageInstances.get(key);pair(100,'AcDbRasterImage');pair(90,0);point3(10,entity.position);point3(11,{x:entity.uVector.x/resource.resource.width,y:entity.uVector.y/resource.resource.width});point3(12,{x:entity.vVector.x/resource.resource.height,y:entity.vVector.y/resource.resource.height});pair(13,resource.resource.width);pair(23,resource.resource.height);pair(340,resource.handle);pair(70,3);pair(280,0);pair(281,50);pair(282,50);pair(283,0);pair(360,instance.reactor);pair(71,1);pair(91,2);pair(14,-.5);pair(24,-.5);pair(14,resource.resource.width-.5);pair(24,resource.resource.height-.5);pair(290,1);
    }else if(entity.type==='DIMENSION'){
      const picture=dimensionPictures.find(item=>item.key===key),geometry=picture.geometry,radial=['radius','diameter'].includes(entity.kind);
      const dimStyle=document.dimStyles.find(style=>style.name===entity.style),angularLiteral=entity.kind==='angular'&&(['decimal-minutes','decimal-seconds'].includes(document.settings.angularFormat)||document.settings.angularFormat==='dms'&&(dimStyle.angularPrecision??dimStyle.precision)>4);
      pair(100,'AcDbDimension');pair(280,0);pair(2,picture.name);point3(10,radial?entity.kind==='radius'?entity.center:geometry.dimensionLine[0]:entity.placement);point3(11,geometry.textMidpoint??geometry.texts[0].position);pair(70,32+(radial||entity.textMidpoint?128:0)+({linear:0,aligned:1,diameter:3,radius:4,angular:5})[entity.kind]);pair(71,5);if(entity.kind!=='angular')pair(42,geometry.measurement);pair(1,escapeDXFMText(angularLiteral?geometry.label:entity.textOverride??''));pair(3,picture.styleName);
      // AutoCAD LT reads group 52 in the common dimension subclass.
      if(entity.obliqueAngle!==undefined)pair(52,entity.obliqueAngle);
      if(radial){pair(100,entity.kind==='radius'?'AcDbRadialDimension':'AcDbDiametricDimension');point3(15,geometry.dimensionLine[1]);pair(40,Math.hypot(entity.placement.x-geometry.dimensionLine[1].x,entity.placement.y-geometry.dimensionLine[1].y));}
      else if(entity.kind==='angular'){pair(100,'AcDb3PointAngularDimension');point3(13,entity.p1);point3(14,entity.p2);point3(15,entity.vertex);}
      else{pair(100,'AcDbAlignedDimension');point3(13,entity.p1);point3(14,entity.p2);if(entity.kind==='linear'){pair(50,positiveAngle(entity.axisAngle));pair(100,'AcDbRotatedDimension');}}
    }
    else if (entity.type === 'LINE') { pair(100, 'AcDbLine'); point3(10, entity.start); point3(11, entity.end); }
    else if (entity.type === 'CIRCLE'||entity.type==='ARC') {
      pair(100, 'AcDbCircle'); point3(10, entity.center); pair(40, entity.radius);
      if(entity.type==='ARC'){pair(100,'AcDbArc');pair(50,positiveAngle(entity.startAngle%360+(entity.sweepAngle<0?entity.sweepAngle:0)));pair(51,positiveAngle(entity.startAngle%360+(entity.sweepAngle>0?entity.sweepAngle:0)));}
    }
    else if(entity.type==='PLINE'&&entity.dxfReversedExtrusion){
      // A negative-Z DXF object plane reverses its X axis relative to world XY.
      const objectPoints=entity.points.map(({x,y})=>({x:-x,y}));
      writeLightweightPolyline(objectPoints,entity.closed,entity.continuousLinetype,0,{x:0,y:0,z:-1},entity.bulges?.map(bulge=>-bulge||0),entity.width);
    }
    else writeLightweightPolyline(entity.points,entity.type==='RECTANG'||entity.closed,
      entity.type==='PLINE'?entity.continuousLinetype:undefined,0,undefined,entity.type==='PLINE'?entity.bulges:undefined,entity.type==='PLINE'?entity.width:undefined);
  }
  for(const block of userBlocks){
    pair(0,'BLOCK');pair(5,block.begin);pair(330,block.record);pair(100,'AcDbEntity');pair(8,'0');pair(100,'AcDbBlockBegin');pair(2,block.name);pair(70,0);point3(10,{x:0,y:0});pair(3,block.name);pair(1,'');
    block.entities.forEach((entity,index)=>writeEntity(entity,index,block.record,`block:${block.name}:${index}`,block.handles[index],null));
    pair(0,'ENDBLK');pair(5,block.end);pair(330,block.record);pair(100,'AcDbEntity');pair(8,'0');pair(100,'AcDbBlockEnd');
  }
  endSection();beginSection('ENTITIES');document.entities.forEach((entity,index)=>{if(!entity.layoutId||entity.layoutId===exportPaperSheet.id)writeEntity(entity,index,entity.layoutId?exportPaperSheet.record:modelRecord);});
  function viewportRecord(sheet,view,handle,nativeId,clipHandle=null){
    const selectedViewportNumber=sheet===exportPaperSheet&&selectedModelViewportIndex>=0
      ?selectedModelViewportIndex+2:1;
    // Swap stacking positions with the overall viewport while retaining both viewport IDs.
    const status=nativeId===selectedViewportNumber?1:nativeId===1?selectedViewportNumber:nativeId;
    entityHeader('VIEWPORT',handle,view,sheet.record);pair(100,'AcDbViewport');point3(10,{x:view.frame.x+view.frame.width/2,y:view.frame.y+view.frame.height/2,z:0});pair(40,view.frame.width);pair(41,view.frame.height);pair(68,status);pair(69,nativeId);pair(12,nativeId===1?sheet.paper.widthMm/2:0);pair(22,nativeId===1?sheet.paper.heightMm/2:0);pair(13,0);pair(23,0);pair(14,10);pair(24,10);pair(15,10);pair(25,10);
    const camera=view.workspace==='3d'?view.camera3d:{yaw:-90,pitch:90,roll:0},rad=Math.PI/180,normal={x:Math.cos(camera.yaw*rad)*Math.cos(camera.pitch*rad),y:Math.sin(camera.yaw*rad)*Math.cos(camera.pitch*rad),z:Math.sin(camera.pitch*rad)};
    point3(16,normal);point3(17,view.modelCenter);pair(42,50);pair(43,0);pair(44,0);pair(45,nativeId===1?sheet.paper.heightMm:view.frame.height*view.scaleDenominator/modelUnitMillimeters(document.settings));pair(50,0);pair(51,camera.roll);pair(72,100);for(const name of new Set([...view.frozenLayers,...document.layers.filter(layer=>layer.paperVisible===false).map(layer=>layer.name)]))pair(331,layerIds.get(name));pair(90,32768+(view.locked?16384:0)+(clipHandle?65536:0));if(clipHandle)pair(340,clipHandle);pair(281,view.workspace==='3d'?(view.camera3d.renderMode==='shaded'?3:1):0);pair(71,0);pair(74,0);point3(110,document.ucs.origin);point3(111,document.ucs.xAxis);point3(112,document.ucs.yAxis);pair(79,0);pair(146,document.settings.constructionElevation);
  }
  function sheetViewports(sheet){
    const overall={frame:{x:0,y:0,width:sheet.paper.widthMm,height:sheet.paper.heightMm},modelCenter:{x:0,y:0,z:0},scaleDenominator:1,locked:false,frozenLayers:[],workspace:'2d',layer:'0'};
    viewportRecord(sheet,overall,sheet.overallViewport,1);
    sheet.viewports.forEach((view,index)=>{
      const clip=sheet.viewportClips[index];
      if(clip){
        const sourceLayer=document.layers.find(layer=>layer.name===view.layer);
        const layer=!view.plotBorder&&sourceLayer?.plot!==false?clippingNoPlotLayer:view.layer;
        const attributes={color:view.color,colorSource:view.colorSource,lineweight:view.lineweight,linetype:view.linetype};
        if(layer===clippingNoPlotLayer){
          if(attributes.color===undefined){
            attributes.color=sourceLayer.color;
            attributes.colorSource=sourceLayer.colorSource;
          }
          attributes.lineweight??=sourceLayer.lineweight;
          attributes.linetype??=sourceLayer.linetype;
        }
        writeEntity({type:'PLINE',layer,points:view.boundary,closed:true,...attributes},-1,sheet.record,'viewport-clip',clip,null);
      }
      viewportRecord(sheet,view,sheet.viewportHandles[index],index+2,clip);
    });
  }
  if(exportPaperSheet.id)sheetViewports(exportPaperSheet);
  endSection(); beginSection('OBJECTS');
  const dictionary = (id, owner, entries = []) => {
    pair(0, 'DICTIONARY'); pair(5, id); pair(330, owner); pair(100, 'AcDbDictionary'); pair(281, 1);
    for (const [name, target] of entries) { pair(3, name); pair(350, target); }
  };
  dictionary(rootDictionary, '0', [['ACAD_GROUP', groupDictionary], ['ACAD_LAYOUT', layoutDictionary], ['ACAD_PLOTSETTINGS', plotDictionary], ['ACAD_PLOTSTYLENAME', plotStyleDictionary],...(imageDictionary?[['ACAD_IMAGE_DICT',imageDictionary]]:[]),...(rasterVariables?[['ACAD_IMAGE_VARS',rasterVariables]]:[])]);
  if(rasterVariables){pair(0,'RASTERVARIABLES');pair(5,rasterVariables);pair(330,rootDictionary);pair(100,'AcDbRasterVariables');pair(90,0);pair(70,document.rasterSettings.frame);pair(71,1);pair(72,({mm:1,cm:2,m:3,in:5,ft:6})[document.settings.units]??0);}
  if(imageDictionary){dictionary(imageDictionary,rootDictionary,[...imageDefs.values()].map(({resource,handle})=>[resource.id,handle]));for(const{resource,handle,reactors}of imageDefs.values()){pair(0,'IMAGEDEF');pair(5,handle);pair(102,'{ACAD_REACTORS');pair(330,imageDictionary);reactors.forEach(h=>pair(330,h));pair(102,'}');pair(330,imageDictionary);pair(100,'AcDbRasterImageDef');pair(90,0);pair(1,dxfImageFileName(resource));pair(10,resource.width);pair(20,resource.height);pair(11,1);pair(21,1);pair(280,1);pair(281,0);}for(const instance of imageInstances.values()){pair(0,'IMAGEDEF_REACTOR');pair(5,instance.reactor);pair(330,instance.handle);pair(100,'AcDbRasterImageDefReactor');pair(90,2);pair(330,instance.handle);}}
  dictionary(groupDictionary, rootDictionary); dictionary(layoutDictionary, rootDictionary, [['Model', modelLayout], ...sheets.map(sheet=>[sheet.name,sheet.layoutHandle])]); dictionary(plotDictionary, rootDictionary);
  pair(0, 'ACDBDICTIONARYWDFLT'); pair(5, plotStyleDictionary); pair(330, rootDictionary); pair(100, 'AcDbDictionary'); pair(281, 1); pair(3, 'Normal'); pair(350, normalPlotStyle); pair(100, 'AcDbDictionaryWithDefault'); pair(340, normalPlotStyle);
  pair(0, 'ACDBPLACEHOLDER'); pair(5, normalPlotStyle); pair(330, plotStyleDictionary);
  for (const [name, id, record, order,sheet] of [['Model', modelLayout, modelRecord, 0,null], ...sheets.map((sheet,index)=>[sheet.name,sheet.layoutHandle,sheet.record,index+1,sheet])]) {
    pair(0, 'LAYOUT'); pair(5, id); pair(330, layoutDictionary); pair(100, 'AcDbPlotSettings');
    pair(1, ''); pair(2, sheet?.plotSettings?.deviceName??''); pair(4, sheet?.plotSettings?.mediaName??''); pair(6, '');
    for (const code of [40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 140, 141]) pair(code,sheet?.id&&code===44?sheet.paper.widthMm:sheet?.id&&code===45?sheet.paper.heightMm:sheet?.plotSettings?({40:sheet.plotSettings.marginsMm.left,41:sheet.plotSettings.marginsMm.bottom,42:sheet.plotSettings.marginsMm.right,43:sheet.plotSettings.marginsMm.top,46:sheet.plotSettings.originMm.x,47:sheet.plotSettings.originMm.y}[code]??0):0);
    pair(142, 1); pair(143, 1); pair(70, name === 'Model' ? 1024 : sheet?.viewports.some(view=>view.plotBorder)?1:0); pair(72, 1); pair(73, 0); pair(74, 5);
    pair(100, 'AcDbLayout'); pair(1, name); pair(70, 1); pair(71, order); pair(10, 0); pair(20, 0); pair(11, sheet?.paper.widthMm??420); pair(21, sheet?.paper.heightMm??297);
    point3(12, { x: 0, y: 0 }); point3(14, name === 'Model' ? { x: box.minX, y: box.minY } : { x: 0, y: 0 }); point3(15, name === 'Model' ? { x: box.maxX, y: box.maxY } : { x: 0, y: 0 });
    pair(146, 0); point3(13, { x: 0, y: 0 }); point3(16, { x: 1, y: 0 }); point3(17, { x: 0, y: 1 }); pair(76, 0); pair(330, record);
    if(sheet===exportPaperSheet&&selectedModelViewportIndex>=0)pair(331,sheet.viewportHandles[selectedModelViewportIndex]);
  }
  endSection(); pair(0, 'EOF'); return rows.join('\r\n') + '\r\n';
}

export function createEditor(initialState = {}, options) {
  const custodyLimits=captureCustodyLimits(options);
  let initialCustody=null,custodyInput;
  try{
    if(initialState&&typeof initialState==='object'&&(Object.getOwnPropertyDescriptor(initialState,'format')?.value==='Linecraft/3'||Object.hasOwn(initialState,'dxfCustody')))custodyInput=copyCustodyData(initialState);
  }catch{const error=new Error('Native DXF custody envelope is invalid.');error.name='DXFCustodyError';error.code='DXF_CUSTODY_INVALID';throw error;}
  if(custodyInput){
    const validated=validateDXFNativeEnvelope(custodyInput,{maxNativeBytes:custodyLimits.maxNativeBytes});
    const native=sameNativeData(validated.native,custodyInput)?custodyInput:validated.native;
    initialCustody={native,text:JSON.stringify(native,null,2)};
  }
  const document = initialCustody?restorableNativeDocument(initialCustody.native):normalizeDocument(initialState);
  const documentGeneration={value:0};
  let mutationEpoch={},ordinaryOperationDepth=0,stagedReplacement=null;
  const invalidateReplacement=()=>{mutationEpoch={};stagedReplacement=null;};
  let replacementsInProgress=0;
  // Reserve capacity through caller callbacks; publish only successful generations.
  const replaceDocument=action=>{
    if(documentGeneration.value >= Number.MAX_SAFE_INTEGER-replacementsInProgress) return exhaustedDocumentGeneration();
    replacementsInProgress++;
    try{const response=action();if(response.ok)documentGeneration.value++;return response;}
    finally{replacementsInProgress--;}
  };
  let state = {
    ...document, command: null, commandPhase: null, commandData: {}, commandSelectionIds: [], commandPoints: [], prompt: 'Command:', selectionIds: [],
    history: [], message: '', revision: 0, clipboardRevision: 0, lastPoint: { x: 0, y: 0 }, canvasSize: { width: 1000, height: 700 },
  };
  let custodyAuthority=initialCustody,exposedState=state;
  const custodyReadOnly=()=>({ok:false,changed:false,code:'DXF_CUSTODY_READ_ONLY',message:'This drawing preserves original DXF source in read-only mode.'});
  const detached=value=>value===undefined?undefined:clone(value);
  const custodyFacade=root=>{
    const facade={};
    for(const key of Object.keys(root))Object.defineProperty(facade,key,{enumerable:true,get:()=>detached(root[key])});
    return Object.freeze(facade);
  };
  let modelView={viewport:clone(state.viewport),workspace:state.workspace,camera3d:clone(state.camera3d)};
  const applyActiveView=()=>{const view=state.layouts.find(layout=>layout.id===state.activeLayoutId)?.viewports.find(view=>view.id===state.activeViewportId);if(view){state.workspace=view.workspace;state.camera3d=clone(view.camera3d);}else if(state.activeSpace==='paper')state.workspace='2d';else if(!state.activeLayoutId){state.viewport=clone(modelView.viewport);state.workspace=modelView.workspace;state.camera3d=clone(modelView.camera3d);}};
  applyActiveView();
  if(custodyAuthority)exposedState=custodyFacade(state);
  let nextId = 1, transactionBefore = null, transactionIds = [], transformSources = [], extrusionSurfacePlans = [], copyBatches = [], editingSteps = [], clipboard = null, pendingCut = null;
  let allocatedIds=new Set(document.entities.map(entity=>entity.id));
  let allocatedLayoutIds=new Set([...document.layouts.map(layout=>layout.id),...document.sheetSets.flatMap(set=>set.entries.map(entry=>entry.layoutId))]),allocatedSheetSetIds=new Set(document.sheetSets.map(set=>set.id));
  const reserveSheetIds=()=>{state.layouts.forEach(layout=>allocatedLayoutIds.add(layout.id));state.sheetSets.forEach(set=>{allocatedSheetSetIds.add(set.id);set.entries.forEach(entry=>allocatedLayoutIds.add(entry.layoutId));});};
  let allocatedViewportIds=new Set(document.layouts.flatMap(layout=>layout.viewports.map(view=>view.id))),objectOrder=new Map();let nextObjectOrder=0;
  let entityScopes=new Map();
  const stampScopes=()=>{for(const entity of state.entities)if(entityScopes.has(entity.id)){invalidateReplacement();const layoutId=entityScopes.get(entity.id);if(layoutId)entity.layoutId=layoutId;else delete entity.layoutId;entityScopes.delete(entity.id);}};
  let undoStack = [], redoStack = [];
  const snapshot = () => {stampScopes();return documentSnapshot(state);};
  const layerOf = entity => state.layers.find(layer => layer.name === entity.layer);
  const activeContext=()=>({space:state.activeLayoutId?'paper':'model',layoutId:state.activeLayoutId,viewportId:state.activeViewportId});
  const activeOwned=entity=>state.activeSpace==='paper'?entity.layoutId===state.activeLayoutId:!entity.layoutId;
  const visible=entity=>activeOwned(entity)&&isEntityVisible(entity,state,activeContext());
  const selectable = entity => { const layer = layerOf(entity); return layer && visible(entity) && !layer.locked; };
  const editable = entity => selectable(entity)&&!architecturalEntity(entity);
  const viewportProxy=(view,layoutId)=>viewportAsObject(view,layoutId,{entityIds:allocatedIds,settings:state.settings});
  const allObjects=()=>{stampScopes();const objects=[...state.entities,...state.layouts.flatMap(layout=>layout.viewports.map(view=>viewportProxy(view,layout.id)))];for(const object of objects)if(!objectOrder.has(object.id)){invalidateReplacement();objectOrder.set(object.id,nextObjectOrder++);}return objects.sort((a,b)=>objectOrder.get(a.id)-objectOrder.get(b.id));};
  const objectById=value=>{const objects=allObjects();return objects.find(object=>object.id===value)??objects.find(object=>object.type==='VIEWPORT'&&object.viewportId===value&&activeOwned(object));};
  const validateSelection = () => {const objects=new Map(allObjects().map(object=>[object.id,object]));invalidateReplacement();state.selectionIds=state.selectionIds.filter(id=>objects.has(id)&&selectable(objects.get(id)));};
  allObjects();
  const result = (ok, message, changed = false) => {
    stampScopes();
    state.message = message;
    if (changed) state.revision++;
    return { ok, message, changed };
  };
  const reconcileSpaces=()=>{const priorLayoutId=state.activeLayoutId;if(state.activeLayoutId&&!state.layouts.some(layout=>layout.id===state.activeLayoutId)){state.activeLayoutId=null;state.activeViewportId=null;state.activeSpace='model';}if(state.activeViewportId&&!state.layouts.find(layout=>layout.id===state.activeLayoutId)?.viewports.some(view=>view.id===state.activeViewportId)){state.activeViewportId=null;state.activeSpace=state.activeLayoutId?'paper':'model';}if(state.activeLayoutId||priorLayoutId)applyActiveView();};
  const restore = data => { Object.assign(state, {dxfLinetypes:[]}, clone(data));state.rasterSettings=data.rasterSettings===undefined?undefined:clone(data.rasterSettings);reserveSheetIds();state.architectureDerived=state.architecture?generateArchitecture(state.architecture,state.settings):{entities:[],owners:{},diagnostics:[],rooms:[],roofs:[],quantities:{},validation:{}};state.entities.push(...state.architectureDerived.entities);state.entities.forEach(entity=>allocatedIds.add(entity.id));state.layouts.forEach(layout=>layout.viewports.forEach(view=>allocatedViewportIds.add(view.id)));reconcileSpaces();validateSelection(); };
  const record = before => {
    const after = snapshot();
    const beforeJSON=JSON.stringify(before),afterJSON=JSON.stringify(after);if(beforeJSON===afterJSON)return false;
    undoStack.push({before,after,bytes:2*(beforeJSON.length+afterJSON.length)});
    let storedBytes=undoStack.reduce((sum,entry)=>sum+entry.bytes,0);
    while(undoStack.length>1&&(undoStack.length>300||storedBytes>64*1024*1024)){storedBytes-=undoStack.shift().bytes;}
    redoStack.length = 0;
    return true;
  };
  const idle = () => { state.command = null; state.commandPhase = null; state.commandData = {}; state.commandSelectionIds = []; state.commandPoints = []; state.prompt = 'Command:'; transactionBefore = null; transactionIds = []; transformSources = []; extrusionSurfacePlans = []; copyBatches = []; editingSteps = []; pendingCut = null; };
  const finish = message => {
    const changed = transactionBefore ? record(transactionBefore) : false;
    idle();
    return result(true, message, changed);
  };
  const commandAPI=callback=>{const command=state.command;state.command=null;let response;try{response=callback();}finally{state.command=command;}if(response.ok){transactionBefore=null;idle();}return response;};
  const id = () => { let value; do { value = `e${nextId++}`; } while (allocatedIds.has(value));allocatedIds.add(value);entityScopes.set(value,state.activeSpace==='paper'?state.activeLayoutId:null);return value; };
  const nextViewportId=(reserved=allocatedViewportIds)=>{let n=1;while(reserved.has(`vp${n}`))n++;return`vp${n}`;};
  const planObjects=(objects,replaced=[],copyObjects=false)=>{
    if(objects.some(architecturalEntity)||replaced.some(id=>id.startsWith(ARCHITECTURE_PREFIX)))throw Error('Edit the architectural owner in Architecture, or detach it deliberately before ordinary geometry editing.');
    const frames=objects.filter(object=>object.type==='VIEWPORT'),geometry=objects.filter(object=>object.type!=='VIEWPORT'),removed=new Set(replaced),layouts=clone(state.layouts),reserved=new Set(allocatedViewportIds),created=[];
    for(const object of frames){if(state.activeSpace!=='paper'||object.layoutId!==state.activeLayoutId)throw Error('Viewport frames are edited in their paper layout.');const layout=layouts.find(layout=>layout.id===object.layoutId);if(!layout)throw Error('Viewport layout does not exist.');const viewportId=copyObjects?nextViewportId(reserved):object.viewportId;if(copyObjects){reserved.add(viewportId);created.push(viewportId);}const{type,id:selectionId,viewportId:discard,points,closed,layoutId,...definition}=object,newView={...definition,id:viewportId};if(copyObjects)layout.viewports.push(newView);else{const index=layout.viewports.findIndex(view=>view.id===viewportId);if(index<0||!removed.has(object.id))throw Error('Viewport replacement source is unavailable.');layout.viewports[index]=newView;}}
    const geometryIds=new Set(state.entities.map(entity=>entity.id)),normalizedLayouts=normalizeLayouts(layouts,state.layers,normalizeCamera3D);check3DResources(geometry,replaced.filter(value=>geometryIds.has(value)));
    return{geometry,layouts:normalizedLayouts,created};
  };
  const commitObjects=(objects,replaced=[],copyObjects=false)=>{const proposal=planObjects(objects,replaced,copyObjects),geometry=proposal.geometry.map(entity=>{const changed=clone(entity);if(copyObjects)changed.id=id();return changed;}),byId=new Map(geometry.map(entity=>[entity.id,entity]));state.entities=copyObjects?[...state.entities,...geometry]:state.entities.map(entity=>byId.get(entity.id)??entity);state.layouts=proposal.layouts;proposal.created.forEach(value=>allocatedViewportIds.add(value));const createdObjects=allObjects().filter(object=>byId.has(object.id)||object.type==='VIEWPORT'&&proposal.created.includes(object.viewportId));reconcileSpaces();return copyObjects?createdObjects.map(object=>object.id):objects.map(object=>object.id);};
  const removeObjects=ids=>{const removed=new Set(ids),retainedFrames=new Map(state.layouts.map(layout=>[layout.id,layout.viewports.filter(view=>!removed.has(viewportProxy(view,layout.id).id))]));state.entities=state.entities.filter(entity=>!removed.has(entity.id));for(const layout of state.layouts)layout.viewports=retainedFrames.get(layout.id);reconcileSpaces();};
  const acceptTransformSelection = () => {
    if(['TRIM','EXTEND'].includes(state.command))return acceptTrimBoundaries();
    validateSelection();
    if(state.selectionIds.some(id=>id.startsWith(ARCHITECTURE_PREFIX)))return result(false,'Generated architectural objects select their owner. Use Architecture to edit the source, or ROOFDETACH to copy ordinary geometry.');
    if (!state.selectionIds.length) return result(false, 'No objects selected. Select objects and press Enter.');
    state.commandSelectionIds = [...state.selectionIds];
    const selected = new Set(state.commandSelectionIds);
    transformSources = clone(allObjects().filter(entity => selected.has(entity.id)));
    if(transformSources.some(object=>object.type==='VIEWPORT')&&!['MOVE','COPY','ERASE','SCALE','ROTATE','MIRROR','ARRAYRECT'].includes(state.command))throw Error('Viewport frames support MOVE, COPY, ERASE, SCALE, ROTATE, MIRROR, ARRAYRECT and grips; this operation is unsupported for the whole selection.');
    state.commandData.threeD=transformSources.some(entity=>TYPES3D.has(entity.type));
    if(state.command==='ARRAYRECT'){state.commandPhase='rows';state.commandData.targetKind='none';state.prompt='ARRAYRECT Enter row count (1..100):';return result(true,`${transformSources.length} source objects accepted.`);}
    if(state.command==='PEDIT'){
      if(transformSources.length!==1||!['LINE','PLINE','RECTANG'].includes(transformSources[0].type))throw new Error('PEDIT requires one LINE, PLINE or RECTANG path.');const source=transformSources[0];state.commandData.peditId=source.id;state.commandData.targetKind='none';
      if(source.type==='LINE'){state.commandPhase='convert';state.prompt='PEDIT Convert LINE to a straight PLINE? [Yes/No] <Yes>:';}
      else{if(source.type==='RECTANG'){const before=snapshot();state.entities=state.entities.map(entity=>entity.id===source.id?{...entity,type:'PLINE',closed:true}:entity);editingSteps.push(before);}state.commandPhase='option';state.prompt='PEDIT Enter [Open/Close/Join/Reverse/Undo] <finish>:';}return result(true,'Polyline path accepted.');
    }
    if(state.command==='BLOCK'){
      if(!state.commandData.blockName||!state.commandPoints.length)throw new Error('BLOCK requires a name and base point first.');if(transformSources.some(entity=>TYPES3D.has(entity.type)||entity.type==='INSERT'))throw new Error('BLOCK supports flat planar geometry; nested references and 3D content are not supported.');
      const base=state.commandPoints[0],entities=transformSources.map(source=>{const{id:discard,layoutId:discardOwner,...local}=translateEntity(source,{x:-base.x,y:-base.y},state);return local;}),block={name:state.commandData.blockName,base:{...base},entities};
      const reference={id:id(),type:'INSERT',blockName:block.name,position:{...base},scale:1,rotation:0,layer:state.currentLayer};drawingLayerReady();
      const proposed=normalizeDocument({...snapshot(),blocks:[...state.blocks,block],entities:[...state.entities.filter(entity=>!selected.has(entity.id)&&!architecturalEntity(entity)),reference],viewport:state.viewport,camera3d:state.camera3d,workspace:state.workspace});state.blocks=proposed.blocks;state.entities=proposed.entities;state.selectionIds=[reference.id];return finish(`Block ${block.name} created and source geometry converted to one INSERT.`);
    }
    if(state.command==='EXTRUDE'){
      const plans=[];for(const entity of transformSources){let plan=null;if(entity.type==='MESH')plan=planarMeshSurface(entity);else if(entity.type==='POLY3D')spatialProfilePlane(entity);else if(entity.type==='CIRCLE3D')validateSpatialCurve(entity);else if(entity.type==='CIRCLE')validateCircle(entity.center,entity.radius);else{if(!['RECTANG','PLINE'].includes(entity.type)||entity.type==='PLINE'&&!entity.closed)throw new Error('EXTRUDE requires a planar surface, closed planar path or circle.');triangulatePolygon(entity.points);}plans.push(plan);}extrusionSurfacePlans=plans;
      const first=transformSources[0];state.commandPhase='height';state.commandData.targetKind='point';state.commandData.heightBase=point3(first.center??first.points?.[0]??first.vertices[0]);state.commandData.plane=first.type==='MESH'?constructionPlane(plans[0].plane):first.type==='POLY3D'?constructionPlane(spatialProfilePlane(first)):first.type==='CIRCLE3D'?constructionPlane(normalizeUCS({origin:first.center,xAxis:first.xAxis,yAxis:first.yAxis})):constructionPlane(presetUCS());state.commandData.heightDirection=clone(state.commandData.plane.normal);state.prompt='EXTRUDE Specify nonzero height (source profiles and surfaces retained):';return result(true,`${transformSources.length} planar profiles or surfaces accepted.`);
    }
    if(state.command==='ROTATE3D'){
      if(transformSources.some(entity=>!TYPES3D.has(entity.type)))throw new Error('ROTATE3D requires only MESH or POLY3D objects.');
      state.commandPhase='axis';state.commandData.targetKind='none';state.prompt='ROTATE3D Specify world axis [X/Y/Z]:';return result(true,`${transformSources.length} 3D objects accepted.`);
    }
    if(state.command==='TEXTEDIT'){
      if(transformSources.length!==1||!TEXT_TYPES.has(transformSources[0].type))return result(false,'TEXTEDIT requires exactly one TEXT or MTEXT object.');
      state.commandPhase='text';state.commandData.targetKind='none';state.commandData.text=transformSources[0].text;state.prompt='TEXTEDIT Enter replacement text:';return result(true,'Text object accepted.');
    }
    if (state.command === 'ERASE') {
      removeObjects(selected);state.selectionIds = [];
      return finish(`${transformSources.length} objects erased.`);
    }
    if(state.command==='JOIN') {
      const sources=state.commandSelectionIds.map(entityId=>transformSources.find(entity=>entity.id===entityId));
      const joined=joinEntities(sources);state.entities=state.entities.flatMap(entity=>selected.has(entity.id)?entity.id===joined.id?[joined]:[]:[entity]);state.selectionIds=[joined.id];
      return finish(`${transformSources.length} objects joined into one ${joined.closed?'closed':'open'} PLINE.`);
    }
    if(state.command==='EXPLODE') {
      const exploded=transformSources.map(source=>({source,fragments:explodeEntity(source)})); // Validate every source before mutation.
      const byId=new Map(exploded.map(({source,fragments})=>[source.id,fragments]));const created=[];
      state.entities=state.entities.flatMap(entity=>byId.has(entity.id)?byId.get(entity.id).map(fragment=>{fragment.id=id();created.push(fragment.id);return fragment;}):[entity]);state.selectionIds=created;
      return finish(`${transformSources.length} objects exploded into ${created.length} LINEs.`);
    }
    if (['COPYCLIP', 'CUTCLIP'].includes(state.command)) {
      const copied = captureClipboard();
      if (state.command === 'CUTCLIP') {
        pendingCut = clone(transformSources); state.commandPhase = 'clipboard-ready'; state.commandData.targetKind = 'none';
        state.prompt = 'CUTCLIP Waiting for clipboard acknowledgement:';
        return result(true, 'Clipboard geometry prepared; source objects retained until acknowledgement.');
      }
      return finish(copied.message);
    }
    if(state.command==='COPYBASE') {
      if(!state.commandPoints.length)return result(false,'Specify the clipboard base point before selecting objects.');
      captureClipboard(state.commandPoints[0]);return finish('Objects copied with explicit clipboard base point.');
    }
    if (['TRIM', 'EXTEND'].includes(state.command)) {
      if(transformSources.some(entity=>!['LINE','CIRCLE','RECTANG','PLINE','ARC'].includes(entity.type)))return result(false,'TRIM/EXTEND boundaries must be LINE, CIRCLE, RECTANG, PLINE or ARC.');
      state.commandPhase = 'target'; state.commandData.targetKind = 'object'; state.selectionIds = [];
      state.prompt = `${state.command} Select LINE to ${state.command.toLowerCase()} or [Undo] <finish>:`;
    } else if (state.command === 'BREAK') {
      if (transformSources.length !== 1 || transformSources[0].type !== 'LINE') return result(false, 'BREAK requires exactly one LINE.');
      state.commandPhase = 'first-break'; state.commandData.targetKind = 'point'; state.prompt = 'BREAK Specify first break point:';
    } else {
      state.commandPhase = 'base'; state.commandData.targetKind = 'point'; state.prompt = state.command==='MOVE'?'MOVE Specify base point or [Displacement] <Displacement>:':state.command==='COPY'?'COPY Specify base point or [Displacement/Mode] <Displacement>:':`${state.command} Specify base point:`;
    }
    return result(true, `${transformSources.length} objects accepted.`);
  };
  const captureClipboard = rawBase => {
    if(state.selectionIds.some(value=>value.startsWith(ARCHITECTURE_PREFIX)))throw Error('Generated architectural objects require deliberate detachment before ordinary clipboard copy; the whole selection was preserved.');
    const sources=(transformSources.length?transformSources:allObjects().filter(entity=>state.selectionIds.includes(entity.id)&&editable(entity))).map(({layoutId,...entity})=>entity);
    if(sources.some(entity=>entity.type==='VIEWPORT'))throw Error('Viewport frames use ordinary COPY inside paper space; geometry clipboard cannot carry layout view definitions.');
    if (!sources.length) throw new Error('Select objects to copy to the clipboard.');
    const is3D=sources.some(entity=>TYPES3D.has(entity.type)),box = is3D?bounds3D(sources,state):bounds(sources,state), base = rawBase == null ? { x: box.minX, y: box.minY,...(is3D?{z:box.minZ}:{}) } : is3D?point3(rawBase):point(rawBase);
    const layerNames = new Set(sources.map(entity => entity.layer));
    const blockNames=new Set(sources.filter(entity=>entity.type==='INSERT').map(entity=>entity.blockName)),blocks=state.blocks.filter(block=>blockNames.has(block.name));blocks.forEach(block=>block.entities.forEach(entity=>{if(entity.layer!=='0')layerNames.add(entity.layer);}));
    const layers=state.layers.filter(layer=>layerNames.has(layer.name));
    const objects=[...sources,...blocks.flatMap(block=>block.entities)];
    const typeNames=new Set([...objects,...layers].map(dxfLinetypeKey));
    const dxfLinetypes=state.dxfLinetypes.filter(definition=>typeNames.has(definition.name.toUpperCase()));
    clipboard = normalizeClipboard({ format: 'LinecraftClipboard/1', base, entities: sources, layers,textStyles:state.textStyles,dimStyles:state.dimStyles,blocks,dxfLinetypes,...(state.imageResources.length?{imageResources:state.imageResources.filter(r=>objects.some(e=>e.type==='IMAGE'&&e.resourceId===r.id))}:{}) });
    state.clipboardRevision++;
    return result(true, `${sources.length} objects copied to the geometry clipboard.`);
  };
  const clipboardGeometry = rawTarget => {
    if (!clipboard) throw new Error('The geometry clipboard is empty.');
    const proposedBlocks=[...state.blocks,...clipboard.blocks.filter(block=>!state.blocks.some(existing=>existing.name===block.name))];validateExpandedResources({entities:[...state.entities,...clipboard.entities],blocks:proposedBlocks,dimStyles:[...state.dimStyles,...clipboard.dimStyles.filter(style=>!state.dimStyles.some(existing=>existing.name===style.name))]});
    const is3D=clipboard.entities.some(entity=>TYPES3D.has(entity.type)),target = is3D?point3(rawTarget):point(rawTarget), delta = is3D?point3({x:target.x-clipboard.base.x,y:target.y-clipboard.base.y,z:target.z-(clipboard.base.z??0)}):point({ x: target.x - clipboard.base.x, y: target.y - clipboard.base.y });
    return clipboard.entities.map(entity => translateEntity(entity, delta,clipboard));
  };
  const pasteClipboard = rawTarget => {
    const transformed = clipboardGeometry(rawTarget), additions = [];
    for (const source of clipboard.layers) {
      const existing = state.layers.find(layer => layer.name === source.name);
      if (existing && (!isEntityVisible({layer:source.name,...(state.activeSpace==='paper'?{layoutId:state.activeLayoutId}:{})},state,activeContext()) || existing.locked)) throw new Error(`Clipboard layer ${source.name} must be visible in the active space and unlocked.`);
      if (!existing) additions.push({ ...source, visible: true, locked: false });
    }
    const neededBlocks=new Set(transformed.filter(entity=>entity.type==='INSERT').map(entity=>entity.blockName)),styleEntities=[...transformed,...clipboard.blocks.filter(block=>neededBlocks.has(block.name)).flatMap(block=>block.entities)];
    const newBlocks=clipboard.blocks.filter(block=>neededBlocks.has(block.name)).filter(source=>{const existing=state.blocks.find(block=>block.name===source.name);if(existing&&JSON.stringify(existing)!==JSON.stringify(source))throw new Error(`Clipboard block name ${source.name} conflicts with the destination definition.`);return !existing;});
    if(state.blocks.length+newBlocks.length>MAX_BLOCK_DEFINITIONS||[...state.blocks,...newBlocks].reduce((sum,block)=>sum+block.entities.length,0)>MAX_TOTAL_BLOCK_MEMBERS)throw new Error('Pasted blocks exceed definition resource limits.');
    const neededText=new Set(styleEntities.filter(entity=>(TEXT_TYPES.has(entity.type)||entity.type==='LEADER')).map(entity=>entity.style)),neededDim=new Set(styleEntities.filter(entity=>entity.type==='DIMENSION').map(entity=>entity.style));
    const neededDimensionText=new Set(clipboard.dimStyles.filter(style=>neededDim.has(style.name)).map(style=>style.textStyle));
    for(const name of neededDimensionText)neededText.add(name);
    const mergeStyles=(key,needed,definition=style=>style)=>clipboard[key].filter(source=>needed.has(source.name)).filter(source=>{
      const existing=state[key].find(style=>style.name===source.name);
      if(existing&&JSON.stringify(definition(existing))!==JSON.stringify(definition(source)))throw new Error(`Clipboard ${key} name ${source.name} conflicts with the destination definition.`);
      return !existing;
    });
    const newTextStyles=mergeStyles('textStyles',neededText,style=>[
      ...TEXT_STYLE_FIELDS.map(field=>style[field]),
      neededDimensionText.has(style.name)&&Boolean(style.dxfFixedHeight),
    ]);
    const newDimStyles=mergeStyles('dimStyles',neededDim,({textMovement=0,...definition})=>[definition,textMovement]);
    const neededImages=new Set(styleEntities.filter(e=>e.type==='IMAGE').map(e=>e.resourceId)),newImages=(clipboard.imageResources??[]).filter(r=>neededImages.has(r.id)).filter(r=>{const existing=state.imageResources.find(x=>x.id===r.id);if(existing&&!sameScriptData(existing,r))throw Error(`Clipboard image resource ${r.id} conflicts with the destination.`);return !existing;});normalizeImageResources([...state.imageResources,...newImages]);
    const existingTypes=new Map(state.dxfLinetypes.map(definition=>[definition.name.toUpperCase(),definition]));
    const newTypes=(clipboard.dxfLinetypes??[]).filter(definition=>{
      const key=definition.name.toUpperCase(),existing=existingTypes.get(key);
      const replacesUsedStock=!existing&&Object.hasOwn(DXF_STOCK_LINETYPE_PATTERNS,key)&&
        [...state.entities,...state.layers,...state.blocks.flatMap(block=>block.entities),
          ...state.layouts.flatMap(layout=>layout.viewports)].some(style=>dxfLinetypeKey(style)===key);
      if(existing&&!sameScriptData(existing,definition)||replacesUsedStock){
        throw Error('Clipboard DXF linetype '+definition.name+' conflicts with the destination definition.');
      }
      return !existing;
    });
    check3DResources(transformed,[],[...state.blocks,...newBlocks]);
    state.dxfLinetypes.push(...newTypes);
    state.layers.push(...additions);
    state.blocks.push(...newBlocks);
    state.textStyles.push(...newTextStyles);state.dimStyles.push(...newDimStyles);state.imageResources.push(...newImages);
    for (const entity of transformed) { entity.id = id(); state.entities.push(entity); }
    state.selectionIds = transformed.map(entity => entity.id); state.lastPoint = clipboard.entities.some(entity=>TYPES3D.has(entity.type))?point3(rawTarget):point(rawTarget);
    return finish(`${transformed.length} objects pasted.`);
  };
  const editingUndo = () => {
    const before = editingSteps.pop();
    if (!before) return result(false, `No ${state.command} edit to undo.`);
    restore(before); state.commandPhase = state.command === 'OFFSET' ? 'object' : 'target'; state.commandData.targetKind = 'object';
    if(['TRIM','EXTEND'].includes(state.command))trimPrompt();
    return result(true, `Last ${state.command} edit removed.`, true);
  };
  const replaceLine = (source, fragments) => {
    const before = snapshot();
    const replacements = fragments.map((fragment, index) => ({ ...fragment, id: index === 0 ? source.id : id() }));
    if(replacements.length===1&&JSON.stringify(replacements[0])===JSON.stringify(source))return result(false,`${state.command} would not alter that LINE.`);
    check3DResources(replacements,[source.id]);
    state.entities = state.entities.flatMap(entity => entity.id === source.id ? replacements : [entity]);
    if(state.commandSelectionIds.includes(source.id))state.commandSelectionIds.push(...replacements.slice(1).map(entity=>entity.id));
    editingSteps.push(before); validateSelection();
    return result(true, `${state.command} edit completed.`, true);
  };
  const liveBoundaries=()=>state.entities.filter(entity=>state.commandSelectionIds.includes(entity.id)&&visible(entity));
  const pickEditingTarget = (rawPoint,requestedId) => {
    if(['TRIM','EXTEND'].includes(state.command))return applyTrimPick(rawPoint,{entityId:requestedId});
    const p = point(rawPoint), entityId = requestedId??hitTest(state.entities.filter(editable), p, 8 / state.viewport.scale,state);
    const target = state.entities.find(entity => entity.id === entityId);
    if (!target||!editable(target)) return result(false, 'No editable object at that point.');
    if (state.command === 'OFFSET') {
      if (!OFFSET_TYPES.includes(target.type)) return result(false, 'OFFSET supports LINE, ARC, CIRCLE, RECTANG and straight PLINE.');
      if (hasPolylineArcs(target)) return result(false, 'OFFSET does not yet accept polylines with arc segments; EXPLODE the polyline first.');
      state.commandData.offsetSource = clone(target); state.commandPhase = 'side'; state.commandData.targetKind = 'point';
      offsetSidePrompt(); return result(true, 'OFFSET object accepted.');
    }
    return applyTrimPick(rawPoint,{entityId:requestedId});
  };
  let trimViewOverride=null;
  const trimViewContext=()=>JSON.stringify([state.activeSpace,state.activeLayoutId,state.activeViewportId,state.workspace,state.camera3d]);
  const trimCommand=()=>['TRIM','EXTEND'].includes(state.command);
  const trimOptions=()=>{
    if(state.settings.trimProject==='view'&&state.workspace==='3d'&&state.camera3d.projection==='perspective')throw Error('TRIM Project View requires an orthographic view; perspective projection is not supported.');
    const camera=state.camera3d,rad=Math.PI/180,yaw=camera.yaw*rad,pitch=camera.pitch*rad,roll=(camera.roll??0)*rad,right={x:-Math.sin(yaw),y:Math.cos(yaw),z:0},up={x:-Math.cos(yaw)*Math.sin(pitch),y:-Math.sin(yaw)*Math.sin(pitch),z:Math.cos(pitch)},view={right:{x:right.x*Math.cos(roll)+up.x*Math.sin(roll),y:right.y*Math.cos(roll)+up.y*Math.sin(roll),z:right.z*Math.cos(roll)+up.z*Math.sin(roll)},up:{x:up.x*Math.cos(roll)-right.x*Math.sin(roll),y:up.y*Math.cos(roll)-right.y*Math.sin(roll),z:up.z*Math.cos(roll)-right.z*Math.sin(roll)}},paper=state.activeSpace==='paper',top={right:{x:1,y:0,z:0},up:{x:0,y:1,z:0}},override=trimViewOverride?.context===trimViewContext()?trimViewOverride.basis:null;
    return{project:state.settings.trimProject,edgeExtend:state.settings.trimEdgeExtend,plane:paper?presetUCS('XY'):state.ucs,view:paper?top:override??(state.workspace==='2d'?top:view)};
  };
  const trimPrompt=()=>{
    state.commandPhase='target';state.commandData.targetKind='object';
    state.prompt=state.commandData.trimErase?`${state.command} Select objects to erase or [Undo] <return>:`:`${state.command} Select object to ${state.command.toLowerCase()} or shift-select to ${state.command==='TRIM'?'extend':'trim'} [cuTting edges/Fence/Crossing/mOde/Project/${state.settings.trimExtendMode==='standard'?'Edge/':''}eRase/Undo] <finish>:`;
  };
  const trimBoundaryPrompt=()=>{state.commandPhase='selection';state.commandData.targetKind='object';state.prompt=`${state.command} Select cutting edges or [Add/Remove/Fence/Crossing/mOde/Project] <select all>:`;};
  const restoreTrimOption=()=>{const previous=state.commandData.trimOptionReturn;delete state.commandData.trimOptionReturn;if(previous?.phase==='selection')trimBoundaryPrompt();else if(previous&&['trim-fence','trim-crossing-first','trim-crossing-second'].includes(previous.phase)){state.commandPhase=previous.phase;state.commandData.targetKind=previous.targetKind;state.prompt=previous.prompt;}else trimPrompt();};
  const trimBoundaryEntities=sources=>sources.flatMap(source=>source.type==='INSERT'?trimBoundaryEntities(visibleInsertEntities(source,state)):source.type==='HATCH'?trimBoundaryEntities([{...source.boundary,id:source.id,layer:source.layer}]):['LINE','ARC','CIRCLE','PLINE','RECTANG','POLY3D'].includes(source.type)?[source]:[]);
  const unsupportedTrimBoundaryKinds=sources=>[...new Set(sources.flatMap(source=>source.type==='INSERT'?unsupportedTrimBoundaryKinds(visibleInsertEntities(source,state)):source.type==='HATCH'?unsupportedTrimBoundaryKinds([source.boundary]):['ELLIPSE','SPLINE','ARC3D','CIRCLE3D'].includes(source.type)?[source.type]:[]))];
  // Implicit selectors must retain unsupported curves for validation rather than
  // presenting a silently filtered subset as the complete boundary selection.
  const trimBoundaryCandidate=source=>trimBoundaryEntities([source]).length>0||unsupportedTrimBoundaryKinds([source]).length>0;
  const trimBoundaries=()=>trimBoundaryEntities(state.commandData.trimAll?state.entities.filter(visible):state.entities.filter(entity=>state.commandSelectionIds.includes(entity.id)&&visible(entity)));
  const acceptTrimBoundaries=()=>{
    const selected=state.selectionIds.map(value=>objectById(value));
    if(selected.some(object=>!object||!visible(object)))return result(false,'Every selected cutting boundary must still be visible and available.');
    const unsupported=unsupportedTrimBoundaryKinds(selected);if(unsupported.length)return result(false,`Selected cutting boundaries contain unsupported ${unsupported.join(', ')} curves. Select only supported cutting edges; no boundary was approximated.`);
    if(selected.some(object=>!trimBoundaryEntities([object]).length))return result(false,'Cutting boundaries support straight paths, finite circles/arcs, hatch boundaries and visible flat block geometry. Unsupported boundaries were not approximated.');
    state.commandData.trimAll=selected.length===0;state.commandSelectionIds=selected.map(object=>object.id);state.selectionIds=[];state.commandData.trimErase=false;delete state.commandData.quickFenceStart;trimPrompt();return result(true,state.commandData.trimAll?'All visible supported objects are cutting boundaries.':`${selected.length} cutting boundaries accepted.`);
  };
  const validateTrimFragments=fragments=>{for(const entity of fragments){if(entity.type==='LINE')lineBasis(entity);else if(entity.type==='ARC')validateArc(entity);else if(entity.type==='PLINE')validatePolyline(entity.points,entity.closed);else if(entity.type==='POLY3D')validatePolyline3D(entity.points,entity.closed);else throw Error('Unsupported trim fragment.');}};
  const commitTrimFragments=(source,fragments,{localRecord=true}={})=>{
    validateTrimFragments(fragments);const replacements=fragments.map((fragment,index)=>({...fragment,id:index===0?source.id:id()}));
    if(replacements.length===1&&JSON.stringify(replacements[0])===JSON.stringify(source))return result(false,`${state.command} would not alter that object.`);
    check3DResources(replacements,[source.id]);const before=localRecord?snapshot():null;state.entities=state.entities.flatMap(entity=>entity.id===source.id?replacements:[entity]);
    if(state.commandSelectionIds.includes(source.id))state.commandSelectionIds.push(...replacements.slice(1).map(entity=>entity.id));if(localRecord)editingSteps.push(before);validateSelection();return{...result(true,`${state.command} edit completed.`,true),entityIds:replacements.map(entity=>entity.id)};
  };
  const trimTargetAt=(rawPoint,requestedId)=>{const p=point3(rawPoint),entityId=requestedId??hitTest(state.entities.filter(editable),p,8/(state.activeSpace==='paper'?state.paperViewport.scale:state.viewport.scale),state);return state.entities.find(entity=>entity.id===entityId);};
  const trimProposal=(source,rawPoint,{extend=false,erase=false}={})=>{
    if(erase||state.commandData.trimErase)return[];
    if(state.commandData.trimAll){
      const unsupported=unsupportedTrimBoundaryKinds(state.entities.filter(entity=>entity.id!==source.id&&visible(entity)));
      if(unsupported.length)throw Error(`The all-boundary result is ambiguous because visible ${unsupported.join(', ')} cutting curves are unsupported. Select explicit supported cutting edges or use Erase; the drawing is unchanged.`);
    }
    const extending=state.command==='EXTEND'?!extend:extend;
    try{return trimEntityGeometry(source,trimBoundaries(),rawPoint,{...trimOptions(),extend:extending});}
    catch(error){
      if(!extending&&state.settings.trimExtendMode==='quick'&&/^No (cutting edge|distinct cutting interval)/.test(error.message))return[];throw error;
    }
  };
  const applyTrimPick=(rawPoint,options={})=>{
    if(!trimCommand()||state.commandPhase!=='target')return result(false,'TRIM/EXTEND is not requesting a target.');
    const p=point3(rawPoint);
    if(state.commandData.quickFenceStart&&!options.entityId){const first=state.commandData.quickFenceStart;delete state.commandData.quickFenceStart;return applyTrimFence([first,p],options);}
    const source=trimTargetAt(p,options.entityId);
    if(!source){if(state.settings.trimExtendMode==='quick'&&!options.entityId){state.commandData.quickFenceStart=p;state.prompt=`${state.command} Specify second fence point or [Undo]:`;return result(true,'First automatic fence point accepted.');}return result(false,'No editable object at that point.');}
    if(!editable(source))return result(false,'The target must be visible, unlocked and ordinary editable geometry.');
    const fragments=trimProposal(source,p,options),response=commitTrimFragments(source,fragments,options);state.lastPoint={...p};trimPrompt();return response;
  };
  const applyTrimFence=(rawPoints,options={})=>{
    if(!trimCommand()||!['target','trim-fence','trim-crossing-first','trim-crossing-second'].includes(state.commandPhase))return result(false,'TRIM/EXTEND is not requesting a fence or target.');
    if(state.workspace==='3d'&&state.camera3d.projection==='perspective')throw Error('TRIM fence/crossing selection requires an orthographic view; use individual None/UCS picks in perspective.');
    if(!Array.isArray(rawPoints)||rawPoints.length<2||rawPoints.length>4096)throw Error('Fence requires 2..4096 points.');
    let points=rawPoints.map(point3);const selectionOptions={...trimOptions(),project:'view'},projection=trimProjection(selectionOptions);
    if(options.crossing){const first=points[0],a=projection.point(first),b=projection.point(points.at(-1));if(a.x===b.x||a.y===b.y)throw Error('Crossing needs two distinct projected rectangular corners.');const u=projection.right,v=projection.up,normal={x:u.y*v.z-u.z*v.y,y:u.z*v.x-u.x*v.z,z:u.x*v.y-u.y*v.x},depth=first.x*normal.x+first.y*normal.y+first.z*normal.z,lift=p=>({x:u.x*p.x+v.x*p.y+normal.x*depth,y:u.y*p.x+v.y*p.y+normal.y*depth,z:u.z*p.x+v.z*p.y+normal.z*depth});points=[a,{x:a.x,y:b.y},b,{x:b.x,y:a.y},a].map(lift);const projected=points.map(projection.point),area=projected.slice(0,-1).reduce((sum,p,i)=>sum+p.x*projected[i+1].y-projected[i+1].x*p.y,0);if(area>0)points=[points[0],...points.slice(1,-1).reverse(),points[0]];}
    const selectingBoundaries=state.commandData.trimFenceBoundaries===true,targets=state.entities.filter(selectingBoundaries?selectable:editable);
    if(selectingBoundaries){const unsupported=unsupportedTrimBoundaryKinds(targets);if(unsupported.length){state.commandPoints=[];delete state.commandData.trimFenceBoundaries;trimBoundaryPrompt();return result(false,`${options.crossing?'Crossing':'Fence'} cutting-edge selection is ambiguous because visible ${unsupported.join(', ')} curves are unsupported. Select explicit supported cutting edges; the previous selection and drawing are unchanged.`);}}
    const shapes=selectingBoundaries?targets.flatMap(source=>trimBoundaryEntities([source]).map(shape=>({...shape,id:source.id}))):targets,hits=trimFenceHits(shapes,points,selectionOptions);
    if(options.crossing){const a=projection.point(points[0]),b=projection.point(points[2]),minX=Math.min(a.x,b.x),maxX=Math.max(a.x,b.x),minY=Math.min(a.y,b.y),maxY=Math.max(a.y,b.y);for(const source of targets.filter(entity=>selectingBoundaries?trimBoundaryEntities([entity]).length:TRIM_TARGET_TYPES.includes(entity.type))){if(hits.some(hit=>hit.id===source.id))continue;const candidate=entityPoints(source,state)[0],q=candidate&&projection.point(candidate);if(q&&q.x>=minX&&q.x<=maxX&&q.y>=minY&&q.y<=maxY)hits.push({id:source.id,point:candidate,order:Infinity});}}
    if(selectingBoundaries){const selected=[...new Set(hits.map(hit=>hit.id))];state.commandPoints=[];delete state.commandData.trimFenceBoundaries;trimBoundaryPrompt();editor.select(selected,{add:true});return result(true,`${selected.length} cutting boundaries found.`);}
    const before=snapshot(),steps=editingSteps.length,ids=[...state.commandSelectionIds],selection=[...state.selectionIds],revision=state.revision,descendants=new Map(targets.map(target=>[target.id,[target.id]]));let changes=0;
    try{
      for(const hit of hits){const candidates=state.entities.filter(entity=>(descendants.get(hit.id)||[]).includes(entity.id)&&editable(entity));let source=null;for(const candidate of candidates){const magnitude=entityPoints(candidate,state).reduce((maximum,p)=>Math.max(maximum,Math.abs(p.x),Math.abs(p.y),Math.abs(p.z??0)),1),tolerance=Number.EPSILON*128*magnitude;if(trimTargetDistance(candidate,hit.point,trimOptions())<=tolerance){source=candidate;break;}}if(!source)continue;
        let fragments;try{fragments=trimProposal(source,hit.point,options);}catch(error){if(/^No (cutting edge|distinct cutting interval|boundary intersects)|^Pick the portion/.test(error.message))continue;throw error;}
        const response=commitTrimFragments(source,fragments,{localRecord:false});if(response.changed){changes++;descendants.set(hit.id,[...(descendants.get(hit.id)||[]).filter(value=>value!==source.id),...response.entityIds]);}
      }
      if(changes)editingSteps.push(before);state.commandPoints=[];delete state.commandData.quickFenceStart;trimPrompt();return result(true,`${changes} ${state.command} fence edit${changes===1?'':'s'} completed.`,changes>0);
    }catch(error){restore(before);state.selectionIds=selection;state.revision=revision;editingSteps.length=steps;state.commandSelectionIds=ids;throw error;}
  };
  const executeTrim=(inputText,token)=>{
    if(state.commandPhase==='trim-mode'){if(!['Q','QUICK','S','STANDARD',''].includes(token))return result(false,'Choose Quick or Standard.');if(token)editor.updateDraftingSettings({trimExtendMode:['Q','QUICK'].includes(token)?'quick':'standard'});state.selectionIds=[];state.commandData.trimErase=false;delete state.commandData.quickFenceStart;delete state.commandData.trimFenceBoundaries;state.commandPoints=[];if(state.settings.trimExtendMode==='standard'){state.commandData.trimAll=false;trimBoundaryPrompt();}else{state.commandData.trimAll=true;state.commandSelectionIds=[];trimPrompt();}return result(true,`${state.settings.trimExtendMode} mode selected.`);}
    if(state.commandPhase==='trim-project'){const values={N:'none',NONE:'none',U:'ucs',UCS:'ucs',V:'view',VIEW:'view'};if(token&&!values[token])return result(false,'Choose None, UCS or View.');if(values[token]==='view'&&state.workspace==='3d'&&state.camera3d.projection==='perspective')return result(false,'TRIM Project View requires an orthographic view. Choose None/UCS or change the view.');if(token)editor.updateDraftingSettings({trimProject:values[token]});restoreTrimOption();return result(true,`Project ${state.settings.trimProject} selected.`);}
    if(state.commandPhase==='trim-edge'){if(token&&!['E','EXTEND','N','NO','NOEXTEND','NO EXTEND'].includes(token))return result(false,'Choose Extend or No extend.');if(token)editor.updateDraftingSettings({trimEdgeExtend:['E','EXTEND'].includes(token)});restoreTrimOption();return result(true,`Implied cutting edges ${state.settings.trimEdgeExtend?'enabled':'disabled'}.`);}
    if(state.commandPhase==='selection'&&typeof inputText==='string'&&objectById(inputText))return editor.select([inputText],{add:true});
    if(['F','FENCE','C','CROSSING'].includes(token)){const crossing=['C','CROSSING'].includes(token);state.commandData.trimFenceBoundaries=state.commandPhase==='selection';state.commandPhase=crossing?'trim-crossing-first':'trim-fence';state.commandPoints=[];state.commandData.targetKind='point';state.prompt=`${state.command} Specify first ${crossing?'crossing corner':'fence point'}:`;return result(true,`${crossing?'Crossing':'Fence'} selection started.`);}
    if(['O','MO','MODE'].includes(token)){state.commandPhase='trim-mode';state.commandData.targetKind='none';state.prompt=`${state.command} Enter [Quick/Standard] <${state.settings.trimExtendMode}>:`;return result(true,'Choose the trim/extend mode.');}
    if(['P','PROJECT'].includes(token)){state.commandData.trimOptionReturn={phase:state.commandPhase,prompt:state.prompt,targetKind:state.commandData.targetKind};state.commandPhase='trim-project';state.commandData.targetKind='none';state.prompt=`${state.command} Enter projection [None/UCS/View] <${state.settings.trimProject}>:`;return result(true,'Choose projection.');}
    if(['E','EDGE'].includes(token)&&state.settings.trimExtendMode==='standard'){state.commandData.trimOptionReturn={phase:state.commandPhase,prompt:state.prompt,targetKind:state.commandData.targetKind};state.commandPhase='trim-edge';state.commandData.targetKind='none';state.prompt=`${state.command} Enter implied edge [Extend/No extend] <${state.settings.trimEdgeExtend?'Extend':'No extend'}>:`;return result(true,'Choose implied cutting edges.');}
    if(['U','UNDO'].includes(token)){delete state.commandData.quickFenceStart;return editingUndo();}
    if(state.commandPhase==='selection'){if(inputText==='')return acceptTrimBoundaries();if(['A','ADD','R','REMOVE'].includes(token)){state.commandData.trimRemoving=['R','REMOVE'].includes(token);return result(true,state.commandData.trimRemoving?'Remove cutting boundaries from the selection.':'Add cutting boundaries to the selection.');}if(['ALL','SELECT ALL'].includes(token))return editor.select(state.entities.filter(entity=>selectable(entity)&&trimBoundaryCandidate(entity)).map(entity=>entity.id),{add:true});if(['LAST','L'].includes(token)){const source=state.entities.filter(entity=>selectable(entity)&&trimBoundaryCandidate(entity)).at(-1);return source?editor.select([source.id],{add:true}):result(false,'No cutting-boundary candidates available.');}if(typeof inputText==='string'&&objectById(inputText))return editor.select([inputText],{add:true});return editor.submitPoint(parseCoordinate(inputText,state.lastPoint));}
    if(['T','CUTTING','CUTTING EDGES','CUTTINGEDGES'].includes(token)){trimBoundaryPrompt();state.commandData.trimAll=false;state.commandData.trimRemoving=false;state.selectionIds=[];delete state.commandData.quickFenceStart;return result(true,'Select additional cutting boundaries.');}
    if(['R','ERASE'].includes(token)){state.commandData.trimErase=true;trimPrompt();return result(true,'Select ordinary editable objects to erase; Enter returns to trim.');}
    if(inputText===''){if(state.commandPhase==='trim-fence')return applyTrimFence(state.commandPoints);if(state.commandData.trimErase){state.commandData.trimErase=false;trimPrompt();return result(true,'Erase selection ended.');}state.selectionIds=[];return finish(`${state.command} completed.`);}
    return editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
  };
  const matchPropSettings={color:true,layer:true,linetype:true,lineweight:true,text:true,dimension:true};
  // OFFSETDIST for this drawing session: the last distance, or Through.
  let offsetMemory=null,lastDimensionId=null;
  const offsetDistancePrompt=()=>{state.prompt=`OFFSET Specify offset distance or [Through]${offsetMemory===null?'':` <${offsetMemory==='through'?'Through':formatLength(offsetMemory,state.settings)}>`}:`;};
  const offsetSidePrompt=()=>{state.prompt=state.commandData.through?'OFFSET Specify through point:':'OFFSET Specify point on side to offset:';};
  const offsetDistanceFor=(source,p)=>{if(!state.commandData.through)return state.commandData.distance;const d=offsetThroughDistance(source,p);if(!finite(d)||d<=0)throw new Error('Pick a through point away from the object.');return d;};
  const startCommand = command => {
    if(state.activeSpace==='paper'&&DRAW3D.has(command))return result(false,'Activate model space before constructing 3D geometry.');
    const plane=editor.getConstructionPlane(),spatial=state.activeSpace!=='paper'&&(state.settings.constructionPlane!=='XY'||Object.values(plane.origin).some(n=>n!==0));
    if(spatial&&['ELLIPSE','SPLINE','HATCH','FILLET','CHAMFER','STRETCH','BLOCK','INSERT','TEXT','MTEXT','LEADER',...DIM_COMMANDS,...DIM_CHAIN_COMMANDS].includes(command))return result(false,'This command uses World XY geometry; restore UCS World and zero elevation, or use spatial paths and mesh construction.');
    validateSelection();
    state.command = command;
    state.commandPhase = null; state.commandData = {}; state.commandSelectionIds = [];
    state.commandPoints = [];
    transactionBefore = snapshot();
    transactionIds = []; transformSources = []; extrusionSurfacePlans = []; copyBatches = []; editingSteps = [];
    if(DIM_CHAIN_COMMANDS.has(command))return dimChainStart();
    if(command==='MATCHPROP'){const preselected=state.selectionIds.length===1?objectById(state.selectionIds[0]):null;state.commandData.targetKind='object';if(preselected&&selectable(preselected)&&!preselected.id.startsWith(ARCHITECTURE_PREFIX)){state.commandData.matchSource=clone(preselected);matchPropTargetPrompt();return result(true,`Source ${preselected.type} accepted.`);}state.selectionIds=[];state.commandPhase='match-source';state.prompt='MATCHPROP Select source object:';return result(true,'Pick the object whose properties to copy.');}
    if(command==='PICKADD'){state.commandPhase='trim-system-variable';state.commandData.targetKind='none';state.prompt=`PICKADD Enter new value for PICKADD <${userPickAdd}>:`;return result(true,'0 replaces the selection on each pick; 1 or 2 adds, and Shift removes.');}
    if(['TRIMEXTENDMODE','EDGEMODE','PROJMODE'].includes(command)){state.commandPhase='trim-system-variable';state.commandData.targetKind='none';state.prompt=`${command} Enter ${command==='PROJMODE'?'0(None), 1(UCS) or 2(View)':'0 or 1'}:`;return result(true,'Change the drawing trim/extend preference.');}
    if(['TRIM','EXTEND'].includes(command)){
      state.commandData={targetKind:'object',trimAll:state.settings.trimExtendMode==='quick',trimErase:false,threeD:state.activeSpace!=='paper'};
      if(state.settings.trimExtendMode==='quick'&&!state.selectionIds.length){trimPrompt();return result(true,`${command} Quick mode: all visible supported objects are boundaries.`);}
      trimBoundaryPrompt();if(state.selectionIds.length)return acceptTrimBoundaries();return result(true,`${command} Standard boundary selection.`);
    }
    if(['LINE','PLINE','RECTANG','CIRCLE','ARC',...DRAW3D].includes(command)){state.commandData.plane=clone(plane);state.commandData.spatial=spatial;if(spatial)state.commandData.threeD=true;}
    if(command==='IMAGEFRAME'){state.commandPhase='image-frame';state.commandData.targetKind='none';state.prompt=`IMAGEFRAME Enter0(hidden),1(display and plot),or2(display only) <${state.rasterSettings?.frame??0}>:`;return result(true,'Change drawing-wide image frame policy.');}
    if(command==='LAYOUT'){state.commandPhase='layout-option';state.commandData.targetKind='none';state.prompt='LAYOUT Enter [New/Set/Delete/Rename]:';return result(true,'Manage named paper layouts.');}
    if(command==='MVIEW'){if(state.activeSpace!=='paper'){idle();return result(false,'Enter paper space before creating a model viewport.');}state.commandPhase='viewport-first';state.commandData.targetKind='point';state.prompt='MVIEW Specify first paper corner or [Polygonal/Object] (mm):';return result(true,'Create a rectangular or simple polygonal scaled model viewport.');}
    if(command==='UCS'){state.commandPhase='ucs-choice';state.commandData.targetKind='none';state.prompt='UCS Enter [World/XY/XZ/YZ/3point/Face] <World>:';return result(true,'Choose an orthonormal world, three-point or mesh-face construction plane.');}
    if (command === 'COPY') state.commandData = { copyMode: 'multiple', copyCount: 0 };
    if(command==='ELLIPSE'){state.selectionIds=[];state.commandPhase='axis-first';state.commandData.targetKind='point';state.prompt='ELLIPSE Specify first axis endpoint or [Arc/Center]:';return result(true,'ELLIPSE started.');}
    if(command==='SPLINE'){state.selectionIds=[];state.commandPhase='control-point';state.commandData.targetKind='point';state.prompt='SPLINE Specify control vertex (open cubic CV method):';return result(true,'SPLINE uses actual cubic control vertices, not fit-point interpolation.');}
    if(command==='HATCH'){state.selectionIds=[];state.commandPhase='pattern';state.commandData={targetKind:'none',pattern:'solid',angle:0,spacing:10};state.prompt='HATCH Enter [Solid/Parallel] <Solid>:';return result(true,'Choose a bounded original hatch pattern.');}
    if(command==='FILLET'||command==='CHAMFER'){state.selectionIds=[];state.commandPhase=command==='FILLET'?'radius':'distance-first';state.commandData.targetKind='none';state.prompt=command==='FILLET'?'FILLET Specify nonnegative radius:':'CHAMFER Specify first nonnegative distance:';return result(true,`${command} supports two picked LINEs with trim/extend.`);}
    if(command==='STRETCH'){state.selectionIds=[];state.commandPhase='window-first';state.commandData.targetKind='point';state.prompt='STRETCH Specify first crossing-window corner:';return result(true,'Specify one crossing window to retain outside vertices.');}
    if(command==='BLOCK'||command==='INSERT'){state.commandPhase='name';state.commandData.targetKind='none';state.prompt=`${command} Enter block name:`;return result(true,`${command} uses persistent flat block definitions.`);}
    if(DRAW3D.has(command)){
      state.selectionIds=[];state.commandData={...state.commandData,targetKind:'point',threeD:true};state.commandPhase=command==='BOX'?'first-corner':command==='3DPOLY'?'poly-point':'center';
      state.prompt=command==='BOX'?'BOX Specify first corner (X,Y,Z):':command==='3DPOLY'?'3DPOLY Specify first point (X,Y,Z):':`${command} Specify center (X,Y,Z):`;return result(true,`${command} started.`);
    }
    if(command==='3DORBITCTR'){state.commandPhase='orbit-center';state.commandData={targetKind:'point',threeD:true};state.prompt='3DORBITCTR Specify orbit center (X,Y,Z):';return result(true,'Specify an explicit 3D orbit target.');}
    if(command==='VPOINT'){state.commandPhase='view-vector';state.commandData={targetKind:'none',threeD:true};state.prompt='VPOINT Specify nonzero XYZ view direction:';return result(true,'Specify an XYZ vector from the target toward the viewer.');}
    if(command==='PLAN'){state.commandPhase='plan-choice';state.commandData.targetKind='none';state.prompt='PLAN Enter [Current/World] <Current>:';return result(true,'View perpendicular to the current UCS or World.');}
    if(command==='LEADER'){const dim=state.dimStyles.find(s=>s.name===state.currentDimStyle);state.selectionIds=[];state.commandPhase='leader-point';state.commandData={targetKind:'point',style:dim.textStyle,height:dim.textHeight*dim.scale,arrowSize:dim.arrowSize*dim.scale,arrowType:dim.arrowType??'closed-filled'};state.prompt='LEADER Specify arrow point:';return result(true,'Create a straight leader with a single-line text landing.');}
    if(command==='TEXT'||command==='MTEXT'){
      const style=state.textStyles.find(style=>style.name===state.currentTextStyle);state.selectionIds=[];
      state.commandData={style:style.name,height:style.defaultHeight,rotation:style.defaultRotation,targetKind:'point'};
      state.commandPhase=command==='TEXT'?'position':'first-corner';state.prompt=command==='TEXT'?'TEXT Specify insertion point:':'MTEXT Specify first corner:';return result(true,`${command} started.`);
    }
    if(DIM_COMMANDS.has(command)){
      state.selectionIds=[];state.commandPhase=command==='DIMANGULAR'?'vertex':['DIMRADIUS','DIMDIAMETER'].includes(command)?'object':'origin-first';state.commandData={style:state.currentDimStyle,targetKind:state.commandPhase==='object'?'object':'point'};
      state.prompt=command==='DIMANGULAR'?'DIMANGULAR Specify angle vertex:':state.commandPhase==='object'?`${command} Select a CIRCLE:`:`${command} Specify first extension origin:`;return result(true,`${command} started.`);
    }
    if(['DIST','ID','AREA'].includes(command)){
      state.selectionIds=[];state.commandPhase='measure-point';state.commandData.targetKind='point';state.prompt=`${command} Specify ${command==='ID'?'point':'first point'}:`;return result(true,`${command} started.`);
    }
    if(command==='LIST'){
      if(state.selectionIds.length)return finishList(state.selectionIds);
      state.commandPhase='selection';state.commandData.targetKind='object';state.prompt='LIST Select objects, then press Enter:';
      return result(true,'LIST started. Select objects.');
    }
    if(command==='COPYBASE') {
      state.commandPhase='base';state.commandData.targetKind='point';state.prompt='COPYBASE Specify base point:';
      return result(true,'Specify the clipboard base point before selecting objects.');
    }
    if (SELECT_COMMANDS.has(command)) {
      state.commandPhase = 'selection'; state.prompt = `${command} Select objects, then press Enter:`;
      if (state.selectionIds.length) return acceptTransformSelection();
      return result(true, `${command} started. Select objects.`);
    }
    state.selectionIds = [];
    if (command === 'PASTECLIP') {
      if (!clipboard) { idle(); return result(false, 'The geometry clipboard is empty.'); }
      state.commandPhase = 'target'; state.commandData.targetKind = 'point'; state.prompt = 'PASTECLIP Specify insertion point:';
      return result(true, 'Specify clipboard insertion point.');
    }
    if (command === 'OFFSET') {
      state.commandPhase = 'distance'; state.commandData.targetKind = 'none'; offsetDistancePrompt();
      return result(true, 'Enter a positive offset distance, or Through.');
    }
    if(command==='ARC'){state.commandPhase='arc-first';state.commandData.targetKind='point';state.prompt='ARC Specify start point:';}
    else if (command === 'CIRCLE') { state.commandPhase = 'center'; state.prompt = 'CIRCLE Specify center point:'; }
    else state.prompt = ['LINE', 'PLINE'].includes(command) ? `${command} Specify first point:` : 'RECTANG Specify first corner:';
    return result(true, `${command} started.`);
  };

  // PLINE Arc, Width and Halfwidth for World XY polylines. commandData.bulges
  // runs parallel to commandPoints: bulges[i] belongs to the segment leaving
  // vertex i. Width is one constant width for the whole polyline.
  const PLINE_ARC_PROMPT='PLINE Specify endpoint of arc or [Angle/CEnter/CLose/Direction/Halfwidth/Line/Radius/Second pt/Undo/Width]:';
  const plineFlat=()=>state.command==='PLINE'&&!state.commandData.spatial;
  const plinePrompt=()=>{
    const d=state.commandData;d.plineStep=null;d.targetKind='point';
    state.prompt=d.plineMode==='arc'?PLINE_ARC_PROMPT:`PLINE Specify next point or [Arc${state.commandPoints.length>2?'/Close':''}/Halfwidth/Length/Undo/Width]:`;
  };
  const plineStep=(step,prompt)=>{state.commandData.plineStep=step;state.prompt=`PLINE ${prompt}`;};
  const plineSync=()=>{
    const d=state.commandData,points=clone(state.commandPoints),bulges=(d.bulges??[]).slice(0,points.length);while(bulges.length<points.length)bulges.push(0);bulges[points.length-1]=0;d.bulges=bulges;
    let polyline=state.entities.find(entity=>entity.id===transactionIds[0]);
    if(points.length<2){if(polyline)state.entities=state.entities.filter(entity=>entity.id!==polyline.id);transactionIds=[];return;}
    const next={type:'PLINE',points,closed:false,layer:state.currentLayer,...(bulges.some(bulge=>bulge!==0)?{bulges:[...bulges]}:{}),...(d.plineWidth?{width:d.plineWidth}:{})};
    validatePolyline(points,false);validatePolylineExtras(next);check3DResources([next],transactionIds);
    if(!polyline){polyline={id:id(),...next};state.entities.push(polyline);transactionIds.push(polyline.id);}
    else{polyline.points=points;delete polyline.bulges;delete polyline.width;Object.assign(polyline,next.bulges?{bulges:next.bulges}:{},next.width?{width:next.width}:{});}
  };
  // Direction of travel at the last vertex: the end tangent of the last
  // segment, or of the previous polyline's last segment, else +X.
  const plineTangent=()=>{
    const points=state.commandPoints,n=points.length;if(n<2)return state.commandData.plineStartTangent??{x:1,y:0};
    const a=points[n-2],b=points[n-1],bulge=state.commandData.bulges?.[n-2]??0,chord=Math.atan2(b.y-a.y,b.x-a.x)+2*Math.atan(bulge);return{x:Math.cos(chord),y:Math.sin(chord)};
  };
  const tangentBulge=(start,end,tangent)=>{
    const c={x:end.x-start.x,y:end.y-start.y},phi=Math.atan2(tangent.x*c.y-tangent.y*c.x,tangent.x*c.x+tangent.y*c.y);
    if(Math.PI-Math.abs(phi)<1e-9)throw new Error('The arc endpoint cannot lie straight behind the tangent direction.');return Math.tan(phi/2);
  };
  const plineAddVertex=(p,bulge=0)=>{
    const previous=state.commandPoints.at(-1);if(samePoint(previous,p))throw new Error('Adjacent PLINE vertices must differ.');
    const d=state.commandData,savedPoints=clone(state.commandPoints),savedBulges=[...(d.bulges??[])];
    d.bulges=[...savedBulges.slice(0,state.commandPoints.length-1),bulge,0];state.commandPoints.push(p);
    try{plineSync();}catch(error){state.commandPoints=savedPoints;d.bulges=savedBulges;throw error;}
    state.lastPoint={...p};plinePrompt();return result(true,bulge?'PLINE arc segment added.':'PLINE segment added.',true);
  };
  const plineClose=()=>{
    const d=state.commandData,points=state.commandPoints;if(points.length<(d.plineMode==='arc'?2:3))return result(false,'Close requires at least three PLINE vertices, or two in Arc mode.');
    const first=points[0],last=points.at(-1),bulges=[...d.bulges];let vertices=clone(points);
    if(samePoint(first,last)){vertices.pop();bulges.pop();}else bulges[vertices.length-1]=d.plineMode==='arc'?tangentBulge(last,first,plineTangent()):0;
    const polyline=state.entities.find(entity=>entity.id===transactionIds[0]),closed={...polyline,points:vertices,closed:true};delete closed.bulges;if(bulges.some(bulge=>bulge!==0))closed.bulges=bulges.slice(0,vertices.length);
    validatePolyline(vertices,true);validatePolylineExtras(closed);check3DResources([closed],[polyline.id]);Object.keys(polyline).forEach(key=>delete polyline[key]);Object.assign(polyline,closed);state.lastPoint={...vertices[0]};return finish('PLINE closed.');
  };
  const plineDistance=(inputText,p)=>p?Math.hypot(p.x-state.commandPoints.at(-1).x,p.y-state.commandPoints.at(-1).y):lengthScalar(inputText);
  const plineAngle=(inputText,p)=>{if(p){const last=state.commandPoints.at(-1);return Math.atan2(p.y-last.y,p.x-last.x)*180/Math.PI;}return angleScalar(inputText);};
  // The endpoint and bulge the current arc option gives for point p.
  const plineArcTarget=p=>{
    const d=state.commandData,start=state.commandPoints.at(-1),step=d.plineStep;
    if(step==='arc-angle-end')return{end:p,bulge:Math.tan(d.plineAngle*Math.PI/720)};
    if(step==='arc-angle-center'){if(samePoint(p,start))throw new Error('The arc center must differ from the start point.');const [cos,sin]=angleBasis(d.plineAngle),v={x:start.x-p.x,y:start.y-p.y};return{end:point({x:p.x+v.x*cos-v.y*sin,y:p.y+v.x*sin+v.y*cos}),bulge:Math.tan(d.plineAngle*Math.PI/720)};}
    if(step==='arc-direction-end')return{end:p,bulge:tangentBulge(start,p,d.plineDirection)};
    if(step==='arc-center-end'){
      const c=d.plineCenter,r=Math.hypot(start.x-c.x,start.y-c.y),a0=Math.atan2(start.y-c.y,start.x-c.x),a1=Math.atan2(p.y-c.y,p.x-c.x);if(samePoint(p,c))throw new Error('The endpoint direction must differ from the center.');let sweep=a1-a0;while(sweep<=0)sweep+=2*Math.PI;
      return{end:point({x:c.x+r*Math.cos(a1),y:c.y+r*Math.sin(a1)}),bulge:Math.tan(sweep/4)};
    }
    if(step==='arc-radius-end'){
      const chord=Math.hypot(p.x-start.x,p.y-start.y),r=d.plineRadius;if(chord>2*r+1e-12*Math.max(1,r))throw new Error('The endpoint is farther than one diameter from the start point.');
      const magnitude=Math.tan(Math.asin(Math.min(1,chord/(2*r)))/2),tangent=plineTangent(),side=tangent.x*(p.y-start.y)-tangent.y*(p.x-start.x)<0?-1:1;return{end:p,bulge:side*magnitude};
    }
    if(step==='arc-third'){const arc=arcThroughPoints(start,d.plineSecond,p);return{end:p,bulge:Math.tan(arc.sweepAngle*Math.PI/720)};}
    return{end:p,bulge:tangentBulge(start,p,plineTangent())};
  };
  const plineArcEnd=p=>{const target=plineArcTarget(p);return plineAddVertex(target.end,target.bulge);};
  const plinePreview=p=>{
    const d=state.commandData,last=state.commandPoints.at(-1);if(!last)return[];
    const arcStep=['arc-angle-end','arc-angle-center','arc-direction-end','arc-center-end','arc-radius-end','arc-third'].includes(d.plineStep);
    if(d.plineStep&&!arcStep)return d.plineStep==='arc-second'?[{type:'LINE',start:{...last},end:{...p},layer:state.currentLayer}]:[];
    const target=d.plineMode==='arc'||arcStep?plineArcTarget(p):{end:p,bulge:0};if(samePoint(target.end,last))return[];
    return[{type:'PLINE',points:[{...last},target.end],closed:false,layer:state.currentLayer,...(target.bulge?{bulges:[target.bulge,0]}:{}),...(d.plineWidth?{width:d.plineWidth}:{})}];
  };
  const plinePoint=p=>{
    const d=state.commandData,step=d.plineStep;
    if(['width-start','width-end','halfwidth-start','halfwidth-end','length','arc-radius','arc-angle','arc-direction'].includes(step))return plineExecute('',null,p);
    if(step==='arc-center'){if(samePoint(p,state.commandPoints.at(-1)))throw new Error('The arc center must differ from the start point.');d.plineCenter=p;plineStep('arc-center-end','Specify endpoint of arc or [Angle]:');return result(true,'Arc center accepted.');}
    if(['arc-center-angle','arc-radius-angle'].includes(step))return result(false,'Enter the included angle.');
    if(step==='arc-second'){if(samePoint(p,state.commandPoints.at(-1)))throw new Error('The second point must differ from the start point.');d.plineSecond=p;plineStep('arc-third','Specify end point of arc:');return result(true,'Second arc point accepted.');}
    if(d.plineMode==='arc'||step)return plineArcEnd(p);
    return plineAddVertex(p,0);
  };
  // Returns null when the input is not a PLINE option, so the shared
  // handling (Enter to finish, direct distance, coordinates) applies.
  function plineExecute(inputText,token,p=null){
    const d=state.commandData,step=d.plineStep,typed=p===null;
    if(step){
      if(['ESC'].includes(token))return null;
      if(step==='width-start'||step==='halfwidth-start'){
        const half=step==='halfwidth-start',value=typed&&inputText===''?(half?d.plineWidth/2:d.plineWidth):plineDistance(inputText,p);if(!(finite(value)&&value>=0))throw new Error('Width must be zero or positive.');
        d.plineStartWidth=half?value*2:value;plineStep(half?'halfwidth-end':'width-end',`Specify ending ${half?'half-width':'width'} <${value?formatLength(value,state.settings):'0'}>:`);return result(true,'Starting width accepted.');
      }
      if(step==='width-end'||step==='halfwidth-end'){
        const half=step==='halfwidth-end',value=typed&&inputText===''?d.plineStartWidth:(half?2:1)*plineDistance(inputText,p);
        if(!(finite(value)&&value>=0))throw new Error('Width must be zero or positive.');if(Math.abs(value-d.plineStartWidth)>1e-12*Math.max(1,value))throw new Error('Tapered widths are unavailable; enter the same ending width.');
        const before=d.plineWidth;d.plineWidth=value;try{if(state.commandPoints.length>1)plineSync();}catch(error){d.plineWidth=before;throw error;}plinePrompt();return result(true,`PLINE width ${value?formatLength(value,state.settings):'0'}.`,state.commandPoints.length>1);
      }
      if(step==='length'){const length=plineDistance(inputText,p);positive(length,'Line length');const t=plineTangent(),last=state.commandPoints.at(-1);return plineAddVertex(point({x:last.x+t.x*length,y:last.y+t.y*length}),0);}
      if(step==='arc-angle'){const angle=plineAngle(inputText,p);if(!(Math.abs(angle)>0&&Math.abs(angle)<360))throw new Error('Included angle must be nonzero and smaller than 360 degrees.');d.plineAngle=angle;plineStep('arc-angle-end','Specify endpoint of arc or [CEnter]:');return result(true,'Included angle accepted.');}
      if(step==='arc-direction'){const angle=plineAngle(inputText,p),[x,y]=angleBasis(angle);d.plineDirection={x,y};plineStep('arc-direction-end','Specify endpoint of the arc:');return result(true,'Tangent direction accepted.');}
      if(step==='arc-radius'){const radius=plineDistance(inputText,p);positive(radius,'Arc radius');d.plineRadius=radius;plineStep('arc-radius-end','Specify endpoint of arc or [Angle]:');return result(true,'Arc radius accepted.');}
      if(!typed)return null;
      if(step==='arc-angle-end'&&['CE','CENTER'].includes(token)){plineStep('arc-angle-center','Specify center point of arc:');return result(true,'Pick the arc center.');}
      if(step==='arc-center-end'&&['A','ANGLE'].includes(token)){plineStep('arc-center-angle','Specify included angle:');return result(true,'Enter the included angle.');}
      if(step==='arc-center-angle'){
        const angle=angleScalar(inputText);if(!(Math.abs(angle)>0&&Math.abs(angle)<360))throw new Error('Included angle must be nonzero and smaller than 360 degrees.');
        const start=state.commandPoints.at(-1),c=d.plineCenter,[cos,sin]=angleBasis(angle),v={x:start.x-c.x,y:start.y-c.y};return plineAddVertex(point({x:c.x+v.x*cos-v.y*sin,y:c.y+v.x*sin+v.y*cos}),Math.tan(angle*Math.PI/720));
      }
      if(step==='arc-radius-end'&&['A','ANGLE'].includes(token)){plineStep('arc-radius-angle','Specify included angle:');return result(true,'Enter the included angle.');}
      if(step==='arc-radius-angle'){
        const angle=angleScalar(inputText),r=d.plineRadius;if(!(Math.abs(angle)>0&&Math.abs(angle)<360))throw new Error('Included angle must be nonzero and smaller than 360 degrees.');
        const start=state.commandPoints.at(-1),t=plineTangent(),theta=angle*Math.PI/180,chord=2*r*Math.sin(Math.abs(theta)/2),direction=Math.atan2(t.y,t.x)+theta/2;return plineAddVertex(point({x:start.x+chord*Math.cos(direction),y:start.y+chord*Math.sin(direction)}),Math.tan(theta/4));
      }
      if(inputText==='')return result(false,'Pick or enter the requested point, or press Escape.');
      return null;
    }
    if(['U','UNDO'].includes(token)){
      if(state.commandPoints.length<2)return result(false,'No PLINE segment to undo.');
      state.commandPoints.pop();d.bulges=d.bulges.slice(0,state.commandPoints.length);plineSync();state.lastPoint={...state.commandPoints.at(-1)};plinePrompt();return result(true,'Last PLINE segment removed.',true);
    }
    if(!state.commandPoints.length)return['C','CLOSE','CL'].includes(token)?result(false,'Close requires at least three PLINE vertices.'):null;
    if(['W','WIDTH','H','HALFWIDTH'].includes(token)){const half=token.startsWith('H'),current=half?d.plineWidth/2:d.plineWidth;plineStep(half?'halfwidth-start':'width-start',`Specify starting ${half?'half-width':'width'} <${(current?formatLength(current,state.settings):'0')}>:`);return result(true,'Tapered widths are unavailable; one width applies to the whole polyline.');}
    if(d.plineMode==='arc'){
      if(['CL','CLOSE'].includes(token))return plineClose();
      if(['L','LINE'].includes(token)){d.plineMode='line';plinePrompt();return result(true,'Line mode.');}
      if(['A','ANGLE'].includes(token)){plineStep('arc-angle','Specify included angle:');return result(true,'Positive angles run counterclockwise.');}
      if(['CE','CENTER'].includes(token)){plineStep('arc-center','Specify center point of arc:');return result(true,'Pick the arc center.');}
      if(['D','DIRECTION'].includes(token)){plineStep('arc-direction','Specify the tangent direction for the start point of arc:');return result(true,'Pick or enter the start direction.');}
      if(['R','RADIUS'].includes(token)){plineStep('arc-radius','Specify radius of arc:');return result(true,'Enter the arc radius.');}
      if(token==='C')return result(false,'Type CE for a center point or CL to close.');
      if(['S','SECOND','SECONDPT','SECOND PT'].includes(token)){plineStep('arc-second','Specify second point on arc:');return result(true,'Pick a point on the arc.');}
      if(inputText!==''&&scalarInput(inputText))return result(false,'Pick or enter the arc endpoint as a point.');
      return null;
    }
    if(['A','ARC'].includes(token)){d.plineMode='arc';plinePrompt();return result(true,'Arc mode: each arc starts tangent to the last segment.');}
    if(['C','CLOSE'].includes(token))return plineClose();
    if(['L','LENGTH'].includes(token)){plineStep('length','Specify length of line:');return result(true,'The line continues in the current direction.');}
    return null;
  }
  const updateLinePrompt = () => {
    state.prompt = state.commandPoints.length > 2 ? `${state.command} Specify next point or [Close/Undo]:` : `${state.command} Specify next point or [Undo]:`;
  };
  const completeViewport=(points,polygon=false)=>{const boundary=polygon?normalizeViewportBoundary(points):undefined,frame=viewportFrameFromPoints(points),response=commandAPI(()=>editor.addViewport(state.activeLayoutId,frame,{layer:state.currentLayer,...(boundary?{boundary}:{})}));if(response.ok){editor.select([response.object.id]);response.message=polygon?'Polygonal model viewport created; source boundary retained.':'Rectangular model viewport created.';}return response;};
  const viewportFromObject=entityId=>{const source=objectById(entityId);if(source)straightOnly(source,'MVIEW Object');if(!source||!editable(source)||!(source.type==='RECTANG'||source.type==='PLINE'&&source.closed))throw Error('MVIEW Object requires one visible unlocked closed straight PLINE or RECTANG; the source is retained.');return completeViewport(source.points,true);};
  const preparedCircle=radius=>{const center=state.commandPoints[0],entity={type:state.commandData.spatial?'CIRCLE3D':'CIRCLE',center:{...center},radius,layer:state.currentLayer,...(state.commandData.spatial?{xAxis:clone(state.commandData.plane.xAxis),yAxis:clone(state.commandData.plane.yAxis)}:{})};if(state.commandData.spatial)validateSpatialCurve(entity);else validateCircle(center,radius);return entity;};
  const preparedSpatialArc=p=>{const plane=state.commandData.plane,points=[...state.commandPoints,p].map(q=>worldToPlane(q,plane));if(points.some(q=>Math.abs(q.z-points[0].z)>1e-9*Math.max(1,...points.map(q=>Math.hypot(q.x,q.y)))))throw new Error('ARC points must lie in one current-UCS plane.');const arc=arcThroughPoints(...points.map(({x,y})=>({x,y}))),entity={type:'ARC3D',center:planeToWorld({...arc.center,z:points[0].z},plane),radius:arc.radius,xAxis:clone(plane.xAxis),yAxis:clone(plane.yAxis),startAngle:arc.startAngle,sweepAngle:arc.sweepAngle,layer:state.currentLayer};validateSpatialCurve(entity);return entity;};
  const completeCircle = radius => {
    const entity=preparedCircle(radius);check3DResources([entity]);entity.id=id();state.entities.push(entity);
    return finish('CIRCLE completed.');
  };
  const transformedGeometry = rawValue => {
    if(state.command==='COPY'||state.command==='MIRROR'&&!state.commandData.deleteOriginal||referenceCommand()&&state.commandData.transformCopy)planObjects(transformSources,[],true);
    const base = state.commandPoints[0];
    if(state.command==='ROTATE3D')return transformSources.map(entity=>rotateEntity3D(entity,base,state.commandData.axis,rawValue));
    if (state.command === 'ROTATE') return transformSources.map(entity => rotateEntity(entity, base, rawValue,state));
    if (state.command === 'SCALE') return transformSources.map(entity => scaleEntity(entity, base, rawValue,state));
    if (state.command === 'MIRROR') return transformSources.map(entity => mirrorEntity(entity, base, rawValue,state));
    const is3D=state.commandData.threeD,destination = is3D?point3(rawValue):point(rawValue), delta = is3D?point3({x:destination.x-base.x,y:destination.y-base.y,z:destination.z-(base.z??0)}):point({ x: destination.x - base.x, y: destination.y - base.y });
    return transformSources.map(entity => translateEntity(entity, delta,state));
  };
  const transformCheckpointKeys=[...Object.keys(document),'command','commandPhase','commandData','commandSelectionIds','commandPoints','prompt','selectionIds','lastPoint','revision'];
  // One synchronous terminal attempt, retaining accepted COPY batches and burned IDs.
  const transformAttempt=callback=>{
    const saved=structuredClone(Object.fromEntries(transformCheckpointKeys.filter(key=>Object.hasOwn(state,key)).map(key=>[key,state[key]])));
    const prior={transactionBefore,transactionIds:[...transactionIds],transformSources,copyBatches:[...copyBatches],editingSteps:[...editingSteps],pendingCut,modelView,undo:[...undoStack],redo:[...redoStack],scopes:new Map(entityScopes)};
    try{return callback();}catch(error){
      for(const key of transformCheckpointKeys){if(Object.hasOwn(saved,key))state[key]=saved[key];else delete state[key];}
      ({transactionBefore,transactionIds,transformSources,copyBatches,editingSteps,pendingCut,modelView}=prior);
      undoStack.splice(0,undoStack.length,...prior.undo);redoStack.splice(0,redoStack.length,...prior.redo);
      entityScopes.clear();for(const [key,value] of prior.scopes)entityScopes.set(key,value);
      throw error;
    }
  };
  const completeTransform = value => {
    const command = state.command, transformed = transformedGeometry(value);
    if (command === 'COPY' || command === 'MIRROR' && !state.commandData.deleteOriginal || ['ROTATE','SCALE'].includes(command) && state.commandData.transformCopy) {
      const ids=commitObjects(transformed,[],true);
      copyBatches.push({ ids, destination: { ...value } }); state.commandData.copyCount = copyBatches.length; state.commandData.copyPlaced = true;
      if (command === 'COPY' && state.commandData.copyMode === 'multiple') {
        state.prompt = 'COPY Specify second point or [Exit/Undo] <Exit>:';
        return result(true, `${transformed.length} objects copied. Enter another point or press Enter to finish.`, true);
      }
    } else {
      commitObjects(transformed,transformed.map(entity=>entity.id));
    }
    state.selectionIds = [];
    return finish(`${command} completed for ${transformed.length} objects.`);
  };
  const drawingLayerReady=()=>{const layer=state.layers.find(item=>item.name===state.currentLayer),probe={layer:state.currentLayer,...(state.activeSpace==='paper'?{layoutId:state.activeLayoutId}:{})};if(!layer||!isEntityVisible(probe,state,activeContext())||layer.locked)throw new Error('The current layer must be visible in the active space and unlocked to draw.');};
  const threeDPointMode=()=>DRAW3D.has(state.command)||['ROTATE3D','3DORBITCTR','VPOINT','COPYBASE','UCS'].includes(state.command)||state.command==='EXTRUDE'&&state.commandPhase==='height'||state.commandData.threeD===true||state.command==='PASTECLIP'&&clipboard?.entities.some(entity=>TYPES3D.has(entity.type));
  const parseInputPoint=(raw,base=state.lastPoint)=>{
    if(!threeDPointMode())return parsePoint2D(raw,{x:base.x,y:base.y},inputSettings());
    if(typeof raw==='object')return point3(raw);
    if(['UCS','VPOINT','3DORBITCTR'].includes(state.command))return parseCoordinate3D(raw,base,inputSettings());
    const plane=state.commandData.plane??editor.getConstructionPlane(),localBase=worldToPlane(point3(base),plane),local=String(raw).includes('<')?{...parsePoint2D(raw,{x:localBase.x,y:localBase.y},inputSettings()),z:0}:parseCoordinate3D(raw,localBase,inputSettings());
    return planeToWorld(local,plane);
  };
  const parseCoordinate=parseInputPoint;
  const inputSettings=()=>state.activeSpace==='paper'?{...state.settings,units:'mm',linearFormat:'decimal'}:state.settings;
  const lengthScalar=raw=>parseLength(raw,inputSettings()),angleScalar=raw=>parseAngle(raw,inputSettings()),scalarInput=raw=>typeof raw==='string'&&!/[<,]/.test(raw);
  const distancePoint=(raw,options={})=>{const distance=lengthScalar(raw),last=state.commandPoints.at(-1),previous=state.commandPoints.at(-2);if(!last)throw new Error('Specify a coordinate pair before direct distance.');const spatial=state.commandData.spatial,vector=(spatial?point3:point)(options.direction??(previous?{x:last.x-previous.x,y:last.y-previous.y,...(spatial?{z:last.z-previous.z}:{})}:spatial?state.commandData.plane.xAxis:{x:1,y:0})),length=Math.hypot(vector.x,vector.y,...(spatial?[vector.z]:[]));if(!finite(length)||length===0)throw new Error('Direct distance needs a finite nonzero direction.');return(spatial?point3:point)({x:last.x+distance*vector.x/length,y:last.y+distance*vector.y/length,...(spatial?{z:last.z+distance*vector.z/length}:{})});};
  // MOVE, COPY and STRETCH second points: a bare length runs from the base point
  // along the cursor direction (the app passes it) or World X when none is given.
  const displacementCommand=()=>['MOVE','COPY','STRETCH'].includes(state.command);
  const directDistanceDestination=(raw,options={})=>{
    const distance=lengthScalar(raw),base=state.commandPoints[0],is3D=Boolean(state.commandData.threeD);if(!base)throw new Error('Specify a base point before direct distance.');
    const vector=options.direction?(is3D?point3(options.direction):point({x:options.direction.x,y:options.direction.y})):is3D?{x:1,y:0,z:0}:{x:1,y:0},length=Math.hypot(vector.x,vector.y,...(is3D?[vector.z]:[]));
    if(!finite(length)||length===0)throw new Error('Move the cursor away from the base point to show the direction.');
    return is3D?point3({x:base.x+vector.x/length*distance,y:base.y+vector.y/length*distance,z:(base.z??0)+vector.z/length*distance}):point({x:base.x+vector.x/length*distance,y:base.y+vector.y/length*distance});
  };
  const displacementOrigin=()=>state.commandData.threeD?{x:0,y:0,z:0}:{x:0,y:0};
  // Displacement entry and "use first point as displacement" both measure from the origin.
  const applyDisplacement=vector=>{
    state.commandPoints=[displacementOrigin()];state.commandData.base=displacementOrigin();state.commandPhase='target';state.commandData.targetKind='point';
    const reply=editor.submitPoint(vector);
    if(reply.ok&&state.command==='COPY'){state.selectionIds=[];return finish(`COPY completed for ${copyBatches.at(-1)?.ids.length??0} objects.`);}
    return reply;
  };
  const displacementPrompt=()=>{state.commandPhase='displacement';state.commandData.targetKind='none';state.prompt=`${state.command} Specify displacement:`;return result(true,'Enter the displacement as X,Y, or a distance<angle.');};
  // ROTATE and SCALE Copy and Reference. A reference is typed or measured between
  // two points; the new value is typed, measured from the base point, or two Points.
  const REFERENCE_PHASES=['reference','reference-second','reference-new','reference-new-first','reference-new-second'];
  const referenceCommand=()=>['ROTATE','SCALE'].includes(state.command);
  const transformValuePrompt=()=>{state.prompt=state.command==='ROTATE'?`ROTATE Specify rotation angle or [Copy/Reference]${state.commandData.transformCopy?' (copy)':''}:`:`SCALE Specify scale factor or [Copy/Reference]${state.commandData.transformCopy?' (copy)':''}:`;};
  const referenceMeasure=(a,b)=>state.command==='ROTATE'?Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI:Math.hypot(b.x-a.x,b.y-a.y);
  const referenceTyped=raw=>state.command==='ROTATE'?angleScalar(raw):lengthScalar(raw);
  const acceptReference=value=>{
    if(state.command==='SCALE'&&!(finite(value)&&value>0))throw new Error('Reference length must be positive.');
    state.commandData.referenceValue=value;state.commandPhase='reference-new';state.commandData.targetKind='point';
    state.prompt=state.command==='ROTATE'?'ROTATE Specify the new angle or [Points] <0>:':'SCALE Specify new length or [Points] <1>:';return result(true,'Reference accepted.');
  };
  const referenceResult=value=>{
    if(state.command==='ROTATE')return value-state.commandData.referenceValue;
    if(!(finite(value)&&value>0))throw new Error('New length must be positive.');return value/state.commandData.referenceValue;
  };
  const referenceExecute=(inputText,token)=>{
    const phase=state.commandPhase,fallback=state.command==='ROTATE'?0:1;
    if(phase==='reference'){if(inputText==='')return acceptReference(fallback);if(scalarInput(inputText))return acceptReference(referenceTyped(inputText));}
    else if(phase==='reference-new'){
      if(['P','POINTS'].includes(token)){state.commandPhase='reference-new-first';state.commandData.targetKind='point';state.prompt=`${state.command} Specify first point:`;return result(true,'Pick two points for the new value.');}
      if(inputText===''||scalarInput(inputText)){const value=inputText===''?fallback:referenceTyped(inputText);return transformAttempt(()=>completeTransform(referenceResult(value)));}
    }else if(inputText==='')return result(false,'Specify a point or press Escape to cancel.');
    return editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
  };
  const referencePoint=p=>{
    const phase=state.commandPhase;
    if(['reference','reference-new-first'].includes(phase)){state.commandData.referenceFirst={...p};state.commandPoints.push({...p});state.commandPhase=phase==='reference'?'reference-second':'reference-new-second';state.prompt=`${state.command} Specify second point:`;state.lastPoint={...p};return result(true,'First point accepted.');}
    const first=phase==='reference-new'?state.commandPoints[0]:state.commandData.referenceFirst;
    if(samePoint(first,p))return result(false,phase==='reference-new'?'Pick a point away from the base point.':'The second point must differ from the first.');
    const value=referenceMeasure(first,p);
    if(phase==='reference-second'){state.commandPoints.pop();return acceptReference(value);}
    return transformAttempt(()=>{if(phase==='reference-new-second')state.commandPoints.pop();return completeTransform(referenceResult(value));});
  };
  // MATCHPROP: one source, then destinations picked one at a time. Each pick
  // applies at once; the whole command is one Undo step.
  const MATCH_KEYS=[['color','Color',['C','COLOR']],['layer','LAyer',['LA','LAYER']],['linetype','LType',['LT','LTYPE','LINETYPE']],['lineweight','LWeight',['LW','LWEIGHT','LINEWEIGHT']],['text','Text',['T','TEXT']],['dimension','Dim',['D','DIM','DIMENSION']]];
  const matchPropTargetPrompt=()=>{state.commandPhase='match-target';state.commandData.targetKind='object';state.prompt='MATCHPROP Select destination object(s) or [Settings]:';};
  const matchPropSettingsPrompt=()=>{const on=MATCH_KEYS.filter(([key])=>matchPropSettings[key]).map(([,label])=>label.toLowerCase());state.commandPhase='match-settings';state.commandData.targetKind='none';state.prompt=`MATCHPROP Toggle [${MATCH_KEYS.map(([,label])=>label).join('/')}] or Enter to continue (on: ${on.join(', ')||'none'}):`;};
  const matchPickScale=()=>8/(state.activeSpace==='paper'?state.paperViewport.scale:state.viewport.scale);
  const matchedEntity=(source,target)=>{
    const entity=clone(target),s=matchPropSettings;
    if(s.layer)entity.layer=source.layer;
    if(s.color){if(source.color===undefined){delete entity.color;delete entity.colorSource;}else{entity.color=source.color;if(source.colorSource!==undefined)entity.colorSource=source.colorSource;else delete entity.colorSource;}}
    if(s.lineweight){if(source.lineweight===undefined)delete entity.lineweight;else entity.lineweight=source.lineweight;}
    if(s.linetype){delete entity.dxfLinetype;if(source.dxfLinetype!==undefined)entity.dxfLinetype=clone(source.dxfLinetype);if(source.linetype===undefined)delete entity.linetype;else entity.linetype=source.linetype;}
    if(s.text&&TEXT_TYPES.has(source.type)&&TEXT_TYPES.has(target.type)){if(source.style!==undefined)entity.style=source.style;if(finite(source.height)&&finite(target.height))entity.height=source.height;}
    if(s.dimension&&source.type==='DIMENSION'&&target.type==='DIMENSION'&&source.style!==undefined)entity.style=source.style;
    return entity;
  };
  const matchPropPoint=p=>{
    if(state.commandPhase==='match-settings')return result(false,'Choose a property to toggle, or press Enter.');
    if(state.commandPhase==='match-source'){
      const id=hitTest(allObjects().filter(object=>selectable(object)&&!object.id.startsWith(ARCHITECTURE_PREFIX)),p,matchPickScale(),state);if(!id)return result(false,'No object at that point.');
      state.commandData.matchSource=clone(objectById(id));state.selectionIds=[id];matchPropTargetPrompt();return result(true,`Source ${state.commandData.matchSource.type} accepted.`);
    }
    const source=state.commandData.matchSource,id=hitTest(allObjects().filter(object=>editable(object)&&!object.id.startsWith(ARCHITECTURE_PREFIX)),p,matchPickScale(),state);
    if(!id)return result(false,'No editable object at that point.');if(id===source.id)return result(false,'That is the source object; pick a destination.');
    if(matchPropSettings.layer&&!state.layers.some(layer=>layer.name===source.layer))throw new Error('The source layer no longer exists.');
    const changed=matchedEntity(source,objectById(id));commitObjects([changed],[changed.id]);state.selectionIds=[source.id];return result(true,'Properties matched.',true);
  };
  const matchPropExecute=(inputText,token)=>{
    if(state.commandPhase==='match-settings'){
      if(inputText===''){matchPropTargetPrompt();return result(true,'Settings kept for this session.');}
      const entry=MATCH_KEYS.find(([,,names])=>names.includes(token));if(!entry)return result(false,`Choose ${MATCH_KEYS.map(([,label])=>label).join(', ')}, or press Enter.`);
      matchPropSettings[entry[0]]=!matchPropSettings[entry[0]];matchPropSettingsPrompt();return result(true,`${entry[1]} ${matchPropSettings[entry[0]]?'on':'off'}.`);
    }
    if(state.commandPhase==='match-target'){
      if(inputText==='')return finish('MATCHPROP completed.');
      if(['S','SETTINGS'].includes(token)){matchPropSettingsPrompt();return result(true,'Toggle the properties to match.');}
    }else if(inputText==='')return result(false,'Select a source object or press Escape.');
    return editor.submitPoint(parseCoordinate(inputText,state.lastPoint));
  };

  // DIMCONTINUE and DIMBASELINE: chain new linear dimensions off a linear or
  // aligned base. The base is the dimension made last in this editor, or one
  // picked with Select. A chain keeps the base's measuring direction (an
  // aligned base gives rotated linear dimensions at its angle). DIMCONTINUE
  // shares the base's dimension line and starts each new dimension at the
  // previous one's second origin; DIMBASELINE keeps the base's first origin
  // and steps each new dimension line away from the origins by 1.5 text
  // heights (DIMDLI 3.75 at the default 2.5 text height).
  const chainableDimension=entity=>entity?.type==='DIMENSION'&&['linear','aligned'].includes(entity.kind)&&visible(entity);
  const dimChainFrom=(base,pick)=>{
    const angle=base.kind==='linear'?base.axisAngle:Math.atan2(base.p2.y-base.p1.y,base.p2.x-base.p1.x)*180/Math.PI,[c,s]=angleBasis(angle),u={x:c,y:s},along=q=>q.x*u.x+q.y*u.y;
    let origin=base.p2;if(pick)origin=Math.abs(along(pick)-along(base.p1))<Math.abs(along(pick)-along(base.p2))?base.p1:base.p2;
    if(state.command==='DIMBASELINE'&&!pick)origin=base.p1;
    const n={x:-u.y,y:u.x},side=(base.placement.x-origin.x)*n.x+(base.placement.y-origin.y)*n.y<0?-1:1,style=state.dimStyles.find(item=>item.name===base.style)??DEFAULT_DIM_STYLE;
    return{style:base.style,scale:base.scale,angle,origin:{...origin},linePoint:{...base.placement},normal:{x:n.x*side,y:n.y*side},spacing:1.5*style.textHeight*style.scale*base.scale};
  };
  const dimChainOriginPrompt=()=>{state.commandPhase='chain-origin';state.commandData.targetKind='point';state.prompt=`${state.command} Specify a second extension line origin or [Select/Undo] <Select>:`;};
  const dimChainSelectPrompt=()=>{state.commandPhase='chain-select';state.commandData.targetKind='object';state.prompt=state.command==='DIMCONTINUE'?'DIMCONTINUE Select continued dimension:':'DIMBASELINE Select base dimension:';};
  const dimChainStart=()=>{
    state.selectionIds=[];state.commandData={chainSteps:[],targetKind:'point'};const base=objectById(lastDimensionId);
    if(chainableDimension(base)){state.commandData.chain=dimChainFrom(base);dimChainOriginPrompt();return result(true,`${state.command} started from the last linear dimension.`);}
    dimChainSelectPrompt();return result(true,`Pick a linear or aligned dimension to ${state.command==='DIMCONTINUE'?'continue':'build from'}.`);
  };
  const dimChainDimension=raw=>{
    const chain=state.commandData.chain,p2=point(raw),[c,s]=angleBasis(chain.angle),u={x:c,y:s},line=state.command==='DIMBASELINE'?{x:chain.linePoint.x+chain.normal.x*chain.spacing,y:chain.linePoint.y+chain.normal.y*chain.spacing}:chain.linePoint;
    const mid={x:midpoint(chain.origin.x,p2.x),y:midpoint(chain.origin.y,p2.y)},t=(mid.x-line.x)*u.x+(mid.y-line.y)*u.y;
    const entity={type:'DIMENSION',kind:'linear',p1:{...chain.origin},p2,axisAngle:chain.angle,placement:point({x:line.x+u.x*t,y:line.y+u.y*t}),style:chain.style,scale:chain.scale,layer:state.currentLayer};
    if(Math.abs((p2.x-chain.origin.x)*u.x+(p2.y-chain.origin.y)*u.y)<=1e-12*Math.max(1,Math.abs(p2.x),Math.abs(p2.y)))throw new Error('The second origin must lie apart from the first along the dimension direction.');
    validateDimension(entity,state);return entity;
  };
  const dimChainPoint=p=>{
    drawingLayerReady();
    if(state.commandPhase==='chain-select'){
      const id=hitTest(allObjects().filter(chainableDimension),p,8/(state.activeSpace==='paper'?state.paperViewport.scale:state.viewport.scale),state),base=objectById(id);
      if(!base)return result(false,'Pick a linear or aligned dimension.');state.commandData.chain=dimChainFrom(base,p);dimChainOriginPrompt();return result(true,'Base dimension accepted.');
    }
    const entity=dimChainDimension(p);check3DResources([entity]);entity.id=id();state.entities.push(entity);reconcileSpaces();
    state.commandData.chainSteps.push({id:entity.id,chain:clone(state.commandData.chain),last:lastDimensionId});
    if(state.command==='DIMCONTINUE')state.commandData.chain.origin={...entity.p2};else state.commandData.chain.linePoint={...entity.placement};
    lastDimensionId=entity.id;state.lastPoint={...p};dimChainOriginPrompt();return result(true,'Dimension placed. Pick the next origin, or press Enter.',true);
  };
  const dimChainExecute=(inputText,token)=>{
    if(state.commandPhase==='chain-select'){if(inputText==='')return finish(`${state.command} completed.`);return editor.submitPoint(parseCoordinate(inputText,state.lastPoint));}
    if(inputText===''||['S','SELECT'].includes(token)){dimChainSelectPrompt();return result(true,'Pick a dimension, or press Enter to finish.');}
    if(['U','UNDO'].includes(token)){
      const step=state.commandData.chainSteps.pop();if(!step)return result(false,`No ${state.command} dimension to undo.`);
      removeObjects([step.id]);state.commandData.chain=step.chain;lastDimensionId=step.last;dimChainOriginPrompt();return result(true,'Last dimension removed.',true);
    }
    return editor.submitPoint(parseCoordinate(inputText,state.commandData.chain?.origin??state.lastPoint));
  };
  const check3DResources=(entities,replaced=[],blocks=state.blocks)=>{
    if(state.activeSpace==='paper'&&entities.some(entity=>TYPES3D.has(entity.type)))throw new Error('Paper space accepts planar 2D entities only; activate a model viewport for 3D construction.');
    const all=[...state.entities.filter(entity=>!replaced.includes(entity.id)),...entities];validateExpandedResources({entities:all,blocks,dimStyles:state.dimStyles});if(all.reduce((sum,entity)=>sum+(entity.type==='MESH'?entity.vertices.length:entity.type==='POLY3D'?entity.points.length:0),0)>MAX_MESH_VERTICES||all.reduce((sum,entity)=>sum+(entity.type==='MESH'?entity.faces.length:0),0)>MAX_MESH_FACES)throw new Error('Drawing exceeds the 100000 3D-vertex or 200000 face resource limit.');validateHatchResources({entities:all,blocks});
  };
  const closePolyline3D=(createSurface=true)=>{
    if(typeof createSurface!=='boolean')throw Error('Surface creation option must be boolean.');
    const points=clone(state.commandPoints);if(points.length>2&&samePoint3(points[0],points.at(-1)))points.pop();validatePolyline3D(points,true);
    const path=state.entities.find(entity=>entity.id===transactionIds[0]);let completed={...path,points,closed:true},message='3DPOLY closed as a path.';
    if(createSurface){
      let surface;try{surface=makePlanarSurface(points);}catch(error){message=`3DPOLY closed as a path; no surface: ${error.message}`;}
      if(surface){const {points:discardPoints,closed:discardClosed,...properties}=path;completed={...properties,...surface};message='3DPOLY closed as an editable planar surface. Use EXTRUDE for height.';}
    }
    check3DResources([completed],[path.id]);state.entities=state.entities.map(entity=>entity.id===path.id?completed:entity);state.lastPoint={...points[0]};return finish(message);
  };
  const preparedPrimitive=value=>{
    const command=state.command,base=state.commandPoints[0],plane=state.commandData.plane??editor.getConstructionPlane(),lift=mesh=>{mesh.vertices=mesh.vertices.map(p=>planeToWorld(p,plane));validateMesh(mesh);return{...mesh,layer:state.currentLayer};};
    if(command==='BOX'){const a=worldToPlane(base,plane),b=worldToPlane(state.commandPoints[1],plane);b.z=a.z;return lift(makeBoxMesh(a,b,value));}
    if(command==='CYLINDER')return lift(makeCylinderMesh(worldToPlane(base,plane),state.commandData.radius,value));
    if(command==='SPHERE')return{...makeSphereMesh(base,value),layer:state.currentLayer};
    if(command==='EXTRUDE')return transformSources.map((entity,index)=>entity.type==='MESH'?extrudePreparedMeshSurface(entity,value,extrusionSurfacePlans[index]):['CIRCLE','CIRCLE3D'].includes(entity.type)?extrudeCircleProfile(entity,value):entity.type==='POLY3D'?extrudeSpatialProfile(entity,value):extrudeProfile(entity,value));
    throw new Error('No 3D primitive is pending.');
  };
  const completePrimitive=value=>{
    drawingLayerReady();const prepared=preparedPrimitive(value),entities=Array.isArray(prepared)?prepared:[prepared];check3DResources(entities);
    entities.forEach(entity=>{entity.id=id();state.entities.push(entity);});state.selectionIds=[];return finish(`${state.command} completed as ${entities.length} polygonal MESH object${entities.length===1?'':'s'}.`);
  };
  const preparedEllipse=minor=>{
    positive(minor,'Other-axis distance');const original=state.commandData.major,length=Math.hypot(original.x,original.y),major=minor>length?{x:-original.y/length*minor,y:original.x/length*minor}:{...original};
    const entity={type:'ELLIPSE',center:{...state.commandData.center},major,ratio:Math.min(minor,length)/Math.max(minor,length),layer:state.currentLayer};validateEllipse(entity);return entity;
  };
  const ellipseEndpointPrompt=()=>{
    const endpoint=state.commandPhase==='ellipse-start'?'start':'end',parameter=state.commandData.ellipseMode==='parameter';
    state.prompt=`ELLIPSE Specify ${endpoint} ${parameter?'parameter':'angle'} from first axis or endpoint ray [${parameter?'Angle':'Parameter'}]:`;
  };
  const ellipseScalarParameter=degrees=>{
    scalar(degrees,'Ellipse angle');const geometry=preparedEllipse(state.commandData.ellipseMinor),offset=state.commandData.ellipseMinor>Math.hypot(state.commandData.major.x,state.commandData.major.y)?Math.PI/2:0;
    const value=(degrees%360)*Math.PI/180-offset;
    return wrapEllipseParameter(state.commandData.ellipseMode==='parameter'?value:Math.atan2(Math.sin(value),geometry.ratio*Math.cos(value)));
  };
  // Exact collinearity of finite binary vectors: no angular epsilon and no
  // overflow/underflow in a floating cross product. Scratch integers never persist.
  const samePositiveEllipseRay=(ax,ay,bx,by)=>{
    if(![ax,ay,bx,by].every(finite)||(ax!==0?Math.sign(ax)!==Math.sign(bx):Math.sign(ay)!==Math.sign(by)))return false;
    const view=new DataView(new ArrayBuffer(8));
    const parts=value=>{view.setFloat64(0,value);const bits=view.getBigUint64(0),exponent=Number(bits>>52n&2047n);return[(bits>>63n?-1n:1n)*((bits&0xfffffffffffffn)+(exponent?0x10000000000000n:0n)),exponent?exponent-1075:-1074];};
    const product=(a,b)=>{const[x,e]=parts(a),[y,f]=parts(b);return[x*y,e+f];};
    const[left,le]=product(ax,by),[right,re]=product(ay,bx),base=Math.min(le,re);
    return (left<<BigInt(le-base))===(right<<BigInt(re-base));
  };
  const ellipsePointParameter=p=>{
    point(p);if(p.z!==undefined&&p.z!==0)throw Error('Ellipse endpoint rays require World XY points.');
    const accepted=state.commandData.ellipseStartPoint;
    if(state.commandPhase==='ellipse-end'&&accepted&&p.x===accepted.x&&p.y===accepted.y)throw Error('The arc end must differ from its accepted start.');
    const geometry=preparedEllipse(state.commandData.ellipseMinor),dx=p.x-geometry.center.x,dy=p.y-geometry.center.y,scale=Math.max(Math.abs(dx),Math.abs(dy));
    if(!Number.isFinite(scale)||!scale)throw Error('Choose an endpoint ray away from the ellipse center.');
    // A stored start point can round onto a far-from-origin center; its zero
    // vector names no ray, so the accepted start parameter decides instead.
    const startVector=accepted?{x:accepted.x-geometry.center.x,y:accepted.y-geometry.center.y}:undefined,startRayKnown=!!startVector&&(startVector.x!==0||startVector.y!==0);
    if(state.commandPhase==='ellipse-end'&&startRayKnown&&samePositiveEllipseRay(startVector.x,startVector.y,dx,dy))throw Error('The end ray must differ from the accepted start ray.');
    const length=Math.hypot(geometry.major.x,geometry.major.y),ux=geometry.major.x/length,uy=geometry.major.y/length,x=dx/scale,y=dy/scale;
    const parameter=wrapEllipseParameter(Math.atan2(-x*uy+y*ux,geometry.ratio*(x*ux+y*uy)));
    if(state.commandPhase==='ellipse-end'&&accepted&&!startRayKnown&&parameter===state.commandData.ellipseStartParam)throw Error('The end ray must differ from the accepted start ray.');
    return parameter;
  };
  const preparedEllipseArc=parameter=>{
    const entity={...preparedEllipse(state.commandData.ellipseMinor),startParam:state.commandData.ellipseStartParam,sweepParam:wrapEllipseParameter(parameter-state.commandData.ellipseStartParam)};validateEllipse(entity);return entity;
  };
  const ellipseEndpointPreview=parameter=>{
    if(state.commandPhase==='ellipse-end')return[preparedEllipseArc(parameter)];
    const entity=preparedEllipse(state.commandData.ellipseMinor),end=ellipsePoint(entity,parameter/(2*Math.PI));
    return[entity,{type:'LINE',start:{...entity.center},end,layer:state.currentLayer}];
  };
  const acceptEllipseParameter=parameter=>{
    drawingLayerReady();
    if(state.commandPhase==='ellipse-start'){
      const entity=preparedEllipse(state.commandData.ellipseMinor),endpoint=ellipsePoint(entity,parameter/(2*Math.PI));
      state.commandData.ellipseStartParam=parameter;state.commandData.ellipseStartPoint={...endpoint};state.commandPoints.push(endpoint);state.lastPoint={...endpoint};state.commandPhase='ellipse-end';ellipseEndpointPrompt();return result(true,'Ellipse arc start accepted.');
    }
    const entity=preparedEllipseArc(parameter);check3DResources([entity]);entity.id=id();state.entities.push(entity);return finish('ELLIPSE arc completed.');
  };
  const completeEllipse=minor=>{
    drawingLayerReady();const entity=preparedEllipse(minor);check3DResources([entity]);
    if(state.commandData.ellipseArc){state.commandData.ellipseMinor=minor;state.commandData.ellipseMode='angle';state.commandPhase='ellipse-start';state.commandData.targetKind='point';ellipseEndpointPrompt();return result(true,'Ellipse axes accepted. Choose arc endpoints.');}
    entity.id=id();state.entities.push(entity);return finish('ELLIPSE completed.');
  };
  const preparedInsert=(position,scale=state.commandData.scale??1,rotation=state.commandData.rotation??0)=>{const entity={type:'INSERT',blockName:state.commandData.blockName,position:point(position),scale,rotation,layer:state.currentLayer};check3DResources([entity]);validateInsert(entity,state);return entity;};
  const completeInsert=rotation=>{drawingLayerReady();const entity=preparedInsert(state.commandPoints[0],state.commandData.scale,rotation);check3DResources([entity]);entity.id=id();state.entities.push(entity);state.selectionIds=[];return finish(`Block ${entity.blockName} inserted.`);};
  const completeArray=()=>{
    const{rows,columns,rowSpacing,columnSpacing}=state.commandData,count=rows*columns;if(count>1000||transformSources.length*(count-1)>10000)throw new Error('ARRAYRECT is limited to 1000 cells and 10000 new objects.');const created=[];
    planObjects(Array.from({length:rows*columns-1},()=>transformSources).flat(),[],true);
    for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){if(row===0&&column===0)continue;const delta={x:column*columnSpacing,y:row*rowSpacing};for(const source of transformSources)created.push(translateEntity(source,delta,state));}check3DResources(created);
    commitObjects(created,[],true);state.selectionIds=[];return finish(`ARRAYRECT created ${created.length} ordinary copies; the array is nonassociative.`);
  };
  const cornerConnector=(prepared,first,second)=>{
    const extra=prepared.arc??prepared.connector;if(extra&&first.layer!==second.layer){drawingLayerReady();extra.layer=state.currentLayer;delete extra.color;delete extra.lineweight;}return extra;
  };
  const chooseCornerOrHatch=(entityId,rawPick)=>{
    const source=state.entities.find(entity=>entity.id===entityId),pick=point(rawPick??(source?.type==='LINE'?{x:midpoint(source.start.x,source.end.x),y:midpoint(source.start.y,source.end.y)}:{x:0,y:0}));if(!source||!visible(source))throw new Error('Pick a visible source object.');
    if(state.command==='HATCH'){
      drawingLayerReady();const boundary=normalizeHatchBoundary(hasPolylineArcs(source)?{...source,points:polylineDisplayPoints(source,2)}:source),origin=boundary.center?{...boundary.center}:{...boundary.points[0]},entity={id:id(),type:'HATCH',boundary,origin,pattern:state.commandData.pattern,angle:state.commandData.angle,spacing:state.commandData.spacing,layer:state.currentLayer};validateHatch(entity);check3DResources([entity]);state.entities.push(entity);return finish('HATCH completed with a captured nonassociative boundary.');
    }
    if(source.type!=='LINE'||!editable(source))throw new Error(`${state.command} requires editable LINE objects.`);
    if(state.commandPhase==='first-line'){state.commandData.cornerFirst={source:clone(source),pick};state.commandPhase='second-line';state.prompt=`${state.command} Pick second LINE near the side to retain:`;return result(true,'First LINE and retained side captured.');}
    const first=state.commandData.cornerFirst,live=state.entities.find(entity=>entity.id===first.source.id);if(!live||!editable(live)||JSON.stringify(live)!==JSON.stringify(first.source))throw new Error('First corner source changed or is no longer editable.');
    const prepared=state.command==='FILLET'?filletLines(first.source,source,first.pick,pick,state.commandData.radius):chamferLines(first.source,source,first.pick,pick,state.commandData.distance1,state.commandData.distance2),extra=cornerConnector(prepared,first.source,source);
    if(extra?.type==='ARC')validateArc(extra);if(extra?.type==='LINE'&&samePoint(extra.start,extra.end))throw new Error('CHAMFER connector collapses.');check3DResources([prepared.first,prepared.second,...(extra?[extra]:[])],[prepared.first.id,prepared.second.id]);const replacements=new Map([[prepared.first.id,prepared.first],[prepared.second.id,prepared.second]]);state.entities=state.entities.map(entity=>replacements.get(entity.id)??entity);if(extra){extra.id=id();state.entities.push(extra);}state.selectionIds=[];return finish(`${state.command} trimmed/extended both LINEs${extra?' and added the corner geometry':''}.`);
  };
  const pickCornerOrHatch=p=>{
    const candidates=state.entities.filter(entity=>state.command==='HATCH'?visible(entity)&&['RECTANG','PLINE','CIRCLE','ELLIPSE'].includes(entity.type):editable(entity)&&entity.type==='LINE'),entityId=hitTest(candidates,p,8/state.viewport.scale,state);if(!entityId)return result(false,'Pick a supported object edge or enter its entity ID.');return chooseCornerOrHatch(entityId,p);
  };
  const acceptStretchWindow=(rawStart,rawEnd)=>{
    const start=point(rawStart),end=point(rawEnd),box={minX:Math.min(start.x,end.x),maxX:Math.max(start.x,end.x),minY:Math.min(start.y,end.y),maxY:Math.max(start.y,end.y)};if(box.minX===box.maxX||box.minY===box.maxY)throw new Error('STRETCH crossing window needs nonzero width and height.');
    const candidates=allObjects().filter(editable),crossed=new Set(entitiesInBox(candidates,start,end,true,state)),items=[];
    for(const source of candidates.filter(entity=>crossed.has(entity.id))){if(TYPES3D.has(source.type))throw new Error('STRETCH supports planar objects only; a crossing 3D object rejects this operation.');const points=entityPoints(source,state),whole=points.length&&points.every(p=>inBox(p,box));if(whole){items.push({source:clone(source),whole:true});continue;}
      const controls=source.type==='LINE'?[source.start,source.end]:source.type==='PLINE'?source.points:['RECTANG','VIEWPORT'].includes(source.type)?entityPoints(source):source.type==='SPLINE'?source.controlPoints:null;
      if(controls){const indices=controls.map((p,i)=>inBox(p,box)?i:-1).filter(i=>i>=0);if(indices.length)items.push({source:clone(source),whole:false,indices});}
      else if(!['CIRCLE','ELLIPSE','INSERT'].includes(source.type))throw new Error(`Partial ${source.type} stretching is unsupported; fully enclose it or change the crossing window.`);
    }
    if(!items.length)throw new Error('No movable objects or supported vertices are inside the crossing window.');state.commandData.stretchItems=items;state.commandData.stretchWindow={start,end};state.selectionIds=items.map(item=>item.source.id);state.commandPoints=[];state.commandPhase='base';state.commandData.targetKind='point';state.prompt='STRETCH Specify base point or [Displacement] <Displacement>:';return result(true,`${items.length} objects/vertex sets accepted.`);
  };
  const stretchGeometry=destination=>{
    const base=state.commandPoints[0],p=point(destination),delta=point({x:p.x-base.x,y:p.y-base.y});return state.commandData.stretchItems.map(({source,whole,indices})=>{
      const live=objectById(source.id);if(!live||!editable(live)||JSON.stringify(live)!==JSON.stringify(source))throw new Error('A STRETCH source changed or is no longer editable.');if(whole)return translateEntity(source,delta,state);const changed=clone(source),move=p=>point({x:p.x+delta.x,y:p.y+delta.y});
      if(source.type==='LINE'){if(indices.includes(0))changed.start=move(source.start);if(indices.includes(1))changed.end=move(source.end);if(samePoint(changed.start,changed.end))throw new Error('STRETCH would collapse a LINE.');}
      else if(source.type==='SPLINE'){changed.controlPoints=source.controlPoints.map((p,i)=>indices.includes(i)?move(p):{...p});validateSpline(changed);splineBoundsPoints(changed).forEach(point);}
      else{changed.points=source.points.map((p,i)=>indices.includes(i)?move(p):{...p});if(source.type==='VIEWPORT'){changed.points=normalizeViewportBoundary(changed.points);changed.frame=viewportFrameFromPoints(changed.points);const corners=viewportBoundaryPoints({frame:changed.frame});if(source.boundary||changed.points.some((p,i)=>!samePoint(p,corners[i])))changed.boundary=clone(changed.points);else delete changed.boundary;return compensateViewportResize(source,changed,state.settings);}else{if(source.type==='RECTANG'){changed.type='PLINE';changed.closed=true;}validatePolyline(changed.points,changed.closed);}}return changed;
    });
  };
  const completeStretch=destination=>{const changed=stretchGeometry(destination);commitObjects(changed,changed.map(entity=>entity.id));state.selectionIds=[];state.lastPoint={...point(destination)};return finish('Crossing-window STRETCH completed.');};
  const peditOptionPrompt=()=>{const source=state.entities.find(entity=>entity.id===state.commandData.peditId);state.commandData.targetKind='none';if(['LINE','RECTANG'].includes(source?.type)){state.commandPhase='convert';state.prompt=`PEDIT Convert ${source.type} to a straight PLINE? [Yes/No] <Yes>:`;}else{state.commandPhase='option';state.prompt='PEDIT Enter [Open/Close/Join/Reverse/Undo] <finish>:';}};
  const peditChange=mode=>{
    const source=state.entities.find(entity=>entity.id===state.commandData.peditId);if(!source||!editable(source))throw new Error('PEDIT source is unavailable or locked.');const before=snapshot(),changed=clone(source);
    if(mode==='convert'){if(!['LINE','RECTANG'].includes(source.type))throw new Error('Only LINE/RECTANG require path conversion.');changed.type='PLINE';changed.points=source.type==='LINE'?[source.start,source.end]:clone(source.points);changed.closed=source.type==='RECTANG';delete changed.start;delete changed.end;}
    else if(mode==='open')changed.closed=false;else if(mode==='close')changed.closed=true;else if(mode==='reverse'){changed.points.reverse();if(hasPolylineArcs(source)){const n=source.bulges.length;changed.bulges=source.bulges.map((_,j)=>0-source.bulges[(2*n-2-j)%n]||0);if(!changed.closed)changed.bulges[n-1]=0;}}validatePolyline(changed.points,changed.closed);check3DResources([changed],[changed.id]);state.entities=state.entities.map(entity=>entity.id===changed.id?changed:entity);if(JSON.stringify(source)!==JSON.stringify(changed))editingSteps.push(before);peditOptionPrompt();return result(true,`PEDIT ${mode} accepted.`,JSON.stringify(source)!==JSON.stringify(changed));
  };
  const peditJoin=()=>{
    const source=state.entities.find(entity=>entity.id===state.commandData.peditId);if(!source||!editable(source))throw new Error('PEDIT source is unavailable or locked.');const others=state.entities.filter(entity=>state.selectionIds.includes(entity.id)&&entity.id!==source.id&&editable(entity));[source,...others].forEach(entity=>straightOnly(entity,'PEDIT Join'));if(!others.length)throw new Error('Select at least one additional editable LINE/open PLINE to join.');const joined=joinEntities([source,...others]),ids=new Set([source.id,...others.map(entity=>entity.id)]),before=snapshot();state.entities=state.entities.flatMap(entity=>ids.has(entity.id)?entity.id===source.id?[joined]:[]:[entity]);editingSteps.push(before);state.selectionIds=[];peditOptionPrompt();return result(true,'Connected paths joined.',true);
  };
  const preparedDimension=placement=>{
    const command=state.command,entity={type:'DIMENSION',kind:command==='DIMANGULAR'?'angular':command==='DIMLINEAR'?'linear':command==='DIMALIGNED'?'aligned':command==='DIMRADIUS'?'radius':'diameter',placement:point(placement),style:state.commandData.style,scale:1,layer:state.currentLayer};
    if(entity.kind==='angular')[entity.vertex,entity.p1,entity.p2]=state.commandPoints;
    else if(['linear','aligned'].includes(entity.kind)){
      [entity.p1,entity.p2]=state.commandPoints;
      if(entity.kind==='linear'){
        const mid={x:midpoint(entity.p1.x,entity.p2.x),y:midpoint(entity.p1.y,entity.p2.y)};
        entity.axisAngle=state.commandData.axisAngle??(Math.abs(placement.x-mid.x)>Math.abs(placement.y-mid.y)?90:0);
        if(state.commandData.axisAngle==null&&(entity.axisAngle===0?entity.p1.x===entity.p2.x:entity.p1.y===entity.p2.y))entity.axisAngle=entity.axisAngle===0?90:0;
      }
    }else{entity.center={...state.commandData.circle.center};entity.radius=state.commandData.circle.radius;}
    validateDimension(entity,state);return entity;
  };
  const numeric=value=>formatLength(value,state.settings);
  const finishMeasurement=measurement=>{
    state.lastMeasurement=measurement;const message=measurement.kind==='point'?`X=${numeric(measurement.point.x)}, Y=${numeric(measurement.point.y)}`:measurement.kind==='area'?`Area=${formatArea(measurement.area,state.settings)}, perimeter=${numeric(measurement.perimeter)}`:measurement.kind==='list'?measurement.objects.map(describeListedObject).join(' | '):`Distance=${numeric(measurement.distance)}, delta X=${numeric(measurement.dx)}, delta Y=${numeric(measurement.dy)}`;
    return finish(message);
  };
  const listedColor=entity=>{
    if(entity.color)return entity.color;
    const layer=state.layers.find(row=>row.name===entity.layer);
    return layer?.color?`ByLayer ${layer.color}`:'ByLayer';
  };
  const listedLength=entity=>{
    if(entity.type==='LINE')return Math.hypot(entity.end.x-entity.start.x,entity.end.y-entity.start.y);
    if(entity.type==='CIRCLE')return 2*Math.PI*entity.radius;
    if(entity.type==='ARC')return Math.abs(entity.sweepAngle)*Math.PI/180*entity.radius;
    if(entity.type==='RECTANG')return entity.points.reduce((sum,point,index)=>{const next=entity.points[(index+1)%entity.points.length];return sum+Math.hypot(next.x-point.x,next.y-point.y);},0);
    if(entity.type==='PLINE'){const points=entity.closed?[...entity.points,entity.points[0]]:entity.points;return points.slice(1).reduce((sum,point,index)=>sum+Math.hypot(point.x-points[index].x,point.y-points[index].y),0);}
    return undefined;
  };
  const listedArea=entity=>{
    if(entity.type==='CIRCLE')return Math.PI*entity.radius*entity.radius;
    if(entity.type==='RECTANG'||entity.type==='PLINE'&&entity.closed){const points=entity.points;let area=0;points.forEach((point,index)=>{const next=points[(index+1)%points.length];area+=point.x*next.y-next.x*point.y;});return Math.abs(area)/2;}
    return undefined;
  };
  const listedCoordinates=entity=>{
    if(entity.type==='LINE')return{start:clone(entity.start),end:clone(entity.end)};
    if(entity.type==='CIRCLE'||entity.type==='ARC')return{center:clone(entity.center),radius:entity.radius};
    if(entity.points)return{points:clone(entity.points)};
    if(entity.position)return{position:clone(entity.position)};
    if(entity.center)return{center:clone(entity.center)};
    return{};
  };
  const describeListedObject=object=>{
    const parts=[object.type,`layer ${object.layer}`,`color ${object.color}`];
    if(object.extents)parts.push(`extents ${numeric(object.extents.minX)},${numeric(object.extents.minY)} to ${numeric(object.extents.maxX)},${numeric(object.extents.maxY)}`);
    if(object.start)parts.push(`from ${numeric(object.start.x)},${numeric(object.start.y)} to ${numeric(object.end.x)},${numeric(object.end.y)}`);
    else if(object.center)parts.push(`center ${numeric(object.center.x)},${numeric(object.center.y)}${object.radius!==undefined?` radius ${numeric(object.radius)}`:''}`);
    else if(object.position)parts.push(`at ${numeric(object.position.x)},${numeric(object.position.y)}`);
    if(object.length!==undefined)parts.push(`length ${numeric(object.length)}`);
    if(object.area!==undefined)parts.push(`area ${formatArea(object.area,state.settings)}`);
    return parts.join(', ');
  };
  const finishList=ids=>{
    validateSelection();
    const selected=ids.map(id=>objectById(id)).filter(Boolean);
    if(!selected.length)return result(false,'No objects selected. Select objects and press Enter.');
    const objects=selected.map(entity=>{
      const box=bounds([entity],state),length=listedLength(entity),area=listedArea(entity);
      return{id:entity.id,type:entity.type,layer:entity.layer,color:listedColor(entity),extents:box?{minX:box.minX,minY:box.minY,maxX:box.maxX,maxY:box.maxY}:null,...listedCoordinates(entity),...(length!==undefined&&finite(length)?{length}:{}),...(area!==undefined&&finite(area)?{area}:{})};
    });
    return finishMeasurement({kind:'list',objects});
  };

  const editor = {
    state:exposedState,
    getTrimState(){return{active:trimCommand(),mode:state.settings.trimExtendMode,quick:state.settings.trimExtendMode==='quick',project:state.settings.trimProject,edgeExtend:state.settings.trimEdgeExtend,phase:state.commandPhase,target:trimCommand()&&state.commandPhase==='target',selection:trimCommand()&&(state.commandPhase==='selection'||state.commandData.trimFenceBoundaries===true),erase:state.commandData.trimErase===true,allBoundaries:state.commandData.trimAll===true,automaticFence:state.commandData.quickFenceStart?clone(state.commandData.quickFenceStart):null,targetTypes:[...TRIM_TARGET_TYPES]};},
    setTrimProjectionView(view){try{trimProjection({project:'view',view});trimViewOverride={basis:{right:point3(view.right),up:point3(view.up)},context:trimViewContext()};return result(true,'Trim view projection synchronized.');}catch(error){return result(false,error.message);}},
    trimPick(rawPoint,options={}){try{if(!options||typeof options!=='object'||Array.isArray(options)||Object.keys(options).some(key=>!['extend','erase','entityId'].includes(key))||['extend','erase'].some(key=>options[key]!==undefined&&typeof options[key]!=='boolean')||options.entityId!==undefined&&typeof options.entityId!=='string')throw Error('Invalid trim pick options.');return applyTrimPick(rawPoint,options);}catch(error){return result(false,error.message);}},
    trimFence(points,options={}){try{if(!options||typeof options!=='object'||Array.isArray(options)||Object.keys(options).some(key=>!['extend','erase','crossing'].includes(key))||Object.keys(options).some(key=>typeof options[key]!=='boolean'))throw Error('Invalid trim fence options.');return applyTrimFence(points,options);}catch(error){return result(false,error.message);}},
    getScriptingLayerCapabilities(){
      const {name,...defaults}=normalizeLayer({name:'0'});
      return {actions:['create','update','set-current'],createPatchFields:[...SCRIPT_LAYER_PROPERTIES],updatePatchFields:['name',...SCRIPT_LAYER_PROPERTIES],setCurrentFields:['op','action','name'],propertyTypes:{name:'string',color:'six-digit-hex-string',lineweight:'finite-number',linetype:'enum',...Object.fromEntries(SCRIPT_LAYER_BOOLEANS.map(key=>[key,'boolean']))},linetypes:[...LINETYPES],lineweight:{minimum:0,maximum:10,units:'mm'},names:{caseSensitive:true,maximumLength:255,nonblank:true,preservedExactly:true},defaults,createChangesCurrentLayer:false,renameReport:'deleted-and-added'};
    },
    getScriptingLayoutCapabilities(){
      return {actions:['create','update'],createFields:['op','action','name','patch'],updateFields:['op','action','layoutId','patch'],createPatchFields:['paper'],updatePatchFields:['name','paper'],paperFields:[...SCRIPT_LAYOUT_PAPER_FIELDS],paperSizes:clone(PAPER_SIZES),orientations:['portrait','landscape'],customSize:'Custom',dimensions:{minimum:10,maximum:5000,units:'mm'},defaults:{paper:normalizePaper()},maximumLayouts:32,names:{caseSensitive:false,maximumLength:255,nonblank:true,preservedExactly:true,reserved:['Model']},identity:'layoutId',createChangesActiveSpace:false,paperUpdate:'merge-existing-and-normalize',report:'net-by-id',reportOrder:'existing-layout-order-then-added'};
    },
    getScriptingViewportCapabilities(){
      return {actions:['create','update'],createFields:['op','action','layoutId','patch'],updateFields:['op','action','layoutId','viewportId','patch'],patchFields:[...SCRIPT_VIEWPORT_FIELDS],frameFields:['x','y','width','height'],boundaryPointFields:['x','y'],modelCenterFields:['x','y','z'],views:clone(SCRIPT_VIEWPORT_VIEWS),defaults:{modelCenter:{x:0,y:0,z:0},scaleDenominator:100,locked:false,frozenLayers:[],workspace:'2d',view:'top',plotBorder:false,layer:'0'},geometryRequiredOnCreate:true,frame:{units:'mm',coordinateMinimum:-1e9,coordinateMaximum:1e9,dimensionMinimum:.01,dimensionMaximum:1e9},boundary:{minimumVertices:3,maximumVertices:64,simple:true,firstVertexStoredOnce:true,frame:'axis-aligned-bounds',rectangleReset:false},scaleDenominator:{minimum:1e-6,maximum:1e9,physicalRatio:true},lineweight:{minimum:0,maximum:10,units:'mm'},linetypes:[...LINETYPES],maximumPerLayout:16,identity:['layoutId','viewportId'],freezeIdentity:'exact-layer-name',createChangesActiveSpace:false,createAutoFits:false,namedView:'orthographic-3d-preserves-other-camera-fields',lockPolicy:'navigation-only-explicit-property-updates-allowed',borderEditPolicy:'source-layer-visible-in-paper-and-unlocked',resizePolicy:'paper-anchored-unless-modelCenter-explicit',movePolicy:'retain-modelCenter',report:'net-by-layout-and-viewport-id',reportOrder:'existing-layout-and-viewport-order-then-added'};
    },
    getScriptingSheetSetCapabilities(){
      return {actions:['create','update','delete'],createFields:['op','action','patch'],updateFields:['op','action','sheetSetId','patch'],deleteFields:['op','action','sheetSetId'],patchFields:['name','layoutIds'],createRequiredPatchFields:['name','layoutIds'],maximumSheetSets:32,layoutIds:{minimum:1,maximum:32,distinct:true,ordered:true,identity:'exact-persisted-layout-id',mustExistOnReplacement:true},names:{caseSensitive:false,maximumLength:255,nonblank:true,preservedExactly:true},identity:'sheetSetId',createAllocatesId:true,renameOnlyRetainsMissing:true,report:'net-by-id',reportOrder:'existing-sheet-set-order-then-added',reportPresent:'sheetSet-step-or-actual-definition-change',resolve:{method:'resolveSheetSet',paramsFields:['sheetSetId'],readOnly:true,allowedWhileBusy:true,missingReferences:'reject-with-inspection',baseToken:'current-document-snapshot-not-output-reservation'},deleteSupported:true,reorderDefinitionsSupported:false};
    },
    getScriptingAnnotationStyleCapabilities(){return{operations:['textStyle','dimStyle'],actions:['create','update','current'],fields:['op','action','name','patch'],currentFields:['op','action','name'],textPatchFields:[...TEXT_STYLE_FIELDS],dimensionPatchFields:[...DIM_STYLE_FIELDS],fontFamilies:[...FONT_FAMILIES],arrowTypes:['closed-filled','architectural-tick'],createRequiresUnusedName:true,updateRequiresExistingName:true,geometryUnits:'model units or paper millimeters',fontMetrics:'registered fixed-family metrics; no font file access',report:'net-by-style-name'};},
    /** Stage a revision privately, validate it, then retain one ordinary Undo entry. */
    applyRevision(options={}) {
      if(state.command)return result(false,'Finish or cancel the active command before scripting.');
      try {
        scriptRecordFields(options,['label','steps','dryRun'],['label','steps'],'Revision');
        const {label,steps,dryRun=false}=options;
        const hasAdvancedStep=validateScriptAdvancedPropertiesBatch(steps,options);
        if(hasAdvancedStep&&typeof dryRun!=='boolean')throw Error('dryRun must be boolean.');
        if(typeof label!=='string'||!label.trim()||label.length>200)throw Error('A revision label of 1–200 characters is required.');
        if(!Array.isArray(steps)||!steps.length||steps.length>500)throw Error('A revision needs 1–500 steps.');
        // Reject structured resource accessors before the size measurement serializes input.
        let hasSheetSetStep=false;
        for(let index=0;index<steps.length;index++){
          const entry=Object.getOwnPropertyDescriptor(steps,String(index));if(entry&&!Object.hasOwn(entry,'value'))throw Error(`Step ${index+1}: operation must be plain data.`);
          const step=entry?.value;let operation=step&&typeof step==='object'?Object.getOwnPropertyDescriptor(step,'op'):null;
          if(!operation&&step&&typeof step==='object')for(let owner=Object.getPrototypeOf(step);owner&&!operation;owner=Object.getPrototypeOf(owner))operation=Object.getOwnPropertyDescriptor(owner,'op');
          if(operation&&!Object.hasOwn(operation,'value'))throw Error(`Step ${index+1}: operation must be plain data.`);
          if(operation?.value==='advancedProperties')try{validateScriptAdvancedPropertiesStep(step);}catch(error){throw Error(`Step ${index+1}: ${error.message}`);}
          if(operation?.value==='layer')try{validateScriptLayerStep(step);}catch(error){throw Error(`Step ${index+1}: ${error.message}`);}
          if(operation?.value==='layout')try{validateScriptLayoutStep(step);}catch(error){throw Error(`Step ${index+1}: ${error.message}`);}
          if(operation?.value==='viewport')try{validateScriptViewportStep(step);}catch(error){throw Error(`Step ${index+1}: ${error.message}`);}
          if(operation?.value==='sheetSet')try{validateScriptSheetSetStep(step);hasSheetSetStep=true;}catch(error){throw Error(`Step ${index+1}: ${error.message}`);}
          if(['textStyle','dimStyle'].includes(operation?.value))try{validateScriptAnnotationStyleStep(step);hasSheetSetStep=true;}catch(error){throw Error(`Step ${index+1}: ${error.message}`);}
        }
        if(hasSheetSetStep)validateScriptStepList(steps);
        if(JSON.stringify(steps).length>1000000)throw Error('Revision steps exceed the one-million-character limit.');
        // Native files nest paper objects by sheet, but the live ordered array
        // can interleave model and paper objects. Preserve that staging order.
        const stageSource=snapshot(),staged=createEditor({...JSON.parse(editor.serialize()),entities:stageSource.entities,layouts:stageSource.layouts});
        for(const value of allocatedLayoutIds)editorLayoutReservations.get(staged).add(value);
        for(const value of allocatedSheetSetIds)editorSheetSetReservations.get(staged).add(value);
        const select=ids=>{if(!Array.isArray(ids)||!ids.length||ids.length>10000||ids.some(value=>typeof value!=='string'))throw Error('Explicit object IDs are required.');staged.select(ids);if(ids.some(value=>!staged.state.selectionIds.includes(value)))throw Error('An object is missing, locked, hidden or outside the active space.');};
        const keys={advancedProperties:['op','id','patch'],text:['op','id','patch'],dimension:['op','id','patch'],grip:['op','id','index','point'],radius:['op','id','radius'],properties:['op','ids','patch'],select:['op','ids'],commands:['op','tokens'],architecture:['op','operation'],space:['op','space','layoutId','viewportId'],layer:['op','action','name','patch'],layout:['op','action','name','layoutId','patch'],viewport:['op','action','layoutId','viewportId','patch'],sheetSet:['op','action','sheetSetId','patch'],textStyle:['op','action','name','patch'],dimStyle:['op','action','name','patch']};
        let index=0;
        for(const step of steps){
          index++;if(!step||typeof step!=='object'||Array.isArray(step)||!keys[step.op]||Object.keys(step).some(key=>!keys[step.op].includes(key)))throw Error(`Step ${index}: unsupported operation or field.`);
          let response;
          switch(step.op){
            case 'advancedProperties':
              validateScriptAdvancedPropertiesStep(step);
              if(staged.state.entities.find(entity=>entity.id===step.id)?.type!=='ELLIPSE')throw Error(`Step ${index}: advancedProperties supports existing top-level ELLIPSE objects only.`);
              response=staged.setAdvancedProperties(step.id,step.patch);break;
            case 'text':response=staged.setTextProperties(step.id,step.patch);break;
            case 'dimension':response=staged.setDimensionProperties(step.id,step.patch);break;
            case 'grip':response=staged.moveGrip(step.id,step.index,step.point);break;
            case 'radius':response=staged.setCircleRadius(step.id,step.radius);break;
            case 'properties':select(step.ids);response=staged.setSelectionProperties(step.patch);break;
            case 'select':select(step.ids);response={ok:true};break;
            case 'space':response=staged.setSpace(step.space,step.layoutId,step.viewportId);break;
            case 'architecture':response=staged.applyArchitecture(step.operation);break;
            case 'layer':
              try{validateScriptLayerStep(step);}catch(error){throw Error(`Step ${index}: ${error.message}`);}
              response=step.action==='create'?staged.addLayer(step.name,step.patch):step.action==='update'?staged.updateLayer(step.name,step.patch):staged.setCurrentLayer(step.name);break;
            case 'layout':
              try{validateScriptLayoutStep(step,staged.state.layouts.find(layout=>layout.id===step.layoutId)?.paper);}catch(error){throw Error(`Step ${index}: ${error.message}`);}
              response=step.action==='create'?staged.addLayout(step.name,step.patch.paper):staged.updateLayout(step.layoutId,step.patch);break;
            case 'viewport':{
              validateScriptViewportStep(step);
              const layout=staged.state.layouts.find(layout=>layout.id===step.layoutId),source=layout?.viewports.find(view=>view.id===step.viewportId),{view,...patch}=step.patch;
              if(view!==undefined){const{target,...camera}=source?.camera3d??DEFAULT_CAMERA3D;patch.workspace='3d';patch.camera3d={...camera,...SCRIPT_VIEWPORT_VIEWS[view],mode:view,projection:'orthographic'};}
              if(step.action==='create'){const frame=patch.frame??viewportFrameFromPoints(patch.boundary);response=staged.addViewport(step.layoutId,frame,patch);}
              else response=staged.updateViewport(step.layoutId,step.viewportId,patch);
              break;
            }
            case 'sheetSet':
              validateScriptSheetSetStep(step);
              response=step.action==='create'?staged.createSheetSet(step.patch):step.action==='update'?staged.updateSheetSet(step.sheetSetId,step.patch):staged.deleteSheetSet(step.sheetSetId);break;
            case 'textStyle':case 'dimStyle':{
              validateScriptAnnotationStyleStep(step);const field=step.op==='textStyle'?'textStyles':'dimStyles',exists=staged.state[field].some(style=>style.name===step.name);if(step.action==='create'&&exists)throw Error(`Step ${index}: style already exists.`);if(step.action!=='create'&&!exists)throw Error(`Step ${index}: style does not exist.`);
              response=step.action==='current'?staged.updateDrawingSettings({[step.op==='textStyle'?'currentTextStyle':'currentDimStyle']:step.name}):step.op==='textStyle'?staged.updateTextStyle(step.name,step.patch):staged.updateDimensionStyle(step.name,step.patch);break;
            }
            case 'commands':
              if(!Array.isArray(step.tokens)||!step.tokens.length||step.tokens.length>1000||step.tokens.some(token=>typeof token!=='string'||token.length>10000))throw Error(`Step ${index}: bounded command text is required.`);
              for(const token of step.tokens){response=staged.execute(token);if(!response.ok)break;}
              break;
          }
          if(!response?.ok)throw Error(`Step ${index}: ${response?.message||'Operation rejected.'}`);
        }
        if(staged.state.command)throw Error('The revision left an unfinished command. No changes were applied.');
        const before=snapshot(),after=clone(Object.fromEntries(Object.keys(before).map(key=>[key,key==='entities'?staged.state.entities.filter(entity=>!architecturalEntity(entity)):staged.state[key]])));
        after.rasterSettings=staged.state.rasterSettings===undefined?undefined:clone(staged.state.rasterSettings);
        const changes={entities:[],layers:[],layouts:[],viewports:[],documentFields:[]},oldObjects=new Map(before.entities.map(entity=>[entity.id,entity])),newObjects=new Map(after.entities.map(entity=>[entity.id,entity]));
        for(const field of ['textStyles','dimStyles'])if(steps.some(step=>step.op===(field==='textStyles'?'textStyle':'dimStyle'))||!sameScriptData(before[field],after[field])){const old=new Map(before[field].map(v=>[v.name,v])),fresh=new Map(after[field].map(v=>[v.name,v]));changes[field]=[];for(const name of new Set([...old.keys(),...fresh.keys()]))if(!sameScriptData(old.get(name),fresh.get(name)))changes[field].push({name,kind:old.has(name)?fresh.has(name)?'updated':'deleted':'added',before:clone(old.get(name)??null),after:clone(fresh.get(name)??null)});}
        for(const value of new Set([...oldObjects.keys(),...newObjects.keys()])){const old=oldObjects.get(value),next=newObjects.get(value);if(!sameScriptData(old,next))changes.entities.push({id:value,kind:old?next?'updated':'deleted':'added',before:clone(old??null),after:clone(next??null)});}
        const oldLayers=new Map(before.layers.map(layer=>[layer.name,layer])),newLayers=new Map(after.layers.map(layer=>[layer.name,layer]));
        // Layer names are their identities; a rename is reported as deletion plus addition.
        for(const name of new Set([...oldLayers.keys(),...newLayers.keys()])){const old=oldLayers.get(name),next=newLayers.get(name);if(!sameScriptData(old,next))changes.layers.push({name,kind:old?next?'updated':'deleted':'added',before:clone(old??null),after:clone(next??null)});}
        const layoutRecords=data=>new Map(data.layouts.map(layout=>[layout.id,{...layout,entities:data.entities.filter(entity=>entity.layoutId===layout.id).map(({layoutId,...entity})=>entity)}])),oldLayouts=layoutRecords(before),newLayouts=layoutRecords(after);
        for(const id of new Set([...oldLayouts.keys(),...newLayouts.keys()])){const old=oldLayouts.get(id),next=newLayouts.get(id);if(!sameScriptData(old,next))changes.layouts.push({id,kind:old?next?'updated':'deleted':'added',before:clone(old??null),after:clone(next??null)});}
        const viewportRecords=data=>new Map(data.layouts.flatMap(layout=>layout.viewports.map(view=>[JSON.stringify([layout.id,view.id]),{layoutId:layout.id,view}]))),oldViewports=viewportRecords(before),newViewports=viewportRecords(after);
        for(const key of new Set([...oldViewports.keys(),...newViewports.keys()])){const old=oldViewports.get(key),next=newViewports.get(key);if(!sameScriptData(old?.view,next?.view))changes.viewports.push({layoutId:(old??next).layoutId,id:(old??next).view.id,kind:old?next?'updated':'deleted':'added',before:clone(old?.view??null),after:clone(next?.view??null)});}
        const oldSets=new Map(before.sheetSets.map(set=>[set.id,set])),newSets=new Map(after.sheetSets.map(set=>[set.id,set])),sheetSetChanges=[];
        for(const id of new Set([...oldSets.keys(),...newSets.keys()])){const old=oldSets.get(id),next=newSets.get(id);if(!sameScriptData(old,next))sheetSetChanges.push({id,kind:old?next?'updated':'deleted':'added',before:clone(old??null),after:clone(next??null)});}
        if(sheetSetChanges.length||hasSheetSetStep)changes.sheetSets=sheetSetChanges;
        for(const key of Object.keys(before).filter(key=>key!=='entities'))if(!sameScriptData(before[key],after[key]))changes.documentFields.push(key);
        const changed=!sameScriptData(before,after);
        if(!dryRun&&changed){restore(after);record(before);}
        return {...result(true,dryRun?`Preview: ${label}`:`Revision: ${label}`,!dryRun&&changed),label,dryRun,changes,wouldChange:changed};
      }catch(error){return result(false,error.message);}
    },
    applyArchitecture(operation){
      if(operation?.type==='exportSection')return editor.addRoomSection(operation);
      if(state.command)return result(false,'Finish or cancel the active command before editing Architecture.');
      if(state.activeSpace==='paper')return result(false,'Architectural source is edited in model space.');
      try{
        const source=operation?.type==='regenerate'?state.architecture:applyArchitectureEdit(state.architecture,operation,state.settings);
        const before=snapshot(),normalized=normalizeDocument({...state,...before,architecture:source});
        Object.assign(state,normalized);normalized.entities.forEach(entity=>allocatedIds.add(entity.id));validateSelection();
        return result(true,normalized.architectureDerived.diagnostics?.length?'Architectural source accepted. Review generation diagnostics in Architecture.':'Architectural model updated.',record(before));
      }catch(error){return result(false,`Architecture rejected: ${error.message}`);}
    },
    getArchitectureOwner(entityId){return clone(state.architectureDerived?.owners?.[entityId]??null);},
    getArchitectureReport(){return clone({schemaVersion:state.architecture?.schemaVersion??6,modelUnits:state.settings.units,source:state.architecture,derived:state.architectureDerived,spaces:state.architectureDerived?.spaces??[],roofGeometryFingerprint:state.architectureDerived?.roofGeometryFingerprint??null,framingStatus:'unverified',trussDesignManufacturingComplexitySurcharge:0});},
    addRoomSection(options={}){
      if(state.command)return result(false,'Finish or cancel the active command before exporting a room section.');
      if(state.activeSpace==='paper')return result(false,'Export architectural sections in model space.');
      try{
        drawingLayerReady();if(!state.architecture)throw Error('An architectural model is required.');
        const intent=state.architecture.rooms.find(room=>room.id===options.roomId),region=state.architectureDerived.rooms.find(room=>room.id===options.roomId),analysis=state.architectureDerived.spaces?.find(room=>room.roomId===options.roomId);
        if(!intent||!region||!analysis||!['ok','infeasible'].includes(analysis.status))throw Error('A complete supported room clearance analysis is required for a dimensioned section.');
        const room={...region,...intent,boundary:region.boundary},section=buildRoomSection({analysis,room,axis:options.axis??'x',coordinate:options.coordinate});
        if(section.status!=='ok')throw Error(section.message??section.diagnostics?.map(d=>d.message??d).join(' ')??'The requested section is unsupported.');
        const origin=point(options.origin??{x:0,y:0}),unit=25.4/physicalScale(state.settings),height=3*unit,gap=12*unit,floor=room.floorElevation;
        const station=p=>section.axis==='y'?p.y-section.start.y:p.x-section.start.x;
        const project=p=>point({x:origin.x+station(p),y:origin.y+p.z-floor});
        const generated=[],line=(a,b)=>{const start=project(a),end=project(b);if(!samePoint(start,end))generated.push({id:id(),type:'LINE',layer:state.currentLayer,start,end});};
        for(const segment of section.segments??[])line(segment.start,segment.end);
        for(const segment of section.roofSegments??[])line(segment.start,segment.end);
        const profiles=section.profileSegments??section.profiles??{};for(const profile of Object.values(profiles)){if(Array.isArray(profile)&&profile.length===2&&profile[0]?.x!==undefined)line(profile[0],profile[1]);else if(Array.isArray(profile))for(const interval of profile)if(Array.isArray(interval)&&interval.length===2)line(interval[0],interval[1]);}
        const title=`${room.label} | ${section.axis.toUpperCase()} section | ${room.ceilingType==='tray'&&section.acceptedCeilingFeasible===false?'INFEASIBLE accepted tray | ':analysis.status==='infeasible'?'INFEASIBLE declared clearance | ':''}fixed-roof geometry, framing unverified`;
        generated.push({id:id(),type:'TEXT',layer:state.currentLayer,position:{x:origin.x,y:origin.y-gap},text:title,height,rotation:0,style:state.currentTextStyle});
        const dimension=(value,index,label)=>{if(!finite(value)||value<=floor)return;generated.push({id:id(),type:'DIMENSION',kind:'aligned',layer:state.currentLayer,p1:{x:origin.x,y:origin.y},p2:{x:origin.x,y:origin.y+value-floor},placement:{x:origin.x-gap*(index+1),y:origin.y+(value-floor)/2},style:state.currentDimStyle,scale:1,textOverride:`${label}: <>`});};
        dimension(room.ceilingElevation,0,room.ceilingType==='tray'?'Tray base':'Current');if(section.dimensions.currentRaisedCeilingElevation!=null){dimension(section.dimensions.currentRaisedCeilingElevation,1,'Tray raised');dimension(room.targetCeilingElevation,2,'Flat target');dimension(analysis.maxFlatCeilingElevation,3,'Maximum flat');}else{dimension(room.targetCeilingElevation,1,'Target');dimension(analysis.maxFlatCeilingElevation,2,'Maximum');}
        if(!(section.length>0)||!generated.length)throw Error('The requested section contains no drawable interval.');
        generated.push({id:id(),type:'DIMENSION',kind:'aligned',layer:state.currentLayer,p1:{x:origin.x,y:origin.y},p2:{x:origin.x+section.length,y:origin.y},placement:{x:origin.x+section.length/2,y:origin.y-gap*2},style:state.currentDimStyle,scale:1});
        const before=snapshot(),normalized=normalizeDocument({...state,...before,entities:[...before.entities,...generated]});Object.assign(state,normalized);normalized.entities.forEach(entity=>allocatedIds.add(entity.id));state.selectionIds=generated.map(entity=>entity.id);validateSelection();
        return {...result(true,'Dimensioned static section exported as ordinary model-space geometry. Roof and architectural source are unchanged.',record(before)),section:clone(section),entityIds:generated.map(entity=>entity.id)};
      }catch(error){return result(false,`Section rejected: ${error.message}`);}
    },
    detachArchitectureSelection(){
      if(state.command)return result(false,'Finish or cancel the active command before detaching.');
      const selected=state.entities.filter(entity=>state.selectionIds.includes(entity.id)&&architecturalEntity(entity)&&selectable(entity));
      if(!selected.length)return result(false,'Select generated architectural objects to copy to ordinary geometry.');
      try{const copies=selected.map(entity=>({...clone(entity),id:id()}));check3DResources(copies);const before=snapshot();state.entities.push(...copies);state.selectionIds=copies.map(entity=>entity.id);return result(true,'Detached ordinary copies created; the architectural source remains authoritative.',record(before));}catch(error){return result(false,error.message);}
    },
    execute(input,options={}) {
      const inputText = typeof input === 'string' ? state.commandPhase==='text'?input:input.trim() : input;
      const priorPrompt = state.prompt;
      let response;
      try {
        const normalizedToken = typeof inputText === 'string' ? inputText.toUpperCase().replace(/^[_.]+/, '') : '';
        const token=state.command?normalizedToken:resolveCommandAlias(normalizedToken);
        if (['ESC', 'ESCAPE', 'CANCEL'].includes(token)) response = editor.cancel();
        else if(state.commandPhase==='trim-system-variable'&&state.command==='PICKADD'){if(inputText!=='')setPickAdd(scalar(inputText,'PICKADD'));response=finish(`PICKADD is ${userPickAdd}.`);}
        else if(state.commandPhase==='trim-system-variable'){
          const value=scalar(inputText,state.command),limit=state.command==='PROJMODE'?2:1;if(!Number.isInteger(value)||value<0||value>limit)throw Error(`${state.command} requires an integer from zero through ${limit}.`);
          const patch=state.command==='TRIMEXTENDMODE'?{trimExtendMode:value?'quick':'standard'}:state.command==='EDGEMODE'?{trimEdgeExtend:Boolean(value)}:{trimProject:['none','ucs','view'][value]};editor.updateDraftingSettings(patch);response=finish('Trim/extend preference updated.');
        }
        else if(trimCommand())response=executeTrim(inputText,token);
        else if(state.command==='WALL'){
          if(inputText===''||['C','CLOSE'].includes(token)){
            const points=clone(state.commandPoints),closed=['C','CLOSE'].includes(token);if(points.length<(closed?3:2))throw Error('WALL requires at least two points, or three to close.');
            response=commandAPI(()=>editor.applyArchitecture({type:'addWalls',points,closed,thickness:parseLength('6"',state.settings),baseElevation:0,bearingElevation:parseLength("9'",state.settings),referenceFace:'center',role:'unknown'}));
          }else if(['U','UNDO'].includes(token)){state.commandPoints.pop();response=result(true,'Last wall point removed.');}
          else response=editor.submitPoint(parsePoint2D(inputText,state.commandPoints.at(-1)??{x:0,y:0},state.settings));
        }
        else if(state.commandPhase==='text')response=editor.submitText(typeof input==='string'?input:String(input));
        else if(state.command==='MVIEW'){
          if(state.commandPhase==='viewport-first'&&['P','POLYGONAL'].includes(token)){state.commandPhase='viewport-polygon';state.commandPoints=[];state.commandData.targetKind='point';state.prompt='MVIEW Specify polygon vertex (mm), then Close:';response=result(true,'Collect a simple closed straight viewport boundary.');}
          else if(state.commandPhase==='viewport-first'&&['O','OBJECT'].includes(token)){state.commandPhase='viewport-object';state.commandData.targetKind='object';state.prompt='MVIEW Select closed PLINE/RECTANG (source retained):';const selected=editor.getSelectionObjects();response=selected.length===1?viewportFromObject(selected[0].id):result(true,'Pick one closed straight boundary.');}
          else if(state.commandPhase==='viewport-polygon'&&(inputText===''||['C','CLOSE'].includes(token)))response=completeViewport(state.commandPoints,true);
          else if(state.commandPhase==='viewport-polygon'&&['U','UNDO'].includes(token)){if(!state.commandPoints.length)throw Error('No viewport polygon vertex to undo.');state.commandPoints.pop();response=result(true,'Last viewport polygon vertex removed.');}
          else if(state.commandPhase==='viewport-object'){if(typeof inputText==='string'&&objectById(inputText))response=viewportFromObject(inputText);else response=editor.submitPoint(parseCoordinate(inputText,state.lastPoint));}
          else response=editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
        }
        else if(state.command==='ELLIPSE'){
          const endpoint=['ellipse-start','ellipse-end'].includes(state.commandPhase);
          if(state.commandPhase==='axis-first'&&['A','ARC'].includes(token)){state.commandData.ellipseArc=true;state.prompt='ELLIPSE Arc: specify first axis endpoint or [Center]:';response=result(true,'Elliptical arc construction selected.');}
          else if(state.commandPhase==='axis-first'&&['C','CENTER'].includes(token)){state.commandPhase='ellipse-center';state.prompt='ELLIPSE Specify center:';response=result(true,'Center construction selected.');}
          else if(endpoint&&['P','PARAMETER','A','ANGLE'].includes(token)){state.commandData.ellipseMode=['P','PARAMETER'].includes(token)?'parameter':'angle';ellipseEndpointPrompt();response=result(true,'Endpoint input mode updated; accepted start retained.');}
          else if(['ARC','R','ROTATION','I','ISOCIRCLE','INCLUDED','INCLUDEDANGLE'].includes(token)||!endpoint&&token==='A')response=result(false,'Choose Arc at the initial ELLIPSE prompt. Rotation, Isocircle and Included Angle are unavailable.');
          else if(endpoint&&scalarInput(inputText))response=acceptEllipseParameter(ellipseScalarParameter(angleScalar(inputText)));
          else if(state.commandPhase==='minor-distance'&&scalarInput(inputText))response=completeEllipse(lengthScalar(inputText));
          else response=editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
        }else if(state.command==='SPLINE'){
          if(['M','METHOD'].includes(token)){state.commandPhase='method';state.commandData.targetKind='none';state.prompt='SPLINE Enter method [CV] <CV>:';response=result(true,'Only cubic control-vertex construction is supported.');}
          else if(state.commandPhase==='method'){if(inputText===''||['CV','CONTROLVERTICES'].includes(token)){state.commandPhase='control-point';state.commandData.targetKind='point';state.prompt='SPLINE Specify control vertex:';response=result(true,'CV method selected.');}else response=result(false,'Fit-point/other-degree methods are unsupported; choose CV.');}
          else if(inputText===''){if(state.commandPoints.length<4)response=result(false,'A cubic SPLINE requires at least four control vertices.');else response=finish('Open cubic SPLINE completed.');}
          else if(['U','UNDO'].includes(token)){if(!state.commandPoints.length)response=result(false,'No SPLINE control vertex to undo.');else{state.commandPoints.pop();if(state.commandPoints.length<4){state.entities=state.entities.filter(entity=>entity.id!==transactionIds[0]);transactionIds=[];}else{const spline=state.entities.find(entity=>entity.id===transactionIds[0]);spline.controlPoints=clone(state.commandPoints);spline.knots=makeClampedKnots(state.commandPoints.length);}if(state.commandPoints.length)state.lastPoint={...state.commandPoints.at(-1)};response=result(true,'Last SPLINE control vertex removed.',true);}}
          else if(['C','CLOSE','F','FIT','D','DEGREE'].includes(token))response=result(false,'SPLINE supports open degree-three CV construction; periodic/Fit/degree options are unsupported.');
          else response=editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
        }else if(['BLOCK','INSERT'].includes(state.command)&&state.commandPhase!=='selection'){
          if(state.commandPhase==='name'){
            if(typeof inputText!=='string'||!validLayerName(inputText))response=result(false,'Enter a valid nonempty block name.');
            else if(state.command==='BLOCK'&&state.blocks.some(block=>block.name===inputText))response=result(false,'That block name already exists; redefining blocks is unsupported.');
            else if(state.command==='INSERT'&&!state.blocks.some(block=>block.name===inputText))response=result(false,`Block not found. Available: ${state.blocks.map(block=>block.name).join(', ')||'(none)'}`);
            else{state.commandData.blockName=inputText;state.commandPhase=state.command==='BLOCK'?'block-base':'position';state.commandData.targetKind='point';state.prompt=state.command==='BLOCK'?'BLOCK Specify base point:':'INSERT Specify insertion point:';response=result(true,'Block name accepted.');}
          }else if(state.commandPhase==='insert-scale'){const scale=inputText===''?1:positive(scalar(inputText,'Block scale'),'Block scale');state.commandData.scale=scale;state.commandPhase='insert-angle';state.prompt='INSERT Specify rotation angle <0>:';response=result(true,'Uniform scale accepted.');}
          else if(state.commandPhase==='insert-angle')response=completeInsert(inputText===''?0:angleScalar(inputText));
          else response=editor.submitPoint(parseCoordinate(inputText,state.lastPoint));
        }else if(state.command==='ARRAYRECT'&&state.commandPhase!=='selection'){
          const value=['rows','columns'].includes(state.commandPhase)?scalar(inputText,state.commandPhase):lengthScalar(inputText);if(['rows','columns'].includes(state.commandPhase)){
            if(!Number.isInteger(value)||value<1||value>100)throw new Error('Array rows/columns must be integers from 1 through 100.');state.commandData[state.commandPhase]=value;
            if(state.commandPhase==='rows'){state.commandPhase='columns';state.prompt='ARRAYRECT Enter column count (1..100):';}else{if(state.commandData.rows*value>1000||transformSources.length*(state.commandData.rows*value-1)>10000)throw new Error('Array exceeds the 1000-cell/10000-copy limit.');state.commandPhase='row-spacing';state.prompt='ARRAYRECT Specify signed row spacing:';}response=result(true,'Array count accepted.');
          }else if(state.commandPhase==='row-spacing'){if(value===0&&state.commandData.rows>1)throw new Error('Multiple array rows require nonzero spacing.');state.commandData.rowSpacing=value;state.commandPhase='column-spacing';state.prompt='ARRAYRECT Specify signed column spacing:';response=result(true,'Row spacing accepted.');}
          else{if(value===0&&state.commandData.columns>1)throw new Error('Multiple array columns require nonzero spacing.');state.commandData.columnSpacing=value;response=completeArray();}
        }else if(['FILLET','CHAMFER'].includes(state.command)){
          if(state.commandPhase==='radius'){if(['R','RADIUS'].includes(token))response=result(true,'Enter the nonnegative fillet radius.');else{const radius=lengthScalar(inputText);if(radius<0)throw new Error('FILLET radius must be nonnegative.');state.commandData.radius=radius;state.commandPhase=state.commandData.cornerFirst?'second-line':'first-line';state.commandData.targetKind='object';state.prompt=`FILLET Pick ${state.commandData.cornerFirst?'second':'first'} LINE near the side to retain:`;response=result(true,'Radius accepted.');}}
          else if(state.commandPhase==='distance-first'){if(['D','DISTANCE'].includes(token))response=result(true,'Enter the first chamfer distance.');else{const value=lengthScalar(inputText);if(value<0)throw new Error('CHAMFER distances must be nonnegative.');state.commandData.distance1=value;state.commandPhase='distance-second';state.prompt='CHAMFER Specify second nonnegative distance:';response=result(true,'First distance accepted.');}}
          else if(state.commandPhase==='distance-second'){const value=lengthScalar(inputText);if(value<0)throw new Error('CHAMFER distances must be nonnegative.');state.commandData.distance2=value;state.commandPhase='first-line';state.commandData.targetKind='object';state.prompt='CHAMFER Pick first LINE near the side to retain:';response=result(true,'Second distance accepted.');}
          else if(state.command==='FILLET'&&['R','RADIUS'].includes(token)){state.commandPhase='radius';state.commandData.targetKind='none';state.prompt='FILLET Specify nonnegative radius:';response=result(true,'Specify another radius.');}
          else if(typeof inputText==='string'&&state.entities.some(entity=>entity.id===inputText))response=chooseCornerOrHatch(inputText);
          else response=editor.submitPoint(parseCoordinate(inputText,state.lastPoint));
        }else if(state.command==='HATCH'){
          if(state.commandPhase==='pattern'){if(inputText===''||['S','SOLID'].includes(token)){state.commandData.pattern='solid';state.commandPhase='boundary';state.commandData.targetKind='object';state.prompt='HATCH Pick one closed boundary object:';response=result(true,'Solid pattern selected.');}else if(['P','PARALLEL'].includes(token)){state.commandData.pattern='parallel';state.commandPhase='hatch-angle';state.prompt='HATCH Specify parallel-line angle:';response=result(true,'Parallel pattern selected.');}else response=result(false,'HATCH supports Solid or Parallel only.');}
          else if(state.commandPhase==='hatch-angle'){state.commandData.angle=angleScalar(inputText)%180;state.commandPhase='hatch-spacing';state.prompt='HATCH Specify positive line spacing:';response=result(true,'Pattern angle accepted.');}
          else if(state.commandPhase==='hatch-spacing'){state.commandData.spacing=positive(lengthScalar(inputText),'Hatch spacing');state.commandPhase='boundary';state.commandData.targetKind='object';state.prompt='HATCH Pick one closed boundary object:';response=result(true,'Pattern spacing accepted.');}
          else if(typeof inputText==='string'&&state.entities.some(entity=>entity.id===inputText))response=chooseCornerOrHatch(inputText);
          else response=editor.submitPoint(parseCoordinate(inputText,state.lastPoint));
        }else if(state.command==='MATCHPROP')response=matchPropExecute(inputText,token);
        else if(DIM_CHAIN_COMMANDS.has(state.command))response=dimChainExecute(inputText,token);
        else if(state.command==='STRETCH'&&state.commandPhase==='base'&&(inputText===''||['D','DISPLACEMENT'].includes(token)))response=displacementPrompt();
        else if(state.command==='STRETCH'&&state.commandPhase==='displacement')response=inputText===''?result(false,'Enter a displacement such as 10,5 or 25<30.'):applyDisplacement(parseCoordinate(inputText,displacementOrigin()));
        else if(state.command==='STRETCH'&&state.commandPhase==='target'&&inputText==='')response=applyDisplacement(state.commandPoints[0]);
        else if(state.command==='STRETCH'&&state.commandPhase==='target'&&scalarInput(inputText))response=editor.submitPoint(directDistanceDestination(inputText,options));
        else if(state.command==='STRETCH')response=editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
        else if(state.command==='PEDIT'&&state.commandPhase!=='selection'){
          if(state.commandPhase==='convert'){if(inputText===''||['Y','YES'].includes(token))response=peditChange('convert');else if(['N','NO'].includes(token))response=finish('PEDIT conversion declined.');else response=result(false,'Choose Yes or No.');}
          else if(state.commandPhase==='join-selection'){if(inputText==='')response=peditJoin();else if(['ALL','SELECT ALL'].includes(token))response=editor.select(state.entities.filter(entity=>entity.id!==state.commandData.peditId).map(entity=>entity.id),{add:true});else if(typeof inputText==='string'&&state.entities.some(entity=>entity.id===inputText))response=editor.select([inputText],{add:true});else response=editor.submitPoint(parseCoordinate(inputText,state.lastPoint));}
          else if(inputText===''){state.selectionIds=[];response=finish('PEDIT completed.');}
          else if(['O','OPEN','C','CLOSE','R','REVERSE'].includes(token))response=peditChange(({O:'open',OPEN:'open',C:'close',CLOSE:'close',R:'reverse',REVERSE:'reverse'})[token]);
          else if(['J','JOIN'].includes(token)){state.selectionIds=[];state.commandPhase='join-selection';state.commandData.targetKind='object';state.prompt='PEDIT Select additional LINE/open PLINE paths, then Enter:';response=result(true,'Select connected paths.');}
          else if(['U','UNDO'].includes(token)){const previous=editingSteps.pop();if(!previous)response=result(false,'No PEDIT edit to undo.');else{restore(previous);peditOptionPrompt();response=result(true,'Last PEDIT edit removed.',true);}}
          else response=result(false,'PEDIT supports Open, Close, Join, Reverse, Undo or Enter.');
        }
        else if(state.command==='LAYOUT'){
          if(state.commandPhase==='layout-option'){const option=({N:'new',NEW:'new',S:'set',SET:'set',D:'delete',DELETE:'delete',R:'rename',RENAME:'rename'})[token];if(!option)response=result(false,'Choose New, Set, Delete or Rename.');else{state.commandData.layoutOption=option;state.commandPhase='layout-name';state.prompt=`LAYOUT Enter ${option==='new'?'new':'existing'} layout name:`;response=result(true,'Specify a layout name.');}}
          else if(state.commandPhase==='layout-rename'){response=commandAPI(()=>editor.updateLayout(state.commandData.layoutId,{name:inputText}));}
          else{const option=state.commandData.layoutOption,layout=state.layouts.find(item=>item.name.toLowerCase()===inputText.toLowerCase());if(option==='new')response=commandAPI(()=>editor.addLayout(inputText));else if(!layout)response=result(false,'Layout does not exist.');else if(option==='rename'){state.commandData.layoutId=layout.id;state.commandPhase='layout-rename';state.prompt='LAYOUT Enter new name:';response=result(true,'Existing layout accepted.');}else response=commandAPI(()=>option==='delete'?editor.deleteLayout(layout.id):editor.setSpace('paper',layout.id));}
        }
        else if(state.command==='LEADER'){
          if(inputText===''){if(state.commandPoints.length<2)response=result(false,'LEADER needs at least two points.');else{state.commandPhase='text';state.commandData.targetKind='none';state.commandData.textEntity={type:'TEXT',position:{...state.commandPoints.at(-1)},text:'',height:state.commandData.height,rotation:0,style:state.commandData.style};state.prompt='LEADER Enter single-line text:';response=result(true,'Leader landing accepted.');}}
          else if(['U','UNDO'].includes(token)){if(!state.commandPoints.length)response=result(false,'No LEADER point to undo.');else{state.commandPoints.pop();response=result(true,'Leader point removed.');}}
          else response=editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
        }
        else if(state.command==='MVIEW')response=editor.submitPoint(parseInputPoint(inputText));
        else if(state.command==='UCS'){
          if(state.commandPhase==='ucs-choice'){if(inputText===''||['W','WORLD','XY','XZ','YZ'].includes(token))response=commandAPI(()=>editor.setUCS(inputText===''||['W','WORLD'].includes(token)?'WORLD':token));else if(['3','3P','3POINT'].includes(token)){state.commandPhase='ucs-origin';state.commandData.targetKind='point';state.prompt='UCS Specify WCS origin (X,Y,Z):';response=result(true,'Specify three noncollinear WCS points.');}else if(['F','FACE'].includes(token)){state.commandPhase='ucs-face';state.commandData.targetKind='object';state.prompt='UCS Choose a MESH entity ID, then its zero-based face index:';response=result(true,'Align to an existing planar mesh face.');}else response=result(false,'UCS supports World, XY, XZ, YZ, 3point or Face.');}
          else if(state.commandPhase==='ucs-face'){const source=state.entities.find(entity=>entity.id===inputText);if(source?.type!=='MESH'||!visible(source))response=result(false,'Choose a visible model MESH entity ID.');else{state.commandData.faceEntityId=source.id;state.commandPhase='ucs-face-index';state.commandData.targetKind='none';state.prompt=`UCS Enter face index 0..${source.faces.length-1}:`;response=result(true,'Mesh accepted.');}}
          else if(state.commandPhase==='ucs-face-index'){const index=scalar(inputText,'Face index');response=commandAPI(()=>editor.setUCSFromFace(state.commandData.faceEntityId,index));}
          else response=editor.submitPoint(parseCoordinate3D(inputText,state.lastPoint,inputSettings()));
        }
        else if(state.command==='VPOINT')response=editor.submitPoint(parseCoordinate3D(inputText));
        else if(state.command==='PLAN'){
          if(inputText===''||['C','CURRENT','W','WORLD'].includes(token)){const world=['W','WORLD'].includes(token),plane=world?constructionPlane(presetUCS()):editor.getConstructionPlane(),camera=normalizeCamera3D({...state.camera3d,...planeCamera(plane),...(world?{yaw:-90,pitch:90,roll:0,mode:'top'}:{})});response=commandAPI(()=>editor.set3DView(camera));}
          else response=result(false,'PLAN supports Current or World.');
        }
        else if(state.command==='3DORBITCTR')response=editor.submitPoint(parseCoordinate(inputText,state.lastPoint));
        else if(state.command==='3DPOLY'){
          if(inputText==='')response=finish('3DPOLY completed.');
          else if(['U','UNDO'].includes(token)){
            if(state.commandPoints.length<2)response=result(false,'No 3DPOLY segment to undo.');
            else{state.commandPoints.pop();const path=state.entities.find(entity=>entity.id===transactionIds[0]);if(state.commandPoints.length===1){state.entities=state.entities.filter(entity=>entity.id!==transactionIds[0]);transactionIds=[];}else path.points=clone(state.commandPoints);state.lastPoint={...state.commandPoints.at(-1)};updateLinePrompt();response=result(true,'Last 3DPOLY segment removed.',true);}
          }else if(['C','CLOSE'].includes(token)){
            response=closePolyline3D(options.createSurface===undefined?true:options.createSurface);
          }else response=editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
        }else if(['BOX','CYLINDER','SPHERE'].includes(state.command)||state.command==='EXTRUDE'&&state.commandPhase==='height'){
          if(['radius','height'].includes(state.commandPhase)&&scalarInput(inputText)){
            const value=lengthScalar(inputText);if(state.commandPhase==='radius'&&state.command==='CYLINDER'){validateCylinderRadius(worldToPlane(state.commandPoints[0],state.commandData.plane),value);state.commandData.radius=value;state.commandPhase='height';state.commandData.heightBase={...state.commandPoints[0]};state.commandData.heightDirection=clone(state.commandData.plane.normal);state.prompt='CYLINDER Specify nonzero height:';response=result(true,'Radius accepted.');}
            else response=completePrimitive(value);
          }else if(inputText==='')response=result(false,'Enter the requested 3D point or numeric value, or Escape to cancel.');
          else response=editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
        }
        else if(state.command==='TEXT'||state.command==='MTEXT'){
          if(state.command==='MTEXT'&&state.commandPhase==='second-corner'&&['H','HEIGHT'].includes(token)){state.commandPhase='mtext-height';state.prompt='MTEXT Specify text height:';response=result(true,'Specify positive text height.');}
          else if(['height','mtext-height'].includes(state.commandPhase)){
            const height=inputText===''?state.commandData.height:positive(lengthScalar(inputText),'Text height');state.commandData.height=height;
            state.commandPhase=state.command==='TEXT'?'rotation':'second-corner';state.prompt=state.command==='TEXT'?'TEXT Specify rotation angle:':'MTEXT Specify opposite corner:';response=result(true,'Text height accepted.');
          }else if(state.commandPhase==='rotation'&&(inputText===''||scalarInput(inputText))){
            state.commandData.rotation=inputText===''?state.commandData.rotation:angleScalar(inputText);state.commandPhase='text';state.commandData.targetKind='none';state.prompt='TEXT Enter text:';response=result(true,'Text rotation accepted.');
          }else response=editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
        }else if(DIM_COMMANDS.has(state.command)){
          if(state.command==='DIMLINEAR'&&state.commandPhase==='placement'&&['H','HORIZONTAL','V','VERTICAL'].includes(token)){
            state.commandData.axisAngle=['H','HORIZONTAL'].includes(token)?0:90;response=result(true,'Dimension direction accepted.');
          }else response=editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
        }else if(['DIST','ID','AREA'].includes(state.command)){
          if(state.command==='AREA'&&['U','UNDO'].includes(token)){
            if(!state.commandPoints.length)response=result(false,'No AREA point to undo.');
            else{state.commandPoints.pop();if(state.commandPoints.length)state.lastPoint={...state.commandPoints.at(-1)};state.prompt=state.commandPoints.length?'AREA Specify next point or Enter to finish:':'AREA Specify first point:';response=result(true,'Last AREA point removed.');}
          }else if(state.command==='AREA'&&(inputText===''||['C','CLOSE'].includes(token))){
            if(state.commandPoints.length<3)response=result(false,'AREA requires at least three points.');
            else{const origins=state.commandPoints,base=origins[0];let area=0,perimeter=0;origins.forEach((p,index)=>{const q=origins[(index+1)%origins.length];area+=(p.x-base.x)*(q.y-base.y)-(q.x-base.x)*(p.y-base.y);perimeter+=Math.hypot(q.x-p.x,q.y-p.y);});if(!finite(area)||!finite(perimeter))throw new Error('Measurement exceeds the supported numeric range.');response=finishMeasurement({kind:'area',area:Math.abs(area)/2,perimeter});}
          }else response=editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
        }
        else if(state.command==='IMAGEFRAME'){if(inputText===''){idle();response=result(true,'Image frame policy unchanged.');}else if(/^[012]$/.test(inputText))response=commandAPI(()=>editor.updateRasterSettings({frame:Number(inputText)}));else response=result(false,'IMAGEFRAME accepts only0,1,or2.');}
        else if (state.command === 'ZOOM') {
          if (token === 'E' || token === 'EXTENTS') {
            response=commandAPI(()=>editor.fitView());
          } else if (/XP$/i.test(inputText)) {
            const view=editor.getActiveViewport();
            if(state.activeSpace!=='model'||!view)response=result(false,'ZOOM XP requires an active unlocked model viewport.');
            else{const factor=parseViewportZoomFactor(inputText),scaleDenominator=modelUnitMillimeters(state.settings)/factor;response=commandAPI(()=>editor.updateViewport(state.activeLayoutId,view.id,{scaleDenominator},{navigation:true}));}
          } else if (inputText === '') { idle(); response = result(true, 'ZOOM canceled.'); }
          else response = result(false, 'ZOOM supports E (Extents) or factorXP in an unlocked model viewport. XP means paper mm per model unit.');
        } else if (SELECT_COMMANDS.has(state.command) && state.commandPhase === 'selection') {
            if (inputText === '') response = acceptTransformSelection();
            else if (['ALL', 'SELECT ALL'].includes(token)) response = editor.select(allObjects().map(entity => entity.id), { add: true });
            else if (['LAST', 'L'].includes(token)) { const last = allObjects().filter(editable).at(-1); response = last ? editor.select([last.id], { add: true }) : result(false, 'No objects available.'); }
            else if (typeof inputText === 'string' && objectById(inputText)) response = editor.select([inputText], { add: true });
            else response = editor.submitPoint(parseCoordinate(inputText, state.lastPoint));
        } else if (state.command === 'LIST' && state.commandPhase === 'selection') {
            if (inputText === '') response = finishList(state.selectionIds);
            else if (['ALL', 'SELECT ALL'].includes(token)) response = editor.select(allObjects().map(entity => entity.id), { add: true });
            else if (['LAST', 'L'].includes(token)) { const last = allObjects().filter(editable).at(-1); response = last ? editor.select([last.id], { add: true }) : result(false, 'No objects available.'); }
            else if (typeof inputText === 'string' && objectById(inputText)) response = editor.select([inputText], { add: true });
            else response = editor.submitPoint(parseCoordinate(inputText, state.lastPoint));
        } else if (state.command === 'CUTCLIP') response = result(false, 'CUTCLIP awaits clipboard acknowledgement; Escape cancels without erasing.');
        else if (state.command === 'COPYBASE') {
          if (inputText === '') response = result(false, 'Specify an explicit clipboard base point.');
          else response = editor.submitPoint(parseCoordinate(inputText, state.lastPoint));
        } else if (state.command === 'PASTECLIP') {
          if (inputText === '') response = result(false, 'Specify an insertion point or press Escape.');
          else response = pasteClipboard(parseCoordinate(inputText, clipboard.base));
        } else if (REPEATED_EDITS.has(state.command)) {
          if (state.command === 'OFFSET' && state.commandPhase === 'distance' && (inputText === '' || ['T', 'THROUGH'].includes(token))) {
            const choice = inputText === '' ? offsetMemory : 'through';
            if (choice === null) response = result(false, 'Enter an offset distance or Through.');
            else { offsetMemory = choice; state.commandData.through = choice === 'through'; if (!state.commandData.through) state.commandData.distance = choice; state.commandPhase = 'object'; state.commandData.targetKind = 'object'; state.prompt = 'OFFSET Select object to offset or [Undo] <finish>:'; response = result(true, state.commandData.through ? 'Each offset passes through the point you pick.' : 'Offset distance accepted.'); }
          }
          else if (['U', 'UNDO'].includes(token)) response = editingUndo();
          else if (inputText === '') { state.selectionIds = []; response = finish(`${state.command} completed.`); }
          else if (state.command === 'OFFSET' && state.commandPhase === 'distance') {
            const distance = lengthScalar(inputText);
            if (distance <= 0) throw new Error('Offset distance must be positive and finite.');
            offsetMemory = distance; state.commandData.through = false;
            state.commandData.distance = distance; state.commandPhase = 'object'; state.commandData.targetKind = 'object';
            state.prompt = 'OFFSET Select object to offset or [Undo] <finish>:'; response = result(true, 'Offset distance accepted.');
          } else if (typeof inputText === 'string' && state.entities.some(entity => entity.id === inputText) && state.commandData.targetKind === 'object') {
            const entity = state.entities.find(entity => entity.id === inputText);
            if (!editable(entity)) response = result(false, 'Object must be visible and unlocked.');
            else {
              if (state.command === 'OFFSET') {
                if (!OFFSET_TYPES.includes(entity.type)) throw new Error('OFFSET supports LINE, ARC, CIRCLE, RECTANG and straight PLINE.');
                straightOnly(entity,'OFFSET');
                state.commandData.offsetSource = clone(entity); state.commandPhase = 'side'; state.commandData.targetKind = 'point'; offsetSidePrompt();
                response = result(true, 'OFFSET object accepted.');
              } else response = result(false, 'TRIM/EXTEND require a point identifying which end or segment to edit.');
            }
          } else response = editor.submitPoint(parseCoordinate(inputText, state.lastPoint));
        } else if (state.command === 'BREAK') {
          if (inputText === '') response = result(false, 'Specify both break points or press Escape.');
          else response = editor.submitPoint(parseCoordinate(inputText, state.commandPoints.at(-1) ?? state.lastPoint));
        } else if (TRANSFORMS.has(state.command)) {
          if(state.command==='ROTATE3D'&&state.commandPhase==='axis'){
            if(!['X','Y','Z'].includes(token))response=result(false,'ROTATE3D supports world axis X, Y or Z only.');
            else{state.commandData.axis=token;state.commandPhase='base';state.commandData.targetKind='point';state.prompt=`ROTATE3D Specify a point on the world ${token} axis:`;response=result(true,`${token} axis accepted.`);}
          }else if (state.command === 'COPY' && state.commandPhase === 'mode') {
            if (inputText === '' || ['S', 'SINGLE', 'M', 'MULTIPLE'].includes(token)) {
              if (inputText !== '') state.commandData.copyMode = ['S', 'SINGLE'].includes(token) ? 'single' : 'multiple';
              state.commandPhase = 'base'; state.prompt = 'COPY Specify base point or [Displacement/Mode] <Displacement>:'; response = result(true, `COPY mode: ${state.commandData.copyMode}.`);
            } else response = result(false, 'Choose Single or Multiple copy mode.');
          } else if (state.command === 'COPY' && state.commandPhase === 'base' && ['M', 'O', 'MO', 'MODE'].includes(token)) {
            state.commandPhase = 'mode'; state.prompt = `COPY Enter copy mode [Single/Multiple] <${state.commandData.copyMode === 'single' ? 'Single' : 'Multiple'}>:`; response = result(true, 'Choose Single or Multiple copy mode.');
          } else if (state.command === 'COPY' && state.commandPhase === 'base' && ['S', 'SINGLE', 'MULTIPLE'].includes(token)) {
            state.commandData.copyMode = ['S', 'SINGLE'].includes(token) ? 'single' : 'multiple'; response = result(true, `COPY mode: ${state.commandData.copyMode}.`);
          } else if (state.command === 'COPY' && state.commandPhase === 'target' && ['U', 'UNDO'].includes(token)) {
            const batch = copyBatches.pop();
            if (!batch) response = result(false, 'No COPY destination to undo.');
            else {
              removeObjects(batch.ids);
              state.lastPoint = { ...(copyBatches.at(-1)?.destination ?? state.commandPoints[0]) }; state.commandData.copyCount = copyBatches.length;
              state.prompt = 'COPY Specify second point or [Exit/Undo] <Exit>:'; response = result(true, 'Last COPY destination removed.', true);
            }
          } else if (state.command === 'COPY' && state.commandPhase === 'target' && inputText === '' && !state.commandData.copyPlaced) {
            response = applyDisplacement(state.commandPoints[0]);
          } else if (state.command === 'COPY' && state.commandPhase === 'target' && (inputText === '' || ['E', 'EXIT'].includes(token))) {
            response=transformAttempt(()=>{state.selectionIds=[];return finish('COPY completed.');});
          } else if (state.command === 'MIRROR' && state.commandPhase === 'delete-choice') {
            if (inputText === '' || ['N', 'NO', 'Y', 'YES'].includes(token)) {
              response=transformAttempt(()=>{state.commandData.deleteOriginal=['Y','YES'].includes(token);return completeTransform(state.commandPoints[1]);});
            } else response = result(false, 'Choose Yes or No to delete the source objects.');
          } else if (state.command === 'SCALE' && state.commandPhase === 'factor' && typeof inputText === 'string' && new RegExp(`^${NUMBER}$`).test(inputText)) response = transformAttempt(()=>completeTransform(scalar(inputText, 'Scale factor')));
          else if (referenceCommand() && ['angle', 'factor'].includes(state.commandPhase) && ['C', 'COPY'].includes(token)) { state.commandData.transformCopy = !state.commandData.transformCopy; transformValuePrompt(); response = result(true, state.commandData.transformCopy ? `${state.command} will place a copy; the originals stay.` : `${state.command} will change the originals.`); }
          else if (referenceCommand() && ['angle', 'factor'].includes(state.commandPhase) && ['R', 'REFERENCE'].includes(token)) { state.commandPhase = 'reference'; state.commandData.targetKind = 'point'; state.prompt = state.command === 'ROTATE' ? 'ROTATE Specify the reference angle <0>:' : 'SCALE Specify reference length <1>:'; response = result(true, 'Type the reference value or pick two points.'); }
          else if (referenceCommand() && REFERENCE_PHASES.includes(state.commandPhase)) response = referenceExecute(inputText, token);
          else if (displacementCommand() && state.commandPhase === 'base' && (inputText === '' || ['D', 'DISPLACEMENT'].includes(token))) response = displacementPrompt();
          else if (displacementCommand() && state.commandPhase === 'displacement') response = inputText === '' ? result(false, 'Enter a displacement such as 10,5 or 25<30.') : applyDisplacement(parseCoordinate(inputText, displacementOrigin()));
          else if (displacementCommand() && state.commandPhase === 'target' && inputText === '' && !state.commandData.copyPlaced) response = applyDisplacement(state.commandPoints[0]);
          else if ((state.commandPhase === 'base' && ['D', 'DISPLACEMENT'].includes(token)) || (state.command === 'COPY' && state.commandPhase === 'target' && ['A', 'ARRAY'].includes(token))) response = result(false, `That ${state.command} option is not implemented. Follow the current point or angle prompt.`);
          else if (displacementCommand() && state.commandPhase === 'target' && scalarInput(inputText)) response = editor.submitPoint(directDistanceDestination(inputText, options));
          else if (inputText === '') response = result(false, state.commandPhase === 'angle' ? 'Enter a rotation angle or pick a direction point.' : 'Enter a point or press Escape to cancel.');
          else if (state.commandPhase === 'angle' && scalarInput(inputText)) response = transformAttempt(()=>completeTransform(angleScalar(inputText)));
          else response = editor.submitPoint(parseCoordinate(inputText, state.commandPoints.at(-1) ?? state.lastPoint));
        } else if(state.command==='ARC') {
          if(inputText==='')response=result(false,'ARC requires three points, or press Escape to cancel.');
          else if(['C','CENTER','E','END','D','DIRECTION','A','ANGLE','R','RADIUS','L','LENGTH'].includes(token))response=result(false,'ARC currently supports three-point construction only.');
          else response=editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
        } else if (state.command === 'CIRCLE') {
          if (inputText === '') response = result(false, 'Enter a center or positive radius, or press Escape to cancel.');
          else if (state.commandPhase === 'center' && ['3P', '2P', 'TTR'].includes(token)) response = result(false, 'That CIRCLE construction mode is not implemented. Specify a center point and radius.');
          else if (state.commandPhase === 'radius' && ['D', 'DIAMETER'].includes(token)) {
            state.commandData.diameter = true; state.prompt = 'CIRCLE Specify diameter:'; response = result(true, 'Diameter input selected.');
          } else if (state.commandPhase === 'radius' && scalarInput(inputText)) {
            const distance = lengthScalar(inputText);
            response = completeCircle(state.commandData.diameter ? distance / 2 : distance);
          } else response = editor.submitPoint(parseCoordinate(inputText, state.commandPoints.at(-1) ?? state.lastPoint));
        } else if (state.command) {
          const plineReply=plineFlat()?plineExecute(inputText,token):null;
          if(plineReply)response=plineReply;
          else if (inputText === '') response = finish(`${state.command} completed.`);
          else if(plineFlat()&&state.commandData.plineStep&&inputText!=='')response=editor.submitPoint(parseCoordinate(inputText,state.commandPoints.at(-1)??state.lastPoint));
          else if (state.command === 'PLINE' && ['U', 'UNDO'].includes(token)) {
            if (state.commandPoints.length < 2) response = result(false, 'No PLINE segment to undo.');
            else {
              state.commandPoints.pop(); const polyline = state.entities.find(entity => entity.id === transactionIds[0]);
              if (state.commandPoints.length === 1) { state.entities = state.entities.filter(entity => entity.id !== transactionIds[0]); transactionIds = []; }
              else polyline.points = clone(state.commandPoints);
              state.lastPoint = { ...state.commandPoints.at(-1) }; updateLinePrompt(); response = result(true, 'Last PLINE segment removed.', true);
            }
          } else if (state.command === 'PLINE' && ['C', 'CLOSE'].includes(token)) {
            if (state.commandPoints.length < 3) response = result(false, 'Close requires at least three PLINE vertices.');
            else {
              const polyline = state.entities.find(entity => entity.id === transactionIds[0]);
              const points = clone(state.commandPoints); if (state.commandData.spatial?samePoint3(points[0],points.at(-1)):samePoint(points[0], points.at(-1))) points.pop();
              if(state.commandData.spatial)validatePolyline3D(points,true);else validatePolyline(points, true);check3DResources([{...polyline,points,closed:true}],[polyline.id]); polyline.points = points; polyline.closed = true; state.lastPoint = { ...points[0] }; response = finish('PLINE closed.');
            }
          } else if (state.command === 'PLINE' && ['A', 'ARC', 'W', 'WIDTH', 'H', 'HALFWIDTH', 'L', 'LENGTH'].includes(token)) response = result(false, 'Arc, Width and Length are available on the World XY plane; 3D polyline paths are straight.');
          else if (state.command === 'LINE' && ['U', 'UNDO'].includes(token)) {
            if (!transactionIds.length) response = result(false, 'No LINE segment to undo.');
            else {
              const lastId = transactionIds.pop();
              state.entities = state.entities.filter(entity => entity.id !== lastId);
              state.commandPoints.pop(); state.lastPoint = { ...state.commandPoints.at(-1) }; updateLinePrompt();
              response = result(true, 'Last LINE segment removed.', true);
            }
          } else if (state.command === 'LINE' && ['C', 'CLOSE'].includes(token)) {
            if (state.commandPoints.length < 3) response = result(false, 'Close requires at least two LINE segments.');
            else {
              const a = state.commandPoints.at(-1), b = state.commandPoints[0];
              if (!(state.commandData.spatial?samePoint3(a,b):samePoint(a,b))) { const entity = state.commandData.spatial?{id:id(),type:'POLY3D',points:[{...a},{...b}],closed:false,layer:state.currentLayer}:{ id: id(), type: 'LINE', start: { ...a }, end: { ...b }, layer: state.currentLayer };check3DResources([entity]); state.entities.push(entity); transactionIds.push(entity.id); }
              state.lastPoint = { ...b }; response = finish('LINE closed.');
            }
          } else if(['LINE','PLINE'].includes(state.command)&&state.commandPoints.length&&scalarInput(inputText))response=editor.submitPoint(distancePoint(inputText,options));
          else response = editor.submitPoint(parseCoordinate(inputText, state.commandPoints.at(-1) ?? state.lastPoint));
        } else if(token==='WALL'){
          if(state.activeSpace==='paper'||state.settings.units==='unitless')throw Error('Assign physical drawing units and enter model space before WALL.');
          state.command='WALL';state.commandPhase='wall-points';state.commandData={targetKind:'point'};state.commandPoints=[];state.prompt='WALL Building-local XY first point (6 inch centered wall, unknown support, bearing 9 feet):';response=result(true,'Enter local XY coordinates; Enter completes, Close closes the path. Architecture provides full wall properties.');
        }
        else if(token==='ROOFUPDATE')response=editor.applyArchitecture({type:'regenerate'});
        else if(token==='ROOFREPORT')response={...result(true,'Architectural source, geometric quantities and unverified framing status.'),report:editor.getArchitectureReport()};
        else if(token==='ROOFDETACH')response=editor.detachArchitectureSelection();
        else if(token==='ROOFSPACE'){
          const selectedRooms=new Set(state.selectionIds.map(value=>state.architectureDerived?.owners?.[value]).filter(owner=>owner?.kind==='room').map(owner=>owner.id)),spaces=(state.architectureDerived?.spaces??[]).filter(space=>!selectedRooms.size||selectedRooms.has(space.roomId)),declared=spaces.filter(space=>['ok','infeasible'].includes(space.status)&&space.declared);
          response={...result(declared.length>0,declared.length?declared.map(space=>`${state.architecture.rooms.find(room=>room.id===space.roomId)?.label??space.roomId}: maximum flat ceiling ${formatLength(space.maxFlatCeilingElevation,state.settings)}, ${space.status}; ${space.assumptions?.analysisMode==='mathematical-zero-thickness'?'zero-thickness mathematical model':'entered thickness offsets applied'}.`).join(' '):'No complete mathematical ceiling-space report is available. Use Architecture > Space study to resolve room and roof coverage; thickness is optional.'),spaces:clone(spaces)};
        }
        else if(token==='ROOFSECTION'){
          const selectedRooms=[...new Set(state.selectionIds.map(value=>state.architectureDerived?.owners?.[value]).filter(owner=>owner?.kind==='room').map(owner=>owner.id))];
          if(selectedRooms.length!==1)response=result(false,'Select one generated room boundary to export its default X section, or choose Architecture > Ceiling space for axis, crossing coordinate and origin. The explicit API is addRoomSection({roomId, axis, coordinate, origin}).');
          else{const room=state.architectureDerived.rooms.find(room=>room.id===selectedRooms[0]);response=editor.addRoomSection({roomId:selectedRooms[0],axis:'x',origin:{x:Math.max(...room.boundary.map(p=>p.x))+parseLength('24"',state.settings),y:Math.min(...room.boundary.map(p=>p.y))}});}
        }
        else if(token==='ROOFOPTIMIZE')response=result(false,'Open Architecture > Alternatives to set finite bounds, run the asynchronous study and review a configuration. Headless clients use createArchitectureAlternativeSearch and the checked applyAlternative revision; this token alone does not choose or apply a proposal.');
        else if (token==='LINE') response = startCommand('LINE');
        else if(['ELLIPSE','SPLINE','HATCH','FILLET','CHAMFER','ARRAYRECT','STRETCH','PEDIT','BLOCK','INSERT'].includes(token))response=startCommand(token);
        else if(token==='PSPACE'){if(!state.layouts.length){const created=editor.addLayout('Layout1');if(!created.ok)response=created;else response=editor.setSpace('paper',created.layoutId);}else response=editor.setSpace('paper');}
        else if(token==='MSPACE')response=editor.setSpace('model');
        else if(token==='MODEL')response=editor.setSpace('model',null);
        else if(['MVIEW','LAYOUT','UCS'].includes(token))response=startCommand(token);
        else if(DRAW3D.has(token)||['EXTRUDE','ROTATE3D','3DORBITCTR','VPOINT','PLAN'].includes(token))response=startCommand(token);
        else if(['3DORBIT','3DFORBIT'].includes(token))response=result(true,`${token} navigation is available in the 3D workspace orbit controls.`);
        else if (token==='PLINE') response = startCommand('PLINE');
        else if(token==='TEXT')response=startCommand('TEXT');
        else if(token==='MTEXT')response=startCommand('MTEXT');
        else if(token==='IMAGEFRAME')response=startCommand('IMAGEFRAME');
        else if(token==='LEADER')response=startCommand('LEADER');
        else if(token==='TEXTEDIT')response=startCommand('TEXTEDIT');
        else if(DIM_COMMANDS.has(token)||DIM_CHAIN_COMMANDS.has(token))response=startCommand(token);
        else if(['DIST','ID','AREA','LIST'].includes(token))response=startCommand(token);
        else if(['STYLE','DIMSTYLE','UNITS'].includes(token))response=result(true,`Edit ${token.toLowerCase()} in the Settings dialog.`);
        else if(token==='ARC')response=startCommand('ARC');
        else if (token==='RECTANG') response = startCommand('RECTANG');
        else if (token==='CIRCLE') response = startCommand('CIRCLE');
        else if (token==='MOVE') response = startCommand('MOVE');
        else if (token==='COPY') response = startCommand('COPY');
        else if (token==='ROTATE') response = startCommand('ROTATE');
        else if (token==='SCALE') response = startCommand('SCALE');
        else if (token==='MIRROR') response = startCommand('MIRROR');
        else if (token==='TRIM') response = startCommand('TRIM');
        else if (['TRIMEXTENDMODE','EDGEMODE','PROJMODE','PICKADD','MATCHPROP'].includes(token)) response = startCommand(token);
        else if (token==='PROPERTIES') response = result(true, 'Properties are shown in the inspector.');
        else if (token==='EXTEND') response = startCommand('EXTEND');
        else if (token==='OFFSET') response = startCommand('OFFSET');
        else if (token==='BREAK') response = startCommand('BREAK');
        else if(token==='JOIN')response=startCommand('JOIN');
        else if(token==='EXPLODE')response=startCommand('EXPLODE');
        else if (['COPYCLIP', 'COPYBASE', 'CUTCLIP', 'PASTECLIP'].includes(token)) response = startCommand(token);
        else if (token==='UNDO') response = editor.undo();
        else if (token==='REDO') response = editor.redo();
        else if (token==='ERASE') response = startCommand('ERASE');
        else if (token==='ZOOM') { state.command = 'ZOOM'; state.commandPhase='zoom-option';state.commandData={targetKind:'none'};state.commandPoints = []; state.prompt = 'ZOOM Enter E (Extents) or factorXP (paper mm per model unit):'; response = result(true, 'Enter E or a positive XP factor in an unlocked model viewport.'); }
        else if (['Z E', 'ZOOM E', 'ZE', 'EXTENTS'].includes(token)) {
          response=editor.fitView();
        } else if (['ALL', 'SELECT ALL'].includes(token)) { editor.select(allObjects().map(entity => entity.id)); response = result(true, `${state.selectionIds.length} objects selected.`); }
        else if (inputText === '') response = result(true, 'Ready.');
        else response = result(false, `Unknown command: ${String(inputText)}. Use a drawing or editing command, U, REDO, or ZOOM.`);
      } catch (error) { response = result(false, error.message); }
      state.history.push({ input: typeof inputText === 'string' ? inputText : JSON.stringify(inputText), prompt: priorPrompt, message: response.message, ok: response.ok });
      if (state.history.length > 200) state.history.shift();
      return response;
    },
    submitPoint(raw) {
      try {
        const p = threeDPointMode()?point3(raw):point(raw);
        if(trimCommand()){
          if(state.commandPhase==='trim-fence'){state.commandPoints.push({...p});state.prompt=`${state.command} Specify next fence point or Enter to apply:`;return result(true,'Fence point accepted.');}
          if(state.commandPhase==='trim-crossing-first'){state.commandPoints=[{...p}];state.commandPhase='trim-crossing-second';state.prompt=`${state.command} Specify opposite crossing corner:`;return result(true,'First crossing corner accepted.');}
          if(state.commandPhase==='trim-crossing-second')return applyTrimFence([state.commandPoints[0],p],{crossing:true});
          if(state.commandPhase==='target')return applyTrimPick(p);
        }
        if(state.command==='WALL'){if(state.commandPoints.length>=64)throw Error('WALL path is limited to 64 points.');if(state.commandPoints.length&&samePoint(state.commandPoints.at(-1),p))throw Error('Wall points must differ.');state.commandPoints.push(p);state.lastPoint={...p};state.prompt='WALL Next building-local XY point or [Close/Undo] <finish>:';return result(true,'Wall source point accepted.');}
        if(state.command==='UCS'){
          if(state.commandPhase==='ucs-choice')return result(false,'Choose a UCS option in the command line.');
          const points=[...state.commandPoints,p];if(points.length===3){const ucs=ucsFromThreePoints(...points);return commandAPI(()=>editor.setUCS(ucs));}
          if(points.length===2&&samePoint3(points[0],points[1]))throw new Error('UCS axis point must differ from its origin.');
          state.commandPoints=points;state.lastPoint={...p};state.commandPhase=points.length===1?'ucs-x-axis':'ucs-y-axis';state.prompt=points.length===1?'UCS Specify WCS point on positive X axis:':'UCS Specify WCS point toward positive Y:';return result(true,'UCS point accepted.');
        }
        if(state.command==='MVIEW'){
          if(state.commandPhase==='viewport-object'){const entityId=hitTest(state.entities.filter(editable),p,8/state.paperViewport.scale,state);if(!entityId)throw Error('Pick a closed straight paper boundary.');return viewportFromObject(entityId);}
          if(state.commandPhase==='viewport-polygon'){if(state.commandPoints.length>=64)throw Error('Viewport polygon is limited to 64 vertices.');if(state.commandPoints.length&&samePoint(state.commandPoints.at(-1),p))throw Error('Consecutive viewport polygon vertices must differ.');state.commandPoints.push(p);state.lastPoint={...p};state.prompt='MVIEW Specify next polygon vertex or [Close/Undo]:';return result(true,'Viewport boundary vertex accepted.');}
          if(state.commandPhase==='viewport-first'){state.commandPoints=[p];state.commandPhase='viewport-second';state.prompt='MVIEW Specify opposite paper corner (mm):';return result(true,'First viewport corner accepted.');}
          const first=state.commandPoints[0];return completeViewport([first,p]);
        }
        if(state.command==='ELLIPSE'){
          drawingLayerReady();if(['ellipse-start','ellipse-end'].includes(state.commandPhase))return acceptEllipseParameter(ellipsePointParameter(p));
          if(['axis-first','ellipse-center'].includes(state.commandPhase)){state.commandPoints=[p];state.lastPoint={...p};if(state.commandPhase==='ellipse-center'){state.commandData.center=p;state.commandPhase='major-endpoint';state.prompt='ELLIPSE Specify first-axis endpoint:';}else{state.commandPhase='axis-second';state.prompt='ELLIPSE Specify other endpoint of first axis:';}return result(true,'Ellipse axis origin accepted.');}
          if(['axis-second','major-endpoint'].includes(state.commandPhase)){const first=state.commandPoints[0],center=state.commandPhase==='axis-second'?{x:midpoint(first.x,p.x),y:midpoint(first.y,p.y)}:first,major=state.commandPhase==='axis-second'?{x:p.x/2-first.x/2,y:p.y/2-first.y/2}:{x:p.x-center.x,y:p.y-center.y};point(major);positive(Math.hypot(major.x,major.y),'First-axis length');state.commandData.center=center;state.commandData.major=major;state.commandPoints.push(p);state.commandPhase='minor-distance';state.prompt='ELLIPSE Specify positive distance to other axis:';state.lastPoint={...p};return result(true,'First axis accepted.');}
          if(state.commandPhase==='minor-distance')return completeEllipse(Math.hypot(p.x-state.commandData.center.x,p.y-state.commandData.center.y));
          return result(false,'Choose a supported ellipse construction phase.');
        }
        if(state.command==='SPLINE'){
          if(state.commandPhase==='method')return result(false,'Choose the CV method in the command line.');drawingLayerReady();const controls=[...clone(state.commandPoints),p];if(controls.length>1024)throw new Error('SPLINE exceeds 1024 control vertices.');
          if(controls.length>=4){const entity={id:transactionIds[0],type:'SPLINE',degree:3,controlPoints:controls,knots:makeClampedKnots(controls.length),closed:false,layer:state.currentLayer};validateSpline(entity);splineBoundsPoints(entity).forEach(point);check3DResources([entity],transactionIds);if(!transactionIds.length){entity.id=id();state.entities.push(entity);transactionIds.push(entity.id);}else state.entities=state.entities.map(source=>source.id===entity.id?entity:source);}
          state.commandPoints.push(p);state.lastPoint={...p};state.prompt='SPLINE Specify next control vertex or [Undo] <finish after four vertices>:';return result(true,'Control vertex accepted.',controls.length>=4);
        }
        if(state.command==='BLOCK'&&state.commandPhase==='block-base'){state.commandPoints=[p];state.commandPhase='selection';state.commandData.targetKind='object';state.prompt='BLOCK Select flat planar source objects, then Enter:';state.lastPoint={...p};if(state.selectionIds.length)return acceptTransformSelection();return result(true,'Block base accepted. Select source objects.');}
        if(state.command==='INSERT'&&state.commandPhase==='position'){state.commandPoints=[p];state.commandData.scale=1;state.commandPhase='insert-scale';state.commandData.targetKind='none';state.prompt='INSERT Specify positive uniform scale <1>:';return result(true,'Insertion point accepted.');}
        if(['HATCH','FILLET','CHAMFER'].includes(state.command)&&state.commandData.targetKind==='object')return pickCornerOrHatch(p);
        if(state.command==='PEDIT'&&state.commandPhase==='join-selection'){const entityId=hitTest(state.entities.filter(editable),p,8/state.viewport.scale,state);return entityId?editor.select([entityId],{add:true}):result(false,'No joinable object at that point.');}
        if(state.command==='MATCHPROP')return matchPropPoint(p);
        if(DIM_CHAIN_COMMANDS.has(state.command))return dimChainPoint(p);
        if(state.command==='STRETCH'){
          if(state.commandPhase==='window-first'){state.commandPoints=[p];state.commandPhase='window-second';state.prompt='STRETCH Specify opposite crossing-window corner:';return result(true,'First crossing-window corner accepted.');}
          if(state.commandPhase==='window-second')return acceptStretchWindow(state.commandPoints[0],p);
          if(state.commandPhase==='base'){state.commandPoints=[p];state.commandPhase='target';state.prompt='STRETCH Specify second point or <use first point as displacement>:';return result(true,'Stretch base accepted.');}return completeStretch(p);
        }
        if(state.command==='VPOINT'){
          const length=Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z));if(length===0)throw new Error('VPOINT view direction must be nonzero.');const x=p.x/length,y=p.y/length,z=p.z/length;
          state.camera3d=normalizeCamera3D({...state.camera3d,yaw:Math.atan2(y,x)*180/Math.PI,pitch:Math.atan2(z,Math.hypot(x,y))*180/Math.PI,roll:0,mode:'custom',projection:'orthographic'});return finish('3D view direction updated.');
        }
        if(state.command==='3DORBITCTR'){state.camera3d=normalizeCamera3D({...state.camera3d,orbitCenter:p,autoTarget:false});state.lastPoint={...p};return finish('3D orbit center updated without recentering the view.');}
        if(DRAW3D.has(state.command)){
          drawingLayerReady();
          if(state.command==='3DPOLY'){
            if(!state.commandPoints.length){state.commandPoints=[p];state.lastPoint={...p};state.prompt='3DPOLY Specify next point or [Undo]:';return result(true,'First 3D point accepted.');}
            const points=[...clone(state.commandPoints),p];validatePolyline3D(points,false);const path={id:transactionIds[0],type:'POLY3D',points,closed:false,layer:state.currentLayer};check3DResources([path],transactionIds);
            if(!transactionIds.length){path.id=id();state.entities.push(path);transactionIds.push(path.id);}else state.entities=state.entities.map(entity=>entity.id===path.id?path:entity);
            state.commandPoints.push(p);state.lastPoint={...p};updateLinePrompt();return result(true,'3DPOLY segment added.',true);
          }
          if(['first-corner','center'].includes(state.commandPhase)){state.commandPoints=[p];state.lastPoint={...p};state.commandPhase=state.command==='BOX'?'opposite-corner':'radius';state.prompt=state.command==='BOX'?'BOX Specify opposite corner in the current UCS plane:':`${state.command} Specify positive radius:`;return result(true,'3D origin accepted.');}
          if(state.command==='BOX'&&state.commandPhase==='opposite-corner'){
            const a=worldToPlane(state.commandPoints[0],state.commandData.plane),b=worldToPlane(p,state.commandData.plane);if(Math.abs(a.z-b.z)>1e-9*Math.max(1,Math.abs(b.x-a.x),Math.abs(b.y-a.y)))throw new Error('BOX base corners must be in the same UCS plane.');b.z=a.z;validateBoxBase(a,b);state.commandPoints.push(p);state.lastPoint={...p};state.commandData.heightBase={...state.commandPoints[0]};state.commandData.heightDirection=clone(state.commandData.plane.normal);state.commandPhase='height';state.prompt='BOX Specify nonzero height:';return result(true,'Base rectangle accepted.');
          }
          if(state.commandPhase==='radius'){
            const center=state.commandPoints[0];if(state.command==='CYLINDER'&&Math.abs(worldToPlane(p,state.commandData.plane).z-worldToPlane(center,state.commandData.plane).z)>1e-9*Math.max(1,Math.hypot(p.x-center.x,p.y-center.y,p.z-center.z)))throw new Error('Cylinder radius point must be in the center UCS plane.');const radius=positive(Math.hypot(p.x-center.x,p.y-center.y,p.z-center.z),'Radius');
            if(state.command==='SPHERE')return completePrimitive(radius);
            validateCylinderRadius(worldToPlane(center,state.commandData.plane),radius);state.commandData.radius=radius;state.commandData.heightBase={...center};state.commandData.heightDirection=clone(state.commandData.plane.normal);state.commandPhase='height';state.prompt='CYLINDER Specify nonzero height:';state.lastPoint={...p};return result(true,'Radius accepted.');
          }
          if(state.commandPhase==='height')return completePrimitive(worldToPlane(p,state.commandData.plane).z-worldToPlane(state.commandData.heightBase,state.commandData.plane).z);
          return result(false,'Enter the requested 3D point or numeric value.');
        }
        if(state.command==='EXTRUDE'&&state.commandPhase==='height')return completePrimitive(worldToPlane(p,state.commandData.plane).z-worldToPlane(state.commandData.heightBase,state.commandData.plane).z);
        if(state.command==='LEADER'){drawingLayerReady();if(state.commandPoints.length>=64)throw Error('LEADER supports at most 64 points.');if(state.commandPoints.length&&samePoint(state.commandPoints.at(-1),p))throw Error('Adjacent LEADER points must differ.');state.commandPoints.push(p);state.lastPoint={...p};state.prompt='LEADER Specify next point or Enter for text:';return result(true,'Leader point accepted.');}
        if(state.command==='TEXT'||state.command==='MTEXT'){
          drawingLayerReady();
          if(['position','first-corner'].includes(state.commandPhase)){state.commandPoints=[p];state.lastPoint={...p};state.commandPhase=state.command==='TEXT'?'height':'second-corner';state.prompt=state.command==='TEXT'?'TEXT Specify height:':'MTEXT Specify opposite corner or [Height]:';return result(true,'Text origin accepted.');}
          if(state.command==='TEXT'&&state.commandPhase==='height'){state.commandData.height=positive(Math.hypot(p.x-state.commandPoints[0].x,p.y-state.commandPoints[0].y),'Text height');state.commandPhase='rotation';state.prompt='TEXT Specify rotation angle:';return result(true,'Text height accepted.');}
          if(state.command==='TEXT'&&state.commandPhase==='rotation'){const origin=state.commandPoints[0];if(samePoint(origin,p))throw new Error('Rotation direction point must differ from insertion.');state.commandData.rotation=Math.atan2(p.y-origin.y,p.x-origin.x)*180/Math.PI;state.commandPhase='text';state.commandData.targetKind='none';state.prompt='TEXT Enter text:';return result(true,'Text rotation accepted.');}
          if(state.command==='MTEXT'&&state.commandPhase==='second-corner'){const first=state.commandPoints[0];state.commandData.width=positive(Math.abs(p.x-first.x),'MTEXT width');state.commandData.position={x:Math.min(p.x,first.x),y:Math.max(p.y,first.y)};state.commandPhase='text';state.commandData.targetKind='none';state.prompt='MTEXT Enter multiline text:';return result(true,'Text box accepted.');}
          return result(false,'Enter the requested text or numeric value.');
        }
        if(DIM_COMMANDS.has(state.command)){
          drawingLayerReady();
          if(state.command==='DIMANGULAR'&&state.commandPhase!=='placement'){
            if(state.commandPhase==='vertex'){state.commandPoints=[p];state.commandPhase='ray-first';state.prompt='DIMANGULAR Specify point on first ray:';}
            else{const vertex=state.commandPoints[0];if(samePoint(vertex,p))throw new Error('Angular ray point must differ from its vertex.');if(state.commandPhase==='ray-second'){const first=state.commandPoints[1],a=Math.atan2(first.y-vertex.y,first.x-vertex.x),b=Math.atan2(p.y-vertex.y,p.x-vertex.x);if(Math.abs(Math.sin(a-b))<1e-12&&Math.cos(a-b)>0)throw new Error('Angular rays need distinct directions.');}state.commandPoints.push(p);state.commandPhase=state.commandPhase==='ray-first'?'ray-second':'placement';state.prompt=state.commandPhase==='placement'?'DIMANGULAR Specify arc placement to choose minor/reflex sector:':'DIMANGULAR Specify point on second ray:';}state.lastPoint={...p};return result(true,'Angular definition point accepted.');
          }
          if(state.commandPhase==='object'){
            const circleId=hitTest(state.entities.filter(entity=>entity.type==='CIRCLE'&&visible(entity)),p,8/state.viewport.scale,state),circle=state.entities.find(entity=>entity.id===circleId);
            if(!circle)return result(false,'Pick a visible CIRCLE circumference.');state.commandData.circle=clone(circle);state.commandPhase='placement';state.commandData.targetKind='point';state.prompt=`${state.command} Specify dimension placement:`;return result(true,'Circle radius captured.');
          }
          if(state.commandPhase==='origin-first'){state.commandPoints=[p];state.lastPoint={...p};state.commandPhase='origin-second';state.prompt=`${state.command} Specify second extension origin:`;return result(true,'First extension origin accepted.');}
          if(state.commandPhase==='origin-second'){if(samePoint(state.commandPoints[0],p))throw new Error('Dimension origins must differ.');state.commandPoints.push(p);state.lastPoint={...p};state.commandPhase='placement';state.prompt=`${state.command} Specify dimension placement${state.command==='DIMLINEAR'?' or [Horizontal/Vertical]':''}:`;return result(true,'Second extension origin accepted.');}
          const entity=preparedDimension(p);check3DResources([entity]);entity.id=id();state.entities.push(entity);if(['linear','aligned'].includes(entity.kind))lastDimensionId=entity.id;state.lastPoint={...p};return finish(`${state.command} completed.`);
        }
        if(['DIST','ID','AREA'].includes(state.command)){
          if(state.command==='ID'){state.lastPoint={...p};return finishMeasurement({kind:'point',point:p});}
          if(state.command==='DIST'&&state.commandPoints.length){const first=state.commandPoints[0],dx=p.x-first.x,dy=p.y-first.y,distance=Math.hypot(dx,dy);if(!finite(distance))throw new Error('Distance exceeds the supported numeric range.');state.lastPoint={...p};return finishMeasurement({kind:'distance',distance,dx,dy,p1:first,p2:p});}
          if(state.commandPoints.length&&samePoint(state.commandPoints.at(-1),p))throw new Error('Consecutive measurement points must differ.');state.commandPoints.push(p);state.lastPoint={...p};state.prompt=state.command==='DIST'?'DIST Specify second point:':'AREA Specify next point or Enter to finish:';return result(true,'Measurement point accepted.');
        }
        if ((SELECT_COMMANDS.has(state.command) || state.command === 'LIST') && state.commandPhase === 'selection') {
          const entityId = hitTest(allObjects().filter(editable), p, 8 / (state.activeSpace==='paper'?state.paperViewport.scale:state.viewport.scale),state);
          return entityId ? editor.select([entityId], { add: true }) : result(false, 'No selectable object at that point.');
        }
        if (state.command === 'COPYBASE') {
          state.commandPoints=[p];state.lastPoint={...p};
          if(state.selectionIds.length)return acceptTransformSelection();
          state.commandPhase='selection';state.commandData.targetKind='object';state.prompt='COPYBASE Select objects, then press Enter:';
          return result(true,'Clipboard base point accepted. Select objects.');
        }
        if (state.command === 'PASTECLIP') return pasteClipboard(p);
        if (REPEATED_EDITS.has(state.command)) {
          if (state.command === 'OFFSET' && state.commandPhase === 'distance') return result(false, 'Enter a numeric offset distance first.');
          if (state.commandData.targetKind === 'object') return pickEditingTarget(p);
          const source = state.commandData.offsetSource, live = state.entities.find(entity => entity.id === source.id);
          if (!live || !editable(live) || JSON.stringify(live) !== JSON.stringify(source)) return result(false, 'OFFSET source is no longer editable or has changed.');
          const offset = offsetEntity(source, offsetDistanceFor(source, p), p), before = snapshot();
          check3DResources([offset]);offset.id = id(); state.entities.push(offset); editingSteps.push(before); state.commandPhase = 'object'; state.commandData.targetKind = 'object';
          state.prompt = 'OFFSET Select object to offset or [Undo] <finish>:'; state.lastPoint = { ...p };
          return result(true, 'OFFSET object created.', true);
        }
        if (state.command === 'BREAK') {
          const source = transformSources[0];
          if (state.commandPhase === 'first-break') {
            const t = lineParameter(source, p);
            if (t < 0 || t > 1) return result(false, 'First BREAK point must project onto the LINE.');
            state.commandPoints = [p]; state.commandPhase = 'second-break'; state.prompt = 'BREAK Specify second break point:'; state.lastPoint = { ...p };
            return result(true, 'First break point accepted.');
          }
          const fragments = breakLine(source, state.commandPoints[0], p), edited=replaceLine(source, fragments);
          if(!edited.ok)return edited;
          state.selectionIds = [];
          state.lastPoint = { ...p }; return finish('BREAK completed.');
        }
        if (TRANSFORMS.has(state.command)) {
          if (state.commandPhase === 'mode') return result(false, 'Choose Single or Multiple copy mode using the command line.');
          if (state.commandPhase === 'selection') {
            const entityId = hitTest(allObjects().filter(editable), p, 8 / (state.activeSpace==='paper'?state.paperViewport.scale:state.viewport.scale),state);
            return entityId ? editor.select([entityId], { add: true }) : result(false, 'No selectable object at that point.');
          }
          if (state.commandPhase === 'base') {
            state.commandPoints = [p]; state.commandData.base = { ...p }; state.lastPoint = { ...p };
            state.commandPhase = ['ROTATE','ROTATE3D'].includes(state.command) ? 'angle' : state.command === 'SCALE' ? 'factor' : state.command === 'MIRROR' ? 'mirror-second' : 'target';
            state.prompt = state.command==='ROTATE' ? 'ROTATE Specify rotation angle or [Copy/Reference]:' : state.command==='ROTATE3D' ? 'ROTATE3D Specify rotation angle:' : state.command === 'SCALE' ? 'SCALE Specify scale factor or [Copy/Reference]:' : state.command === 'MIRROR' ? 'MIRROR Specify second point of mirror axis:' : `${state.command} Specify second point or <use first point as displacement>:`;
            return result(true, 'Base point accepted.');
          }
          if (referenceCommand() && REFERENCE_PHASES.includes(state.commandPhase)) return referencePoint(p);
          if (state.commandPhase === 'angle') {
            const base = state.commandPoints[0];
            if(state.command==='ROTATE3D'){
              const axis=state.commandData.axis,dx=p.x-base.x,dy=p.y-base.y,dz=p.z-base.z,first=axis==='X'?dy:axis==='Y'?dz:dx,second=axis==='X'?dz:axis==='Y'?dx:dy;if(first===0&&second===0)return result(false,'Direction point must differ from the rotation axis.');return transformAttempt(()=>completeTransform(Math.atan2(second,first)*180/Math.PI));
            }
            if (samePoint(base, p)) return result(false, 'Pick a direction point away from the base point.');
            return transformAttempt(()=>{state.lastPoint={...p};return completeTransform(Math.atan2(p.y-base.y,p.x-base.x)*180/Math.PI);});
          }
          if (state.commandPhase === 'factor') {
            const base = state.commandPoints[0]; return transformAttempt(()=>completeTransform(Math.hypot(p.x-base.x,p.y-base.y,...(state.commandData.threeD?[p.z-base.z]:[]))));
          }
          if (state.commandPhase === 'mirror-second') {
            transformedGeometry(p); // Validate all geometry before asking about deletion.
            state.commandPoints.push(p); state.commandPhase = 'delete-choice'; state.commandData.targetKind = 'none';
            state.prompt = 'MIRROR Delete source objects? [Yes/No] <No>:'; return result(true, 'Mirror axis accepted.');
          }
          if (state.commandPhase === 'delete-choice') return result(false, 'Choose Yes or No using the command line.');
          return transformAttempt(()=>{const response=completeTransform(p);if(response.ok)state.lastPoint={...p};return response;});
        }
        if (!['LINE', 'PLINE', 'RECTANG', 'CIRCLE','ARC'].includes(state.command)) return result(false, 'Start a drawing command before entering a point.');
        const layer = state.layers.find(item => item.name === state.currentLayer);
        if (layer.locked || !isEntityVisible({layer:layer.name,...(state.activeSpace==='paper'?{layoutId:state.activeLayoutId}:{})},state,activeContext())) return result(false, 'The current layer must be visible in the active space and unlocked to draw.');
        if(state.command==='ARC') {
          if(state.commandPoints.length<2){
            if(state.commandPoints.length&&(state.commandData.spatial?samePoint3(state.commandPoints[0],p):samePoint(state.commandPoints[0],p)))return result(false,'ARC points must differ.');
            state.commandPoints.push(p);state.lastPoint={...p};state.commandPhase=state.commandPoints.length===1?'arc-second':'arc-third';state.prompt=state.commandPoints.length===1?'ARC Specify second point:':'ARC Specify end point:';
            return result(true,'ARC point accepted.');
          }
          const arc=state.commandData.spatial?preparedSpatialArc(p):{...arcThroughPoints(state.commandPoints[0],state.commandPoints[1],p),layer:state.currentLayer};check3DResources([arc]);arc.id=id();state.entities.push(arc);state.lastPoint={...p};return finish('ARC completed.');
        }
        if (state.command === 'CIRCLE') {
          if (state.commandPhase === 'center') {
            state.commandPoints = [p]; state.commandData.diameter = false; state.commandPhase = 'radius'; state.lastPoint = { ...p };
            state.prompt = 'CIRCLE Specify radius or [Diameter]:'; return result(true, 'Center accepted.');
          }
          const center = state.commandPoints[0];if(state.commandData.spatial&&Math.abs(worldToPlane(p,state.commandData.plane).z-worldToPlane(center,state.commandData.plane).z)>1e-9*Math.max(1,Math.hypot(p.x-center.x,p.y-center.y,p.z-center.z)))throw new Error('Circle radius point must remain in the center UCS plane.');const distance = Math.hypot(p.x - center.x, p.y - center.y,...(state.commandData.spatial?[p.z-center.z]:[]));
          state.lastPoint = { ...p }; return completeCircle(state.commandData.diameter ? distance / 2 : distance);
        }
        if (!state.commandPoints.length) {
          state.commandPoints.push(p); state.lastPoint = { ...p };
          state.prompt = ['LINE', 'PLINE'].includes(state.command) ? `${state.command} Specify next point or [Undo]:` : 'RECTANG Specify opposite corner:';
          if(plineFlat()){state.commandData.bulges=[0];plinePrompt();}
          return result(true, 'First point accepted.');
        }
        const previous = state.commandPoints.at(-1);
        if(plineFlat())return plinePoint(p);
        if (state.command === 'PLINE') {
          if (state.commandData.spatial?samePoint3(previous,p):samePoint(previous,p)) return result(false, 'Adjacent PLINE vertices must differ.');
          const vertices = [...clone(state.commandPoints), p];if(state.commandData.spatial)validatePolyline3D(vertices,false);else validatePolyline(vertices, false);
          check3DResources([{type:state.commandData.spatial?'POLY3D':'PLINE',points:vertices,closed:false,layer:state.currentLayer}],transactionIds);
          if (!transactionIds.length) {
            const entity = { id: id(), type: state.commandData.spatial?'POLY3D':'PLINE', points: vertices, closed: false, layer: state.currentLayer }; state.entities.push(entity); transactionIds.push(entity.id);
          } else state.entities.find(entity => entity.id === transactionIds[0]).points = vertices;
          state.commandPoints.push(p); state.lastPoint = { ...p }; updateLinePrompt(); return result(true, 'PLINE segment added.', true);
        }
        if (state.command === 'LINE') {
          if (state.commandData.spatial?samePoint3(previous,p):samePoint(previous,p)) return result(false, 'LINE endpoints must differ.');
          const entity = state.commandData.spatial?{id:id(),type:'POLY3D',points:[{...previous},p],closed:false,layer:state.currentLayer}:{ id: id(), type: 'LINE', start: { ...previous }, end: p, layer: state.currentLayer };
          check3DResources([entity]);
          state.entities.push(entity); transactionIds.push(entity.id); state.commandPoints.push(p); state.lastPoint = { ...p }; updateLinePrompt();
          return result(true, 'LINE segment added.', true);
        }
        if(state.commandData.spatial){const plane=state.commandData.plane,a=worldToPlane(state.commandPoints[0],plane),b=worldToPlane(p,plane);if(Math.abs(a.z-b.z)>1e-9)throw new Error('RECTANG corners must share the current UCS plane.');if(a.x===b.x||a.y===b.y)throw new Error('RECTANG needs nonzero width and height.');const points=[a,{x:b.x,y:a.y,z:a.z},{x:b.x,y:b.y,z:a.z},{x:a.x,y:b.y,z:a.z}].map(q=>planeToWorld(q,plane)),entity={id:id(),type:'POLY3D',points,closed:true,layer:state.currentLayer};validatePolyline3D(points,true);check3DResources([entity]);state.entities.push(entity);state.lastPoint={...p};return finish('RECTANG completed as an exact spatial closed path.');}
        const first = state.commandPoints[0];
        if (first.x === p.x || first.y === p.y) return result(false, 'RECTANG needs nonzero width and height.');
        const corners = [{ ...first }, { x: p.x, y: first.y }, { ...p }, { x: first.x, y: p.y }];
        validateRectangle(corners);
        const entity={ id: id(), type: 'RECTANG', points: corners, layer: state.currentLayer };check3DResources([entity]);state.entities.push(entity);
        state.lastPoint = { ...p };
        return finish('RECTANG completed.');
      } catch (error) { return result(false, error.message); }
    },
    cancel() {
      if (state.command) { if (SELECT_COMMANDS.has(state.command)) state.selectionIds = []; return finish(`${state.command} canceled; completed objects retained.`); }
      editor.clearSelection();
      return result(true, 'Selection cleared.');
    },
    previewCommand(raw) {
      try {
        const p = threeDPointMode()?point3(raw):point(raw);
        if(state.command==='MVIEW'&&['viewport-second','viewport-polygon'].includes(state.commandPhase)){
          const polygon=state.commandPhase==='viewport-polygon',points=[...state.commandPoints,p];if(polygon&&points.length<3)return points.length>1?[{type:'PLINE',points,closed:false,layer:state.currentLayer}]:[];
          const frame=viewportFrameFromPoints(points),layout=state.layouts.find(item=>item.id===state.activeLayoutId),view=normalizePaperViewport({id:'preview',frame,layer:state.currentLayer,...(polygon?{boundary:normalizeViewportBoundary(points)}:{})},layout.paper,state.layers,normalizeCamera3D);return[viewportAsObject(view,layout.id,state)];
        }
        if(plineFlat()&&state.commandPoints.length)return plinePreview(p);
        if(state.commandData.spatial&&['LINE','PLINE','RECTANG'].includes(state.command)&&state.commandPoints.length){const first=state.commandPoints[0];if(state.command==='RECTANG'){const plane=state.commandData.plane,a=worldToPlane(first,plane),b=worldToPlane(p,plane),points=[a,{x:b.x,y:a.y,z:a.z},{x:b.x,y:b.y,z:a.z},{x:a.x,y:b.y,z:a.z}].map(q=>planeToWorld(q,plane));return[{type:'POLY3D',points,closed:true,layer:state.currentLayer}];}return[{type:'POLY3D',points:[state.commandPoints.at(-1),p],closed:false,layer:state.currentLayer}];}
        if(state.command==='LEADER'&&state.commandPoints.length){const points=[...clone(state.commandPoints),p];if(points.length>=2&&!samePoint(points.at(-1),points.at(-2)))return[{type:'LEADER',points,text:' ',...Object.fromEntries(['style','height','arrowSize','arrowType'].map(k=>[k,state.commandData[k]])),layer:state.currentLayer}];}
        if(state.command==='STRETCH'&&state.commandPhase==='target')return stretchGeometry(p);
        if(state.command==='INSERT'&&state.commandPhase==='position')return[preparedInsert(p)];
        if(state.command==='SPLINE'&&state.commandPoints.length){const controls=[...clone(state.commandPoints),p];if(controls.length>=4){const entity={type:'SPLINE',controlPoints:controls,degree:3,knots:makeClampedKnots(controls.length),closed:false,layer:state.currentLayer};validateSpline(entity);return[entity];}return[{type:'PLINE',points:controls,closed:false,layer:state.currentLayer}];}
        if(state.command==='ELLIPSE'&&['ellipse-start','ellipse-end'].includes(state.commandPhase))return ellipseEndpointPreview(ellipsePointParameter(p));
        if(state.command==='ELLIPSE'&&state.commandPhase==='minor-distance')return[preparedEllipse(Math.hypot(p.x-state.commandData.center.x,p.y-state.commandData.center.y))];
        if(state.command==='3DPOLY'&&state.commandPoints.length)return[{type:'POLY3D',points:[state.commandPoints.at(-1),p],closed:false,layer:state.currentLayer}];
        if(['BOX','CYLINDER','SPHERE','EXTRUDE'].includes(state.command)){
          const plane=state.commandData.plane??editor.getConstructionPlane();
          if(state.commandPhase==='height'){const value=worldToPlane(p,plane).z-worldToPlane(state.commandData.heightBase,plane).z,prepared=preparedPrimitive(value);return Array.isArray(prepared)?prepared:[prepared];}
          if(state.command==='BOX'&&state.commandPhase==='opposite-corner'){const a=worldToPlane(state.commandPoints[0],plane),b=worldToPlane(p,plane);if(Math.abs(a.z-b.z)>1e-9)return[];b.z=a.z;validateBoxBase(a,b);return[{type:'POLY3D',points:[a,{x:b.x,y:a.y,z:a.z},b,{x:a.x,y:b.y,z:a.z}].map(q=>planeToWorld(q,plane)),closed:true,layer:state.currentLayer}];}
          if(state.commandPhase==='radius'){const c=state.commandPoints[0],radius=Math.hypot(p.x-c.x,p.y-c.y,p.z-c.z);if(state.command==='SPHERE')return[{...makeSphereMesh(c,radius),layer:state.currentLayer}];const local=worldToPlane(c,plane);if(Math.abs(worldToPlane(p,plane).z-local.z)>1e-9)return[];validateCylinderRadius(local,radius);return[{type:'POLY3D',points:Array.from({length:32},(_,i)=>{const[x,y]=angleBasis(i*360/32);return planeToWorld({x:local.x+radius*x,y:local.y+radius*y,z:local.z},plane);}),closed:true,layer:state.currentLayer}];}
        }
        if(DIM_COMMANDS.has(state.command)&&state.commandPhase==='placement')return [preparedDimension(p)];
        if(DIM_CHAIN_COMMANDS.has(state.command)&&state.commandPhase==='chain-origin')return [dimChainDimension(p)];
        if(state.command==='ARC'&&state.commandPhase==='arc-third')return [state.commandData.spatial?preparedSpatialArc(p):{...arcThroughPoints(state.commandPoints[0],state.commandPoints[1],p),layer:state.currentLayer}];
        if (state.command === 'PASTECLIP') return clipboardGeometry(p);
        if (state.command === 'OFFSET' && state.commandPhase === 'side') return [offsetEntity(state.commandData.offsetSource, offsetDistanceFor(state.commandData.offsetSource, p), p)];
        if (trimCommand() && state.commandPhase === 'target') {const target=trimTargetAt(p);return target?trimProposal(target,p):[];}
        if (state.command === 'CIRCLE' && state.commandPhase === 'radius') {
          const center = state.commandPoints[0], distance = Math.hypot(p.x - center.x, p.y - center.y,...(state.commandData.spatial?[p.z-center.z]:[]));
          const radius = state.commandData.diameter ? distance / 2 : distance;
          return [preparedCircle(radius)];
        }
        if (referenceCommand() && ['reference-new','reference-new-second'].includes(state.commandPhase)) { const from = state.commandPhase === 'reference-new' ? state.commandPoints[0] : state.commandData.referenceFirst; return samePoint(from, p) ? [] : transformedGeometry(referenceResult(referenceMeasure(from, p))); }
        if (TRANSFORMS.has(state.command) && ['target', 'angle', 'factor', 'mirror-second', 'delete-choice'].includes(state.commandPhase)) {
          if (state.commandPhase === 'angle') {
            const base = state.commandPoints[0];
            if(state.command==='ROTATE3D'){const axis=state.commandData.axis,dx=p.x-base.x,dy=p.y-base.y,dz=p.z-base.z;return transformedGeometry(Math.atan2(axis==='X'?dz:axis==='Y'?dx:dy,axis==='X'?dy:axis==='Y'?dz:dx)*180/Math.PI);}
            return transformedGeometry(Math.atan2(p.y - base.y, p.x - base.x) * 180 / Math.PI);
          }
          if (state.commandPhase === 'factor') { const base = state.commandPoints[0]; return transformedGeometry(Math.hypot(p.x - base.x, p.y - base.y)); }
          if (state.commandPhase === 'delete-choice') return transformedGeometry(state.commandPoints[1]);
          return transformedGeometry(p);
        }
        return [];
      } catch { return []; }
    },
    previewScalar(value){
      try{if(state.command==='ELLIPSE'&&['ellipse-start','ellipse-end'].includes(state.commandPhase))return ellipseEndpointPreview(ellipseScalarParameter(typeof value==='number'?scalar(value,'Preview angle'):angleScalar(value)));
      if(['LINE','PLINE'].includes(state.command)&&state.commandPoints.length)return editor.previewCommand(distancePoint(value));const number=typeof value==='number'?scalar(value,'Preview value'):['angle','insert-angle','rotation','hatch-angle'].includes(state.commandPhase)?angleScalar(value):['factor','insert-scale','rows','columns'].includes(state.commandPhase)?scalar(value,'Preview value'):lengthScalar(value);if(state.command==='ELLIPSE'&&state.commandPhase==='minor-distance')return[preparedEllipse(number)];
      if(state.command==='INSERT'&&['insert-scale','insert-angle'].includes(state.commandPhase))return[preparedInsert(state.commandPoints[0],state.commandPhase==='insert-scale'?number:state.commandData.scale,state.commandPhase==='insert-angle'?number:0)];
      if(state.command==='CIRCLE'&&state.commandPhase==='radius')return[preparedCircle(state.commandData.diameter?number/2:number)];
      if(['BOX','CYLINDER','SPHERE','EXTRUDE'].includes(state.command)&&['radius','height'].includes(state.commandPhase)){
        if(state.command==='CYLINDER'&&state.commandPhase==='radius'){const plane=state.commandData.plane,c=worldToPlane(state.commandPoints[0],plane);validateCylinderRadius(c,number);return[{type:'POLY3D',points:Array.from({length:32},(_,i)=>{const[x,y]=angleBasis(i*360/32);return planeToWorld({x:c.x+number*x,y:c.y+number*y,z:c.z},plane);}),closed:true,layer:state.currentLayer}];}
        const prepared=preparedPrimitive(number);return Array.isArray(prepared)?prepared:[prepared];
      }if(TRANSFORMS.has(state.command)&&['angle','factor'].includes(state.commandPhase))return transformedGeometry(number);return[];}catch{return[];}
    },
    undo() {
      if (['LINE', 'PLINE','3DPOLY','SPLINE','PEDIT'].includes(state.command) || REPEATED_EDITS.has(state.command) && state.commandPhase !== 'selection' || (state.command === 'COPY' && state.commandPhase === 'target')) return editor.execute('U');
      if (state.command) return result(false, 'Finish or cancel the active command before undo.');
      if (!undoStack.length) return result(false, 'Nothing to undo.');
      return replaceDocument(()=>{
        if(undoStack.at(-1).documentReplacement)return restoreReplacementEntry('undo');
        const entry = undoStack.pop();
        restore(entry.before); redoStack.push(entry); return result(true, 'Undo completed.', true);
      });
    },
    redo() {
      if (state.command) return result(false, 'Finish or cancel the active command before redo.');
      if (!redoStack.length) return result(false, 'Nothing to redo.');
      return replaceDocument(()=>{
        if(redoStack.at(-1).documentReplacement)return restoreReplacementEntry('redo');
        const entry = redoStack.pop();
        restore(entry.after); undoStack.push(entry); return result(true, 'Redo completed.', true);
      });
    },
    select(ids, options = {}) {
      if(trimCommand()&&(state.commandPhase==='selection'||state.commandData.trimFenceBoundaries)&&state.commandData.trimRemoving){const remove=new Set(ids);state.selectionIds=state.selectionIds.filter(id=>!remove.has(id));return result(true,`${state.selectionIds.length} cutting boundaries selected.`);}
      const objects=allObjects(),byId=new Map(objects.map(object=>[object.id,object])),aliases=new Map(objects.filter(object=>object.type==='VIEWPORT'&&activeOwned(object)).map(object=>[object.viewportId,object]));const valid=[...new Set(ids.map(value=>byId.get(value)??aliases.get(value)).filter(object=>object&&selectable(object)).map(object=>object.id))];
      const selected = new Set(options.add || options.toggle || options.remove ? state.selectionIds : []);
      for (const id of valid) { if (options.remove || options.toggle && selected.has(id)) selected.delete(id); else selected.add(id); }
      state.selectionIds = [...selected];
      return result(true, `${state.selectionIds.length} objects selected.`);
    },
    clearSelection() { state.selectionIds = []; return result(true, 'Selection cleared.'); },
    setStretchWindow(start,end){try{if(state.command!=='STRETCH'||!['window-first','window-second'].includes(state.commandPhase))return result(false,'Start STRETCH before defining its crossing window.');return acceptStretchWindow(start,end);}catch(error){return result(false,error.message);}},
    submitObject(entityId,rawPoint){
      try{
        if(state.command==='MVIEW'&&state.commandPhase==='viewport-object')return viewportFromObject(entityId);
        const source=state.entities.find(entity=>entity.id===entityId);if(!source||!visible(source))return result(false,'Object is unavailable or hidden.');
        if(state.command==='UCS'&&state.commandPhase==='ucs-face')return editor.execute(entityId);
        if((SELECT_COMMANDS.has(state.command)||state.command==='LIST')&&state.commandPhase==='selection'||state.command==='PEDIT'&&state.commandPhase==='join-selection')return editor.select([entityId],{add:true});
        if(['HATCH','FILLET','CHAMFER'].includes(state.command)&&state.commandData.targetKind==='object')return chooseCornerOrHatch(entityId,rawPoint);
        if(REPEATED_EDITS.has(state.command)&&state.commandData.targetKind==='object')return pickEditingTarget(rawPoint,entityId);
        if(['DIMRADIUS','DIMDIAMETER'].includes(state.command)&&state.commandPhase==='object'){if(source.type!=='CIRCLE')return result(false,'Pick a visible CIRCLE circumference.');state.commandData.circle=clone(source);state.commandPhase='placement';state.commandData.targetKind='point';state.prompt=`${state.command} Specify dimension placement:`;return result(true,'Circle radius captured.');}
        return result(false,'The active command is not requesting an object pick.');
      }catch(error){return result(false,error.message);}
    },
    previewObject(entityId,rawPoint,options={}){
      try{const source=state.entities.find(entity=>entity.id===entityId);if(!source||!visible(source))return[];if(trimCommand()&&state.commandPhase==='target'&&editable(source))return trimProposal(source,point3(rawPoint),options);const p=point(rawPoint);
        if(state.command==='HATCH'&&state.commandPhase==='boundary'){const boundary=normalizeHatchBoundary(source),entity={type:'HATCH',boundary,origin:boundary.center?{...boundary.center}:{...boundary.points[0]},pattern:state.commandData.pattern,angle:state.commandData.angle,spacing:state.commandData.spacing,layer:state.currentLayer};validateHatch(entity);return[entity];}
        if(['FILLET','CHAMFER'].includes(state.command)&&state.commandPhase==='second-line'&&editable(source)){const first=state.commandData.cornerFirst,live=state.entities.find(entity=>entity.id===first.source.id);if(!live||!editable(live)||JSON.stringify(live)!==JSON.stringify(first.source))return[];const prepared=state.command==='FILLET'?filletLines(first.source,source,first.pick,p,state.commandData.radius):chamferLines(first.source,source,first.pick,p,state.commandData.distance1,state.commandData.distance2),extra=cornerConnector(prepared,first.source,source);return[prepared.first,prepared.second,...(extra?[extra]:[])];}
        return[];
      }catch{return[];}
    },
    submitText(raw){
      try{
        if(state.commandPhase!=='text'||!['TEXT','MTEXT','TEXTEDIT','LEADER'].includes(state.command))return result(false,'No text entry is pending.');
        if(state.command==='LEADER'){drawingLayerReady();const entity={id:id(),type:'LEADER',points:clone(state.commandPoints),text:raw,style:state.commandData.style,height:state.commandData.height,arrowSize:state.commandData.arrowSize,arrowType:state.commandData.arrowType,layer:state.currentLayer};validateLeader(entity,state);check3DResources([entity]);state.entities.push(entity);return finish('LEADER completed.');}
        if(state.command==='TEXTEDIT'){
          const source=transformSources[0],live=state.entities.find(entity=>entity.id===source.id);if(!live||!editable(live))throw new Error('Text object is no longer editable.');
          const edited={...clone(live),text:raw};delete edited.richText;validateText(edited,state);check3DResources([edited],[live.id]);state.entities=state.entities.map(entity=>entity.id===live.id?edited:entity);state.selectionIds=[];return finish('Text edited.');
        }
        drawingLayerReady();
        const entity={id:id(),type:state.command,position:state.command==='TEXT'?{...state.commandPoints[0]}:{...state.commandData.position},text:raw,height:state.commandData.height,rotation:state.commandData.rotation%360,style:state.commandData.style,layer:state.currentLayer};if(state.command==='MTEXT')entity.width=state.commandData.width;
        validateText(entity,state);check3DResources([entity]);state.entities.push(entity);return finish(`${state.command} completed.`);
      }catch(error){return result(false,error.message);}
    },
    updateDrawingSettings(patch){
      if(state.command)return result(false,'Finish or cancel the active command before changing drawing preferences.');
      try{
        if(!patch||typeof patch!=='object'||Array.isArray(patch))throw new Error('Preference patch must be an object.');
        const reserved=['textStyles','dimStyles','currentTextStyle','currentDimStyle','ucs'],proposal={...snapshot(),viewport:state.viewport,camera3d:state.camera3d,workspace:state.workspace,activeSpace:state.activeSpace,activeLayoutId:state.activeLayoutId,activeViewportId:state.activeViewportId,paperViewport:state.paperViewport,settings:{...state.settings}};
        for(const[key,value]of Object.entries(patch)){if(reserved.includes(key))proposal[key]=value;else if(Object.hasOwn(DEFAULT_SETTINGS,key))proposal.settings[key]=value;else if(key==='settings'){if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Settings patch must be an object.');proposal.settings={...proposal.settings,...value};}else throw new Error(`Unsupported drawing preference: ${key}.`);}
        if(proposal.settings.constructionPlane!==state.settings.constructionPlane&&proposal.settings.constructionPlane!=='custom')proposal.ucs=presetUCS(proposal.settings.constructionPlane,state.ucs.origin);
        const normalized=normalizeDocument(proposal);
        if(Object.hasOwn(patch,'textStyles')){
          const priorHeights=new Map(state.textStyles.map(style=>[style.name,style.defaultHeight]));
          for(const style of normalized.textStyles){
            const prior=priorHeights.get(style.name);
            if(!style.dxfFixedHeight&&style.dxfLastHeight!==undefined&&prior!==undefined&&style.defaultHeight!==prior){
              // Preserve an intentionally edited variable default even when that style is inactive on export.
              style.dxfLastHeight=style.defaultHeight;
            }
          }
        }
        const before=snapshot();Object.assign(state,normalized);const changed=record(before);return result(true,'Drawing preferences updated.',changed);
      }catch(error){return result(false,error.message);}
    },
    updateDraftingSettings(patch){
      try{
        const allowed=['gridEnabled','snapEnabled','orthoEnabled','snapModes','gridAdaptive','gridSpacing','constructionElevation','constructionPlane','trimExtendMode','trimProject','trimEdgeExtend'];
        if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(key=>!allowed.includes(key)))throw new Error('Quick drafting settings accept only grid/snap/ortho fields.');
        if(state.command&&state.command!=='3DPOLY'&&(patch.constructionPlane!==undefined||patch.constructionElevation!==undefined))throw new Error('Finish or cancel this command before changing its construction plane.');
        const normalized=normalizeSettings({...state.settings,...patch}),changed=JSON.stringify(normalized)!==JSON.stringify(state.settings);if(patch.constructionPlane!==undefined){if(patch.constructionPlane==='custom'&&state.settings.constructionPlane!=='custom')throw new Error('Define a custom UCS before selecting its plane.');if(patch.constructionPlane!=='custom')state.ucs=presetUCS(patch.constructionPlane,state.ucs.origin);}state.settings=normalized;
        const update=data=>{if(data?.settings)for(const key of Object.keys(patch))data.settings[key]=clone(normalized[key]);if(data&&patch.constructionPlane!==undefined)data.ucs=clone(state.ucs);};
        update(transactionBefore);editingSteps.forEach(update);for(const entry of [...undoStack,...redoStack]){update(entry.before);update(entry.after);}
        if(state.command==='3DPOLY'&&(patch.constructionPlane!==undefined||patch.constructionElevation!==undefined))state.commandData.plane=editor.getConstructionPlane();
        return result(true,'Drafting controls updated.',changed);
      }catch(error){return result(false,error.message);}
    },
    updateTextStyle(name,patch={}){
      if(!patch||Object.keys(patch).some(key=>!Object.hasOwn(DEFAULT_TEXT_STYLE,key)&&key!=='metrics'))return result(false,'Unsupported text style property.');
      const existing=state.textStyles.find(style=>style.name===name),styles=state.textStyles.filter(style=>style.name!==name);
      styles.push({...DEFAULT_TEXT_STYLE,...existing,...patch,name});return editor.updateDrawingSettings({textStyles:styles});
    },
    updateDimensionStyle(name,patch={}){
      if(!patch||Object.keys(patch).some(key=>!DIM_STYLE_FIELDS.includes(key)&&key!=='name'))return result(false,'Unsupported dimension style property.');
      const existing=state.dimStyles.find(style=>style.name===name),styles=state.dimStyles.filter(style=>style.name!==name);
      styles.push({...DEFAULT_DIM_STYLE,...existing,...patch,name});return editor.updateDrawingSettings({dimStyles:styles});
    },
    setTextProperties(entityId,patch){
      if(state.command)return result(false,'Finish or cancel the active command before editing text.');
      try{const source=state.entities.find(entity=>entity.id===entityId);if(!source||!TEXT_TYPES.has(source.type)||!editable(source))throw new Error('Choose an editable text object.');
        if(!patch||Object.keys(patch).some(key=>!['position','text','height','rotation','style',...(source.type==='MTEXT'?['width','richText']:[])].includes(key)))throw new Error('Unsupported text property.');
        const edited={...clone(source),...patch};if(Object.hasOwn(patch,'text')&&!Object.hasOwn(patch,'richText'))delete edited.richText;if(Object.hasOwn(patch,'richText')&&!Object.hasOwn(patch,'text'))edited.text=parseRichText(patch.richText.source,{...state.textStyles.find(s=>s.name===edited.style),height:edited.height},patch.richText).text;
        if(Object.hasOwn(patch,'width'))delete edited.unboundedWidth;
        validateText(edited,state);edited.rotation%=360;check3DResources([edited],[entityId]);const before=snapshot();state.entities=state.entities.map(entity=>entity.id===entityId?edited:entity);return result(true,'Text properties updated.',record(before));
      }catch(error){return result(false,error.message);}
    },
    setDimensionProperties(entityId,patch){
      if(state.command)return result(false,'Finish or cancel the active command before editing dimensions.');
      try{const source=state.entities.find(entity=>entity.id===entityId);if(!source||source.type!=='DIMENSION'||!editable(source))throw new Error('Choose an editable dimension.');
        const allowed=['placement','style','scale','textOverride',...(source.kind==='angular'?['vertex','p1','p2']:['linear','aligned'].includes(source.kind)?['p1','p2','obliqueAngle','textMidpoint',...(source.kind==='linear'?['axisAngle']:[])]:['center','radius'])];
        if(!patch||Object.keys(patch).some(key=>!allowed.includes(key)))throw new Error('Unsupported dimension property.');
        const edited={...clone(source),...patch};
        if(Object.hasOwn(patch,'textMidpoint')){
          if(patch.textMidpoint===null)delete edited.textMidpoint;
          else edited.textMidpoint=point(patch.textMidpoint);
        }
        const style=state.dimStyles.find(style=>style.name===edited.style);
        if(edited.textMidpoint&&(style?.textMovement??0)===0){
          if(Object.hasOwn(patch,'textMidpoint')&&!Object.hasOwn(patch,'placement')){
            edited.placement=projectAlongDimensionNormal(edited,point(edited.placement),edited.textMidpoint);
          }else if(!Object.hasOwn(patch,'textMidpoint')&&['placement','axisAngle','p1','p2'].some(key=>Object.hasOwn(patch,key))){
            edited.textMidpoint=projectAlongDimensionNormal(edited,edited.textMidpoint,point(edited.placement));
          }
        }
        validateDimension(edited,state);if(edited.kind==='linear')edited.axisAngle%=360;check3DResources([edited],[entityId]);const before=snapshot();state.entities=state.entities.map(entity=>entity.id===entityId?edited:entity);return result(true,'Dimension properties updated.',record(before));
      }catch(error){return result(false,error.message);}
    },
    setLeaderProperties(entityId,patch){
      if(state.command)return result(false,'Finish or cancel the active command before editing a leader.');
      try{const source=state.entities.find(e=>e.id===entityId);if(source?.type!=='LEADER'||!editable(source))throw Error('Choose an editable LEADER.');scriptRecordFields(patch,['points','text','style','height','arrowSize','arrowType'],[],'Leader properties');const edited={...clone(source),...clone(patch)};validateLeader(edited,state);check3DResources([edited],[entityId]);const before=snapshot();state.entities=state.entities.map(e=>e.id===entityId?edited:e);return result(true,'Leader properties updated.',record(before));}catch(error){return result(false,error.message);}
    },
    setImageProperties(entityId,patch){
      if(state.command)return result(false,'Finish or cancel the active command before editing an image.');
      try{const source=state.entities.find(e=>e.id===entityId);if(source?.type!=='IMAGE'||!editable(source))throw Error('Choose an editable IMAGE.');scriptRecordFields(patch,['position','uVector','vVector','resourceId'],[],'Image properties');const edited={...clone(source),...clone(patch)};validateImage(edited,state);const before=snapshot();state.entities=state.entities.map(e=>e.id===entityId?edited:e);return result(true,'Image properties updated.',record(before));}catch(error){return result(false,error.message);}
    },
    updateRasterSettings(patch){if(state.command)return result(false,'Finish or cancel the active command before changing image frames.');try{const next=normalizeRasterSettings(patch),before=snapshot();state.rasterSettings=next;return result(true,'Drawing image frame policy updated.',record(before));}catch(error){return result(false,error.message);}},
    updateImageResource(resourceId,patch){
      if(state.command)return result(false,'Finish or cancel the active command before resolving an image.');
      try{scriptRecordFields(patch,['name','width','height','sourceName','mimeType','sha256','dataURL'],[],'Image resource patch');if(!state.imageResources.some(r=>r.id===resourceId))throw Error('Image resource does not exist.');const resources=normalizeImageResources(state.imageResources.map(r=>r.id===resourceId?{...r,...patch}:r)),before=snapshot();state.imageResources=resources;return result(true,'Image resource updated.',record(before));}catch(error){return result(false,error.message);}
    },
    setAdvancedProperties(entityId,patch){
      if(state.command)return result(false,'Finish or cancel the active command before editing geometry properties.');
      try{const source=state.entities.find(entity=>entity.id===entityId);if(!source||!editable(source)||!['ELLIPSE','SPLINE','HATCH','INSERT'].includes(source.type))throw new Error('Choose an editable ellipse, spline, hatch or block reference.');
        const allowed=({ELLIPSE:SCRIPT_ELLIPSE_FIELDS,SPLINE:['controlPoints'],HATCH:['pattern','angle','spacing','origin','boundary'],INSERT:['blockName','position','scale','rotation']})[source.type];if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(key=>!allowed.includes(key)))throw new Error('Unsupported advanced geometry property.');
        if(source.type==='ELLIPSE'){validateEllipsePropertyPatch(patch);if(source.sweepParam===undefined&&(Object.hasOwn(patch,'startParam')||Object.hasOwn(patch,'sweepParam')))throw Error('Arc parameters require an existing elliptical arc.');}
        const proposal={...clone(source),...patch},proposedEntities=state.entities.map(entity=>entity.id===entityId?proposal:entity);validateExpandedResources({entities:proposedEntities,blocks:state.blocks,dimStyles:state.dimStyles});const normalized=normalizeDocument({...snapshot(),entities:proposedEntities.filter(entity=>!architecturalEntity(entity)),viewport:state.viewport,camera3d:state.camera3d,workspace:state.workspace}).entities.find(entity=>entity.id===entityId),before=snapshot();state.entities=state.entities.map(entity=>entity.id===entityId?normalized:entity);return result(true,'Geometry properties updated.',record(before));
      }catch(error){return result(false,error.message);}
    },
    getClipboard() { return clipboard ? clone(clipboard) : null; },
    getDXFImageAssets(){const used=new Set([...state.entities,...state.blocks.flatMap(b=>b.entities)].filter(e=>e.type==='IMAGE').map(e=>e.resourceId));return state.imageResources.filter(r=>used.has(r.id)&&r.dataURL&&r.sha256).map(r=>({fileName:dxfImageFileName(r),dataURL:r.dataURL,sha256:r.sha256}));},
    setClipboard(data) {
      try {
        if (state.command && !['PASTECLIP'].includes(state.command)) return result(false, 'Finish or cancel the active command before replacing clipboard geometry.');
        const normalized = normalizeClipboard(data); clipboard = normalized; state.clipboardRevision++;
        return result(true, `${clipboard.entities.length} clipboard objects accepted.`);
      } catch (error) { return result(false, error.message); }
    },
    copySelection(base) {
      if (state.command) return result(false, 'Finish or cancel the active command before copying.');
      try { validateSelection(); return captureClipboard(base); } catch (error) { return result(false, error.message); }
    },
    cutSelection(base) {
      if (state.command) return result(false, 'Finish or cancel the active command before cutting.');
      try {
        const response = startCommand('CUTCLIP');
        if (response.ok && state.commandPhase === 'clipboard-ready' && base != null) captureClipboard(base);
        return response;
      } catch (error) { editor.cancel(); return result(false, error.message); }
    },
    finishClipboardCut(success) {
      if (state.command !== 'CUTCLIP' || state.commandPhase !== 'clipboard-ready' || !pendingCut) return result(false, 'No pending clipboard cut.');
      if (success !== true) { state.selectionIds = []; return finish('Clipboard write failed or canceled; source objects retained.'); }
      const expected = new Set(pendingCut.map(entity => entity.id));
      if (state.selectionIds.length !== expected.size || state.selectionIds.some(entityId => !expected.has(entityId)) || pendingCut.some(source => {
        const live = state.entities.find(entity => entity.id === source.id);
        return !live || !editable(live) || JSON.stringify(source) !== JSON.stringify(live);
      })) { state.selectionIds = []; finish('Clipboard cut canceled because source objects or selection changed.'); return result(false, 'Clipboard cut canceled because source objects or selection changed.'); }
      state.entities = state.entities.filter(entity => !expected.has(entity.id)); state.selectionIds = [];
      return finish(`${expected.size} objects cut to the geometry clipboard.`);
    },
    deleteSelected() {
      if (state.command) return result(false, 'Finish or cancel the active command before erasing.');
      validateSelection();
      if (!state.selectionIds.length) return result(false, 'Select objects to erase.');
      if(state.selectionIds.some(value=>value.startsWith(ARCHITECTURE_PREFIX)))return result(false,'Use Architecture to remove the semantic owner. Generated geometry cannot be erased independently.');
      const before = snapshot(), count = state.selectionIds.length, selected = new Set(state.selectionIds);
      removeObjects(selected);state.selectionIds = [];
      record(before); return result(true, `${count} objects erased.`, true);
    },
    moveGrip(entityId, index, raw) {
      if (state.command) return result(false, 'Finish or cancel the active command before editing grips.');
      try {
        const entity=objectById(entityId),p=entity&&TYPES3D.has(entity.type)?point3(raw):point(raw);
        if (!entity || !editable(entity)) return result(false, 'Object is unavailable or its layer is locked.');
        const before = snapshot();
        const edited=previewGrip(entity,index,p,state);commitObjects([edited],[entity.id]);
        const changed = record(before); return result(true, 'Grip moved.', changed);
      } catch (error) { return result(false, error.message); }
    },
    setCircleRadius(entityId, radius) {
      if (state.command) return result(false, 'Finish or cancel the active command before changing the radius.');
      try {
        const entity = state.entities.find(item => item.id === entityId);
        if (!entity || !['CIRCLE','CIRCLE3D'].includes(entity.type)) return result(false, 'Choose a circle to change its radius.');
        if (!editable(entity)) return result(false, 'Object is unavailable or its layer is locked.');
        if(entity.type==='CIRCLE3D')validateSpatialCurve({...entity,radius});else validateCircle(entity.center, radius);
        const before = snapshot(); entity.radius = radius;
        const changed = record(before); return result(true, 'Circle radius updated.', changed);
      } catch (error) { return result(false, error.message); }
    },
    setSelectionProperties(properties) {
      if (state.command) return result(false, 'Finish or cancel the active command before changing properties.');
      try {
        validateSelection();
        if (!state.selectionIds.length) return result(false, 'Select objects to change properties.');
        if(state.selectionIds.some(value=>value.startsWith(ARCHITECTURE_PREFIX)))throw Error('Generated objects use architectural source properties. Edit the owner or detach ordinary copies.');
        if (properties.layer != null && !state.layers.some(layer => layer.name === properties.layer)) return result(false, 'Target layer does not exist.');
        if (properties.color != null && properties.color !== 'BYLAYER' && !/^#[0-9a-f]{6}$/i.test(properties.color)) return result(false, 'Color must be a six-digit hex value or BYLAYER.');
        if (properties.lineweight != null && properties.lineweight !== 'BYLAYER' && (!finite(properties.lineweight) || properties.lineweight < 0 || properties.lineweight > 10)) return result(false, 'Lineweight must be between 0 and 10 mm or BYLAYER.');
        if(properties.linetype!=null&&properties.linetype!=='BYLAYER'&&!LINETYPES.includes(properties.linetype))return result(false,'Linetype must be Continuous, Dashed, Hidden, Center or BYLAYER.');
        const before = snapshot(), selected = new Set(state.selectionIds);
        const proposals=allObjects().filter(entity=>selected.has(entity.id)).map(source=>{const entity=clone(source);
          if (properties.layer != null) entity.layer = properties.layer;
          if (Object.hasOwn(properties, 'color')) { if (properties.color == null || properties.color === 'BYLAYER') {delete entity.color;delete entity.colorSource;} else {entity.color = properties.color;if(entity.colorSource!==undefined)entity.colorSource='true-color';} }
          if (Object.hasOwn(properties, 'lineweight')) { if (properties.lineweight == null || properties.lineweight === 'BYLAYER') delete entity.lineweight; else entity.lineweight = properties.lineweight; }
          if(Object.hasOwn(properties,'linetype')){delete entity.dxfLinetype;if(properties.linetype==null||properties.linetype==='BYLAYER')delete entity.linetype;else entity.linetype=properties.linetype;}return entity;});
        commitObjects(proposals,proposals.map(entity=>entity.id));
        const changed = record(before); validateSelection(); return result(true, 'Object properties updated.', changed);
      } catch (error) { return result(false, error.message); }
    },
    addLayer(name, properties = {}) {
      if (state.command) return result(false, 'Finish or cancel the active command before adding a layer.');
      try {
        const layer = normalizeLayer({ ...properties, name });
        if(layer.dxfLinetype!==undefined){
          const definitions=new Map(state.dxfLinetypes.map(definition=>[definition.name.toUpperCase(),definition]));
          layer.dxfLinetype=resolveDXFLinetypeReference(layer.dxfLinetype,layer.linetype,definitions);
        }
        if (state.layers.some(item => item.name === name)) return result(false, 'Layer name already exists.');
        const before = snapshot(); state.layers.push(layer); record(before); return result(true, `Layer ${name} added.`, true);
      } catch (error) { return result(false, error.message); }
    },
    updateLayer(name, properties) {
      if (state.command) return result(false, 'Finish or cancel the active command before editing a layer.');
      try {
        const index = state.layers.findIndex(layer => layer.name === name);
        if (index < 0) return result(false, 'Layer does not exist.');
        if(!properties||typeof properties!=='object'||Array.isArray(properties)||Object.keys(properties).some(key=>!['name','color','visible','locked','lineweight','modelVisible','paperVisible','linetype','plot'].includes(key)))return result(false,'Unsupported layer property.');
        const nextName=Object.hasOwn(properties,'name')?properties.name:name;
        if(nextName!==name&&(name==='0'||state.layers.some(layer=>layer.name===nextName)))return result(false,name==='0'?'Layer 0 cannot be renamed.':'Target layer name already exists.');
        const previous=state.layers[index];
        const next={...previous,...properties,name:nextName};
        if(Object.hasOwn(properties,'linetype'))delete next.dxfLinetype;
        if(Object.hasOwn(properties,'color')){
          if(previous.colorSource!==undefined||previous.dxfColorIndex!==undefined)next.colorSource='true-color';
          delete next.dxfColorIndex;
        }
        const layer=normalizeLayer(next);
        const before = snapshot(); state.layers[index] = layer;
        if(nextName!==name){for(const entity of state.entities)if(entity.layer===name)entity.layer=nextName;for(const block of state.blocks)for(const entity of block.entities)if(entity.layer===name)entity.layer=nextName;for(const layout of state.layouts)for(const view of layout.viewports){if(view.layer===name)view.layer=nextName;view.frozenLayers=view.frozenLayers.map(layer=>layer===name?nextName:layer);}if(state.currentLayer===name)state.currentLayer=nextName;}
        const changed = record(before); validateSelection();
        return result(true, `Layer ${nextName} updated.`, changed);
      } catch (error) { return result(false, error.message); }
    },
    renameLayer(name,nextName){return editor.updateLayer(name,{name:nextName});},
    deleteLayer(name) {
      if (state.command) return result(false, 'Finish or cancel the active command before deleting a layer.');
      if (name === '0' || name === state.currentLayer) return result(false, 'Layer 0 and the current layer cannot be deleted.');
      if (state.entities.some(entity => entity.layer === name)||state.blocks.some(block=>block.entities.some(entity=>entity.layer===name))) return result(false, 'Layer contains objects in the drawing or a block definition.');
      if(state.layouts.some(layout=>layout.viewports.some(view=>view.layer===name||view.frozenLayers.includes(name))))return result(false,'Layer is referenced by a viewport border or freeze setting.');
      if (!state.layers.some(layer => layer.name === name)) return result(false, 'Layer does not exist.');
      const before = snapshot(); state.layers = state.layers.filter(layer => layer.name !== name); record(before);
      return result(true, `Layer ${name} deleted.`, true);
    },
    setCurrentLayer(name) {
      if (state.command) return result(false, 'Finish or cancel the active command before switching layers.');
      const layer = state.layers.find(item => item.name === name);
      if (!layer) return result(false, 'Layer does not exist.');
      if (!isEntityVisible({layer:name,...(state.activeSpace==='paper'?{layoutId:state.activeLayoutId}:{})},state,activeContext()) || layer.locked) return result(false, 'Current layer must be visible in the active space and unlocked.');
      const before = snapshot(); state.currentLayer = name; const changed = record(before);
      return result(true, `Current layer: ${name}.`, changed);
    },
    setViewSize(width, height) {
      if (finite(width) && width > 0 && finite(height) && height > 0) state.canvasSize = { width, height };
    },
    getActiveEntities(){stampScopes();return state.entities.filter(activeOwned);},
    getActiveObjects(){return allObjects().filter(activeOwned);},
    getPaperObjects(layoutId=state.activeLayoutId){return allObjects().filter(object=>object.layoutId===layoutId);},
    getSelectionObjects(){if(!custodyAuthority)validateSelection();const objects=new Map(allObjects().map(object=>[object.id,object]));return state.selectionIds.map(id=>objects.get(id)).filter(Boolean);},
    getModelEntities(){stampScopes();return state.entities.filter(entity=>!entity.layoutId);},
    getPaperEntities(layoutId=state.activeLayoutId){stampScopes();return state.entities.filter(entity=>entity.layoutId===layoutId);},
    getActiveViewport(){return state.layouts.find(layout=>layout.id===state.activeLayoutId)?.viewports.find(view=>view.id===state.activeViewportId)??null;},
    getDrawingSettings(){return{...inputSettings()};},
    setPaperView(patch){try{state.paperViewport=normalizePaperView({...state.paperViewport,...patch});return result(true,'Paper view updated.');}catch(error){return result(false,error.message);}},
    setSpace(space,layoutId=state.activeLayoutId,viewportId){
      if(state.command)return result(false,'Finish or cancel the active command before switching spaces.');
      try{
        if(!['model','paper'].includes(space))throw new Error('Space must be model or paper.');
        if(space==='paper'&&layoutId==null)layoutId=state.layouts[0]?.id;
        const layout=layoutId==null?null:state.layouts.find(item=>item.id===layoutId);if(layoutId!=null&&!layout)throw new Error('Layout does not exist.');
        if(space==='paper'&&!layout)throw new Error('Create a layout before entering paper space.');
        let view=null;if(space==='model'&&layout){view=layout.viewports.find(item=>item.id===(viewportId??state.activeViewportId))??(viewportId===undefined?layout.viewports[0]:null);if(!view)throw new Error('Choose an existing model viewport.');}
        if(!state.activeLayoutId)modelView={viewport:clone(state.viewport),workspace:state.workspace,camera3d:clone(state.camera3d)};
        state.activeSpace=space;state.activeLayoutId=layout?.id??null;state.activeViewportId=view?.id??null;state.selectionIds=[];applyActiveView();
        return result(true,layout?`${layout.name}: ${space==='paper'?'paper space':`model viewport ${view.id}`}.`:'Model space.');
      }catch(error){return result(false,error.message);}
    },
    listSheetSets(){return state.sheetSets.map(set=>editor.inspectSheetSet(set.id));},
    inspectSheetSet(sheetSetId){
      const source=state.sheetSets.find(set=>set.id===sheetSetId);if(!source)return{ok:false,error:'Sheet set does not exist.'};
      const entries=source.entries.map(entry=>{const layout=state.layouts.find(layout=>layout.id===entry.layoutId);return{...entry,currentName:layout?.name??null,missing:!layout};});
      const missingLayoutIds=entries.filter(entry=>entry.missing).map(entry=>entry.layoutId);
      return{ok:true,id:source.id,name:source.name,layoutIds:entries.map(entry=>entry.layoutId),entries,missingLayoutIds,valid:missingLayoutIds.length===0};
    },
    resolveSheetSet(sheetSetId){
      const inspected=editor.inspectSheetSet(sheetSetId);if(!inspected.ok)return inspected;
      if(!inspected.valid)return{ok:false,error:`Sheet set ${inspected.name} has missing layouts. Repair and update its selection before publication.`,missingLayoutIds:inspected.missingLayoutIds};
      return{ok:true,sheetSetId:inspected.id,name:inspected.name,layoutIds:inspected.layoutIds};
    },
    createSheetSet(options){
      if(state.command)return result(false,'Finish or cancel the active command before creating a sheet set.');
      try{scriptRecordFields(options,['name','layoutIds'],['name','layoutIds'],'New sheet set');const entries=sheetSetEntries(options.layoutIds,state.layouts);let n=1;while(allocatedSheetSetIds.has(`sheetset${n}`))n++;const sheetSetId=`sheetset${n}`,proposal=normalizeSheetSets([...state.sheetSets,{id:sheetSetId,name:options.name,entries}]),before=snapshot();state.sheetSets=proposal;reserveSheetIds();return{...result(true,'Sheet set created.',record(before)),sheetSetId,sheetSet:editor.inspectSheetSet(sheetSetId)};}catch(error){return result(false,error.message);}
    },
    updateSheetSet(sheetSetId,patch){
      if(state.command)return result(false,'Finish or cancel the active command before editing a sheet set.');
      try{scriptRecordFields(patch,['name','layoutIds'],[],'Sheet-set patch');const source=state.sheetSets.find(set=>set.id===sheetSetId);if(!source)throw Error('Sheet set does not exist.');const entries=Object.hasOwn(patch,'layoutIds')?sheetSetEntries(patch.layoutIds,state.layouts):source.entries,name=Object.hasOwn(patch,'name')?patch.name:source.name,proposal=normalizeSheetSets(state.sheetSets.map(set=>set.id===sheetSetId?{id:sheetSetId,name,entries}:set)),before=snapshot();state.sheetSets=proposal;reserveSheetIds();return{...result(true,'Sheet set updated.',record(before)),sheetSetId,sheetSet:editor.inspectSheetSet(sheetSetId)};}catch(error){return result(false,error.message);}
    },
    deleteSheetSet(sheetSetId){
      if(state.command)return result(false,'Finish or cancel the active command before deleting a sheet set.');
      if(!state.sheetSets.some(set=>set.id===sheetSetId))return result(false,'Sheet set does not exist.');const before=snapshot();state.sheetSets=state.sheetSets.filter(set=>set.id!==sheetSetId);return{...result(true,'Sheet set deleted.',record(before)),sheetSetId};
    },
    addLayout(name,paper={size:'A3',orientation:'landscape'}){
      if(state.command)return result(false,'Finish or cancel the active command before creating a layout.');
      try{let n=1;while(allocatedLayoutIds.has(`layout${n}`))n++;const layoutId=`layout${n}`,proposal=normalizeLayouts([...state.layouts,{id:layoutId,name,paper,entities:[],viewports:[]}],state.layers,normalizeCamera3D),before=snapshot();state.layouts=proposal;reserveSheetIds();return{...result(true,`Layout ${name} created.`,record(before)),layoutId,layout:clone(proposal.at(-1))};}catch(error){return result(false,error.message);}
    },
    updateLayout(layoutId,patch){
      if(state.command)return result(false,'Finish or cancel the active command before editing a layout.');
      try{const source=state.layouts.find(layout=>layout.id===layoutId);if(!source)throw new Error('Layout does not exist.');if(!patch||Object.keys(patch).some(key=>!['name','paper'].includes(key)))throw new Error('Layout accepts name and paper properties.');let paper=source.paper;if(patch.paper){paper={...source.paper,...patch.paper};if(paper.size!=='Custom'&&(patch.paper.size!==undefined||patch.paper.orientation!==undefined)){delete paper.widthMm;delete paper.heightMm;}}const proposed=normalizeLayouts(state.layouts.map(layout=>layout.id===layoutId?{...layout,...patch,paper}:layout),state.layers,normalizeCamera3D),before=snapshot();state.layouts=proposed;if(source.name!==proposed.find(layout=>layout.id===layoutId).name)state.sheetSets=state.sheetSets.map(set=>({...set,entries:set.entries.map(entry=>entry.layoutId===layoutId?{...entry,lastKnownName:proposed.find(layout=>layout.id===layoutId).name}:entry)}));return result(true,'Layout updated.',record(before));}catch(error){return result(false,error.message);}
    },
    deleteLayout(layoutId){if(state.command)return result(false,'Finish or cancel the active command before deleting a layout.');if(!state.layouts.some(layout=>layout.id===layoutId))return result(false,'Layout does not exist.');const before=snapshot();state.layouts=state.layouts.filter(layout=>layout.id!==layoutId);state.entities=state.entities.filter(entity=>entity.layoutId!==layoutId);reconcileSpaces();validateSelection();return result(true,'Layout and its paper geometry deleted.',record(before));},
    addViewport(layoutId,frame,options={}){
      if(state.command)return result(false,'Finish or cancel the active command before creating a viewport.');
      try{const layout=state.layouts.find(item=>item.id===layoutId);if(!layout)throw new Error('Layout does not exist.');const viewport=normalizePaperViewport({...options,id:nextViewportId(),frame},layout.paper,state.layers,normalizeCamera3D);if(layout.viewports.length>=16)throw new Error('Each layout supports at most 16 viewports.');const probe=viewportProxy(viewport,layoutId);if(layerOf(probe)?.locked||!isEntityVisible(probe,state,{space:'paper',layoutId,viewportId:null}))throw Error('Viewport border layer must be visible in paper space and unlocked.');const before=snapshot();layout.viewports.push(viewport);allocatedViewportIds.add(viewport.id);allObjects();return{...result(true,'Model viewport created.',record(before)),viewportId:viewport.id,viewport:clone(viewport),object:viewportProxy(viewport,layoutId)};}catch(error){return result(false,error.message);}
    },
    updateViewport(layoutId,viewportId,patch,{navigation=false}={}){
      if(state.command&&!navigation)return result(false,'Finish or cancel the active command before editing a viewport.');
      try{const layout=state.layouts.find(item=>item.id===layoutId),index=layout?.viewports.findIndex(view=>view.id===viewportId);if(index==null||index<0)throw new Error('Viewport does not exist.');const source=layout.viewports[index];if(!patch||Object.keys(patch).some(key=>!['frame','boundary','modelCenter','scaleDenominator','locked','frozenLayers','workspace','camera3d','plotBorder','layer','color','lineweight','linetype'].includes(key)))throw new Error('Unsupported viewport property.');if(navigation&&Object.keys(patch).some(key=>!['modelCenter','scaleDenominator','workspace','camera3d'].includes(key)))throw Error('Viewport navigation changes only model view fields.');if(source.locked&&navigation)throw new Error('Viewport is locked; unlock it before panning or zooming its model view.');if(state.command&&navigation&&(state.activeViewportId!==viewportId||state.activeLayoutId!==layoutId||state.activeSpace!=='model'))throw Error('Navigate the active model viewport during a drawing prompt.');const probe=viewportAsObject(source,layoutId,state);if(!navigation&&(layerOf(probe)?.locked||!isEntityVisible(probe,state,{space:'paper',layoutId,viewportId:null})))throw Error('Viewport border layer must be visible in paper space and unlocked.');
        for(const key of ['frame','modelCenter','camera3d'])if(Object.hasOwn(patch,key)&&(!patch[key]||typeof patch[key]!=='object'||Array.isArray(patch[key])))throw Error(`${key} must be a valid object, not null.`);
        const camera3d=patch.camera3d?{...source.camera3d,...patch.camera3d}:source.camera3d,modelCenter=patch.modelCenter??patch.camera3d?.target??source.modelCenter;let frame=patch.frame??source.frame,boundary=patch.boundary??source.boundary;if(Object.hasOwn(patch,'boundary')){boundary=normalizeViewportBoundary(patch.boundary);if(!Object.hasOwn(patch,'frame'))frame=viewportFrameFromPoints(boundary);}else if(source.boundary&&patch.frame){const a=source.frame,b=patch.frame;boundary=source.boundary.map(p=>({x:b.x+(p.x-a.x)*b.width/a.width,y:b.y+(p.y-a.y)*b.height/a.height}));}
        let viewport=normalizePaperViewport({...source,...patch,frame,...(boundary?{boundary}:{}),camera3d,modelCenter},layout.paper,state.layers,normalizeCamera3D);if(!navigation&&!Object.hasOwn(patch,'modelCenter')&&!Object.hasOwn(patch.camera3d??{},'target')&&(Object.hasOwn(patch,'boundary')||frame.width!==source.frame.width||frame.height!==source.frame.height))viewport=normalizePaperViewport(compensateViewportResize(source,viewport,state.settings),layout.paper,state.layers,normalizeCamera3D);const before=state.command&&navigation?null:snapshot();layout.viewports[index]=viewport;if(state.activeViewportId===viewportId){state.camera3d=clone(viewport.camera3d);state.workspace=viewport.workspace;}
        if(state.command&&navigation){const preserve=data=>{const saved=data?.layouts?.find(item=>item.id===layoutId)?.viewports.find(view=>view.id===viewportId);if(saved)for(const key of ['modelCenter','scaleDenominator','camera3d','workspace'])saved[key]=clone(viewport[key]);};preserve(transactionBefore);editingSteps.forEach(preserve);for(const entry of [...undoStack,...redoStack]){preserve(entry.before);preserve(entry.after);}return result(true,'Active viewport navigated; drawing prompt retained.',JSON.stringify(source)!==JSON.stringify(viewport));}
        return result(true,'Viewport updated.',record(before));}catch(error){return result(false,error.message);}
    },
    deleteViewport(layoutId,viewportId){if(state.command)return result(false,'Finish or cancel the active command before deleting a viewport.');const layout=state.layouts.find(item=>item.id===layoutId),view=layout?.viewports.find(view=>view.id===viewportId);if(!view)return result(false,'Viewport does not exist.');const probe=viewportAsObject(view,layoutId,state);if(layerOf(probe)?.locked||!isEntityVisible(probe,state,{space:'paper',layoutId,viewportId:null}))return result(false,'Viewport border layer must be visible in paper space and unlocked.');const before=snapshot();layout.viewports=layout.viewports.filter(view=>view.id!==viewportId);reconcileSpaces();validateSelection();return result(true,'Viewport deleted.',record(before));},
    freezeViewportLayer(layoutId,viewportId,name,frozen=true){if(typeof frozen!=='boolean')return result(false,'Freeze must be boolean.');const view=state.layouts.find(layout=>layout.id===layoutId)?.viewports.find(view=>view.id===viewportId);if(!view||!state.layers.some(layer=>layer.name===name))return result(false,'Viewport or layer does not exist.');return editor.updateViewport(layoutId,viewportId,{frozenLayers:frozen?[...new Set([...view.frozenLayers,name])]:view.frozenLayers.filter(layer=>layer!==name)});},
    getConstructionPlane(){return state.activeSpace==='paper'?constructionPlane(presetUCS(),0):constructionPlane(state.ucs,state.settings.constructionElevation);},
    submitFace(entityId,faceIndex){if(state.command!=='UCS'||!['ucs-face','ucs-face-index'].includes(state.commandPhase))return result(false,'Start UCS Face before submitting a mesh face.');return commandAPI(()=>editor.setUCSFromFace(entityId,faceIndex));},
    setUCS(value){if(state.command)return result(false,'Finish or cancel the active command before changing UCS.');try{if(state.activeSpace==='paper')throw new Error('Paper space uses its sheet XY plane.');const name=typeof value==='string'?value.toUpperCase():null,ucs=name?presetUCS(name==='WORLD'?'XY':name):normalizeUCS(value),before=snapshot();state.ucs=ucs;state.settings.constructionPlane=name==='WORLD'?'XY':name??'custom';state.settings.constructionElevation=0;return result(true,'UCS updated.',record(before));}catch(error){return result(false,error.message);}},
    setUCSFromFace(entityId,faceIndex){try{const source=state.entities.find(entity=>entity.id===entityId);if(!source||source.type!=='MESH'||!visible(source)||!Number.isInteger(faceIndex)||!source.faces[faceIndex])throw new Error('Choose a visible planar mesh face.');const vertices=source.faces[faceIndex].map(index=>source.vertices[index]);const ucs=ucsFromThreePoints(vertices[0],vertices[1],vertices[2]);if(vertices.some(vertex=>Math.abs(worldToPlane(vertex,ucs).z)>1e-9*Math.max(1,...vertices.map(p=>Math.hypot(p.x-vertices[0].x,p.y-vertices[0].y,p.z-vertices[0].z)))))throw new Error('Face must be planar.');return editor.setUCS(ucs);}catch(error){return result(false,error.message);}},
    moveMeshVertices(entityId,indices,delta){if(state.command)return result(false,'Finish or cancel the active command before editing mesh subobjects.');try{const source=state.entities.find(entity=>entity.id===entityId);if(source?.type!=='MESH'||!editable(source)||!Array.isArray(indices)||!indices.length||new Set(indices).size!==indices.length||indices.some(index=>!Number.isInteger(index)||index<0||index>=source.vertices.length))throw new Error('Choose distinct editable mesh vertices.');delta=point3(delta);const changed=clone(source),chosen=new Set(indices);changed.vertices=changed.vertices.map((p,index)=>chosen.has(index)?point3({x:p.x+delta.x,y:p.y+delta.y,z:p.z+delta.z}):p);changed.faces=changed.faces.flatMap(face=>face.length===4?[[face[0],face[1],face[2]],[face[0],face[2],face[3]]]:[face]);validateMesh(changed);check3DResources([changed],[entityId]);const before=snapshot();state.entities=state.entities.map(entity=>entity.id===entityId?changed:entity);return result(true,'Mesh subobject vertices moved.',record(before));}catch(error){return result(false,error.message);}},
    fitView(){try{
      if(state.activeSpace==='paper'||editor.getActiveViewport()?.locked){const paper=state.layouts.find(layout=>layout.id===state.activeLayoutId).paper;return editor.setPaperView({center:{x:paper.widthMm/2,y:paper.heightMm/2},scale:Math.min((state.canvasSize.width-80)/paper.widthMm,(state.canvasSize.height-80)/paper.heightMm)});}
      const view=editor.getActiveViewport();if(view){const entities=editor.getModelEntities().filter(entity=>isEntityVisible(entity,state,activeContext())),box=bounds3D(entities,state);if(!box)return result(false,'No visible model geometry to fit.');const points=[];for(const x of [box.minX,box.maxX])for(const y of [box.minY,box.maxY])for(const z of [box.minZ,box.maxZ])points.push({x,y,z});const atOne={...view,scaleDenominator:1},projected=points.map(p=>viewportModelToPaper(p,atOne,state.settings));const lowX=Math.min(...projected.map(p=>p.x)),highX=Math.max(...projected.map(p=>p.x)),lowY=Math.min(...projected.map(p=>p.y)),highY=Math.max(...projected.map(p=>p.y)),modelCenter=viewportPaperToModel({x:midpoint(lowX,highX),y:midpoint(lowY,highY)},atOne,state.settings),scaleDenominator=Math.max(1e-6,Math.min(1e9,Math.max((highX-lowX)/(view.frame.width*.9),(highY-lowY)/(view.frame.height*.9))||view.scaleDenominator));return editor.updateViewport(state.activeLayoutId,view.id,{modelCenter,scaleDenominator},{navigation:true});}
      state.viewport=zoomExtents(state.entities.filter(visible),state.viewport,state.canvasSize.width,state.canvasSize.height,40,state);return result(true,'Zoom extents.',true);
    }catch(error){return result(false,error.message);}},
    setWorkspace(mode){if(!['2d','3d'].includes(mode))return result(false,'Workspace must be 2d or 3d.');if(state.activeSpace==='paper'&&mode==='3d')return result(false,'Paper geometry uses 2D sheet coordinates; choose a model viewport for 3D.');if(state.activeViewportId)return editor.updateViewport(state.activeLayoutId,state.activeViewportId,{workspace:mode});state.workspace=mode;return result(true,`${mode.toUpperCase()} workspace active.`);},
    set3DView(patch){try{if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(key=>!Object.hasOwn(DEFAULT_CAMERA3D,key)))throw new Error('Unsupported 3D view property.');const camera3d=normalizeCamera3D({...state.camera3d,...patch});if(state.activeViewportId)return editor.updateViewport(state.activeLayoutId,state.activeViewportId,{camera3d,modelCenter:camera3d.target},{navigation:true});state.camera3d=camera3d;return result(true,'3D view updated.');}catch(error){return result(false,error.message);}},
    getModelView(){return clone(state.activeLayoutId?modelView:{viewport:state.viewport,workspace:state.workspace,camera3d:state.camera3d});},
    getDXFCustodyStatus(){const custody=custodyAuthority?.native.dxfCustody;return custody?{mode:'preserved-only',inputVersion:custody.inputVersion,projectionEquivalence:'unverified',graphAdmission:'blocked'}:null;},
    recoverDXFOriginal(){
      const custody=custodyAuthority?.native.dxfCustody;
      if(!custody){const error=new Error('This drawing has no preserved DXF source.');error.name='DXFCustodyError';error.code='DXF_CUSTODY_ABSENT';throw error;}
      return {format:'LinecraftRecoveredDXFSource/1',kind:'unmodified-decoded-original',inputVersion:custody.inputVersion,source:custody.capture.source};
    },
    serialize() { if(custodyAuthority)return custodyAuthority.text;const data=snapshot(),view=editor.getModelView();return JSON.stringify(documentEnvelope(data,view,state),null,2); },
    importJSON(source) {
      return replaceDocument(()=>{
      try {
        const boundary=source&&typeof source==='object'?captureImportBoundary():null;
        const input=typeof source==='string'?JSON.parse(source):source;
        const format=input&&typeof input==='object'?Object.getOwnPropertyDescriptor(input,'format'):null;
        const hasCustody=input&&typeof input==='object'&&Object.getOwnPropertyDescriptor(input,'dxfCustody');
        if(custodyAuthority||hasCustody||format&&Object.hasOwn(format,'value')&&format.value==='Linecraft/3')return importCustodyDocument(input,boundary);
        if (state.command) return result(false, 'Finish or cancel the active command before importing.');
        const imported = normalizeDocument(input);
        imported.entities.forEach(entity=>allocatedIds.add(entity.id));
        const before = snapshot(); Object.assign(state, imported);reserveSheetIds(); state.selectionIds = []; state.lastPoint = { x: 0, y: 0 };
        modelView={viewport:clone(imported.viewport),workspace:imported.workspace,camera3d:clone(imported.camera3d)};applyActiveView();
        const changed = record(before); return result(true, `Loaded ${state.entities.length} objects.`, changed);
      } catch (error) { return custodyAuthority?custodyRefusal('DXF_CUSTODY_INVALID'):state.command?result(false,'Finish or cancel the active command before importing.'):result(false, `Import rejected: ${error.message}`); }
      });
    },
    exportDXF() {
      return writeDXF(state);
    },
    getExportWarnings(){const warnings=[...dxfUnitFormat(state.settings).warnings];if([...state.entities,...state.blocks.flatMap(block=>block.entities)].some(entity=>entity.type==='DIMENSION'&&entity.kind!=='angular'&&state.dimStyles.some(style=>style.name===entity.style&&style.arrowType==='architectural-tick'&&style.tickWidth!==undefined)))warnings.push('DXF does not retain independent model-scaled architectural tick width. Keep the Linecraft native file and PDF for the declared appearance.');const unresolved=new Set(state.entities.filter(entity=>entity.type==='IMAGE'&&!state.imageResources.find(resource=>resource.id===entity.resourceId)?.dataURL).map(entity=>entity.resourceId));if(unresolved.size)warnings.push(`${unresolved.size} raster image resource(s) are unresolved; resolve them before export to retain the actual image.`);if(state.sheetSets.length)warnings.push('Named sheet-set definitions are retained in Linecraft native files; DXF preserves layouts but does not retain these publication sets.');if(state.architecture)warnings.push('DXF flattens current architectural derivatives to ordinary geometry and does not retain walls, rooms, roof associations or constraints. Failed geometric roofs are excluded. Explicit review-only roof surfaces retain their unapproved status.');if(state.settings.angularFormat==='dms'&&state.dimStyles.some(style=>(style.angularPrecision??style.precision)>4)&&!warnings.some(warning=>warning.includes('four decimal places')))warnings.push('Native DXF DMS dimension precision is limited to four decimal places of seconds; original labels retain the selected precision as explicit text.');if(state.layers.some(layer=>layer.modelVisible===false))warnings.push('DXF preserves global layer visibility; independent Model-tab visibility is retained in Linecraft and PDF.');if(state.layouts.some(layout=>layout.viewports.some(view=>view.plotBorder)&&layout.viewports.some(view=>!view.plotBorder)))warnings.push('DXF maps mixed viewport-border plotting choices to one layout border flag; Linecraft and PDF retain each viewport choice.');return warnings;},
    get canUndo() {
      if(state.command==='SPLINE')return state.commandPoints.length>0;
      if(state.command==='PEDIT')return editingSteps.length>0;
      if(['LINE','PLINE','3DPOLY'].includes(state.command))return transactionIds.length>0;
      if(state.command==='COPY'&&state.commandPhase==='target')return copyBatches.length>0;
      if(DIM_CHAIN_COMMANDS.has(state.command))return (state.commandData.chainSteps?.length??0)>0;
      if(REPEATED_EDITS.has(state.command)&&state.commandPhase!=='selection')return editingSteps.length>0;
      return !state.command&&undoStack.length>0;
    },
    get canRedo() { return !state.command && redoStack.length > 0; },
  };
  const publicationFields=[...Object.keys(document),'selectionIds','lastPoint','revision','message'];
  const publicationReady=(handover=false)=>{
    const alias=Object.getOwnPropertyDescriptor(editor,'state');
    if(!alias||!alias.enumerable||!Object.hasOwn(alias,'value')||alias.value!==exposedState||handover&&!alias.writable||!Object.isExtensible(state))return false;
    for(const key of publicationFields){const d=Object.getOwnPropertyDescriptor(state,key);if(!d||!d.enumerable||!Object.hasOwn(d,'value')||!d.writable)return false;}
    const revision=Object.getOwnPropertyDescriptor(state,'revision').value;
    return Number.isSafeInteger(revision)&&revision>=0&&Number.isSafeInteger(revision+1);
  };
  const privateAnchors=()=>[state,exposedState,custodyAuthority,modelView,undoStack,redoStack,allocatedIds,allocatedLayoutIds,allocatedSheetSetIds,allocatedViewportIds,objectOrder,nextObjectOrder,entityScopes,nextId,clipboard,transactionBefore,transactionIds,transformSources,extrusionSurfacePlans,copyBatches,editingSteps,pendingCut];
  // Every allocation and fallible derivation is completed before publication.
  const stagePublication=(native,nextUndo,nextRedo,message)=>{
    const data=restorableNativeDocument(native),nextModel={viewport:clone(data.viewport),workspace:data.workspace,camera3d:clone(data.camera3d)};
    const active=data.layouts.find(layout=>layout.id===data.activeLayoutId)?.viewports.find(view=>view.id===data.activeViewportId);
    if(active){data.workspace=active.workspace;data.camera3d=clone(active.camera3d);}else if(data.activeSpace==='paper')data.workspace='2d';
    const ids=new Set(allocatedIds),layouts=new Set(allocatedLayoutIds),sets=new Set(allocatedSheetSetIds),viewports=new Set(allocatedViewportIds),order=new Map(objectOrder);let nextOrder=nextObjectOrder;
    data.entities.forEach(entity=>ids.add(entity.id));data.layouts.forEach(layout=>{layouts.add(layout.id);layout.viewports.forEach(view=>viewports.add(view.id));});
    data.sheetSets.forEach(set=>{sets.add(set.id);set.entries.forEach(entry=>layouts.add(entry.layoutId));});
    const objects=[...data.entities,...data.layouts.flatMap(layout=>layout.viewports.map(view=>viewportAsObject(view,layout.id,{entityIds:ids,settings:data.settings})))];
    for(const object of objects)if(!order.has(object.id))order.set(object.id,nextOrder++);
    const nextCustody=native.format==='Linecraft/3'?{native:clone(native),text:JSON.stringify(native,null,2)}:null;
    const fields={...data,selectionIds:[],lastPoint:{x:0,y:0},revision:state.revision+1,message};
    const handover=!!(custodyAuthority||nextCustody),root=handover?Object.assign(copyCustodyData(state,true),fields):null;
    const exposure=root?(nextCustody?custodyFacade(root):root):null;
    return {fields,root,exposure,custody:nextCustody,handover,modelView:nextModel,ids,layouts,sets,viewports,order,nextOrder,scopes:new Map(),undo:nextUndo,redo:nextRedo,epoch:{},response:{ok:true,message,changed:true}};
  };
  const publishDocument=plan=>{
    if(plan.handover){state=plan.root;exposedState=plan.exposure;editor.state=exposedState;}else Object.assign(state,plan.fields);
    custodyAuthority=plan.custody;modelView=plan.modelView;
    allocatedIds=plan.ids;allocatedLayoutIds=plan.layouts;allocatedSheetSetIds=plan.sets;allocatedViewportIds=plan.viewports;
    objectOrder=plan.order;nextObjectOrder=plan.nextOrder;entityScopes=plan.scopes;undoStack=plan.undo;redoStack=plan.redo;mutationEpoch=plan.epoch;stagedReplacement=null;
    editorLayoutReservations.set(editor,allocatedLayoutIds);editorSheetSetReservations.set(editor,allocatedSheetSetIds);
    return plan.response;
  };
  const restoreReplacementEntry=direction=>{
    const epoch=mutationEpoch,generation=documentGeneration.value,anchors=privateAnchors();
    const stable=()=>epoch===mutationEpoch&&generation===documentGeneration.value&&privateAnchors().every((value,i)=>value===anchors[i]);
    try{
      if(!publicationReady())return custodyRefusal('DXF_CUSTODY_INVALID');
      copyCustodyData(state,true);
      if(!stable())return custodyRefusal('DXF_CUSTODY_INVALID');
      const entry=(direction==='undo'?undoStack:redoStack).at(-1),native=copyCustodyData(entry[direction==='undo'?'before':'after']);
      const nextUndo=direction==='undo'?undoStack.slice(0,-1):[...undoStack,entry],nextRedo=direction==='undo'?[...redoStack,entry]:redoStack.slice(0,-1);
      const plan=stagePublication(native,nextUndo,nextRedo,direction==='undo'?'Undo completed.':'Redo completed.');
      if(!publicationReady(plan.handover)||!stable())return custodyRefusal('DXF_CUSTODY_INVALID');
      return publishDocument(plan);
    }catch{return custodyRefusal('DXF_CUSTODY_INVALID');}
  };
  // Root descriptor routing can itself invoke a proxy callback. Capture its boundary
  // before inspecting the candidate; this is a bounded reflective observation.
  const captureImportBoundary=()=>{
    if(ordinaryOperationDepth>1||preparing||committing||replacementsInProgress>1||transactionBefore!==null||pendingCut!==null||transactionIds.length||transformSources.length||extrusionSurfacePlans.length||copyBatches.length||editingSteps.length)return {refusal:'DXF_CUSTODY_BUSY'};
    try{
      if(!publicationReady(true))return {refusal:'DXF_CUSTODY_INVALID'};
      for(const key of ['command','commandPhase']){const d=Object.getOwnPropertyDescriptor(state,key);if(!d||!d.enumerable||!Object.hasOwn(d,'value'))return {refusal:'DXF_CUSTODY_INVALID'};if(d.value!==null)return {refusal:'DXF_CUSTODY_BUSY'};}
      const generation=documentGeneration.value,anchors=privateAnchors();
      try{return {generation,anchors,guard:captureDocumentGuard([editor,state,undoStack,redoStack,modelView])};}
      catch{return {generation,anchors,invalid:true};}
    }catch{return {invalid:true};}
  };
  // Existing-editor import stages complete custody history; reservation remains separate.
  const importCustodyDocument=(input,boundary)=>{
    if(boundary?.refusal)return custodyRefusal(boundary.refusal);
    if(boundary?.invalid)return custodyRefusal('DXF_CUSTODY_INVALID');
    const generation=boundary?boundary.generation:documentGeneration.value,anchors=boundary?boundary.anchors:privateAnchors();
    const stable=()=>generation===documentGeneration.value&&privateAnchors().every((value,i)=>value===anchors[i]);
    try{
      if(boundary&&(!stable()||!matchesDocumentGuard(boundary.guard)||!stable()))return staleDocumentReservation();
      if(ordinaryOperationDepth>1||preparing||committing||replacementsInProgress>1||transactionBefore!==null||pendingCut!==null||transactionIds.length||transformSources.length||extrusionSurfacePlans.length||copyBatches.length||editingSteps.length)return custodyRefusal('DXF_CUSTODY_BUSY');
      if(!publicationReady(true))return custodyRefusal('DXF_CUSTODY_INVALID');
      for(const key of ['command','commandPhase']){
        const d=Object.getOwnPropertyDescriptor(state,key);
        if(!d||!d.enumerable||!Object.hasOwn(d,'value'))return custodyRefusal('DXF_CUSTODY_INVALID');
        if(d.value!==null)return custodyRefusal('DXF_CUSTODY_BUSY');
      }
      const guard=boundary?boundary.guard:captureDocumentGuard([editor,state,undoStack,redoStack,modelView]);
      if(!stable())return staleDocumentReservation();
      const current=copyCustodyData(state,true),view=copyCustodyData(current.activeLayoutId?modelView:{viewport:current.viewport,workspace:current.workspace,camera3d:current.camera3d},true);
      for(const entity of current.entities)if(entityScopes.has(entity.id)){const layoutId=entityScopes.get(entity.id);if(layoutId)entity.layoutId=layoutId;else delete entity.layoutId;}
      const beforeNative=custodyAuthority?clone(custodyAuthority.native):documentEnvelope(documentSnapshot(current),view,current);
      const history=copyCustodyData([undoStack,redoStack],true);
      const copied=copyCustodyData(input);let candidate,text;
      if(copied?.format==='Linecraft/3'||copied&&Object.hasOwn(copied,'dxfCustody')){
        try{({native:candidate,text}=validateDXFNativeEnvelope(copied,{maxNativeBytes:custodyLimits.maxNativeBytes}));if(sameNativeData(candidate,copied)){candidate=copied;text=JSON.stringify(candidate,null,2);}}
        catch(error){if(!stable()||!matchesDocumentGuard(guard))return staleDocumentReservation();return custodyRefusal(error.code==='DXF_CUSTODY_NATIVE_LIMIT'?'DXF_CUSTODY_NATIVE_LIMIT':'DXF_CUSTODY_INVALID');}
      }else{
        if(!copied||typeof copied!=='object'||Array.isArray(copied)||Object.keys(copied).some(key=>!custodyNativeFields.has(key)))return custodyRefusal('DXF_CUSTODY_INVALID');
        const normalized=normalizeDocument(copied);candidate=documentEnvelope(documentSnapshot(normalized),{viewport:normalized.viewport,workspace:normalized.workspace,camera3d:normalized.camera3d},normalized);text=JSON.stringify(candidate,null,2);
      }
      if(!stable()||!matchesDocumentGuard(guard)||!stable())return staleDocumentReservation();
      if(new TextEncoder().encode(text).length>custodyLimits.maxNativeBytes)return custodyRefusal('DXF_CUSTODY_NATIVE_LIMIT');
      if(history[0].length+history[1].length+1>custodyLimits.maxHistoryEntries)return custodyRefusal('DXF_CUSTODY_HISTORY_LIMIT');
      let bytes=2*(JSON.stringify(beforeNative).length+JSON.stringify(candidate).length);
      for(const entries of history)for(const entry of entries){bytes+=2*(JSON.stringify(entry.before).length+JSON.stringify(entry.after).length);if(bytes>custodyLimits.maxHistoryBytes)return custodyRefusal('DXF_CUSTODY_HISTORY_LIMIT');}
      if(bytes>custodyLimits.maxHistoryBytes)return custodyRefusal('DXF_CUSTODY_HISTORY_LIMIT');
      restorableNativeDocument(beforeNative);
      const entry={before:clone(beforeNative),after:clone(candidate),bytes:2*(JSON.stringify(beforeNative).length+JSON.stringify(candidate).length),documentReplacement:true};
      const plan=stagePublication(candidate,[...undoStack,entry],[],`Loaded ${candidate.entities.length} objects.`);
      if(!publicationReady(true))return custodyRefusal('DXF_CUSTODY_INVALID');
      if(!stable()||!matchesDocumentGuard(guard)||!stable())return staleDocumentReservation();
      return publishDocument(plan);
    }catch{return custodyRefusal('DXF_CUSTODY_INVALID');}
  };
  let preparing=false,committing=false,preparationTicket=null,preparationKind=null;
  const prepareReplacement=(native,commitAuthority=false)=>{
      if(committing||commitAuthority&&ordinaryOperationDepth||preparing||preparationTicket||replacementsInProgress||transactionBefore!==null||pendingCut!==null||transactionIds.length||transformSources.length||extrusionSurfacePlans.length||copyBatches.length||editingSteps.length)return custodyRefusal('DXF_CUSTODY_BUSY');
      if(documentGeneration.value>=Number.MAX_SAFE_INTEGER)return exhaustedDocumentGeneration();
      preparing=true;const startingEpoch=mutationEpoch,startingGeneration=documentGeneration.value,startingAnchors=privateAnchors();
      const stable=()=>startingEpoch===mutationEpoch&&startingGeneration===documentGeneration.value&&privateAnchors().every((value,i)=>value===startingAnchors[i]);
      let initialGuard;
      try{
        const alias=Object.getOwnPropertyDescriptor(editor,'state');
        if(!alias||!alias.enumerable||!Object.hasOwn(alias,'value')||alias.value!==exposedState)return custodyRefusal('DXF_CUSTODY_INVALID');
        // Read command descriptors without invoking getters, before candidate inspection.
        for(const key of ['command','commandPhase']){
          const d=Object.getOwnPropertyDescriptor(state,key);
          if(!d||!d.enumerable||!Object.hasOwn(d,'value'))return custodyRefusal('DXF_CUSTODY_INVALID');
          if(d.value!==null)return custodyRefusal('DXF_CUSTODY_BUSY');
        }
        if(commitAuthority&&!publicationReady(!!custodyAuthority))return custodyRefusal('DXF_CUSTODY_INVALID');
        if(commitAuthority){initialGuard=captureDocumentGuard([editor,state,undoStack,redoStack,modelView]);if(!stable()||!matchesDocumentGuard(initialGuard)||!stable())return custodyRefusal('DXF_CUSTODY_INVALID');}
        const input=copyCustodyData(typeof native==='string'?JSON.parse(native):native);
        if(commitAuthority&&(!stable()||!matchesDocumentGuard(initialGuard)||!stable()))return custodyRefusal('DXF_CUSTODY_INVALID');
        if(!input||typeof input!=='object'||Array.isArray(input))return custodyRefusal('DXF_CUSTODY_INVALID');
        let candidate,text;
        if(Object.hasOwn(input,'format')&&input.format==='Linecraft/3'){
          // Both routes validate complete native custody; only reserve stages publication.
          try{({native:candidate,text}=validateDXFNativeEnvelope(input,{maxNativeBytes:custodyLimits.maxNativeBytes}));if(commitAuthority&&sameNativeData(candidate,input)){candidate=input;text=JSON.stringify(candidate,null,2);}}
          catch(error){const code=Object.getOwnPropertyDescriptor(error,'code');return custodyRefusal(code&&Object.hasOwn(code,'value')&&code.value==='DXF_CUSTODY_NATIVE_LIMIT'?'DXF_CUSTODY_NATIVE_LIMIT':'DXF_CUSTODY_INVALID');}
        }else{
          if(Object.keys(input).some(key=>!custodyNativeFields.has(key)))return custodyRefusal('DXF_CUSTODY_INVALID');
          const normalized=normalizeDocument(input);
          candidate=documentEnvelope(documentSnapshot(normalized),{viewport:normalized.viewport,workspace:normalized.workspace,camera3d:normalized.camera3d},normalized);text=JSON.stringify(candidate,null,2);
        }
        if(new TextEncoder().encode(text).length>custodyLimits.maxNativeBytes)return custodyRefusal('DXF_CUSTODY_NATIVE_LIMIT');
        const current=copyCustodyData(state,true),view=copyCustodyData(current.activeLayoutId?modelView:{viewport:current.viewport,workspace:current.workspace,camera3d:current.camera3d},true);
        for(const entity of current.entities)if(entityScopes.has(entity.id)){const layoutId=entityScopes.get(entity.id);if(layoutId)entity.layoutId=layoutId;else delete entity.layoutId;}
        const history=copyCustodyData([undoStack,redoStack],true);
        if(history[0].length+history[1].length+1>custodyLimits.maxHistoryEntries)return custodyRefusal('DXF_CUSTODY_HISTORY_LIMIT');
        if(commitAuthority&&(!stable()||!matchesDocumentGuard(initialGuard)||!stable()))return custodyRefusal('DXF_CUSTODY_INVALID');
        const beforeNative=custodyAuthority?clone(custodyAuthority.native):documentEnvelope(documentSnapshot(current),view,current);
        let bytes=2*(JSON.stringify(beforeNative).length+JSON.stringify(candidate).length);
        for(const entries of history)for(const entry of entries){bytes+=2*(JSON.stringify(entry.before).length+JSON.stringify(entry.after).length);if(bytes>custodyLimits.maxHistoryBytes)return custodyRefusal('DXF_CUSTODY_HISTORY_LIMIT');}
        if(bytes>custodyLimits.maxHistoryBytes)return custodyRefusal('DXF_CUSTODY_HISTORY_LIMIT');
        if(commitAuthority){
          restorableNativeDocument(beforeNative);
          const entry={before:clone(beforeNative),after:clone(candidate),bytes:2*(JSON.stringify(beforeNative).length+JSON.stringify(candidate).length),documentReplacement:true};
          const plan=stagePublication(candidate,[...undoStack,entry],[],'Prepared document replacement committed.');
          if(!stable()||!matchesDocumentGuard(initialGuard)||!publicationReady(plan.handover)||!stable())return custodyRefusal('DXF_CUSTODY_INVALID');
          stagedReplacement={plan,guard:initialGuard,anchors:startingAnchors,epoch:startingEpoch,generation:startingGeneration};
        }
        preparationKind=commitAuthority?'commit':'release';preparationTicket=Object.freeze({});return {ok:true,changed:false,reservation:preparationTicket,text};
      }catch{return custodyRefusal('DXF_CUSTODY_INVALID');}
      finally{preparing=false;}
  };
  editorDocumentPreparations.set(editor,{
    prepare:native=>prepareReplacement(native),
    reserve:native=>prepareReplacement(native,true),
    commit(reservation){
      if(!preparationTicket||reservation!==preparationTicket||preparationKind!=='commit')return custodyRefusal('DXF_CUSTODY_INVALID');
      const saved=stagedReplacement;preparationTicket=null;preparationKind=null;stagedReplacement=null;
      const stable=()=>saved&&saved.epoch===mutationEpoch&&saved.generation===documentGeneration.value&&privateAnchors().every((value,i)=>value===saved.anchors[i]);
      try{
        if(ordinaryOperationDepth||preparing||committing||replacementsInProgress||!stable())return staleDocumentReservation();
        committing=true;
        if(!matchesDocumentGuard(saved.guard)||!publicationReady(saved.plan.handover)||!stable())return staleDocumentReservation();
        return replaceDocument(()=>publishDocument(saved.plan));
      }catch{return staleDocumentReservation();}
      finally{committing=false;}
    },
    release(reservation){
      if(!preparationTicket||reservation!==preparationTicket)return custodyRefusal('DXF_CUSTODY_INVALID');
      preparationTicket=null;preparationKind=null;stagedReplacement=null;return {ok:true,changed:false};
    }
  });
  const custodyUnsafeMethods=new Set(["setTrimProjectionView","trimPick","trimFence","applyRevision","applyArchitecture","addRoomSection","detachArchitectureSelection","execute","submitPoint","setStretchWindow","submitObject","submitText","updateDrawingSettings","updateDraftingSettings","updateTextStyle","updateDimensionStyle","setTextProperties","setDimensionProperties","setLeaderProperties","setImageProperties","updateRasterSettings","updateImageResource","setAdvancedProperties","getDXFImageAssets","setClipboard","copySelection","cutSelection","finishClipboardCut","deleteSelected","moveGrip","setCircleRadius","setSelectionProperties","addLayer","updateLayer","renameLayer","deleteLayer","setCurrentLayer","createSheetSet","updateSheetSet","deleteSheetSet","addLayout","updateLayout","deleteLayout","addViewport","updateViewport","deleteViewport","freezeViewportLayer","submitFace","setUCS","setUCSFromFace","moveMeshVertices","exportDXF"]);
  const custodyReadMethods=new Set(["getTrimState","getScriptingLayerCapabilities","getScriptingLayoutCapabilities","getScriptingViewportCapabilities","getScriptingSheetSetCapabilities","getScriptingAnnotationStyleCapabilities","getArchitectureOwner","getArchitectureReport","getClipboard","getActiveEntities","getActiveObjects","getPaperObjects","getSelectionObjects","getModelEntities","getPaperEntities","getActiveViewport","getDrawingSettings","listSheetSets","inspectSheetSet","resolveSheetSet","getConstructionPlane","getModelView","serialize","getExportWarnings"]);
  const retainedCustody=()=>[...undoStack,...redoStack].some(entry=>entry.documentReplacement&&(entry.before.format==='Linecraft/3'||entry.after.format==='Linecraft/3'));
  // Guard original entries before exposure, including retained method references.
  for(const name of Reflect.ownKeys(editor)){
    const descriptor=Object.getOwnPropertyDescriptor(editor,name);
    if(typeof descriptor.value==='function'){
      const original=descriptor.value;
      const wrapped={[name](...args){
        if(custodyAuthority&&(custodyUnsafeMethods.has(name)||state.activeViewportId&&['setWorkspace','set3DView','fitView'].includes(name))||!custodyAuthority&&(name==='updateDraftingSettings'||name==='updateViewport'&&state.command)&&retainedCustody()){
          if(name==='exportDXF'||name==='getDXFImageAssets'){const error=new Error(custodyReadOnly().message);error.name='DXFCustodyError';error.code='DXF_CUSTODY_READ_ONLY';throw error;}
          return custodyReadOnly();
        }
        if(custodyAuthority&&['previewCommand','previewScalar','previewObject'].includes(name))return [];
        ordinaryOperationDepth++;if(documentMutationMethods.has(name))invalidateReplacement();
        try{const response=original.apply(this,args);return custodyAuthority&&custodyReadMethods.has(name)?detached(response):response;}finally{ordinaryOperationDepth--;}
      }}[name];
      Object.defineProperties(wrapped,{name:Object.getOwnPropertyDescriptor(original,'name'),length:Object.getOwnPropertyDescriptor(original,'length')});
      Object.defineProperty(editor,name,{...descriptor,value:wrapped});
    }else if(descriptor.get){
      const original=descriptor.get;
      const wrapped={[name](){ordinaryOperationDepth++;try{return original.call(this);}finally{ordinaryOperationDepth--;}}}[name];
      Object.defineProperties(wrapped,{name:Object.getOwnPropertyDescriptor(original,'name'),length:Object.getOwnPropertyDescriptor(original,'length')});
      Object.defineProperty(editor,name,{...descriptor,get:wrapped});
    }
  }
  editorDocumentGenerations.set(editor,documentGeneration);
  editorLayoutReservations.set(editor,allocatedLayoutIds);
  editorSheetSetReservations.set(editor,allocatedSheetSetIds);
  return editor;
}
