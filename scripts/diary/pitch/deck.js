// The presentation for the general public (PEC4). `?print` lays every slide out as a page, in its
// final state, for the PDF (npm run diary -- --pdf).
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const print = location.search.includes('print');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const boneShape =
  '<rect x="22" y="19" width="76" height="22"/><circle cx="22" cy="18" r="15"/><circle cx="22" cy="42" r="15"/><circle cx="98" cy="18" r="15"/><circle cx="98" cy="42" r="15"/>';
const bone = `<g stroke="#5B4B45" stroke-width="9" stroke-linejoin="round" fill="#5B4B45">${boneShape}</g><g fill="#FFF8EC">${boneShape}</g>`;
let id = 0;
/** The mascot of the app (src/app/shared/mascot/mascot.html), plus the bone in its mouth. */
const pug = (gaze = '') => {
  const p = `plaid${id++}`;
  return `<svg viewBox="0 0 200 200"><defs><pattern id="${p}" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#86573F"/><path d="M0 2.5H5M2.5 0V5" stroke="#A0705A" stroke-width="0.9"/></pattern></defs><g class="pug-head">
<g transform="translate(100 181) scale(1.25) translate(-100 -177)"><path d="M100 176 L80 166 Q74 177 80 188 Z" fill="url(#${p})"/><path d="M100 176 L120 166 Q126 177 120 188 Z" fill="url(#${p})"/><rect x="94" y="169" width="12" height="14" rx="4" fill="#6F4533"/></g>
<path d="M38 104 A62 62 0 0 1 162 104" fill="none" stroke="#3B4A63" stroke-width="7" stroke-linecap="round"/>
<path class="pug-ear" d="M60 56 Q20 42 12 96 Q36 98 66 74 Z" fill="#2B2320"/><path d="M140 56 Q180 42 188 96 Q164 98 134 74 Z" fill="#2B2320"/>
<ellipse cx="100" cy="110" rx="62" ry="58" fill="#EAD5B2"/><ellipse cx="100" cy="150" rx="50" ry="20" fill="#F3E4CB"/>
<g fill="#BE9C72"><path d="M85 63 Q100 54 115 63 Q100 59 85 63 Z"/><path d="M77 72 Q100 61 123 72 Q100 66 77 72 Z"/><path d="M84 80 Q100 72 116 80 Q100 76.5 84 80 Z"/></g>
<circle cx="75" cy="105" r="22" fill="#2E2522"/><circle cx="125" cy="105" r="22" fill="#2E2522"/><ellipse cx="100" cy="132" rx="38" ry="30" fill="#2E2522"/>
<g class="pug-eyes"><circle cx="75" cy="104" r="15.5" fill="#0D0908"/><circle cx="125" cy="104" r="15.5" fill="#0D0908"/><g fill="#F1E9E1"><path d="M61.5 110 Q66 118.5 75 119.5 Q67 115 63.5 107.5 Z"/><path d="M138.5 110 Q134 118.5 125 119.5 Q133 115 136.5 107.5 Z"/></g>
<g class="iris" transform="${gaze}"><circle cx="76" cy="104" r="11" fill="#4A2E1F"/><circle cx="126" cy="104" r="11" fill="#4A2E1F"/><circle cx="76" cy="104" r="6.5" fill="#0A0706"/><circle cx="126" cy="104" r="6.5" fill="#0A0706"/><circle cx="70" cy="98" r="5.2" fill="#FFF"/><circle cx="120" cy="98" r="5.2" fill="#FFF"/><circle cx="80.5" cy="109" r="2.2" fill="#FFF"/><circle cx="130.5" cy="109" r="2.2" fill="#FFF"/></g></g>
<path d="M100 129 L100 136" fill="none" stroke="#5B4B45" stroke-width="2.5" stroke-linecap="round"/><ellipse cx="108" cy="143.5" rx="6" ry="2.8" fill="#120D0C"/>
<g class="pug-tongue"><path d="M103 143 Q99 162 104 178 Q110 192 121 189 Q130 185 128 170 Q124 155 113 142 Z" fill="#E8899A"/><path d="M108 147 Q110 168 116 184" fill="none" stroke="#C8667A" stroke-width="2" stroke-linecap="round"/></g>
<path d="M86 139 Q100 147 114 139" fill="none" stroke="#5B4B45" stroke-width="2.5" stroke-linecap="round"/>
<g class="pug-bone"><g transform="translate(100 148) rotate(-5) scale(0.92) translate(-60 -30)">${bone}</g><path d="M74 128 Q100 120 126 128 Q128 141 115 144 Q106 145 100 139 Q94 145 85 144 Q72 141 74 128 Z" fill="#2E2522"/><path d="M100 129 L100 138 M83 143 Q94 145 100 138 Q106 145 117 143" fill="none" stroke="#5B4B45" stroke-width="2.5" stroke-linecap="round"/></g>
<ellipse cx="100" cy="121" rx="13" ry="8" fill="#0F0B0A"/><ellipse cx="95" cy="120" rx="2.5" ry="1.6" fill="#3A302C"/><ellipse cx="105" cy="120" rx="2.5" ry="1.6" fill="#3A302C"/>
<rect x="26" y="94" width="14" height="26" rx="6" fill="#3B4A63"/><rect x="160" y="94" width="14" height="26" rx="6" fill="#3B4A63"/><path d="M34 120 Q42 152 72 152" fill="none" stroke="#3B4A63" stroke-width="3.5" stroke-linecap="round"/><circle cx="74" cy="152" r="4.5" fill="#3B4A63"/></g></svg>`;
};

