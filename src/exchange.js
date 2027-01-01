import { readReport, parseCSV } from './formats.js';
import { orderFields, components, kinds, validDate } from './engine.js';

// Deliberately bounded subset of XLSX (Office Open XML), with no formula engine.
const XL_LIMITS = Object.freeze({input: 16*1024*1024, expanded: 32*1024*1024, entry: 16*1024*1024, entries: 128, rows: 50000, columns: 128, cell: 32767, nodes: 1500000});
const xlEncoder = new TextEncoder(), xlDecoder = new TextDecoder('utf-8',{fatal:true});
const xlErr = msg => new Error('XLSX: '+msg);
const xlU16 = (v,o) => v.getUint16(o,true);
const xlU32 = (v,o) => v.getUint32(o,true);
const xlView = bytes => new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
const xlCRC = new Uint32Array(256);
for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;xlCRC[n]=c;}
function xlCRC32(bytes){let c=0xffffffff;for(const b of bytes)c=xlCRC[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function xlConcat(parts) {
  const size=parts.reduce((n,p)=>n+p.length,0);
  if(size>XL_LIMITS.expanded)throw xlErr('output size limit');
  const result=new Uint8Array(size);let pos=0;
  for(const part of parts){result.set(part,pos);pos+=part.length;}return result;
}
function xlFileName(name) {
  if(name==='[Content_Types].xml')return name;
  if(!/^[A-Za-z0-9_./-]+$/.test(name)||name.startsWith('/')||name.split('/').some(s=>!s||s==='.'||s==='..')) throw xlErr('unsafe ZIP path');
  if(/(?:vbaProject|activeX|externalLinks|embeddings|macrosheets|dialogsheets)/i.test(name))throw xlErr('external or active content not supported');
  return name;
}
async function xlInflate(compressed,expected) {
  let stream;
  try{stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));}catch{throw xlErr('compressed XLSX needs browser/Node with deflate-raw decompression');}
  const reader=stream.getReader(),chunks=[];let length=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>expected||length>XL_LIMITS.entry)throw xlErr('decompression exceeded declared bounds');chunks.push(value);}}
  catch(e){await reader.cancel().catch(()=>{});throw xlErr('invalid or oversized deflate: '+e.message);}
  if(length!==expected)throw xlErr('uncompressed size mismatch');
  return xlConcat(chunks);
}
async function xlUnzip(input) {
  const bytes=input instanceof Uint8Array?input:input instanceof ArrayBuffer?new Uint8Array(input):null;
  if(!bytes||bytes.length<22||bytes.length>XL_LIMITS.input)throw xlErr('invalid or oversized workbook');
  const v=xlView(bytes);let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){
    if(xlU32(v,i)===0x06054b50&&i+22+xlU16(v,i+20)===bytes.length){end=i;break;}
  }
  if(end<0||xlU16(v,end+4)||xlU16(v,end+6)||xlU16(v,end+8)!==xlU16(v,end+10))throw xlErr('unsupported or invalid ZIP directory');
  const count=xlU16(v,end+10),size=xlU32(v,end+12),start=xlU32(v,end+16);
  if(!count||count>XL_LIMITS.entries||start+size!==end)throw xlErr('invalid ZIP directory size');
  let p=start,total=0;const entries=new Map(),ranges=[];
  for(let i=0;i<count;i++){
    if(p+46>end||xlU32(v,p)!==0x02014b50)throw xlErr('invalid central directory entry');
    const flags=xlU16(v,p+8),method=xlU16(v,p+10),crc=xlU32(v,p+16),compressed=xlU32(v,p+20),expanded=xlU32(v,p+24),
      n=xlU16(v,p+28),extra=xlU16(v,p+30),comment=xlU16(v,p+32),local=xlU32(v,p+42);
    if(flags&~0x080e||![0,8].includes(method)||xlU16(v,p+34)||expanded>XL_LIMITS.entry||p+46+n+extra+comment>end)throw xlErr('unsupported/encrypted or oversized ZIP entry');
    total+=expanded;if(total>XL_LIMITS.expanded)throw xlErr('expanded workbook size limit');
    const rawName=xlDecoder.decode(bytes.subarray(p+46,p+46+n));
    // Ignore only explicit empty directory entries; still verify structural bounds.
    const directory=rawName.endsWith('/');
    const name=xlFileName(directory?rawName.slice(0,-1):rawName);
    if(entries.has(name))throw xlErr('duplicate ZIP entry');
    if(local+30>start||xlU32(v,local)!==0x04034b50||xlU16(v,local+6)!==flags||xlU16(v,local+8)!==method)throw xlErr('invalid ZIP local header');
    const ln=xlU16(v,local+26),le=xlU16(v,local+28),data=local+30+ln+le;
    if(data+compressed>start||xlDecoder.decode(bytes.subarray(local+30,local+30+ln))!==rawName)throw xlErr('invalid ZIP local path or size');
    const hdr=[xlU32(v,local+14),xlU32(v,local+18),xlU32(v,local+22)],declared=[crc,compressed,expanded];
    let stop=data+compressed;
    if(flags&8){
      if(hdr.some((x,j)=>x!==0&&x!==declared[j]))throw xlErr('inconsistent streamed ZIP header');
      if(stop+4<=start&&xlU32(v,stop)===0x08074b50)stop+=4;
      if(stop+12>start||declared.some((x,j)=>x!==xlU32(v,stop+4*j)))throw xlErr('invalid ZIP data descriptor');
      stop+=12;
    }else if(hdr.some((x,j)=>x!==declared[j]))throw xlErr('inconsistent ZIP header');
    ranges.push([local,stop]);
    const raw=bytes.subarray(data,data+compressed);
    const content=method===0?raw:await xlInflate(raw,expanded);
    if(content.length!==expanded||xlCRC32(content)!==crc)throw xlErr('ZIP CRC or length mismatch');
    if(directory&&content.length)throw xlErr('nonempty directory entry');
    entries.set(name,directory?null:content);
    p+=46+n+extra+comment;
  }
  if(p!==end)throw xlErr('central directory mismatch');
  ranges.sort((a,b)=>a[0]-b[0]);if(ranges.some((r,i)=>i&&r[0]<ranges[i-1][1]))throw xlErr('overlapping ZIP entries');
  return entries;
}
function xlEscape(value) {
  const s=String(value);
  if(s.length>XL_LIMITS.cell||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(s)||/[\ud800-\udfff]/u.test(s))throw xlErr('invalid text cell');
  // Escape Office's literal _xHHHH_ convention so Excel cannot reinterpret text.
  return s.replace(/_x(?=[0-9a-f]{4}_)/gi,m=>'_x005F_'+m.slice(1)).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
}
function xlDecode(text) {
  const decoded=text.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g,m=>{
    const entity=m.slice(1,-1);if(entity==='amp')return '&';if(entity==='lt')return '<';if(entity==='gt')return '>';if(entity==='quot')return '"';if(entity==='apos')return "'";
    const n=entity[1]==='x'?parseInt(entity.slice(2),16):Number(entity.slice(1));
    if(!Number.isInteger(n)||n>0x10ffff||n<0x20&&![9,10,13].includes(n)||n>=0xd800&&n<=0xdfff||n===0xfffe||n===0xffff)throw xlErr('invalid XML entity');
    return String.fromCodePoint(n);
  });
  if(/&/.test(text.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g,'')))throw xlErr('unknown XML entity');
  return decoded;
}
// Minimal strict XML tree parser; rejects DTDs, custom entities, CDATA, processing
// instructions (except XML declaration). No network, DOM injection or evaluation.
function xlXML(bytes) {
  if(!bytes)throw xlErr('missing workbook XML');
  const input=xlDecoder.decode(bytes).replace(/^\ufeff/,'');
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(input))throw xlErr('invalid XML control character');
  let pos=0,nodes=0,root=null;const stack=[];
  const namePattern='[A-Za-z_][A-Za-z0-9_.:-]*';
  const openName=new RegExp('^<('+namePattern+')'),closeName=new RegExp('^</('+namePattern+')\\s*>$');
  const attrPattern=new RegExp('^\\s+('+namePattern+')\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')');
  const addText=s=>{if(!s)return;if(!stack.length){if(s.trim())throw xlErr('text outside root');}else stack.at(-1).text+=xlDecode(s);};
  while(pos<input.length){
    if(input[pos]!=='<'){const e=input.indexOf('<',pos);const stop=e<0?input.length:e;addText(input.slice(pos,stop));pos=stop;continue;}
    if(input.startsWith('<?xml',pos)&&pos===0){const end=input.indexOf('?>',pos);if(end<0)throw xlErr('invalid XML declaration');const decl=input.slice(pos,end+2);if(!/^<\?xml\s+version\s*=\s*(['"])1\.0\1(?:\s+encoding\s*=\s*(['"])UTF-8\2)?(?:\s+standalone\s*=\s*(['"])(?:yes|no)\3)?\s*\?>$/i.test(decl))throw xlErr('unsupported XML declaration');pos=end+2;continue;}
    if(input.startsWith('<!--',pos)){const end=input.indexOf('-->',pos+4);if(end<0||input.slice(pos+4,end).includes('--'))throw xlErr('invalid XML comment');pos=end+3;continue;}
    if(input.startsWith('<!',pos)||input.startsWith('<?',pos))throw xlErr('DTD or unsupported XML directive');
    let end=pos+1,quote='';
    for(;end<input.length;end++){const c=input[end];if(quote){if(c===quote)quote='';}else if(c==='"'||c==="'")quote=c;else if(c==='>')break;else if(c==='<')throw xlErr('invalid tag');}
    if(end===input.length)throw xlErr('unclosed XML element');
    const tag=input.slice(pos,end+1);pos=end+1;
    if(tag.startsWith('</')){const m=closeName.exec(tag);if(!m||stack.pop()?.name!==m[1])throw xlErr('invalid XML closing tag');continue;}
    const m=openName.exec(tag);if(!m)throw xlErr('invalid XML tag');
    const self=tag.endsWith('/>'),item={name:m[1],local:m[1].split(':').at(-1),attrs:Object.create(null),text:'',children:[]};
    let remainder=tag.slice(m[0].length,self?-2:-1);
    while(remainder.trim()){
      const a=attrPattern.exec(remainder);if(!a||Object.hasOwn(item.attrs,a[1]))throw xlErr('invalid/duplicate XML attribute');
      const raw=a[2]??a[3];if(raw.includes('<'))throw xlErr('invalid XML attribute');item.attrs[a[1]]=xlDecode(raw);remainder=remainder.slice(a[0].length);
    }
    if(++nodes>XL_LIMITS.nodes||stack.length>64)throw xlErr('XML structure limit');
    if(stack.length)stack.at(-1).children.push(item);else{if(root)throw xlErr('multiple XML roots');root=item;}
    if(!self)stack.push(item);
  }
  if(!root||stack.length)throw xlErr('incomplete XML');
  return root;
}
function xlChildren(n,name){return n.children.filter(c=>c.local===name);}
function xlChild(n,name,required=true){const list=xlChildren(n,name);if(list.length>1||required&&!list.length)throw xlErr('expected XML element '+name);return list[0];}
function xlPlain(n){if(!n||n.children.length)throw xlErr('unsupported cell text');if(n.text.length>XL_LIMITS.cell)throw xlErr('cell text limit');const s=n.text.replace(/_x([0-9a-f]{4})_/gi,(_,v)=>String.fromCharCode(parseInt(v,16)));if(/[\ud800-\udfff]/u.test(s))throw xlErr('invalid Unicode text');return s;}
function xlString(item){
  if(!item)throw xlErr('missing string');
  if(item.children.some(c=>!['t','r','rPh','phoneticPr'].includes(c.local)))throw xlErr('unsupported rich string');
  const simple=xlChild(item,'t',false),runs=xlChildren(item,'r');
  if(simple&&runs.length)throw xlErr('ambiguous rich string');
  return simple?xlPlain(simple):runs.map(r=>xlPlain(xlChild(r,'t'))).join('');
}
function xlColumn(ref) {
  const m=/^([A-Z]{1,3})([1-9]\d{0,5})$/.exec(ref??'');if(!m)throw xlErr('invalid worksheet reference');
  let x=0;for(const ch of m[1])x=x*26+ch.charCodeAt(0)-64;
  if(x>XL_LIMITS.columns||+m[2]>XL_LIMITS.rows+1)throw xlErr('row/column limit');
  return [x-1,+m[2]];
}
function xlRelTarget(value,root='xl/') {
  if(typeof value!=='string'||!value)throw xlErr('missing relationship target');
  return xlFileName(value.startsWith('/')?value.slice(1):root+value);
}
function xlRelationships(entries,path,root='xl/'){
  const doc=xlXML(entries.get(path));if(doc.local!=='Relationships')throw xlErr('invalid relationship document');
  const map=new Map();
  for(const rel of doc.children){
    if(rel.local!=='Relationship'||!rel.attrs.Id||map.has(rel.attrs.Id)||rel.attrs.TargetMode==='External'||rel.attrs.TargetMode&&rel.attrs.TargetMode!=='Internal')throw xlErr('unsupported external or duplicate relationship');
    map.set(rel.attrs.Id,{type:rel.attrs.Type??'',target:xlRelTarget(rel.attrs.Target,root)});
  }
  return map;
}
export async function readXLSXRows(bytes,{sheet}={}) {
  const entries=await xlUnzip(bytes);
  // Inspect all relationship parts and reject external targets including unused sheets.
  for(const path of entries.keys())if(path.endsWith('.rels')){
    const doc=xlXML(entries.get(path));if(doc.local!=='Relationships'||doc.children.some(r=>r.attrs.TargetMode==='External'||/^[a-z][a-z0-9+.-]*:/i.test(r.attrs.Target??'')))throw xlErr('external relationship not supported');
  }
  const types=xlXML(entries.get('[Content_Types].xml'));
  if(types.local!=='Types'||types.children.some(n=>/macroEnabled|vbaProject/i.test(n.attrs.ContentType??'')))throw xlErr('macro-enabled workbook not supported');
  const pkg=xlRelationships(entries,'_rels/.rels','');
  const offices=[...pkg.values()].filter(r=>r.type.endsWith('/officeDocument'));
  if(offices.length!==1||offices[0].target!=='xl/workbook.xml')throw xlErr('unsupported workbook location');
  const workbook=xlXML(entries.get('xl/workbook.xml')),rels=xlRelationships(entries,'xl/_rels/workbook.xml.rels');
  if(workbook.local!=='workbook'||xlChildren(workbook,'externalReferences').length)throw xlErr('invalid workbook');
  const sheets=xlChildren(xlChild(workbook,'sheets'),'sheet');
  if(!sheets.length||sheets.length>32||sheets.some(s=>!s.attrs.name)||new Set(sheets.map(s=>s.attrs.name)).size!==sheets.length)throw xlErr('invalid worksheets');
  const found=sheet===undefined?(sheets.length===1?sheets[0]:null):sheets.find(s=>s.attrs.name===sheet);
  if(!found)throw xlErr('select one worksheet explicitly: '+sheets.map(s=>s.attrs.name).join(', '));
  if(found.attrs.state&&found.attrs.state!=='visible')throw xlErr('hidden worksheet not supported');
  const rel=rels.get(found.attrs['r:id']??Object.entries(found.attrs).find(([k])=>k.endsWith(':id'))?.[1]);
  if(!rel?.type.endsWith('/worksheet')||!rel.target.startsWith('xl/worksheets/'))throw xlErr('invalid worksheet relationship');
  const sharedRel=[...rels.values()].filter(r=>r.type.endsWith('/sharedStrings'));
  if(sharedRel.length>1)throw xlErr('ambiguous shared strings');
  const shared=sharedRel.length?xlChildren(xlXML(entries.get(sharedRel[0].target)),'si').map(xlString):[];
  const doc=xlXML(entries.get(rel.target));if(doc.local!=='worksheet')throw xlErr('invalid worksheet');
  if(xlChildren(doc,'mergeCells').length)throw xlErr('merged cells not supported');
  const table=xlChild(doc,'sheetData'),raw=[];
  let lastRow=0;
  for(const row of xlChildren(table,'row')){
    const n=Number(row.attrs.r);
    if(!Number.isSafeInteger(n)||n<=lastRow||n>XL_LIMITS.rows+1||row.children.some(c=>c.local!=='c'))throw xlErr('invalid row');
    lastRow=n;
    const cells=[];
    for(const cell of xlChildren(row,'c')){
      const [column,r]=xlColumn(cell.attrs.r);
      if(r!==n||Object.hasOwn(cells,column))throw xlErr('duplicate or mismatched cell');
      if(cell.children.some(c=>!['v','is'].includes(c.local)))throw xlErr('formula or unsupported cell; paste values before importing');
      const type=cell.attrs.t??'n',v=xlChild(cell,'v',false),is=xlChild(cell,'is',false);
      let value='';
      if(type==='inlineStr'){if(v)throw xlErr('invalid inline string');value=is?xlString(is):'';}
      else if(type==='s'){if(is||!v||!/^\d+$/.test(v.text)||v.children.length||!Object.hasOwn(shared,Number(v.text)))throw xlErr('invalid shared string index');value=shared[Number(v.text)];}
      else if(type==='n'){
        if(is||v?.children.length)throw xlErr('invalid numeric cell');
        value=v?.text??'';
        if(value&&!/^-?\d{1,15}(?:\.0+)?$/.test(value))throw xlErr('only exact whole numbers of at most 15 digits; store long IDs and IDR amounts as text');
        value=value.replace(/\.0+$/,'');
        if(value) value=Number(value);
      }else if(type==='str'&&!is&&v){value=xlPlain(v);}else throw xlErr('unsupported cell type; use text and whole IDR numbers');
      if(typeof value==='string'&&value.length>XL_LIMITS.cell)throw xlErr('cell text limit');
      cells[column]=value;
    }
    if(cells.some(v=>v!==''&&v!==undefined))raw.push({n,cells});
  }
  if(!raw.length||raw[0].n!==1)throw xlErr('header required in row 1');
  const headers=Array.from(raw.shift().cells,v=>typeof v==='string'?v.trim():'');
  if(headers.some(h=>!h)||new Set(headers).size!==headers.length)throw xlErr('empty or duplicate column header');
  const records=raw.map(({cells,n})=>{
    if(cells.length!==headers.length&&cells.slice(headers.length).some(v=>v!==''&&v!==undefined))throw xlErr('data beyond header, row '+n);
    return Object.fromEntries(headers.map((h,j)=>[h,cells[j]??'']));
  });
  return {sheet:found.attrs.name,headers,records,rowNumbers:raw.map(r=>r.n)};
}
export async function readExcelReport(bytes,type,profile='standard',filename='report.xlsx',options={}) {
  const {records,sheet,rowNumbers}=await readXLSXRows(bytes,options);
  if(!records.length)throw xlErr('no report records');
  // Empty optional fee cells must be explicit zero or omitted from headers.
  const rows=readReport(JSON.stringify(records),type,profile,filename+' ['+sheet+']');
  const fields=type==='orders'?orderFields:['market','shop','order_id','date','event_id','kind','amount',...components];
  for(const [index,row] of rows.entries()){
    row.source=filename+' ['+sheet+']#'+rowNumbers[index];
    if(row.currency!==undefined&&row.currency!=='IDR')throw xlErr('IDR only');
    for(const f of fields)if(!components.includes(f)&&!['gross','amount'].includes(f)){
      if(typeof row[f]!=='string'||!row[f].trim()||row[f].length>160||/[\u0000-\u001f\u007f]/.test(row[f]))throw xlErr(f+' must be nonempty text (identifiers and date must be stored as text)');
    }
    if(!validDate(row.date))throw xlErr('date must be valid');
    if(type==='events'&&(!kinds.includes(row.kind)||row.kind!=='payout'&&components.some(c=>row[c])||!row.amount&&(row.kind!=='payout'||!components.some(c=>row[c]))))throw xlErr('invalid ledger event');
  }
  return rows;
}
function xlZip(files) {
  const local=[],central=[];let offset=0;
  for(const [name,value] of files){
    const path=xlEncoder.encode(xlFileName(name)),content=xlEncoder.encode(value),crc=xlCRC32(content);
    if(content.length>XL_LIMITS.entry)throw xlErr('worksheet output limit');
    const l=new Uint8Array(30+path.length),lv=xlView(l);
    lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x800,true);lv.setUint16(12,33,true);
    lv.setUint32(14,crc,true);lv.setUint32(18,content.length,true);lv.setUint32(22,content.length,true);lv.setUint16(26,path.length,true);l.set(path,30);
    const c=new Uint8Array(46+path.length),cv=xlView(c);
    cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint16(14,33,true);
    cv.setUint32(16,crc,true);cv.setUint32(20,content.length,true);cv.setUint32(24,content.length,true);cv.setUint16(28,path.length,true);cv.setUint32(42,offset,true);c.set(path,46);
    local.push(l,content);central.push(c);offset+=l.length+content.length;
  }
  const size=central.reduce((n,b)=>n+b.length,0),end=new Uint8Array(22),v=xlView(end);
  v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,size,true);v.setUint32(16,offset,true);
  const output=xlConcat([...local,...central,end]);if(output.length>XL_LIMITS.input)throw xlErr('output workbook size limit');return output;
}
function xlLetter(i){let out='';for(i++;i;i=Math.floor((i-1)/26))out=String.fromCharCode(65+(i-1)%26)+out;return out;}
const xlNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main',xlOffice='http://schemas.openxmlformats.org/officeDocument/2006/relationships',xlPackage='http://schemas.openxmlformats.org/package/2006/relationships';
const xlDeclaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
export function writeExcelReport(records,fields,{sheet='Report'}={}) {
  if(!Array.isArray(records)||records.length>XL_LIMITS.rows||!Array.isArray(fields)||!fields.length||fields.length>XL_LIMITS.columns||fields.some(f=>typeof f!=='string'||!f.trim())||new Set(fields).size!==fields.length)throw xlErr('invalid rows or columns');
  if(typeof sheet!=='string'||!sheet.trim()||sheet.length>31||/[\\/*?:[\]]/.test(sheet)||/^'|'$/.test(sheet))throw xlErr('invalid worksheet name');
  const parts=[];let size=0;
  for(let i=0;i<=records.length;i++){
    const record=i===0?null:records[i-1];if(i&&(!record||typeof record!=='object'||Array.isArray(record)))throw xlErr('invalid row');
    let line='<row r="'+(i+1)+'">';
    for(let j=0;j<fields.length;j++){
      const value=i===0?fields[j]:Object.hasOwn(record,fields[j])?record[fields[j]]??'':'';
      const r=xlLetter(j)+(i+1);
      if(typeof value==='number'){
        if(!Number.isSafeInteger(value))throw xlErr('numeric export requires exact whole numbers');
        if(Math.abs(value)<=999999999999999){line+='<c r="'+r+'" t="n"><v>'+value+'</v></c>';continue;}
      }else if(!['string','boolean'].includes(typeof value))throw xlErr('unsupported export cell');
      // Explicit inline strings never execute formulas; long precise numbers remain text.
      line+='<c r="'+r+'" t="inlineStr"><is><t xml:space="preserve">'+xlEscape(value)+'</t></is></c>';
    }
    line+='</row>';size+=xlEncoder.encode(line).length;if(size>XL_LIMITS.entry-256)throw xlErr('worksheet output limit');parts.push(line);
  }
  return xlZip([
    ['[Content_Types].xml',xlDeclaration+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
    ['_rels/.rels',xlDeclaration+'<Relationships xmlns="'+xlPackage+'"><Relationship Id="rId1" Type="'+xlOffice+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml',xlDeclaration+'<workbook xmlns="'+xlNS+'" xmlns:r="'+xlOffice+'"><sheets><sheet name="'+xlEscape(sheet)+'" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels',xlDeclaration+'<Relationships xmlns="'+xlPackage+'"><Relationship Id="rId1" Type="'+xlOffice+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
    ['xl/worksheets/sheet1.xml',xlDeclaration+'<worksheet xmlns="'+xlNS+'"><sheetData>'+parts.join('')+'</sheetData></worksheet>']
  ]);
}
export function resultsXLSX(rows){
  const fields=[...orderFields,...components.map(c=>'charged_'+c),'refunded','credits','debits','expected','actual','delta','residual','status','flags','crossPeriod','source'];
  return writeExcelReport(rows.map(r=>{const record={...r,flags:r.flags.join('|')};for(const fee of r.fees)record['charged_'+fee.name]=fee.charged;return record;}),fields,{sheet:'Reconciliation'});
}
// Local, generic ERP sales-register mapping. Caller defines which exact status
// means confirmed. Never contacts an ERP or posts accounting entries.
export function mapERPJournal(text,config,filename='erp.csv'){
  if(typeof text!=='string'||xlEncoder.encode(text).length>XL_LIMITS.input||!config||typeof config!=='object'||Array.isArray(config))throw new Error('ERP: invalid input');
  const {market,shop,map,confirmedStatus,delimiter=',',dateMode='iso',money='integer'}=config;
  for(const v of [market,shop,confirmedStatus])if(typeof v!=='string'||!v.trim()||v.length>160||/[\u0000-\u001f\u007f]/.test(v))throw new Error('ERP: explicit market, shop and confirmed status required');
  if(!map||typeof map!=='object'||Array.isArray(map))throw new Error('ERP: explicit mapping required');
  const required=['order_id','date','gross','currency','status'];
  if(required.some(k=>typeof map[k]!=='string'||!map[k].trim())||Object.keys(map).some(k=>!required.includes(k)&&!components.includes(k))||Object.values(map).some(v=>typeof v!=='string'||!v.trim())||new Set(Object.values(map)).size!==Object.keys(map).length)throw new Error('ERP: distinct mapped ID, date, gross, currency and status columns required');
  const {headers,records}=parseCSV(text,delimiter);
  if(records.length>XL_LIMITS.rows||headers.length>XL_LIMITS.columns||Object.values(map).some(h=>!headers.includes(h)))throw new Error('ERP: missing column or record limit');
  const selected=[];
  records.forEach((r,i)=>{
    if(r[map.status]!==confirmedStatus)return;
    if(r[map.currency]!=='IDR')throw new Error('ERP: confirmed record '+(i+2)+' is not IDR');
    const canonical=Object.fromEntries(Object.entries(map).filter(([k])=>k!=='status').map(([k,h])=>[k,r[h]]));
    const [row]=readReport(JSON.stringify([{...canonical,market,shop}]),'orders',{date:dateMode,money},filename+'#'+(i+2));
    if(typeof row.order_id!=='string'||!row.order_id.trim()||row.order_id.length>160||/[\u0000-\u001f\u007f]/.test(row.order_id))throw new Error('ERP: invalid order ID at row '+(i+2));
    selected.push({...row,source:filename+'#'+(i+2)});
  });
  return selected;
}
