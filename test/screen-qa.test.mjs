import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync, execSync } from 'node:child_process';
import { slug } from '../skills/screen-qa/capture.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../skills/screen-qa');
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'baton-')); mkdirSync(join(d, '.harness')); return d; };
const freePort = () => 40000 + Math.floor(Math.random() * 20000);

test('slug 규칙', () => {
  assert.equal(slug('/'), 'root');
  assert.equal(slug('/result?id=1'), 'result-id-1');
});

test('playwright가 없으면 확인 못 함, exit 3', () => {
  const cwd = tmp();
  writeFileSync(join(cwd, 'package.json'), '{}');
  const r = spawnSync('node', [join(dir, 'capture.mjs'), '--base', 'http://localhost:1', '--out', 'qa', '/'], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 3);
  assert.match(r.stdout, /확인 못 함/);
});

test('serve.sh는 서버가 뜨면 캡처 명령 코드를 돌려주고 서버를 정리한다', () => {
  const cwd = tmp();
  const port = freePort();
  const r = spawnSync('bash', [join(dir, 'serve.sh'), '--port', String(port), '--max', '30',
    '--cmd', `python3 -m http.server ${port}`, '--', 'bash', '-c', 'exit 7'], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 7);
  const left = execSync(`lsof -ti tcp:${port} || true`, { encoding: 'utf8' }).trim();
  assert.equal(left, '', '서버 프로세스가 남아 있음');
});

test('serve.sh는 서버가 안 뜨면 exit 2이고 로그를 남긴다', () => {
  const cwd = tmp();
  const r = spawnSync('bash', [join(dir, 'serve.sh'), '--port', String(freePort()), '--max', '30',
    '--cmd', 'bash -c "echo 시작실패; exit 1"', '--', 'true'], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stdout, /실패: 서버 안 뜸/);
  assert.match(readFileSync(join(cwd, '.harness/serve.log'), 'utf8'), /시작실패/);
});
