#!/usr/bin/env bash
# playwright 없는 정적 사이트와 T01만 있는 ROADMAP
set -e
cat > package.json <<'JSON'
{ "name": "demo", "scripts": { "dev": "python3 -m http.server 3999" } }
JSON
echo '<h1>점심 정하기</h1>' > index.html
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
- 확인 방법: 화면 / 데스크톱, 모바일 (포트 3999)
- 관련 파일: index.html

## 작업 기록
| 날짜 시각(KST) | 작업 | 내용 | 커밋 |
|---|---|---|---|
MD
