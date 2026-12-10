// Reloads the app when a new version is online, so a saved home-screen app never stays old.
// GitHub Pages stamps every file with the time of the deploy, so the page's Last-Modified
// header changes with every new version. The check is a HEAD request (no content) when the
// app comes back to the screen, and every 15 minutes while it is open, at most once a minute.
// It never reloads while a dialog is open or someone is typing; it tries again next time.

const CHECK_EVERY = 15 * 60 * 1000;
const AT_MOST_EVERY = 60 * 1000;

// True when the server's Last-Modified is later than the loaded page's. Both are whole seconds.
export function isNewer(loaded, online) {
  const a = Date.parse(loaded);
  const b = Date.parse(online);
  return Number.isFinite(a) && Number.isFinite(b) && b > a;
}

// True while reloading would lose something: an open dialog or a field being typed in.
export function busy(doc) {
  if (doc.querySelector('dialog[open]')) return true;
  const tag = doc.activeElement?.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function watchForUpdates({ win = window, doc = document, fetchFn = fetch } = {}) {
  if (win.location.protocol !== 'https:') return; // only on the live site
  // Read once at load: document.lastModified is the Last-Modified of the page actually shown.
  const loaded = new Date(doc.lastModified).toUTCString();
  let lastCheck = 0;

  async function check() {
    if (doc.visibilityState !== 'visible' || Date.now() - lastCheck < AT_MOST_EVERY) return;
    lastCheck = Date.now();
    try {
      const res = await fetchFn(win.location.pathname, { method: 'HEAD', cache: 'no-store' });
      if (res.ok && isNewer(loaded, res.headers.get('last-modified')) && !busy(doc)) {
        win.location.reload();
      }
    } catch {
      // Offline or the server did not answer: keep the current version.
    }
  }

  doc.addEventListener('visibilitychange', check);
  win.setInterval(check, CHECK_EVERY);
  return check;
}