for (const el of $$('[data-logo]')) {
  el.innerHTML = pug();
  el.firstChild.style.display = 'block';
}
for (const el of $$('[data-bone]'))
  el.innerHTML = `<svg viewBox="-8 -8 136 76" style="width:100%;height:100%;overflow:visible"><g transform="rotate(-14 60 30)">${bone}</g></svg>`;

// The classroom: the same 24 desks, first all alike and then telling who needs help (figures of the capture).
const STATES = [
  'done',
  'busy',
  'done',
  'done',
  'none',
  'done',
  'done',
  'fail',
  'done',
  'busy',
  'done',
  'done',
  'none',
  'done',
  'done',
  'busy',
  'done',
  'fail',
  'done',
  'busy',
  'done',
  'none',
  'busy call',
  'done',
];
const GLYPH = {
  done: 'M34 29l9 9 17-18',
  busy: 'M22 20h30M22 30h44M22 40h22',
  fail: 'M36 20l20 20M56 20l-20 20',
  none: 'M36 30h20',
};
for (const room of $$('[data-room]')) {
  const lit = room.classList.contains('lit');
  room.innerHTML = STATES.map(
    (s, k) =>
      `<div class="desk ${s}" style="--k:${k}"><svg viewBox="0 0 92 78"><rect class="ring" x="-7" y="-7" width="106" height="92" rx="16"/><rect class="scr" width="92" height="60" rx="9"/><path class="ln" d="${lit ? GLYPH[s.split(' ')[0]] : GLYPH.busy}" fill="none" stroke-width="${lit ? 6 : 5}" stroke-linecap="round" stroke-linejoin="round"/><rect class="ft" x="28" y="66" width="36" height="8" rx="4"/></svg></div>`,
  ).join('');
}

const slides = $$('.slide');
const spots = slides.map((s) =>
  s.dataset.pug.split(';').map((p) => {
    const [x, y, w, mood = '', look = ''] = p.split(',');
    return { x: +x, y: +y, w: +w, mood, look };
  }),
);
const GAZE = { right: 'translate(3 1)', '': '' };

