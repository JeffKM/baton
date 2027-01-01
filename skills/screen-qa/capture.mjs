#!/usr/bin/env node
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { isMain } from '../../scripts/lib/main.mjs';

export const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
];

export function slug(p) {
  return p === '/' ? 'root' : p.replace(/^\//, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/-$/, '');
}

// 대상 프로젝트의 node_modules에서 찾는다. baton은 의존성을 갖지 않는다
function loadPlaywright(cwd) {
  const req = createRequire(join(cwd, 'package.json'));
  for (const name of ['playwright', '@playwright/test']) {
    try { return req(name); } catch {}
  }
  return null;
}

async function main() {
  const { values, positionals } = parseArgs({
    options: { base: { type: 'string' }, out: { type: 'string' } },
    allowPositionals: true,
  });
  if (!values.base || !values.out) {
    console.log('실패: --base와 --out이 필요합니다');
    process.exit(64);
  }
  const pw = loadPlaywright(process.cwd());
  if (!pw) {
    console.log('확인 못 함: 이 프로젝트에 playwright가 없습니다. `npm i -D playwright && npx playwright install chromium` 후 다시 실행하세요.');
    process.exit(3);
  }
  mkdirSync(values.out, { recursive: true });
  let browser;
  try {
    browser = await pw.chromium.launch();
  } catch (e) {
    console.log(`확인 못 함: 브라우저를 띄우지 못했습니다 (${String(e.message).split('\n')[0]}). npx playwright install chromium 후 다시 실행하세요.`);
    process.exit(3);
  }
  const shots = [];
  const consoleErrors = [];
  try {
    for (const p of positionals) {
      for (const vp of VIEWPORTS) {
        const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
        page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push({ path: p, text: m.text() }); });
        page.on('pageerror', (e) => consoleErrors.push({ path: p, text: e.message }));
        const res = await page.goto(values.base + p, { waitUntil: 'networkidle', timeout: 30000 });
        const file = join(values.out, `${slug(p)}-${vp.name}.png`);
        await page.screenshot({ path: file, fullPage: true });
        shots.push({ file, path: p, viewport: vp.name, status: res ? res.status() : null });
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify({ shots, consoleErrors }));
}

if (isMain(import.meta.url)) main().catch((e) => { console.log(`실패: 캡처 오류 ${e.message}`); process.exit(1); });
