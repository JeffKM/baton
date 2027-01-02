#!/usr/bin/env node
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { isMain } from './lib/main.mjs';
import { join } from 'node:path';
import { stateDir } from './state.mjs';

export function readLog(text) {
  const records = [];
  let skipped = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try { records.push(JSON.parse(line)); } catch { skipped++; }
  }
  return { records, skipped };
}

export function countHumanFixes(gitLog, task) {
  const re = new RegExp(`\\b${task}\\b`);
  return gitLog.split('\x1e').filter((m) => re.test(m) && !/^Baton-Task:/m.test(m)).length;
}

const rate = (n, d) => (d ? n / d : null);

function statsOf(records, everQueued, fixes) {
  const n = records.length;
  const withTokens = records.filter((r) => typeof r.tokens === 'number');
  return {
    tasks: n,
    firstPassRate: rate(records.filter((r) => r.qa_first_pass === true).length, n),
    humanFixRate: rate(records.filter((r) => (fixes[r.task] || 0) > 0).length, n),
    avgTokens: withTokens.length ? Math.round(withTokens.reduce((a, r) => a + r.tokens, 0) / withTokens.length) : null,
    queuedRate: rate(records.filter((r) => everQueued.has(r.task)).length, n),
    // 시도가 2번 이상이면 첫 시도의 실패를 시험이나 화면 확인이 커밋 전에 잡은 것이다
    caughtBeforeCommit: records.reduce((a, r) => a + Math.max((r.qa_attempts ?? 0) - 1, 0), 0),
    factsFound: records.reduce((a, r) => a + (r.facts_found ?? 0), 0),
  };
}

// 같은 작업을 다시 돌린 기록은 마지막 것만 센다. 대기열에 한 번이라도 갔으면 queued로 친다.
// 모드별은 마지막 기록을 먼저 고른 뒤 그 기록의 모드로 나눈다. mode가 없는 옛 줄은 auto로 본다
export function computeStats(all, fixes) {
  const last = [...new Map(all.map((r) => [r.task, r])).values()];
  const everQueued = new Set(all.filter((r) => r.queued === true).map((r) => r.task));
  const byMode = {};
  for (const m of ['confirm', 'auto']) {
    const part = last.filter((r) => (r.mode ?? 'auto') === m);
    if (part.length) byMode[m] = statsOf(part, everQueued, fixes);
  }
  return { ...statsOf(last, everQueued, fixes), byMode };
}

const pct = (x) => (x === null ? '-' : `${Math.round(x * 100)}%`);

const rowsOf = (s) => [
  ['맡긴 작업', String(s.tasks)],
  ['첫 시도 통과율', pct(s.firstPassRate)],
  ['사람이 고친 비율', pct(s.humanFixRate)],
  ['작업당 토큰', s.avgTokens === null ? '-' : s.avgTokens.toLocaleString('ko-KR')],
  ['owner-queue로 간 비율', pct(s.queuedRate)],
  ['커밋 전에 잡은 실패', String(s.caughtBeforeCommit)],
  ['작업 범위 밖에서 찾은 사실 오류', String(s.factsFound)],
];

const table = (s) => ['| 항목 | 값 |', '|---|---|', ...rowsOf(s).map(([k, v]) => `| ${k} | ${v} |`)];

export function renderTable(s, skipped, blocks = 0) {
  const lines = [...table(s), `| 안전 훅이 막은 명령 | ${blocks} |`];
  const { confirm, auto } = s.byMode ?? {};
  if (confirm && auto) {
    lines.push('', '확인 모드', '', ...table(confirm), '', '자동 모드', '', ...table(auto));
  }
  if (skipped) lines.push('', `기록 파일에서 깨진 줄을 건너뛰었습니다 (건너뛴 줄 ${skipped}개).`);
  return lines.join('\n');
}

// fix 줄(사람이 고쳤다는 기록)은 작업 수에서 빼고 작업별 고친 횟수로 센다
export function splitFixes(all) {
  const fixes = {};
  for (const r of all) if (r.type === 'fix') fixes[r.task] = (fixes[r.task] || 0) + 1;
  return { records: all.filter((r) => r.type !== 'fix'), logFixes: fixes };
}

function main() {
  const base = stateDir(process.cwd());
  const path = join(base, '.harness/log.jsonl');
  if (!existsSync(path)) return console.log(`기록이 없습니다: ${path}`);
  const read = readLog(readFileSync(path, 'utf8'));
  const { records, logFixes } = splitFixes(read.records);
  const { skipped } = read;
  let gitLog = '';
  try {
    gitLog = execFileSync('git', ['log', '--no-merges', '--format=%B%x1e'], { encoding: 'utf8' });
  } catch {
    console.error('git 기록을 읽지 못해 사람이 고친 비율은 0으로 셉니다.');
  }
  const fixes = Object.fromEntries(records.map((r) => [r.task, countHumanFixes(gitLog, r.task) + (logFixes[r.task] || 0)]));
  const bp = join(base, '.harness/blocks.jsonl');
  const blocks = existsSync(bp) ? readLog(readFileSync(bp, 'utf8')).records.length : 0;
  console.log(renderTable(computeStats(records, fixes), skipped, blocks));
}

if (isMain(import.meta.url)) main();
