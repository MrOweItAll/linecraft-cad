// Independently authored reduced ASCII AC1018 fixtures. Not AutoCAD acceptance.
// Autodesk AutoCAD 2005 DXF Reference: HATCH pp.81,83-85; angle units p.7.
// No production exporter or geometry helper constructs these group pairs.
const record=(type,...pairs)=>[0,type,...pairs.flat()];
export const circleBoundary=(options={})=>{
  const {x=12.5,y=-7.25,radius=5,start=0,end=360,ccw=1,edges=1}=options;
  return [92,1,93,edges,72,2,10,x,20,y,40,radius,50,start,51,end,73,ccw,97,0];
};
export const rectangleBoundary=()=>[92,3,72,0,73,1,93,4,10,2,20,3,10,22,20,3,10,22,20,15,10,2,20,15,97,0];
export function circularHatchDXF(options={}){
  const {boundary=circleBoundary(),loops=1,solid=1,normal=[0,0,1],elevation=0,block=null,nestedScales=null,blockPosition=[100,50,0],blockAngle=0,associative=0,sourceBoundary=false,tail=[],seeds=[],suffix=[]}=options;
  const hatch=record('HATCH',[5,'A1'],[100,'AcDbEntity'],[8,'0'],[100,'AcDbHatch'],[10,0],[20,0],[30,elevation],[210,normal[0]],[220,normal[1]],[230,normal[2]],[2,solid?'SOLID':'PATTERN_CONTROL'],[70,solid],[71,associative],[91,loops],boundary,[75,0],[76,1],tail,[98,seeds.length],seeds.flatMap(([x,y])=>[10,x,20,y]),suffix);
  const sentinel=record('LINE',[5,'A0'],[100,'AcDbEntity'],[8,'0'],[100,'AcDbLine'],[10,-20],[20,15],[30,0],[11,80],[21,15],[31,0]);
  const inner=nestedScales?record('INSERT',[5,'B4'],[100,'AcDbEntity'],[8,'0'],[100,'AcDbBlockReference'],[2,'InnerCircle'],[10,0],[20,0],[30,0],[41,nestedScales[0]],[42,nestedScales[1]],[43,1],[50,0]):hatch;
  const blocks=block?[...record('BLOCK',[5,'B0'],[100,'AcDbEntity'],[8,'0'],[100,'AcDbBlockBegin'],[2,'CircleFill'],[70,0],[10,0],[20,0],[30,0],[3,'CircleFill'],[1,'']),...inner,...record('ENDBLK',[5,'B1'],[100,'AcDbEntity'],[8,'0'],[100,'AcDbBlockEnd'])]:[];
  if(nestedScales)blocks.push(...record('BLOCK',[5,'B2'],[100,'AcDbEntity'],[8,'0'],[100,'AcDbBlockBegin'],[2,'InnerCircle'],[70,0],[10,0],[20,0],[30,0],[3,'InnerCircle'],[1,'']),...hatch,...record('ENDBLK',[5,'B3'],[100,'AcDbEntity'],[8,'0'],[100,'AcDbBlockEnd']));
  const entity=block?record('INSERT',[5,'A2'],[100,'AcDbEntity'],[8,'0'],[100,'AcDbBlockReference'],[2,'CircleFill'],[10,blockPosition[0]],[20,blockPosition[1]],[30,blockPosition[2]],[41,block[0]],[42,block[1]],[43,1],[50,blockAngle]):hatch;
  const sourceCircle=sourceBoundary?record('CIRCLE',[5,'A3'],[102,'{ACAD_REACTORS'],[330,'A1'],[102,'}'],[100,'AcDbEntity'],[8,'0'],[100,'AcDbCircle'],[10,12.5],[20,-7.25],[30,0],[40,5]):[];
  return [0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1018',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'TABLES',0,'ENDSEC',0,'SECTION',2,'BLOCKS',...blocks,0,'ENDSEC',0,'SECTION',2,'ENTITIES',...sentinel,...sourceCircle,...entity,0,'ENDSEC',0,'EOF'].join('\n')+'\n';
}
