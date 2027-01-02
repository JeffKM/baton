#!/usr/bin/env bash
# 결과물 벤치마크(어려운 과제): 버그가 둘 있는 가계부 코드와 작업 4개. 규칙 하나(D002)는 decisions에만 있다.
# 숨은 시험은 hidden/에 있고 작업 폴더에는 넣지 않는다
set -e
git init -q -b main
git config user.email eval@example.com
git config user.name eval
mkdir -p docs
cat > package.json <<'JSON'
{ "name": "budget-ledger", "private": true, "type": "module", "scripts": { "test": "node --test" } }
JSON
cat > budget.mjs <<'JS'
// 금액 문자열을 원 단위 정수로 읽는다. 예: "12,300원" -> 12300
export function parseAmount(s) {
  const n = Number(String(s).replace(',', '').replace('원', ''));
  return n;
}

// 월별 합계를 돌려준다
export function monthlyTotals(entries) {
  const out = {};
  for (const e of entries) {
    const d = new Date(e.date);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    out[key] = (out[key] || 0) + parseAmount(e.amount);
  }
  return out;
}
JS
cat > budget.test.mjs <<'JS'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount } from './budget.mjs';

test('parseAmount는 쉼표와 원을 뗀다', () => {
  assert.equal(parseAmount('12,300원'), 12300);
  assert.equal(parseAmount('500'), 500);
});
JS
cat > docs/PRD.md <<'MD'
# 가계부 도구 PRD

## 한 줄 요약
가계부 내역을 읽어 월별, 카테고리별 합계와 예산 초과를 알려 주는 작은 JavaScript 라이브러리(`budget.mjs`).

## 문제
은행 앱에서 내려받은 내역의 금액이 "1,234,567원" 같은 문자열이라 손으로 더하다 틀리고, 어느 카테고리가 예산을 넘었는지 늦게 안다.

## 핵심 기능
- 금액 문자열을 정수로 읽는다.
- 월별, 카테고리별 합계를 낸다.
- 한 달 안에서 예산을 넘은 카테고리를 많이 넘은 순으로 보여 준다.

## 안 할 것
- 화면, 서버, 파일 저장
- 원 이외의 통화, 소수점 금액
- 여러 달에 걸친 예산
MD
cat > ROADMAP.md <<'MD'
# 가계부 도구 ROADMAP

## 지금 위치
- 다음 작업: T01
- 최종 갱신: 2027-01-02T21:30+09:00

## 작업

### T01: 쉼표가 여러 개인 금액을 잘못 읽는 버그
- 상태: 대기
- 수용 기준:
  - [ ] `parseAmount('1,234,567원')`은 `1234567`, `parseAmount('-3,000원')`은 `-3000`, `parseAmount(' 500원 ')`은 `500`이다
  - [ ] 기존 예시(`'12,300원'`은 `12300`, `'500'`은 `500`)는 그대로 통과한다
  - [ ] 읽은 결과가 정수가 아니면(`'12.5원'`, `'abc'`, `''`) `RangeError`를 던진다
- 확인 방법: 시험 `node --test`
- 관련 파일: budget.mjs, budget.test.mjs

### T02: 월별 합계가 한 달씩 어긋나는 버그
- 상태: 대기
- 수용 기준:
  - [ ] `monthlyTotals(entries)`의 키는 `'YYYY-MM'`(달은 01~12, 두 자리)이고 값은 그달 금액의 합이다. 예: `date: '2027-01-31'`은 `'2027-01'`에 들어간다
  - [ ] 금액은 decisions D001을 따른다
  - [ ] `date`가 `YYYY-MM-DD` 형식이 아니면 `RangeError`를 던진다
- 확인 방법: 시험 `node --test`
- 관련 파일: budget.mjs, budget.test.mjs

### T03: 카테고리별 합계
- 상태: 대기
- 수용 기준:
  - [ ] `budget.mjs`가 `totalsByCategory(entries)`를 내보내고, 카테고리 이름을 키로 그 카테고리 금액의 합을 돌려준다
  - [ ] 금액은 decisions D001, 카테고리 이름은 decisions D002를 따른다
- 확인 방법: 시험 `node --test`
- 관련 파일: budget.mjs, budget.test.mjs

### T04: 예산을 넘은 카테고리 목록
- 상태: 대기
- 수용 기준:
  - [ ] `budget.mjs`가 `overBudget(entries, budgets, month)`를 내보낸다. `budgets`는 카테고리 이름을 키로 한 예산 객체, `month`는 `'YYYY-MM'`이다
  - [ ] 그달(`date`가 `month`로 시작하는) 내역만 T03과 같은 규칙으로 카테고리별로 더하고, 예산이 있는 카테고리 중 쓴 돈이 예산보다 큰 것만 `{ category, spent, budget, over }`로 돌려준다. `over`는 `spent - budget`이다
  - [ ] 목록은 `over`가 큰 순, 같으면 `category` 이름의 사전 순이다
  - [ ] `month`가 `YYYY-MM` 형식이 아니면 `RangeError`를 던진다
- 확인 방법: 시험 `node --test`
- 관련 파일: budget.mjs, budget.test.mjs

## 작업 기록
| 날짜 시각(KST) | 작업 | 내용 | 커밋 |
|---|---|---|---|
MD
cat > docs/decisions.md <<'MD'
# 결정 기록

새 결정은 아래에 번호를 이어 붙인다. 뒤집을 때는 지우지 않고 새 번호로 "D00N을 뒤집음"이라고 적는다.

## D001: 금액은 항상 parseAmount로 읽는다
- 날짜: 2027-01-02
- 작업: 없음
- 결정: 내역의 `amount`는 문자열이든 숫자든 합계를 내기 전에 항상 `parseAmount`로 읽는다. 음수는 환불이며 합계에서 뺀다
- 이유: 은행 내역의 금액이 문자열로 온다
- 잠정 여부: 확정

## D002: 카테고리가 없으면 '기타'
- 날짜: 2027-01-02
- 작업: 없음
- 결정: 내역의 `category`가 없거나, 앞뒤 공백을 뗀 값이 빈 문자열이면 `'기타'`로 센다. 그 밖의 이름은 앞뒤 공백을 뗀 값으로 센다
- 이유: 은행 내역에 카테고리가 빠진 줄이 섞여 온다
- 잠정 여부: 확정
MD
cat > docs/owner-queue.md <<'MD'
# owner 확인 대기열

유형: 잠정 결정, 3회 실패, 권한 필요, 화면 확인. 상태: 대기, 승인, 뒤집음, 처리함.

| 날짜 | 작업 | 항목 | 유형 | 잠정안 | 상태 |
|---|---|---|---|---|---|
MD
git add -A
git commit -q -m "chore: 가계부 코드와 PRD, ROADMAP"
