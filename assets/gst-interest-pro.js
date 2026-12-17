(function(){
'use strict';
const E=window.GstInterestEngine,C=window.GstProCore,root=document.getElementById('interest-app');if(!E||!C||!root)return;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'₹'+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const heads=['IGST','CGST','SGST / UTGST','Cess'];
let sequence=0,output=[];
root.innerHTML=`<section class="panel">
 <span class="step">Step 1 · Liability lines</span><h2>Enter periods and tax payments</h2>
 <p class="muted">Add a separate line for each return period or unpaid amount. Confirm the applicable due date, rate and cash-ledger evidence before calculating.</p>
 <div class="notice info">This working covers simple delayed tax payment. Exclude wrongly availed or utilised ITC, proceedings, late fees and special relief cases for separate review.</div>
 <div id="lines"></div>
 <div class="actions"><button class="btn" id="add-line">Add liability line</button><button class="btn" id="sample-line">Try sample</button></div>
 <div class="actions"><button class="btn primary" id="calculate">Calculate interest</button><button class="btn" id="clear">Clear</button></div>
 <div class="notice error" id="interest-error" role="alert" hidden></div>
</section>
<section class="panel" id="interest-results" hidden>
 <span class="step">Step 2 · Review</span><div class="result-heading"><h2>Interest working</h2><button class="btn primary" id="interest-export">Download Excel working</button></div>
 <div class="grid4" id="interest-metrics"></div><div class="table-wrap"><table><thead><tr><th>Line / head</th><th>Due date</th><th>Payment date</th><th>Days</th><th>Cash / unpaid tax</th><th>Qualifying ECL</th><th>Interest base</th><th>Rate</th><th>Interest</th></tr></thead><tbody id="interest-rows"></tbody></table></div>
 <p class="hint">Simple interest uses actual delay days divided by 365. Compare the estimate with the GST Portal and applicable notifications.</p>
</section>
<section class="panel reference"><h2>Calculation guidance</h2>
 <ul><li>Normal due dates are suggestions. Check period-specific extensions, filing frequency and applicable relief.</li>
 <li>For a current-period return, enter tax actually paid in cash. Enter qualifying ECL only for cash credited by the due date, retained until debit and used to pay the tax. Check each head against ledger evidence.</li>
 <li>For earlier-period unpaid tax, enter the amount outstanding for the specified interval. Split lines when payments or rates change.</li>
 <li>The GSTN January 2026 advisory describes portal interest computation using the minimum qualifying cash balance. Earlier periods and special cases need separate verification.</li></ul>
 <p><a href="https://tutorial.gst.gov.in/downloads/news/advisory_on_interest_calculator.pdf" target="_blank" rel="noopener noreferrer">GSTN interest advisory</a> · <a href="https://tutorial.gst.gov.in/offlineutilities/returns/QRMP_Advisory.pdf" target="_blank" rel="noopener noreferrer">GSTN QRMP guidance</a></p>
</section>`;
const el=id=>document.getElementById(id),lines=el('lines');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
function addLine(sample){
 const id=++sequence,div=document.createElement('section');div.className='interest-line';div.dataset.line=id;
 const period=sample?'2026-04':today().slice(0,7);
 div.innerHTML=`<div class="result-heading"><h3>Liability line <span class="line-number"></span></h3><button class="btn remove-line" type="button">Remove</button></div>
 <div class="grid4">
 <div class="field"><label>Liability type</label><select data-field="mode"><option value="current">Current-period return</option><option value="prior">Earlier unpaid liability</option></select></div>
 <div class="field current-field"><label>Return month / quarter end</label><input data-field="period" type="month" value="${period}" min="2017-07"></div>
 <div class="field current-field"><label>Frequency</label><select data-field="frequency"><option value="monthly">Monthly</option><option value="quarterly">QRMP quarterly</option></select></div>
 <div class="field current-field"><label>State / UT</label><select data-field="state"><option value="">Select State / UT</option>${E.states.map(s=>`<option ${sample&&s==='Telangana'?'selected':''}>${esc(s)}</option>`).join('')}</select></div>
 <div class="field"><label>Applicable due date</label><input type="date" data-field="due"></div>
 <div class="field"><label>Filing / payment date</label><input type="date" data-field="paid" value="${sample?'2026-06-05':''}"></div>
 <div class="field"><label>Annual interest rate (%)</label><input type="number" min="0" max="100" step="0.01" data-field="rate" value="18"></div>
 <div class="field"><label>Reference (optional)</label><input data-field="reference" maxlength="100" placeholder="Period or working ID"></div>
 </div>
 <div class="table-wrap"><table><thead><tr><th>Tax head</th><th>Cash tax paid / unpaid tax (₹)</th><th>Qualifying ECL (₹)</th></tr></thead><tbody>
 ${heads.map((h,i)=>`<tr><td>${esc(h)}</td><td><input aria-label="${esc(h)} tax amount" data-head="${i}" data-kind="amount" type="number" min="0" step="0.01" value="${sample&&i===0?10000:0}" style="width:min(100%,180px)"></td><td><input aria-label="${esc(h)} qualifying ECL" data-head="${i}" data-kind="qualifying" type="number" min="0" step="0.01" value="${sample&&i===0?2000:0}" style="width:min(100%,180px)"></td></tr>`).join('')}
 </tbody></table></div>
 <label class="checkline" style="margin-top:12px"><input type="checkbox" data-field="ecl-confirm">I verified any qualifying ECL amount was credited by the due date, remained until debit and was used for tax.</label>
 <label class="checkline" style="margin-top:8px"><input type="checkbox" data-field="confirm">I verified the due date, rate and liability scope, including applicable extensions and proceedings.</label>`;
 lines.append(div);setDue(div);if(sample)div.querySelector('[data-field="confirm"]').checked=true;
 if(sample)div.querySelector('[data-field="ecl-confirm"]').checked=true;
 renumber();
}
function field(div,k){return div.querySelector('[data-field="'+k+'"]');}
function setDue(div){
 const mode=field(div,'mode').value,period=field(div,'period').value,freq=field(div,'frequency').value,state=field(div,'state').value;
 div.querySelectorAll('.current-field').forEach(x=>x.hidden=mode!=='current');
 div.querySelectorAll('[data-kind="qualifying"],[data-field="ecl-confirm"]').forEach(x=>{x.disabled=mode!=='current';if(mode!=='current'&&x.type==='number')x.value='0';});
 if(mode==='current')field(div,'due').value=E.normalDue(period,freq,state);
 else field(div,'due').value='';
}
function renumber(){Array.from(lines.children).forEach((d,i)=>{d.querySelector('.line-number').textContent=i+1;d.querySelector('.remove-line').disabled=lines.children.length===1;});}
function invalidate(){output=[];el('interest-results').hidden=true;el('interest-error').hidden=true;}
lines.addEventListener('change',e=>{
 const div=e.target.closest('[data-line]');if(!div)return;
 const k=e.target.dataset.field;
 if(['mode','period','frequency','state'].includes(k))setDue(div);
 if(k!=='confirm')field(div,'confirm').checked=false;
 invalidate();
});
lines.addEventListener('input',e=>{if(e.target.dataset.field!=='confirm')invalidate();});
lines.addEventListener('click',e=>{const b=e.target.closest('.remove-line');if(b&&lines.children.length>1){b.closest('[data-line]').remove();renumber();invalidate();}});
el('add-line').onclick=()=>{addLine(false);invalidate();};
el('clear').onclick=()=>{lines.innerHTML='';addLine(false);invalidate();};
el('sample-line').onclick=()=>{lines.innerHTML='';addLine(true);invalidate();};
function read(div){
 const v=k=>field(div,k).value,mode=v('mode'),headsData=heads.map((head,i)=>({head,amount:Number(div.querySelector('[data-head="'+i+'"][data-kind="amount"]').value||0),qualifying:Number(div.querySelector('[data-head="'+i+'"][data-kind="qualifying"]').value||0)}));
 if(mode==='current'&&(!v('period')||!v('state')||!E.normalDue(v('period'),v('frequency'),v('state'))))throw Error('Select a valid return period and State / UT.');
 if(headsData.some(h=>h.qualifying>0)&&!field(div,'ecl-confirm').checked)throw Error('Confirm the qualifying ECL evidence.');
 if(!headsData.some(h=>h.amount>0))throw Error('Enter at least one tax amount on each line.');
 if(v('rate')==='')throw Error('Enter the applicable annual interest rate.');
 const calc=E.calculate({due:v('due'),paid:v('paid'),rate:Number(v('rate')),mode,heads:headsData,confirmed:field(div,'confirm').checked});
 return {mode,period:v('period'),frequency:v('frequency'),state:v('state'),reference:v('reference'),due:v('due'),paid:v('paid'),rate:Number(v('rate')), ...calc};
}
el('calculate').onclick=()=>{
 invalidate();try{
  output=Array.from(lines.children).map(read);const total=output.reduce((n,r)=>n+r.interest,0),base=output.reduce((n,r)=>n+r.base,0),benefit=output.flatMap(r=>r.rows).reduce((n,r)=>n+r.benefit,0);
  const metric=(l,v)=>'<div class="metric"><strong>'+esc(v)+'</strong><span>'+esc(l)+'</span></div>';
  el('interest-metrics').innerHTML=metric('Liability lines',output.length)+metric('Qualifying ECL',money(benefit))+metric('Interest base',money(base))+metric('Estimated interest',money(total));
  el('interest-rows').innerHTML=output.flatMap((r,i)=>r.rows.filter(h=>h.amount!==0).map(h=>[i+1+' · '+h.head,r.due,r.paid,h.days,money(h.amount),money(h.benefit),money(h.base),h.rate+'%',money(h.interest)])).map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('');
  el('interest-results').hidden=false;el('interest-results').scrollIntoView({behavior:'smooth'});
  if(typeof window.gtag==='function')window.gtag('event','gst_tool_analyzed',{tool_name:'interest'});
 }catch(err){output=[];el('interest-error').textContent=err.message;el('interest-error').hidden=false;}
};
el('interest-export').onclick=()=>{
 if(!output.length)return;
 const rows=output.flatMap((r,i)=>r.rows.filter(h=>h.amount!==0).map(h=>[i+1,r.reference,r.mode,r.period,r.frequency,r.state,r.due,r.paid,h.head,h.amount,h.benefit,h.base,h.days,h.rate,h.interest]));
 const blob=C.workbook([{name:'Interest working',columns:['Line','Reference','Scope','Period','Frequency','State','Due date','Paid date','Tax head','Tax amount','Qualifying ECL','Interest base','Days','Rate %','Interest'],rows},{name:'Assumptions',columns:['Item','Value'],rows:[['Method','Simple interest, actual days / 365'],['Scope','User-confirmed delayed payment; special cases require review'],['ECL','User-confirmed qualifying amounts by head'],['Estimated interest',output.reduce((n,r)=>n+r.interest,0)]]}]);
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='GST_Interest_Working.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
 if(typeof window.gtag==='function')window.gtag('event','gst_tool_export',{tool_name:'interest'});
};
addLine(false);
})();
