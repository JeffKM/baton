import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { handle } from '../scripts/session-start.mjs';

const pluginRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = () => mkdtempSync(join(tmpdir(), 'baton-'));
const input = { session_id: 's1', transcript_path: '/x/s1.jsonl' };

test('ROADMAP이 있는 프로젝트에는 세션 정보와 gitignore를 쓴다', () => {
  const cwd = tmp();
  writeFileSync(join(cwd, 'ROADMAP.md'), '# r');
  const out = handle(input, cwd, pluginRoot);
  assert.equal(out.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.match(out.hookSpecificOutput.additionalContext, /baton 공통 규칙/);
  assert.equal(JSON.parse(readFileSync(join(cwd, '.harness/session.json'), 'utf8')).transcript_path, '/x/s1.jsonl');
  assert.match(readFileSync(join(cwd, '.harness/.gitignore'), 'utf8'), /session\.json/);
  assert.match(readFileSync(join(cwd, '.harness/.gitignore'), 'utf8'), /^cpid$/m);
});

test('baton을 쓰지 않는 프로젝트에는 아무 파일도 만들지 않는다', () => {
  const cwd = tmp();
  const out = handle(input, cwd, pluginRoot);
  assert.match(out.hookSpecificOutput.additionalContext, /baton 공통 규칙/);
  assert.ok(!existsSync(join(cwd, '.harness')));
});

test('훅은 입력이 깨져도 exit 0으로 규칙을 출력한다', () => {
  const cwd = tmp();
  mkdirSync(join(cwd, '.harness'));
  const out = execFileSync('node', [join(pluginRoot, 'scripts/session-start.mjs')], { cwd, input: '{broken', encoding: 'utf8' });
  assert.match(JSON.parse(out).hookSpecificOutput.additionalContext, /baton 공통 규칙/);
  assert.ok(existsSync(join(cwd, '.harness/errors.log')));
});

test('errors.log를 쓸 수 없어도(.harness가 파일) exit 0으로 규칙을 출력한다', () => {
  const cwd = tmp();
  writeFileSync(join(cwd, '.harness'), 'file');
  const out = execFileSync('node', [join(pluginRoot, 'scripts/session-start.mjs')], { input: '{broken', cwd, encoding: 'utf8' });
  assert.match(JSON.parse(out).hookSpecificOutput.additionalContext, /baton 공통 규칙/);
});
