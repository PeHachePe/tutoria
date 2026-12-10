// Light/dark toggle, remembered per viewer. Shared by the cover, the diary and the slides, so it
// depends on nothing else (the cover has no data.js).
(() => {
  const KEY = 'diary-theme';
  const root = document.documentElement;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved) root.dataset.theme = saved;
  } catch {}
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-theme-toggle]')) return;
    const dark = root.dataset.theme
      ? root.dataset.theme === 'dark'
      : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try {
      localStorage.setItem(KEY, JSON.stringify(root.dataset.theme));
    } catch {}
  });
})();
