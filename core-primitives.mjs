/* Linecraft pure primitives and shared constants. Original implementation; no external dependencies. */
export const NUMBER = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?';
export const EPS = 1e-10;
export const MAX_BLOCK_DEFINITIONS=64,MAX_BLOCK_MEMBERS=10000,MAX_TOTAL_BLOCK_MEMBERS=50000;
export const DXF_LINEWEIGHTS_HUNDREDTHS = Object.freeze([0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211]);
export const TYPES3D=new Set(['MESH','POLY3D','CIRCLE3D','ARC3D']),SPATIAL_CURVES=new Set(['CIRCLE3D','ARC3D']),DRAW3D=new Set(['BOX','CYLINDER','SPHERE','3DPOLY']);
export const DXF_LINETYPE_SCALE_TYPES=new Set(['LINE','PLINE','CIRCLE','ARC']);
export const MAX_MESH_VERTICES=100000,MAX_MESH_FACES=200000,MAX_EXTRUSION_VERTICES=4096;
export const TEXT_TYPES=new Set(['TEXT','MTEXT']);
export const MIN_SCALE = 1e-6, MAX_SCALE = 1e6;
export const DEFAULT_CAMERA3D={target:{x:0,y:0,z:0},orbitCenter:null,scale:10,yaw:45,pitch:35.264389682754654,roll:0,mode:'iso',renderMode:'shaded',projection:'orthographic',distance:200,fov:45,autoTarget:true};
export const DEFAULT_TEXT_STYLE={name:'Standard',fontFamily:'Arial',defaultHeight:2.5,defaultRotation:0,widthFactor:1};
export const DEFAULT_DIM_STYLE={name:'Standard',textStyle:'Standard',textHeight:2.5,arrowSize:2.5,gap:1,extensionOffset:1,extensionOvershoot:1.25,precision:2,scale:1,prefix:'',suffix:''};

export const clone = value => JSON.parse(JSON.stringify(value));
export const finite = value => typeof value === 'number' && Number.isFinite(value);
export const samePoint = (a, b) => a.x === b.x && a.y === b.y;
export const samePoint3=(a,b)=>a.x===b.x&&a.y===b.y&&(a.z??0)===(b.z??0);
export function positive(value,label){if(!finite(value)||value<=0)throw new Error(`${label} must be positive and finite.`);return value;}
export function midpoint(a, b) {
  if (a === b) return a;
  return Math.sign(a) === Math.sign(b) ? a + (b - a) / 2 : a / 2 + b / 2;
}
export function angleBasis(degrees) {
  if (!finite(degrees)) throw new Error('Angle must be finite.');
  const normalized = degrees % 360;
  const radians = normalized * Math.PI / 180;
  return normalized === 0 ? [1, 0] : normalized === 90 || normalized === -270 ? [0, 1] : normalized === 180 || normalized === -180 ? [-1, 0] : normalized === 270 || normalized === -90 ? [0, -1] : [Math.cos(radians), Math.sin(radians)];
}
export function readableAngle(angle){angle%=360;if(angle>180)angle-=360;if(angle<=-180)angle+=360;if(angle>90)angle-=180;if(angle<-90)angle+=180;return angle;}
export const positiveAngle = angle => {const value=angle%360;return value<0?value+360:value;};
export function scalar(text, label) {
  if (typeof text === 'number' && finite(text)) return text;
  if (typeof text !== 'string' || !new RegExp(`^${NUMBER}$`).test(text.trim()) || !finite(Number(text))) throw new Error(`${label} must be a finite number.`);
  return Number(text);
}
export function point(value) {
  if (!value || !finite(value.x) || !finite(value.y)) throw new Error('Enter finite X and Y coordinates.');
  if (value.z != null && value.z !== 0) throw new Error('Only the XY plane is supported; Z must be 0.');
  return { x: value.x, y: value.y };
}
export function point3(value){
  if(!value||!finite(value.x)||!finite(value.y)||value.z!==undefined&&!finite(value.z))throw new Error('Enter finite X,Y,Z coordinates.');
  return{x:value.x,y:value.y,z:value.z===undefined?0:value.z};
}
export function validLayerName(name) {
  return typeof name === 'string' && name.trim().length > 0 && name.length <= 255 && !/[<>/\\";:?*|,=\x00-\x1f]/.test(name);
}
export function dxfImageFileName(resource){return resource.sha256?`linecraft-image-${resource.sha256.toLowerCase()}.${resource.mimeType==='image/png'?'png':'jpg'}`:`linecraft-unresolved-${resource.id.replace(/[^a-z0-9_-]/gi,'_')}.${resource.mimeType==='image/png'?'png':'jpg'}`;}
export function horizontalPolylineElevation(points){
  const first=points[0]?.z;
  return finite(first)&&points.every(point=>point.z===first)?first:undefined;
}
