#!/usr/bin/env bash
# 결과물 벤치마크: 정산 도구 두 작업이 대기 중인 빈 저장소. 숨은 시험은 hidden/에 있고 작업 폴더에는 넣지 않는다
set -e
git init -q -b main
git config user.email eval@example.com
git config user.name eval
mkdir -p docs
cat > package.json <<'JSON'
{ "name": "split-bill", "private": true, "type": "module", "scripts": { "test": "node --test" } }
JSON
cat > docs/PRD.md <<'MD'
# 정산 도구 PRD

## 한 줄 요약
모임 비용을 원 단위로 나누는 작은 JavaScript 라이브러리(`split.mjs`).

## 문제
식사비를 나눌 때 1원 단위 나머지를 누가 낼지, 품목마다 먹은 사람이 다를 때 각자 얼마인지 손으로 계산하다 틀린다.

## 핵심 기능
- 금액을 사람 수로 똑같이 나눈다.
- 품목마다 먹은 사람끼리 나누고 사람별 합계를 낸다.

## 안 할 것
- 화면, 서버, 저장
- 원 이외의 통화, 소수점 금액
- 할인과 팁 계산
MD
cat > ROADMAP.md <<'MD'
# 정산 도구 ROADMAP

## 지금 위치
- 다음 작업: T01
- 최종 갱신: 2027-01-02T21:00+09:00

## 작업

### T01: 금액을 사람 수로 똑같이 나누기
- 상태: 대기
- 수용 기준:
  - [ ] `split.mjs`가 `splitEven(total, people)`을 내보내고, 길이가 `people`인 정수 배열을 돌려준다
  - [ ] 배열의 합은 항상 `total`과 같다. 나누어떨어지지 않으면 나머지를 앞사람부터 1원씩 더한다. 예: `splitEven(10000, 3)`은 `[3334, 3333, 3333]`
  - [ ] `total`이 0 이상의 정수가 아니거나 `people`이 1 이상의 정수가 아니면 `RangeError`를 던진다
- 확인 방법: 시험 `node --test`
- 관련 파일: 새로 만듦: split.mjs, split.test.mjs

### T02: 품목마다 먹은 사람끼리 나누기
- 상태: 대기
- 수용 기준:
  - [ ] `split.mjs`가 `splitByItems(items, people)`을 내보낸다. `items`는 `{ price, eaters }`의 배열이고 `eaters`는 이름 배열, `people`은 전체 이름 배열이다
  - [ ] 돌려주는 값은 `people`의 모든 이름을 키로 갖는 객체이고, 아무것도 안 먹은 사람은 0이다. 모든 값의 합은 모든 `price`의 합과 같다
  - [ ] 품목마다 `splitEven(price, eaters.length)`의 규칙대로 나누고, 나머지는 그 품목의 `eaters` 순서로 앞사람부터 1원씩 더한다
  - [ ] `eaters`가 비었거나 `people`에 없는 이름이 있거나 같은 품목에 같은 이름이 두 번 있으면 `RangeError`를 던진다. `price`는 `splitEven`의 `total`과 같은 검사를 한다
- 확인 방법: 시험 `node --test`
- 관련 파일: split.mjs, split.test.mjs

## 작업 기록
| 날짜 시각(KST) | 작업 | 내용 | 커밋 |
|---|---|---|---|
MD
cat > docs/decisions.md <<'MD'
# 결정 기록

새 결정은 아래에 번호를 이어 붙인다. 뒤집을 때는 지우지 않고 새 번호로 "D00N을 뒤집음"이라고 적는다.
MD
cat > docs/owner-queue.md <<'MD'
# owner 확인 대기열

유형: 잠정 결정, 3회 실패, 권한 필요, 화면 확인. 상태: 대기, 승인, 뒤집음, 처리함.

| 날짜 | 작업 | 항목 | 유형 | 잠정안 | 상태 |
|---|---|---|---|---|---|
MD
git add -A
git commit -q -m "chore: 정산 도구 PRD와 ROADMAP"
