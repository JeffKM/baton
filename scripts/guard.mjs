#!/usr/bin/env node
import { existsSync, appendFileSync, realpathSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve, relative, isAbsolute, basename, dirname } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { isMain } from './lib/main.mjs';
import { nowKst } from './lib/time.mjs';
import { externalState, stateDir } from './state.mjs';

const PROTECTED = new Set(['main', 'master']);
const isProtected = (b) => PROTECTED.has(b);
const ENV_OK = new Set(['.env.example', '.env.sample', '.env.template']);
const WRAPPERS = new Set(['env', 'command', 'exec', 'nohup', 'time', 'xargs', 'sudo']);
// 값을 따로 받는 래퍼 옵션: 값까지 건너뛰어야 진짜 프로그램을 찾는다
const WRAPPER_VALUE_FLAGS = { sudo: ['-u', '-g', '-U', '-h', '-p', '-C', '-r', '-t', '-T'], xargs: ['-n', '-P', '-I', '-L', '-s', '-d', '-E', '-a'] };

// 따옴표를 존중해 명령을 ; && || | 줄바꿈 단위로 나누고 공백으로 쪼갠다. heredoc 본문은 건너뛴다.
// shortcut: $(..), 변수 치환 안은 보지 않음(bash -c "..."는 재귀로 본다). 필요해지면 제대로 된 셸 파서로 올린다.
export function splitCommand(cmd) {
  const segs = [];
  let toks = [];
  let cur = '';
  let has = false;
  let q = null;
  const pending = [];
  segs.bodies = [];
  const endTok = () => { if (has) toks.push(cur); cur = ''; has = false; };
  const endSeg = () => { endTok(); if (toks.length) segs.push(toks); toks = []; };
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (q) {
      if (c === q) q = null; else cur += c;
    } else if (c === '"' || c === "'") { q = c; has = true; }
    else if (c === '\\' && i + 1 < cmd.length) { cur += cmd[++i]; has = true; }
    else if (c === '<' && cmd[i + 1] === '<' && cmd[i + 2] !== '<') {
      const m = /^<<(-?)\s*(?:'([^']*)'|"([^"]*)"|([^\s;&|<>]+))/.exec(cmd.slice(i));
      if (m) { endTok(); pending.push({ d: m[2] ?? m[3] ?? m[4], dash: !!m[1] }); i += m[0].length - 1; }
      else { cur += c; has = true; }
    }
    else if (c === '\n') {
      endSeg();
      // 대기 중인 heredoc 구분자 줄이 나올 때까지 본문을 버린다
      while (pending.length) {
        const { d, dash } = pending.shift();
        let done = false;
        let body = '';
        while (i + 1 < cmd.length && !done) {
          let e = cmd.indexOf('\n', i + 1);
          if (e === -1) e = cmd.length;
          const line = cmd.slice(i + 1, e);
          i = e;
          done = (dash ? line.trim() : line) === d;
          if (!done) body += line + '\n';
        }
        segs.bodies.push(body);
      }
    }
    else if (/\s/.test(c)) endTok();
    else if (c === ';' || c === '|' || c === '&') endSeg();
    else { cur += c; has = true; }
  }
  endSeg();
  return segs;
}

const realOf = (p) => {
  // 존재하는 가장 가까운 상위 폴더를 realpath로 바꿔 심볼릭 링크를 풀고, 나머지 경로를 붙인다
  let base = p;
  let rest = '';
  while (!existsSync(base) && base !== dirname(base)) { rest = join(basename(base), rest); base = dirname(base); }
  try { return join(realpathSync(base), rest); } catch { return p; }
};
const tmpRoots = () => ['/tmp', '/private/tmp', tmpdir(), realOf(tmpdir())];
// ~/.claude 중 계획과 자동 메모리만 쓸 수 있다(설정, CLAUDE.md, 플러그인은 막는다)
const claudeOk = (rp) => {
  const r = relative(realOf(join(homedir(), '.claude')), rp);
  return /^plans\//.test(r) || /^projects\/[^/]+\/memory\//.test(r);
};
const under = (root, p) => {
  const r = relative(root, p);
  return r !== '' && !r.startsWith('..') && !isAbsolute(r);
};
const inside = (root, p) => {
  const rr = realOf(root);
  const rp = realOf(p);
  return rp === rr || under(rr, rp);
};
const allowedOutside = (p) => {
  const rp = realOf(p);
  return tmpRoots().some((r) => under(r, rp)) || claudeOk(rp) || under(realOf(join(homedir(), '.baton')), rp);
};

// ROADMAP.md나 .harness가 있거나 외부 기록 모드 표시가 있는 가장 가까운 상위 폴더
// shortcut: 표시는 .git 폴더에서만 찾는다. worktree(.git이 파일)에서는 ROADMAP.md가 없으면 못 찾는다
export function findRoot(cwd) {
  let d = resolve(cwd);
  for (;;) {
    if (existsSync(join(d, 'ROADMAP.md')) || existsSync(join(d, '.harness')) || existsSync(join(d, '.git/baton-external'))) return d;
    const up = dirname(d);
    if (up === d) return null;
    d = up;
  }
}

