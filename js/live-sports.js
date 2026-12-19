(() => {
  'use strict';

  const section = document.getElementById('liveSports');
  const list = document.getElementById('liveSportsEvents');
  const status = document.getElementById('liveSportsStatus');
  const refresh = document.getElementById('refreshLiveSports');
  if (!section || !list || !status || !refresh) return;

  let loading = false;
  let currentEvents = [];
  const language = () => document.documentElement.lang === 'bn' ? 'bn' : 'en';
  const messages = {
    en: {
      loading: 'Loading verified sports data…',
      unconfigured: 'Live sports provider is not connected yet.',
      unavailable: 'Live sports data is temporarily unavailable.',
      empty: 'No verified live or scheduled matches are available.',
      failed: 'Could not load sports data. Please try again.',
      refresh: 'Refresh'
    },
    bn: {
      loading: 'যাচাইকৃত খেলার তথ্য লোড হচ্ছে…',
      unconfigured: 'এখনো লাইভ স্পোর্টস প্রোভাইডার সংযুক্ত হয়নি।',
      unavailable: 'এই মুহূর্তে লাইভ খেলার তথ্য পাওয়া যাচ্ছে না।',
      empty: 'যাচাইকৃত কোনো লাইভ বা নির্ধারিত ম্যাচ পাওয়া যায়নি।',
      failed: 'খেলার তথ্য লোড করা যায়নি। আবার চেষ্টা করুন।',
      refresh: 'রিফ্রেশ'
    }
  };

  function showMessage(key) {
    currentEvents = [];
    status.textContent = messages[language()][key] || messages[language()].unavailable;
    list.replaceChildren();
  }

  function render(events) {
    currentEvents = events;
    const fragment = document.createDocumentFragment();
    events.forEach(event => {
      const card = document.createElement('article');
      card.className = 'live-sports-card';
      const competition = document.createElement('strong');
      competition.textContent = event.competition + ' · ' + event.sport;
      const teams = document.createElement('p');
      teams.textContent = event.home + ' vs ' + event.away;
      const meta = document.createElement('small');
      const parsedDate = event.startTime ? new Date(event.startTime) : null;
      const date = parsedDate && Number.isFinite(parsedDate.getTime())
        ? parsedDate.toLocaleString(language() === 'bn' ? 'bn-BD' : 'en-GB')
        : '';
      meta.textContent = [event.status, event.score, date].filter(Boolean).join(' · ');
      card.append(competition, teams, meta);
      fragment.append(card);
    });
    list.replaceChildren(fragment);
    status.textContent = events.length ? '' : messages[language()].empty;
  }

  async function load() {
    if (loading) return;
    loading = true;
    refresh.disabled = true;
    status.textContent = messages[language()].loading;
    try {
      const response = await fetch('/api/live-sports', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      const payload = await response.json();
      if (response.ok && payload.status === 'connected' && Array.isArray(payload.events)) {
        const validEvents = payload.events.filter(event => event &&
          ['competition', 'sport', 'home', 'away', 'status'].every(key =>
            typeof event[key] === 'string' && event[key].trim()
          )
        );
        render(validEvents);
      }
      else if (payload.status === 'unconfigured') showMessage('unconfigured');
      else showMessage('unavailable');
    } catch {
      showMessage('failed');
    } finally {
      loading = false;
      refresh.disabled = false;
    }
  }

  refresh.addEventListener('click', load);
  document.addEventListener('takiya-page-shown', event => {
    if (event.detail && event.detail.page === 'liveSports') load();
  });
  document.addEventListener('takiya-language-changed', () => {
    if (currentEvents.length) {
      render(currentEvents);
      return;
    }
    const current = status.textContent;
    if (current) {
      const key = Object.keys(messages.en).find(name => messages.en[name] === current || messages.bn[name] === current);
      if (key) status.textContent = messages[language()][key];
    }
  });
  load();
})();
