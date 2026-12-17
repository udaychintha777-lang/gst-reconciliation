(function(){
'use strict';
const C=window.GstProCore,root=document.getElementById('pro-app'),tool=document.body.dataset.tool;
if(!C||!root)return;
const config={
 '2b':{sources:['GSTR-2B statement'],task:'Review GSTR-2B',intro:'Upload a portal XLSX or supported 2B JSON, or a CSV export. Review the detected sheets and columns before analysis.'},
 purchase:{sources:['Purchase register'],task:'Analyze purchase register',intro:'Upload the purchase register. Map the invoice, tax and optional rate fields to identify records needing review.'},
 mismatch:{sources:['Purchase register','GSTR-2B statement'],task:'Compare records',intro:'Upload both sources and verify their column mappings. Matches are proposed using supplier GSTIN, document type, number, date and amounts.'},
 '3b':{sources:['ITC working register'],task:'Prepare working',intro:'Upload invoice-level ITC data, then classify each row for Table 4. The tool does not decide eligibility for you.'},
 duplicate:{sources:['Purchase or sales register'],task:'Check duplicates',intro:'Upload invoice data and review repeated document numbers and similar-value records. Findings are suggestions for investigation.'}
}[tool];
if(!config)return;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'₹'+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:2,minimumFractionDigits:2});
const el=id=>document.getElementById(id);
const sources=config.sources.map(()=>({sheets:[],configs:[],generation:0,note:''}));
let results=[],page=0,filtered=[],selected=new Set(),ran=false,reviewIndex=-1,workCompare={};
const A=['Unreviewed','4A(1) Import of goods','4A(2) Import of services','4A(3) Reverse charge','4A(4) ISD','4A(5) Other ITC','No 4A entry','Exclude'];
const B=['None','4B(1) Permanent reversal','4B(2) Other reversal'];
const reviewStates=['Unreviewed','Checked','Follow up','Resolved'];
const fieldLabels=['gstin','name','invoice','date','type','taxable','igst','cgst','sgst','cess','rate','pos','rcm','availability','reason','section','recipient'];
const taxFields=['igst','cgst','sgst','cess'];
const templateFields=['Supplier GSTIN','Supplier name','Invoice number','Invoice date','Document type','Taxable value','IGST','CGST','SGST','Cess','Tax rate','Place of supply','Reverse charge','ITC availability','Reason','Recipient GSTIN'];
const demoRows=[
 ['36ABCDE1234F1Z5','Example supplier A','INV-101','05-04-2026','Invoice',10000,1800,0,0,0,18,'36','N','Available','','36ABCDE1234F1Z5'],
 ['27ABCDE1234F1Z4','Example supplier B','B-45','08-04-2026','Invoice',5000,0,450,450,0,18,'27','N','Available','','36ABCDE1234F1Z5'],
 ['36ABCDE1234F1Z5','Example supplier A','INV-101','05-04-2026','Invoice',10000,1800,0,0,0,18,'36','N','Available','','36ABCDE1234F1Z5'],
 ['29ABCDE1234F1Z2','Example supplier C','CN-9','12-04-2026','Credit note',800,144,0,0,0,18,'36','N','Available','','36ABCDE1234F1Z5'],
 ['27ABCDE1234F1Z4','Example supplier B','B-46','19-04-2026','Invoice',2000,0,180,180,0,18,'27','N','Not available','Review status','36ABCDE1234F1Z5']
];
function event(name){if(typeof window.gtag==='function')window.gtag('event',name,{tool_name:tool});}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);}
function excel(sheets,name){download(C.workbook(sheets),name+'.xlsx');}
function template(){excel([{name:'Input',columns:templateFields,rows:[]},{name:'Instructions',columns:['Field','Guidance'],rows:[['Required','Supplier GSTIN, invoice number, invoice date and applicable tax heads'],['Document type','Invoice, Credit note or Debit note'],['Amounts','Enter numeric amounts. Credit notes are treated as negative.'],['Use','Enter data in Input, then upload the workbook. Select only data sheets if needed.']]}],'GST_'+tool+'_Input_Template');}
root.innerHTML=`
<section class="panel">
 <span class="step">Step 1 · Source files</span><h2>Upload and map data</h2>
 <p class="muted">${esc(config.intro)}</p>
 <div class="${sources.length>1?'grid2':''}">${config.sources.map((s,i)=>`<div class="field"><label for="file-${i}">${esc(s)}</label><input type="file" id="file-${i}" accept=".xlsx,.csv,.tsv,.json"><span class="hint">XLSX, CSV or TSV${i===1||tool==='2b'?' · supported 2B JSON also accepted':''} · up to 35 MB</span><div id="map-${i}"></div></div>`).join('')}</div>
 <div class="actions"><button class="btn" id="template">Download input template</button><button class="btn" id="sample">Try sample data</button></div>
 <p class="hint">Data stays in this browser session. Close or refresh the page to clear it. Legacy XLS and password-protected workbooks are unsupported. Store invoice numbers as text to preserve leading zeros. Map document type for credit and debit notes.</p>
</section>
<section class="panel">
 <span class="step">Step 2 · Review settings</span><h2>Analysis settings</h2>
 <div id="settings"></div>
 <div class="actions"><button class="btn primary" id="run">${esc(config.task)}</button><button class="btn" id="reset">Clear session</button></div>
 <div class="notice error" id="error" role="alert" hidden></div>
</section>
<section class="panel" id="results" hidden>
 <span class="step">Step 3 · Workpaper</span><div class="result-heading"><h2>Analysis results</h2><div class="actions"><button class="btn primary" id="export">Download Excel report</button><button class="btn" id="csv">Download detail CSV</button></div></div>
 <div id="metrics" class="grid4"></div><div id="result-note"></div><div id="summary-area"></div>
 <div class="result-heading" style="margin-top:20px"><h3>Invoice review</h3><span class="hint" id="count"></span></div>
 <div class="table-actions"><input type="search" id="search" placeholder="Search results" aria-label="Search results"><select id="filter" aria-label="Filter results"></select></div>
 ${tool==='3b'?`<div class="table-actions"><select id="bulk-category" aria-label="Bulk Table 4A category">${A.slice(1).map(x=>`<option>${esc(x)}</option>`).join('')}</select><button class="btn" id="bulk">Apply category to selected</button><button class="btn" id="select-page">Select visible</button><button class="btn" id="clear-selection">Clear selection</button><span class="hint" id="selection-count">0 selected</span></div>`:''}
 <div class="table-wrap"><table><thead id="thead"></thead><tbody id="tbody"></tbody></table></div>
 <div class="pager"><button class="btn" id="prev">Previous</button><span id="page-info" class="hint"></span><button class="btn" id="next">Next</button></div>
</section>
<dialog id="review-dialog"><form class="review-form" id="review-form"><h2>Review record</h2><p id="review-caption" class="hint"></p><div id="review-evidence"></div>
 ${tool==='3b'?`<div class="field"><label for="review-category">Table 4A classification</label><select id="review-category">${A.map(x=>`<option>${esc(x)}</option>`).join('')}</select></div>
 <div class="field"><label for="review-reversal">Table 4B reversal</label><select id="review-reversal">${B.map(x=>`<option>${esc(x)}</option>`).join('')}</select></div>
 <div class="field"><label for="review-reversal-pct">Reversal share of this record (%)</label><input type="number" id="review-reversal-pct" min="0" max="100" step="0.01" value="100"><span class="hint">Split the source row if different tax heads need different reversal shares.</span></div>
 <label class="checkline"><input type="checkbox" id="review-reclaimed">Also disclose reclaim in 4D(1), included in 4A(5)</label>
 <label class="checkline"><input type="checkbox" id="review-d2">Disclose as 4D(2) only, where applicable</label>`:''}
 <div class="field"><label for="review-status">Review status</label><select id="review-status">${reviewStates.map(x=>`<option>${esc(x)}</option>`).join('')}</select></div>
 <div class="field"><label for="review-notes">Reviewer notes</label><textarea id="review-notes" rows="3" maxlength="2000"></textarea></div>
 <div id="review-error" class="notice error" hidden></div><div class="actions"><button class="btn primary" type="submit">Save review</button><button class="btn" id="cancel-review" type="button">Cancel</button></div></form></dialog>`;
