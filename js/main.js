import { config } from './config.js';
import * as dates from './dates.js';
import { renderList, renderMonth } from './views.js';
import * as push from './push.js';
import * as hub from './hub.js';
import { mountFeed } from './feed.js';
import { watchForUpdates } from './update.js';
import { el } from './dom.js';

const demo = !config.supabaseUrl;
const hubOn = !demo && Boolean(config.sites?.supabaseUrl) && Boolean(document.getElementById('sites'));
// The button check covers a browser that still holds an older copy of the page.
const pushOn = !demo && Boolean(config.vapidPublicKey) && Boolean(document.getElementById('push-toggle'));
const backend = await import(demo ? './backend-demo.js' : './backend-supabase.js');

const $ = (id) => document.getElementById(id);
const state = {
  user: null,
  profiles: [],
  events: [],
  responses: new Map(),
  // Events also on The Rimmens, and whether this person may share (has a The Rimmens login).
  shared: new Set(),
  canShare: false,
  view: 'list',
  cursor: new Date(),
  day: null,
};

function showStatus(message) {
  $('status').textContent = message ?? '';
  $('status').hidden = !message;
}

// Runs an action and shows a readable message instead of failing silently.
async function run(action) {
  try {
    showStatus(null);
    await action();
  } catch (err) {
    console.error(err);
    showStatus(err.message || 'Noget gik galt. Prøv igen.');
  }
}

function render() {
  $('tab-list').setAttribute('aria-selected', String(state.view === 'list'));
  $('tab-month').setAttribute('aria-selected', String(state.view === 'month'));
  $('month').hidden = state.view !== 'month';
  if (state.view === 'month') renderMonth($('month'), state, handlers);
  renderList($('list'), state, handlers);
}

async function refresh() {
  // The list starts today; the month view may reach back to the first of a shown month.
  const today = dates.startOfDay();
  const monthStart = new Date(state.cursor.getFullYear(), state.cursor.getMonth(), 1);
  const from = state.view === 'month' && monthStart < today ? monthStart : today;

  const [profiles, events, sharedIds, canShare] = await Promise.all([
    backend.listProfiles(),
    backend.listEvents(from.toISOString()),
    backend.sharedEventIds(),
    backend.canShareToRimmens(),
  ]);
  const responses = await backend.listResponses(events.map((e) => e.id));
  state.shared = new Set(sharedIds);
  state.canShare = canShare;

  state.profiles = profiles;
  state.events = events;
  state.responses = new Map();
  for (const r of responses) {
    if (!state.responses.has(r.eventId)) state.responses.set(r.eventId, []);
    state.responses.get(r.eventId).push(r);
  }
  render();
}

const handlers = {
  onAnswer: (eventId, status, note) => run(async () => {
    await backend.setResponse(eventId, status, note.slice(0, 120));
    await refresh();
  }),
  onEdit: (ev) => openDialog(ev),
  onDelete: (id) => run(async () => {
    await backend.deleteEvent(id);
    await refresh();
  }),
  onPickDay: (key) => {
    state.day = key;
    render();
  },
  onMonth: (delta) => run(async () => {
    state.cursor = new Date(state.cursor.getFullYear(), state.cursor.getMonth() + delta, 1);
    state.day = null;
    await refresh();
  }),
};

// Shows the notification switch, or why it is not there.
async function renderPush() {
  if (!pushOn) return;
  const toggle = $('push-toggle');
  const hint = $('push-hint');
  const on = Boolean(await push.current());
  toggle.hidden = !push.supported() || push.blocked();
  toggle.textContent = on ? 'Notifikationer er slået til (slå fra)' : 'Slå notifikationer til';
  toggle.dataset.on = String(on);
  hint.textContent = push.blocked()
    ? 'Notifikationer er blokeret for Rimbak i enhedens indstillinger.'
    : 'Vil du have notifikationer? Tryk på Del, vælg "Føj til hjemmeskærm", og åbn Rimbak derfra.';
  hint.hidden = !push.blocked() && !push.needsHomeScreen();
  $('push-row').hidden = toggle.hidden && hint.hidden;
  if ($('push-answers')) {
    $('push-answers-row').hidden = !on;
    $('push-answers').checked = Boolean(state.user?.notifyResponses);
  }
}

// A device that already has a subscription follows whoever is logged in on it.
async function syncPush() {
  if (!pushOn) return;
  try {
    const sub = await push.current();
    if (sub) await backend.savePushSubscription(sub.toJSON());
  } catch (err) {
    console.error(err);
  }
  await renderPush();
}

function showLogin() {
  state.user = null;
  state.view = 'list';
  state.day = null;
  state.cursor = new Date();
  $('main-view').hidden = true;
  $('login-view').hidden = false;
  $('demo-banner').hidden = !demo;
  $('login-form').reset();
  $('login-name').focus();
}

async function showMain() {
  $('login-view').hidden = true;
  $('main-view').hidden = false;
  $('user-name').textContent = state.user.name;
  renderSites();
  await refresh();
  await syncPush();
}

