#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, existsSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain } from './lib/main.mjs';
import { nowKst } from './lib/time.mjs';
import { externalState } from './state.mjs';

const IGNORE = ['session.json', 'current.json', 'errors.log', 'serve.log', 'cpid'].join('\n') + '\n';

export function handle(input, cwd, pluginRoot) {
  const ext = externalState(cwd);
  const base = ext ? ext.state : cwd;
  const uses = ext || existsSync(join(cwd, 'ROADMAP.md')) || existsSync(join(cwd, '.harness'));
  if (uses && input?.transcript_path) {
    mkdirSync(join(base, '.harness'), { recursive: true });
    writeFileSync(join(base, '.harness/session.json'),
      JSON.stringify({ session_id: input.session_id, transcript_path: input.transcript_path, at: nowKst() }));
    if (!ext) writeFileSync(join(base, '.harness/.gitignore'), IGNORE);
  }
  let rules = readFileSync(join(pluginRoot, 'rules/baton-rules.md'), 'utf8');
  if (ext) rules += `\n## 이 세션: 외부 기록 모드\n저장소 ${ext.repo}는 외부 기록 모드다. 상태 폴더는 ${ext.state}다. 규칙 11을 따른다.\n`;
  return output(rules);
}

const output = (ctx) => ({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: ctx } });

async function main() {
  const cwd = process.cwd();
  const pluginRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
  let raw = '';
  for await (const c of process.stdin) raw += c;
  try {
    console.log(JSON.stringify(handle(JSON.parse(raw), cwd, pluginRoot)));
  } catch (e) {
    // 훅 실패로 세션 시작을 막지 않는다. 규칙만이라도 넣는다
    try { if (existsSync(join(cwd, '.harness'))) appendFileSync(join(cwd, '.harness/errors.log'), `${nowKst()} session-start: ${e.message}\n`); } catch {}
    let rules = '';
    try { rules = readFileSync(join(pluginRoot, 'rules/baton-rules.md'), 'utf8'); } catch {}
    console.log(JSON.stringify(output(rules)));
  }
}

if (isMain(import.meta.url)) main();
