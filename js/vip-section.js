document.addEventListener('DOMContentLoaded', () => {
  const vip = document.getElementById('vip');
  if (!vip) return;
  const routeMap = {
    '/vip': 'levels',
    '/vip/': 'levels',
    '/vip/specialist': 'levels',
    '/vip/weekly-rewards': 'weekly',
    '/vip/monthly-rewards': 'monthly'
  };
  const params = new URLSearchParams(window.location.search);
  const queryPage = params.get('vip');
  const selected = ({ specialist: 'levels', weekly: 'weekly', monthly: 'monthly' })[queryPage] || routeMap[window.location.pathname] || 'levels';
  const titles = {
    levels: { en: 'VIP Specialist', bn: 'VIP বিশেষাধিকার' },
    weekly: { en: 'Weekly Rewards', bn: 'সাপ্তাহিক পুরস্কার' },
    monthly: { en: 'Monthly Rewards', bn: 'মাসিক পুরস্কার' }
  };
  const language = document.documentElement.lang || 'en';
  vip.querySelectorAll('[data-vip-panel]').forEach(panel => {
    panel.hidden = panel.dataset.vipPanel !== selected;
  });
  vip.querySelectorAll('[data-vip-page-link]').forEach(link => {
    const active = link.dataset.vipPageLink === selected;
    link.classList.toggle('is-active', active);
    link.setAttribute('aria-current', active ? 'page' : 'false');
  });
  const title = vip.querySelector('[data-vip-page-title]');
  if (title) {
    title.textContent = titles[selected][language] || titles[selected].en;
    title.dataset.en = titles[selected].en;
    title.dataset.bn = titles[selected].bn;
  }
  document.title = (titles[selected][language] || titles[selected].en) + ' | Takiya Win';
});