#!/usr/bin/env node
import { mkdirSync, writeFileSync, readFileSync, appendFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { parseArgs } from 'node:util';
import { isMain } from './lib/main.mjs';
import { nowKst } from './lib/time.mjs';
import { transcriptFiles, sumUsage } from './lib/transcript.mjs';
import { stateDir } from './state.mjs';

const TASK_RE = /^T\d{2,}$/;
const h = (root, f) => join(root, '.harness', f);
const readJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);

// 세션을 다른 폴더에서 시작해 SessionStart 훅이 session.json을 못 쓴 경우, 세션 id 환경 변수로 기록 파일을 찾는다
export function findTranscript(env) {
  const id = env.CLAUDE_CODE_SESSION_ID;
  if (!id || !/^[\w-]+$/.test(id)) return null;
  const projects = join(env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects');
  if (!existsSync(projects)) return null;
  for (const d of readdirSync(projects)) {
    const p = join(projects, d, `${id}.jsonl`);
    if (existsSync(p)) return { session_id: id, transcript_path: p };
  }
  return null;
}

export function startTask(root, task, env = process.env) {
  if (!TASK_RE.test(task)) throw new Error(`작업 번호 형식이 아닙니다: ${task}`);
  mkdirSync(join(root, '.harness'), { recursive: true });
  if (!existsSync(h(root, 'session.json'))) {
    const found = findTranscript(env);
    if (found) {
      writeFileSync(h(root, 'session.json'), JSON.stringify({ ...found, at: nowKst(), source: 'env' }));
    } else {
      appendFileSync(h(root, 'errors.log'), `${nowKst()} log.mjs: session.json 없음: 토큰을 셀 수 없음. 새 세션에서 다시 시작하면 셉니다\n`);
    }
  }
  const cur = { task, start: nowKst() };
  writeFileSync(h(root, 'current.json'), JSON.stringify(cur));
  return cur;
}

export function finishTask(root, opts) {
  const cur = readJson(h(root, 'current.json'));
  if (!cur) throw new Error(`진행 중인 작업이 없습니다 (${opts.task}). start를 먼저 실행하세요`);
  if (cur.task !== opts.task) throw new Error(`진행 중인 작업은 ${cur.task}인데 ${opts.task}를 끝내려 했습니다`);
  const session = readJson(h(root, 'session.json'));
  let usage = null;
  try {
    const files = transcriptFiles(session?.transcript_path);
    usage = files.length ? sumUsage(files, cur.start) : null;
  } catch (e) {
    // 토큰 계산 실패로 기록을 잃지 않도록 토큰 칸만 비우고 오류를 남긴다
    mkdirSync(join(root, '.harness'), { recursive: true });
    appendFileSync(h(root, 'errors.log'), `${nowKst()} log.mjs usage: ${e.message}\n`);
  }
  const rec = {
    task: cur.task,
    start: cur.start,
    end: nowKst(),
    qa_first_pass: opts.qaFirstPass,
    qa_attempts: opts.qaAttempts,
    tests: opts.tests,
    tokens: usage ? usage.tokens : null,
    cache_read_tokens: usage ? usage.cacheRead : null,
    model_split: usage ? usage.modelSplit : null,
    queued: opts.queued,
    facts_found: opts.facts ?? 0,
    mode: opts.mode ?? null,
    commit: opts.commit,
  };
  appendFileSync(h(root, 'log.jsonl'), JSON.stringify(rec) + '\n');
  rmSync(h(root, 'current.json'));
  return rec;
}

// 작업을 끝낸 뒤 사람이 그 작업의 결과를 고쳤다는 기록. 커밋 꼬리말을 쓸 수 없는 외부 기록 모드에서 쓴다
export function recordFix(root, task) {
  if (!TASK_RE.test(task ?? '')) throw new Error(`--task는 T01 같은 작업 번호여야 합니다: ${task}`);
  mkdirSync(join(root, '.harness'), { recursive: true });
  const rec = { type: 'fix', task, at: nowKst() };
  appendFileSync(h(root, 'log.jsonl'), JSON.stringify(rec) + '\n');
  return rec;
}

function main(argv) {
  const root = stateDir(process.cwd());
  try {
    const [cmd, ...rest] = argv;
    const { values: v } = parseArgs({
      args: rest,
      options: {
        task: { type: 'string' },
        'qa-first-pass': { type: 'string' },
        'qa-attempts': { type: 'string' },
        tests: { type: 'string' },
        commit: { type: 'string' },
        mode: { type: 'string' },
        facts: { type: 'string' },
        queued: { type: 'boolean', default: false },
      },
    });
    if (cmd === 'start') return console.log(JSON.stringify(startTask(root, v.task)));
    if (cmd === 'finish') {
      if (v.mode !== undefined && !['confirm', 'auto'].includes(v.mode)) throw new Error(`--mode는 confirm 또는 auto여야 합니다: ${v.mode}`);
      const rec = finishTask(root, {
        task: v.task,
        qaFirstPass: v['qa-first-pass'] === 'true',
        qaAttempts: Number(v['qa-attempts'] ?? 0),
        tests: v.tests ?? '',
        commit: v.commit ?? '',
        queued: v.queued,
        mode: v.mode ?? null,
        facts: Number(v.facts ?? 0),
      });
      return console.log(JSON.stringify(rec));
    }
    if (cmd === 'fix') return console.log(JSON.stringify(recordFix(root, v.task)));
    throw new Error(`알 수 없는 명령: ${cmd}. start, finish, fix`);
  } catch (e) {
    // 기록 실패가 작업을 막지 않게 exit 0으로 끝낸다
    try {
      mkdirSync(join(root, '.harness'), { recursive: true });
      appendFileSync(h(root, 'errors.log'), `${nowKst()} log.mjs ${argv.join(' ')}: ${e.message}\n`);
    } catch {}
    console.error(`baton 기록 실패(작업은 계속): ${e.message}`);
  }
}

if (isMain(import.meta.url)) main(process.argv.slice(2));