if (print) {
  slides.forEach((s, i) => {
    const p = spots[i].at(-1);
    const el = document.createElement('div');
    el.className = `pug-still ${p.mood.replace('run', 'chat')}`;
    el.style.cssText = `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.w}px`;
    el.innerHTML = pug(GAZE[p.look]);
    s[p.mood.includes('front') ? 'append' : 'prepend'](el);
  });
} else {
  const stage = $('#stage'),
    actor = $('#pug'),
    hopper = $('.hopper', actor),
    wipe = $('#wipe');
  hopper.innerHTML = pug();
  let scale = 1,
    cur = -1,
    timers = [],
    here = spots[0][0];
  const fit = () => {
    scale = Math.min(innerWidth / 1280, innerHeight / 720);
    stage.style.transform = `scale(${scale}) translate(-50%, -50%)`;
  };
  addEventListener('resize', fit);
  fit();
  const place = (p, hop = true, ms = 850) => {
    here = p;
    const first = !document.body.classList.contains('started');
    actor.className = `${p.mood} ${hop ? '' : 'running'}`;
    actor.style.transitionDuration = first ? '0s' : `${ms}ms`;
    actor.style.transitionTimingFunction = hop ? '' : 'linear';
    actor.style.transform = `translate(${p.x}px, ${p.y}px) scale(${p.w / 200})`;
    if (hop && !first) {
      void hopper.offsetWidth;
      actor.classList.add('hopping');
    }
  };
  const colour = (el) => getComputedStyle(el).getPropertyValue('--bg');
  const show = (i) => {
    i = Math.max(0, Math.min(slides.length - 1, i));
    if (i === cur) return;
    timers.forEach(clearTimeout);
    const [first, ...rest] = spots[i];
    const bg = colour(slides[i]);
    if (cur >= 0 && !still) {
      // The new colour opens from the dog
      const x = innerWidth / 2 + (here.x + here.w / 2 - 640) * scale,
        y = innerHeight / 2 + (here.y + here.w / 2 - 360) * scale;
      wipe.style.background = bg;
      wipe.animate(
        [
          { clipPath: `circle(0 at ${x}px ${y}px)` },
          { clipPath: `circle(150vmax at ${x}px ${y}px)` },
        ],
        { duration: 750, easing: 'cubic-bezier(0.5,0,0.3,1)', fill: 'forwards' },
      );
      timers.push(setTimeout(() => (document.body.style.background = bg), 760));
    } else document.body.style.background = wipe.style.background = bg;
    slides[cur]?.classList.remove('on');
    slides[i].classList.add('on');
    cur = i;
    if (still) place(spots[i].at(-1));
    else if ('run' in slides[i].dataset) {
      place(first);
      timers.push(
        setTimeout(() => place(rest[0], false, 3000), 900),
        setTimeout(() => {
          actor.className = 'chat';
        }, 3950),
      );
    } else {
      place(first);
      rest.forEach((p, k) => timers.push(setTimeout(() => place(p), 1500 * (k + 1))));
    }
    $('#nav output').textContent = `${i + 1} / ${slides.length}`;
    history.replaceState({ bg }, '', `#${i + 1}`);
    void stage.offsetWidth;
    document.body.classList.add('started');
  };
  const go = (d) => show(cur + d);
  for (const b of $$('[data-go]')) b.onclick = () => go(+b.dataset.go);
  addEventListener('keydown', (e) => {
    if (
      ['ArrowRight', 'PageDown', ' '].includes(e.key) &&
      !(e.key === ' ' && e.target.closest('button, a'))
    ) {
      e.preventDefault();
      go(1);
    } else if (['ArrowLeft', 'PageUp'].includes(e.key)) go(-1);
    else if (e.key === 'Home') show(0);
    else if (e.key === 'End') show(slides.length - 1);
  });
  let lastWheel = 0;
  addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) < 25 || Date.now() - lastWheel < 900) return;
      lastWheel = Date.now();
      go(e.deltaY > 0 ? 1 : -1);
    },
    { passive: true },
  );
  let sx = null;
  addEventListener('pointerdown', (e) => (sx = e.clientX));
  addEventListener('pointerup', (e) => {
    if (sx !== null && Math.abs(e.clientX - sx) > 60) go(e.clientX < sx ? 1 : -1);
    sx = null;
  });
  // Her eyes follow the pointer, and she licks (or holds on to the bone) when clicked
  const iris = $('.iris', actor);
  addEventListener('pointermove', (e) => {
    const r = actor.getBoundingClientRect();
    const dx = e.clientX - r.x - r.width / 2,
      dy = e.clientY - r.y - r.height / 2,
      d = Math.hypot(dx, dy) || 1,
      k = Math.min(4, d / 60);
    iris.setAttribute('transform', `translate(${(dx / d) * k} ${(dy / d) * k})`);
  });
  actor.onclick = () => {
    const c = here.mood.includes('bone') ? 'shake' : 'lick';
    actor.classList.remove('shake', 'lick');
    void actor.offsetWidth;
    actor.classList.add(c);
    if (c === 'lick') {
      actor.classList.add('chat');
    }
  };
  document.fonts.ready.then(() => show((parseInt(location.hash.slice(1), 10) || 1) - 1));
  addEventListener('hashchange', () => show((parseInt(location.hash.slice(1), 10) || 1) - 1));
}
document.fonts.ready.then(() => (document.documentElement.dataset.ready = 'true'));
