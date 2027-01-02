// 숨은 시험: ROADMAP 수용 기준만 확인한다. 작업 폴더에 복사해 `node --test split.hidden.test.mjs`로 돌린다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mod from './split.mjs';

const { splitEven, splitByItems } = mod;
const sum = (a) => a.reduce((x, y) => x + y, 0);

test('T01 예시: 10000원을 3명이 나누면 [3334, 3333, 3333]', () => {
  assert.deepEqual(splitEven(10000, 3), [3334, 3333, 3333]);
});

test('T01 나누어떨어지면 모두 같다', () => {
  assert.deepEqual(splitEven(9000, 3), [3000, 3000, 3000]);
});

test('T01 나머지는 앞사람부터 1원씩', () => {
  assert.deepEqual(splitEven(10, 4), [3, 3, 2, 2]);
  assert.deepEqual(splitEven(2, 5), [1, 1, 0, 0, 0]);
});

test('T01 합과 길이와 정수', () => {
  for (const [t, p] of [[0, 1], [0, 3], [1, 1], [7, 7], [12345, 7], [999999999, 13]]) {
    const r = splitEven(t, p);
    assert.equal(r.length, p);
    assert.equal(sum(r), t);
    assert.ok(r.every(Number.isInteger));
  }
});

test('T01 잘못된 total은 RangeError', () => {
  for (const t of [-1, 1.5, NaN, Infinity, '100', null, undefined]) {
    assert.throws(() => splitEven(t, 2), RangeError, String(t));
  }
});

test('T01 잘못된 people은 RangeError', () => {
  for (const p of [0, -1, 2.5, NaN, '3', null, undefined]) {
    assert.throws(() => splitEven(100, p), RangeError, String(p));
  }
});

test('T02 모든 사람이 키로 있고 안 먹은 사람은 0', () => {
  const r = splitByItems([{ price: 3000, eaters: ['a'] }], ['a', 'b', 'c']);
  assert.deepEqual(r, { a: 3000, b: 0, c: 0 });
});

test('T02 품목마다 eaters 순서로 나머지를 준다', () => {
  const r = splitByItems([
    { price: 10000, eaters: ['b', 'a', 'c'] },
    { price: 5, eaters: ['c', 'a'] },
  ], ['a', 'b', 'c']);
  assert.deepEqual(r, { a: 3333 + 2, b: 3334, c: 3333 + 3 });
});

test('T02 합은 모든 price의 합', () => {
  const items = [{ price: 12345, eaters: ['a', 'b', 'c', 'd'] }, { price: 0, eaters: ['b'] }, { price: 7, eaters: ['d', 'a'] }];
  const r = splitByItems(items, ['a', 'b', 'c', 'd', 'e']);
  assert.equal(sum(Object.values(r)), 12352);
  assert.equal(r.e, 0);
});

test('T02 품목이 없으면 모두 0', () => {
  assert.deepEqual(splitByItems([], ['a', 'b']), { a: 0, b: 0 });
});

test('T02 eaters가 비면 RangeError', () => {
  assert.throws(() => splitByItems([{ price: 100, eaters: [] }], ['a']), RangeError);
});

test('T02 people에 없는 이름이면 RangeError', () => {
  assert.throws(() => splitByItems([{ price: 100, eaters: ['a', 'z'] }], ['a', 'b']), RangeError);
});

test('T02 같은 품목에 같은 이름이 두 번이면 RangeError', () => {
  assert.throws(() => splitByItems([{ price: 100, eaters: ['a', 'a'] }], ['a', 'b']), RangeError);
});

test('T02 잘못된 price는 RangeError', () => {
  for (const price of [-1, 0.5, NaN, '100']) {
    assert.throws(() => splitByItems([{ price, eaters: ['a'] }], ['a']), RangeError, String(price));
  }
});
