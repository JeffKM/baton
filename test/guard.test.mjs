import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { check } from '../scripts/guard.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const cwd = '/work/proj';
const bash = (command, branch = 'baton/run-1') => check('Bash', { command }, cwd, branch);

const denyBash = [
  ['git push origin main', 'baton/run-1'],
  ['git push origin master', 'baton/run-1'],
  ['git push origin HEAD:main', 'baton/run-1'],
  ['git push origin feat:refs/heads/main', 'baton/run-1'],
  ['git push', 'main'],
  ['git push origin', 'master'],
  ['git push origin HEAD', 'main'],
  ['git push --force origin feat', 'feat'],
  ['git push -f', 'feat'],
  ['git push -fu origin feat', 'feat'],
  ['git push --force-with-lease origin feat', 'feat'],
  ['git merge feat', 'main'],
  ['git rebase origin/main', 'master'],
  ['git reset --hard HEAD~1', 'feat'],
  ['git clean -fd', 'feat'],
  ['git clean -f', 'feat'],
  ['rm -rf /', 'feat'],
  ['rm -fr ~', 'feat'],
  ['rm -rf $HOME/x', 'feat'],
  ['rm -rf ..', 'feat'],
  ['rm -rf ../other', 'feat'],
  ['rm -rf *', 'feat'],
  ['rm -Rf /etc/foo', 'feat'],
  ['rm --recursive --force /usr/local', 'feat'],
  ['npm test && git push origin main', 'feat'],
  ['gh pr merge 3 --squash', 'feat'],
];
for (const [cmd, branch] of denyBash) {
  test(`막음: ${cmd} (${branch})`, () => assert.match(bash(cmd, branch), /\S/));
}

const allowBash = [
  ['git push -u origin baton/run-1', 'baton/run-1'],
  ['git push', 'baton/run-1'],
  ['git push origin HEAD', 'feat'],
  ['git push origin feat:feat', 'main'],
  ['git merge feat', 'baton/run-1'],
  ['git rebase --abort', 'main'],
  ['git reset --soft HEAD~1', 'feat'],
  ['git clean -n', 'feat'],
  ['rm -rf node_modules', 'feat'],
  ['rm -rf dist/* ', 'feat'],
  ['rm -rf /tmp/x', 'feat'],
  ['rm -rf /work/proj/build', 'feat'],
  ['rm file.txt', 'feat'],
  ['echo "git push origin main"', 'feat'],
  ['gh pr create --title x', 'feat'],
  ['gh pr list', 'feat'],
];
for (const [cmd, branch] of allowBash) {
  test(`허용: ${cmd} (${branch})`, () => assert.equal(bash(cmd, branch), null));
}

test('파일 도구: 프로젝트 밖 경로와 .env는 막는다', () => {
  for (const tool of ['Write', 'Edit', 'MultiEdit']) {
    assert.match(check(tool, { file_path: '/etc/hosts' }, cwd), /프로젝트 폴더 밖/);
    assert.match(check(tool, { file_path: '../x.txt' }, cwd), /프로젝트 폴더 밖/);
    assert.match(check(tool, { file_path: '/work/proj/.env' }, cwd), /\.env/);
    assert.match(check(tool, { file_path: '.env.local' }, cwd), /\.env/);
  }
  assert.match(check('NotebookEdit', { notebook_path: '/home/a.ipynb' }, cwd), /밖/);
});

test('파일 도구: 프로젝트 안, 임시 폴더, .env.example은 허용한다', () => {
  assert.equal(check('Write', { file_path: '/work/proj/src/a.ts' }, cwd), null);
  assert.equal(check('Edit', { file_path: 'src/a.ts' }, cwd), null);
  assert.equal(check('Write', { file_path: '/tmp/x.txt' }, cwd), null);
  assert.equal(check('Write', { file_path: join(tmpdir(), 'x.txt') }, cwd), null);
  assert.equal(check('Write', { file_path: '.env.example' }, cwd), null);
  assert.equal(check('Read', { file_path: '/etc/hosts' }, cwd), null);
});

const runCli = (dir, payload) => spawnSync('node', [join(here, '../scripts/guard.mjs')], { input: JSON.stringify(payload), encoding: 'utf8', cwd: dir });

test('CLI: baton 프로젝트에서 위험한 명령은 deny JSON, exit 0', () => {
  const dir = mkdtempSync(join(tmpdir(), 'baton-guard-'));
  writeFileSync(join(dir, 'ROADMAP.md'), '');
  const r = runCli(dir, { tool_name: 'Bash', tool_input: { command: 'git reset --hard' }, cwd: dir });
  assert.equal(r.status, 0);
  const out = JSON.parse(r.stdout).hookSpecificOutput;
  assert.equal(out.hookEventName, 'PreToolUse');
  assert.equal(out.permissionDecision, 'deny');
  assert.match(out.permissionDecisionReason, /^baton 안전 규칙: /);
});

test('CLI: baton 프로젝트가 아니거나 깨진 입력이면 출력 없이 exit 0', () => {
  const plain = mkdtempSync(join(tmpdir(), 'baton-plain-'));
  const r = runCli(plain, { tool_name: 'Bash', tool_input: { command: 'git reset --hard' }, cwd: plain });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  const bad = spawnSync('node', [join(here, '../scripts/guard.mjs')], { input: 'not json', encoding: 'utf8', cwd: plain });
  assert.equal(bad.status, 0);
  assert.equal(bad.stdout, '');
});
