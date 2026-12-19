(() => {
  const root = document.getElementById('quickChallengeGame');
  if (!root) return;

  const $ = (selector) => root.querySelector(selector);
  const questionNode = $('[data-challenge-question]');
  const optionsNode = $('[data-challenge-options]');
  const feedbackNode = $('[data-challenge-feedback]');
  const progressNode = $('[data-challenge-progress]');
  const timerNode = $('[data-challenge-timer]');
  const scoreNode = $('[data-challenge-score]');
  const startButton = $('[data-challenge-start]');
  const nextButton = $('[data-challenge-next]');
  const resultNode = $('[data-challenge-result]');

  const questions = [
    { en: 'What is 8 × 7?', bn: '৮ × ৭ কত?', options: ['54','56','64','48'], bnOptions: ['৫৪','৫৬','৬৪','৪৮'], answer: 1 },
    { en: 'What number comes next: 3, 6, 12, 24, …?', bn: 'এর পরের সংখ্যা কত: ৩, ৬, ১২, ২৪, …?', options: ['36','42','48','54'], bnOptions: ['৩৬','৪২','৪৮','৫৪'], answer: 2 },
    { en: 'Which planet is known as the Red Planet?', bn: 'কোন গ্রহকে লাল গ্রহ বলা হয়?', options: ['Venus','Mars','Jupiter','Mercury'], bnOptions: ['শুক্র','মঙ্গল','বৃহস্পতি','বুধ'], answer: 1 },
    { en: 'How many sides does a hexagon have?', bn: 'ষড়ভুজের কয়টি বাহু থাকে?', options: ['5','6','7','8'], bnOptions: ['৫','৬','৭','৮'], answer: 1 },
    { en: 'Which is the largest ocean?', bn: 'পৃথিবীর সবচেয়ে বড় মহাসাগর কোনটি?', options: ['Atlantic','Indian','Pacific','Arctic'], bnOptions: ['আটলান্টিক','ভারত','প্রশান্ত','উত্তর মহাসাগর'], answer: 2 },
    { en: 'What is the square root of 81?', bn: '৮১-এর বর্গমূল কত?', options: ['7','8','9','10'], bnOptions: ['৭','৮','৯','১০'], answer: 2 },
    { en: 'Which gas do plants absorb?', bn: 'উদ্ভিদ কোন গ্যাস গ্রহণ করে?', options: ['Oxygen','Carbon dioxide','Nitrogen','Hydrogen'], bnOptions: ['অক্সিজেন','কার্বন ডাই-অক্সাইড','নাইট্রোজেন','হাইড্রোজেন'], answer: 1 },
    { en: 'What is 15 + 27?', bn: '১৫ + ২৭ কত?', options: ['40','41','42','43'], bnOptions: ['৪০','৪১','৪২','৪৩'], answer: 2 },
    { en: 'How many days are in a leap year?', bn: 'অধিবর্ষে কয় দিন থাকে?', options: ['365','366','364','367'], bnOptions: ['৩৬৫','৩৬৬','৩৬৪','৩৬৭'], answer: 1 },
    { en: 'Which shape has three sides?', bn: 'কোন আকৃতির তিনটি বাহু আছে?', options: ['Square','Circle','Triangle','Rectangle'], bnOptions: ['বর্গ','বৃত্ত','ত্রিভুজ','আয়তক্ষেত্র'], answer: 2 },
    { en: 'What is 100 ÷ 4?', bn: '১০০ ÷ ৪ কত?', options: ['20','25','30','40'], bnOptions: ['২০','২৫','৩০','৪০'], answer: 1 },
    { en: 'Which part of a plant usually absorbs water?', bn: 'উদ্ভিদের কোন অংশ সাধারণত পানি শোষণ করে?', options: ['Leaf','Flower','Root','Fruit'], bnOptions: ['পাতা','ফুল','মূল','ফল'], answer: 2 }
  ];

  let round = [];
  let index = 0;
  let score = 0;
  let seconds = 60;
  let timer = null;
  let running = false;
  let answered = false;
  let selectedChoice = null;
  let saved = false;
  let finishedByTimeout = false;
  let runId = 0;
  let resultState = '';

  const isBangla = () => (window.takiyaLang || 'en').startsWith('bn');
  const localize = (bn, en) => window.localizeTakiya ? window.localizeTakiya(bn) : (isBangla() ? bn : en);

  function renderResult() {
    const messages = {
      saving: ['স্কোর সংরক্ষণ হচ্ছে...', 'Saving score...'],
      saved: ['আপনার স্কোর অ্যাকাউন্টে সংরক্ষিত হয়েছে।', 'Your score has been saved to your account.'],
      failed: ['স্কোর সংরক্ষণ হয়নি। পরে আবার চেষ্টা করুন।', 'Score was not saved. Please try again later.'],
      error: ['স্কোর সংরক্ষণে সমস্যা হয়েছে। পরে আবার চেষ্টা করুন।', 'There was a problem saving your score. Please try again later.'],
      login: ['স্কোর সংরক্ষণ করতে লগইন করুন।', 'Log in to save your score.']
    };
    const message = messages[resultState];
    resultNode.textContent = message ? localize(message[0], message[1]) : '';
  }

  function stopTimer() {
    if (timer !== null) clearInterval(timer);
    timer = null;
  }

  function finish({ timeExpired = false } = {}) {
    if (!running) return;
    running = false;
    finishedByTimeout = timeExpired;
    stopTimer();
    questionNode.textContent = localize('চ্যালেঞ্জ শেষ!', 'Challenge complete!');
    optionsNode.replaceChildren();
    nextButton.hidden = true;
    startButton.hidden = false;
    startButton.textContent = localize('আবার খেলুন', 'Play Again');
    progressNode.textContent = timeExpired
      ? localize('সময় শেষ · সম্পন্ন প্রশ্ন: ', 'Time is up · Questions completed: ') + (index + (answered ? 1 : 0)) + '/10'
      : localize('১০টি প্রশ্নের রাউন্ড শেষ', 'All 10 questions completed');
    feedbackNode.textContent = localize('আপনার চূড়ান্ত স্কোর: ', 'Your final score: ') + score + '/10';
    resultState = 'saving';
    renderResult();
    if (saved) return;
    saved = true;
    const submittedRunId = runId;
    if (typeof window.isTakiyaUserLoggedIn === 'function' && window.isTakiyaUserLoggedIn() && typeof window.saveTakiyaGameScore === 'function') {
      Promise.resolve()
        .then(() => window.saveTakiyaGameScore(score, 'quick_challenge'))
        .then(ok => {
          if (runId !== submittedRunId) return;
          resultState = ok ? 'saved' : 'failed';
          renderResult();
        })
        .catch(() => {
          if (runId !== submittedRunId) return;
          resultState = 'error';
          renderResult();
        });
    } else {
      resultState = 'login';
      renderResult();
    }
  }

  function renderQuestion() {
    if (!running) return;
    const item = round[index];
    const bn = isBangla();
    questionNode.textContent = (index + 1) + '/10 · ' + (bn ? item.bn : item.en);
    progressNode.textContent = localize('প্রশ্ন ', 'Question ') + (index + 1) + '/10';
    scoreNode.textContent = String(score);
    feedbackNode.textContent = answered
      ? (selectedChoice === item.answer
        ? localize('সঠিক উত্তর!', 'Correct answer!')
        : localize('সঠিক উত্তরটি হাইলাইট করা হয়েছে।', 'The correct answer is highlighted.'))
      : '';
    resultNode.textContent = '';
    nextButton.hidden = !answered;
    if (answered) nextButton.textContent = index === 9
      ? localize('ফলাফল দেখুন', 'See Result')
      : localize('পরের প্রশ্ন', 'Next Question');
    optionsNode.replaceChildren();
    (bn ? item.bnOptions : item.options).forEach((label, optionIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.disabled = answered;
      if (answered && optionIndex === item.answer) button.classList.add('correct');
      if (answered && optionIndex === selectedChoice && selectedChoice !== item.answer) button.classList.add('incorrect');
      button.addEventListener('click', () => chooseAnswer(optionIndex));
      optionsNode.append(button);
    });
  }

  function chooseAnswer(choice) {
    if (!running || answered) return;
    answered = true;
    selectedChoice = choice;
    const item = round[index];
    [...optionsNode.querySelectorAll('button')].forEach((button, optionIndex) => {
      button.disabled = true;
      if (optionIndex === item.answer) button.classList.add('correct');
      if (optionIndex === choice && choice !== item.answer) button.classList.add('incorrect');
    });
    if (choice === item.answer) {
      score += 1;
      feedbackNode.textContent = localize('সঠিক উত্তর!', 'Correct answer!');
    } else {
      feedbackNode.textContent = localize('সঠিক উত্তরটি হাইলাইট করা হয়েছে।', 'The correct answer is highlighted.');
    }
    scoreNode.textContent = String(score);
    nextButton.hidden = false;
    nextButton.textContent = index === 9 ? localize('ফলাফল দেখুন', 'See Result') : localize('পরের প্রশ্ন', 'Next Question');
  }

  function start() {
    runId += 1;
    stopTimer();
    const shuffled = [...questions];
    // Fisher–Yates gives each question an equal chance of appearing in the round.
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    round = shuffled.slice(0, 10);
    index = 0;
    score = 0;
    seconds = 60;
    running = true;
    saved = false;
    resultState = '';
    finishedByTimeout = false;
    answered = false;
    selectedChoice = null;
    timerNode.textContent = '60';
    scoreNode.textContent = '0';
    feedbackNode.textContent = '';
    resultNode.textContent = '';
    startButton.hidden = true;
    renderQuestion();
    timer = setInterval(() => {
      seconds -= 1;
      timerNode.textContent = String(seconds);
      if (seconds <= 0) finish({ timeExpired: true });
    }, 1000);
  }

  startButton.addEventListener('click', start);
  nextButton.addEventListener('click', () => {
    if (!running || !answered) return;
    if (index >= 9) {
      finish();
      return;
    }
    index += 1;
    answered = false;
    selectedChoice = null;
    renderQuestion();
  });
  document.addEventListener('takiya-language-changed', () => {
    if (running) renderQuestion();
    else if (saved) {
      questionNode.textContent = localize('চ্যালেঞ্জ শেষ!', 'Challenge complete!');
      startButton.textContent = localize('আবার খেলুন', 'Play Again');
      progressNode.textContent = finishedByTimeout
        ? localize('সময় শেষ · সম্পন্ন প্রশ্ন: ', 'Time is up · Questions completed: ') + (index + (answered ? 1 : 0)) + '/10'
        : localize('১০টি প্রশ্নের রাউন্ড শেষ', 'All 10 questions completed');
      feedbackNode.textContent = localize('আপনার চূড়ান্ত স্কোর: ', 'Your final score: ') + score + '/10';
      renderResult();
    }
  });
})();
