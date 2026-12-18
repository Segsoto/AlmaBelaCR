function initializeChapters(chapters) {
  const tabList = chapters.querySelector('.chapter-tabs');
  const tabs = Array.from(tabList.querySelectorAll('.chapter-tab'));
  const panels = tabs.map(tab => document.getElementById(tab.hash.slice(1)));
  if (!tabs.length || panels.some(panel => !panel || !chapters.contains(panel))) return;

  tabList.setAttribute('role', 'tablist');
  tabs.forEach((tab, index) => {
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panels[index].id);
    panels[index].setAttribute('role', 'tabpanel');
    panels[index].setAttribute('aria-labelledby', tab.id);
    panels[index].tabIndex = 0;
  });

  let activeIndex = -1;
  function selectChapter(index, { focus = false, animate = true } = {}) {
    index = (index + tabs.length) % tabs.length;
    if (index === activeIndex) return;
    const previous = activeIndex;
    const movingBack = index < previous;
    activeIndex = index;
    tabs.forEach((tab, position) => {
      const selected = position === index;
      const panel = panels[position];
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (!selected && !panel.hidden) panel.querySelectorAll('video').forEach(video => video.pause());
      panel.hidden = !selected;
      panel.classList.toggle('chapter-enter', selected && animate);
      panel.classList.toggle('chapter-enter-back', selected && animate && movingBack);
    });
    if (focus) tabs[index].focus({ preventScroll: true });
  }

  function revealHash(animate) {
    const target = document.getElementById(location.hash.slice(1));
    const index = target ? panels.findIndex(panel => panel.contains(target)) : -1;
    if (index < 0) return false;

    selectChapter(index, { animate });
    if (target.matches('details')) target.open = true;
    requestAnimationFrame(() => target.scrollIntoView({ block: 'start', behavior: 'instant' }));
    return true;
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      selectChapter(index, { focus: true });
    });
    tab.addEventListener('keydown', event => {
      const destinations = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 };
      if (!Object.hasOwn(destinations, event.key)) return;
      event.preventDefault();
      selectChapter(destinations[event.key], { focus: true });
    });
  });

  let swipeStart;
  chapters.querySelectorAll('.chapter-image').forEach(image => {
    image.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch' && event.isPrimary) {
        swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }
    });
    image.addEventListener('pointerup', event => {
      if (swipeStart?.id !== event.pointerId) return;
      const x = event.clientX - swipeStart.x;
      const y = event.clientY - swipeStart.y;
      swipeStart = undefined;
      if (Math.abs(x) > 48 && Math.abs(x) > 1.55 * Math.abs(y)) {
        const focus = panels[activeIndex].contains(document.activeElement);
        selectChapter(activeIndex + (x < 0 ? 1 : -1), { focus });
      }
    });
    image.addEventListener('pointercancel', () => { swipeStart = undefined; });
  });

  if (!revealHash(false)) selectChapter(0, { animate: false });
  addEventListener('hashchange', () => revealHash(false));
}

function initializeMenu() {
  const menuToggle = document.querySelector('.menu-toggle');
  const siteNav = document.querySelector('.site-nav');
  if (!menuToggle || !siteNav) return;
  document.documentElement.classList.add('has-menu');

  function toggleMenu(open) {
    siteNav.classList.toggle('is-open', open);
    menuToggle.classList.toggle('is-active', open);
    menuToggle.setAttribute('aria-expanded', String(open));
    const label = menuToggle.querySelector('.sr-only');
    if (label) label.textContent = open ? 'Cerrar menú' : 'Abrir menú';
  }

  menuToggle.addEventListener('click', () => toggleMenu(!siteNav.classList.contains('is-open')));
  siteNav.addEventListener('click', event => {
    if (event.target.closest('a')) toggleMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !siteNav.classList.contains('is-open')) return;
    toggleMenu(false);
    menuToggle.focus();
  });
}

