import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const t = (f) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../templates', f), 'utf8');

test('ROADMAP 양식은 스킬이 기대하는 제목과 형식을 가진다', () => {
  const r = t('ROADMAP.md');
  for (const s of ['## 지금 위치', '- 다음 작업: T01', '### T01: ', '- 상태: 대기', '- 수용 기준:', '- 확인 방법:', '- 관련 파일:', '## 작업 기록', '| 날짜 시각(KST) | 작업 | 내용 | 커밋 |'])
    assert.ok(r.includes(s), `없음: ${s}`);
});

test('나머지 양식의 필수 제목', () => {
  assert.match(t('PRD.md'), /## 성공 지표/);
  assert.match(t('PRD.md'), /## 안 할 것/);
  assert.match(t('owner-queue.md'), /\| 날짜 \| 작업 \| 항목 \| 유형 \| 잠정안 \| 상태 \|/);
  assert.match(t('decisions.md'), /## D001/);
});
