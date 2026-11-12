// Rimbak as the hub for the sister sites on the same address (Krarim, Kririm, The Rimmens).
// Logging in to Rimbak also tries the same name and password on each of them. Each site's
// login is saved under that site's own storage key, so opening the site finds it logged in.
// The sites share one origin, so this page can read and write those keys directly.
import { nameToEmail } from './dates.js';

const CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

// The email local part ("joan") of whoever a saved login belongs to, or null.
export function sessionOwner(raw) {
  if (!raw) return null;
  try {
    const email = JSON.parse(raw)?.user?.email;
    return typeof email === 'string' && email.includes('@') ? email.split('@')[0] : null;
  } catch {
    return null;
  }
}

// The sites this person has a saved login for on this device. A login left behind by
// someone else (a borrowed phone) is never shown.
export function sitesFor(owner, sites, storage) {
  if (!owner) return [];
  return sites.filter((site) => {
    try {
      return sessionOwner(storage.getItem(site.storageKey)) === owner;
    } catch {
      return false;
    }
  });
}

// Tries the Rimbak name and password on every sister site. Failures are expected
// (most people only have some of the sites) and stay silent.
export async function signInAll(cfg, name, password) {
  if (!cfg?.supabaseUrl) return;
  const { createClient } = await import(CDN);
  await Promise.all(cfg.list.map(async (site) => {
    try {
      const client = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { storageKey: site.storageKey, autoRefreshToken: false, detectSessionInUrl: false },
      });
      await client.auth.signInWithPassword({ email: nameToEmail(name, site.loginDomain), password });
    } catch (err) {
      console.error(err);
    }
  }));
}