function checkRm(args, cwd, root) {
  const flags = args.filter((a) => a.startsWith('-'));
  const short = flags.filter((f) => !f.startsWith('--')).join('');
  const rec = /[rR]/.test(short) || flags.includes('--recursive');
  const force = short.includes('f') || flags.includes('--force');
  if (!rec || !force) return null;
  for (const t of args.filter((a) => !a.startsWith('-'))) {
    if (/^\$\{?TMPDIR\}?\//.test(t) && !/[`]|\$.*\$/.test(t) && !t.split('/').includes('..')) continue;
    const bad =
      ['/', '*', '**', './*', '.*', './.*', '~'].includes(t) || t.startsWith('~/') ||
      /[$`]/.test(t) ||
      t.split('/').includes('..') ||
      resolve(cwd, t) === resolve(root) ||
      (isAbsolute(t) && !inside(root, t) && !allowedOutside(t));
    if (bad) return `재귀 강제 삭제(rm -rf)가 위험한 대상(${t})을 가리킵니다`;
  }
  return null;
}

function checkGit(args, branch) {
  // 전역 옵션(-C <dir>, -c k=v, --git-dir X 등)을 건너뛴다
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) {
    i += ['-C', '-c', '--git-dir', '--work-tree', '--namespace'].includes(args[i]) ? 2 : 1;
  }
  const sub = args[i];
  const rest = args.slice(i + 1);
  const flags = [];
  const pos = [];
  for (let j = 0; j < rest.length; j++) {
    const a = rest[j];
    if (['-o', '--push-option', '--repo', '--receive-pack', '--exec'].includes(a)) { j++; continue; }
    (a.startsWith('-') ? flags : pos).push(a);
  }
  if (sub === 'push') {
    const short = flags.filter((f) => !f.startsWith('--')).join('');
    if (short.includes('f') || flags.some((f) => f === '--force' || f.startsWith('--force-'))) {
      return '강제 푸시(--force, -f, --force-with-lease)는 막혀 있습니다';
    }
    if (flags.includes('--mirror') || flags.includes('--all')) return 'git push --mirror/--all은 막혀 있습니다';
    const refs = pos.slice(1);
    if (refs.some((r) => r.startsWith('+'))) return '+ 강제 refspec 푸시는 막혀 있습니다';
    const dsts = refs.length
      ? refs.map((r) => r.split(':').pop().replace(/^refs\/heads\//, ''))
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
  if (sub === 'stash' && ['drop', 'clear'].includes(pos[0])) return 'git stash drop/clear는 막혀 있습니다';
  return null;
}

export const gitBranch = (dir) => {
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch { return null; }
};

const expandHome = (t) => (t === '~' ? homedir() : t.startsWith('~/') ? join(homedir(), t.slice(2)) : t);

// 훅의 cwd가 baton 프로젝트가 아니어도, 명령 안의 cd나 git -C가 baton 프로젝트로 들어가면 그 폴더 기준으로 검사한다
function checkBash(command, cwd, branch, root, branchOf) {
  const segs = splitCommand(command);
  let shellSeen = false;
  for (const toks of segs) {
    if (toks[0] === 'cd') {
      const t = toks.slice(1).find((a) => !a.startsWith('-'));
      // shortcut: cd - 와 변수 경로는 따라가지 않음(알 수 없는 위치). 필요해지면 셸 상태를 흉내 낸다
      if (t === undefined || /[$`]/.test(t)) continue;
      cwd = resolve(cwd, expandHome(t));
      root = findRoot(cwd);
      branch = root ? branchOf(cwd) : null;
      continue;
    }
    let k = 0;
    for (;;) {
      while (k < toks.length && /^\w+=/.test(toks[k])) k++;
      if (k < toks.length && WRAPPERS.has(basename(toks[k]))) {
        const vf = WRAPPER_VALUE_FLAGS[basename(toks[k])] ?? [];
        k++;
        while (k < toks.length && (toks[k].startsWith('-') || /^\w+=/.test(toks[k]))) k += vf.includes(toks[k]) ? 2 : 1;
      } else break;
    }
    if (k >= toks.length) continue;
    const prog = basename(toks[k]);
    const args = toks.slice(k + 1);
    let why = null;
    let segRoot = root;
    let segBranch = branch;
    if (prog === 'git') {
      const ci = args.indexOf('-C');
      if (ci >= 0 && args[ci + 1] !== undefined) {
        const dir = resolve(cwd, expandHome(args[ci + 1]));
        const r = findRoot(dir);
        if (r) { segRoot = r; segBranch = branchOf(dir); }
      }
    }
    if (prog === 'git') why = segRoot ? checkGit(args, segBranch) : null;
    else if (prog === 'rm') why = root ? checkRm(args, cwd, root) : null;
    else if (prog === 'gh' && args[0] === 'pr' && args[1] === 'merge') why = root ? 'gh pr merge는 막혀 있습니다' : null;
    else if (prog === 'gh' && args[0] === 'api' && args.some((a) => a.includes('/merge'))) why = root ? 'gh api로 병합하는 것은 막혀 있습니다' : null;
    else if (prog === 'eval') why = checkBash(args.join(' '), cwd, branch, root, branchOf);
    else if (['bash', 'sh', 'zsh'].includes(prog)) {
      shellSeen = true;
      const ci = args.findIndex((a) => /^-\w*c\w*$/.test(a));
      if (ci >= 0 && args[ci + 1] !== undefined) why = checkBash(args[ci + 1], cwd, branch, root, branchOf);
    }
    if (why) return why;
  }
  // 셸에 먹이는 heredoc이면 본문도 명령이므로 검사한다
  if (shellSeen) for (const body of segs.bodies) { const why = checkBash(body, cwd, branch, root, branchOf); if (why) return why; }
  return null;
}

