import { test } from 'node:test';
import assert from 'node:assert/strict';
import { busy, isNewer, watchForUpdates } from '../js/update.js';

test('a later Last-Modified is a new version, the same or an earlier one is not', () => {
  const loaded = 'Thu, 10 Dec 2026 03:06:28 GMT';
  assert.equal(isNewer(loaded, 'Thu, 10 Dec 2026 03:20:00 GMT'), true);
  assert.equal(isNewer(loaded, 'Thu, 10 Dec 2026 03:06:28 GMT'), false);
  assert.equal(isNewer(loaded, 'Wed, 09 Dec 2026 22:00:00 GMT'), false);
});

test('a missing or unreadable header never counts as a new version', () => {
  assert.equal(isNewer('Thu, 10 Dec 2026 03:06:28 GMT', null), false);
  assert.equal(isNewer('Thu, 10 Dec 2026 03:06:28 GMT', 'nonsense'), false);
  assert.equal(isNewer('nonsense', 'Thu, 10 Dec 2026 03:20:00 GMT'), false);
});

function fakeDoc({ dialogOpen = false, focused = 'BODY', visible = 'visible', lastModified = '12/10/2026 04:06:28' } = {}) {
  const listeners = {};
  return {
    lastModified,
    visibilityState: visible,
    activeElement: { tagName: focused },
    querySelector: (sel) => (sel === 'dialog[open]' && dialogOpen ? {} : null),
    addEventListener: (type, fn) => { listeners[type] = fn; },
    listeners,
  };
}

function fakeWin(protocol = 'https:') {
  const win = { location: { protocol, pathname: '/rimmens/', reloads: 0 }, setInterval: () => 0 };
  win.location.reload = () => { win.location.reloads += 1; };
  return win;
}

const answer = (lastModified) => async () => ({ ok: true, headers: { get: () => lastModified } });

test('busy while a dialog is open or a field has focus', () => {
  assert.equal(busy(fakeDoc()), false);
  assert.equal(busy(fakeDoc({ dialogOpen: true })), true);
  assert.equal(busy(fakeDoc({ focused: 'INPUT' })), true);
  assert.equal(busy(fakeDoc({ focused: 'TEXTAREA' })), true);
  assert.equal(busy(fakeDoc({ focused: 'BUTTON' })), false);
});

test('reloads when a newer version is online', async () => {
  const doc = fakeDoc(); const win = fakeWin();
  const loaded = new Date(doc.lastModified);
  const later = new Date(loaded.getTime() + 600_000).toUTCString();
  const check = watchForUpdates({ win, doc, fetchFn: answer(later) });
  await check();
  assert.equal(win.location.reloads, 1);
});

test('does not reload for the same version, while busy, when hidden, offline, or off the live site', async () => {
  const later = (doc) => new Date(new Date(doc.lastModified).getTime() + 600_000).toUTCString();
  let doc = fakeDoc(); let win = fakeWin();
  await watchForUpdates({ win, doc, fetchFn: answer(new Date(doc.lastModified).toUTCString()) })();
  assert.equal(win.location.reloads, 0, 'same version');

  doc = fakeDoc({ dialogOpen: true }); win = fakeWin();
  await watchForUpdates({ win, doc, fetchFn: answer(later(doc)) })();
  assert.equal(win.location.reloads, 0, 'dialog open');

  doc = fakeDoc({ visible: 'hidden' }); win = fakeWin();
  await watchForUpdates({ win, doc, fetchFn: answer(later(doc)) })();
  assert.equal(win.location.reloads, 0, 'hidden');

  doc = fakeDoc(); win = fakeWin();
  await watchForUpdates({ win, doc, fetchFn: async () => { throw new Error('offline'); } })();
  assert.equal(win.location.reloads, 0, 'offline');

  doc = fakeDoc(); win = fakeWin('http:');
  assert.equal(watchForUpdates({ win, doc, fetchFn: answer(later(doc)) }), undefined, 'local copy');
});

test('asks at most once a minute', async () => {
  const doc = fakeDoc(); const win = fakeWin(); let calls = 0;
  const check = watchForUpdates({ win, doc, fetchFn: async () => { calls += 1; return { ok: true, headers: { get: () => null } }; } });
  await check(); await check();
  assert.equal(calls, 1);
});
