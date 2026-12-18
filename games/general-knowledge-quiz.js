(function(){
 const question=document.getElementById('quizQuestion'),options=document.getElementById('quizOptions'),feedback=document.getElementById('quizFeedback'),scoreNode=document.getElementById('quizScore'),totalNode=document.getElementById('quizTotal'),next=document.getElementById('nextQuizQuestion'),restart=document.getElementById('restartQuiz');
 if(!question||!options||!feedback||!scoreNode||!totalNode||!next||!restart)return;
 const bank=[
 {en:'Which planet is known as the Red Planet?',bn:'কোন গ্রহকে লাল গ্রহ বলা হয়?',a:['Venus','Mars','Jupiter','Mercury'],b:['শুক্র','মঙ্গল','বৃহস্পতি','বুধ'],correct:1,why:'Mars looks reddish because of iron oxide on its surface.',whyBn:'মঙ্গলের পৃষ্ঠে আয়রন অক্সাইড থাকায় এটি লালচে দেখায়।'},
 {en:'How many sides does a hexagon have?',bn:'ষড়ভুজের কয়টি বাহু থাকে?',a:['Five','Six','Seven','Eight'],b:['পাঁচ','ছয়','সাত','আট'],correct:1,why:'A hexagon has six sides.',whyBn:'ষড়ভুজের ছয়টি বাহু থাকে।'},
 {en:'Which gas do plants absorb from the air?',bn:'উদ্ভিদ বাতাস থেকে কোন গ্যাস গ্রহণ করে?',a:['Oxygen','Nitrogen','Carbon dioxide','Helium'],b:['অক্সিজেন','নাইট্রোজেন','কার্বন ডাই-অক্সাইড','হিলিয়াম'],correct:2,why:'Plants use carbon dioxide during photosynthesis.',whyBn:'সালোকসংশ্লেষণে উদ্ভিদ কার্বন ডাই-অক্সাইড ব্যবহার করে।'},
 {en:'What is the largest ocean on Earth?',bn:'পৃথিবীর সবচেয়ে বড় মহাসাগর কোনটি?',a:['Atlantic','Indian','Arctic','Pacific'],b:['আটলান্টিক','ভারত','আর্কটিক','প্রশান্ত'],correct:3,why:'The Pacific Ocean is the largest.',whyBn:'প্রশান্ত মহাসাগর পৃথিবীর সবচেয়ে বড় মহাসাগর।'},
 {en:'How many minutes are there in one hour?',bn:'এক ঘণ্টায় কত মিনিট?',a:['30','45','60','90'],b:['৩০','৪৫','৬০','৯০'],correct:2,why:'One hour contains 60 minutes.',whyBn:'এক ঘণ্টায় ৬০ মিনিট থাকে।'}
 ];
 let order=[],index=0,score=0,answered=false,selectedChoice=null,finished=false,resultSaveStarted=false,runId=0,resultMessage='';
 const bn=()=>String(window.takiyaLang||'en').startsWith('bn');
 function render(){
  const item=bank[order[index]],key=bn()?'b':'a';
  question.textContent=(index+1)+'. '+(bn()?item.bn:item.en);
  [...options.querySelectorAll('[data-quiz-option]')].forEach((button,i)=>{
   button.textContent=item[key][i];button.disabled=answered;
   button.classList.remove('correct','incorrect');
   if(answered&&i===item.correct)button.classList.add('correct');
   if(answered&&i===selectedChoice&&selectedChoice!==item.correct)button.classList.add('incorrect');
  });
  feedback.textContent='';
  if(answered)feedback.textContent=(selectedChoice===item.correct?(bn()?'সঠিক! ':'Correct! '):(bn()?'সঠিক উত্তরটি দেখানো হয়েছে। ':'The correct answer is highlighted. '))+(bn()?item.whyBn:item.why);
  scoreNode.textContent=String(score);totalNode.textContent=String(answered?index+1:index);
  next.disabled=!answered;
  next.textContent=bn()?(index===order.length-1?'ফলাফল দেখুন':'পরের প্রশ্ন'):(index===order.length-1?'See Results':'Next Question');
 }
 function showResults(){
  finished=true;question.textContent=bn()?'কুইজ শেষ! আপনার ফলাফল:':'Quiz complete! Your result:';
  options.hidden=true;feedback.textContent=score+' / '+bank.length+(bn()?' টি সঠিক উত্তর':' correct answers')+(resultMessage?' · '+resultMessage:'');
  next.disabled=true;
  if(!resultSaveStarted){
   resultSaveStarted=true;const submittedRunId=runId;
   if(typeof window.isTakiyaUserLoggedIn==='function'&&window.isTakiyaUserLoggedIn()&&typeof window.saveTakiyaGameScore==='function'){
    resultMessage=bn()?'স্কোর সংরক্ষণ হচ্ছে...':'Saving score...';feedback.textContent=score+' / '+bank.length+(bn()?' টি সঠিক উত্তর':' correct answers')+' · '+resultMessage;
    Promise.resolve().then(()=>window.saveTakiyaGameScore(score,'general_knowledge_quiz')).then(saved=>{
     if(runId!==submittedRunId||!finished)return;
     resultMessage=saved?(bn()?'অ্যাকাউন্টে স্কোর সংরক্ষিত হয়েছে।':'Score saved to your account.'):(bn()?'স্কোর সংরক্ষণ করা যায়নি।':'Score could not be saved.');
     showResults();
    }).catch(error=>{
     if(runId!==submittedRunId||!finished)return;
     console.error('General Knowledge Quiz score save error:',error);
     resultMessage=bn()?'স্কোর সংরক্ষণ করা যায়নি।':'Score could not be saved.';showResults();
    });
   }else resultMessage=bn()?'স্কোর সংরক্ষণ করতে লগইন করুন।':'Log in to save your score.';
  }
 }
 function choose(button){
  if(answered||finished)return;
  answered=true;selectedChoice=Number(button.dataset.quizOption);
  if(selectedChoice===bank[order[index]].correct)score++;
  render();
 }
 function start(){
  runId++;resultSaveStarted=false;resultMessage='';
  order=[0,1,2,3,4].sort(()=>Math.random()-.5);index=0;score=0;
  answered=false;selectedChoice=null;finished=false;options.hidden=false;render();
 }
 options.addEventListener('click',event=>{const button=event.target.closest('[data-quiz-option]');if(button)choose(button);});
 next.addEventListener('click',()=>{if(!answered||finished)return;if(index<order.length-1){index++;answered=false;selectedChoice=null;render();}else showResults();});
 restart.addEventListener('click',start);
 document.addEventListener('takiya-language-changed',()=>{if(finished)showResults();else render();});
 start();
})();