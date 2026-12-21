/* Original bounded MTEXT control parser/layout. Native source is retained; this
 * covers explicit fonts, heights, widths, tracking, decorations and paragraphs.
 * Unsupported controls are reported, never removed from the retained source. */
import {ACI_BASIC_COLORS} from './dxf-source.mjs';
import {canonicalFontFamily,measureFontText} from './font-metrics.mjs';
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const textTokens=text=>text.match(/[^ \t]+|[ \t]+/gu)??[];
const isPlainUnicodeGlyph=point=>point>=0x00a0&&point<=0xfffd&&(point<0xd800||point>0xdfff);
const DXF_INTERPRETATION=[
  ['dxfPercentControls',null,'Invalid DXF percent-control metadata.'],
  ['dxfLowercaseUnicode','lowercaseUnicode','Invalid DXF lowercase-Unicode metadata.'],
  ['dxfUnicodeBackslash','unicodeBackslash','Invalid DXF Unicode-backslash metadata.'],
  ['dxfEncodedUnicodeBackslash','encodedUnicodeBackslash','Invalid DXF encoded-Unicode-backslash metadata.'],
  ['dxfEncodedParagraph','encodedParagraph','Invalid DXF encoded-paragraph metadata.'],
  ['dxfEncodedBraces','encodedBraces','Invalid DXF encoded-braces metadata.'],
  ['dxfEncodedSlashBraces','encodedSlashBraces','Invalid DXF encoded-slash brace metadata.'],
  ['dxfMixedSlashBraces','mixedSlashBraces','Invalid DXF mixed-slash brace metadata.'],
  ['dxfComposedParagraph','composedParagraph','Invalid DXF composed-paragraph metadata.'],
  ['dxfEmptyGroupBraces','emptyGroupBraces','Invalid DXF empty-group brace metadata.'],
  ['dxfEmptyGroupEncodedClose','emptyGroupEncodedClose','Invalid DXF empty-group encoded-close metadata.'],
];
const dxfOptionNames=DXF_INTERPRETATION.map(([name])=>name);
const dxfImportOptions=Object.fromEntries(dxfOptionNames.map(name=>[name,true]));
const richTextFields=new Set(['version','source','attachment','lineSpacingStyle','lineSpacingFactor',...dxfOptionNames]);
export function scaleRichTextSource(source,factor){
  // A pair of raw slashes represents a literal slash. Only odd runs
  // introduce a height control, even when preceded by literal pairs.
  return source.replace(/(?<!\\)((?:\\\\)*\\)H([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*;/g,
    (_,slashes,number)=>`${slashes}H${Number(number)*factor};`);
}
export function prepareDXFPercentControls(source){
  // DXF transport expands percent signs before entity-specific text parsing.
  return source.replace(/\\U\+0025/gi,'%').replace(/%%\\U\+(00(?:43|44|50|63|64|70))/gi,
    (_,code)=>`%%${String.fromCharCode(parseInt(code,16))}`);
}
export function parseRichText(source,base={fontFamily:'Arial',height:1,widthFactor:1},{dxfPercentControls,dxfLowercaseUnicode,dxfUnicodeBackslash,dxfEncodedUnicodeBackslash,dxfEncodedParagraph,dxfEncodedBraces,dxfEncodedSlashBraces,dxfMixedSlashBraces,dxfComposedParagraph,dxfEmptyGroupBraces,dxfEmptyGroupEncodedClose}={}){
  if(typeof source!=='string'||source.length>65536||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(source))throw Error('Rich text source must be bounded printable text.');
  if(dxfPercentControls)source=prepareDXFPercentControls(source);
  const encodedBackslashRun=/(?:\\U\+005c)+(?:U\+([0-9a-f]{4})|\\U\+007([bd]))/iy;
  const encodedControlRun=/((?:\\U\+005c|\\)+)(?:(\{\}(?:\{\})*|\{\\U\+007d)?\\U\+007([bd])|\\U\+(0050))/iy;
  const backslashLength='\\U+005C'.length,operandLength='U+0000'.length;
  const beginsSlashRun=index=>!/(?:\\|\\U\+005c)$/i.test(source.slice(Math.max(0,index-backslashLength),index));
  let style={fontFamily:canonicalFontFamily(base.fontFamily),height:base.height,widthFactor:base.widthFactor??1,tracking:1,bold:false,italic:false,underline:false,overline:false},paragraph={align:'left',lineSpacing:null,before:0,after:0,left:0,right:0,indent:0},runs=[],paragraphs=[],buffer='',warnings=new Set(),stack=[],lowercaseUnicode=false,unicodeBackslash=false,encodedUnicodeBackslash=false,encodedParagraph=false,encodedBraces=false,encodedSlashBraces=false,mixedSlashBraces=false,composedParagraph=false,emptyGroupBraces=false,emptyGroupEncodedClose=false;
  const flush=()=>{if(buffer){runs.push({text:buffer,...style});buffer='';if(runs.length>8192)throw Error('Rich text exceeds 8192 runs.');}},end=()=>{flush();paragraphs.push({...paragraph,emptyStyle:{...style},runs});runs=[];if(paragraphs.length>4096)throw Error('Rich text exceeds 4096 paragraphs.');};
  const applyBrace=brace=>{
    flush();
    if(brace==='{'){
      if(stack.length>=32)throw Error('Rich text nesting exceeds 32.');
      stack.push({...style});
      return;
    }
    if(!stack.length)throw Error('Unbalanced rich text group.');
    style=stack.pop();
  };
  const applyBraceAfterSlashes=(count,operand)=>{
    const brace=operand.toLowerCase()==='b'?'{':'}';
    buffer+='\\'.repeat(Math.floor(count/2));
    if(count%2===0)applyBrace(brace);
    else buffer+=brace;
  };
  for(let i=0;i<source.length;){const c=source[i++];
    if(c==='{'||c==='}'){applyBrace(c);continue;}
    if(c==='\r')continue;if(c==='\n'){end();continue;}
    if(c!=='\\'){if(c==='%'&&source[i]==='%'&&/[dpc]/i.test(source[i+1]??'')){buffer+=({d:'°',p:'±',c:'Ø'})[source[i+1].toLowerCase()];i+=2;}else buffer+=c;continue;}
    if((dxfMixedSlashBraces===true||dxfComposedParagraph===true||dxfEmptyGroupBraces===true||dxfEmptyGroupEncodedClose===true)&&beginsSlashRun(i-1)){
      encodedControlRun.lastIndex=i-1;
      const match=encodedControlRun.exec(source);
      if(match){
        const encoded=(match[1].match(/\\U\+005c/gi)??[]).length;
        const raw=match[1].length-encoded*backslashLength;
        const count=raw+encoded;
        const [, , emptyGroups, brace, paragraphCode]=match;
        if(brace&&!emptyGroups&&dxfMixedSlashBraces===true&&raw&&encoded){
          applyBraceAfterSlashes(count,brace);
          i=encodedControlRun.lastIndex;mixedSlashBraces=true;continue;
        }
        const encodedClose=emptyGroups?.includes('\\');
        const preserveEmptyGroup=encodedClose?dxfEmptyGroupEncodedClose===true:dxfEmptyGroupBraces===true;
        if(emptyGroups&&preserveEmptyGroup&&encoded&&count%2===0){
          buffer+='\\'.repeat(count/2);
          // Adjacent empty groups flush at the same boundary and have equal nesting depth.
          applyBrace('{');applyBrace('}');
          applyBrace(brace.toLowerCase()==='b'?'{':'}');
          if(encodedClose)emptyGroupEncodedClose=true;
          else emptyGroupBraces=true;
          i=encodedControlRun.lastIndex;continue;
        }
        if(paragraphCode&&dxfComposedParagraph===true&&encoded){
          buffer+='\\'.repeat(Math.floor(count/2));
          if(count%2===1)end();
          else buffer+='P';
          i=encodedControlRun.lastIndex;composedParagraph=true;continue;
        }
      }
    }
    const code=source[i++];if(code===undefined)throw Error('Incomplete rich text escape.');
    if((dxfEncodedUnicodeBackslash===true||dxfEncodedSlashBraces===true)&&(code==='U'||code==='u')){
      const start=i-2;
      encodedBackslashRun.lastIndex=start;
      const match=beginsSlashRun(start)?encodedBackslashRun.exec(source):null;
      if(match?.[2]&&dxfEncodedSlashBraces===true){
        applyBraceAfterSlashes(match[0].length/backslashLength-1,match[2]);
        i=encodedBackslashRun.lastIndex;encodedSlashBraces=true;continue;
      }
      if(match?.[1]&&dxfEncodedUnicodeBackslash===true){
        const point=parseInt(match[1],16);
        if(isPlainUnicodeGlyph(point)){
          // The final encoded slash introduces the glyph. Earlier pairs give literal slashes.
          const count=(match[0].length-operandLength)/backslashLength;
          buffer+='\\'.repeat(Math.floor((count-1)/2))+String.fromCharCode(point);
          i=encodedBackslashRun.lastIndex;encodedUnicodeBackslash=true;continue;
        }
      }
    }
    if(code==='\\'&&dxfEncodedParagraph===true&&/^U\+0050$/i.test(source.slice(i,i+operandLength))){
      // The second raw slash introduces the encoded P, leaving a paragraph control.
      i+=operandLength;encodedParagraph=true;end();continue;
    }
    if(code==='\\'&&dxfEncodedBraces===true){
      const brace=/^U\+007([bd])$/i.exec(source.slice(i,i+operandLength));
      if(brace){
        // The first raw slash escapes the brace introduced by the second.
        buffer+=brace[1].toLowerCase()==='b'?'{':'}';i+=operandLength;encodedBraces=true;continue;
      }
    }
    if(code==='\\'&&dxfUnicodeBackslash===true){
      const glyph=/^U\+([0-9a-f]{4})$/i.exec(source.slice(i,i+6));
      const point=glyph?parseInt(glyph[1],16):0;
      // Preserve the raw slash pair's literal slash beside the decoded glyph.
      // ASCII can introduce MTEXT syntax, and UTF-16 surrogate pairs are separate.
      if(isPlainUnicodeGlyph(point)){
        buffer+='\\'+String.fromCharCode(point);i+=6;unicodeBackslash=true;continue;
      }
    }
    if('\\{}'.includes(code)){buffer+=code;continue;}if(code==='~'){buffer+='\u00a0';continue;}
    if(dxfPercentControls&&code==='%'){buffer+='\\';i--;continue;}
    if(code==='P'){end();continue;}if('LlOo'.includes(code)){flush();style={...style,[code.toLowerCase()==='l'?'underline':'overline']:code===code.toUpperCase()};continue;}
    if((code==='U'||dxfLowercaseUnicode===true&&code==='u')&&source[i]==='+'){
      const digits=source.slice(i+1,i+5);
      if(code==='u')lowercaseUnicode=true;
      if(/^[0-9a-f]{4}$/i.test(digits)){
        const glyph=String.fromCharCode(parseInt(digits,16));
        if(dxfEncodedBraces===true&&(glyph==='{'||glyph==='}')
          &&!/^\\U\+005c$/i.test(source.slice(Math.max(0,i-2-backslashLength),i-2))){
          applyBrace(glyph);encodedBraces=true;
        }else buffer+=glyph;
        i+=5;continue;
      }
      if(code==='U')throw Error('Malformed rich text Unicode escape.');
      // Receiving CAD displays malformed lowercase sequences literally.
      buffer+='\\u';continue;
    }
    const stop=source.indexOf(';',i);if(stop<0)throw Error(`Unterminated rich text control ${code}.`);const value=source.slice(i,stop);i=stop+1;flush();
    if(code==='f'||code==='F'){const[family,...flags]=value.split('|');style={...style,fontFamily:canonicalFontFamily(family)};for(const flag of flags){if(/^b[01]$/i.test(flag))style.bold=flag[1]==='1';else if(/^i[01]$/i.test(flag))style.italic=flag[1]==='1';else if(!/^[cp]\d+$/i.test(flag))warnings.add(`font-flag:${flag}`);}continue;}
    if(['H','W','T'].includes(code)){const relative=/x$/i.test(value),number=Number(relative?value.slice(0,-1):value);if(!finite(number)||number<=0||number>1e6)throw Error(`Invalid rich text ${code} value.`);const key=code==='H'?'height':code==='W'?'widthFactor':'tracking',next=relative?style[key]*number:number;if(!finite(next)||next<=0||code!=='H'&&next>100)throw Error('Rich text metric is out of bounds.');style={...style,[key]:next};continue;}
    if(code==='p'){for(const part of value.replace(/^x/,'').split(',')){if(!part)continue;if(/^q[clrdj]$/.test(part))paragraph.align=({c:'center',l:'left',r:'right',d:'distributed',j:'justify'})[part[1]];else if(/^s(?:m)?(?:\*|[-+\d.eE]+)$/.test(part)){if(part==='s*')paragraph.lineSpacing=null;else{const n=Number(part.replace(/^sm?/,''));if(!finite(n)||n<=0||n>100)throw Error('Invalid paragraph spacing.');paragraph.lineSpacing=n;}}else if(/^[ilrba][-+\d.eE]+$/.test(part)){const n=Number(part.slice(1));if(!finite(n)||Math.abs(n)>1e6)throw Error('Invalid paragraph offset.');paragraph[({i:'indent',l:'left',r:'right',b:'before',a:'after'})[part[0]]]=n;}else warnings.add(`paragraph:${part}`);}continue;}
    if(code==='A'){warnings.add(`vertical-align:${value}`);continue;}
    if(code==='C'||code==='c'){
      const color=/^\d+$/.test(value)?Number(value):NaN;
      delete style.color;
      delete style.colorSource;
      if(code==='c'&&color<=0xffffff){
        // MTEXT stores red in the low byte, unlike entity true color.
        const rgb=((color&255)<<16)|(color&0xff00)|(color>>>16);
        style.color='#'+rgb.toString(16).padStart(6,'0');
      }else if(code==='C'&&color>=1&&color<=7){
        style.color=ACI_BASIC_COLORS[color];
        if(color===7)style.colorSource='aci-7';
      }else if(code==='C'&&(color===0||color===256)){
        style.colorSource=color===0?'byblock':'bylayer';
      }else warnings.add('inline-color');
      continue;
    }
    if(code==='S'){buffer+=value.replace(/[\^#]/g,'/');warnings.add('stacked-fraction-layout');continue;}
    warnings.add(`control:${code}`);
  }
  if(stack.length)throw Error('Unbalanced rich text group.');end();return{paragraphs,text:paragraphs.map(p=>p.runs.map(r=>r.text).join('')).join('\n'),warnings:[...warnings],...(lowercaseUnicode?{lowercaseUnicode:true}:{}),...(unicodeBackslash?{unicodeBackslash:true}:{}),...(encodedUnicodeBackslash?{encodedUnicodeBackslash:true}:{}),...(encodedParagraph?{encodedParagraph:true}:{}),...(encodedBraces?{encodedBraces:true}:{}),...(encodedSlashBraces?{encodedSlashBraces:true}:{}),...(mixedSlashBraces?{mixedSlashBraces:true}:{}),...(composedParagraph?{composedParagraph:true}:{}),...(emptyGroupBraces?{emptyGroupBraces:true}:{}),...(emptyGroupEncodedClose?{emptyGroupEncodedClose:true}:{})};
}
export function parseDXFRichText(source,style){
  const dxfPercentControls=prepareDXFPercentControls(source)!==source;
  const parsed=parseRichText(source,style,{...dxfImportOptions,dxfPercentControls});
  const interpretation={};
  for(const [name,parserResult] of DXF_INTERPRETATION){
    if(parserResult===null?dxfPercentControls:parsed[parserResult])interpretation[name]=true;
  }
  return{...parsed,interpretation};
}
export function normalizeRichText(raw,entity,style){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Rich text metadata must be an object.');
  for(const key of Reflect.ownKeys(raw)){
    const descriptor=Object.getOwnPropertyDescriptor(raw,key);
    if(!richTextFields.has(key)||!descriptor?.enumerable||!('value'in descriptor))throw Error('Unknown or unsafe rich text field.');
  }
  if(raw.version!==1||!Number.isInteger(raw.attachment)||raw.attachment<1||raw.attachment>9||![1,2].includes(raw.lineSpacingStyle)||!finite(raw.lineSpacingFactor)||raw.lineSpacingFactor<.25||raw.lineSpacingFactor>4)throw Error('Invalid rich text attachment or spacing metadata.');
  const interpretation={};
  for(const [name,,error] of DXF_INTERPRETATION){
    const value=raw[name];
    if(value===undefined)continue;
    if(value!==true)throw Error(error);
    interpretation[name]=true;
  }
  const parsed=parseRichText(raw.source,{...style,height:entity.height},interpretation);
  if(parsed.text!==entity.text)throw Error('Rich text source and editable plain text do not agree.');
  return{version:1,source:raw.source,attachment:raw.attachment,lineSpacingStyle:raw.lineSpacingStyle,lineSpacingFactor:raw.lineSpacingFactor,...interpretation};
}
export function layoutRichText(entity,style,fallbackMeasure){
  const parsed=parseRichText(entity.richText.source,{...style,height:entity.height},entity.richText),lines=[],warnings=new Set(parsed.warnings);let baseline=0,lastHeight=0,lineTop=0;
  const widthOf=(text,run)=>{const measured=measureFontText(text,run.height,run.fontFamily,{bold:run.bold,italic:run.italic,widthFactor:run.widthFactor,tracking:run.tracking,heightMode:'mtext'});if(!measured){warnings.add(`missing-font-metrics:${run.fontFamily}`);return{width:fallbackMeasure(text,run.height,run),metricStatus:'fallback',renderText:text};}if(measured.missingGlyphs)warnings.add(`missing-glyph:${run.fontFamily}`);return measured;};
  // DXF width zero leaves each source paragraph unwrapped. Measure the rich
  // runs rather than sizing the box from a plain-text escape pass.
  const width=entity.unboundedWidth?Math.max(entity.height,...parsed.paragraphs.map(paragraph=>{
    let natural=0;
    for(const run of paragraph.runs)for(const token of textTokens(run.text))natural+=widthOf(token,run).width;
    return natural+paragraph.left+paragraph.right+paragraph.indent;
  }))*(1+8*Number.EPSILON):entity.width;
  for(const paragraph of parsed.paragraphs){const wrapped=[];let current=[],used=0,afterWrap=false;const flush=(wrap=false)=>{if(wrap)while(current.length&&/^[ \t]+$/.test(current.at(-1).text))used-=current.pop().width;wrapped.push({runs:current,width:used});current=[];used=0;afterWrap=wrap;};
    const available=()=>width-paragraph.left-paragraph.right-(wrapped.length?0:paragraph.indent);
    if(!(available()>0))throw Error('Paragraph indent leaves no usable text width.');
    for(const run of paragraph.runs)for(const token of textTokens(run.text)){let m=widthOf(token,run);if(current.length&&used+m.width>available())flush(true);if(afterWrap&&!current.length&&/^[ \t]+$/.test(token))continue;if(m.width<=available()){current.push({...run,text:token,...m});used+=m.width;}else for(const ch of Array.from(token)){m=widthOf(ch,run);if(current.length&&used+m.width>available())flush(true);current.push({...run,text:ch,...m});used+=m.width;}}
    if(current.length||!wrapped.length)flush();
    for(let index=0;index<wrapped.length;index++){const line=wrapped[index],empty=!line.runs.length,h=empty?paragraph.emptyStyle.height:Math.max(...line.runs.map(r=>r.height)),factor=paragraph.lineSpacing??entity.richText.lineSpacingFactor;
      // Original synthetic native measurements establish outgoing line boxes:
      // inline Multiple uses run height; default AtLeast retains half the
      // nominal height as a minimum. Baselines follow each line's cap top.
      // Empty paragraphs retain the preceding cap clearance when shrinking.
      if(index===0)lineTop-=paragraph.before*entity.height;
      if(empty&&lastHeight>h)lineTop-=lastHeight-h;
      baseline=lineTop-h;
      const advance=paragraph.lineSpacing!==null?h*5/3*factor:entity.richText.lineSpacingStyle===2?entity.height*5/3*factor:Math.max(entity.height/2,h)*5/3*factor;
      lineTop-=advance;
      const indent=index===0?paragraph.indent:0;
      let x=paragraph.left+indent,available=width-paragraph.left-paragraph.right-(entity.unboundedWidth?indent:0);
      if(paragraph.align==='center')x+=(available-line.width)/2;else if(paragraph.align==='right')x+=available-line.width;
      const distributed=paragraph.align==='distributed',expanded=line.runs.flatMap(run=>distributed||run.tracking!==1?Array.from(run.text).map(text=>({...run,text,...widthOf(text,{...run,tracking:1})})): [run]);
      const gaps=distributed?Math.max(0,expanded.length-1):0,spaces=expanded.filter(r=>/^[ \t]+$/u.test(r.text)).length;
      const natural=expanded.reduce((sum,run,i)=>sum+run.width*(i===expanded.length-1?1:run.tracking),0),distribute=gaps?Math.max(0,available-natural)/gaps:paragraph.align==='justify'&&index<wrapped.length-1&&spaces?Math.max(0,available-line.width)/spaces:0;
      const placed=expanded.map((run,i)=>{const result={...run,x,y:baseline};x+=run.width*(i===expanded.length-1?1:run.tracking)+(distributed&&i<expanded.length-1||!distributed&&/^[ \t]+$/u.test(run.text)?distribute:0);return result;});lines.push({runs:placed,height:h,baseline,width:distributed?available:line.width});lastHeight=h;
    }lineTop-=paragraph.after*entity.height;
  }
  const bottom=Math.min(0,...lines.map(l=>l.baseline-l.height*.35)),top=0,totalHeight=-bottom,attachment=entity.richText.attachment,dx=(attachment-1)%3===1?-width/2:(attachment-1)%3===2?-width:0,dy=Math.floor((attachment-1)/3)*totalHeight/2;
  const angle=(entity.rotation??0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),world=(x,y)=>({x:entity.position.x+(x+dx)*c-(y+dy)*s,y:entity.position.y+(x+dx)*s+(y+dy)*c});
  const records=lines.flatMap(line=>line.runs.map(run=>({text:run.text,renderText:run.renderText,position:world(run.x,run.y),width:run.width,height:run.height,rotation:entity.rotation??0,fontFamily:run.fontFamily,widthFactor:run.widthFactor,tracking:run.tracking,fontWeight:run.bold?'bold':'normal',fontStyle:run.italic?'italic':'normal',underline:run.underline,overline:run.overline,...(run.color?{color:run.color}:{}),...(run.colorSource?{colorSource:run.colorSource}:{}),metricStatus:run.metricStatus,fontSHA256:run.fontSHA256??null,...(run.capHeight?{fontCapRatio:run.capHeight/run.unitsPerEm}:{}),align:'left'}))),segments=[],decorationColors=[],decorationColorSources=[];
  const decorate=(run,y)=>{
    segments.push([world(run.x,y),world(run.x+run.width,y)]);
    decorationColors.push(run.color);
    decorationColorSources.push(run.colorSource);
  };
  for(const line of lines)for(const run of line.runs){
    if(run.underline)decorate(run,run.y-(run.underlineOffset??run.height*.15));
    if(run.overline)decorate(run,run.y+run.height*1.08);
  }
  return{lines:records,corners:[[0,bottom],[width,bottom],[width,top],[0,top]].map(([x,y])=>world(x,y)),width,height:totalHeight,origin:{...entity.position},rotation:entity.rotation??0,fontFamily:style.fontFamily,widthFactor:style.widthFactor,segments,...(decorationColors.some(Boolean)?{decorationColors}:{}),...(decorationColorSources.some(Boolean)?{decorationColorSources}:{}),warnings:[...warnings],richText:true};
}
