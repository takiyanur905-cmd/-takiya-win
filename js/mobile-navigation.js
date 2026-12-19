(function () {
  'use strict';

  const toggle = document.getElementById('menuToggle');
  const sidebar = document.getElementById('siteSidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  if (!toggle || !sidebar || !backdrop) return;

  const mobileQuery = window.matchMedia('(max-width: 760px)');
  const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  let previousBodyOverflow = '';

  function setOpen(open, returnFocus) {
    const wasOpen = toggle.getAttribute('aria-expanded') === 'true';
    sidebar.classList.toggle('is-open', open);
    backdrop.classList.toggle('is-visible', open);
    toggle.setAttribute('aria-expanded', String(open));
    sidebar.setAttribute('aria-hidden', String(!open && mobileQuery.matches));
    backdrop.setAttribute('aria-hidden', String(!open));

    if (mobileQuery.matches) {
      if (open && !wasOpen) {
        previousBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const firstItem = Array.from(sidebar.querySelectorAll(focusableSelector))
          .find(item => item.getClientRects().length > 0);
        if (firstItem) firstItem.focus();
      }
    }

    if (!open && wasOpen) document.body.style.overflow = previousBodyOverflow;
    if (!open && returnFocus) toggle.focus();
  }

  toggle.addEventListener('click', function () {
    setOpen(toggle.getAttribute('aria-expanded') !== 'true', false);
  });

  backdrop.addEventListener('click', function () {
    setOpen(false, true);
  });

  sidebar.addEventListener('click', function (event) {
    const item = event.target.closest('a, [data-browse-category], [data-browse-provider-category]');
    if (item) setOpen(false, false);
  });

  document.addEventListener('keydown', function (event) {
    if (toggle.getAttribute('aria-expanded') !== 'true') return;

    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false, true);
      return;
    }

    if (event.key !== 'Tab' || !mobileQuery.matches) return;
    const items = Array.from(sidebar.querySelectorAll(focusableSelector))
      .filter(item => item.getClientRects().length > 0);
    if (!items.length) {
      event.preventDefault();
      sidebar.focus();
      return;
    }

    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || !sidebar.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !sidebar.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  });

  window.addEventListener('resize', function () {
    if (!mobileQuery.matches && toggle.getAttribute('aria-expanded') === 'true') setOpen(false, false);
  });

  if (typeof mobileQuery.addEventListener === 'function') {
    mobileQuery.addEventListener('change', function () {
      setOpen(false, false);
    });
  }

  setOpen(false, false);
})();
