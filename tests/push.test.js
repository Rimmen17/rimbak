import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyToBytes, keyDiffers } from '../js/push.js';

test('keyDiffers spots a subscription made with another sending key', () => {
  const wanted = Uint8Array.from([4, 1, 2, 3]);
  assert.equal(keyDiffers(Uint8Array.from([4, 1, 2, 3]).buffer, wanted), false);
  assert.equal(keyDiffers(Uint8Array.from([4, 1, 2, 9]).buffer, wanted), true);
  assert.equal(keyDiffers(Uint8Array.from([4, 1]).buffer, wanted), true);
  // A browser that cannot tell keeps its subscription.
  assert.equal(keyDiffers(null, wanted), false);
  assert.equal(keyDiffers(undefined, null), false);
});

test('keyToBytes decodes url-safe base64 without padding', () => {
  assert.deepEqual([...keyToBytes('-_8')], [251, 255]);
  assert.deepEqual([...keyToBytes('AQID')], [1, 2, 3]);
});

test('keyToBytes gives the 65 bytes of a public sending key', () => {
  const key = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url');
  const bytes = keyToBytes(key);
  assert.equal(bytes.length, 65);
  assert.equal(bytes[0], 4);
});
