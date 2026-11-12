import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionOwner, sitesFor } from '../js/hub.js';

const saved = (email) => JSON.stringify({ access_token: 'x', user: { email } });
const store = (entries) => ({ getItem: (key) => entries[key] ?? null });
const SITES = [
  { name: 'Krarim', storageKey: 'a' },
  { name: 'Kririm', storageKey: 'b' },
  { name: 'The Rimmens', storageKey: 'c' },
];

test('sessionOwner reads the local part of a saved login', () => {
  assert.equal(sessionOwner(saved('joan@rimmens.example')), 'joan');
});

test('sessionOwner gives null for nothing, junk or a login without an email', () => {
  assert.equal(sessionOwner(null), null);
  assert.equal(sessionOwner('not json'), null);
  assert.equal(sessionOwner(JSON.stringify({ user: {} })), null);
});

test('sitesFor lists only the sites this person is logged in to', () => {
  const storage = store({ a: saved('nicolai@krarim.example'), c: saved('nicolai@rimmens.example') });
  assert.deepEqual(sitesFor('nicolai', SITES, storage).map((s) => s.name), ['Krarim', 'The Rimmens']);
});

test('sitesFor hides a login someone else left on the device', () => {
  const storage = store({ b: saved('christian@kririm.example'), c: saved('joan@rimmens.example') });
  assert.deepEqual(sitesFor('joan', SITES, storage).map((s) => s.name), ['The Rimmens']);
});

test('sitesFor shows nothing without an owner or when storage fails', () => {
  assert.deepEqual(sitesFor(null, SITES, store({ a: saved('joan@krarim.example') })), []);
  assert.deepEqual(sitesFor('joan', SITES, { getItem: () => { throw new Error('blocked'); } }), []);
});
