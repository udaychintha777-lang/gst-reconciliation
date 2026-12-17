(function(){
 const grid=document.querySelector('[data-gst-tools-grid]');
 if(!grid)return;
 const cards=Array.from(grid.querySelectorAll('.gst-tool-card'));
 const search=document.querySelector('[data-gst-tools-search]');
 const filters=Array.from(document.querySelectorAll('[data-gst-tools-filter]'));
 const count=document.querySelector('[data-gst-tools-count]');
 const empty=document.querySelector('[data-gst-tools-empty]');
 let category='All';
 function update(){
  const q=(search?.value||'').trim().toLowerCase();
  let visible=0;
  cards.forEach(card=>{
   const match=(!q||card.textContent.toLowerCase().includes(q))&&(category==='All'||card.dataset.toolCategory===category);
   card.hidden=!match;if(match)visible++;
  });
  if(count)count.textContent=visible+' '+(visible===1?'tool':'tools');
  if(empty)empty.hidden=visible!==0;
 }
 search?.addEventListener('input',update);
 filters.forEach(button=>button.addEventListener('click',()=>{
  category=button.dataset.gstToolsFilter;
  filters.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));update();
 }));
 grid.addEventListener('click',e=>{
  const card=e.target.closest('.gst-tool-card');
  if(card&&typeof window.gtag==='function')window.gtag('event','gst_tool_open',{tool_name:card.dataset.toolTitle,tool_category:card.dataset.toolCategory});
 });
 update();
})();