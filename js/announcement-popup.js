document.addEventListener('DOMContentLoaded', () => {
  const trigger = document.getElementById('openAnnouncementPopup');
  const dialog = document.getElementById('announcementDialog');
  const closeButton = document.getElementById('closeAnnouncementPopup');
  const dismissButton = document.getElementById('dismissAnnouncementPopup');
  const emptyState = document.getElementById('announcementDialogEmpty');
  const messagePanel = document.getElementById('announcementDialogContent');
  const messageTitle = document.getElementById('announcementMessageTitle');
  const messageBody = document.getElementById('announcementMessageBody');
  const AUTO_DISMISS_KEY = 'takiyaAnnouncementAutoDismissed';
  if (!trigger || !dialog || !closeButton) return;

  function autoDismissed() {
    try { return window.localStorage.getItem(AUTO_DISMISS_KEY) === 'true'; }
    catch { return false; }
  }

  function openDialog(force = false) {
    if (dialog.open) return true;
    if (!force && autoDismissed()) return false;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else {
      dialog.setAttribute('open', '');
      dialog.open = true;
    }
    trigger.setAttribute('aria-expanded', 'true');
    return true;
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
  trigger.addEventListener('click', () => openDialog(true));
  closeButton.addEventListener('click', closeDialog);
  if (dismissButton) {
    dismissButton.addEventListener('click', () => {
      try { window.localStorage.setItem(AUTO_DISMISS_KEY, 'true'); }
      catch { /* Manual announcement access remains available for this session. */ }
      closeDialog();
    });
  }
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

  document.addEventListener('takiya-announcement-ready', event => {
    const announcement = event.detail;
    if (!announcement || announcement.verified !== true ||
        typeof announcement.title !== 'string' || typeof announcement.message !== 'string' ||
        !messageTitle || !messageBody || !messagePanel) return;

    messageTitle.textContent = announcement.title.trim().slice(0, 160);
    messageBody.textContent = announcement.message.trim().slice(0, 2000);
    if (emptyState) emptyState.hidden = true;
    messagePanel.hidden = false;
    openDialog(false);
  });
});