const settings=el('settings');
if(tool==='mismatch')settings.innerHTML=`<div class="grid2"><div class="field"><label for="tolerance">Amount tolerance (₹ per field)</label><input id="tolerance" type="number" min="0" max="100000" step="0.01" value="1"></div><div class="field"><label for="date-tol">Date tolerance (days)</label><input id="date-tol" type="number" min="0" max="31" step="1" value="0"></div></div><p class="hint">Possible matches use a one-character document-number difference and comparable amounts. Amendments and duplicates need manual review.</p>`;
else if(tool==='duplicate'||tool==='purchase')settings.innerHTML=`<div class="grid2"><div class="field"><label for="tolerance">Amount tolerance (₹)</label><input id="tolerance" type="number" min="0" max="100000" step="0.01" value="1"></div><div class="field"><label for="date-tol">Similar-invoice window (days)</label><input id="date-tol" type="number" min="0" max="365" step="1" value="7"></div></div>`;
else if(tool==='3b')settings.innerHTML=`<div class="notice info">Classify each record into the appropriate 4A category and, if applicable, a 4B reversal. A reclaim in 4D(1) is also included in 4A(5). Review 4D(2) separately. Unreviewed rows are excluded from the proposed totals.</div>
 <h3>Compare with filed 4C (optional)</h3><div class="grid4">${taxFields.map(f=>`<div class="field"><label for="filed-${f}">Filed ${f.toUpperCase()} (₹)</label><input id="filed-${f}" type="number" step="0.01" placeholder="Not entered"></div>`).join('')}</div>`;
