// Light/dark toggle, remembered per viewer. Shared by the cover, the diary, the slides and the web
// manuals, so it depends on nothing else. Pages start dark (data-theme="dark" on <html>).
(() => {
  const KEY = 'diary-theme';
  const root = document.documentElement;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  } catch {}
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-theme-toggle]')) return;
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    try {
      localStorage.setItem(KEY, JSON.stringify(root.dataset.theme));
    } catch {}
  });
})();