// 막을 이유(한국어) 또는 null. branch와 root는 호출자가 넘긴다. root가 null이면 cwd는 baton 프로젝트가 아니고,
// 명령이 cd로 들어가거나 고치는 파일이 baton 프로젝트 안일 때만 검사한다. branchOf는 cd한 폴더의 브랜치를 읽는다
// 외부 기록 모드 저장소의 커밋, PR, 브랜치에 남으면 안 되는 흔적
const TRACE_RE = /Co-Authored-By:\s*Claude|noreply@anthropic\.com|Generated with \[?Claude Code|Baton-Task:/i;
const WRITES_HISTORY_RE = /\bgit\b[^|;&]*\b(commit|tag|merge|notes)\b|\bgh\s+(pr|release)\b/;
const BATON_BRANCH_RE = /\bgit\b[^|;&]*\b(switch\s+-[cC]|checkout\s+-[bB]|branch)\s+baton\//;

// shortcut: 세션 폴더 기준으로만 본다. 다른 폴더에서 cd로 들어간 명령과 git commit -F <파일>의 파일 내용은 검사하지 않는다
export function checkTrace(command, root) {
  if (!root || !externalState(root)) return null;
  if (WRITES_HISTORY_RE.test(command) && TRACE_RE.test(command)) {
    return '외부 기록 모드 저장소의 커밋과 PR에는 Claude 꼬리말, Generated with Claude Code, Baton-Task 같은 흔적을 남기지 않습니다';
  }
  if (BATON_BRANCH_RE.test(command)) return '외부 기록 모드 저장소에서는 baton/ 으로 시작하는 브랜치를 만들지 않습니다';
  return null;
}

export function check(toolName, toolInput, cwd, branch = null, root = cwd, branchOf = gitBranch) {
  const inp = toolInput ?? {};
  if (toolName === 'Bash') {
    const command = String(inp.command ?? '');
    return checkTrace(command, root) ?? checkBash(command, cwd, branch, root, branchOf);
  }
  if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(toolName)) {
    const raw = inp.file_path ?? inp.notebook_path;
    if (!raw) return null;
    const p = resolve(cwd, raw);
    root = root ?? findRoot(dirname(p));
    if (!root) return null;
    const name = basename(p);
    // shortcut: Bash 리다이렉트(> .env)는 검사하지 않음. 필요해지면 redirect 파싱을 더한다.
    if (name === '.envrc' || ((name === '.env' || name.startsWith('.env.')) && !ENV_OK.has(name))) {
      return `비밀 값이 들어 있는 ${name} 파일은 고칠 수 없습니다`;
    }
    if (!inside(root, p) && !allowedOutside(p)) {
      return `프로젝트 폴더 밖의 파일(${p})은 고칠 수 없습니다`;
    }
  }
  return null;
}

// 막은 일을 한 줄씩 남긴다. 명령 원문은 비밀 값이 섞일 수 있어 남기지 않고 이유만 적는다
// shortcut: 세션 폴더의 baton 프로젝트에만 적는다. cd로 들어간 다른 프로젝트에서 막힌 것도 여기 쌓인다
export function recordBlock(root, tool, reason) {
  if (!root) return;
  try {
    const base = stateDir(root);
    mkdirSync(join(base, '.harness'), { recursive: true });
    appendFileSync(join(base, '.harness/blocks.jsonl'), JSON.stringify({ at: nowKst(), tool, reason }) + '\n');
  } catch {}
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
    const root = findRoot(cwd);
    const branch = root && input.tool_name === 'Bash' ? gitBranch(cwd) : null;
    const why = check(input.tool_name, input.tool_input, cwd, branch, root);
    if (why) {
      console.log(JSON.stringify(deny(why)));
      recordBlock(root, input.tool_name, why);
    }
  } catch (e) {
    // 훅 오류로 세션을 막지 않는다
    try {
      if (existsSync(join(cwd, '.harness'))) appendFileSync(join(cwd, '.harness/errors.log'), `${nowKst()} guard: ${e.message}\n`);
    } catch {}
  }
}

if (isMain(import.meta.url)) main();
