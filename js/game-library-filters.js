(function(){
 const field=document.getElementById('gameSearch');
 const category=document.getElementById('gameCategory');
 const provider=document.getElementById('gameProvider');
 const sort=document.getElementById('gameSort');
 const entries=[...document.querySelectorAll('#games .game-entry')];
 const empty=document.getElementById('gameSearchStatus');
 const resultCount=document.getElementById('gameResultCount');
 if(!field||!category||!provider||!sort||!entries.length||!empty||!resultCount)return;
 document.querySelectorAll('[data-browse-category]').forEach(button=>button.addEventListener('click',()=>{category.value=button.dataset.browseCategory;field.value='';filterGames();document.getElementById('games').scrollIntoView({behavior:'smooth'});}));
 function filterGames(){
  const locale=window.takiyaLang||'en';
  const query=field.value.trim().toLocaleLowerCase(locale);
  const selected=category.value;
  const selectedProvider=provider.value;
  const collator=new Intl.Collator(window.takiyaLang||'en',{sensitivity:'base',numeric:true});
  const ordered=[...entries].sort((a,b)=>sort.value==='az'
   ?collator.compare(a.querySelector('h3')?.textContent||a.dataset.gameName,b.querySelector('h3')?.textContent||b.dataset.gameName)
   :entries.indexOf(a)-entries.indexOf(b));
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
  resultCount.textContent=locale.startsWith('bn')
   ?(visible+' / '+total+' টি গেম দেখানো হচ্ছে')
   :(visible+' of '+total+' games shown');
  empty.classList.toggle('hidden',visible!==0);
 }
 document.addEventListener('takiya-language-changed',filterGames);
 const reset=document.getElementById('resetGameFilters');
 if(reset)reset.addEventListener('click',()=>{field.value='';category.value='all';provider.value='all';sort.value='default';filterGames();field.focus();});
 field.addEventListener('input',filterGames);
 category.addEventListener('change',filterGames);
 provider.addEventListener('change',filterGames);
 sort.addEventListener('change',filterGames);
 filterGames();
})();
