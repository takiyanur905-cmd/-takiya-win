document.addEventListener('DOMContentLoaded', () => {
  const vip = document.getElementById('vip');
  if (!vip) return;
  const tabs = [...vip.querySelectorAll('[data-vip-tab]')];
  const panels = [...vip.querySelectorAll('[data-vip-panel]')];
  tabs.forEach(tab => tab.addEventListener('click', () => {
    const selected = tab.dataset.vipTab;
    tabs.forEach(item => {
      const active = item === tab;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
    });
    panels.forEach(panel => { panel.hidden = panel.dataset.vipPanel !== selected; });
  }));
});
