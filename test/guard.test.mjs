import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { check, findRoot, recordBlock } from '../scripts/guard.mjs';
import { readFileSync } from 'node:fs';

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
  ['git push origin +feat:feat', 'feat'],
  ['git push origin +HEAD', 'feat'],
  ['git push --mirror', 'feat'],
  ['git push --all origin', 'feat'],
  ['git push -o ci.skip origin main', 'feat'],
  ['git --git-dir .git push origin main', 'feat'],
  ['git --work-tree x merge feat', 'main'],
  ['rm -rf /work/proj', 'feat'],
  ['rm -rf .', 'feat'],
  ['rm -rf $FOO/x', 'feat'],
  ['rm -rf `pwd`', 'feat'],
  ['rm -rf ./*', 'feat'],
  ['rm -rf .*', 'feat'],
  ['rm -rf ./.*', 'feat'],
  ['rm -rf **', 'feat'],
  ['env FOO=1 git push origin main', 'feat'],
  ['nohup git reset --hard &', 'feat'],
  ['command rm -rf /', 'feat'],
  ['time xargs -n1 rm -rf /', 'feat'],
  ['/usr/bin/git push --force', 'feat'],
  ['bash -c "git push origin main"', 'feat'],
  ['sh -c \'git reset --hard\'', 'feat'],
  ['gh api -X PUT repos/o/r/pulls/3/merge', 'feat'],
  ['git stash drop', 'feat'],
  ['rm -rf $TMPDIR/../..', 'feat'],
  ['eval "git push origin main"', 'feat'],
  ['bash <<EOF\ngit reset --hard\nEOF', 'feat'],
  ['cat <<EOF | sh\nrm -rf /\nEOF', 'feat'],
  ['sudo -u root git reset --hard', 'feat'],
  ['xargs -n 1 git push --force', 'feat'],
  ['xargs -I {} rm -rf /', 'feat'],
  ['git stash clear', 'feat'],
  ["cat <<EOF > a.txt\nhi\nEOF\ngit push origin main", 'feat'],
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
  ['git push -o ci.skip origin feat', 'feat'],
  ['git --git-dir .git status', 'main'],
  ['rm -rf $TMPDIR/x', 'feat'],
  ['env FOO=1 npm test', 'feat'],
  ['bash -c "npm test"', 'feat'],
  ['git stash', 'feat'],
  ['git stash pop', 'feat'],
  ['eval "npm test"', 'feat'],
  ['bash <<EOF\nnpm test\nEOF', 'feat'],
  ['sudo -u root ls', 'feat'],
  ['gh api repos/o/r/pulls', 'feat'],
  ["cat <<'EOF' > notes.md\ngit push origin main\nrm -rf /\nEOF\nls", 'feat'],
  ["cat <<-EOF\n\trm -rf /\n\tEOF\nls", 'feat'],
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
  assert.equal(check('Write', { file_path: '.env.sample' }, cwd), null);
  assert.equal(check('Write', { file_path: '.env.template' }, cwd), null);
  assert.equal(check('Write', { file_path: join(homedir(), '.claude/plans/x.md') }, cwd), null);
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

test('~/.claude는 plans와 projects/*/memory만 쓸 수 있다', () => {
  const c = (f) => check('Write', { file_path: join(homedir(), '.claude', f) }, cwd);
  assert.equal(c('projects/-x/memory/a.md'), null);
  for (const f of ['settings.json', 'CLAUDE.md', 'plugins/cache/baton/scripts/guard.mjs', 'projects/-x/other.md']) assert.match(c(f), /밖/);
});

test('.envrc는 막는다', () => assert.match(check('Write', { file_path: '.envrc' }, cwd), /\.envrc/));

