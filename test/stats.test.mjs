import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLog, countHumanFixes, computeStats, renderTable } from '../scripts/stats.mjs';

const recs = [
  { task: 'T01', qa_first_pass: true, tokens: 1000, queued: false },
  { task: 'T02', qa_first_pass: false, tokens: 3000, queued: false },
  { task: 'T03', qa_first_pass: false, tokens: null, queued: true },
  { task: 'T04', qa_first_pass: true, tokens: 2000, queued: false },
];

test('readLog는 깨진 줄과 빈 줄을 건너뛰고 센다', () => {
  const text = JSON.stringify(recs[0]) + '\n{broken\n\n' + JSON.stringify(recs[1]) + '\n';
  const r = readLog(text);
  assert.equal(r.records.length, 2);
  assert.equal(r.skipped, 1);
});

test('countHumanFixes는 꼬리말 없는 커밋만 센다', () => {
  const log = [
    'feat: T02 결과 화면\n\nBaton-Task: T02\n',
    'fix: T02 버튼 색 수정\n',
    'fix: T020 다른 작업\n',
    'docs: 정리\n',
  ].join('\x1e');
  assert.equal(countHumanFixes(log, 'T02'), 1);
});

test('computeStats는 비율과 평균을 계산한다', () => {
  const s = computeStats(recs, { T02: 1 });
  assert.equal(s.tasks, 4);
  assert.equal(s.firstPassRate, 0.5);
  assert.equal(s.humanFixRate, 0.25);
  assert.equal(s.avgTokens, 2000);
  assert.equal(s.queuedRate, 0.25);
});

test('computeStats는 같은 작업을 마지막 기록 하나로 센다', () => {
  const dup = [
    { task: 'T01', qa_first_pass: false, tokens: null, queued: true },
    { task: 'T01', qa_first_pass: true, tokens: 1000, queued: false },
    { task: 'T02', qa_first_pass: true, tokens: 3000, queued: false },
  ];
  const s = computeStats(dup, { T01: 1 });
  assert.equal(s.tasks, 2);
  assert.equal(s.firstPassRate, 1);
  assert.equal(s.humanFixRate, 0.5);
  assert.equal(s.avgTokens, 2000);
  assert.equal(s.queuedRate, 0.5);
});

test('computeStats는 기록이 없으면 null', () => {
  const s = computeStats([], {});
  assert.equal(s.tasks, 0);
  assert.equal(s.firstPassRate, null);
  assert.equal(s.avgTokens, null);
});

test('renderTable은 한국어 표와 건너뛴 줄 수를 보여 준다', () => {
  const out = renderTable(computeStats(recs, { T02: 1 }), 1);
  assert.match(out, /맡긴 작업\s+\|\s+4/);
  assert.match(out, /첫 시도 통과율\s+\|\s+50%/);
  assert.match(out, /건너뛴 줄 1/);
});

test('computeStats는 모드별 숫자도 계산하고 mode 없는 옛 줄은 auto로 본다', () => {
  const m = [
    { task: 'T01', qa_first_pass: true, tokens: 1000, queued: false },
    { task: 'T02', qa_first_pass: false, tokens: 3000, queued: false, mode: 'auto' },
    { task: 'T03', qa_first_pass: true, tokens: 2000, queued: false, mode: 'confirm' },
  ];
  const s = computeStats(m, {});
  assert.equal(s.tasks, 3);
  assert.equal(s.byMode.auto.tasks, 2);
  assert.equal(s.byMode.auto.firstPassRate, 0.5);
  assert.equal(s.byMode.confirm.tasks, 1);
  assert.equal(s.byMode.confirm.firstPassRate, 1);
});

test('renderTable은 두 모드가 모두 있을 때만 모드별 표를 보인다', () => {
  const both = [
    { task: 'T01', qa_first_pass: true, tokens: 1000, queued: false, mode: 'auto' },
    { task: 'T02', qa_first_pass: true, tokens: 1000, queued: false, mode: 'confirm' },
  ];
  assert.match(renderTable(computeStats(both, {}), 0), /확인 모드/);
  assert.doesNotMatch(renderTable(computeStats(recs, {}), 0), /확인 모드|자동 모드/);
});

test('모드별 집계는 작업마다 마지막 기록을 고른 뒤 그 기록의 모드로 나눈다', () => {
  const m = [
    { task: 'T01', qa_first_pass: false, tokens: null, queued: true, mode: 'auto' },
    { task: 'T01', qa_first_pass: true, tokens: 1000, queued: false, mode: 'confirm' },
  ];
  const s = computeStats(m, {});
  assert.equal(s.tasks, 1);
  assert.equal(s.byMode.auto, undefined);
  assert.equal(s.byMode.confirm.tasks, 1);
  assert.equal(s.byMode.confirm.queuedRate, 1);
});

test('커밋 전에 잡은 실패와 사실 오류를 세고, 훅이 막은 수를 표에 넣는다', () => {
  const s = computeStats([
    { task: 'T01', qa_attempts: 1, facts_found: 0 },
    { task: 'T02', qa_attempts: 3, facts_found: 2 },
    { task: 'T03' },
  ], {});
  assert.equal(s.caughtBeforeCommit, 2);
  assert.equal(s.factsFound, 2);
  const out = renderTable(s, 0, 5);
  assert.match(out, /커밋 전에 잡은 실패 \| 2/);
  assert.match(out, /사실 오류 \| 2/);
  assert.match(out, /안전 훅이 막은 명령 \| 5/);
});
