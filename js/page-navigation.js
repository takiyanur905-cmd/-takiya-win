(function () {
  'use strict';

  const main = document.querySelector('main');
  if (!main) return;

  const pages = Array.from(main.querySelectorAll(':scope > .panel[id]'));
  const pageIds = new Set(pages.map(page => page.id));
  if (!pages.length) return;

  function pageFromLocation() {
    const params = new URLSearchParams(window.location.search);
    if (params.has('vip') && pageIds.has('vip')) return 'vip';
    const hash = decodeURIComponent(window.location.hash.replace(/^#/, ''));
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
        ? '/?vip=' + encodeURIComponent(vipPage || new URLSearchParams(window.location.search).get('vip') || 'specialist')
        : (target === 'home' ? '/' : '/#' + target);
      window.history.pushState({ takiyaPage: target }, '', nextUrl);
    }
    if (target === 'vip') {
      const selectedVipPage = vipPage || new URLSearchParams(window.location.search).get('vip') || 'specialist';
      document.dispatchEvent(new CustomEvent('takiya-vip-page-change', { detail: { page: selectedVipPage } }));
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  document.addEventListener('click', function (event) {
    const link = event.target.closest('a[href]');
    if (link) {
      const url = new URL(link.href, window.location.href);
      const vipLink = url.origin === window.location.origin && url.searchParams.has('vip');
      const hash = url.hash ? decodeURIComponent(url.hash.slice(1)) : '';
      if (vipLink && pageIds.has('vip')) {
        event.preventDefault();
        showPage('vip', true, url.searchParams.get('vip') || 'specialist');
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