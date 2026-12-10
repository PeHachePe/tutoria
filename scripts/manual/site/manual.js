// The web manuals (step 7.4h4d): search, the task in view, the menu on a phone and the screenshots
// opened larger. The page reads fine without it.
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  document.documentElement.classList.add('js');

  const tasks = $$('main .task');
  const links = new Map($$('.side li a').map((a) => [a.getAttribute('href').slice(1), a]));
  const search = $('#search');
  const count = $('#count');
  const empty = $('#empty');

  /** The text of each task, without accents or capitals, so «ayuda» finds «Ayuda» and «pagina» «página». */
  const normalise = (text) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const haystacks = new Map(tasks.map((task) => [task, normalise(task.textContent)]));

  function filter() {
    const words = normalise(search.value).split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const task of tasks) {
      const match = words.every((word) => haystacks.get(task).includes(word));
      task.hidden = !match;
      const link = links.get(task.id);
      if (link) link.parentElement.hidden = !match;
      if (match) shown += 1;
    }
    // A group label with no task left under it would hang alone
    for (const label of $$('.side .group')) {
      const list = label.nextElementSibling;
      label.hidden = [...list.children].every((li) => li.hidden);
    }
    empty.hidden = shown > 0;
    count.textContent = words.length
      ? `${shown} ${shown === 1 ? 'tarea encontrada' : 'tareas encontradas'}`
      : '';
  }
  search.addEventListener('input', filter);
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && search.value) {
      search.value = '';
      filter();
    }
  });

  // The task in view, marked in the index: the last one whose top has reached the top bar
  let current = null;
  let waiting = false;
  // Scrolls the index, never the page, so the link in view shows
  const keepInView = (link) => {
    const box = $('#side').getBoundingClientRect();
    const at = link.getBoundingClientRect();
    if (at.top < box.top || at.bottom > box.bottom) {
      $('#side').scrollTop += at.top - box.top - box.height / 3;
    }
  };
  const mark = () => {
    waiting = false;
    const seen = tasks.filter((task) => !task.hidden && task.getBoundingClientRect().top <= 120);
    const link = links.get(seen.at(-1)?.id);
    if (link === current) return;
    current?.removeAttribute('aria-current');
    link?.setAttribute('aria-current', 'true');
    if (link) keepInView(link);
    current = link ?? null;
  };
  addEventListener(
    'scroll',
    () => {
      if (!waiting) requestAnimationFrame(mark);
      waiting = true;
    },
    { passive: true },
  );
  mark();

  // The index on a phone
  const side = $('#side');
  const menu = $('#menu');
  const setMenu = (open) => {
    side.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
  };
  menu.addEventListener('click', () => setMenu(!side.classList.contains('open')));
  side.addEventListener('click', (event) => {
    if (event.target.closest('a')) setMenu(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && side.classList.contains('open')) {
      setMenu(false);
      menu.focus();
    }
  });

  // The screenshots, larger
  const dialog = $('#zoom');
  const big = $('img', dialog);
  let opener = null;
  document.addEventListener('click', (event) => {
    const button = event.target.closest('.zoom');
    if (button) {
      opener = button;
      big.src = button.dataset.src;
      big.alt = $('img', button).alt;
      dialog.showModal();
    } else if (event.target === dialog) {
      dialog.close();
    }
  });
  dialog.addEventListener('close', () => opener?.focus());

  // Open at the task of the link, also if the search had hidden it
  addEventListener('hashchange', () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.hidden) {
      search.value = '';
      filter();
      target.scrollIntoView();
    }
  });
})();
