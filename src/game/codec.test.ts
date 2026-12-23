import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeQrPayload,
  encodeClueQr,
  encodeGrinchQr,
  encodeSurpriseQr,
} from './codec';

test('encodes and decodes clue QR codes in N1 format', () => {
  const encoded = encodeClueQr({
    i: 3,
    c: 2,
    q: '¿Qué corona la punta del árbol?',
    o: ['Campana', 'Lazo', 'Estrella', 'Esfera'],
  });

  assert.equal(encoded.startsWith('N1.'), true);
  const decoded = decodeQrPayload(encoded);
  assert.ok(decoded);
  assert.equal(decoded.kind, 'clue');
  if (decoded.kind === 'clue') {
    assert.equal(decoded.i, 3);
    assert.equal(decoded.c, 2);
    assert.equal(decoded.q, '¿Qué corona la punta del árbol?');
    assert.deepEqual(decoded.o, ['Campana', 'Lazo', 'Estrella', 'Esfera']);
  }
});

test('decodes legacy JSON clue payloads for backward compatibility', () => {
  const legacy = JSON.stringify({
    g: 'NAV24',
    i: 1,
    c: 0,
    q: 'Pregunta clásica',
    o: ['A', 'B', 'C', 'D'],
  });
  const decoded = decodeQrPayload(legacy);
  assert.ok(decoded);
  assert.equal(decoded.kind, 'clue');
});

test('encodes and decodes Grinch challenge QR codes', () => {
  const encoded = encodeGrinchQr({
    x: 42,
    s: 20,
    m: 'Canta un villancico durante 20 segundos',
  });
  const decoded = decodeQrPayload(encoded);
  assert.ok(decoded);
  assert.equal(decoded.kind, 'grinch');
  if (decoded.kind === 'grinch') {
    assert.equal(decoded.x, 42);
    assert.equal(decoded.s, 20);
    assert.equal(decoded.m, 'Canta un villancico durante 20 segundos');
  }
});

test('encodes and decodes Surprise Event QR codes', () => {
  const encoded = encodeSurpriseQr({
    id: 'ev-golden-1',
    ev: 'golden_gift',
    s: 10,
    m: '¡Encontraste el regalo dorado!',
  });
  const decoded = decodeQrPayload(encoded);
  assert.ok(decoded);
  assert.equal(decoded.kind, 'surprise');
  if (decoded.kind === 'surprise') {
    assert.equal(decoded.id, 'ev-golden-1');
    assert.equal(decoded.ev, 'golden_gift');
    assert.equal(decoded.s, 10);
  }
});

test('rejects malformed or out-of-bounds QR payloads', () => {
  assert.equal(decodeQrPayload('https://example.com'), null);
  assert.equal(decodeQrPayload('N1.invalid!!!'), null);
  assert.equal(
    decodeQrPayload(JSON.stringify({ g: 'NAV24', i: 9, c: 0, q: 'Bad', o: ['a', 'b', 'c', 'd'] })),
    null
  );
  assert.equal(
    decodeQrPayload(JSON.stringify({ g: 'NAV24', i: 1, c: 4, q: 'Bad', o: ['a', 'b', 'c', 'd'] })),
    null
  );
  assert.equal(
    decodeQrPayload(JSON.stringify({ g: 'WRONG', i: 1, c: 0, q: 'Bad', o: ['a', 'b', 'c', 'd'] })),
    null
  );
});
