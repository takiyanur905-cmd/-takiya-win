(function(){
 const sequence=document.getElementById('patternSequence');
 const answer=document.getElementById('patternAnswer');
 const check=document.getElementById('checkPatternBtn');
 const next=document.getElementById('newPatternBtn');
 const feedback=document.getElementById('patternFeedback');
 const scoreNode=document.getElementById('patternScore');
 if(!sequence||!answer||!check||!next||!feedback||!scoreNode)return;
 let expected=null,solved=0,locked=false;
 function makePuzzle(){
  const start=Math.floor(Math.random()*9)+2;
  const step=Math.floor(Math.random()*8)+2;
  const values=Array.from({length:5},(_,i)=>start+i*step);
  expected=values[2]; values[2]='?';
  sequence.textContent=values.join('   •   ');
  answer.value=''; feedback.textContent=''; locked=false;
 }
 function checkAnswer(){
  if(locked||expected===null)return;
  if(answer.value.trim()===''){feedback.textContent='Enter a number first.';return;}
  if(Number(answer.value)===expected){
   solved++;scoreNode.textContent=String(solved);
   feedback.textContent='Correct! Great pattern spotting.'; locked=true;
  }else feedback.textContent='Not quite. Try again.';
 }
 check.addEventListener('click',checkAnswer);
 answer.addEventListener('keydown',event=>{if(event.key==='Enter')checkAnswer();});
 next.addEventListener('click',makePuzzle);
 makePuzzle();
})();
