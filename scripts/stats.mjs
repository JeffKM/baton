#!/usr/bin/env node
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { isMain } from './lib/main.mjs';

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

export function computeStats(all, fixes) {
  // 같은 작업을 다시 돌린 기록은 마지막 것만 센다. 대기열에 한 번이라도 갔으면 queued로 친다
  const last = new Map(all.map((r) => [r.task, r]));
  const everQueued = new Set(all.filter((r) => r.queued === true).map((r) => r.task));
  const records = [...last.values()];
  const n = records.length;
  const withTokens = records.filter((r) => typeof r.tokens === 'number');
  return {
    tasks: n,
    firstPassRate: rate(records.filter((r) => r.qa_first_pass === true).length, n),
    humanFixRate: rate(records.filter((r) => (fixes[r.task] || 0) > 0).length, n),
    avgTokens: withTokens.length ? Math.round(withTokens.reduce((a, r) => a + r.tokens, 0) / withTokens.length) : null,
    queuedRate: rate(records.filter((r) => everQueued.has(r.task)).length, n),
  };
}

const pct = (x) => (x === null ? '-' : `${Math.round(x * 100)}%`);

export function renderTable(s, skipped) {
  const rows = [
    ['맡긴 작업', String(s.tasks)],
    ['첫 시도 통과율', pct(s.firstPassRate)],
    ['사람이 고친 비율', pct(s.humanFixRate)],
    ['작업당 토큰', s.avgTokens === null ? '-' : s.avgTokens.toLocaleString('ko-KR')],
    ['owner-queue로 간 비율', pct(s.queuedRate)],
  ];
  const lines = ['| 항목 | 값 |', '|---|---|', ...rows.map(([k, v]) => `| ${k} | ${v} |`)];
  if (skipped) lines.push('', `기록 파일에서 깨진 줄을 건너뛰었습니다 (건너뛴 줄 ${skipped}개).`);
  return lines.join('\n');
}

function main() {
  const path = '.harness/log.jsonl';
  if (!existsSync(path)) return console.log('기록이 없습니다: .harness/log.jsonl');
  const { records, skipped } = readLog(readFileSync(path, 'utf8'));
  let gitLog = '';
  try {
    gitLog = execFileSync('git', ['log', '--no-merges', '--format=%B%x1e'], { encoding: 'utf8' });
  } catch {
    console.error('git 기록을 읽지 못해 사람이 고친 비율은 0으로 셉니다.');
  }
  const fixes = Object.fromEntries(records.map((r) => [r.task, countHumanFixes(gitLog, r.task)]));
  console.log(renderTable(computeStats(records, fixes), skipped));
}

if (isMain(import.meta.url)) main();
