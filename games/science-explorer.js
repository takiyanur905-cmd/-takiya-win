(function(){
 'use strict';
 const root=document.getElementById('scienceExplorer');if(!root)return;
 const question=root.querySelector('[data-science-question]'),options=root.querySelector('[data-science-options]'),feedback=root.querySelector('[data-science-feedback]'),scoreNode=root.querySelector('[data-science-score]'),progress=root.querySelector('[data-science-progress]'),next=root.querySelector('[data-science-next]'),restart=root.querySelector('[data-science-restart]');
 if(!question||!options||!feedback||!scoreNode||!progress||!next||!restart)return;
 const bank=[
 {en:'Which part of a plant absorbs most water?',bn:'উদ্ভিদের কোন অংশটি সবচেয়ে বেশি পানি শোষণ করে?',a:['Leaves','Roots','Flowers','Fruit'],b:['পাতা','শিকড়','ফুল','ফল'],correct:1,why:'Roots absorb water and minerals from the soil.',whyBn:'শিকড় মাটি থেকে পানি ও খনিজ শোষণ করে।'},
 {en:'What is the closest star to Earth?',bn:'পৃথিবীর সবচেয়ে কাছের নক্ষত্র কোনটি?',a:['Sirius','The Sun','Polaris','Vega'],b:['সিরিয়াস','সূর্য','পোলারিস','ভেগা'],correct:1,why:'The Sun is the star at the centre of our solar system.',whyBn:'সূর্য আমাদের সৌরজগতের কেন্দ্রের নক্ষত্র।'},
 {en:'Which state of matter has a fixed shape?',bn:'পদার্থের কোন অবস্থার নির্দিষ্ট আকার থাকে?',a:['Liquid','Gas','Solid','Vapour'],b:['তরল','গ্যাস','কঠিন','বাষ্প'],correct:2,why:'A solid keeps its own shape.',whyBn:'কঠিন পদার্থ নিজের আকার ধরে রাখে।'},
 {en:'Which organ helps humans breathe?',bn:'মানুষের শ্বাস নিতে কোন অঙ্গ সাহায্য করে?',a:['Stomach','Lungs','Kidneys','Liver'],b:['পাকস্থলী','ফুসফুস','বৃক্ক','যকৃত'],correct:1,why:'The lungs take oxygen into the body and release carbon dioxide.',whyBn:'ফুসফুস শরীরে অক্সিজেন নেয় এবং কার্বন ডাই-অক্সাইড ছাড়ে।'},
 {en:'How many planets are in our solar system?',bn:'আমাদের সৌরজগতে কয়টি গ্রহ আছে?',a:['Seven','Eight','Nine','Ten'],b:['সাত','আট','নয়','দশ'],correct:1,why:'There are eight recognised planets in our solar system.',whyBn:'আমাদের সৌরজগতে স্বীকৃত গ্রহের সংখ্যা আটটি।'},
 {en:'What do bees collect from flowers?',bn:'মৌমাছি ফুল থেকে কী সংগ্রহ করে?',a:['Sand','Nectar','Leaves','Water only'],b:['বালি','মধুরস','পাতা','শুধু পানি'],correct:1,why:'Bees collect nectar and use it to make honey.',whyBn:'মৌমাছি ফুলের মধুরস সংগ্রহ করে মধু তৈরি করে।'},
 {en:'Which force pulls objects toward Earth?',bn:'কোন বল বস্তুকে পৃথিবীর দিকে টানে?',a:['Magnetism','Gravity','Friction','Sound'],b:['চুম্বকত্ব','মাধ্যাকর্ষণ','ঘর্ষণ','শব্দ'],correct:1,why:'Gravity attracts objects toward Earth.',whyBn:'মাধ্যাকর্ষণ বস্তুকে পৃথিবীর দিকে আকর্ষণ করে।'},
 {en:'Which natural process makes water vapour from liquid water?',bn:'তরল পানি থেকে জলীয় বাষ্প তৈরির প্রাকৃতিক প্রক্রিয়া কোনটি?',a:['Freezing','Melting','Evaporation','Condensation'],b:['জমাট বাঁধা','গলে যাওয়া','বাষ্পীভবন','ঘনীভবন'],correct:2,why:'Evaporation changes liquid water into water vapour.',whyBn:'বাষ্পীভবনে তরল পানি জলীয় বাষ্পে পরিণত হয়।'}
 ];
 let order=[],index=0,score=0,answered=false,finished=false,selectedChoice=null,resultSaveStarted=false,runId=0,resultMessage='';
 const bn=()=>String(window.takiyaLang||'en').startsWith('bn');
 const tr=(en,b)=>bn()?b:en;
 function render(){
  const item=bank[order[index]],choices=bn()?item.b:item.a;
  question.textContent=(index+1)+'. '+tr(item.en,item.bn);options.replaceChildren();
  choices.forEach((choice,i)=>{
   const button=document.createElement('button');button.type='button';button.dataset.scienceOption=String(i);button.textContent=choice;
   button.disabled=answered;
   if(answered&&i===item.correct)button.classList.add('correct');
   if(answered&&i===selectedChoice&&selectedChoice!==item.correct)button.classList.add('incorrect');
   options.append(button);
  });
  feedback.textContent='';
  if(answered){
   if(selectedChoice===item.correct)feedback.textContent=tr('Correct! ','সঠিক! ')+(bn()?item.whyBn:item.why);
   else feedback.textContent=tr('Not quite. ','সঠিক হয়নি। ')+tr('Correct answer: ','সঠিক উত্তর: ')+(bn()?item.b[item.correct]:item.a[item.correct])+'. '+(bn()?item.whyBn:item.why);
  }
  scoreNode.textContent=String(score);progress.textContent=(index+1)+' / '+bank.length;
  next.disabled=!answered;next.textContent=tr(index===bank.length-1?'See Results':'Next Question',index===bank.length-1?'ফলাফল দেখুন':'পরের প্রশ্ন');
 }
 function showResults(){
  finished=true;options.replaceChildren();question.textContent=tr('Science Explorer complete!','বিজ্ঞান অন্বেষণ শেষ!');
  feedback.textContent=tr('Your score: ','তোমার স্কোর: ')+score+' / '+bank.length+(resultMessage?' · '+resultMessage:'');
  progress.textContent=bank.length+' / '+bank.length;next.disabled=true;
  if(!resultSaveStarted){
   resultSaveStarted=true;const submittedRunId=runId;
   if(typeof window.isTakiyaUserLoggedIn==='function'&&window.isTakiyaUserLoggedIn()&&typeof window.saveTakiyaGameScore==='function'){
    resultMessage=tr('Saving score...','স্কোর সংরক্ষণ হচ্ছে...');
    feedback.textContent=tr('Your score: ','তোমার স্কোর: ')+score+' / '+bank.length+' · '+resultMessage;
    Promise.resolve().then(()=>window.saveTakiyaGameScore(score,'science_explorer')).then(saved=>{
     if(runId!==submittedRunId||!finished)return;
     resultMessage=saved?tr('Score saved to your account.','আপনার অ্যাকাউন্টে স্কোর সংরক্ষিত হয়েছে।'):tr('Score could not be saved.','স্কোর সংরক্ষণ করা যায়নি।');
     showResults();
    }).catch(error=>{
     if(runId!==submittedRunId||!finished)return;
     console.error('Science Explorer score save error:',error);
     resultMessage=tr('Score could not be saved.','স্কোর সংরক্ষণ করা যায়নি।');showResults();
    });
   }else resultMessage=tr('Log in to save your score.','স্কোর সংরক্ষণ করতে লগইন করুন।');
  }
 }
 function choose(button){
  if(answered||finished)return;
  answered=true;selectedChoice=Number(button.dataset.scienceOption);
  if(selectedChoice===bank[order[index]].correct)score++;
  render();
 }
 function start(){
  runId++;resultSaveStarted=false;resultMessage='';
  order=bank.map((_,i)=>i).sort(()=>Math.random()-.5);index=0;score=0;
  finished=false;answered=false;selectedChoice=null;render();
 }
 options.addEventListener('click',event=>{const button=event.target.closest('[data-science-option]');if(button)choose(button);});
 next.addEventListener('click',()=>{if(!answered||finished)return;if(index<bank.length-1){index++;answered=false;selectedChoice=null;render();}else showResults();});
 restart.addEventListener('click',start);
 document.addEventListener('takiya-language-changed',()=>{if(finished)showResults();else render();});
 start();
})();