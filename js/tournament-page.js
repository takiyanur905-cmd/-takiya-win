document.addEventListener('DOMContentLoaded', () => {
  const section = document.getElementById('tournament');
  if (!section) return;
  const filters = [...section.querySelectorAll('[data-tournament-filter]')];
  const empty = section.querySelector('[data-tournament-empty]');
  const title = section.querySelector('[data-tournament-empty-title]');
  const copy = section.querySelector('[data-tournament-empty-copy]');
  const status = section.querySelector('#tournamentFeedStatus');
  const list = section.querySelector('#tournamentEvents');
  const refresh = section.querySelector('#refreshTournaments');
  if (!filters.length || !empty || !title || !copy || !status || !list || !refresh) return;

  const messages = {
    en: {
      loading: 'Loading verified tournaments…',
      unconfigured: 'Tournament provider is not connected yet.',
      unavailable: 'Tournament information is temporarily unavailable.',
      failed: 'Could not load tournaments. Please try again.',
      none: 'No tournaments available',
      all: 'There are no published tournament records yet.',
      ongoing: 'No verified ongoing tournaments.',
      upcoming: 'No verified upcoming tournaments.',
      completed: 'No verified completed tournaments.',
      refresh: 'Refresh tournaments'
    },
    bn: {
      loading: 'যাচাইকৃত টুর্নামেন্ট লোড হচ্ছে…',
      unconfigured: 'এখনো টুর্নামেন্ট প্রোভাইডার সংযুক্ত হয়নি।',
      unavailable: 'এই মুহূর্তে টুর্নামেন্টের তথ্য পাওয়া যাচ্ছে না।',
      failed: 'টুর্নামেন্ট লোড করা যায়নি। আবার চেষ্টা করুন।',
      none: 'কোনো টুর্নামেন্ট পাওয়া যায়নি',
      all: 'এখনো কোনো প্রকাশিত টুর্নামেন্টের তথ্য নেই।',
      ongoing: 'কোনো যাচাইকৃত চলমান টুর্নামেন্ট নেই।',
      upcoming: 'কোনো যাচাইকৃত আসন্ন টুর্নামেন্ট নেই।',
      completed: 'কোনো যাচাইকৃত সম্পন্ন টুর্নামেন্ট নেই।',
      refresh: 'টুর্নামেন্ট রিফ্রেশ'
    }
  };
  let events = [];
  let active = 'all';
  let emptyMessageKey = 'all';
  let loading = false;
  const language = () => document.documentElement.lang === 'bn' ? 'bn' : 'en';
  const statusLabels = {
    en: { ongoing: 'Ongoing', upcoming: 'Upcoming', completed: 'Completed' },
    bn: { ongoing: 'চলমান', upcoming: 'আসন্ন', completed: 'সম্পন্ন' }
  };

  function setEmpty(messageKey) {
    emptyMessageKey = Object.prototype.hasOwnProperty.call(messages.en, messageKey) ? messageKey : 'all';
    const words = messages[language()];
    title.textContent = words.none;
    copy.textContent = words[emptyMessageKey] || words.all;
    empty.hidden = false;
    list.replaceChildren();
  }

  function render() {
    const visible = events.filter(event => active === 'all' || event.status === active);
    const fragment = document.createDocumentFragment();
    visible.forEach(event => {
      const card = document.createElement('article');
      card.className = 'tournament-event-card';
      const heading = document.createElement('strong');
      heading.textContent = event.title;
      const game = document.createElement('p');
      game.textContent = event.game;
      const meta = document.createElement('small');
      const parsedDate = event.startTime ? new Date(event.startTime) : null;
      const date = parsedDate && Number.isFinite(parsedDate.getTime())
        ? parsedDate.toLocaleString(language() === 'bn' ? 'bn-BD' : 'en-GB')
        : '';
      meta.textContent = [statusLabels[language()][event.status] || event.status, date].filter(Boolean).join(' · ');
      card.append(heading, game, meta);
      if (event.description) {
        const description = document.createElement('p');
        description.textContent = event.description;
        card.append(description);
      }
      if (event.result && event.status === 'completed') {
        const result = document.createElement('p');
        result.className = 'tournament-event-result';
        result.textContent = event.result;
        card.append(result);
      }
      fragment.append(card);
    });
    list.replaceChildren(fragment);
    empty.hidden = visible.length > 0;
    if (!visible.length) setEmpty(events.length ? active : 'all');
    status.textContent = '';
    filters.forEach(button => {
      const selected = button.dataset.tournamentFilter === active;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  async function load() {
    if (loading) return;
    loading = true;
    refresh.disabled = true;
    status.textContent = messages[language()].loading;
    try {
      const response = await fetch('/api/tournaments', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      const payload = await response.json();
      if (response.ok && payload.status === 'connected' && Array.isArray(payload.events)) {
        events = payload.events.filter(event => event &&
          typeof event.title === 'string' && event.title.trim() &&
          typeof event.game === 'string' && event.game.trim() &&
          ['ongoing', 'upcoming', 'completed'].includes(event.status)
        );
        render();
      } else {
        events = [];
        list.replaceChildren();
        empty.hidden = false;
        setEmpty('all');
        status.textContent = messages[language()][payload.status === 'unconfigured' ? 'unconfigured' : 'unavailable'];
      }
    } catch {
      events = [];
      list.replaceChildren();
      empty.hidden = false;
      setEmpty('all');
      status.textContent = messages[language()].failed;
    } finally {
      loading = false;
      refresh.disabled = false;
    }
  }

  filters.forEach(button => button.addEventListener('click', () => {
    active = button.dataset.tournamentFilter;
    render();
  }));
  refresh.addEventListener('click', load);
  document.addEventListener('takiya-page-shown', event => {
    if (event.detail && event.detail.page === 'tournament') load();
  });
  document.addEventListener('takiya-language-changed', () => {
    if (events.length) {
      render();
      return;
    }
    const currentStatus = status.textContent;
    const messageKey = Object.keys(messages.en).find(key =>
      messages.en[key] === currentStatus || messages.bn[key] === currentStatus
    );
    if (messageKey) status.textContent = messages[language()][messageKey];
    setEmpty(emptyMessageKey);
  });
  load();
});
