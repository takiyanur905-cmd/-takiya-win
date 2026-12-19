const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function makeNode() {
  const listeners = {};
  const attributes = {};
  const classes = new Set();
  const children = [];
  return {
    value: '', textContent: '', placeholder: '', disabled: false, hidden: false,
    dataset: {}, listeners, attributes, children,
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      toggle(name, force) { if (force) classes.add(name); else classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    addEventListener(name, fn) { listeners[name] = fn; },
    setAttribute(name, value) { attributes[name] = String(value); },
    append(child) { children.push(child); },
    replaceChildren(...items) { children.splice(0, children.length, ...items); },
    querySelectorAll(selector) {
      if (selector === 'button') return children;
      if (selector === '[data-quiz-option]' || selector === '[data-science-option]') {
        return children.filter(child => child.dataset.quizOption !== undefined || child.dataset.scienceOption !== undefined);
      }
      return [];
    },
    click() { listeners.click?.(); },
    keydown(event) { listeners.keydown?.(event); }
  };
}

function boot(file, ids, { loggedIn = false, save = async () => true, random = 0, prepopulateQuizOptions = false } = {}) {
  const nodes = Object.fromEntries(ids.map(id => [id, makeNode()]));
  if (prepopulateQuizOptions && nodes.quizOptions) {
    nodes.quizOptions.replaceChildren(...Array.from({ length: 4 }, (_, i) => {
      const button = makeNode();
      button.dataset.quizOption = String(i);
      return button;
    }));
  }
  const documentListeners = {};
  const document = {
    getElementById(id) { return nodes[id] || null; },
    createElement() { return makeNode(); },
    addEventListener(name, fn) { documentListeners[name] = fn; }
  };
  const window = {
    takiyaLang: 'en',
    isTakiyaUserLoggedIn: () => loggedIn,
    saveTakiyaGameScore: save,
    localizeTakiya: value => value
  };
  const deterministicMath = Object.create(Math);
  deterministicMath.random = () => random;
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
    document, window, Math: deterministicMath, console,
    Promise, setImmediate
  });
  return { nodes, documentListeners, window };
}

const tick = () => new Promise(resolve => setImmediate(resolve));

test('Quick Math validates answers, locks duplicate submissions, and saves scores', async () => {
  let saved;
  const app = boot('games/quick-math.js',
    ['question', 'answer', 'result', 'newBtn', 'answerBtn', 'score'],
    { loggedIn: true, save: async (score, type) => { saved = { score, type }; return true; } });
  assert.equal(app.nodes.question.textContent, '1 + 1 = ?');
  app.nodes.answer.value = '2';
  app.nodes.answerBtn.click();
  await tick();
  assert.deepEqual(saved && { ...saved }, { score: 1, type: 'quick_math' });
  assert.equal(Number(app.nodes.score.textContent), 1);
  app.nodes.answerBtn.click();
  assert.equal(Number(app.nodes.score.textContent), 1);
  app.nodes.newBtn.click();
  app.nodes.answer.value = '0';
  app.nodes.answerBtn.click();
  assert.match(app.nodes.result.textContent, /ভুল হয়েছে/);
});

test('Word Scramble completes ten known words, counts only correct answers, and saves once', async () => {
  let saves = 0;
  const app = boot('games/word-scramble.js',
    ['wordHint', 'wordAnswer', 'checkWordBtn', 'wordHintBtn', 'nextWordBtn',
     'scrambledWord', 'wordScore', 'wordRound', 'wordFeedback',
     'wordAnswer', 'checkWordBtn', 'wordHintBtn', 'nextWordBtn',
     'wordScoreLabel', 'wordRoundLabel'],
    { loggedIn: true, save: async (score, type) => { saves++; assert.equal(score, 10); assert.equal(type, 'word_scramble'); return true; } });
  const answers = ['garden','bridge','pencil','window','orange','school','puzzle','forest','rocket','planet'];
  for (const answer of answers) {
    app.nodes.wordAnswer.value = answer;
    app.nodes.checkWordBtn.click();
    assert.equal(Number(app.nodes.wordScore.textContent), answers.indexOf(answer) + 1);
    app.nodes.nextWordBtn.click();
  }
  await tick();
  assert.match(app.nodes.wordHint.textContent, /10\/10/);
  assert.equal(saves, 1);
});