// Links to the sister sites this person is logged in to on this device (js/hub.js).
async function renderSites() {
  const nav = $('sites');
  nav.replaceChildren();
  nav.hidden = true;
  if (!hubOn) return;
  try {
    const owner = await backend.currentOwner();
    const sites = hub.sitesFor(owner, config.sites.list, localStorage);
    if (!sites.length) return;
    nav.append(el('span', { text: 'Dine sider:' }), ...sites.map((s) => el('a', { href: s.path, text: s.name })));
    nav.hidden = false;
  } catch (err) {
    console.error(err);
  }
}

function openDialog(ev) {
  const form = $('event-form');
  form.reset();
  form.dataset.id = ev?.id ?? '';
  $('event-error').hidden = true;
  $('dialog-title').textContent = ev ? 'Rediger begivenhed' : 'Ny begivenhed';
  // Sharing with The Rimmens: offered to people with a login there; a shared event stays shared.
  const shared = Boolean(ev && state.shared.has(ev.id));
  $('share-row').hidden = !state.canShare && !shared;
  form.elements.share.checked = shared;
  form.elements.share.disabled = shared;
  $('share-label').textContent = shared
    ? 'Ligger også på The Rimmens (svarene er fælles)'
    : 'Læg også på The Rimmens';
  if (ev) {
    const start = dates.splitIso(ev.startsAt);
    form.elements.title.value = ev.title;
    form.elements.date.value = start.date;
    form.elements.start.value = start.time;
    form.elements.end.value = ev.endsAt ? dates.splitIso(ev.endsAt).time : '';
    form.elements.location.value = ev.location;
    form.elements.description.value = ev.description;
  } else {
    form.elements.date.value = state.day ?? dates.dateKey(new Date());
  }
  $('event-dialog').showModal();
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const error = $('login-error');
  error.hidden = true;
  try {
    const name = $('login-name').value;
    const password = $('login-password').value;
    state.user = await backend.signIn(name, password);
    await showMain();
    // Same name and password on the sister sites; the links appear for the ones that work.
    if (hubOn) {
      await hub.signInAll(config.sites, name, password);
      await renderSites();
    }
  } catch (err) {
    error.textContent = err.message;
    error.hidden = false;
  }
});

$('logout').addEventListener('click', () => run(async () => {
  // A logged-out device gets nothing; logging in again picks the subscription back up.
  // Never blocks the logout itself.
  try {
    const sub = pushOn ? await push.current() : null;
    if (sub) await backend.deletePushSubscription(sub.endpoint);
  } catch (err) {
    console.error(err);
  }
  await backend.signOut();
  showLogin();
}));

$('push-toggle')?.addEventListener('click', () => run(async () => {
  if ($('push-toggle').dataset.on === 'true') {
    const sub = await push.disable();
    if (sub) await backend.deletePushSubscription(sub.endpoint);
  } else {
    const sub = await push.enable(config.vapidPublicKey);
    await backend.savePushSubscription(sub.toJSON());
  }
  await renderPush();
}));

$('tab-list').addEventListener('click', () => run(async () => {
  state.view = 'list';
  state.day = null;
  await refresh();
}));

$('tab-month').addEventListener('click', () => run(async () => {
  state.view = 'month';
  await refresh();
}));

$('push-answers')?.addEventListener('change', (e) => run(async () => {
  const on = e.target.checked;
  try {
    await backend.setResponseNotifications(on);
    state.user.notifyResponses = on;
  } catch (err) {
    e.target.checked = !on;
    throw err;
  }
}));

// Calendar subscription for Apple, Google and other calendar apps (js/feed.js).
$('open-feed')?.addEventListener('click', () => {
  mountFeed($('feed-box'), { supabaseUrl: config.supabaseUrl, getToken: backend.calendarFeedToken, demo });
  $('feed-dialog').showModal();
});
$('feed-close')?.addEventListener('click', () => $('feed-dialog').close());

$('new-event').addEventListener('click', () => openDialog(null));
$('event-cancel').addEventListener('click', () => $('event-dialog').close());

$('event-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const error = $('event-error');
  error.hidden = true;
  try {
    const title = f.title.value.trim();
    if (!title) throw new Error('Skriv en titel');
    const ev = {
      id: e.target.dataset.id || null,
      title,
      description: f.description.value.trim(),
      location: f.location.value.trim(),
      startsAt: dates.toIso(f.date.value, f.start.value),
      endsAt: dates.endIso(f.date.value, f.start.value, f.end.value),
    };
    const share = f.share.checked && !f.share.disabled && state.canShare;
    if (share && !ev.id) {
      await backend.createSharedEvent(ev);
    } else {
      await backend.saveEvent(ev);
      if (share) await backend.shareToRimmens(ev.id);
    }
    $('event-dialog').close();
    // Drop any day filter so the saved event is in view.
    state.day = null;
    await refresh();
  } catch (err) {
    error.textContent = err.message || 'Kunne ikke gemme. Prøv igen.';
    error.hidden = false;
  }
});

await run(async () => {
  await backend.init(config);
  // The calendar must work even where the notification part cannot start.
  if (pushOn) await push.init(config.vapidPublicKey).catch((err) => console.error(err));
  state.user = await backend.getSession();
  if (state.user) await showMain();
  else showLogin();
});

watchForUpdates();