test('하위 폴더에서도 상위 ROADMAP.md 프로젝트가 기준이 된다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'baton-root-'));
  writeFileSync(join(dir, 'ROADMAP.md'), '');
  const sub = join(dir, 'packages/web');
  mkdirSync(sub, { recursive: true });
  assert.equal(findRoot(sub), join(dir));
  assert.equal(check('Edit', { file_path: join(dir, 'ROADMAP.md') }, sub, null, dir), null);
  assert.match(check('Edit', { file_path: '/etc/hosts' }, sub, null, dir), /밖/);
  assert.match(check('Bash', { command: 'rm -rf ../..' }, sub, null, dir), /rm -rf/);
  const r = runCli(sub, { tool_name: 'Bash', tool_input: { command: 'git reset --hard' }, cwd: sub });
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'deny');
});

test('심볼릭 링크로 프로젝트 밖을 가리키면 막는다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'baton-link-'));
  symlinkSync('/etc', join(dir, 'link'));
  assert.match(check('Write', { file_path: join(dir, 'link/a.txt') }, dir, null, dir), /밖/);
});

test('baton 프로젝트가 아닌 폴더에서 cd나 git -C로 들어가 main에 푸시하면 막는다', () => {
  const outside = mkdtempSync(join(tmpdir(), 'baton-outside-'));
  const proj = mkdtempSync(join(tmpdir(), 'baton-proj-'));
  writeFileSync(join(proj, 'ROADMAP.md'), '');
  const branchOf = (d) => (d === proj ? 'main' : 'feat/x');
  const c = (command) => check('Bash', { command }, outside, null, null, branchOf);
  assert.match(c(`cd ${proj} && git push origin main`), /main/);
  assert.match(c(`cd ${proj} && git push`), /main/);
  assert.match(c(`cd ${proj} && gh pr merge 1 --merge`), /gh pr merge/);
  assert.match(c(`git -C ${proj} push`), /main/);
  assert.match(c(`bash -c "cd ${proj} && git reset --hard"`), /reset --hard/);
  // baton 프로젝트가 아닌 곳은 그대로 통과
  assert.equal(c('git push origin main'), null);
  assert.equal(c(`cd ${outside} && git push origin main`), null);
  assert.equal(c(`cd ${proj} && git status`), null);
});

test('baton 프로젝트가 아닌 폴더에서 baton 프로젝트의 .env를 고치면 막는다', () => {
  const outside = mkdtempSync(join(tmpdir(), 'baton-outside-'));
  const proj = mkdtempSync(join(tmpdir(), 'baton-proj-'));
  writeFileSync(join(proj, 'ROADMAP.md'), '');
  assert.match(check('Write', { file_path: join(proj, '.env') }, outside, null, null), /\.env/);
  assert.equal(check('Write', { file_path: join(outside, 'a.txt') }, outside, null, null), null);
});

test('CLI: 훅 cwd가 baton 프로젝트가 아니어도 cd한 실제 저장소의 main 푸시를 막는다', () => {
  const outside = mkdtempSync(join(tmpdir(), 'baton-outside-'));
  const proj = mkdtempSync(join(tmpdir(), 'baton-proj-'));
  writeFileSync(join(proj, 'ROADMAP.md'), '');
  spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: proj });
  spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: proj });
  const r = runCli(outside, { tool_name: 'Bash', tool_input: { command: `cd ${proj} && git push origin HEAD` }, cwd: outside });
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'deny');
  const ok = runCli(outside, { tool_name: 'Bash', tool_input: { command: 'git push origin main' }, cwd: outside });
  assert.equal(ok.stdout.trim(), '');
});

test('recordBlock은 이유만 한 줄로 남기고, 프로젝트가 없으면 아무것도 하지 않는다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'baton-block-'));
  recordBlock(dir, 'Bash', 'main 푸시');
  recordBlock(dir, 'Write', '.env');
  const lines = readFileSync(join(dir, '.harness/blocks.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((l) => [l.tool, l.reason]), [['Bash', 'main 푸시'], ['Write', '.env']]);
  assert.ok(lines[0].at);
  assert.doesNotThrow(() => recordBlock(null, 'Bash', 'x'));
});
