/* Linecraft DXF serializer. Original implementation; no external dependencies. */
import {dxfUnitFormat} from './units.mjs';
import {modelUnitMillimeters} from './paper-space.mjs';
import {presetUCS,spatialCurveOCS,polylineInObjectPlane} from './drawing-plane.mjs';
import {escapeDXFText,escapeDXFMText,assertExportableSingleLineText} from './dxf-text.mjs';
import {formatDimension,annotationPrimitives,bounds3D,dxfImageFileName,horizontalPolylineElevation,textWidth,DEFAULT_TEXT_STYLE,DEFAULT_DIM_STYLE,DXF_LINEWEIGHTS_HUNDREDTHS,DXF_STOCK_LINETYPE_PATTERNS} from './core.mjs';

const finite = value => typeof value === 'number' && Number.isFinite(value);
const SPATIAL_CURVES=new Set(['CIRCLE3D','ARC3D']);
const DXF_LINETYPE_SCALE_TYPES=new Set(['LINE','PLINE','CIRCLE','ARC']);
const positiveAngle = angle => {const value=angle%360;return value<0?value+360:value;};
function midpoint(a, b) {
  if (a === b) return a;
  return Math.sign(a) === Math.sign(b) ? a + (b - a) / 2 : a / 2 + b / 2;
}
function angleBasis(degrees) {
  if (!finite(degrees)) throw new Error('Angle must be finite.');
  const normalized = degrees % 360;
  const radians = normalized * Math.PI / 180;
  return normalized === 0 ? [1, 0] : normalized === 90 || normalized === -270 ? [0, 1] : normalized === 180 || normalized === -180 ? [-1, 0] : normalized === 270 || normalized === -90 ? [0, -1] : [Math.cos(radians), Math.sin(radians)];
}
const sameScriptData=(a,b)=>{
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  if(Array.isArray(a))return a.length===b.length&&a.every((value,index)=>sameScriptData(value,b[index]));
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&sameScriptData(a[key],b[key]));
};

/** Original DXF serializer using the published R2013 database record schema. */
export function writeDXF(document) {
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
