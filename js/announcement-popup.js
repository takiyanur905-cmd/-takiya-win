document.addEventListener('DOMContentLoaded', () => {
  const trigger = document.getElementById('openAnnouncementPopup');
  const dialog = document.getElementById('announcementDialog');
  const closeButton = document.getElementById('closeAnnouncementPopup');
  if (!trigger || !dialog || !closeButton) return;

  function openDialog() {
    if (dialog.open) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else {
      dialog.setAttribute('open', '');
      dialog.open = true;
    }
    trigger.setAttribute('aria-expanded', 'true');
  }

  function closeDialog() {
    if (!dialog.open) return;
    if (typeof dialog.close === 'function') dialog.close();
    else {
      dialog.removeAttribute('open');
      dialog.open = false;
    }
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus();
  }

  trigger.setAttribute('aria-expanded', 'false');
  trigger.addEventListener('click', openDialog);
  closeButton.addEventListener('click', closeDialog);
  dialog.addEventListener('click', event => {
    if (event.target === dialog) closeDialog();
  });
  dialog.addEventListener('close', () => {
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus();
  });
  dialog.querySelector('a')?.addEventListener('click', () => {
    if (typeof dialog.close === 'function') dialog.close();
  });
});
