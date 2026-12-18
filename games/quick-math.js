// MATH GAME

const $ = id => document.getElementById(id);
let a, b, score = 0, active = false;

function newQuestion() {
  a = Math.floor(Math.random()*20)+1;
  b = Math.floor(Math.random()*20)+1;

  $('question').textContent = a+' + '+b+' = ?';
  $('answer').value = '';
  $('result').textContent = '';

  active = true;
}

$('newBtn').addEventListener('click',newQuestion);

$('answer').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();$('answerBtn').click();}});

$('answerBtn').addEventListener('click',async () => {

  if (!active) {
    $('result').textContent = window.localizeTakiya('আগে নতুন প্রশ্ন নিন।');
    return;
  }

  const answer = $('answer').value;

  if (answer === '') {
    $('result').textContent = window.localizeTakiya('উত্তর লিখুন।');
    return;
  }

  // Lock this question before any asynchronous score request to prevent duplicate submissions.
  active = false;

  if (Number(answer) === a+b) {

    score++;

    $('result').textContent = window.localizeTakiya('অভিনন্দন! সঠিক উত্তর।');

    if (window.isTakiyaUserLoggedIn()) {

      const saved = await window.saveTakiyaGameScore(score);
      if (saved) {
        $('result').textContent = window.localizeTakiya('সঠিক উত্তর! স্কোর জমা হয়েছে।');
      } else {
        $('result').textContent = window.localizeTakiya('স্কোর জমা হয়নি: আবার চেষ্টা করুন।');
      }

    } else {
      $('result').textContent = window.localizeTakiya('সঠিক উত্তর! স্কোর জমাতে লগইন করুন।');
    }

  } else {
    $('result').textContent = window.localizeTakiya('ভুল হয়েছে। আবার চেষ্টা করুন।');
  }

  $('score').textContent = score;
  active = false;

});
