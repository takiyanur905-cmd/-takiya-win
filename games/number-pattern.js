(function(){
 const sequence=document.getElementById('patternSequence');
 const answer=document.getElementById('patternAnswer');
 const check=document.getElementById('checkPatternBtn');
 const next=document.getElementById('newPatternBtn');
 const feedback=document.getElementById('patternFeedback');
 const scoreNode=document.getElementById('patternScore');
 if(!sequence||!answer||!check||!next||!feedback||!scoreNode)return;
 let expected=null,solved=0,locked=false,feedbackKey='',puzzleVersion=0;
 const bn=()=>String(window.takiyaLang||'en').startsWith('bn');
 const messages={
  empty:['Enter a number first.','আগে একটি সংখ্যা লিখুন।'],
  correct:['Correct! Great pattern spotting.','সঠিক! আপনি ধারার নিয়মটি ভালোভাবে ধরেছেন।'],
  wrong:['Not quite. Try again.','সঠিক হয়নি। আবার চেষ্টা করুন.'],
  saving:['Saving score...','স্কোর সংরক্ষণ হচ্ছে...'],
  saved:['Score saved to your account.','আপনার অ্যাকাউন্টে স্কোর সংরক্ষিত হয়েছে।'],
  saveFailed:['Score could not be saved.','স্কোর সংরক্ষণ করা যায়নি।'],
  login:['Log in to save your score.','স্কোর সংরক্ষণ করতে লগইন করুন।']
 };
 function showFeedback(){
  feedback.textContent=feedbackKey?(bn()?messages[feedbackKey][1]:messages[feedbackKey][0]):'';
 }
 function makePuzzle(){
  puzzleVersion++;
  const start=Math.floor(Math.random()*9)+2;
  const step=Math.floor(Math.random()*8)+2;
  const values=Array.from({length:5},(_,i)=>start+i*step);
  expected=values[2]; values[2]='?';
  sequence.textContent=values.join('   •   ');
  answer.value=''; feedbackKey=''; showFeedback(); locked=false;
 }
 function checkAnswer(){
  if(locked||expected===null)return;
  if(answer.value.trim()===''){feedbackKey='empty';showFeedback();return;}
  if(Number(answer.value)===expected){
   solved++;scoreNode.textContent=String(solved);
   feedbackKey='correct';locked=true;
   const submittedVersion=puzzleVersion;
   if(typeof window.isTakiyaUserLoggedIn==='function'&&window.isTakiyaUserLoggedIn()&&typeof window.saveTakiyaGameScore==='function'){
    feedbackKey='saving';showFeedback();
    Promise.resolve().then(()=>window.saveTakiyaGameScore(solved,'number_pattern')).then(saved=>{
     if(puzzleVersion!==submittedVersion||!locked)return;
     feedbackKey=saved?'saved':'saveFailed';showFeedback();
    }).catch(error=>{
     if(puzzleVersion!==submittedVersion||!locked)return;
     console.error('Number Pattern score save error:',error);feedbackKey='saveFailed';showFeedback();
    });
   }else{
    feedbackKey='login';showFeedback();
   }
  }else feedbackKey='wrong';
  showFeedback();
 }
 check.addEventListener('click',checkAnswer);
 answer.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();checkAnswer();}});
 next.addEventListener('click',makePuzzle);
 document.addEventListener('takiya-language-changed',showFeedback);
 makePuzzle();
})();
