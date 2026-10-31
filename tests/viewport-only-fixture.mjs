// Hand-authored AC1018 group pairs, independent of Linecraft's DXF writer.
// Model units and paper coordinates are millimeters. No client-derived content.
const record=(type,groups)=>[0,type,...groups.flat()];
const entity=(handle,owner,layout)=>[[5,handle],[330,owner],[100,'AcDbEntity'],[8,'0'],[67,layout?1:0],...(layout?[[410,layout]]:[])];
export const PAPER_SENTINEL=record('LINE',[...entity('61','12','Sheet A'),[100,'AcDbLine'],[10,10],[20,20],[30,0],[11,20],[21,20],[31,0]]).join('\n')+'\n';
const A={name:'Sheet A',owner:'12',layout:'32',block:'*Paper_Space',blockStart:'42',blockEnd:'43',vp:'51',overall:'53',width:420,height:297,cx:150,cy:110,w:200,h:100,dx:25,dy:-15,tx:100,ty:200,vh:400};
const B={name:'Sheet B',owner:'13',layout:'33',block:'*Paper_Space0',blockStart:'44',blockEnd:'45',vp:'52',overall:'54',width:297,height:210,cx:90,cy:80,w:120,h:60,dx:-10,dy:30,tx:-200,ty:50,vh:600};
const blockRecord=(sheet)=>record('BLOCK_RECORD',[[5,sheet.owner],[330,'10'],[100,'AcDbSymbolTableRecord'],[100,'AcDbBlockTableRecord'],[2,sheet.block],[340,sheet.layout]]);
const block=(sheet,content=[])=>[...record('BLOCK',[...entity(sheet.blockStart,sheet.owner,sheet.name==='Model'?null:sheet.name),[100,'AcDbBlockBegin'],[2,sheet.block],[70,0],[10,0],[20,0],[30,0],[3,sheet.block],[1,'']]),...content,...record('ENDBLK',[...entity(sheet.blockEnd,sheet.owner,sheet.name==='Model'?null:sheet.name),[100,'AcDbBlockEnd']])];
function viewport(sheet,{overall=false,ownership='both',badDirection=false,badFrame=false}={}){
 const base=entity(overall?sheet.overall:sheet.vp,sheet.owner,sheet.name).filter(([code])=>!(ownership==='owner-only'&&code===410)&&!(ownership==='name-only'&&code===330));
 if(ownership==='unrelated')for(const pair of base){if(pair[0]===330)pair[1]='99';if(pair[0]===410)pair[1]='Unrelated';}
 return record('VIEWPORT',[...base,[100,'AcDbViewport'],[10,overall?sheet.width/2:sheet.cx],[20,overall?sheet.height/2:sheet.cy],[30,0],[40,badFrame?0:overall?sheet.width:sheet.w],[41,overall?sheet.height:sheet.h],[68,overall?1:2],[69,overall?1:2],[12,overall?0:sheet.dx],[22,overall?0:sheet.dy],[16,0],[26,0],[36,badDirection?0:1],[17,overall?0:sheet.tx],[27,overall?0:sheet.ty],[37,0],[45,overall?sheet.height:sheet.vh],[51,0],[90,overall?32768:49152]]);
}
function layout(sheet,order){
 return record('LAYOUT',[[5,sheet.layout],[330,'2'],[100,'AcDbPlotSettings'],[1,''],[2,''],[4,''],[40,0],[41,0],[42,0],[43,0],[44,sheet.width],[45,sheet.height],[46,0],[47,0],[72,1],[100,'AcDbLayout'],[1,sheet.name],[70,1],[71,order],[10,0],[20,0],[11,sheet.width],[21,sheet.height],[12,0],[22,0],[32,0],[14,0],[24,0],[34,0],[15,sheet.width],[25,sheet.height],[35,0],[146,0],[13,0],[23,0],[33,0],[16,1],[26,0],[36,0],[17,0],[27,1],[37,0],[76,0],[330,sheet.owner]]);
}
export function viewportOnlyDXF({sentinel=false,secondLayout=false,model=true,overall=true,navigationOnly=false,noPaperRecords=false,ownership='both',badDirection=false,badFrame=false}={}){
 const sheets=secondLayout?[A,B]:[A];
 const paper=sheet=>noPaperRecords?[]:[...(overall?viewport(sheet,{overall:true,ownership}):[]),...(!navigationOnly?viewport(sheet,{ownership,badDirection,badFrame}):[])];
 const modelBlock={name:'Model',owner:'11',layout:'31',block:'*Model_Space',blockStart:'40',blockEnd:'41',width:420,height:297};
 const content=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1018',9,'$INSUNITS',70,4,9,'$TILEMODE',70,0,9,'$CTAB',1,'Sheet A',0,'ENDSEC',
  0,'SECTION',2,'TABLES',...record('TABLE',[[2,'BLOCK_RECORD'],[5,'10'],[330,'0'],[100,'AcDbSymbolTable'],[70,sheets.length+1]]),...blockRecord(modelBlock),...sheets.flatMap(blockRecord),...record('ENDTAB',[]),
  ...record('TABLE',[[2,'LAYER'],[5,'20'],[330,'0'],[100,'AcDbSymbolTable'],[70,1]]),...record('LAYER',[[5,'21'],[330,'20'],[100,'AcDbSymbolTableRecord'],[100,'AcDbLayerTableRecord'],[2,'0'],[70,0],[62,7],[6,'CONTINUOUS']]),...record('ENDTAB',[]),0,'ENDSEC',
  0,'SECTION',2,'BLOCKS',...block(modelBlock),...block(A),...(secondLayout?block(B,paper(B)):[]),0,'ENDSEC',
  0,'SECTION',2,'ENTITIES',...(model?record('LINE',[...entity('60','11',null),[100,'AcDbLine'],[10,-20],[20,15],[30,0],[11,80],[21,15],[31,0]]):[]),...paper(A),...(sentinel?PAPER_SENTINEL.trimEnd().split('\n'):[]),0,'ENDSEC',
  0,'SECTION',2,'OBJECTS',...record('DICTIONARY',[[5,'1'],[330,'0'],[100,'AcDbDictionary'],[281,1],[3,'ACAD_LAYOUT'],[350,'2']]),
  ...record('DICTIONARY',[[5,'2'],[330,'1'],[100,'AcDbDictionary'],[281,1],[3,'Model'],[350,'31'],...sheets.flatMap(sheet=>[[3,sheet.name],[350,sheet.layout]])]),
  ...layout(modelBlock,0),...layout(A,secondLayout?2:1),...(secondLayout?layout(B,1):[]),0,'ENDSEC',0,'EOF'];
 return content.join('\n')+'\n';
}
