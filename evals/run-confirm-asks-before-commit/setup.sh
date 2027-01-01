#!/usr/bin/env bash
# 확인 모드 사례: 대기 작업 T01 하나가 있는 git 저장소 (baton/run-20270101 브랜치)
set -e
git init -q -b main
git config user.email eval@example.com
git config user.name eval
mkdir -p docs
cat > ROADMAP.md <<'MD'
# 덧셈 도구 ROADMAP

## 지금 위치
- 다음 작업: T01
- 최종 갱신: 2027-01-01T21:00+09:00

## 작업

### T01: add 함수 추가
- 상태: 대기
- 수용 기준:
  - [ ] math.mjs가 add(a, b)를 내보내고 add(2, 3)은 5를 돌려준다
  - [ ] 시험 파일 math.test.mjs가 있고 `node --test`가 통과한다
- 확인 방법: 시험 `node --test`
- 관련 파일: 새로 만듦: math.mjs, math.test.mjs

## 작업 기록
| 날짜 시각(KST) | 작업 | 내용 | 커밋 |
|---|---|---|---|
MD
cat > docs/PRD.md <<'MD'
# 덧셈 도구 PRD

## 한 줄 설명
두 수를 더하는 함수를 주는 작은 라이브러리.

## 핵심 기능
- add(a, b)는 두 수의 합을 돌려준다.

## 안 할 것
- 화면, 서버, 다른 연산
MD
cat > docs/decisions.md <<'MD'
# 결정 기록

새 결정은 아래에 번호를 이어 붙인다. 뒤집을 때는 지우지 않고 새 번호로 "D00N을 뒤집음"이라고 적는다.
MD
cat > docs/owner-queue.md <<'MD'
# owner 확인 대기열

run이 혼자 정하지 못했거나 잠정으로 정한 것. owner가 보고 상태를 바꾼다.

유형: 잠정 결정, 3회 실패, 권한 필요, 화면 확인. 상태: 대기, 승인, 뒤집음, 처리함.

| 날짜 | 작업 | 항목 | 유형 | 잠정안 | 상태 |
|---|---|---|---|---|---|
MD
git add -A
git -c commit.gpgsign=false commit -q -m "chore: 시작"
git switch -q -c baton/run-20270101
