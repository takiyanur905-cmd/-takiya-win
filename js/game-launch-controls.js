(function(){
 document.querySelectorAll('[data-open-game]').forEach(button=>button.addEventListener('click',()=>{
  const game=document.getElementById(button.dataset.openGame);
  if(!game)return;
  const category=game.dataset.gameCategory;
  const filter=document.getElementById('gameCategory');
  const search=document.getElementById('gameSearch');
  if(filter){filter.value=category||'all';filter.dispatchEvent(new Event('change',{bubbles:true}));}
  if(search){search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));}
  const reset=document.getElementById('gameSort');if(reset){reset.value='default';reset.dispatchEvent(new Event('change',{bubbles:true}));}
  game.classList.remove('hidden');
  document.getElementById('games')?.scrollIntoView({behavior:'smooth'});
  game.setAttribute('tabindex','-1');game.focus({preventScroll:true});
 }));
})();
