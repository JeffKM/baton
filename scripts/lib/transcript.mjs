import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function transcriptFiles(mainPath) {
  if (!mainPath || !existsSync(mainPath)) return [];
  const files = [mainPath];
  const sub = join(mainPath.replace(/\.jsonl$/, ''), 'subagents');
  if (existsSync(sub)) {
    for (const f of readdirSync(sub).sort()) if (f.endsWith('.jsonl')) files.push(join(sub, f));
  }
  return files;
}

export function modelFamily(model = '') {
  const m = /(opus|sonnet|haiku|fable)/.exec(model);
  return m ? m[1] : 'other';
}

export function sumUsage(files, sinceIso) {
  const since = sinceIso ? Date.parse(sinceIso) : -Infinity;
  const seen = new Set();
  const out = { tokens: 0, cacheRead: 0, modelSplit: {} };
  for (const f of files) {
    for (const line of readFileSync(f, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      let r;
      try { r = JSON.parse(line); } catch { continue; }
      const m = r.message;
      if (r.type !== 'assistant' || !m?.usage || !m.id) continue;
      // 같은 응답이 내용 블록마다 한 줄씩 기록되므로 id로 한 번만 센다
      if (seen.has(m.id)) continue;
      if (Date.parse(r.timestamp) < since) continue;
      seen.add(m.id);
      const u = m.usage;
      out.tokens += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0);
      out.cacheRead += u.cache_read_input_tokens || 0;
      const fam = modelFamily(m.model);
      out.modelSplit[fam] = (out.modelSplit[fam] || 0) + 1;
    }
  }
  return out;
}
