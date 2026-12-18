document.addEventListener('DOMContentLoaded', () => {
  const section = document.getElementById('tournament');
  if (!section) return;

  const filters = [...section.querySelectorAll('[data-tournament-filter]')];
  const title = section.querySelector('[data-tournament-empty-title]');
  const copy = section.querySelector('[data-tournament-empty-copy]');
  const validFilters = new Set(['all', 'ongoing', 'upcoming', 'completed']);
  if (!filters.length) return;

  const messages = {
    all: {
      en: ['No tournaments available', 'There are no published tournament records yet. Check again later for verified updates.'],
      bn: ['কোনো টুর্নামেন্ট পাওয়া যায়নি', 'এখনো কোনো প্রকাশিত টুর্নামেন্টের তথ্য নেই। যাচাইকৃত আপডেটের জন্য পরে আবার দেখুন।']
    },
    ongoing: {
      en: ['No ongoing tournaments', 'There are no verified ongoing tournament records at the moment.'],
      bn: ['এখন কোনো টুর্নামেন্ট চলছে না', 'এই মুহূর্তে চলমান কোনো যাচাইকৃত টুর্নামেন্টের তথ্য নেই।']
    },
    upcoming: {
      en: ['No upcoming tournaments', 'No upcoming tournament has been published yet. Check back for confirmed schedules.'],
      bn: ['কোনো আসন্ন টুর্নামেন্ট নেই', 'এখনো কোনো আসন্ন টুর্নামেন্ট প্রকাশ করা হয়নি। নিশ্চিত সময়সূচির জন্য পরে দেখুন।']
    },
    completed: {
      en: ['No completed tournaments', 'There are no completed tournament records to show yet.'],
      bn: ['সম্পন্ন টুর্নামেন্ট নেই', 'দেখানোর মতো কোনো সম্পন্ন টুর্নামেন্টের তথ্য এখনো নেই।']
    }
  };

  function selectFilter(filter) {
    if (!validFilters.has(filter)) filter = 'all';
    const language = document.documentElement.lang === 'bn' ? 'bn' : 'en';
    const message = messages[filter];
    if (title) {
      title.dataset.en = message.en[0];
      title.dataset.bn = message.bn[0];
      title.textContent = message[language][0];
    }
    if (copy) {
      copy.dataset.en = message.en[1];
      copy.dataset.bn = message.bn[1];
      copy.textContent = message[language][1];
    }

    filters.forEach(button => {
      const active = button.dataset.tournamentFilter === filter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  filters.forEach(button => {
    button.addEventListener('click', () => selectFilter(button.dataset.tournamentFilter));
  });

  const languageObserver = typeof MutationObserver === 'function' ? new MutationObserver(() => {
    const active = filters.find(button => button.getAttribute('aria-pressed') === 'true');
    selectFilter(active ? active.dataset.tournamentFilter : 'all');
  }) : null;
  if (languageObserver) languageObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  selectFilter('all');
});
