(function(){
 const question=document.getElementById('quizQuestion'),options=document.getElementById('quizOptions'),feedback=document.getElementById('quizFeedback'),scoreNode=document.getElementById('quizScore'),totalNode=document.getElementById('quizTotal'),next=document.getElementById('nextQuizQuestion'),restart=document.getElementById('restartQuiz');
 if(!question||!options||!feedback||!scoreNode||!totalNode||!next||!restart)return;
 const bank=[
 {en:'Which planet is known as the Red Planet?',bn:'কোন গ্রহকে লাল গ্রহ বলা হয়?',a:['Venus','Mars','Jupiter','Mercury'],b:['শুক্র','মঙ্গল','বৃহস্পতি','বুধ'],correct:1,why:'Mars looks reddish because of iron oxide on its surface.',whyBn:'মঙ্গলের পৃষ্ঠে আয়রন অক্সাইড থাকায় এটি লালচে দেখায়।'},
 {en:'How many sides does a hexagon have?',bn:'ষড়ভুজের কয়টি বাহু থাকে?',a:['Five','Six','Seven','Eight'],b:['পাঁচ','ছয়','সাত','আট'],correct:1,why:'A hexagon has six sides.',whyBn:'ষড়ভুজের ছয়টি বাহু থাকে।'},
 {en:'Which gas do plants absorb from the air?',bn:'উদ্ভিদ বাতাস থেকে কোন গ্যাস গ্রহণ করে?',a:['Oxygen','Nitrogen','Carbon dioxide','Helium'],b:['অক্সিজেন','নাইট্রোজেন','কার্বন ডাই-অক্সাইড','হিলিয়াম'],correct:2,why:'Plants use carbon dioxide during photosynthesis.',whyBn:'সালোকসংশ্লেষণে উদ্ভিদ কার্বন ডাই-অক্সাইড ব্যবহার করে।'},
 {en:'What is the largest ocean on Earth?',bn:'পৃথিবীর সবচেয়ে বড় মহাসাগর কোনটি?',a:['Atlantic','Indian','Arctic','Pacific'],b:['আটলান্টিক','ভারত','আর্কটিক','প্রশান্ত'],correct:3,why:'The Pacific Ocean is the largest.',whyBn:'প্রশান্ত মহাসাগর পৃথিবীর সবচেয়ে বড় মহাসাগর।'},
 {en:'How many minutes are there in one hour?',bn:'এক ঘণ্টায় কত মিনিট?',a:['30','45','60','90'],b:['৩০','৪৫','৬০','৯০'],correct:2,why:'One hour contains 60 minutes.',whyBn:'এক ঘণ্টায় ৬০ মিনিট থাকে.'}
 ];
 let order=[],index=0,score=0,answered=false;
 const bn=()=>String(window.takiyaLang||'en').startsWith('bn');
 function render(){const item=bank[order[index]],key=bn()?'b':'a';question.textContent=(index+1)+'. '+(bn()?item.bn:item.en);[...options.querySelectorAll('[data-quiz-option]')].forEach((b,i)=>{b.textContent=item[key][i];b.disabled=false;b.classList.remove('correct','incorrect');});feedback.textContent='';scoreNode.textContent=String(score);totalNode.textContent=String(index);next.disabled=true;answered=false;}
 function choose(button){if(answered)return;answered=true;const item=bank[order[index]],choice=Number(button.dataset.quizOption);const buttons=[...options.querySelectorAll('[data-quiz-option]')];buttons.forEach((b,i)=>{b.disabled=true;if(i===item.correct)b.classList.add('correct');});if(choice===item.correct){score++;button.classList.add('correct');feedback.textContent=bn()?'সঠিক! ':'Correct! ';}else{button.classList.add('incorrect');feedback.textContent=bn()?'সঠিক উত্তরটি দেখানো হয়েছে। ':'The correct answer is highlighted. ';}feedback.textContent+=(bn()?item.whyBn:item.why);scoreNode.textContent=String(score);totalNode.textContent=String(index+1);next.disabled=false;if(index===order.length-1)next.textContent=bn()?'ফলাফল দেখুন':'See Results';}
 function start(){order=[0,1,2,3,4].sort(()=>Math.random()-.5);index=0;score=0;options.hidden=false;next.textContent=bn()?'পরের প্রশ্ন':'Next Question';render();}
 options.addEventListener('click',e=>{const b=e.target.closest('[data-quiz-option]');if(b)choose(b);});
 next.addEventListener('click',()=>{if(!answered)return;if(index<order.length-1){index++;render();}else{question.textContent=bn()?'কুইজ শেষ! আপনার ফলাফল:':'Quiz complete! Your result:';options.hidden=true;feedback.textContent=score+' / '+bank.length+(bn()?' টি সঠিক উত্তর':' correct answers');next.disabled=true;}});
 restart.addEventListener('click',start);
 document.addEventListener('takiya-language-changed',()=>{if(!answered)render();else if(index===order.length-1)next.textContent=bn()?'ফলাফল দেখুন':'See Results';});
 start();
})();
