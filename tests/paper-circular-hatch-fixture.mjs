// Synthetic paper ownership cases composed from the literal circular-edge fixture.
import {circularHatchDXF,circleBoundary} from './hatch-circle-reference-fixture.mjs';
export const record=(type,...groups)=>[0,type,...groups.flat()];
export function hatchRecord({id='C1',claims=[],...options}={}){
 const rows=circularHatchDXF(options).trimEnd().split(/\r?\n/);
 const groups=[];let hatch=false;
 for(let i=0;i<rows.length;i+=2){
  const code=Number(rows[i]),value=rows[i+1];
  if(code===0){if(hatch)break;hatch=value==='HATCH';continue;}
  if(hatch&&code!==5)groups.push(code,value);
 }
 return record('HATCH',[5,id],claims,groups);
}
export const layoutRecord=(name,owner,order,units=1)=>record('LAYOUT',
 [100,'AcDbPlotSettings'],[44,350],[45,297],[72,units],
 [100,'AcDbLayout'],[1,name],[71,order],[330,owner]);
export const paperBlock=(name,owner,contents,{endOwner=owner,complete=true}={})=>[
 ...record('BLOCK',[2,name],[330,owner],[10,0],[20,0],[30,0]),...contents,
 ...(complete?record('ENDBLK',[330,endOwner]):[]),
];
export const paperInsert=(name,claims=[330,'31',67,1,410,'MM Sheet'])=>record('INSERT',claims,
 [2,name],[10,20],[20,30],[30,0],[41,1],[42,1],[43,1]);
export function paperHatchDrawing({entities,blocks=[],extraTables=[],layouts}={}){
 const inch=hatchRecord({id:'C2',claims:[330,'30'],boundary:circleBoundary({x:2,y:3,radius:.5}),seeds:[[2,3]]});
 const mm=hatchRecord({id:'C3',claims:[330,'31',67,1,410,'MM Sheet'],boundary:circleBoundary({x:120,y:95,radius:8})});
 const paperLine=record('LINE',[5,'E2'],[330,'31'],[67,1],[410,'MM Sheet'],[10,20],[20,25],[11,40],[21,25]);
 const ruler=record('LINE',[5,'E1'],[10,-20],[20,15],[11,80],[21,15]);
 const model=hatchRecord({id:'C0'});
 return [0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1018',9,'$TILEMODE',70,0,
  9,'$CTAB',1,'MM Sheet',9,'$INSUNITS',70,4,0,'ENDSEC',
  0,'SECTION',2,'TABLES',...record('BLOCK_RECORD',[5,'30'],[2,'*Paper_Space0']),
  ...record('BLOCK_RECORD',[5,'31'],[2,'*Paper_Space']),...extraTables,0,'ENDSEC',
  0,'SECTION',2,'BLOCKS',...blocks,0,'ENDSEC',
  0,'SECTION',2,'ENTITIES',...ruler,...model,...(entities??[...inch,...mm,...paperLine]),0,'ENDSEC',
  0,'SECTION',2,'OBJECTS',...(layouts??[
   ...layoutRecord('Inch Sheet','30',1,0),...layoutRecord('MM Sheet','31',2,1),
  ]),0,'ENDSEC',0,'EOF',''].join('\n');
}
