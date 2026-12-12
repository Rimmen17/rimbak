import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedUrl, googleUrl, outlookUrl, webcalUrl } from '../js/feed.js';

const token = 'AbCdEfGhIjKlMnOpQrStUvWxYz012345';
const url = `https://rdabjsryzearizqbafpu.supabase.co/functions/v1/calendar-feed/${token}.ics`;

test('the feed address ends in the token and .ics, with or without a trailing slash', () => {
  assert.equal(feedUrl('https://rdabjsryzearizqbafpu.supabase.co', token), url);
  assert.equal(feedUrl('https://rdabjsryzearizqbafpu.supabase.co/', token), url);
});

test('Apple gets the same address as webcal', () => {
  assert.equal(webcalUrl(url), `webcal://rdabjsryzearizqbafpu.supabase.co/functions/v1/calendar-feed/${token}.ics`);
});

test("Google's add-calendar page gets the webcal address, encoded", () => {
  const g = new URL(googleUrl(url));
  assert.equal(g.origin + g.pathname, 'https://calendar.google.com/calendar/render');
  assert.equal(g.searchParams.get('cid'), webcalUrl(url));
});

test('the Outlook links open the subscribe page with the plain https address', () => {
  const o = new URL(outlookUrl(url));
  assert.equal(o.origin + o.pathname, 'https://outlook.live.com/calendar/0/addfromweb');
  assert.equal(o.searchParams.get('url'), url);
  const w = new URL(outlookUrl(url, true));
  assert.equal(w.origin + w.pathname, 'https://outlook.office.com/calendar/0/addfromweb');
  assert.equal(w.searchParams.get('url'), url);
});
