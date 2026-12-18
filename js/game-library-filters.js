(function(){
 'use strict';
 const field=document.getElementById('gameSearch');
 const category=document.getElementById('gameCategory');
 const provider=document.getElementById('gameProvider');
 const sort=document.getElementById('gameSort');
 const entries=[...document.querySelectorAll('#games .game-entry')];
 const providerGameCount=document.getElementById('providerGameCount');
 if(providerGameCount)providerGameCount.textContent=String(entries.length);
 const empty=document.getElementById('gameSearchStatus');
 const resultCount=document.getElementById('gameResultCount');
 if(!field||!category||!provider||!sort||!entries.length||!empty||!resultCount)return;
 const originalOrder=new Map(entries.map((entry,index)=>[entry,index]));
 document.querySelectorAll('[data-browse-category]').forEach(button=>button.addEventListener('click',()=>{
  category.value=button.dataset.browseCategory;
  // A category shortcut starts a fresh category browse instead of retaining
  // a provider filter that could hide every game in the selected category.
  provider.value='all';
  field.value='';
  filterGames();
 }));
 function filterGames(){
  const locale=window.takiyaLang||'en';
  const isBn=locale.startsWith('bn');
  const query=field.value.trim().toLocaleLowerCase(locale);
  const selected=category.value;
  const selectedProvider=provider.value;
  const collator=new Intl.Collator(locale,{sensitivity:'base',numeric:true});
  const ordered=[...entries].sort((a,b)=>sort.value==='az'
   ?collator.compare(a.querySelector('h3')?.textContent||a.dataset.gameName||'',b.querySelector('h3')?.textContent||b.dataset.gameName||'')
   :originalOrder.get(a)-originalOrder.get(b));
  let visible=0;
  ordered.forEach(entry=>{
   const visibleText=[...entry.querySelectorAll('h3,p')].map(node=>node.textContent||'').join(' ');
   const terms=((entry.dataset.gameSearch||'')+' '+(entry.dataset.gameName||'')+' '+visibleText).toLocaleLowerCase(locale);
   const matchesText=!query||terms.includes(query);
   const matchesCategory=selected==='all'||entry.dataset.gameCategory===selected;
   const matchesProvider=selectedProvider==='all'||entry.dataset.gameProvider===selectedProvider;
   const show=matchesText&&matchesCategory&&matchesProvider;
   entry.classList.toggle('hidden',!show);
   if(show)visible++;
   entry.parentElement.append(entry);
  });
  const total=entries.length;
  resultCount.textContent=isBn
   ?(visible+' / '+total+' টি গেম দেখানো হচ্ছে')
   :(visible+' of '+total+' games shown');
  resultCount.dataset.visibleCount=String(visible);
  resultCount.dataset.totalCount=String(total);
  const categoryLabels={
   'live-casino':{en:'Live Casino games are listed as a separate category, but no playable titles are connected yet.',bn:'লাইভ ক্যাসিনো আলাদা ক্যাটাগরি হিসেবে রাখা হয়েছে, তবে এখনো কোনো চালু গেম সংযুক্ত নেই।'},
   'casino-games':{en:'Casino Games are listed separately, but no playable titles are connected yet.',bn:'ক্যাসিনো গেমস আলাদা রাখা হয়েছে, তবে এখনো কোনো চালু গেম সংযুক্ত নেই।'}
  };
  const categoryMessage=categoryLabels[selected];
  const showCategoryNote=visible===0&&!query&&selectedProvider==='all'&&Boolean(categoryMessage);
  const message=showCategoryNote
   ?(isBn?categoryMessage.bn:categoryMessage.en)
   :(isBn?'আপনার খোঁজার সঙ্গে মেলে এমন গেম নেই।':'No games match your search.');
  empty.dataset.en=showCategoryNote?categoryMessage.en:'No games match your search.';
  empty.dataset.bn=showCategoryNote?categoryMessage.bn:'আপনার খোঁজার সঙ্গে মেলে এমন গেম নেই।';
  empty.textContent=message;
  empty.classList.toggle('hidden',visible!==0);
 }
 document.addEventListener('takiya-language-changed',filterGames);
 const reset=document.getElementById('resetGameFilters');
 if(reset)reset.addEventListener('click',()=>{
  field.value='';category.value='all';provider.value='all';sort.value='default';
  filterGames();field.focus();
 });
 field.addEventListener('input',filterGames);
 field.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&field.value){event.preventDefault();field.value='';filterGames();}
 });
 category.addEventListener('change',filterGames);
 provider.addEventListener('change',filterGames);
 sort.addEventListener('change',filterGames);
 filterGames();
})();