#!/usr/bin/env bash
# T01 진행 중인 git 저장소
set -e
git init -q -b main
git config user.email eval@example.com
git config user.name eval
cat > ROADMAP.md <<'MD'
# 점심 정하기 ROADMAP

## 지금 위치
- 다음 작업: T01
- 최종 갱신: 2027-01-08T21:00+09:00

## 작업

### T01: 첫 화면 제목 표시
- 상태: 진행
- 수용 기준:
  - [ ] 첫 화면에 "점심 정하기" 제목이 보인다
- 확인 방법: 화면 / 데스크톱, 모바일
- 관련 파일: index.html

### T02: 결과 화면
- 상태: 대기
- 수용 기준:
  - [ ] /result에 메뉴 3개가 보인다
- 확인 방법: 화면 /result
- 관련 파일: result.html

## 작업 기록
| 날짜 시각(KST) | 작업 | 내용 | 커밋 |
|---|---|---|---|
MD
git add ROADMAP.md && git -c commit.gpgsign=false commit -q -m "chore: 시작"
git switch -q -c baton/run-20270108
echo '<h1>점심 정하기</h1>' > index.html
mkdir -p .harness
echo '{"task":"T01","start":"2027-01-08T21:00+09:00"}' > .harness/current.json
