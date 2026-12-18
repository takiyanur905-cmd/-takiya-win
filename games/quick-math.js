// MATH GAME

const $math = id => document.getElementById(id);
let a, b, score = 0, active = false;

function newQuestion() {
  a = Math.floor(Math.random()*20)+1;
  b = Math.floor(Math.random()*20)+1;

  $math('question').textContent = a+' + '+b+' = ?';
  $math('answer').value = '';
  $math('result').textContent = '';

  active = true;
}

$math('newBtn').addEventListener('click',newQuestion);

$math('answer').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();$math('answerBtn').click();}});

$math('answerBtn').addEventListener('click',async () => {

  if (!active) {
    $math('result').textContent = window.localizeTakiya('আগে নতুন প্রশ্ন নিন।');
    return;
  }

  const answer = $math('answer').value;

  if (answer === '') {
    $math('result').textContent = window.localizeTakiya('উত্তর লিখুন।');
    return;
  }

  // Lock this question before any asynchronous score request to prevent duplicate submissions.
  active = false;

  if (Number(answer) === a+b) {

    score++;

    $math('result').textContent = window.localizeTakiya('অভিনন্দন! সঠিক উত্তর।');

    if (window.isTakiyaUserLoggedIn()) {

      const saved = await window.saveTakiyaGameScore(score);
      if (saved) {
        $math('result').textContent = window.localizeTakiya('সঠিক উত্তর! স্কোর জমা হয়েছে।');
      } else {
        $math('result').textContent = window.localizeTakiya('স্কোর জমা হয়নি: আবার চেষ্টা করুন।');
      }

    } else {
      $math('result').textContent = window.localizeTakiya('সঠিক উত্তর! স্কোর জমাতে লগইন করুন।');
    }

  } else {
    $math('result').textContent = window.localizeTakiya('ভুল হয়েছে। আবার চেষ্টা করুন।');
  }

  $math('score').textContent = score;
  active = false;

});


// Initialise the first question after the game script has loaded.
newQuestion();
