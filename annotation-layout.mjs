/* Linecraft text and dimension layout/formatting engine. Original implementation; no external dependencies. */
import {UNIT_SETTINGS_DEFAULTS,formatLength,formatAngle} from './units.mjs';
import {measureFontText,registeredFontMetrics} from './font-metrics.mjs';
import {layoutRichText} from './rich-text.mjs';
import {DEFAULT_TEXT_STYLE,DEFAULT_DIM_STYLE,TEXT_TYPES,finite,samePoint,positive,midpoint,angleBasis,readableAngle,positiveAngle,point} from './core-primitives.mjs';

export const insertedDimensionScale=Symbol('inserted dimension scale');
export const DEFAULT_SETTINGS={units:'unitless',precision:4,...UNIT_SETTINGS_DEFAULTS,gridEnabled:true,snapEnabled:true,orthoEnabled:false,snapModes:['endpoint','midpoint','center','quadrant'],gridAdaptive:true,gridSpacing:10,constructionElevation:0,constructionPlane:'XY',trimExtendMode:'quick',trimProject:'ucs',trimEdgeExtend:false};

export function styleContext(document={}){return{...document,textStyles:document.textStyles??[DEFAULT_TEXT_STYLE],dimStyles:document.dimStyles??[DEFAULT_DIM_STYLE],settings:document.settings??DEFAULT_SETTINGS};}
function glyphAdvance(character,font){
  if(font==='Consolas')return .6;
  if(character===' ')return .34;if(/[ilI.,'!|]/.test(character))return .28;if(/[MW@#]/.test(character))return .9;
  return character.codePointAt(0)>0x2ff?.8:.62;
}
function fallbackTextWidth(text,height,style){return Array.from(text).reduce((sum,c)=>sum+glyphAdvance(c,style.fontFamily),0)*height*style.widthFactor;}
function usesFontMetrics(style){return style.metrics==='registered'||!['Arial','Segoe UI','Consolas'].includes(style.fontFamily);}
export function textWidth(text,height,style,heightMode='cap'){return(usesFontMetrics(style)?measureFontText(text,height,style.fontFamily,{widthFactor:style.widthFactor,heightMode})?.width:undefined)??fallbackTextWidth(text,height,style);}
export function textWorld(entity,x,y){const[c,s]=angleBasis(entity.rotation??0);return point({x:entity.position.x+x*c-y*s,y:entity.position.y+x*s+y*c});}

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
export function projectAlongDimensionNormal(entity,value,reference){
  const [c,s]=angleBasis(linearDimensionAngle(entity));
  const normal=(value.y-reference.y)*c-(value.x-reference.x)*s;
  return point({x:value.x+normal*s,y:value.y-normal*c});
}
export function dimensionTextGuideOnLine(entity){
  const guide=entity.textMidpoint,projected=projectAlongDimensionNormal(entity,guide,entity.placement);
  const scale=Math.max(Math.abs(guide.x),Math.abs(guide.y),Math.abs(entity.placement.x),Math.abs(entity.placement.y),1);
  return Math.hypot(projected.x-guide.x,projected.y-guide.y)<=1e-9+8*Number.EPSILON*scale;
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
export function angularDefinition(entity){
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
