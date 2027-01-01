import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = () => mkdtempSync(join(tmpdir(), 'baton-'));

test('isMain은 실제 경로와 심볼릭 링크 경로 모두에서 true를 낸다', () => {
  const dir = tmp();
  const real = join(dir, 'probe.mjs');
  const link = join(dir, 'probe-link.mjs');
  const mainUrl = pathToFileURL(join(root, 'scripts/lib/main.mjs')).href;
  writeFileSync(real, `import { isMain } from '${mainUrl}';\nconsole.log(isMain(import.meta.url));\n`);
  symlinkSync(real, link);
  assert.equal(execFileSync('node', [real], { encoding: 'utf8' }).trim(), 'true');
  assert.equal(execFileSync('node', [link], { encoding: 'utf8' }).trim(), 'true');
});

test('session-start 훅은 심볼릭 링크로 실행해도 규칙을 출력한다', () => {
  const dir = tmp();
  const link = join(dir, 'session-start-link.mjs');
  symlinkSync(join(root, 'scripts/session-start.mjs'), link);
  const out = execFileSync('node', [link], { input: '{}', cwd: dir, encoding: 'utf8' });
  assert.match(JSON.parse(out).hookSpecificOutput.additionalContext, /baton 공통 규칙/);
});
