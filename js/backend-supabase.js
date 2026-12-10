import { nameToEmail } from './dates.js';

let sb;
let domain;

export async function init(config) {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm');
  sb = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    db: { schema: config.schema || 'public' },
    auth: config.storageKey ? { storageKey: config.storageKey } : undefined,
  });
  domain = config.loginDomain;
}

function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

async function loadProfile(id) {
  const p = check(await sb.from('profiles').select('id, name, is_admin, notify_responses').eq('id', id).single());
  return { id: p.id, name: p.name, isAdmin: p.is_admin, notifyResponses: p.notify_responses };
}

export async function getSession() {
  const { data } = await sb.auth.getSession();
  return data.session ? loadProfile(data.session.user.id) : null;
}

export async function signIn(name, password) {
  const { data, error } = await sb.auth.signInWithPassword({ email: nameToEmail(name, domain), password });
  if (error) throw new Error('Forkert navn eller adgangskode');
  return loadProfile(data.user.id);
}

// The local part of the logged-in account's address ("joan"), used to match sister-site logins.
export async function currentOwner() {
  const { data } = await sb.auth.getSession();
  return data.session?.user?.email?.split('@')[0] ?? null;
}

export async function signOut() {
  await sb.auth.signOut({ scope: 'local' }); // only this device, not every device on the account
}

export async function listProfiles() {
  const rows = check(await sb.from('profiles').select('id, name, is_admin').order('name'));
  return rows.map((p) => ({ id: p.id, name: p.name, isAdmin: p.is_admin }));
}

export async function listEvents(fromIso) {
  const rows = check(await sb.from('events').select('*').gte('starts_at', fromIso).order('starts_at'));
  return rows.map((e) => ({
    id: e.id,
    title: e.title,
    description: e.description,
    location: e.location,
    startsAt: e.starts_at,
    endsAt: e.ends_at,
    createdBy: e.created_by,
  }));
}

export async function listResponses(eventIds) {
  if (!eventIds.length) return [];
  const rows = check(await sb.from('responses').select('event_id, user_id, status, note').in('event_id', eventIds));
  return rows.map((r) => ({ eventId: r.event_id, userId: r.user_id, status: r.status, note: r.note }));
}

export async function saveEvent(ev) {
  const row = {
    title: ev.title,
    description: ev.description,
    location: ev.location,
    starts_at: ev.startsAt,
    ends_at: ev.endsAt,
  };
  check(ev.id ? await sb.from('events').update(row).eq('id', ev.id) : await sb.from('events').insert(row));
}

export async function deleteEvent(id) {
  check(await sb.from('events').delete().eq('id', id));
}

// The database attaches the subscription to whoever is logged in on this device.
export async function savePushSubscription(sub) {
  check(await sb.rpc('save_push_subscription', {
    p_endpoint: sub.endpoint,
    p_p256dh: sub.keys.p256dh,
    p_auth: sub.keys.auth,
  }));
}

export async function deletePushSubscription(endpoint) {
  check(await sb.from('push_subscriptions').delete().eq('endpoint', endpoint));
}

// Whether this person hears about the answers to events they created. Follows the person, not the device.
export async function setResponseNotifications(on) {
  check(await sb.rpc('set_response_notifications', { p_on: on }));
}

export async function setResponse(eventId, status, note) {
  const { data } = await sb.auth.getUser();
  check(await sb.from('responses').upsert({
    event_id: eventId,
    user_id: data.user.id,
    status,
    note,
    updated_at: new Date().toISOString(),
  }));
}

// The account's calendar subscription token, made on first use; renew replaces it
// (supabase/calendar-feed.sql in the Krarim repository).
export async function calendarFeedToken(renew = false) {
  return check(await sb.rpc('calendar_feed_link', { renew }));
}

// Events shared with The Rimmens (supabase/shared-events.sql in the Krarim repository).
// The answers stay here in responses; The Rimmens reads and writes them through the database.
export async function canShareToRimmens() {
  return Boolean(check(await sb.rpc('can_share_to_rimmens')));
}

export async function createSharedEvent(ev) {
  return check(await sb.rpc('create_shared_event', {
    p_title: ev.title,
    p_description: ev.description,
    p_location: ev.location,
    p_starts_at: ev.startsAt,
    p_ends_at: ev.endsAt,
  }));
}

export async function shareToRimmens(eventId) {
  check(await sb.rpc('share_to_rimmens', { p_event: eventId }));
}

export async function sharedEventIds() {
  return check(await sb.rpc('shared_event_ids'));
}
