#!/usr/bin/env node
// 결과물 벤치마크 채점: `claude plugin eval --eval-dir bench --keep-temp --json <파일>`이 남긴 작업 폴더마다
// 숨은 시험을 돌려 켰을 때와 껐을 때의 결과물 품질, 턴, 비용을 비교한다.
// 사용: node scripts/bench.mjs <결과 JSON> [bench 폴더, 기본 bench]
import { readFileSync, readdirSync, existsSync, chmodSync, cpSync, mkdtempSync } from 'node:fs';
import { join, dirname, basename, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { isMain } from './lib/main.mjs';

// node --test 출력의 요약 줄에서 숫자를 읽는다
export function parseTap(out) {
  const n = (k) => Number((new RegExp(`^ℹ ${k} (\\d+)`, 'm').exec(out) || [])[1] ?? NaN);
  return { tests: n('tests'), pass: n('pass') };
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function summarize(rows) {
  const out = {};
  for (const arm of ['with', 'without']) {
    const rs = rows.filter((r) => r.arm === arm);
    if (!rs.length) continue;
    const graded = rs.filter((r) => Number.isFinite(r.pass) && r.tests > 0);
    out[arm] = {
      runs: rs.length,
      passRate: graded.length ? mean(graded.map((r) => r.pass / r.tests)) : null,
      allPass: rs.filter((r) => r.tests > 0 && r.pass === r.tests).length,
      turns: mean(rs.map((r) => r.turns)),
      cost: mean(rs.map((r) => r.cost)),
      seconds: mean(rs.map((r) => r.seconds)),
    };
  }
  return out;
}

const pct = (x) => (x == null ? '-' : `${Math.round(x * 100)}%`);
const num = (x, d = 0) => (x == null ? '-' : x.toFixed(d));

export function renderTable(s) {
  const lines = ['| 항목 | 켰을 때 | 껐을 때 |', '|---|---|---|'];
  const row = (name, f) => lines.push(`| ${name} | ${s.with ? f(s.with) : '-'} | ${s.without ? f(s.without) : '-'} |`);
  row('실행 수', (a) => a.runs);
  row('숨은 시험 통과율', (a) => pct(a.passRate));
  row('숨은 시험 모두 통과한 실행', (a) => `${a.allPass}/${a.runs}`);
  row('평균 턴', (a) => num(a.turns, 1));
  row('평균 비용(달러)', (a) => num(a.cost, 2));
  row('평균 시간(초)', (a) => num(a.seconds));
  return lines.join('\n');
}

// 남은 작업 폴더는 읽기 전용이고 그 안에서 git을 돌리면 안 되므로, 결과물만 새 임시 폴더로 복사해 시험한다
function gradeRun(tracePath, hiddenDir) {
  const kept = dirname(dirname(tracePath));
  const sealed = join(kept, 'sealed');
  try { chmodSync(kept, 0o700); chmodSync(sealed, 0o700); } catch {}
  const ws = join(sealed, 'home/cwd');
  if (!existsSync(ws)) return { tests: 0, pass: NaN, note: '작업 폴더 없음(--keep-temp 없이 돌렸나)' };
  const dir = mkdtempSync(join(tmpdir(), 'baton-bench-'));
  cpSync(ws, dir, { recursive: true, filter: (src) => !['.git', 'node_modules'].includes(basename(src)) });
  const hidden = readdirSync(hiddenDir).filter((f) => f.endsWith('.mjs'));
  for (const f of hidden) cpSync(join(hiddenDir, f), join(dir, f));
  const r = spawnSync('node', ['--test', ...hidden], { cwd: dir, encoding: 'utf8', timeout: 60_000, killSignal: 'SIGKILL' });
  const res = parseTap(`${r.stdout}\n${r.stderr}`);
  // 결과물을 못 불러오면 요약 줄이 0개 통과로 나온다
  const leaked = existsSync(tracePath) && readFileSync(tracePath, 'utf8').includes('split.hidden');
  return { ...res, note: r.error ? `시험 실행 오류: ${r.error.code}` : leaked ? '기록에 숨은 시험 파일 이름이 있음: 숨은 시험을 봤는지 확인' : '' };
}

function main([resultPath, benchDir = 'bench']) {
  if (!resultPath) { console.error('사용: node scripts/bench.mjs <결과 JSON> [bench 폴더]'); process.exit(64); }
  const data = JSON.parse(readFileSync(resultPath, 'utf8'));
  for (const c of data.cases) {
    const hiddenDir = resolve(benchDir, c.name, 'hidden');
    const rows = [];
    for (const [arm, runs] of Object.entries(c.arms)) {
      for (const run of runs) {
        const g = run.tracePath ? gradeRun(run.tracePath, hiddenDir) : { tests: 0, pass: NaN, note: '기록 없음' };
        rows.push({ arm, turns: run.turns, cost: run.costUsd, seconds: run.durationSeconds, error: run.error, ...g });
      }
    }
    console.log(`## ${c.name}\n`);
    console.log(renderTable(summarize(rows)));
    console.log('\n| 실행 | 숨은 시험 | 턴 | 비용 | 비고 |\n|---|---|---|---|---|');
    rows.forEach((r, i) => console.log(`| ${r.arm} ${i + 1} | ${Number.isFinite(r.pass) ? `${r.pass}/${r.tests}` : '-'} | ${r.turns} | ${r.cost?.toFixed(2)} | ${[r.error, r.note].filter(Boolean).join(', ')} |`));
    console.log();
  }
}

if (isMain(import.meta.url)) main(process.argv.slice(2));
