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
  let currentPage = selected;
  const titles = {
    levels: { en: 'VIP Specialist', bn: 'VIP বিশেষাধিকার' },
    weekly: { en: 'Weekly Rewards', bn: 'সাপ্তাহিক পুরস্কার' },
    monthly: { en: 'Monthly Rewards', bn: 'মাসিক পুরস্কার' }
  };
  function renderVipPage(page) {
    const activePage = Object.prototype.hasOwnProperty.call(titles, page) ? page : 'levels';
    currentPage = activePage;
    const language = document.documentElement.lang || 'en';
    vip.querySelectorAll('[data-vip-panel]').forEach(panel => {
      panel.hidden = panel.dataset.vipPanel !== activePage;
    });
    vip.querySelectorAll('[data-vip-page-link]').forEach(link => {
      const active = link.dataset.vipPageLink === activePage;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    const title = vip.querySelector('[data-vip-page-title]');
    if (title) {
      title.textContent = titles[activePage][language] || titles[activePage].en;
      title.dataset.en = titles[activePage].en;
      title.dataset.bn = titles[activePage].bn;
    }
    document.title = (titles[activePage][language] || titles[activePage].en) + ' | Takiya Win';
  }

  renderVipPage(selected);
  document.addEventListener('takiya-language-changed', () => renderVipPage(currentPage));
  document.addEventListener('takiya-vip-page-change', event => {
    renderVipPage(({ specialist: 'levels', weekly: 'weekly', monthly: 'monthly' })[event.detail?.page] || 'levels');
  });
});