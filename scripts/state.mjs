#!/usr/bin/env node
// 외부 기록 모드: baton 문서(PRD, ROADMAP, decisions, owner-queue, qa)와 .harness를 저장소 밖 폴더에 둔다.
// 저장소에는 git이 추적하지 않는 표시 파일(.git/baton-external, 내용은 상태 폴더 경로) 하나만 남는다.
// 사용: node state.mjs where   |   node state.mjs init [이름]
import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, basename, isAbsolute } from 'node:path';
import { homedir } from 'node:os';
import { isMain } from './lib/main.mjs';

// 가장 가까운 상위의 .git 폴더. worktree의 .git 파일은 commondir을 따라 본 저장소의 .git을 쓴다
export function findGit(cwd) {
  let d = resolve(cwd);
  for (;;) {
    const g = join(d, '.git');
    if (existsSync(g)) {
      if (statSync(g).isDirectory()) return { top: d, gitDir: g };
      const m = /^gitdir:\s*(.+)$/m.exec(readFileSync(g, 'utf8'));
      if (m) {
        const wt = resolve(d, m[1].trim());
        const cd = join(wt, 'commondir');
        return { top: d, gitDir: existsSync(cd) ? resolve(wt, readFileSync(cd, 'utf8').trim()) : wt };
      }
    }
    const up = dirname(d);
    if (up === d) return null;
    d = up;
  }
}

export function externalState(cwd) {
  const g = findGit(cwd);
  if (!g) return null;
  const marker = join(g.gitDir, 'baton-external');
  if (!existsSync(marker)) return null;
  const state = readFileSync(marker, 'utf8').trim();
  return state && isAbsolute(state) ? { repo: g.top, state } : null;
}

// baton 문서와 기록을 둘 폴더. 외부 기록 모드가 아니면 지금 폴더 그대로
export const stateDir = (cwd) => externalState(cwd)?.state ?? cwd;

export function init(cwd, name, home = homedir()) {
  const g = findGit(cwd);
  if (!g) throw new Error('git 저장소 안에서 실행하세요');
  const cur = externalState(cwd);
  if (cur) return cur;
  const base = join(home, '.baton/projects');
  let n = name || basename(g.top);
  let i = 1;
  // 같은 이름의 다른 저장소 폴더가 있으면 번호를 붙인다
  while (existsSync(join(base, n, 'repo')) && readFileSync(join(base, n, 'repo'), 'utf8').trim() !== g.top) n = `${name || basename(g.top)}-${++i}`;
  const state = join(base, n);
  mkdirSync(join(state, 'docs'), { recursive: true });
  mkdirSync(join(state, '.harness'), { recursive: true });
  writeFileSync(join(state, 'repo'), g.top + '\n');
  writeFileSync(join(g.gitDir, 'baton-external'), state + '\n');
  return { repo: g.top, state };
}

function main([cmd, name]) {
  const cwd = process.cwd();
  try {
    if (cmd === 'init') return console.log(JSON.stringify(init(cwd, name)));
    if (cmd === 'where') {
      const ext = externalState(cwd);
      return console.log(JSON.stringify(ext ? { mode: 'external', ...ext } : { mode: 'repo', state: cwd }));
    }
    throw new Error(`알 수 없는 명령: ${cmd}. where 또는 init`);
  } catch (e) {
    console.error(`baton state: ${e.message}`);
    process.exit(1);
  }
}

if (isMain(import.meta.url)) main(process.argv.slice(2));
