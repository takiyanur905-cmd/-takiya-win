// MATH GAME

const $math = id => document.getElementById(id);
let a, b, score = 0, active = false, questionVersion = 0;

function newQuestion() {
  questionVersion++;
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
  const submittedVersion = questionVersion;

  if (Number(answer) === a+b) {
    score++;
    $math('result').textContent = window.localizeTakiya('অভিনন্দন! সঠিক উত্তর।');

    if (typeof window.isTakiyaUserLoggedIn === 'function' && window.isTakiyaUserLoggedIn() && typeof window.saveTakiyaGameScore === 'function') {
      let saved = false;
      try {
        saved = await window.saveTakiyaGameScore(score, 'quick_math');
      } catch (error) {
        console.error('Quick Math score save error:', error);
      }
      // Do not let an older save response overwrite a newer question's state.
      if (questionVersion === submittedVersion) {
        $math('result').textContent = saved
          ? window.localizeTakiya('সঠিক উত্তর! স্কোর জমা হয়েছে।')
          : window.localizeTakiya('স্কোর জমা হয়নি: আবার চেষ্টা করুন।');
      }
    } else if (questionVersion === submittedVersion) {
      $math('result').textContent = window.localizeTakiya('সঠিক উত্তর! স্কোর জমাতে লগইন করুন।');
    }
  } else if (questionVersion === submittedVersion) {
    $math('result').textContent = window.localizeTakiya('ভুল হয়েছে। আবার চেষ্টা করুন।');
  }

  $math('score').textContent = score;
  if (questionVersion === submittedVersion) active = false;
});

// Initialise the first question after the game script has loaded.
newQuestion();
