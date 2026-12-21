import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditor,COMMAND_ALIASES,commandAliasesFor,resolveCommandAlias} from '../core.mjs';

// The aliases the command reference showed before the shared table existed.
const referenceAliases={LINE:['L'],PLINE:['PL'],ARC:['A'],RECTANG:['REC'],CIRCLE:['C'],ELLIPSE:['EL'],SPLINE:['SPL'],HATCH:['H','BH'],DIMANGULAR:['DAN'],BLOCK:['B'],INSERT:['I'],ARRAYRECT:['AR'],FILLET:['F'],CHAMFER:['CHA'],STRETCH:['S'],PEDIT:['PE'],CYLINDER:['CYL'],EXTRUDE:['EXT'],'3DORBIT':['ORBIT'],LAYOUT:['LO'],LAYER:['LA'],PAN:['P'],MVIEW:['MV'],MSPACE:['MS'],PSPACE:['PS'],TEXT:['DT'],MTEXT:['T','MT'],LEADER:['LE'],TEXTEDIT:['ED'],DIMLINEAR:['DLI'],DIMALIGNED:['DAL'],DIMRADIUS:['DRA'],DIMDIAMETER:['DDI'],STYLE:['ST'],DIMSTYLE:['D'],UNITS:['UN'],DIST:['DI'],AREA:['AA'],MOVE:['M'],COPY:['CO','CP'],ROTATE:['RO'],SCALE:['SC'],MIRROR:['MI'],OFFSET:['O'],TRIM:['TR'],EXTEND:['EX'],BREAK:['BR'],JOIN:['J'],EXPLODE:['X'],ERASE:['E'],PLOT:['PRINT'],UNDO:['U'],ZOOM:['Z'],HELP:['?']};
// Spellings the core dispatcher accepted beyond the reference aliases.
const coreSynonyms={POLYLINE:'PLINE',RECTANGLE:'RECTANG',DTEXT:'TEXT','-MTEXT':'MTEXT',DDEDIT:'TEXTEDIT',DELETE:'ERASE',MREDO:'REDO'};

test('every earlier reference alias and core synonym resolves through the one table',()=>{
  for(const[command,aliases]of Object.entries(referenceAliases)){
    for(const alias of aliases)assert.equal(resolveCommandAlias(alias),command,alias);
    assert.deepEqual(commandAliasesFor(command).filter(alias=>aliases.includes(alias)),aliases,command);
  }
  for(const[alias,command]of Object.entries(coreSynonyms))assert.equal(COMMAND_ALIASES[alias],command,alias);
  assert.equal(resolveCommandAlias(' _l '),'LINE');assert.equal(resolveCommandAlias('.co'),'COPY');
  assert.equal(resolveCommandAlias('LINE'),'LINE');assert.equal(resolveCommandAlias('NOSUCH'),'NOSUCH');
  for(const command of Object.values(COMMAND_ALIASES))assert.equal(Object.hasOwn(COMMAND_ALIASES,command),false,`${command} must not itself be an alias`);
});

test('core starts the same command from its name and from each alias',()=>{
  const starts={LINE:'LINE',PLINE:'PLINE',ARC:'ARC',RECTANG:'RECTANG',CIRCLE:'CIRCLE',ELLIPSE:'ELLIPSE',SPLINE:'SPLINE',HATCH:'HATCH',FILLET:'FILLET',CHAMFER:'CHAMFER',STRETCH:'STRETCH',PEDIT:'PEDIT',BLOCK:'BLOCK',TEXT:'TEXT',MTEXT:'MTEXT',LEADER:'LEADER',TEXTEDIT:'TEXTEDIT',DIMLINEAR:'DIMLINEAR',DIMALIGNED:'DIMALIGNED',DIMRADIUS:'DIMRADIUS',DIMDIAMETER:'DIMDIAMETER',DIMANGULAR:'DIMANGULAR',DIST:'DIST',AREA:'AREA',MOVE:'MOVE',COPY:'COPY',ROTATE:'ROTATE',SCALE:'SCALE',MIRROR:'MIRROR',OFFSET:'OFFSET',TRIM:'TRIM',EXTEND:'EXTEND',BREAK:'BREAK',JOIN:'JOIN',EXPLODE:'EXPLODE',ERASE:'ERASE',ZOOM:'ZOOM',LAYOUT:'LAYOUT'};
  for(const[name,expected]of Object.entries(starts))for(const input of[name,...commandAliasesFor(name)]){
    const e=createEditor({entities:[{id:'a',type:'LINE',layer:'0',start:{x:0,y:0},end:{x:10,y:0}}]});
    const reply=e.execute(input);assert.equal(reply.ok,true,`${input}: ${reply.message}`);assert.equal(e.state.command,expected,input);
  }
});

test('in-command option letters are not rewritten as command aliases',()=>{
  const e=createEditor({entities:[]});
  for(const t of['L','0,0','10,0','10,10'])assert.equal(e.execute(t).ok,true);
  // C closes LINE here; at idle the same letter starts CIRCLE.
  assert.equal(e.execute('C').ok,true);assert.equal(e.state.command,null);assert.equal(e.state.entities.length,3);
  assert.equal(e.execute('C').ok,true);assert.equal(e.state.command,'CIRCLE');
});
