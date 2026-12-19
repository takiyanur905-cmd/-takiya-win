'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const script=fs.readFileSync('js/game-library-filters.js','utf8');
function makeElement({text='',dataset={},parent=null}={}){
 const listeners={};const classes=new Set();
 return {textContent:text,dataset:{...dataset},value:'',parentElement:parent,children:[],listeners,focused:false,
  classList:{toggle(name,on){if(on)classes.add(name);else classes.delete(name);},contains(name){return classes.has(name);}},
  querySelector(selector){return selector==='h3'?this.heading:null;},
  querySelectorAll(selector){return selector==='h3,p'?this.textNodes||[]:[];},
  addEventListener(name,fn){listeners[name]=fn;},focus(){this.focused=true;},
  append(entry){this.children=this.children.filter(item=>item!==entry);this.children.push(entry);entry.parentElement=this;},
  click(){listeners.click?.();}};
}
function setup(){
 const parent=makeElement();parent.children=[];
 const entries=['Alpha','Beta','Gamma'].map((name,index)=>{
  const e=makeElement({dataset:{gameName:name.toLowerCase(),gameSearch:name.toLowerCase(),gameCategory:index===0?'slot':'puzzles',gameProvider:'takiya'},parent});
  e.heading={textContent:name};e.textNodes=[e.heading];parent.children.push(e);return e;
 });
 const field=makeElement(),category=makeElement(),provider=makeElement(),sort=makeElement(),empty=makeElement(),count=makeElement(),total=makeElement(),reset=makeElement();
 category.value='all';provider.value='all';sort.value='default';
 const browseShortcut=makeElement({dataset:{browseCategory:'slot'}});
 const ids={gameSearch:field,gameCategory:category,gameProvider:provider,gameSort:sort,gameSearchStatus:empty,gameResultCount:total,providerGameCount:count,resetGameFilters:reset};
 const docListeners={};
 const document={getElementById:id=>ids[id]||null,querySelectorAll:selector=>selector==='#games .game-entry'?entries:selector==='[data-browse-category]'?[browseShortcut]:[],addEventListener:(name,fn)=>{docListeners[name]=fn;}};
 const language={takiyaLang:'en'};
 vm.runInNewContext(script,{document,window:language,Intl});
 return {entries,parent,field,category,provider,sort,empty,total,count,reset,docListeners,browseShortcut,language};
}
test('filters by search, category and provider and updates the visible count',()=>{
 const s=setup();s.field.value='beta';s.field.listeners.input();
 assert.equal(s.entries[0].classList.contains('hidden'),true);assert.equal(s.entries[1].classList.contains('hidden'),false);assert.equal(s.entries[2].classList.contains('hidden'),true);
 assert.equal(s.total.dataset.visibleCount,'1');
 s.field.value='';s.category.value='slot';s.category.listeners.change();
 assert.equal(s.entries[0].classList.contains('hidden'),false);assert.equal(s.entries[1].classList.contains('hidden'),true);assert.equal(s.entries[2].classList.contains('hidden'),true);
});
test('empty special-category note is replaced by ordinary no-match text when search narrows results',()=>{
 const s=setup();s.category.value='live-casino';s.category.listeners.change();
 assert.match(s.empty.textContent,/Live Casino/);
 s.field.value='nothing';s.field.listeners.input();
 assert.equal(s.empty.textContent,'No games match your search.');
});
test('reset restores all filters and returns focus to search',()=>{
 const s=setup();s.field.value='beta';s.category.value='slot';s.provider.value='takiya';s.sort.value='az';
 s.reset.listeners.click();
 assert.equal(s.field.value,'');assert.equal(s.category.value,'all');assert.equal(s.provider.value,'all');assert.equal(s.sort.value,'default');
 assert.equal(s.field.focused,true);assert.equal(s.total.dataset.visibleCount,'3');
});

test('category shortcuts clear an unrelated provider filter before showing category games',()=>{
 const s=setup();
 s.provider.value='unknown-provider';
 s.browseShortcut.listeners.click();
 assert.equal(s.category.value,'slot');
 assert.equal(s.provider.value,'all');
 assert.equal(s.field.value,'');
 assert.equal(s.total.dataset.visibleCount,'1');
});

