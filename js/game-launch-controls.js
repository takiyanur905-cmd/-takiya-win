(function(){
 let pendingGameId=null;
 document.addEventListener('takiya-page-shown',event=>{
  if(event.detail?.page!=='games'||!pendingGameId)return;
  const game=document.getElementById(pendingGameId);
  pendingGameId=null;
  if(game){game.setAttribute('tabindex','-1');game.focus({preventScroll:true});}
 });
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
  pendingGameId=game.id;
 }));
})();
