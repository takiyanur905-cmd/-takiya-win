(function(){
 const games=[...document.querySelectorAll('#games .game-entry')];
 if(!games.length)return;
 const details={
  quickChallengeGame:{en:'Answer 10 mixed questions in a 60-second round. Choose an option, review the feedback, and continue to the next question. Log in to save your final score.',bn:'৬০ সেকেন্ডে ১০টি মিশ্র প্রশ্নের উত্তর দিন। একটি বিকল্প বেছে ফিডব্যাক দেখুন, তারপর পরের প্রশ্নে যান। চূড়ান্ত স্কোর সংরক্ষণ করতে লগইন করুন।'},
  scienceExplorer:{en:'Answer eight science questions. Each answer includes a short explanation. Use Next Question to continue and Restart to begin a new round.',bn:'বিজ্ঞানের আটটি প্রশ্নের উত্তর দিন। প্রতিটি উত্তরের সঙ্গে ছোট ব্যাখ্যা পাবেন। Next Question দিয়ে এগিয়ে যান এবং Restart দিয়ে নতুন রাউন্ড শুরু করুন।'},
  quickmath:{en:'Answer each arithmetic question. Use New Question to generate another problem. Your score increases for each correct answer.',bn:'প্রতিটি গণিতের প্রশ্নের উত্তর দিন। নতুন প্রশ্ন বাটনে নতুন অঙ্ক পাবেন। প্রতিটি সঠিক উত্তরে স্কোর বাড়বে।'},
  numberPatternGame:{en:'Study the number sequence and enter the missing middle value. You can retry until you solve it, then choose New Puzzle.',bn:'সংখ্যার ধারাটি দেখে মাঝের অনুপস্থিত সংখ্যাটি লিখুন। সমাধান না হওয়া পর্যন্ত চেষ্টা করতে পারবেন; সমাধানের পর নতুন ধাঁধা নিন।'},
  knowledgeQuiz:{en:'Choose one of four answers for each general-knowledge question. Read the explanation, then continue. Restart Quiz begins a fresh round.',bn:'সাধারণ জ্ঞানের প্রতিটি প্রশ্নে চারটি বিকল্প থেকে একটি বেছে নিন। ব্যাখ্যাটি পড়ে পরের প্রশ্নে যান। Restart Quiz দিয়ে নতুন করে শুরু করুন।'},
  wordGame:{en:'Rearrange the scrambled letters to form the hidden word. Use a hint if needed and move to the next word when ready.',bn:'এলোমেলো অক্ষর সাজিয়ে লুকানো শব্দটি তৈরি করুন। প্রয়োজন হলে ইঙ্গিত নিন এবং প্রস্তুত হলে পরের শব্দে যান।'}
 };
 const count=document.getElementById('providerGameCount');
 if(count)count.textContent=String(games.length);
 function isBn(){return String(window.takiyaLang||'en').startsWith('bn');}
 games.forEach((game)=>{
  const id=game.id|| (game.dataset.gameName||'').replace(/[^a-z]/gi,'');
  const key=id==='quickMathGame'?'quickmath':(details[id]?id:(id==='wordGame'?'wordGame':null));
  const info=key?details[key]:null;
  const heading=game.querySelector('h3');
  if(!heading||game.querySelector('[data-game-info-toggle]'))return;
  const provider=document.createElement('span');
  provider.className='small';
  provider.textContent=isBn()?'প্রোভাইডার: Takiya Win':'Provider: Takiya Win';
  heading.insertAdjacentElement('afterend',provider);
  const button=document.createElement('button');
  button.type='button';button.setAttribute('data-game-info-toggle','');
  button.textContent=isBn()?'গেমের তথ্য':'Game Info';
  const panel=document.createElement('p');
  const panelId='game-info-'+id;
  panel.id=panelId;
  panel.className='small hidden';panel.setAttribute('data-game-info-panel','');
  button.setAttribute('aria-controls',panelId);
  panel.textContent=info?(isBn()?info.bn:info.en):(isBn()?'এই গেমটি Takiya Win-এর নিজস্ব দক্ষতাভিত্তিক গেম।':'This is a Takiya Win original skill-based game.');
  button.setAttribute('aria-expanded','false');
  button.addEventListener('click',()=>{const opening=panel.classList.contains('hidden');panel.classList.toggle('hidden',!opening);button.setAttribute('aria-expanded',String(opening));button.textContent=opening?(isBn()?'তথ্য লুকান':'Hide Info'):(isBn()?'গেমের তথ্য':'Game Info');});
  provider.insertAdjacentElement('afterend',button);
  button.insertAdjacentElement('afterend',panel);
 });
 document.addEventListener('takiya-language-changed',()=>{games.forEach(game=>{const provider=[...game.querySelectorAll('span.small')].find(node=>node.textContent.includes('Provider:')||node.textContent.includes('প্রোভাইডার:'));if(provider)provider.textContent=isBn()?'প্রোভাইডার: Takiya Win':'Provider: Takiya Win';const button=game.querySelector('[data-game-info-toggle]');const panel=game.querySelector('[data-game-info-panel]');if(button&&panel){const open=!panel.classList.contains('hidden');button.textContent=open?(isBn()?'তথ্য লুকান':'Hide Info'):(isBn()?'গেমের তথ্য':'Game Info');const id=game.id||(game.dataset.gameName||'').replace(/[^a-z]/gi,'');const key=id==='quickMathGame'?'quickmath':id;const info=details[key];if(info)panel.textContent=isBn()?info.bn:info.en;}});});
})();
