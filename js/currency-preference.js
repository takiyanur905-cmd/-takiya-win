(() => {
  'use strict';

  const STORAGE_KEY = 'takiyaDisplayCurrency';
  const SUPPORTED = new Set(['USD', 'BRL', 'IDR', 'INR', 'MYR', 'NPR', 'PHP', 'THB']);
  const select = document.getElementById('displayCurrencySelect');
  const status = document.getElementById('displayCurrencyStatus');
  if (!select) return;

  const readSaved = () => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return SUPPORTED.has(saved) ? saved : 'USD';
    } catch {
      return 'USD';
    }
  };

  const apply = (currency, announce = false) => {
    const selected = SUPPORTED.has(currency) ? currency : 'USD';
    select.value = selected;
    document.documentElement.dataset.displayCurrency = selected;
    if (status && announce) {
      const language = String(window.takiyaLang || document.documentElement.lang || 'en').toLowerCase();
      status.textContent = language.startsWith('bn')
        ? selected + ' শুধু প্রদর্শন পছন্দ; ডেমো ব্যালেন্স বা পেমেন্ট পরিবর্তন হয় না।'
        : selected + ' is a display preference only; demo balances and payments are unchanged.';
    }
    document.dispatchEvent(new CustomEvent('takiya-currency-changed', {
      detail: { currency: selected, displayOnly: true }
    }));
  };

  apply(readSaved());
  select.addEventListener('change', () => {
    const currency = SUPPORTED.has(select.value) ? select.value : 'USD';
    try {
      window.localStorage.setItem(STORAGE_KEY, currency);
    } catch {
      // The selector still works for this page view if storage is unavailable.
    }
    apply(currency, true);
  });
})();
