'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const script=fs.readFileSync('js/game-provider-info.js','utf8');

function element(tag='div'){
 const listeners={};const attrs={};const classes=new Set();
 const node={tagName:tag.toUpperCase(),id:'',textContent:'',dataset:{},listeners,attrs,children:[],
  classList:{toggle(name,on){if(on)classes.add(name);else classes.delete(name);},contains(name){return classes.has(name);}},
  setAttribute(name,value){attrs[name]=String(value);},
  getAttribute(name){return attrs[name]??null;},
  addEventListener(name,fn){listeners[name]=fn;},
  insertAdjacentElement(_position,child){this.children.push(child);child.parent=this;},
  descendants(){return this.children.flatMap(child=>[child,...child.descendants()]);},
  querySelector(selector){
   if(selector==='h3')return this.heading;
   const all=this.descendants();
   return selector==='[data-game-info-toggle]'?all.find(n=>n.attrs['data-game-info-toggle']!==undefined):selector==='[data-game-info-panel]'?all.find(n=>n.attrs['data-game-info-panel']!==undefined):null;
  },
  querySelectorAll(selector){return selector==='span.small'?this.descendants().filter(n=>n.tagName==='SPAN'):[];}
 };
 Object.defineProperty(node,'className',{get(){return [...classes].join(' ');},set(value){classes.clear();String(value).split(/\\s+/).filter(Boolean).forEach(name=>classes.add(name));}});
 return node;
}
function boot(language='en'){
 const games=['quickChallengeGame','quickMathGame','numberPatternGame','knowledgeQuiz','scienceExplorer','wordGame'].map(id=>{
  const game=element();game.id=id;game.heading=element('h3');game.heading.textContent=id;game.children.push(game.heading);return game;
 });
 const count=element();const listeners={};
 const document={querySelectorAll(selector){return selector==='#games .game-entry'?games:[];},getElementById(id){return id==='providerGameCount'?count:null;},createElement:tag=>element(tag),addEventListener(name,fn){listeners[name]=fn;}};
 const window={takiyaLang:language};
 vm.runInNewContext(script,{document,window});
 return {games,count,listeners,window};
}

test('game information disclosures expose an associated panel to assistive technology',()=>{
 const app=boot();
 assert.equal(app.count.textContent,'6');
 for(const game of app.games){
  const button=game.querySelector('[data-game-info-toggle]');
  const panel=game.querySelector('[data-game-info-panel]');
  assert.ok(button);assert.ok(panel);
  assert.equal(button.getAttribute('aria-controls'),panel.id);
  assert.ok(panel.id);
  assert.equal(button.getAttribute('aria-expanded'),'false');
  assert.equal(panel.classList.contains('hidden'),true);
  button.listeners.click();
  assert.equal(button.getAttribute('aria-expanded'),'true');
  assert.equal(panel.classList.contains('hidden'),false);
  button.listeners.click();
  assert.equal(button.getAttribute('aria-expanded'),'false');
  assert.equal(panel.classList.contains('hidden'),true);
 }
});

test('game information content and controls follow the selected language',()=>{
 const app=boot('en');
 const quickMath=app.games.find(game=>game.id==='quickMathGame');
 const button=quickMath.querySelector('[data-game-info-toggle]');
 const panel=quickMath.querySelector('[data-game-info-panel]');
 button.listeners.click();
 app.window.takiyaLang='bn';
 app.listeners['takiya-language-changed']();
 assert.equal(button.textContent,'তথ্য লুকান');
 assert.match(panel.textContent,/গণিত/);
 button.listeners.click();
 assert.equal(button.textContent,'গেমের তথ্য');
});
