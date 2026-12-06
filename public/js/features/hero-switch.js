// Home page: the الطرح · التياب bar (partials/kind-switch.ejs) switches the slideshow in place. Each kind has
// its own slideshow in the page (or a text hero when it has no photos yet); the chosen one is shown and the
// other hidden. A slideshow that starts hidden builds itself the first time it is shown, and a hidden one
// stops turning (hero-slideshow.js). Without this script the bar's links reload the page with ?kind=.

// The bar's look for the chosen side and the others (the same classes the server writes).
const ON = ['bg-eva-deep', 'text-white'];
const OFF = ['text-ink-soft', 'hover:text-eva-deep', 'active:bg-eva-blush'];

export function initHeroSwitch(bar) {
  const heroes = [...document.querySelectorAll('[data-home-hero]')];
  // The one shown when the page opened is started by app.js; the others wait until they are first shown.
  const started = new Set(heroes.filter((h) => !h.hidden));

  bar.addEventListener('click', (e) => {
    const link = e.target.closest('[data-kind-link]');
    // New tab or window (Ctrl/⌘/Shift/middle click): just follow the link.
    if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const next = heroes.find((h) => h.dataset.homeHero === link.dataset.kindLink);
    if (!next) return;
    e.preventDefault();
    if (!next.hidden) return;

    for (const hero of heroes) {
      const on = hero === next;
      hero.hidden = !on;
      hero.dispatchEvent(new Event(on ? 'hero:show' : 'hero:hide'));
    }
    for (const a of bar.querySelectorAll('[data-kind-link]')) {
      const on = a === link;
      a.classList.remove(...(on ? OFF : ON));
      a.classList.add(...(on ? ON : OFF));
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    // The address says which side is open, so a reload or a shared link opens the same one.
    history.replaceState(history.state, '', link.getAttribute('href'));

    if (!started.has(next) && next.matches('[data-hero-collage]')) {
      started.add(next);
      import('../hero-slideshow.js').then((m) => m.initHeroCollage(next));
    }
  });
}