function initializeTreatmentRows() {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('.treatment-row').forEach(row => {
    const summary = row.querySelector('summary');
    const detail = row.querySelector('.treatment-detail');
    if (!summary || !detail || typeof detail.animate !== 'function') return;

    let animation;
    summary.addEventListener('click', event => {
      if (reduceMotion.matches && !animation) return;
      event.preventDefault();

      const opening = !row.open || row.classList.contains('is-closing');
      const startHeight = row.open ? detail.getBoundingClientRect().height : 0;
      const startOpacity = row.open ? getComputedStyle(detail).opacity : 0;
      animation?.cancel();
      row.open = true;
      row.classList.toggle('is-closing', !opening);
      detail.inert = !opening;

      function settle() {
        row.open = opening;
        row.classList.remove('is-closing', 'is-animating');
        detail.inert = false;
        animation = undefined;
      }

      if (reduceMotion.matches) {
        settle();
        return;
      }

      row.classList.add('is-animating');
      const endHeight = opening ? detail.getBoundingClientRect().height : 0;
      animation = detail.animate([
        { height: startHeight + 'px', opacity: startOpacity },
        { height: endHeight + 'px', opacity: opening ? 1 : 0 }
      ], { duration: opening ? 320 : 230, easing: 'cubic-bezier(.22,.82,.28,1)' });
      animation.onfinish = settle;
    });
  });
}

function initializeScrollMotion() {
  if (!('IntersectionObserver' in window) || typeof Element.prototype.animate !== 'function') return;

  const preferences = matchMedia('(prefers-reduced-motion: reduce)');
  const targets = document.querySelectorAll('[data-scroll-motion], .reveal:not(:has([data-scroll-motion])), .chapter-panels, .footer-grid');
  const running = new Map();
  let seen = new WeakSet();
  let inside = new WeakSet();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const element = entry.target;
      const firstMeasurement = !seen.has(element);
      seen.add(element);
      if (!entry.isIntersecting) {
        if (!running.has(element)) inside.delete(element);
        continue;
      }
      if (inside.has(element)) continue;
      inside.add(element);
      if (preferences.matches || element.contains(document.activeElement)) continue;

      const mode = element.dataset.scrollMotion;
      if (firstMeasurement && mode !== 'lead' && mode !== 'image') continue;
      const fromAbove = entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0);
      const distance = (fromAbove ? -1 : 1) * (mode === 'image' ? 22 : 16);
      const startTransform = mode === 'image'
        ? 'translateY(' + distance + 'px) scale(.985)'
        : 'translateY(' + distance + 'px)';
      const animation = element.animate([
        { opacity: mode === 'image' ? .65 : .5, transform: startTransform },
        { opacity: 1, transform: 'none' }
      ], { duration: mode === 'image' ? 630 : 470, easing: 'cubic-bezier(.22,.82,.28,1)' });
      running.set(element, animation);
      animation.onfinish = () => {
        running.delete(element);
        const bounds = element.getBoundingClientRect();
        if (bounds.bottom <= 0 || bounds.top >= innerHeight) inside.delete(element);
      };
    }
  }, { rootMargin: '-5% 0px -12% 0px' });

  function syncPreference() {
    observer.disconnect();
    running.forEach(animation => animation.cancel());
    running.clear();
    seen = new WeakSet();
    inside = new WeakSet();
    if (!preferences.matches) targets.forEach(element => observer.observe(element));
  }

  preferences.addEventListener('change', syncPreference);
  syncPreference();
}

function initializeVideoPlayback() {
  const videos = document.querySelectorAll('.site-film');
  videos.forEach(video => {
    video.addEventListener('play', () => {
      videos.forEach(other => {
        if (other !== video && !other.paused) other.pause();
      });
    });
    const row = video.closest('.treatment-row');
    row?.addEventListener('toggle', () => {
      if (!row.open) video.pause();
    });
  });
}

document.querySelectorAll('[data-chapters]').forEach(initializeChapters);
initializeMenu();
initializeTreatmentRows();
initializeScrollMotion();
initializeVideoPlayback();
