import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedUrl, googleUrl, webcalUrl } from '../js/feed.js';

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