test('General Knowledge Quiz locks answers, progresses, and saves the final score', async () => {
  let saved;
  const app = boot('games/general-knowledge-quiz.js',
    ['quizQuestion','quizOptions','quizFeedback','quizScore','quizTotal','nextQuizQuestion','restartQuiz'],
    { loggedIn: true, random: 0.5, save: async (score, type) => { saved = { score, type }; return true; } });
  const options = app.nodes.quizOptions;
  options.children = Array.from({length:4}, (_,i)=>{const b=makeNode();b.dataset.quizOption=String(i);return b;});
  const clickChoice = i => options.listeners.click({target:{closest:()=>options.children[i]}});
  assert.match(app.nodes.quizQuestion.textContent, /Red Planet/);
  clickChoice(1);
  assert.equal(app.nodes.quizScore.textContent, '1');
  clickChoice(0);
  assert.equal(app.nodes.quizScore.textContent, '1');
  app.nodes.nextQuizQuestion.click();
  assert.equal(Number(app.nodes.quizTotal.textContent), 1);
  for (let q=1;q<5;q++) {
    clickChoice(0);
    app.nodes.nextQuizQuestion.click();
  }
  await tick();
  assert.match(app.nodes.quizQuestion.textContent, /Quiz complete/);
  assert.deepEqual(saved && { ...saved }, { score: 1, type: 'general_knowledge_quiz' });
});

test('Science Explorer handles answers, completion, restart, and score persistence', async () => {
  let saved;
  const root = makeNode();
  const parts = {
    question: makeNode(), options: makeNode(), feedback: makeNode(), score: makeNode(),
    progress: makeNode(), next: makeNode(), restart: makeNode()
  };
  root.querySelector = selector => ({
    '[data-science-question]':parts.question,
    '[data-science-options]':parts.options,
    '[data-science-feedback]':parts.feedback,
    '[data-science-score]':parts.score,
    '[data-science-progress]':parts.progress,
    '[data-science-next]':parts.next,
    '[data-science-restart]':parts.restart
  })[selector] || null;
  const documentListeners = {};
  const document = {
    getElementById(id) { return id === 'scienceExplorer' ? root : null; },
    createElement() { return makeNode(); },
    addEventListener(name, fn) { documentListeners[name] = fn; }
  };
  const window = {
    takiyaLang:'en', isTakiyaUserLoggedIn:()=>true,
    saveTakiyaGameScore:async (score,type)=>{saved={score,type};return true;}
  };
  const deterministicMath = Object.create(Math);
  deterministicMath.random = () => 0;
  vm.runInNewContext(fs.readFileSync('games/science-explorer.js','utf8'), {document,window,Math:deterministicMath,console,Promise});
  const choose = i => parts.options.listeners.click({target:{closest:()=>parts.options.children[i]}});
  assert.match(parts.question.textContent,/water vapour/);
  choose(2);
  assert.equal(Number(parts.score.textContent),1);
  parts.next.click();
  for(let q=1;q<8;q++){ choose(0); parts.next.click(); }
  await tick();
  assert.match(parts.question.textContent,/complete/);
  assert.equal(saved.type,'science_explorer');
  assert.equal(saved.score,Number(parts.score.textContent));
  assert.ok(saved.score >= 1);
  parts.restart.click();
  assert.equal(parts.progress.textContent,'1 / 8');
  assert.equal(Number(parts.score.textContent),0);
});

test('General Knowledge Quiz gives every dynamic answer button an accessible name and updates it after language changes', () => {
  const app = boot('games/general-knowledge-quiz.js',
    ['quizQuestion','quizOptions','quizFeedback','quizScore','quizTotal','nextQuizQuestion','restartQuiz'],
    { random: 0.5, prepopulateQuizOptions: true });
  const buttons = app.nodes.quizOptions.children;
  assert.equal(buttons.length, 4);
  assert.ok(buttons.every(button => button.textContent.trim().length > 0), 'every answer button must have visible accessible text');
  assert.ok(buttons.every(button => !button.disabled), 'answer buttons should be available before an answer is selected');

  app.window.takiyaLang = 'bn';
  app.documentListeners['takiya-language-changed']();
  assert.equal(buttons[0].textContent, 'শুক্র');
  assert.equal(buttons[1].textContent, 'মঙ্গল');
  assert.ok(buttons.every(button => button.textContent.trim().length > 0));
});

