/* Linecraft layer and DXF linetype validation. Original implementation; no external dependencies. */
import {aciColor} from './dxf-source.mjs';
import {LINETYPES} from './paper-space.mjs';
import {finite,validLayerName} from './core-primitives.mjs';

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
export function normalizeDXFLinetypes(input=[]){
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
export function resolveDXFLinetypeReference(name,display,definitions){
  validateDXFLinetypeReference(name,display);
  const definition=definitions.get(name.trim().toUpperCase());
  if(!definition)throw Error('DXF linetype reference has no definition.');
  return definition.name;
}
export function normalizeLayer(layer) {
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
