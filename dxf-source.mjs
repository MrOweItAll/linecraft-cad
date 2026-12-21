// Shared DXF syntax and capture validation. No editor or importer dependencies.
export const ACI_BASIC_COLORS=Object.freeze(['#ffffff','#ff0000','#ffff00','#00ff00','#00ffff','#0000ff','#ff00ff','#ffffff','#808080','#c0c0c0']);
// The display swatch is not unique. Keep the original index on indexed layers.
export function aciColor(index){
  const n=Math.abs(index);if(n<ACI_BASIC_COLORS.length)return ACI_BASIC_COLORS[n];if(n>=250)return['#333333','#505050','#696969','#828282','#bebebe','#ffffff'][Math.min(5,n-250)];
  const h=(Math.floor((n-10)/10)%24)/4,s=(n%2)?0.5:1,v=[255,165,127,76,38][Math.floor(n%10/2)]/255;
  const c=v*s,x=c*(1-Math.abs(h%2-1)),m=v-c,rgb=h<1?[c,x,0]:h<2?[x,c,0]:h<3?[0,c,x]:h<4?[0,x,c]:h<5?[x,0,c]:[c,0,x];
  return'#'+rgb.map(value=>Math.round((value+m)*255).toString(16).padStart(2,'0')).join('');
}

const MAX_BYTES=50*1024*1024,MAX_RECORDS=1000000;
const first=(record,code,fallback)=>record.groups.find(pair=>pair[0]===code)?.[1]??fallback;
export function parseDXF(source,captureRequested=false,limits){
  return parseSource(source,captureRequested,limits,false);
}

export function parseDXFForImport(source){
  return parseSource(source,false,undefined,true);
}

