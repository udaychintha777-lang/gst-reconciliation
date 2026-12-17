(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GstProCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const fields=[
 ['gstin','Supplier GSTIN',['gstin','gstin of supplier','supplier gstin','ctin','supplier gstin uin','gstin uin of supplier']],
 ['name','Supplier name',['supplier name','trade name','trade legal name','trade legal name of supplier','legal name','party name','trading name','name']],
 ['invoice','Invoice / document number',['invoice number','invoice no','invoice','inv no','document number','document no','doc no','note number','credit debit note number','note refund voucher number','note credit debit note number','bill of entry number','bill of entry no']],
 ['date','Document date',['invoice date','document date','doc date','note date','note refund voucher date','bill of entry date','date']],
 ['type','Document type',['document type','doc type','invoice type','note type','type']],
 ['taxable','Taxable value',['taxable value','taxable amount','taxable value inr','taxable value rs','taxable']],
 ['igst','IGST',['igst','integrated tax','integrated tax amount','igst amount','integrated tax inr']],
 ['cgst','CGST',['cgst','central tax','central tax amount','cgst amount','central tax inr']],
 ['sgst','SGST / UTGST',['sgst','utgst','sgst utgst','state ut tax','state tax','state union territory tax','sgst utgst amount']],
 ['cess','Cess',['cess','cess amount','cess inr']],
 ['rate','Tax rate (%)',['tax rate','gst rate','rate','rate of tax','applicable tax rate']],
 ['pos','Place of supply',['place of supply','pos','pos state code']],
 ['rcm','Reverse charge',['reverse charge','reverse charge applicable','supply attract reverse charge','rcm','reverse charge y n']],
 ['availability','ITC availability',['itc availability','itc available','availability','itc status','eligibility']],
 ['reason','Reason / remarks',['reason','reason for unavailability','remarks','reason for non availability']],
 ['section','Source section',['source section','section','source sheet']],
 ['recipient','Recipient GSTIN',['recipient gstin','receiver gstin','your gstin']]
].map(([id,label,aliases])=>({id,label,aliases}));
const clean=s=>String(s??'').trim();
const key=s=>clean(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const docKey=s=>clean(s).toUpperCase().replace(/[^A-Z0-9]/g,'');
const gst=s=>clean(s).toUpperCase().replace(/\s/g,'');
const validGst=s=>/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gst(s));
function amount(v){if(v===null||v===undefined||clean(v)==='')return 0;if(typeof v==='number')return Number.isFinite(v)?v:NaN;let s=clean(v).replace(/[₹,\s]/g,'');if(/^\(.*\)$/.test(s))s='-'+s.slice(1,-1);return /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(s)?Number(s):NaN;}
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
function isoDate(v){
 if(v===null||v===undefined||clean(v)==='')return '';
 if(typeof v==='number'||/^\d{5}(?:\.0+)?$/.test(clean(v))){const n=Number(v);if(n<1||n>100000)return '';return new Date(Date.UTC(1899,11,30)+Math.floor(n)*86400000).toISOString().slice(0,10);}
 const s=clean(v);let y,m,d;let t=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T|\s)/);
 if(t){[,y,m,d]=t;}else{t=s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);if(t){[,d,m,y]=t;}else{t=s.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[-\s](\d{4})$/);if(!t)return '';d=t[1];m=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(t[2].toLowerCase())+1;y=t[3];}}
 y=Number(y);m=Number(m);d=Number(d);const dt=new Date(Date.UTC(y,m-1,d));return y>=1900&&y<=2200&&dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d?dt.toISOString().slice(0,10):'';
}
const dayDiff=(a,b)=>a&&b?Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000):NaN;
function typeOf(v,section){
 const s=key(v),sec=key(section);
 if(/^(c|cn|cr|crn|credit|credit note|credit note cn)$/.test(s))return 'Credit note';
 if(/^(d|dn|dr|dbn|debit|debit note|debit note dn)$/.test(s))return 'Debit note';
 if(/cdnr/.test(sec))return 'Note – review';
 if(s&&!/^(invoice|tax invoice|inv|b2b|bill of entry|isd|regular|r|sez|sezwp|sezwop|sewp|sewop|de|cbw)$/.test(s))return 'Document type – review';
 return 'Invoice';
}
function mapHeader(row){
 const result={};const used=new Set();
 for(const f of fields){let i=row.findIndex((v,j)=>!used.has(j)&&f.aliases.includes(key(v)));if(i>=0){result[f.id]=i;used.add(i);}else result[f.id]=-1;}
 return result;
}
function headerGuess(rows){
 let best={index:0,score:-1,map:mapHeader(rows[0]||[])};
 for(let i=0;i<Math.min(30,rows.length);i++){const map=mapHeader(rows[i]||[]);let score=Object.values(map).filter(x=>x>=0).length+(map.gstin>=0?3:0)+(map.invoice>=0?3:0)+(map.taxable>=0?2:0);if(score>best.score)best={index:i,score,map};}
 return best;
}
function records(sheet,header,map){
 const out=[];for(let i=header+1;i<sheet.rows.length;i++){
  const row=sheet.rows[i];if(!row||!row.some(v=>clean(v)!==''))continue;
  const get=id=>map[id]>=0?row[map[id]]:'';
  const section=clean(get('section'))||sheet.name;
  const r={source:sheet.name,line:i+1,gstin:gst(get('gstin')),name:clean(get('name')),invoice:clean(get('invoice')),date:isoDate(sheet.date1904&&typeof get('date')==='number'?get('date')+1462:get('date')),type:typeOf(get('type'),section),section,rawDate:clean(get('date')),pos:clean(get('pos')),rcm:clean(get('rcm')),availability:clean(get('availability')),reason:clean(get('reason')),recipient:gst(get('recipient')),rate:amount(clean(get('rate')).replace(/%$/,''))};
  r.invalidAmounts=[];r.missingTax=!['igst','cgst','sgst','cess'].some(f=>map[f]>=0&&clean(get(f))!=='');
  for(const f of ['taxable','igst','cgst','sgst','cess']){let n=amount(get(f));if(!Number.isFinite(n)){r.invalidAmounts.push(f);n=0;}r[f]=r.type==='Credit note'?-Math.abs(n):n;}
  if(r.type==='Credit note')r.rate=Math.abs(r.rate);
  r.tax=round(r.igst+r.cgst+r.sgst+r.cess);
  r.amended=/b2ba|cdnra|amend/i.test(section);
  out.push(r);
 }
 return out;
}
function quality(r){const issues=[];if(!r.gstin)issues.push('Missing supplier GSTIN');else if(!validGst(r.gstin))issues.push('Check GSTIN format');if(!r.invoice)issues.push('Missing document number');if(!r.date)issues.push('Missing or invalid date');if(r.invalidAmounts?.length)issues.push('Invalid amount: '+r.invalidAmounts.join(', '));if(r.missingTax)issues.push('No tax amounts supplied');if(r.type.includes('review'))issues.push('Confirm document type');if(r.amended)issues.push('Review amendment against original');return issues;}
function duplicateGroups(rows,tolerance=1,days=7){
 const results=rows.map(()=>[]),groups=new Map(),buckets=new Map();
 const add=(m,k,i)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(i);};
 rows.forEach((r,i)=>{if(r.gstin&&docKey(r.invoice))add(groups,[r.gstin,r.type,docKey(r.invoice)].join('|'),i);});
 let g=0;
 for(const list of groups.values())if(list.length>1){g++;const raw=new Set(list.map(i=>clean(rows[i].invoice).toUpperCase()));for(const i of list)results[i].push((raw.size===1?'Repeated document':'Normalised document number')+' · group '+g);}
 const width=Math.max(tolerance,0.01),bin=n=>Math.floor(n/width);
 rows.forEach((r,i)=>{if(r.gstin&&r.date&&r.taxable!==0)add(buckets,[r.gstin,r.type,bin(r.taxable),bin(r.tax)].join('|'),i);});
 const parent=rows.map((_,i)=>i),hit=new Set();
 const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
 for(let i=0;i<rows.length;i++){
  const r=rows[i];if(!r.gstin||!r.date||!r.taxable)continue;
  let candidates=[];
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
   const list=buckets.get([r.gstin,r.type,bin(r.taxable)+a,bin(r.tax)+b].join('|'))||[];
   if(list.length<=500)candidates.push(...list);
  }
  for(const j of candidates){if(j>=i)continue;const q=rows[j];if(docKey(r.invoice)!==docKey(q.invoice)&&Math.abs(dayDiff(r.date,q.date))<=days&&Math.abs(r.taxable-q.taxable)<=tolerance&&Math.abs(r.tax-q.tax)<=tolerance){parent[find(i)]=find(j);hit.add(i);hit.add(j);}}
 }
 const ids=new Map();for(const i of hit){const root=find(i);if(!ids.has(root))ids.set(root,++g);results[i].push('Similar value / date · group '+ids.get(root));}
 return results;
}
function editOne(a,b){if(!a||!b||Math.abs(a.length-b.length)>1)return false;if(a===b)return true;let i=0,j=0,n=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;}else{if(++n>1)return false;if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++;}}}return n+(a.length-i)+(b.length-j)<=1;}
function reconcile(book,portal,tol=1,dateTol=0){
 const idx=new Map(),bk=new Map(),vendors=new Map(),used=new Set(),ambiguous=new Set(),out=new Array(book.length);
 const add=(m,k,i)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(i);};
 const k=r=>[r.gstin,r.type,docKey(r.invoice)].join('|');
 const valueOK=(a,b)=>['taxable','igst','cgst','sgst','cess'].every(f=>Math.abs(a[f]-b[f])<=tol);
 const pair=(a,b,status,detail='')=>({book:a,portal:b,status,detail,delta:b?round(a.tax-b.tax):null});
 book.forEach((r,i)=>{if(r.gstin&&docKey(r.invoice))add(bk,k(r),i);});
 portal.forEach((r,i)=>{if(r.gstin&&docKey(r.invoice)){add(idx,k(r),i);add(vendors,r.gstin+'|'+r.type,i);}});
 book.forEach((a,i)=>{
  if(!a.gstin||!docKey(a.invoice)){out[i]=pair(a,null,'Incomplete key');return;}
  const candidates=idx.get(k(a))||[],duplicates=(bk.get(k(a))||[]).length>1;
  if(duplicates||candidates.length>1){candidates.forEach(j=>ambiguous.add(j));out[i]=pair(a,null,duplicates?'Duplicate in books':'Ambiguous 2B records','Review all records sharing this document key.');return;}
  if(candidates.length===1){const j=candidates[0],b=portal[j];used.add(j);
   const diff=dayDiff(a.date,b.date),dateOK=Number.isFinite(diff)&&Math.abs(diff)<=dateTol,valOK=valueOK(a,b);
   const issues=[...quality(a),...quality(b)];
   const status=a.amended||b.amended?'Amendment review':!valOK&&!dateOK?'Value and date mismatch':!valOK?'Value mismatch':!dateOK?'Date mismatch':issues.length?'Data review':clean(a.invoice).toUpperCase()!==clean(b.invoice).toUpperCase()?'Matched after formatting':'Matched';
   out[i]=pair(a,b,status,issues.join('; '));
  }
 });
 const suggestions=new Map(),claims=new Map();
 book.forEach((a,i)=>{if(out[i])return;const pool=vendors.get(a.gstin+'|'+a.type)||[];
  const candidates=pool.length>2000?[]:pool.filter(j=>!used.has(j)&&!ambiguous.has(j)&&editOne(docKey(a.invoice),docKey(portal[j].invoice))&&valueOK(a,portal[j]));
  suggestions.set(i,candidates);for(const j of candidates)claims.set(j,(claims.get(j)||0)+1);
 });
 book.forEach((a,i)=>{if(out[i])return;const c=suggestions.get(i)||[];
  if(c.length===1&&claims.get(c[0])===1){const j=c[0];used.add(j);out[i]=pair(a,portal[j],'Possible match','Confirm document number and date manually.');}
  else if(c.length){c.forEach(j=>ambiguous.add(j));out[i]=pair(a,null,'Ambiguous possible match','Multiple potential matches require review.');}
  else out[i]=pair(a,null,'Books only',(vendors.get(a.gstin+'|'+a.type)||[]).length>2000?'Large supplier group. Check for near matches manually.':'');
 });
 portal.forEach((b,i)=>{if(!used.has(i))out.push({book:null,portal:b,status:ambiguous.has(i)?'Ambiguous 2B record':'2B only',detail:quality(b).join('; '),delta:round(-b.tax)});});
 return out;
}
const enc=new TextEncoder(),dec=new TextDecoder();
function parseCSV(s){
 s=String(s).replace(/^\uFEFF/,'');const sample=s.split(/\r?\n/,1)[0];const count=c=>(sample.match(new RegExp(c==='\t'?'\t':c,'g'))||[]).length;
 const delim=['\t',';',','].sort((a,b)=>count(b)-count(a))[0];let rows=[],row=[],v='',quoted=false;
 for(let i=0;i<s.length;i++){const c=s[i];if(quoted){if(c==='"'&&s[i+1]==='"'){v+='"';i++;}else if(c==='"')quoted=false;else v+=c;}else if(c==='"'&&v==='')quoted=true;else if(c===delim){row.push(v);v='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(v);rows.push(row);row=[];v='';}else v+=c;if(rows.length>120000)throw Error('Too many rows. Split the file into smaller periods.');}
 if(quoted)throw Error('CSV contains an unclosed quoted field.');
 if(v!==''||row.length){row.push(v);rows.push(row);}return rows;
}
function unzip(bytes){
 const a=new Uint8Array(bytes),v=new DataView(a.buffer,a.byteOffset,a.byteLength);let e=-1;
 for(let i=a.length-22;i>=Math.max(0,a.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){e=i;break;}
 if(e<0)throw Error('This is not a supported XLSX archive.');
 const n=v.getUint16(e+10,true),start=v.getUint32(e+16,true);if(n>2000||start>=a.length)throw Error('Workbook archive is too large.');
 const entries=new Map();let p=start,expanded=0;
 for(let i=0;i<n;i++){if(p+46>a.length||v.getUint32(p,true)!==0x02014b50)throw Error('Invalid workbook directory.');
  const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),compressed=v.getUint32(p+20,true),size=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),off=v.getUint32(p+42,true);
  if(p+46+nl+xl+cl>a.length)throw Error('Invalid workbook directory.');
  const name=dec.decode(a.slice(p+46,p+46+nl));entries.set(name,{flags,method,compressed,size,off});p+=46+nl+xl+cl;
 }
 async function read(name){const z=entries.get(name);if(!z)throw Error('Missing workbook part '+name);if(z.flags&1||z.size>80000000||z.compressed>a.length||z.off+30>a.length)throw Error('Encrypted or oversized workbook part.');
  expanded+=z.size;if(expanded>150000000)throw Error('Expanded workbook exceeds 150 MB. Split the file first.');
  const off=z.off+30+v.getUint16(z.off+26,true)+v.getUint16(z.off+28,true);if(off+z.compressed>a.length)throw Error('Invalid workbook part.');
  const chunk=a.slice(off,off+z.compressed);if(z.method===0)return dec.decode(chunk);if(z.method!==8||typeof DecompressionStream==='undefined')throw Error('This browser cannot decompress XLSX. Export as CSV instead.');
  const reader=new Blob([chunk]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();let parts=[],len=0;
  while(true){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>80000000||len>z.size+1024){await reader.cancel();throw Error('Workbook part exceeds the size limit.');}parts.push(value);}
  const out=new Uint8Array(len);let pos=0;for(const b of parts){out.set(b,pos);pos+=b.length;}return dec.decode(out);
 }return {entries,read};
}
function xml(s){const doc=new DOMParser().parseFromString(s,'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid workbook XML.');return doc;}
const els=(node,tag)=>Array.from(node.getElementsByTagNameNS('*',tag));
function colIndex(ref){const m=String(ref).match(/^[A-Z]+/i);if(!m)return 0;let n=0;for(const c of m[0].toUpperCase())n=n*26+c.charCodeAt(0)-64;return n-1;}
async function readXlsx(buffer){
 const z=unzip(buffer),wb=xml(await z.read('xl/workbook.xml')),rels=xml(await z.read('xl/_rels/workbook.xml.rels'));
 const targets=new Map(els(rels,'Relationship').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
 let strings=[];if(z.entries.has('xl/sharedStrings.xml')){const sd=xml(await z.read('xl/sharedStrings.xml'));strings=els(sd,'si').map(si=>els(si,'t').map(t=>t.textContent).join(''));}
 const date1904=['1','true'].includes(els(wb,'workbookPr')[0]?.getAttribute('date1904'));
 const sheets=els(wb,'sheet');if(sheets.length>40)throw Error('Workbook has more than 40 sheets. Split the file first.');
 let result=[],total=0;
 for(const s of sheets){const id=s.getAttribute('r:id')||s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');let target=targets.get(id);if(!target)continue;
  target=target.startsWith('/')?target.slice(1):'xl/'+target;target=target.replace(/\/\.\//g,'/');if(!/^xl\/worksheets\/[^/]+\.xml$/.test(target))continue;
  const doc=xml(await z.read(target));const rows=[];
  for(const row of els(doc,'row')){let values=[];for(const c of els(row,'c')){const ix=colIndex(c.getAttribute('r'));if(ix>300)continue;const t=c.getAttribute('t'),v=els(c,'v')[0]?.textContent??'';let val=t==='s'?(strings[Number(v)]??''):t==='inlineStr'?els(c,'t').map(x=>x.textContent).join(''):t==='str'||t==='e'?v:t==='b'?v==='1':v!==''&&Number.isFinite(Number(v))?Number(v):v;values[ix]=val;}
   const rowNum=Number(row.getAttribute('r'))||rows.length+1;
   if(rowNum>120000)throw Error('Worksheet exceeds 120,000 rows. Split the file first.');
   while(rows.length<rowNum-1)rows.push([]);
   if(values.some(x=>clean(x)!==''))rows.push(values);else rows.push([]);
   if(++total>120000)throw Error('Workbook exceeds 120,000 rows. Split the file first.');
  }
  if(rows.some(r=>r.length))result.push({name:s.getAttribute('name')||'Sheet',rows,date1904});
 }
 if(!result.length)throw Error('No readable worksheets found.');return result;
}
function jsonSheets(data){
 if(Array.isArray(data))return [{name:'JSON records',rows:objectsToRows(data)}];
 const doc=data?.data?.docdata||data?.docdata||data?.data||data;
 if(Array.isArray(doc))return [{name:'JSON records',rows:objectsToRows(doc)}];
 const sheets=[];
 for(const section of ['b2b','b2ba','cdnr','cdnra','isd']){
  if(!Array.isArray(doc?.[section]))continue;const rows=[['Supplier GSTIN','Supplier name','Invoice number','Invoice date','Document type','Taxable value','IGST','CGST','SGST','Cess','Place of supply','Reverse charge','ITC availability','Reason','Source section']];
  for(const supplier of doc[section]){const list=supplier.inv||supplier.nt||supplier.doclist||supplier.docs||[];
   for(const d of list){let typ=section.startsWith('cdnr')?(d.typ||d.ntty||'Note – review'):'Invoice';
    rows.push([supplier.ctin||supplier.gstin||d.ctin||'',supplier.trdnm||supplier.lglnt||supplier.name||'',d.inum||d.nt_num||d.num||d.docnum||'',d.idt||d.nt_dt||d.dt||d.docdt||'',typ,d.txval??0,d.iamt??0,d.camt??0,d.samt??0,d.csamt??0,d.pos||'',d.rchrg||'',d.itcavl||'',d.rsn||'',section]);
   }
  }
  if(rows.length>1)sheets.push({name:section.toUpperCase(),rows});
 }
 if(!sheets.length)throw Error('JSON format not recognised. Use a GSTR-2B JSON with B2B/CDNR/ISD sections or an array of records.');
 return sheets;
}
function objectsToRows(arr){if(!arr.length||typeof arr[0]!=='object')throw Error('JSON must contain an array of records.');const keys=[...new Set(arr.slice(0,100).flatMap(x=>Object.keys(x)))];return [keys,...arr.map(x=>keys.map(k=>typeof x[k]==='object'?'':x[k]??''))];}
async function readFile(file){
 if(file.size>35000000)throw Error('File exceeds 35 MB. Split it by period.');
 const ext=file.name.split('.').pop().toLowerCase();
 if(ext==='xlsx')return {sheets:await readXlsx(await file.arrayBuffer()),note:''};
 const text=await file.text();
 if(ext==='csv'||ext==='tsv')return {sheets:[{name:file.name,rows:parseCSV(text)}],note:''};
 if(ext==='json'){let parsed;try{parsed=JSON.parse(text);}catch(e){throw Error('Invalid JSON file.');}const sheets=jsonSheets(parsed);return {sheets,note:'JSON support covers B2B, B2BA, CDNR, CDNRA and ISD. Check other sections in the original file separately.'};}
 throw Error('Use XLSX, CSV, TSV or supported GSTR-2B JSON. Convert legacy XLS to XLSX first.');
}
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0;});
function crc32(a){let c=0xffffffff;for(const b of a)c=(c>>>8)^crcTable[(c^b)&255];return (c^0xffffffff)>>>0;}
function zip(files){
 let parts=[],central=[],offset=0;const put=(v,n)=>{const b=new Uint8Array(n),d=new DataView(b.buffer);if(n===2)d.setUint16(0,v,true);else d.setUint32(0,v,true);return b;};
 for(const [name,data] of files){const nm=enc.encode(name),body=enc.encode(data),crc=crc32(body);
  const local=[put(0x04034b50,4),put(20,2),put(0x800,2),put(0,2),put(0,2),put(0,2),put(crc,4),put(body.length,4),put(body.length,4),put(nm.length,2),put(0,2),nm,body];
  const cd=[put(0x02014b50,4),put(20,2),put(20,2),put(0x800,2),put(0,2),put(0,2),put(0,2),put(crc,4),put(body.length,4),put(body.length,4),put(nm.length,2),put(0,2),put(0,2),put(0,2),put(0,2),put(0,4),put(offset,4),nm];
  parts.push(...local);central.push(...cd);offset+=local.reduce((n,b)=>n+b.length,0);
 }
 const clen=central.reduce((n,b)=>n+b.length,0);const end=[put(0x06054b50,4),put(0,2),put(0,2),put(files.length,2),put(files.length,2),put(clen,4),put(offset,4),put(0,2)];
 return new Blob([...parts,...central,...end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const escapeXml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
function colName(i){let s='';for(i++;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;}
function workbook(sheets){
 const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const names=sheets.map((s,i)=>String(s.name||'Sheet '+(i+1)).replace(/[\[\]:*?/\\]/g,' ').slice(0,31)||'Sheet '+(i+1));
 const files=[['[Content_Types].xml',head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>'],
 ['_rels/.rels',head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
 ['xl/workbook.xml',head+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+names.map((n,i)=>'<sheet name="'+escapeXml(n)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>'],
 ['xl/_rels/workbook.xml.rels',head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'</Relationships>']];
 sheets.forEach((s,i)=>{const rows=[s.columns,...s.rows];const body=rows.map((r,ri)=>'<row r="'+(ri+1)+'">'+r.map((v,ci)=>{const ref=colName(ci)+(ri+1);return typeof v==='number'&&Number.isFinite(v)?'<c r="'+ref+'"><v>'+v+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+escapeXml(String(v??'').slice(0,32767))+'</t></is></c>';}).join('')+'</row>').join('');
 files.push(['xl/worksheets/sheet'+(i+1)+'.xml',head+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>'+body+'</sheetData>'+(s.columns.length?'<autoFilter ref="A1:'+colName(s.columns.length-1)+Math.max(1,rows.length)+'"/>':'')+'</worksheet>']);
 });return zip(files);
}
function totals(rows){const t={taxable:0,igst:0,cgst:0,sgst:0,cess:0,tax:0};rows.forEach(r=>Object.keys(t).forEach(k=>t[k]+=r[k]||0));Object.keys(t).forEach(k=>t[k]=round(t[k]));return t;}
return {fields,clean,key,docKey,gst,validGst,amount,round,isoDate,dayDiff,typeOf,mapHeader,headerGuess,records,quality,editOne,duplicateGroups,reconcile,parseCSV,readFile,readXlsx,jsonSheets,workbook,totals};
});