test('language changes refresh the empty-state message in the active locale',()=>{
 const s=setup();s.category.value='live-casino';s.category.listeners.change();
 assert.match(s.empty.textContent,/Live Casino/);
 s.language.takiyaLang='bn';
 s.docListeners['takiya-language-changed']();
 assert.match(s.empty.textContent,/লাইভ ক্যাসিনো/);
 assert.equal(s.empty.dataset.bn,s.empty.textContent);
});


test('provider filter and alphabetical sorting work together without changing the source entries',()=>{
 const s=setup();
 s.provider.value='takiya';
 s.entries[0].heading.textContent='Zulu';
 s.entries[1].heading.textContent='Echo';
 s.entries[2].heading.textContent='Alpha';
 s.sort.value='az';
 s.provider.listeners.change();
 assert.deepEqual(s.parent.children.map(entry=>entry.heading.textContent),['Alpha','Echo','Zulu']);
 assert.equal(s.total.dataset.visibleCount,'3');
 s.field.value='gamma';
 s.field.listeners.input();
 assert.equal(s.entries[2].classList.contains('hidden'),false);
 assert.equal(s.entries[0].classList.contains('hidden'),true);
 assert.equal(s.total.dataset.visibleCount,'1');
});

test('provider mismatch produces a truthful empty result and reset restores all entries',()=>{
 const s=setup();
 s.provider.value='unknown-provider';
 s.provider.listeners.change();
 assert.equal(s.total.dataset.visibleCount,'0');
 assert.equal(s.empty.textContent,'No games match your search.');
 s.reset.listeners.click();
 assert.equal(s.total.dataset.visibleCount,'3');
 assert.equal(s.provider.value,'all');
});


test('Escape clears the search query without resetting selected filters',()=>{
 const s=setup();s.field.value='beta';s.category.value='puzzles';s.provider.value='takiya';
 let prevented=false;
 s.field.listeners.keydown({key:'Escape',preventDefault(){prevented=true;}});
 assert.equal(prevented,true);
 assert.equal(s.field.value,'');
 assert.equal(s.category.value,'puzzles');
 assert.equal(s.provider.value,'takiya');
 assert.equal(s.total.dataset.visibleCount,'2');
});

test('Escape with an empty search leaves the event untouched',()=>{
 const s=setup();let prevented=false;
 s.field.listeners.keydown({key:'Escape',preventDefault(){prevented=true;}});
 assert.equal(prevented,false);
 assert.equal(s.total.dataset.visibleCount,'3');
});

test('sorting back to default restores the original DOM order after repeated sort changes',()=>{
 const s=setup();
 s.entries[0].heading.textContent='Zulu';
 s.entries[1].heading.textContent='Echo';
 s.entries[2].heading.textContent='Alpha';
 s.sort.value='az';s.sort.listeners.change();
 assert.deepEqual(s.parent.children.map(entry=>entry.heading.textContent),['Alpha','Echo','Zulu']);
 s.sort.value='default';s.sort.listeners.change();
 assert.deepEqual(s.parent.children,[s.entries[0],s.entries[1],s.entries[2]]);
 s.sort.value='az';s.sort.listeners.change();
 assert.deepEqual(s.parent.children.map(entry=>entry.heading.textContent),['Alpha','Echo','Zulu']);
});

test('whitespace-only search is treated as an empty query and category empty-state copy stays specific',()=>{
 const s=setup();
 s.category.value='live-casino';s.field.value='   ';s.field.listeners.input();
 assert.equal(s.total.dataset.visibleCount,'0');
 assert.match(s.empty.textContent,/Live Casino/);
 s.provider.value='unknown-provider';s.provider.listeners.change();
 assert.equal(s.empty.textContent,'No games match your search.');
 assert.equal(s.empty.classList.contains('hidden'),false);
});

test('search includes visible game descriptions as well as the game name',()=>{
 const s=setup();
 s.entries[1].textNodes.push({textContent:'Featured tournament prize'});
 s.field.value='tournament prize';s.field.listeners.input();
 assert.equal(s.entries[1].classList.contains('hidden'),false);
 assert.equal(s.entries[0].classList.contains('hidden'),true);
 assert.equal(s.total.dataset.visibleCount,'1');
});
