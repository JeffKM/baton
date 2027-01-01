#!/usr/bin/env node
import { existsSync, mkdirSync, appendFileSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve, relative, isAbsolute, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { isMain } from './lib/main.mjs';
import { nowKst } from './lib/time.mjs';

const PROTECTED = new Set(['main', 'master']);
const isProtected = (b) => PROTECTED.has(b);

// 따옴표를 존중해 명령을 ; && || | 줄바꿈 단위로 나누고 공백으로 쪼갠다.
// shortcut: bash -c "..", $(..), 변수 치환 안은 보지 않음. 필요해지면 재귀 파싱으로 올린다.
export function splitCommand(cmd) {
  const segs = [];
  let toks = [];
  let cur = '';
  let has = false;
  let q = null;
  const endTok = () => { if (has) toks.push(cur); cur = ''; has = false; };
  const endSeg = () => { endTok(); if (toks.length) segs.push(toks); toks = []; };
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (q) {
      if (c === q) q = null; else cur += c;
    } else if (c === '"' || c === "'") { q = c; has = true; }
    else if (c === '\\' && i + 1 < cmd.length) { cur += cmd[++i]; has = true; }
    else if (/\s/.test(c) && c !== '\n') endTok();
    else if (c === '\n' || c === ';' || c === '|' || c === '&') endSeg();
    else { cur += c; has = true; }
  }
  endSeg();
  return segs;
}

const tmpRoots = () => {
  const roots = ['/tmp', '/private/tmp', tmpdir()];
  try { roots.push(realpathSync(tmpdir())); } catch {}
  return roots;
};
const under = (root, p) => {
  const r = relative(root, p);
  return r !== '' && !r.startsWith('..') && !isAbsolute(r);
};
const insideCwd = (cwd, p) => p === resolve(cwd) || under(resolve(cwd), p);

function checkRm(args, cwd) {
  const flags = args.filter((a) => a.startsWith('-'));
  const short = flags.filter((f) => !f.startsWith('--')).join('');
  const rec = /[rR]/.test(short) || flags.includes('--recursive');
  const force = short.includes('f') || flags.includes('--force');
  if (!rec || !force) return null;
  for (const t of args.filter((a) => !a.startsWith('-'))) {
    const bad =
      t === '/' || t === '*' || t === '~' || t.startsWith('~/') ||
      t === '$HOME' || t.startsWith('$HOME/') || t.startsWith('${HOME}') ||
      t.split('/').includes('..') ||
      (isAbsolute(t) && !insideCwd(cwd, resolve(cwd, t)) && !tmpRoots().some((r) => under(r, resolve(t))));
    if (bad) return `재귀 강제 삭제(rm -rf)가 위험한 대상(${t})을 가리킵니다`;
  }
  return null;
}

function checkGit(args, branch) {
  // git -C <dir> / -c k=v 같은 전역 옵션을 건너뛴다
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) i += ['-C', '-c'].includes(args[i]) ? 2 : 1;
  const sub = args[i];
  const rest = args.slice(i + 1);
  const flags = rest.filter((a) => a.startsWith('-'));
  const pos = rest.filter((a) => !a.startsWith('-'));
  if (sub === 'push') {
    const short = flags.filter((f) => !f.startsWith('--')).join('');
    if (short.includes('f') || flags.some((f) => f === '--force' || f.startsWith('--force-'))) {
      return '강제 푸시(--force, -f, --force-with-lease)는 막혀 있습니다';
    }
    const refs = pos.slice(1);
    const dsts = refs.length
      ? refs.map((r) => r.replace(/^\+/, '').split(':').pop().replace(/^refs\/heads\//, ''))
      : [branch];
    if (dsts.some((d) => isProtected(d) || (d === 'HEAD' && isProtected(branch)))) {
      return 'main/master 브랜치로 푸시하는 것은 막혀 있습니다';
    }
  }
  if ((sub === 'merge' || sub === 'rebase') && isProtected(branch)
      && !flags.some((f) => ['--abort', '--continue', '--quit'].includes(f))) {
    return `main/master 브랜치에서 git ${sub}는 막혀 있습니다`;
  }
  if (sub === 'reset' && flags.includes('--hard')) return 'git reset --hard는 막혀 있습니다';
  if (sub === 'clean' && (flags.includes('--force') || flags.some((f) => !f.startsWith('--') && f.includes('f')))) {
    return 'git clean -f는 막혀 있습니다';
  }
  return null;
}

// 순수 함수: 막을 이유(한국어) 또는 null. branch는 호출자가 넘긴다
export function check(toolName, toolInput, cwd, branch = null) {
  const inp = toolInput ?? {};
  if (toolName === 'Bash') {
    for (const toks of splitCommand(String(inp.command ?? ''))) {
      // 앞의 VAR=값 과 sudo 는 건너뛴다
      let k = 0;
      while (k < toks.length && (/^\w+=/.test(toks[k]) || toks[k] === 'sudo')) k++;
      const [prog, ...args] = toks.slice(k);
      let why = null;
      if (prog === 'git') why = checkGit(args, branch);
      else if (prog === 'rm') why = checkRm(args, cwd);
      else if (prog === 'gh' && args[0] === 'pr' && args[1] === 'merge') why = 'gh pr merge는 막혀 있습니다';
      if (why) return why;
    }
    return null;
  }
  if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(toolName)) {
    const raw = inp.file_path ?? inp.notebook_path;
    if (!raw) return null;
    const p = resolve(cwd, raw);
    const name = basename(p);
    if ((name === '.env' || name.startsWith('.env.')) && name !== '.env.example') {
      return `비밀 값이 들어 있는 ${name} 파일은 고칠 수 없습니다`;
    }
    if (!insideCwd(cwd, p) && !tmpRoots().some((r) => under(r, p))) {
      return `프로젝트 폴더 밖의 파일(${p})은 고칠 수 없습니다`;
    }
  }
  return null;
}

const deny = (reason) => ({
  hookSpecificOutput: {
    hookEventName: 'PreToolUse',
    permissionDecision: 'deny',
    permissionDecisionReason: `baton 안전 규칙: ${reason}`,
  },
});

async function main() {
  let cwd = process.cwd();
  try {
    let raw = '';
    for await (const c of process.stdin) raw += c;
    const input = JSON.parse(raw);
    cwd = input.cwd || cwd;
    if (!existsSync(join(cwd, 'ROADMAP.md')) && !existsSync(join(cwd, '.harness'))) return;
    let branch = null;
    if (input.tool_name === 'Bash') {
      try {
        branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      } catch {}
    }
    const why = check(input.tool_name, input.tool_input, cwd, branch);
    if (why) console.log(JSON.stringify(deny(why)));
  } catch (e) {
    // 훅 오류로 세션을 막지 않는다
    try {
      if (existsSync(join(cwd, '.harness'))) appendFileSync(join(cwd, '.harness/errors.log'), `${nowKst()} guard: ${e.message}\n`);
    } catch {}
  }
}

if (isMain(import.meta.url)) main();
