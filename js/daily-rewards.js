(() => {
  'use strict';

  const STORAGE_KEY = 'takiyaDailyDemoRewards';
  const DAYS = 7;
  const grid = document.getElementById('dailyRewardsGrid');
  const status = document.getElementById('checkinStatus');
  const languageSelect = document.getElementById('languageSelect');
  if (!grid || !status) return;

  let memoryState = { lastClaim: '', day: 1 };
  let storageAvailable = true;

  const localDateKey = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  };

  const readState = () => {
    if (!storageAvailable) return memoryState;
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && typeof saved.lastClaim === 'string' &&
          Number.isInteger(saved.day) && saved.day >= 1 && saved.day <= DAYS) {
        memoryState = saved;
      }
    } catch (error) {
      storageAvailable = false;
    }
    return memoryState;
  };

  const saveState = (state) => {
    memoryState = state;
    if (!storageAvailable) return false;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      storageAvailable = false;
      return false;
    }
  };

  const isBangla = () => languageSelect && languageSelect.value === 'bn';

  const render = () => {
    const state = readState();
    const today = localDateKey();
    const alreadyClaimed = state.lastClaim === today;
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = localDateKey(yesterday);
    let activeDay = state.day;

    if (!alreadyClaimed && state.lastClaim && state.lastClaim !== yesterdayKey) {
      activeDay = 1;
    }

    const bn = isBangla();
    grid.innerHTML = Array.from({ length: DAYS }, (_, index) => {
      const day = index + 1;
      const claimed = alreadyClaimed ? day <= state.day : day < activeDay;
      const isCurrent = !alreadyClaimed && day === activeDay;
      const label = bn ? 'দিন ' + day : 'Day ' + day;
      const reward = bn ? '১.০ ডেমো ক্রেডিট' : '1.0 Demo Credit';
      const action = isCurrent
        ? '<button type="button" data-daily-claim>' + (bn ? 'আজকের চেক-ইন নিন' : 'Claim today') + '</button>'
        : claimed
          ? '<span class="daily-reward-state">' + (bn ? 'সম্পন্ন' : 'Completed') + '</span>'
          : '<span class="daily-reward-state">' + (bn ? 'পরবর্তী' : 'Upcoming') + '</span>';
      return '<article class="daily-reward-card' + (claimed ? ' is-claimed' : '') + (isCurrent ? ' is-current' : '') + '">' +
        '<strong>' + label + '</strong><span>' + reward + '</span>' + action + '</article>';
    }).join('');

    if (alreadyClaimed) {
      status.textContent = bn
        ? 'আজকের চেক-ইন সম্পন্ন। এটি শুধু এই ডিভাইসে সংরক্ষিত; ওয়ালেটে কোনো অর্থ বা পয়েন্ট যোগ হয়নি।'
        : 'Today’s check-in is complete. This is saved on this device only; no money or points were added to your wallet.';
    } else if (!storageAvailable) {
      status.textContent = bn
        ? 'এই ব্রাউজারে সংরক্ষণ করা যাচ্ছে না। পেজ বন্ধ করলে ডেমো অগ্রগতি হারাতে পারে।'
        : 'This browser cannot save progress. Demo progress may be lost when the page closes.';
    } else {
      status.textContent = bn
        ? 'আজকের চেক-ইন নিন। ডেমো অগ্রগতি শুধু এই ডিভাইসে থাকবে; ওয়ালেটে কিছু যোগ হবে না।'
        : 'Claim today’s check-in. Demo progress stays on this device only; nothing is added to your wallet.';
    }
  };

  grid.addEventListener('click', (event) => {
    const button = event.target.closest('[data-daily-claim]');
    if (!button) return;

    const state = readState();
    const today = localDateKey();
    if (state.lastClaim === today) {
      render();
      return;
    }

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const nextDay = state.lastClaim === localDateKey(yesterday)
      ? Math.min(state.day + 1, DAYS)
      : 1;

    saveState({ lastClaim: today, day: nextDay });
    render();
  });

  if (languageSelect) languageSelect.addEventListener('change', render);
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) render();
  });

  render();
})();