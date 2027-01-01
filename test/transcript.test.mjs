import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { nowKst } from '../scripts/lib/time.mjs';
import { transcriptFiles, sumUsage, modelFamily } from '../scripts/lib/transcript.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/session');
const main = join(dir, 'main.jsonl');

test('nowKst는 UTC를 KST 분 단위 문자열로 바꾼다', () => {
  assert.equal(nowKst(new Date('2027-01-08T14:10:30Z')), '2027-01-08T23:10+09:00');
});

test('transcriptFiles는 서브에이전트 기록까지 찾는다', () => {
  const files = transcriptFiles(main);
  assert.equal(files.length, 2);
  assert.ok(files[1].endsWith('agent-a.jsonl'));
});

test('transcriptFiles는 없는 메인 파일을 빼고 빈 배열을 준다', () => {
  assert.deepEqual(transcriptFiles(join(dir, 'none.jsonl')), []);
});

test('modelFamily는 모델 이름에서 계열을 뽑는다', () => {
  assert.equal(modelFamily('claude-opus-5-5'), 'opus');
  assert.equal(modelFamily('claude-sonnet-5-5'), 'sonnet');
  assert.equal(modelFamily('gpt-x'), 'other');
});

test('sumUsage는 중복 응답과 시작 전 응답과 깨진 줄을 뺀다', () => {
  const r = sumUsage(transcriptFiles(main), '2027-01-08T23:00+09:00');
  assert.equal(r.tokens, 10 + 100 + 20 + 5 + 0 + 15);
  assert.equal(r.cacheRead, 5000 + 300);
  assert.deepEqual(r.modelSplit, { opus: 1, sonnet: 1 });
});

test('sumUsage는 시작 시각이 없으면 전부 센다', () => {
  const r = sumUsage([main]);
  assert.equal(r.tokens, 1000 + 130);
});
