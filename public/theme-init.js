'use strict';
try {
  const t = localStorage.getItem('coopy_theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  if (localStorage.getItem('coopy_sb_mini') === '1' && window.innerWidth > 900) {
    document.documentElement.classList.add('sb-mini');
  }
} catch {}
