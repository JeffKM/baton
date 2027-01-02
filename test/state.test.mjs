import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { init, externalState, stateDir, findGit } from '../scripts/state.mjs';
import { handle } from '../scripts/session-start.mjs';
import { check, findRoot, recordBlock } from '../scripts/guard.mjs';
import { recordFix } from '../scripts/log.mjs';
import { splitFixes } from '../scripts/stats.mjs';

const here = join(import.meta.dirname, '..');
const repo = () => {
  const d = mkdtempSync(join(tmpdir(), 'baton-ext-'));
  execFileSync('git', ['init', '-q', d]);
  mkdirSync(join(d, 'src'));
  return d;
};

test('init은 저장소 밖에 상태 폴더를 만들고 .git 안에만 표시를 남긴다', () => {
  const r = repo();
  const home = mkdtempSync(join(tmpdir(), 'baton-home-'));
  const { state } = init(join(r, 'src'), undefined, home);
  assert.ok(state.startsWith(join(home, '.baton/projects')));
  assert.ok(existsSync(join(state, 'docs')) && existsSync(join(state, '.harness')));
  assert.equal(readFileSync(join(r, '.git/baton-external'), 'utf8').trim(), state);
  assert.deepEqual(readdirSync(r).sort(), ['.git', 'src']);
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: r, encoding: 'utf8' }), '');
  assert.equal(stateDir(join(r, 'src')), state);
  assert.deepEqual(init(r, undefined, home), { repo: r, state });
});

test('이름이 같은 다른 저장소는 번호를 붙인 폴더를 쓰고, 표시가 없으면 지금 폴더가 상태 폴더다', () => {
  const home = mkdtempSync(join(tmpdir(), 'baton-home-'));
  const a = join(repo(), 'app'); mkdirSync(a); execFileSync('git', ['init', '-q', a]);
  const b = join(repo(), 'app'); mkdirSync(b); execFileSync('git', ['init', '-q', b]);
  assert.equal(stateDir(a), a);
  assert.equal(externalState(a), null);
  assert.notEqual(init(a, undefined, home).state, init(b, undefined, home).state);
  assert.equal(findGit('/'), null);
});

test('세션 시작은 상태 폴더에 session.json을 쓰고 저장소에는 아무것도 만들지 않는다', () => {
  const r = repo();
  const { state } = init(r, undefined, mkdtempSync(join(tmpdir(), 'baton-home-')));
  const out = handle({ session_id: 's1', transcript_path: '/x.jsonl' }, r, here);
  assert.ok(existsSync(join(state, '.harness/session.json')));
  assert.ok(!existsSync(join(r, '.harness')));
  assert.match(out.hookSpecificOutput.additionalContext, /외부 기록 모드/);
  assert.ok(out.hookSpecificOutput.additionalContext.includes(state));
});

test('외부 기록 모드 저장소에서 훅은 흔적 있는 커밋과 baton/ 브랜치를 막고 막은 기록은 상태 폴더에 남긴다', () => {
  const r = repo();
  const { state } = init(r, undefined, mkdtempSync(join(tmpdir(), 'baton-home-')));
  assert.equal(findRoot(join(r, 'src')), r);
  const bash = (command) => check('Bash', { command }, r, 'work/1', r, () => 'work/1');
  assert.match(bash('git commit -m "feat: x\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"'), /흔적/);
  assert.match(bash('git commit -F - <<EOF\nfeat\n\nBaton-Task: T01\nEOF'), /흔적/);
  assert.match(bash('gh pr create --body "🤖 Generated with [Claude Code](https://claude.com/claude-code)"'), /흔적/);
  assert.match(bash('git switch -c baton/run-20270102'), /baton\//);
  assert.equal(bash('git commit -m "주문 취소 API 추가"'), null);
  assert.equal(bash('git switch -c work/20270102'), null);
  assert.equal(bash('grep -rn "Co-Authored-By: Claude" .'), null);
  recordBlock(r, 'Bash', '흔적');
  assert.ok(existsSync(join(state, '.harness/blocks.jsonl')));
  assert.ok(!existsSync(join(r, '.harness')));
});

test('일반 저장소에서는 흔적 검사를 하지 않고, 상태 폴더(~/.baton) 쓰기는 프로젝트 밖이어도 허용한다', () => {
  const r = repo();
  writeFileSync(join(r, 'ROADMAP.md'), '# x\n');
  const bash = (command) => check('Bash', { command }, r, 'baton/run-1', r, () => 'baton/run-1');
  assert.equal(bash('git commit -m "x\n\nBaton-Task: T01"'), null);
  const home = process.env.HOME;
  assert.equal(check('Write', { file_path: join(home, '.baton/projects/x/ROADMAP.md') }, r, null, r), null);
});

test('fix 기록은 작업 수에서 빠지고 사람이 고친 횟수로 센다', () => {
  const d = mkdtempSync(join(tmpdir(), 'baton-fix-'));
  recordFix(d, 'T02');
  assert.throws(() => recordFix(d, 'x'), /작업 번호/);
  const lines = readFileSync(join(d, '.harness/log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const { records, logFixes } = splitFixes([{ task: 'T01' }, { task: 'T02' }, ...lines]);
  assert.equal(records.length, 2);
  assert.deepEqual(logFixes, { T02: 1 });
});
