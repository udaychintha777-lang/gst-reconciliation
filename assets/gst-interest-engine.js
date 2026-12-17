(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GstInterestEngine=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const group22=['Andaman and Nicobar Islands','Andhra Pradesh','Chhattisgarh','Dadra and Nagar Haveli and Daman and Diu','Goa','Gujarat','Karnataka','Kerala','Lakshadweep','Madhya Pradesh','Maharashtra','Puducherry','Tamil Nadu','Telangana'];
const states=[...group22,'Assam','Bihar','Chandigarh','Delhi','Haryana','Himachal Pradesh','Jammu and Kashmir','Jharkhand','Ladakh','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tripura','Uttar Pradesh','Uttarakhand','West Bengal'].sort();
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
function normalDue(period,frequency,state){
 if(!/^\d{4}-\d{2}$/.test(period))return '';
 const [y,m]=period.split('-').map(Number);
 if(y<2017||y>2200||m<1||m>12)return '';
 if(frequency==='quarterly'&&(![3,6,9,12].includes(m)||!states.includes(state)))return '';
 const day=frequency==='monthly'?20:group22.includes(state)?22:24;
 return new Date(Date.UTC(y,m,day)).toISOString().slice(0,10);
}
function calculate(input){
 const {due,paid,rate,mode,heads,confirmed}=input;
 const date=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
 if(!date(due)||!date(paid))throw Error('Enter valid due and payment dates.');
 if(!confirmed)throw Error('Confirm the scope and dates for every line.');
 if(!Number.isFinite(rate)||rate<0||rate>100)throw Error('Enter a valid annual interest rate.');
 if(!['current','prior'].includes(mode))throw Error('Unsupported liability type.');
 const days=Math.max(0,Math.round((Date.parse(paid+'T00:00:00Z')-Date.parse(due+'T00:00:00Z'))/86400000));
 if(!Array.isArray(heads)||!heads.length)throw Error('Enter at least one tax head.');
 const rows=heads.map(h=>{
  if(!Number.isFinite(h.amount)||h.amount<0||!Number.isFinite(h.qualifying)||h.qualifying<0||h.qualifying>h.amount)throw Error('Cash relief must be between zero and the amount paid for each head.');
  const benefit=mode==='current'?h.qualifying:0,base=round(h.amount-benefit);
  return {head:h.head,amount:h.amount,benefit,base,days,rate,interest:round(base*rate/100*days/365)};
 });
 return {rows,days,interest:round(rows.reduce((n,r)=>n+r.interest,0)),base:round(rows.reduce((n,r)=>n+r.base,0))};
}
return {states,group22,normalDue,calculate};
});