function parseSource(source,captureRequested,limits,collectImportDetails){
  let section=null,pending=false,current=null,variable=null,ended=false,acadverLine=0,acadverValue=false;
  const fail=(code,message,line=1)=>{
    const error=new Error(message);error.name='DXFParseError';error.code=code;
    const handle=current&&first(current,current.type==='DIMSTYLE'?105:5);
    // Unknown source names remain intact in records, but diagnostics must not
    // echo arbitrary paths, text payloads or unbounded identifiers.
    const identity=value=>/^[A-Za-z0-9_$]{1,64}$/.test(value)?value:'(unrecognized)';
    error.diagnostics=[{code,message,severity:'error',affectedCapability:'parse/import',source:{line,pair:(line+1)/2},section:section===null?null:identity(section),record:current?{type:identity(current.type),...(typeof handle==='string'&&/^[0-9a-f]{1,16}$/i.test(handle.trim())?{handle:handle.trim()}:{} )}:null}];
    throw error;
  };
  let bounds=null;
  if(captureRequested){
    bounds={maxBytes:4*1024*1024,maxPairs:65536,maxSections:4096};
    if(limits!==undefined){
      const invalid=()=>fail('DXF_CAPTURE_LIMITS','DXF capture limits must be bounded positive integers in plain data fields.');
      if(!limits||typeof limits!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(limits)))invalid();
      const descriptors=Object.getOwnPropertyDescriptors(limits);
      for(const key of Reflect.ownKeys(descriptors)){
        const field=descriptors[key];
        if(typeof key!=='string'||!Object.hasOwn(bounds,key)||!field.enumerable||!Object.hasOwn(field,'value')||!Number.isSafeInteger(field.value)||field.value<1||field.value>bounds[key])invalid();
        bounds[key]=field.value;
      }
    }
  }
  if(typeof source!=='string')fail('DXF_INPUT_LIMIT','DXF must be ASCII text of at most 50MiB.');
  const byteLimit=bounds?.maxBytes??MAX_BYTES;
  if(source.length>byteLimit||new TextEncoder().encode(source).length>byteLimit){
    if(bounds)fail('DXF_CAPTURE_BYTE_LIMIT','DXF source capture exceeds its byte limit.');
    fail('DXF_INPUT_LIMIT','DXF must be ASCII text of at most 50MiB.');
  }
  const text=source.replace(/^\uFEFF/,'');
  if(text.startsWith('AutoCAD Binary DXF'))fail('DXF_BINARY_UNSUPPORTED','Binary DXF is unsupported; convert to ASCII DXF.');
  // GNU's Windows writer can produce CRCRLF; all recognized record line endings are transport.
  const rows=text.split(/\r*\n|\r/),records=[],header=Object.create(null);
  if(Math.floor(rows.length/2)>MAX_RECORDS)fail('DXF_PAIR_LIMIT','DXF exceeds one million group pairs.');
  // Only explicit capture allocates indexes. Offsets address the original
  // UTF-16 string, while input limits above use encoded UTF-8 bytes.
  let capture=null,starts=null,ends=null,sourceSection=null;
  if(bounds){
    const bomLength=source.startsWith('\uFEFF')?1:0;
    capture={format:'LinecraftDXFSourceCapture/1',source,bomLength,pairs:[],sections:[],eofPair:null,trailingStart:source.length};
    starts=[bomLength];ends=[];
    for(const match of text.matchAll(/\r*\n|\r/g)){ends.push(bomLength+match.index);starts.push(bomLength+match.index+match[0].length);}
    ends.push(source.length);
  }
  const duplicateHeaderNames=collectImportDetails?new Set():null;
  const sectionStarts=collectImportDetails?new Set():null;
  const flush=()=>{if(current)records.push(current);current=null;};
  const finishVersion=()=>{if(variable==='$ACADVER'&&!acadverValue)fail('DXF_ACADVER_INVALID','DXF $ACADVER requires one group 1 version value.',acadverLine);};
  let i=0;
  for(;i<rows.length;i+=2){
    // Only a suffix at a code boundary is ignorable. Empty string values and
    // physical line numbers must remain intact, including comment values.
    if(rows[i].trim()===''&&rows.slice(i).every(row=>row.trim()==='')){if(capture)capture.trailingStart=starts[i];break;}
    if(i+1>=rows.length)fail('DXF_INCOMPLETE_PAIR','DXF has an incomplete code/value pair.',i+1);
    if(!/^\s*\d+\s*$/.test(rows[i]))fail('DXF_GROUP_CODE',`Invalid DXF group code at line ${i+1}.`,i+1);
    const code=Number(rows[i]),value=rows[i+1],token=value.trim();if(code>1071)fail('DXF_GROUP_CODE_RANGE','DXF group code is out of range.',i+1);
    if(capture){
      if(capture.pairs.length>=bounds.maxPairs)fail('DXF_CAPTURE_PAIR_LIMIT','DXF source capture exceeds its pair limit.',i+1);
      capture.pairs.push({code,line:i+1,start:starts[i],valueStart:starts[i+1],valueEnd:ends[i+1],end:starts[i+2]??source.length});
    }
    // Comments do not change the section state, even in structural gaps.
    if(code===999){if(current)current.groups.push([code,value]);else if(section==='HEADER'&&variable)header[variable].push([code,value]);continue;}
    if(ended)fail('DXF_AFTER_EOF','DXF contains noncomment data after EOF.',i+1);
    if(pending){if(code!==2||!token)fail('DXF_SECTION_NAME','DXF section name is missing.',i+1);section=token;sectionStarts?.add(records.length);pending=false;if(capture){sourceSection.name=token;sourceSection.namePair=i/2;}continue;}
    if(code===0&&token==='SECTION'){
      if(section!==null)fail('DXF_NESTED_SECTION','DXF SECTION is nested inside an open section.',i+1);
      if(capture){
        if(capture.sections.length>=bounds.maxSections)fail('DXF_CAPTURE_SECTION_LIMIT','DXF source capture exceeds its section limit.',i+1);
        sourceSection={name:null,startPair:i/2,namePair:null,endPair:null};capture.sections.push(sourceSection);
      }
      pending=true;continue;
    }
    if(code===0&&token==='ENDSEC'){if(section===null)fail('DXF_UNEXPECTED_ENDSEC','DXF ENDSEC has no open section.',i+1);finishVersion();flush();section=null;variable=null;if(capture){sourceSection.endPair=i/2;sourceSection=null;}continue;}
    if(code===0&&token==='EOF'){if(section!==null)fail('DXF_UNCLOSED_SECTION','DXF section is truncated: ENDSEC is missing before EOF.',i+1);flush();ended=true;if(capture)capture.eofPair=i/2;continue;}
    if(section===null)fail('DXF_OUTSIDE_SECTION','DXF data occurs outside a section.',i+1);
    if(section==='HEADER'){
      if(code===9){
        finishVersion();
        if(token==='$ACADVER'){
          if(acadverLine)fail('DXF_ACADVER_DUPLICATE','DXF contains more than one $ACADVER declaration.',i+1);
          acadverLine=i+1;
        }
        if(duplicateHeaderNames&&Object.hasOwn(header,token))duplicateHeaderNames.add(token);
        variable=token;header[variable]=[];
      }else if(variable){
        if(variable==='$ACADVER'){
          if(code!==1||acadverValue||!/^AC[0-9]{4}$/.test(value))fail('DXF_ACADVER_INVALID','DXF $ACADVER requires one group 1 value matching AC followed by four digits.',i+1);
          acadverValue=true;
        }
        header[variable].push([code,value]);
      }
      continue;
    }
    if(code===0){flush();current={section,type:token,groups:[]};}else if(current)current.groups.push([code,value]);
  }
  if(pending)fail('DXF_SECTION_NAME','DXF is truncated: section name is missing.',i+1);
  if(!ended)fail('DXF_MISSING_EOF','DXF is truncated or has no EOF marker.',i+1);
  if(collectImportDetails)return {records,header,duplicateHeaderNames,sectionStarts};
  return capture?{records,header,capture}:{records,header};
}

