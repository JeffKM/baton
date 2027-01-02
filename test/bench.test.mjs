import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTap, summarize, renderTable } from '../scripts/bench.mjs';

test('parseTap은 node --test 요약 줄에서 tests와 pass를 읽는다', () => {
  assert.deepEqual(parseTap('ℹ tests 14\nℹ suites 0\nℹ pass 12\nℹ fail 2\n'), { tests: 14, pass: 12 });
  const r = parseTap('SyntaxError: nope');
  assert.ok(Number.isNaN(r.tests) && Number.isNaN(r.pass));
});

test('summarize는 팔마다 통과율과 평균을 내고, 채점 못 한 실행은 통과율에서 뺀다', () => {
  const s = summarize([
    { arm: 'with', tests: 10, pass: 10, turns: 20, cost: 1, seconds: 100 },
    { arm: 'with', tests: 10, pass: 5, turns: 10, cost: 3, seconds: 300 },
    { arm: 'without', tests: 0, pass: NaN, turns: 5, cost: 0.5, seconds: 50 },
  ]);
  assert.equal(s.with.passRate, 0.75);
  assert.equal(s.with.allPass, 1);
  assert.equal(s.with.turns, 15);
  assert.equal(s.without.passRate, null);
  assert.equal(s.without.allPass, 0);
  assert.match(renderTable(s), /\| 숨은 시험 통과율 \| 75% \| - \|/);
});
