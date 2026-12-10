import { loadState, saveState } from './store.js';
import { effectiveStartDate, THEMES } from './engine/state.js';
import { localTodayISO } from './engine/dates.js';
import { h, announce } from './ui/dom.js';
import { createSyncController } from './sync.js';
import { pathView } from './ui/views/path.js';
import { weekView } from './ui/views/week.js';
import { todayView } from './ui/views/today.js';
import { reviewView } from './ui/views/review.js';
import { daoView } from './ui/views/dao.js';
import { bodyView } from './ui/views/body.js';
import { profileView } from './ui/views/profile.js';
import { recordsView } from './ui/views/records.js';
import { insightsView } from './ui/views/insights.js';
import { settingsView } from './ui/views/settings.js';
import { ascendView } from './ui/views/ascend.js';
import { renderScene } from './ui/scene.js';

const ROUTES = [
  { id: 'path', label: 'Path', title: 'The Path', view: pathView },
  { id: 'week', label: 'Week', title: 'Week', view: weekView },
  { id: 'today', label: 'Today', title: 'Today', view: todayView },
  { id: 'review', label: 'Review', title: 'Weekly review', view: reviewView },
  { id: 'dao', label: 'Dao map', title: 'Dao map', view: daoView },
  { id: 'body', label: 'Body', title: 'Body tempering', view: bodyView },
  { id: 'records', label: 'Records', title: 'Records', view: recordsView },
  { id: 'insights', label: 'Insights', title: 'Dao insights', view: insightsView },
  { id: 'profile', label: 'Profile', title: 'Profile', view: profileView },
  { id: 'settings', label: 'Settings', title: 'Settings', view: settingsView },
  // Not in the nav: realms and crossings beyond the roadmap, opened from the Path.
  { id: 'ascend', label: 'Path', title: 'Beyond the roadmap', view: ascendView, navAs: 'path', hidden: true },
];

const main = document.getElementById('main');
const banner = document.getElementById('banner');

function showBanner(message, link) {
  if (!message) {
    banner.textContent = '';
    banner.hidden = true;
    return;
  }
  if (link) {
    banner.replaceChildren(message, ' ', h('a', { href: link.href }, link.label));
  } else {
    banner.textContent = message;
  }
  banner.hidden = false;
}

function parseHash() {
  const [, id = 'path', ...rest] = (location.hash || '#/path').split('/');
  const alias = { scriptures: 'dao' }[id] ?? id; // old links keep working
  const route = ROUTES.find((r) => r.id === alias) ?? ROUTES[0];
  return { route, arg: rest.join('/') ? decodeURIComponent(rest.join('/')) : null };
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = THEMES.includes(theme) ? theme : 'ink';
}

function renderNav(current) {
  const nav = document.getElementById('nav');
  nav.replaceChildren(
    ...ROUTES.filter((r) => !r.hidden).map((r) =>
      h('li', null, h('a', { href: `#/${r.id}`, 'aria-current': r.id === current ? 'page' : null }, r.label)),
    ),
  );
}

async function boot() {
  let roadmap;
  try {
    const res = await fetch('data/roadmap.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    roadmap = await res.json();
  } catch (err) {
    main.replaceChildren(
      h('div', { class: 'card' },
        h('h1', null, 'Could not load the roadmap'),
        h('p', null, `data/roadmap.json failed to load (${err.message}).`),
        h('p', { class: 'muted' }, 'If you opened index.html straight from disk, serve the folder instead: run "npm run serve" and open http://localhost:8000.'),
      ),
    );
    return;
  }

  const loaded = loadState(roadmap);
  if (loaded.migratedFrom === 1) {
    loaded.warning = 'Your saved progress was updated for this version. The plan now starts Monday ' + roadmap.calendar.defaultStartDate + ' (recorded in plan history on the Path page), and your Scriptures answers and Feynman notes are now My insight notes in the Dao map. The full path beyond the roadmap is now shown, locked. The original save was kept in this browser.';
  } else if (loaded.migratedFrom) {
    loaded.warning = 'Your saved progress was updated for this version. Nothing changed in it; the full path beyond the roadmap is now shown on the Path page, locked until you reach it. The original save was kept in this browser.';
  }
  showBanner(loaded.warning);

  let storageError = null;
  const sync = createSyncController({
    roadmap,
    getState: () => ctx.state,
    replaceState: (next, message) => ctx.replace(next, message),
    onUpdate: (snap) => {
      updateTopBanner(snap);
      if (parseHash().route.id === 'settings' && document.activeElement?.id !== 'sync-config-input') {
        render({ keepFocus: true });
      }
    },
  });

  function updateTopBanner(snap = sync.snapshot()) {
    const localMsg = storageError ?? loaded.warning;
    if (localMsg) {
      showBanner(localMsg);
      return;
    }
    if (snap.status === 'conflict') {
      showBanner('Cloud sync found a difference between this browser and your cloud copy.', {
        href: '#/settings',
        label: 'Choose which to keep in Settings',
      });
      return;
    }
    if (snap.status === 'error' && snap.error) {
      showBanner(snap.error);
      return;
    }
    showBanner(null);
  }

  const ctx = {
    roadmap,
    state: loaded.state,
    ui: {}, // transient view state, never saved
    sync,
    get today() {
      return localTodayISO();
    },
    get start() {
      return effectiveStartDate(roadmap, ctx.state);
    },
    /** Mutate state, persist, re-render. `after` runs once the new DOM is in place. */
    update(mutator, { message, after, focus } = {}) {
      mutator(ctx.state);
      storageError = saveState(ctx.state);
      if (!storageError) loaded.warning = null;
      sync.notifyLocalChange();
      updateTopBanner();
      render({ keepFocus: true });
      if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
      if (message) announce(message);
      if (after) after();
    },
    /** Replace all state (import / reset). */
    replace(next, message) {
      ctx.state = next;
      ctx.update(() => {}, { message });
    },
    go(hash) {
      if (location.hash === hash) render();
      else location.hash = hash;
    },
    rerender: () => render({ keepFocus: true }),
  };

  document.getElementById('app-title').textContent = roadmap.app.title;
  document.getElementById('app-subtitle').textContent = roadmap.app.subtitle;

  function render({ keepFocus = false } = {}) {
    applyTheme(ctx.state.settings.theme);
    const { route, arg } = parseHash();
    renderNav(route.navAs ?? route.id);
    renderScene(roadmap, ctx.state);
    const focusId = keepFocus ? document.activeElement?.id : null;
    const scrollY = window.scrollY;
    let view;
    try {
      view = route.view(ctx, arg);
    } catch (err) {
      console.error(err);
      view = h('div', { class: 'card' }, h('h1', null, 'Something went wrong'), h('p', null, err.message));
    }
    const footerText = sync.snapshot().enabled
      ? 'Progress is stored in this browser and synced to your cloud copy when signed in. Export a backup from Settings.'
      : 'Progress is stored only in this browser. Export a backup from Settings.';
    main.replaceChildren(view, h('p', { class: 'footer-note' }, footerText));
    document.title = `${route.title} · ${roadmap.app.title}`;
    if (keepFocus) {
      window.scrollTo(0, scrollY);
      if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
    }
  }

  window.addEventListener('hashchange', () => {
    render();
    window.scrollTo(0, 0);
    const heading = main.querySelector('h1');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  });

  // Re-render when the date changes while the app is open (midnight, or waking a laptop).
  let lastDay = ctx.today;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ctx.today !== lastDay) {
      lastDay = ctx.today;
      render({ keepFocus: true });
    }
  });

  render();
  void sync.init();
}

boot();
