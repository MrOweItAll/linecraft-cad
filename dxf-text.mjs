/* Linecraft DXF text encoding helpers. Original implementation; no external dependencies. */

export function escapeDXFText(text){
  // Adjacent Unicode-escaped percent signs can become a control prefix in
  // receiving TEXT. Encode runs with the native literal-percent control.
  return text.replace(/%+|[\\^]/g,token=>token.length>1?'%%%'.repeat(token.length):`\\U+${token.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0')}`);
}

export function escapeDXFMText(text){
  // Empty formatting groups keep literal control-token characters separated
  // through native DXF decoding and MTEXT's subsequent formatting pass.
  return Array.from(text.replace(/\r\n?/g,'\n'),character=>{
    if(character==='\\')return '\\\\{}';
    if(character==='%')return '%{}';
    if(character==='{')return '\\{';if(character==='}')return '\\}';
    if(character==='^')return '\\U+005E';
    if(character==='\n')return '\\P';if(character==='\t')return '    ';
    return character;
  }).join('');
}

export function assertExportableSingleLineText(text,kind){
  const token=text.match(/%%(?:[dpcuok%]|\d{3})|\\U\+[0-9a-f]{4}/i)?.[0];
  if(token)throw new Error(`DXF export cannot preserve the literal ${kind} control sequence "${token}". ${kind==='TEXT'?'Use MTEXT for this text.':'Edit the dimension label to avoid this sequence.'} The drawing is unchanged.`);
}
