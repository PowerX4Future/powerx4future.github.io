(() => {
  'use strict';
  const toggle = document.querySelector('#toggle');
  const nav = document.querySelector('#navigation');
  function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    nav.classList.toggle('open', open);
  }
  toggle.onclick = () => setMenu(!nav.classList.contains('open'));
  document.addEventListener('click', e => {
    if (!toggle.contains(e.target)) setMenu(false);
  });
  document.addEventListener('focusin', e => {
    if (!e.target.closest('.navbar')) setMenu(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('open')) {
      setMenu(false);
      toggle.focus();
    }
  });
  window.addEventListener('pageshow', () => setMenu(false));
  const copy = document.querySelector('#copy');
  if (copy) {
    const label = copy.querySelector('span');
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(copy.dataset.address);
        label.textContent = 'Email address copied';
        setTimeout(() => {label.textContent = 'Copy email address';}, 2200);
      } catch { window.prompt('Copy the email address', copy.dataset.address); }
    };
  }
})();
