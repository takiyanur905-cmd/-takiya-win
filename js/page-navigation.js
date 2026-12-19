(function () {
  'use strict';

  const main = document.querySelector('main');
  if (!main) return;

  const pages = Array.from(main.querySelectorAll(':scope > .panel[id]'));
  const pageIds = new Set(pages.map(page => page.id));
  if (!pages.length) return;

  function normalizeVipPage(page) {
    return ['specialist', 'weekly', 'monthly'].includes(page) ? page : 'specialist';
  }

  function vipPageFromLocation() {
    const params = new URLSearchParams(window.location.search);
    if (params.has('vip')) {
      return normalizeVipPage(params.get('vip'));
    }
    const path = window.location.pathname.endsWith('/') ? window.location.pathname.slice(0, -1) || '/' : window.location.pathname;
    return ({
      '/vip': 'specialist',
      '/vip/specialist': 'specialist',
      '/vip/weekly-rewards': 'weekly',
      '/vip/monthly-rewards': 'monthly'
    })[path] || null;
  }

  function decodeHash(hash) {
    try {
      return decodeURIComponent(hash.replace(/^#/, ''));
    } catch (error) {
      return '';
    }
  }

  function pageFromLocation() {
    if (vipPageFromLocation() !== null && pageIds.has('vip')) return 'vip';
    const hash = decodeHash(window.location.hash);
    return pageIds.has(hash) ? hash : 'home';
  }

  function showPage(id, updateHistory, vipPage) {
    const target = pageIds.has(id) ? id : 'home';
    pages.forEach(page => {
      const active = page.id === target;
      page.classList.toggle('page-inactive', !active);
      page.setAttribute('aria-hidden', String(!active));
    });

    document.querySelectorAll('#siteSidebar a[href]').forEach(link => {
      const url = new URL(link.href, window.location.href);
      const active = url.hash === '#' + target ||
        (target === 'vip' && url.searchParams.has('vip'));
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    if (updateHistory) {
      const nextUrl = target === 'vip'
        ? '/?vip=' + encodeURIComponent(vipPage || vipPageFromLocation() || 'specialist')
        : (target === 'home' ? '/' : '/#' + target);
      window.history.pushState({ takiyaPage: target }, '', nextUrl);
    }
    if (target === 'vip') {
      const selectedVipPage = vipPage || vipPageFromLocation() || 'specialist';
      document.dispatchEvent(new CustomEvent('takiya-vip-page-change', { detail: { page: selectedVipPage } }));
    }
    document.dispatchEvent(new CustomEvent('takiya-page-shown', { detail: { page: target } }));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  document.addEventListener('click', function (event) {
    const link = event.target.closest('a[href]');
    if (link) {
      const url = new URL(link.href, window.location.href);
      const vipPath = url.pathname.endsWith('/') ? url.pathname.slice(0, -1) || '/' : url.pathname;
      const vipPathPage = ({ '/vip': 'specialist', '/vip/specialist': 'specialist', '/vip/weekly-rewards': 'weekly', '/vip/monthly-rewards': 'monthly' })[vipPath];
      const vipLink = url.origin === window.location.origin && (url.searchParams.has('vip') || Boolean(vipPathPage));
      const hash = decodeHash(url.hash);
      if (vipLink && pageIds.has('vip')) {
        event.preventDefault();
        showPage('vip', true, normalizeVipPage(url.searchParams.get('vip') || vipPathPage || 'specialist'));
        return;
      }
      if (url.origin === window.location.origin && pageIds.has(hash)) {
        event.preventDefault();
        showPage(hash, true);
        return;
      }
    }

    const pageButton = event.target.closest('[data-open-page]');
    if (pageButton && pageIds.has(pageButton.dataset.openPage)) {
      event.preventDefault();
      showPage(pageButton.dataset.openPage, true);
      return;
    }

    const categoryButton = event.target.closest('[data-browse-category]');
    const providerButton = event.target.closest('[data-browse-provider-category]');
    const gameButton = event.target.closest('[data-open-game]');
    if (categoryButton && pageIds.has('games')) showPage('games', true);
    else if (providerButton && pageIds.has('referenceProviderCatalog')) showPage('referenceProviderCatalog', true);
    else if (gameButton && pageIds.has('games')) showPage('games', true);
  });

  window.addEventListener('popstate', function () {
    showPage(pageFromLocation(), false);
  });
  window.addEventListener('hashchange', function () {
    showPage(pageFromLocation(), false);
  });

  showPage(pageFromLocation(), false);
})();