import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { startTask, finishTask } from '../scripts/log.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const fixtureMain = join(here, 'fixtures/session/main.jsonl');
const tmp = () => mkdtempSync(join(tmpdir(), 'baton-'));
const opts = { task: 'T03', qaFirstPass: false, qaAttempts: 2, tests: '12/12', commit: 'a1b2c3d', queued: false };

test('start 후 finish는 기록 한 줄을 남기고 current.json을 지운다', () => {
  const root = tmp();
  startTask(root, 'T03', {});
  const rec = finishTask(root, opts);
  assert.equal(rec.task, 'T03');
  assert.equal(rec.tokens, null);
  assert.ok(!existsSync(join(root, '.harness/current.json')));
  const lines = readFileSync(join(root, '.harness/log.jsonl'), 'utf8').trim().split('\n');
  assert.equal(lines.length, 1);
  assert.equal(JSON.parse(lines[0]).qa_attempts, 2);
});

test('session.json이 없으면 start가 errors.log에 남기고 계속한다', () => {
  const root = tmp();
  const cur = startTask(root, 'T03', {});
  assert.equal(cur.task, 'T03');
  assert.match(readFileSync(join(root, '.harness/errors.log'), 'utf8'), /session\.json 없음/);
});

test('session.json이 없어도 세션 id 환경 변수로 기록 파일을 찾아 session.json을 쓴다', () => {
  const root = tmp();
  const config = tmp();
  mkdirSync(join(config, 'projects/-some-other-dir'), { recursive: true });
  const transcript = join(config, 'projects/-some-other-dir/abc-123.jsonl');
  writeFileSync(transcript, '');
  startTask(root, 'T03', { CLAUDE_CODE_SESSION_ID: 'abc-123', CLAUDE_CONFIG_DIR: config });
  const s = JSON.parse(readFileSync(join(root, '.harness/session.json'), 'utf8'));
  assert.equal(s.transcript_path, transcript);
  assert.equal(s.source, 'env');
  assert.ok(!existsSync(join(root, '.harness/errors.log')));
});

test('세션 id로 기록 파일을 못 찾으면 session.json을 쓰지 않고 errors.log에 남긴다', () => {
  const root = tmp();
  startTask(root, 'T03', { CLAUDE_CODE_SESSION_ID: '../evil', CLAUDE_CONFIG_DIR: tmp() });
  assert.ok(!existsSync(join(root, '.harness/session.json')));
  assert.match(readFileSync(join(root, '.harness/errors.log'), 'utf8'), /session\.json 없음/);
});

test('session.json이 있으면 작업 시작 이후 토큰을 채운다', () => {
  const root = tmp();
  mkdirSync(join(root, '.harness'));
  writeFileSync(join(root, '.harness/session.json'), JSON.stringify({ transcript_path: fixtureMain }));
  writeFileSync(join(root, '.harness/current.json'), JSON.stringify({ task: 'T03', start: '2027-01-08T23:00+09:00' }));
  const rec = finishTask(root, opts);
  assert.equal(rec.tokens, 150);
  assert.equal(rec.cache_read_tokens, 5300);
  assert.deepEqual(rec.model_split, { opus: 1, sonnet: 1 });
});

test('사용량 계산이 실패해도 기록은 남고 errors.log에 usage가 남는다', () => {
  const root = tmp();
  mkdirSync(join(root, '.harness'));
  mkdirSync(join(root, 't.jsonl')); // 디렉터리를 읽으면 EISDIR이 난다
  writeFileSync(join(root, '.harness/session.json'), JSON.stringify({ transcript_path: join(root, 't.jsonl') }));
  startTask(root, 'T03', {});
  const rec = finishTask(root, opts);
  assert.equal(rec.tokens, null);
  assert.equal(rec.cache_read_tokens, null);
  assert.equal(rec.model_split, null);
  const lines = readFileSync(join(root, '.harness/log.jsonl'), 'utf8').trim().split('\n');
  assert.equal(lines.length, 1);
  assert.match(readFileSync(join(root, '.harness/errors.log'), 'utf8'), /usage/);
});

test('작업 번호가 다르면 오류', () => {
  const root = tmp();
  startTask(root, 'T03', {});
  assert.throws(() => finishTask(root, { ...opts, task: 'T04' }), /T03/);
});

test('잘못된 작업 번호는 시작할 수 없다', () => {
  assert.throws(() => startTask(tmp(), '3'), /작업 번호/);
});

test('CLI 실패는 exit 0이고 errors.log에 남는다', () => {
  const root = tmp();
  execFileSync('node', [join(here, '../scripts/log.mjs'), 'finish', '--task', 'T09'], { cwd: root, stdio: 'pipe' });
  assert.match(readFileSync(join(root, '.harness/errors.log'), 'utf8'), /T09/);
});

test('mode를 넘기면 기록에 남고, 없으면 null이다', () => {
  const root = tmp();
  startTask(root, 'T03', {});
  assert.equal(finishTask(root, { ...opts, mode: 'confirm' }).mode, 'confirm');
  startTask(root, 'T04', {});
  assert.equal(finishTask(root, { ...opts, task: 'T04' }).mode, null);
});

test('CLI는 --mode 값을 기록하고 잘못된 값은 기록 없이 exit 0', () => {
  const root = tmp();
  const run = (...a) => execFileSync('node', [join(here, '../scripts/log.mjs'), ...a], { cwd: root, stdio: 'pipe', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
  run('start', '--task', 'T01');
  run('finish', '--task', 'T01', '--mode', 'auto');
  const rec = JSON.parse(readFileSync(join(root, '.harness/log.jsonl'), 'utf8').trim());
  assert.equal(rec.mode, 'auto');
  run('start', '--task', 'T02');
  run('finish', '--task', 'T02', '--mode', 'weird');
  assert.equal(readFileSync(join(root, '.harness/log.jsonl'), 'utf8').trim().split('\n').length, 1);
  assert.match(readFileSync(join(root, '.harness/errors.log'), 'utf8'), /mode/);
});

test('finish는 찾은 사실 오류 수를 남기고, 없으면 0', () => {
  const a = mkdtempSync(join(tmpdir(), 'baton-log-'));
  startTask(a, 'T03', {});
  assert.equal(finishTask(a, { ...opts, facts: 2 }).facts_found, 2);
  startTask(a, 'T03', {});
  assert.equal(finishTask(a, opts).facts_found, 0);
});