/** Verify an untrusted stored capture against a fresh parse; no native admission. */
export function validateDXFSourceCapture(value,limits){
  const invalid=()=>{const error=new Error('DXF source capture is invalid.');error.name='DXFCaptureValidationError';error.code='DXF_CAPTURE_INVALID';throw error;};
  const record=(input,keys)=>{
    if(!input||typeof input!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(input)))invalid();
    const names=Reflect.ownKeys(input);if(names.length!==keys.length||names.some(key=>typeof key!=='string'||!keys.includes(key)))invalid();
    const result=Object.create(null);
    for(const key of keys){const field=Object.getOwnPropertyDescriptor(input,key);if(!field||!field.enumerable||!Object.hasOwn(field,'value'))invalid();result[key]=field.value;}
    return result;
  };
  const array=(input,max)=>{
    if(!Array.isArray(input)||Object.getPrototypeOf(input)!==Array.prototype)invalid();
    const length=Object.getOwnPropertyDescriptor(input,'length');if(!length||!Object.hasOwn(length,'value')||!Number.isSafeInteger(length.value)||length.value<0||length.value>max)invalid();
    if(Reflect.ownKeys(input).length!==length.value+1)invalid();
    const values=[];for(let i=0;i<length.value;i++){const field=Object.getOwnPropertyDescriptor(input,String(i));if(!field||!field.enumerable||!Object.hasOwn(field,'value'))invalid();values.push(field.value);}return values;
  };
  try{
    const topKeys=['format','source','bomLength','pairs','sections','eofPair','trailingStart'];
    const pairKeys=['code','line','start','valueStart','valueEnd','end'];
    const sectionKeys=['name','startPair','namePair','endPair'];
    const stored=record(value,topKeys);
    if(stored.format!=='LinecraftDXFSourceCapture/1'||typeof stored.source!=='string'||stored.source.length>4*1024*1024)invalid();
    const pairs=array(stored.pairs,65536).map(row=>record(row,pairKeys)),sections=array(stored.sections,4096).map(row=>record(row,sectionKeys));
    const parsed=parseDXF(stored.source,true,limits),fresh=parsed.capture;
    for(const key of ['format','source','bomLength','eofPair','trailingStart'])if(!Object.is(stored[key],fresh[key]))invalid();
    for(const [rows,expected,keys]of [[pairs,fresh.pairs,pairKeys],[sections,fresh.sections,sectionKeys]]){
      if(rows.length!==expected.length)invalid();
      for(let i=0;i<rows.length;i++)for(const key of keys)if(!Object.is(rows[i][key],expected[i][key]))invalid();
    }
    return{capture:fresh,inputVersion:parsed.header.$ACADVER?.find(([code])=>code===1)?.[1]??null};
  }catch{invalid();}
}