else settings.innerHTML='<p class="hint">The analysis uses the selected source labels. GSTR-2B availability is a review indicator and does not establish legal eligibility.</p>';
function invalidate(){ran=false;results=[];selected.clear();el('results').hidden=true;el('error').hidden=true;}
function initSheets(i,sheets,note=''){
 const st=sources[i];st.sheets=sheets;st.note=note;
 st.configs=sheets.map(s=>{const g=C.headerGuess(s.rows);return {header:g.index,map:g.map,include:g.map.gstin>=0&&g.map.invoice>=0};});
 if(!st.configs.some(c=>c.include)&&st.configs.length)st.configs[0].include=true;
 renderMapping(i);
}
function renderMapping(i){
 const st=sources[i],box=el('map-'+i);
 if(!st.sheets.length){box.innerHTML='';return;}
 box.innerHTML='<p class="hint">Expand a sheet to review its header and column mapping.</p>'+(st.note?`<div class="notice info">${esc(st.note)}</div>`:'')+
 st.sheets.map((sheet,j)=>{
  const cfg=st.configs[j],row=sheet.rows[cfg.header]||[];
  const options=(id)=>'<option value="-1">Not mapped</option>'+row.map((v,k)=>`<option value="${k}" ${cfg.map[id]===k?'selected':''}>${esc(String.fromCharCode(65+k%26)+(k>=26?' ['+(k+1)+']':'')+' · '+String(v||'Blank').slice(0,55))}</option>`).join('');
  return `<details class="sheet-config"><summary>${esc(sheet.name)} · ${sheet.rows.length.toLocaleString()} rows · <span data-inclusion-label="${j}">${cfg.include?'Included':'Excluded'}</span></summary>
  <div class="sheet-line"><label class="checkline"><input type="checkbox" data-sheet-include="${j}" ${cfg.include?'checked':''}> Include sheet</label><label>Header row <input type="number" min="1" max="${sheet.rows.length}" value="${cfg.header+1}" data-sheet-header="${j}"></label></div>
  <div class="map-grid">${C.fields.filter(f=>fieldLabels.includes(f.id)).map(f=>`<label>${esc(f.label)}<select data-sheet-field="${j}" data-field="${f.id}">${options(f.id)}</select></label>`).join('')}</div>
  <div class="preview"><table><tbody>${sheet.rows.slice(cfg.header,cfg.header+4).map(r=>'<tr>'+row.map((_,k)=>'<td>'+esc(r[k]??'')+'</td>').join('')+'</tr>').join('')}</tbody></table></div></details>`;
 }).join('');
 box.onchange=e=>{
  const t=e.target,st=sources[i];
  if(t.dataset.sheetInclude!==undefined){const j=+t.dataset.sheetInclude;st.configs[j].include=t.checked;const label=box.querySelector('[data-inclusion-label="'+j+'"]');if(label)label.textContent=t.checked?'Included':'Excluded';}
  if(t.dataset.sheetHeader!==undefined){const j=+t.dataset.sheetHeader,h=Number(t.value)-1;if(!Number.isInteger(h)||h<0||h>=st.sheets[j].rows.length){renderMapping(i);return;}st.configs[j].header=h;st.configs[j].map=C.mapHeader(st.sheets[j].rows[h]);renderMapping(i);}
  if(t.dataset.sheetField!==undefined)st.configs[+t.dataset.sheetField].map[t.dataset.field]=Number(t.value);
  invalidate();
 };
}
config.sources.forEach((_,i)=>el('file-'+i).addEventListener('change',async e=>{
 const file=e.target.files[0],st=sources[i],gen=++st.generation;st.sheets=[];st.configs=[];st.note='';invalidate();renderMapping(i);
 if(!file)return;el('map-'+i).innerHTML='<p class="hint">Reading file…</p>';
 try{const data=await C.readFile(file);if(gen!==st.generation)return;initSheets(i,data.sheets,data.note);}
 catch(err){if(gen===st.generation){el('map-'+i).innerHTML='';showError(err.message);}}
}));
function showError(msg){el('error').textContent=msg;el('error').hidden=false;}
function sourceRows(i){
 const st=sources[i];if(!st.sheets.length)throw Error('Upload '+config.sources[i]+'.');
 const chosen=st.configs.map((c,j)=>({c,j})).filter(x=>x.c.include);if(!chosen.length)throw Error('Include at least one sheet for '+config.sources[i]+'.');
 let rows=[];
 for(const {c,j} of chosen){
  if(c.map.gstin<0||c.map.invoice<0)throw Error('Map supplier GSTIN and invoice number in '+st.sheets[j].name+'.');
  if(tool!=='duplicate'&&!taxFields.some(f=>c.map[f]>=0))throw Error('Map at least one tax column in '+st.sheets[j].name+'.');
  if((tool==='mismatch'||tool==='duplicate')&&c.map.date<0)throw Error('Map the document date in '+st.sheets[j].name+'.');
  for(const row of C.records(st.sheets[j],c.header,c.map))rows.push(row);
 }
 if(!rows.length)throw Error('No data rows in '+config.sources[i]+'.');return rows;
}
function options(){
 const tol=el('tolerance')?Number(el('tolerance').value):1,days=el('date-tol')?Number(el('date-tol').value):0;
 if(!Number.isFinite(tol)||tol<0||tol>100000||!Number.isInteger(days)||days<0||days>(tool==='mismatch'?31:365))throw Error('Enter valid tolerance values.');
 return {tol,days};
}
function baseResult(r,status,issues=[]){return {base:r,status,issues:[...new Set(issues)],review:'Unreviewed',notes:'',category:'Unreviewed',reversal:'None',reversalPct:100,reclaimed:false,d2:false};}
function analyze(){
 invalidate();try{
  const rows=sourceRows(0),{tol,days}=options();
  if(tool==='mismatch'){
   const portal=sourceRows(1);
   results=C.reconcile(rows,portal,tol,days).map(x=>({...baseResult(x.book||x.portal,x.status,x.detail?[x.detail]:[]),book:x.book,portal:x.portal,delta:x.delta}));
  }else{
   const dup=(tool==='duplicate'||tool==='purchase'||tool==='2b')?C.duplicateGroups(rows,tol,days):rows.map(()=>[]);
   results=rows.map((r,i)=>{
    const issues=C.quality(r),flags=dup[i];
    if(flags.length)issues.push(...flags);
    if(tool==='purchase'){
     if(r.igst!==0&&(r.cgst!==0||r.sgst!==0))issues.push('IGST and CGST/SGST both present');
     if(Math.abs(r.cgst-r.sgst)>tol)issues.push('CGST and SGST differ');
     if(Number.isFinite(r.rate)&&r.rate>0&&Math.abs(Math.abs(r.taxable)*r.rate/100-Math.abs(r.igst+r.cgst+r.sgst))>tol)issues.push('Tax differs from entered rate');
     if(r.recipient&&C.validGst(r.recipient)&&C.validGst(r.gstin)&&r.recipient.slice(0,2)===r.gstin.slice(0,2)&&r.igst!==0)issues.push('Check place of supply for IGST');
    }
    if(tool==='2b'){
     if(/^(n|no|not available|ineligible|no\b)/i.test(r.availability))issues.push('Source marks ITC unavailable');
     if(/^(y|yes|true|1)$/i.test(r.rcm))issues.push('Reverse charge review');
    }
    if(tool==='3b'&&r.tax<0)issues.push('Check credit-note sign and Table 4 treatment');
    const status=tool==='3b'?'Awaiting classification':issues.length?'Review required':'No flags found';
    return baseResult(r,status,issues);
   });
  }
  page=0;el('search').value='';ran=true;el('results').hidden=false;renderAll();event('gst_tool_analyzed');el('results').scrollIntoView({behavior:'smooth',block:'start'});
 }catch(err){showError(err.message);}
}
function groupSummary(){
 const map=new Map();
 for(const x of results){const r=x.base;if(!r)continue;const k=r.gstin||'(missing GSTIN)';if(!map.has(k))map.set(k,{gstin:k,name:r.name,count:0,flagged:0,taxable:0,igst:0,cgst:0,sgst:0,cess:0,tax:0});
  const g=map.get(k);g.count++;if(x.issues.length||x.status==='Review required')g.flagged++;
  for(const f of ['taxable',...taxFields,'tax'])g[f]+=r[f]||0;
 }
 return [...map.values()].sort((a,b)=>Math.abs(b.tax)-Math.abs(a.tax)).map(g=>({...g,...Object.fromEntries(['taxable',...taxFields,'tax'].map(f=>[f,C.round(g[f])]))}));
}
function groupBreakdown(){
 const breakdown=new Map();
 for(const x of results){const r=x.base;const label=tool==='2b'?[r.section||'Unspecified section',r.availability||'Unspecified availability',/^(y|yes|true|1)$/i.test(r.rcm)?'RCM':'Other / unspecified'].join(' · '):Number.isFinite(r.rate)&&r.rate>0?r.rate+'%':'Rate not supplied';
  if(!breakdown.has(label))breakdown.set(label,{label,count:0,taxable:0,tax:0});const v=breakdown.get(label);v.count++;v.taxable+=r.taxable;v.tax+=r.tax;
 }
 return [...breakdown.values()].map(r=>({...r,taxable:C.round(r.taxable),tax:C.round(r.tax)}));
}
function workTable(){
 const labels=[...A.slice(1,6),...B.slice(1),'4C Net ITC','4D(1) Reclaimed','4D(2) Other unavailable'];
 const map=Object.fromEntries(labels.map(l=>[l,{igst:0,cgst:0,sgst:0,cess:0}]));
 const plus=(label,r,n=1)=>{if(map[label])taxFields.forEach(f=>map[label][f]+=n*r[f]);};
 for(const x of results){
  if(x.category==='Unreviewed'||x.category==='Exclude')continue;
  plus(x.category,x.base);if(x.reversal!=='None')plus(x.reversal,x.base,(x.reversalPct??100)/100);
  if(x.reclaimed&&x.category==='4A(5) Other ITC')plus('4D(1) Reclaimed',x.base);
  if(x.d2)plus('4D(2) Other unavailable',x.base);
 }
 for(const f of taxFields){let n=0;A.slice(1,6).forEach(l=>n+=map[l][f]);B.slice(1).forEach(l=>n-=map[l][f]);map['4C Net ITC'][f]=n;}
 return labels.map(label=>({label,...Object.fromEntries(taxFields.map(f=>[f,C.round(map[label][f])]))}));
}
function metric(label,value){return `<div class="metric"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`;}
function table(cols,rows,limit=Infinity){return '<div class="table-wrap"><table><thead><tr>'+cols.map(c=>'<th>'+esc(c.label)+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(0,limit).map(r=>'<tr>'+cols.map(c=>'<td>'+esc(c.format?c.format(r[c.id]):r[c.id])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';}
function renderSummary(){
 const summary=el('summary-area'),note=el('result-note'),t=C.totals(results.map(x=>x.base).filter(Boolean));
 if(tool==='3b'){
  const w=workTable(),net=w.find(x=>x.label==='4C Net ITC');
  el('metrics').innerHTML=metric('Input records',results.length.toLocaleString('en-IN'))+metric('Unreviewed',results.filter(x=>x.category==='Unreviewed').length.toLocaleString('en-IN'))+metric('Classified / excluded',results.filter(x=>x.category!=='Unreviewed').length.toLocaleString('en-IN'))+metric('Proposed 4C',money(taxFields.reduce((n,f)=>n+net[f],0)));
  note.innerHTML='<div class="notice info">Totals include only reviewed classifications. Check the portal’s auto-populated values and supporting records before filing.</div>';
  summary.innerHTML='<h3>Table 4 working</h3>'+table([{id:'label',label:'Table' },...taxFields.map(f=>({id:f,label:f.toUpperCase(),format:money}))],w);
  const cmp=taxFields.filter(f=>el('filed-'+f).value!=='').map(f=>({head:f.toUpperCase(),proposed:net[f],filed:Number(el('filed-'+f).value),difference:C.round(net[f]-Number(el('filed-'+f).value))}));
  workCompare=cmp;
  if(cmp.length)summary.innerHTML+='<h3 style="margin-top:14px">4C comparison</h3>'+table([{id:'head',label:'Tax head'},{id:'proposed',label:'Proposed',format:money},{id:'filed',label:'Filed',format:money},{id:'difference',label:'Difference',format:money}],cmp);
  return;
 }
 if(tool==='mismatch'){
  const counts={};results.forEach(x=>counts[x.status]=(counts[x.status]||0)+1);
  el('metrics').innerHTML=metric('Comparison rows',results.length.toLocaleString('en-IN'))+metric('Matched',((counts.Matched||0)+(counts['Matched after formatting']||0)).toLocaleString('en-IN'))+metric('Books only',counts['Books only']||0)+metric('2B only',counts['2B only']||0);
  note.innerHTML='<div class="notice info">Possible matches, amendments and ambiguous records require manual confirmation. A match does not establish ITC eligibility.</div>';
  summary.innerHTML='<h3>Result breakdown</h3>'+table([{id:'status',label:'Status'},{id:'count',label:'Records'}],Object.entries(counts).map(([status,count])=>({status,count})));return;
 }
 const flagged=results.filter(x=>x.issues.length).length;
 el('metrics').innerHTML=metric('Records',results.length.toLocaleString('en-IN'))+metric('Taxable value',money(t.taxable))+metric('Total tax',money(t.tax))+metric('Records flagged',flagged.toLocaleString('en-IN'));
 note.innerHTML=tool==='duplicate'?'<div class="notice info">Repeated numbers and similar values can be legitimate. Review the original documents before taking action. Large groups above 500 records are checked for repeated numbers only.</div>':tool==='2b'?'<div class="notice info">Source sections and availability are reported as supplied. Review amendments, credit notes and reverse-charge records separately.</div>':'<div class="notice info">Flags identify records to review. Tax-rate and place-of-supply checks use the mapped fields and cannot determine statutory eligibility.</div>';
 const breakdownRows=groupBreakdown();
 summary.innerHTML='<h3>'+(tool==='2b'?'Section and availability breakdown':'Tax rate breakdown')+'</h3>'+table([{id:'label',label:'Group'},{id:'count',label:'Records'},{id:'taxable',label:'Taxable',format:money},{id:'tax',label:'Tax',format:money}],breakdownRows,100);
 const g=groupSummary();summary.innerHTML+='<h3 style="margin-top:18px">Supplier summary</h3>'+table([{id:'gstin',label:'GSTIN'},{id:'name',label:'Supplier'},{id:'count',label:'Records'},{id:'flagged',label:'Flagged'},{id:'taxable',label:'Taxable',format:money},{id:'tax',label:'Tax',format:money}],g,100)+(g.length>100?'<p class="hint">Showing first 100 suppliers. Download Excel for all suppliers.</p>':'');
}
function renderAll(){
 renderSummary();const f=el('filter'),old=f.value;
 const values=[...new Set(results.map(x=>tool==='3b'?x.category:x.status))].sort();
 f.innerHTML='<option value="">All '+(tool==='3b'?'categories':'statuses')+'</option>'+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');
 if(values.includes(old))f.value=old;renderRows();
}
function renderRows(){
 const query=el('search').value.trim().toLowerCase(),filter=el('filter').value;
 filtered=results.map((x,i)=>({x,i})).filter(({x})=>(!filter||(tool==='3b'?x.category:x.status)===filter)&&(!query||JSON.stringify(x).toLowerCase().includes(query)));
 const max=Math.max(1,Math.ceil(filtered.length/40));page=Math.min(page,max-1);
 const part=filtered.slice(page*40,page*40+40);
 let heads=tool==='mismatch'?['Book invoice','2B invoice','Supplier GSTIN','Status','Tax difference','Review']:['GSTIN','Invoice','Date','Tax','Flags',tool==='3b'?'Table 4A / 4B':'Status','Review'];
 if(tool==='3b')heads.unshift('Select');
 el('thead').innerHTML='<tr>'+heads.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr>';
 el('tbody').innerHTML=part.map(({x,i})=>{
  const r=x.base,review=`<td class="row-tools"><button class="btn" data-review="${i}">${esc(x.review==='Unreviewed'?'Review':x.review)}</button></td>`;
  if(tool==='mismatch')return '<tr>'+[x.book?.invoice||'—',x.portal?.invoice||'—',r.gstin,x.status,x.delta===null?'—':money(x.delta)].map(v=>'<td>'+esc(v)+'</td>').join('')+review+'</tr>';
  const cells=[r.gstin||'—',r.invoice||'—',r.date||'—',money(r.tax),x.issues.join('; ')||'—',tool==='3b'?x.category+' · '+x.reversal:x.status];
  return '<tr>'+(tool==='3b'?`<td><input type="checkbox" aria-label="Select record ${i+1}" data-select="${i}" ${selected.has(i)?'checked':''}></td>`:'')+cells.map(v=>'<td>'+esc(v)+'</td>').join('')+review+'</tr>';
 }).join('')||'<tr><td colspan="'+heads.length+'">No matching records.</td></tr>';
 if(tool==='3b')el('selection-count').textContent=selected.size+' selected';
 el('count').textContent=filtered.length.toLocaleString('en-IN')+' of '+results.length.toLocaleString('en-IN')+' rows';
 el('page-info').textContent=(page+1)+' / '+max;el('prev').disabled=page===0;el('next').disabled=page>=max-1;
}
el('tbody').addEventListener('click',e=>{
 const b=e.target.closest('[data-review]');if(!b)return;reviewIndex=+b.dataset.review;const x=results[reviewIndex],r=x.base;
 el('review-caption').textContent=[r.gstin,r.invoice,r.date,x.status].filter(Boolean).join(' · ');
 const evidence=(label,r)=>r?'<p class="hint"><strong>'+esc(label)+'</strong> · '+esc(r.source)+' row '+esc(r.line)+'</p>':'<p class="hint">'+esc(label)+' · No record</p>';
 const attributes=[['Document','invoice'],['Date','date'],['Type','type'],['Taxable','taxable'],['IGST','igst'],['CGST','cgst'],['SGST','sgst'],['Cess','cess']];
 if(tool==='mismatch'){
  el('review-evidence').innerHTML='<div class="table-wrap"><table><thead><tr><th>Field</th><th>Books</th><th>2B</th></tr></thead><tbody>'+attributes.map(([label,f])=>'<tr><td>'+esc(label)+'</td><td>'+esc(x.book?.[f]??'—')+'</td><td>'+esc(x.portal?.[f]??'—')+'</td></tr>').join('')+'</tbody></table></div>'+evidence('Books',x.book)+evidence('2B',x.portal);
 }else{
  el('review-evidence').innerHTML=evidence('Source',r)+'<div class="table-wrap"><table><tbody>'+attributes.map(([label,f])=>'<tr><td>'+esc(label)+'</td><td>'+esc(r[f]??'—')+'</td></tr>').join('')+'</tbody></table></div>';
 }
 el('review-status').value=x.review;el('review-notes').value=x.notes;el('review-error').hidden=true;
 if(tool==='3b'){el('review-category').value=x.category;el('review-reversal').value=x.reversal;el('review-reversal-pct').value=x.reversalPct??100;el('review-reclaimed').checked=x.reclaimed;el('review-d2').checked=x.d2;}
 el('review-dialog').showModal();
});
el('tbody').addEventListener('change',e=>{if(e.target.dataset.select!==undefined){const i=+e.target.dataset.select;e.target.checked?selected.add(i):selected.delete(i);if(tool==='3b')el('selection-count').textContent=selected.size+' selected';}});
el('cancel-review').onclick=()=>el('review-dialog').close();
el('review-form').onsubmit=e=>{
 e.preventDefault();const x=results[reviewIndex];if(!x)return;
 if(tool==='3b'){
  const cat=el('review-category').value,rev=el('review-reversal').value,reversalPct=Number(el('review-reversal-pct').value),recl=el('review-reclaimed').checked,d2=el('review-d2').checked;
  if(rev!=='None'&&(!Number.isFinite(reversalPct)||reversalPct<0||reversalPct>100||el('review-reversal-pct').value==='')){el('review-error').textContent='Enter a reversal share from 0 to 100.';el('review-error').hidden=false;return;}
  if((recl&&cat!=='4A(5) Other ITC')||(d2&&(cat!=='No 4A entry'||rev!=='None'))||((cat==='Unreviewed'||cat==='Exclude')&&rev!=='None')){
   el('review-error').textContent='Check the 4A, 4B and 4D selections. Reclaims require 4A(5); 4D(2) requires no 4A or 4B entry.';el('review-error').hidden=false;return;
  }
  Object.assign(x,{category:cat,reversal:rev,reversalPct,reclaimed:recl,d2});
 }
 x.review=el('review-status').value;x.notes=el('review-notes').value;el('review-dialog').close();renderAll();
};
if(tool==='3b'){
 el('select-page').onclick=()=>{for(const {i} of filtered.slice(page*40,page*40+40))selected.add(i);renderRows();};
 el('clear-selection').onclick=()=>{selected.clear();renderRows();};
 el('bulk').onclick=()=>{if(!selected.size){alert('Select at least one record first.');return;}const category=el('bulk-category').value;
 for(const i of selected){const x=results[i];if((x.reclaimed&&category!=='4A(5) Other ITC')||(x.d2&&category!=='No 4A entry')||(['Unreviewed','Exclude'].includes(category)&&x.reversal!=='None')){alert('Some selected records have incompatible reversal or disclosure settings. Review those records first.');return;}}
 for(const i of selected)results[i].category=category;selected.clear();renderAll();};
 taxFields.forEach(f=>el('filed-'+f).addEventListener('input',()=>{if(ran)renderSummary();}));
}
function detailsRows(){
 const fields=['gstin','name','invoice','date','type','section','taxable',...taxFields,'tax','rcm','availability','source','line'];
 if(tool==='mismatch'){
  const columns=['Status','Details','Tax difference',...fields.map(f=>'Books '+f),...fields.map(f=>'2B '+f),'Review','Notes'];
  return {columns,rows:results.map(x=>[x.status,x.issues.join('; '),x.delta??'',...fields.map(f=>x.book?.[f]??''),...fields.map(f=>x.portal?.[f]??''),x.review,x.notes])};
 }
 const columns=[...fields,'Flags','Status','Review','Notes',...(tool==='3b'?['4A classification','4B reversal','Reversal share %','4D1 reclaim','4D2']:[])];
 return {columns,rows:results.map(x=>[...fields.map(f=>x.base[f]??''),x.issues.join('; '),x.status,x.review,x.notes,...(tool==='3b'?[x.category,x.reversal,x.reversalPct??100,x.reclaimed?'Yes':'No',x.d2?'Yes':'No']:[])])};
}
function csv(d){
 const quote=v=>{let s=String(v??'');if(typeof v!=='number'&&/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 return '\ufeff'+[d.columns,...d.rows].map(r=>r.map(quote).join(',')).join('\r\n');
}
el('export').onclick=()=>{
 if(!ran)return;const d=detailsRows(),sheets=[{name:'Review detail',...d}];
 const exceptions=d.rows.filter((_,i)=>tool==='mismatch'?!['Matched','Matched after formatting'].includes(results[i].status):tool==='3b'?results[i].category==='Unreviewed':results[i].issues.length>0);
 if(exceptions.length)sheets.push({name:'Exceptions to review',columns:d.columns,rows:exceptions});
 if(tool==='2b'||tool==='purchase')sheets.push({name:'Group breakdown',columns:['Group','Records','Taxable','Tax'],rows:groupBreakdown().map(r=>[r.label,r.count,r.taxable,r.tax])});
 if(tool==='3b'){
  sheets.unshift({name:'Table 4 working',columns:['Table',...taxFields.map(f=>f.toUpperCase())],rows:workTable().map(r=>[r.label,...taxFields.map(f=>r[f])])});
  if(workCompare.length)sheets.push({name:'4C comparison',columns:['Head','Proposed','Filed','Difference'],rows:workCompare.map(r=>[r.head,r.proposed,r.filed,r.difference])});
 }else if(tool==='mismatch'){
  const counts={};results.forEach(x=>counts[x.status]=(counts[x.status]||0)+1);
  sheets.unshift({name:'Status summary',columns:['Status','Records'],rows:Object.entries(counts)});
 }else{
  sheets.unshift({name:'Supplier summary',columns:['GSTIN','Supplier','Records','Flagged','Taxable',...taxFields.map(f=>f.toUpperCase()),'Total tax'],rows:groupSummary().map(r=>[r.gstin,r.name,r.count,r.flagged,r.taxable,...taxFields.map(f=>r[f]),r.tax])});
 }
 sheets.push({name:'Read me',columns:['Item','Information'],rows:[['Tool',config.task],['Scope','Review aid. Verify original documents and applicable GST rules.'],['Review','Status and notes reflect the current session.'],['Exported rows',results.length]]});
 excel(sheets,'GST_'+tool+'_Review');event('gst_tool_export');
};
el('csv').onclick=()=>{if(ran){download(new Blob([csv(detailsRows())],{type:'text/csv;charset=utf-8'}),'GST_'+tool+'_Detail.csv');event('gst_tool_export');}};
el('run').onclick=analyze;el('template').onclick=template;
el('search').oninput=()=>{page=0;renderRows();};el('filter').onchange=()=>{page=0;renderRows();};
el('prev').onclick=()=>{if(page>0){page--;renderRows();}};el('next').onclick=()=>{page++;renderRows();};
el('sample').onclick=()=>{
 invalidate();sources.forEach((st,i)=>{st.generation++;el('file-'+i).value='';let data=demoRows.map(r=>r.slice());
 if(tool==='mismatch'&&i===1){data=[data[0],data[1].slice(),data[3],['29ABCDE1234F1Z2','Example supplier C','C-10','20-04-2026','Invoice',1000,180,0,0,0,18,'36','N','Available','','36ABCDE1234F1Z5']];data[1][6]=0;data[1][7]=440;data[1][8]=440;}
 initSheets(i,[{name:'Sample '+(i===1?'2B':'register'),rows:[templateFields,...data]}],'Sample data for demonstration.');});
 analyze();
};
el('reset').onclick=()=>{invalidate();sources.forEach((st,i)=>{st.generation++;st.sheets=[];st.configs=[];st.note='';el('file-'+i).value='';renderMapping(i);});selected.clear();workCompare={};};
})();
