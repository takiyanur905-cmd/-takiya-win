(function () {
  'use strict';

  const toggle = document.getElementById('menuToggle');
  const sidebar = document.getElementById('siteSidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  if (!toggle || !sidebar || !backdrop) return;

  function setOpen(open, returnFocus) {
    sidebar.classList.toggle('is-open', open);
    backdrop.classList.toggle('is-visible', open);
    toggle.setAttribute('aria-expanded', String(open));
    sidebar.setAttribute('aria-hidden', String(!open && window.matchMedia('(max-width: 760px)').matches));
    backdrop.setAttribute('aria-hidden', String(!open));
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
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false, true);
    }
  });

  window.addEventListener('resize', function () {
    if (!window.matchMedia('(max-width: 760px)').matches) setOpen(false, false);
  });

  setOpen(false, false);
})();