test('Quick Math ignores a score-save response after a new question starts', async () => {
  let resolveSave;
  const app = boot('games/quick-math.js',
    ['question', 'answer', 'result', 'newBtn', 'answerBtn', 'score'],
    { loggedIn: true, save: () => new Promise(resolve => { resolveSave = resolve; }) });
  app.nodes.answer.value = '2';
  app.nodes.answerBtn.click();
  await tick();
  assert.equal(typeof resolveSave, 'function');
  app.nodes.newBtn.click();
  assert.equal(app.nodes.result.textContent, '');
  resolveSave(true);
  await tick();
  assert.equal(app.nodes.result.textContent, '',
    'the previous question must not overwrite the new question feedback');
});

test('General Knowledge Quiz ignores an old score-save response after restart', async () => {
  let resolveSave;
  const app = boot('games/general-knowledge-quiz.js',
    ['quizQuestion','quizOptions','quizFeedback','quizScore','quizTotal','nextQuizQuestion','restartQuiz'],
    { loggedIn: true, random: 0.5, save: () => new Promise(resolve => { resolveSave = resolve; }) });
  const options = app.nodes.quizOptions;
  options.children = Array.from({length:4}, (_,i)=>{const b=makeNode();b.dataset.quizOption=String(i);return b;});
  const clickChoice = i => options.listeners.click({target:{closest:()=>options.children[i]}});
  for(let q=0;q<5;q++){clickChoice(q===0?1:0);if(q<4)app.nodes.nextQuizQuestion.click();}
  await tick();
  assert.equal(typeof resolveSave, 'function');
  app.nodes.restartQuiz.click();
  assert.match(app.nodes.quizQuestion.textContent, /Red Planet/);
  resolveSave(true);
  await tick();
  assert.match(app.nodes.quizQuestion.textContent, /Red Planet/);
  assert.doesNotMatch(app.nodes.quizFeedback.textContent, /Score saved/);
});

test('Science Explorer ignores an old score-save response after restart', async () => {
  let resolveSave;
  const root = makeNode();
  const parts = {
    question: makeNode(), options: makeNode(), feedback: makeNode(), score: makeNode(),
    progress: makeNode(), next: makeNode(), restart: makeNode()
  };
  root.querySelector = selector => ({
    '[data-science-question]':parts.question,
    '[data-science-options]':parts.options,
    '[data-science-feedback]':parts.feedback,
    '[data-science-score]':parts.score,
    '[data-science-progress]':parts.progress,
    '[data-science-next]':parts.next,
    '[data-science-restart]':parts.restart
  })[selector] || null;
  const document = {
    getElementById(id) { return id === 'scienceExplorer' ? root : null; },
    createElement() { return makeNode(); },
    addEventListener() {}
  };
  const window = {
    takiyaLang:'en', isTakiyaUserLoggedIn:()=>true,
    saveTakiyaGameScore:()=>new Promise(resolve=>{resolveSave=resolve;})
  };
  const deterministicMath = Object.create(Math);
  deterministicMath.random = () => 0;
  vm.runInNewContext(fs.readFileSync('games/science-explorer.js','utf8'), {document,window,Math:deterministicMath,console,Promise});
  const choose = i => parts.options.listeners.click({target:{closest:()=>parts.options.children[i]}});
  for(let q=0;q<8;q++){choose(q===0?2:0);if(q<7)parts.next.click();}
  await tick();
  assert.equal(typeof resolveSave, 'function');
  parts.restart.click();
  assert.equal(parts.progress.textContent, '1 / 8');
  resolveSave(true);
  await tick();
  assert.equal(parts.progress.textContent, '1 / 8');
  assert.equal(parts.feedback.textContent, '');
});
