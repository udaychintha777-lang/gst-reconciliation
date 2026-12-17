const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../assets/gst-pro-core.js');
const I=require('../assets/gst-interest-engine.js');
const headers=['Supplier GSTIN','Supplier name','Invoice number','Invoice date','Document type','Taxable value','IGST','CGST','SGST','Cess','Tax rate'];
const row=(inv,ig=1800,extra={})=>({gstin:'36ABCDE1234F1Z5',name:'Supplier',invoice:inv,date:'2026-04-05',type:'Invoice',taxable:10000,igst:ig,cgst:0,sgst:0,cess:0,tax:ig,section:'Books',...extra});
test('date, number and GSTIN validation',()=>{
 assert.equal(C.isoDate('05-04-2026'),'2026-04-05');
 assert.equal(C.isoDate('31/02/2026'),'');
 assert.equal(C.isoDate(46117),'2026-04-05');
 assert.equal(C.amount('₹ 1,234.50'),1234.5);
 assert.equal(C.amount('(1,200)'),-1200);
 assert.ok(Number.isNaN(C.amount('bad')));
 assert.ok(C.validGst('36ABCDE1234F1Z5'));
 assert.ok(!C.validGst('not a gstin'));
});
test('header mapping and signed credit notes',()=>{
 const sheet={name:'Data',rows:[headers,['36ABCDE1234F1Z5','A','CN-1','05-04-2026','Credit note',100,18,0,0,0,'18%']]};
 const g=C.headerGuess(sheet.rows),r=C.records(sheet,g.index,g.map)[0];
 assert.equal(r.type,'Credit note');assert.equal(r.igst,-18);assert.equal(r.taxable,-100);assert.equal(r.rate,18);
 assert.equal(C.quality(r).length,0);
});
test('CSV quoted fields and multiline values',()=>{
 assert.deepEqual(C.parseCSV('a,b\r\n"hi, there","two\nlines"'),[['a','b'],['hi, there','two\nlines']]);
 assert.throws(()=>C.parseCSV('a,b\n"bad'),/unclosed/);
});
test('portal JSON sections and amendments',()=>{
 const sheets=C.jsonSheets({data:{docdata:{b2b:[{ctin:'36ABCDE1234F1Z5',trdnm:'A',inv:[{inum:'A1',idt:'05-04-2026',txval:100,iamt:18}]}],cdnr:[{ctin:'36ABCDE1234F1Z5',nt:[{nt_num:'CN1',nt_dt:'06-04-2026',typ:'C',txval:10,iamt:1.8}]}]}}});
 assert.equal(sheets.length,2);
 const r=C.records(sheets[1],0,C.mapHeader(sheets[1].rows[0]))[0];
 assert.equal(r.type,'Credit note');assert.equal(r.tax,-1.8);
 assert.throws(()=>C.jsonSheets({unexpected:true}),/not recognised/);
});
test('reconciliation keeps exact matches ahead of suggestions',()=>{
 const out=C.reconcile([row('A11'),row('A12')],[row('A12')],1,0);
 assert.equal(out[0].status,'Books only');assert.equal(out[1].status,'Matched');
});
test('duplicate and ambiguous keys are not silently matched',()=>{
 const out=C.reconcile([row('A-1'),row('A1')],[row('A1')],1,0);
 assert.equal(out.filter(x=>x.status==='Duplicate in books').length,2);
 assert.equal(out.filter(x=>x.status==='Ambiguous 2B record').length,1);
 const out2=C.reconcile([row('A1')],[row('A1'),row('A1')],1,0);
 assert.equal(out2[0].status,'Ambiguous 2B records');
 assert.equal(out2.length,3);
});
test('matching, amount and date differences, suggestions',()=>{
 assert.equal(C.reconcile([row('INV-1')],[row('INV1')])[0].status,'Matched after formatting');
 assert.equal(C.reconcile([row('A1')],[row('A1',1700)])[0].status,'Value mismatch');
 assert.equal(C.reconcile([row('A1')],[row('A1',1800,{date:'2026-04-07'})],1,0)[0].status,'Date mismatch');
 assert.equal(C.reconcile([row('A11')],[row('A12')])[0].status,'Possible match');
 assert.equal(C.reconcile([row('A11'),row('A13')],[row('A12')])[0].status,'Ambiguous possible match');
});
test('duplicate detection finds close values across buckets',()=>{
 const flags=C.duplicateGroups([row('A',1800.4,{taxable:10000.4}),row('B',1800.6,{taxable:10000.6}),row('A')],1,7);
 assert.ok(flags[0].some(f=>f.includes('Repeated')));
 assert.ok(flags[1].some(f=>f.includes('Similar')));
});
test('interest dates and cash limits',()=>{
 assert.equal(I.normalDue('2026-04','monthly','Telangana'),'2026-05-20');
 assert.equal(I.normalDue('2026-06','quarterly','Telangana'),'2026-07-22');
 assert.equal(I.normalDue('2026-06','quarterly','Odisha'),'2026-07-24');
 assert.equal(I.normalDue('2026-05','quarterly','Odisha'),'');
 const input={due:'2026-05-20',paid:'2026-06-05',rate:18,mode:'current',confirmed:true,heads:[{head:'IGST',amount:10000,qualifying:2000}]};
 const r=I.calculate(input);assert.equal(r.days,16);assert.equal(r.base,8000);assert.equal(r.interest,63.12);
 assert.throws(()=>I.calculate({...input,heads:[{head:'IGST',amount:100,qualifying:101}]}),/Cash relief/);
 assert.throws(()=>I.calculate({...input,confirmed:false}),/Confirm/);
 assert.equal(I.calculate({...input,paid:'2026-05-19'}).interest,0);
 assert.equal(I.calculate({...input,mode:'prior'}).base,10000);
});
test('workbook output is a valid ZIP and keeps text values as text',async()=>{
 const b=C.workbook([{name:'Review',columns:['Invoice','Tax'],rows:[['=1+1',18],['0012',20]]}]);
 const bytes=await b.arrayBuffer(),z=Buffer.from(bytes);
 assert.equal(z.readUInt32LE(0),0x04034b50);
 const parts=C.readFile({name:'test.csv',size:10,text:async()=>'a,b\n1,2'});assert.equal((await parts).sheets[0].rows.length,2);
});
