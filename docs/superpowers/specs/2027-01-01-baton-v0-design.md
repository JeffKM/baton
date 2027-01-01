# baton v0 설계

- 작성일: 2027-01-01
- 상태: 설계 확정, 구현 전
- 한 줄 요약: 내가 실제로 반복하는 개발 흐름(계획, 자율 진행, 화면 QA, 커밋과 기록, 공통 규칙)을 Claude Code 플러그인 하나로 묶고, 작업마다 숫자를 남겨 효과를 증명한다.

## 1. 왜 만드나

### 1.1 배경

- 2027 채용 흐름은 AI 에이전트로 빠르게 만들고, 지표로 고치고, 실제 서비스를 운영해 본 사람을 찾는다. 근거는 큰돌의터전 영상 2편과 생각등대 11~12월 게시물이다. 정리는 `~/.hermes/profiles/llm-wiki/reports/career/방향성-2027-01-01.html`에 있다.
- 생각등대는 "하네스를 써 본 정도는 경쟁력이 없고, 직접 구축한 자동화가 경쟁력"이라고 했다. 그래서 남의 스킬을 모은 저장소가 아니라, 내 반복 작업을 담고 숫자로 효과를 보여 주는 하네스를 만든다.

### 1.2 근거: 요청 기록 분석 (`~/.claude/history.jsonl` 10,113건)

| 반복하는 일 | 근거 |
|---|---|
| 커밋, PR, 머지, 워크트리 정리 | `/git:commit` 213번, `/git-workflow` 90번, 짧은 커밋 요청 약 150번, 관련 긴 요청 556건 |
| 화면 확인(QA) | 관련 긴 요청 403건, "브라우저에서 테스트 진행해줘" 17번, 스크린샷 붙여넣기 다수 |
| 장시간 자율 진행 | "진행해줘", "이어서 진행해줘" 약 170번, 나라카밸리 자율 진행 프롬프트를 직접 작성 |
| PRD, 로드맵, 작업 분해 | 기획 요청 150건, `/grill-me`와 `/grill-with-docs` 71번 |
| 로드맵과 작업 기록 갱신 | `/docs:update-roadmap` 78번, 피드백 메모 "커밋할 때마다 ROADMAP 작업 기록 갱신" |

### 1.3 지금 방식의 문제

- 같은 `.claude` 묶음(git 명령 4개, update-roadmap, prd-generator, prd-to-roadmap, development-planner, code-reviewer)을 naraka-valley, pitch-ac, tiny-viral-games에 손으로 복사했다. 복사본은 이미 서로 달라졌다(`update-roadmap.md` 내용이 다름).
- 자율 진행 프롬프트(`~/workspace/naraka-valley/docs/prompts/fable5-autonomous-completion-prompt.md`)는 잘 설계돼 있다. 하지만 게임 하나에 묶여 있고, 손으로 붙여넣어야 한다.
- 효과를 숫자로 남기지 않는다.

## 2. 범위

### 2.1 v0에 넣는 것

1. 계획: `prd`, `slice`
2. 자율 진행: `autopilot`
3. 화면 QA: `screen-qa`
4. 커밋과 기록: `ship-task`
5. 공통 규칙: 규칙 문서와 훅

### 2.2 v0에서 빼는 것

- 무인 러너(라벨 붙은 GitHub 이슈를 맥에서 밤새 `claude -p`로 처리): v1로 미룬다. `autopilot`은 그 러너 안에서 그대로 쓸 수 있게 만든다.
- 디자인 판단: 피드백 메모에 "비주얼 판단은 owner가 직접"이 있다.
- 영상, 릴스, 이력서, 지원서: 개발 흐름과 다른 일이다.
- 남이 만든 스킬 재배포.

## 3. 형태와 설치

- Claude Code 플러그인 한 개와 마켓플레이스 정보를 공개 GitHub 저장소 `JeffKM/baton`에 둔다. GitHub에 올리는 시점은 따로 정한다.
- 설치는 프로젝트에서 `/plugin marketplace add JeffKM/baton`을 실행한 뒤 `/plugin install baton`을 실행한다.
- 고치면 모든 프로젝트가 같은 판을 받는다. 복사본끼리 어긋나는 문제가 없어진다.

## 4. 흐름과 파일 약속

스킬끼리 직접 부르지 않는다. 정해진 파일을 읽고 써서 일을 넘긴다. 어느 단계에서 끊겨도 파일만 보면 이어 갈 수 있다.

```
prd        -> docs/PRD.md
slice      -> ROADMAP.md (작업 T01, T02 … 각각 수용 기준과 확인 방법)
autopilot  -> 반복: 작업 고르기 -> 구현 위임 -> 시험 -> screen-qa -> ship-task -> 기록
              막히면 docs/owner-queue.md, 스스로 정한 것은 docs/decisions.md
```

### 4.1 스킬별 동작

| 스킬 | 읽는 것 | 하는 일 | 쓰는 것 |
|---|---|---|---|
| `prd` | 사용자 설명 | 문제, 대상 사용자, 핵심 화면, 성공 지표, 안 할 것을 한 장에 담는다. 빈칸은 한 번에 하나씩 질문해 채운다 | `docs/PRD.md` |
| `slice` | `docs/PRD.md` | 화면에서 확인되는 세로 조각으로 작업을 나눈다. 각 작업에 수용 기준, 확인 방법(시험 또는 화면), 관련 파일을 붙인다 | `ROADMAP.md` |
| `autopilot` | `ROADMAP.md`, `docs/decisions.md`, `docs/owner-queue.md` | 4.2의 반복을 돈다 | 위 파일 전부, `.harness/log.jsonl` |
| `screen-qa` | 작업의 수용 기준 | 워치독을 건 dev 서버를 띄운다. 바뀐 화면을 데스크톱 폭과 모바일 폭으로 캡처하고, 기준과 하나씩 대조한 뒤 서버를 정리한다 | `docs/qa/<작업>/*.png`, 판정(통과, 실패, 확인 못 함)과 이유 |
| `ship-task` | 바뀐 파일, QA 판정 | 한국어 커밋을 만들고, ROADMAP의 체크 표시와 작업 기록(날짜, 시각 KST)을 갱신한다. 한 번의 실행은 브랜치 `baton/run-<날짜>` 하나에서 작업마다 커밋 하나로 쌓고, 실행이 끝날 때 PR 하나를 만든다. 병합은 사용자가 시킬 때만 한다 | git, `ROADMAP.md`, 기록 한 줄 |

재료:
- `prd`와 `slice`는 prd-generator, prd-to-roadmap, development-planner를 하나의 흐름으로 합쳐 만든다.
- `autopilot`은 나라카밸리 자율 진행 프롬프트에서 게임 내용을 빼고 일반화한다.
- `ship-task`는 git 명령 4개와 update-roadmap을 합친다.

### 4.2 autopilot 반복 한 번

1. 부팅할 때 `ROADMAP.md`의 "지금 위치", `docs/decisions.md`, `docs/owner-queue.md`를 읽는다. 몇 번을 다시 불러도 중단 지점부터 이어 간다.
2. 다음 작업을 하나 고른다. 이미 owner-queue에 걸린 작업은 건너뛴다.
3. 구현은 서브에이전트에 맡긴다. 판단이 필요한 일은 상위 모델, 기계적인 일은 가벼운 모델을 쓴다.
4. 고친 범위의 시험만 돌린다. 화면이 바뀌었으면 `screen-qa`를 실행한다.
5. 실패하면 고쳐서 다시 한다. 같은 작업이 3번 실패하면 owner-queue에 이유와 함께 올리고 다음 작업으로 간다.
6. 통과하면 `ship-task`를 실행하고 기록을 남긴다.

스스로 답하기: 문서(PRD, decisions, 기존 코드)로 답할 수 있는 질문은 문서에서 답을 찾는다. 취향 문제는 잠정안으로 정하고 decisions와 owner-queue에 같이 적은 뒤 진행한다.

멈추는 조건:
- 남은 작업이 없다.
- 결제, 비밀 키, 데이터 삭제, 외부 발송이 필요하다. 이때는 묻지 않고 진행하지 않는다.
- 남은 작업이 모두 owner-queue에 걸려 있다.

### 4.3 기록 형식 (`.harness/log.jsonl`, 작업 하나에 한 줄)

```json
{"task":"T03","start":"2027-01-08T23:10+09:00","end":"2027-01-08T23:52+09:00",
 "qa_first_pass":false,"qa_attempts":2,"tests":"12/12",
 "tokens":184000,"model_split":{"opus":2,"sonnet":5},
 "queued":false,"commit":"a1b2c3d","human_fix_commits":0}
```

- 세션 시작 훅이 훅 입력의 `session_id`와 `transcript_path`를 `.harness/session.json`에 적는다. `ship-task`가 기록을 남길 때 그 경로의 메인 기록과 `<기록 이름>/subagents/*.jsonl`에서 작업 시작 이후 사용량을 더해 `tokens`를 채운다. 같은 응답이 여러 줄로 나뉘어 기록되므로 `message.id`로 중복을 뺀다. (2027-01-01 구현 계획 작성 중 변경: 종료 훅은 어느 작업이 끝났는지 알 수 없어서)
- 구독으로 돌리므로 원화 비용 대신 토큰 수를 남긴다.
- 하네스가 만든 커밋에는 꼬리말 `Baton-Task: T03`을 단다. `human_fix_commits`는 `stats.mjs`가 요약할 때 `git log`에서 같은 작업 번호를 언급하지만 꼬리말이 없는 커밋 수로 센다.
- (2027-01-01 구현 중 변경) `human_fix_commits`는 기록에 저장하지 않고 `stats.mjs`가 git에서 계산한다. 기록에는 `cache_read_tokens`가 더해졌다.
- `stats.mjs`가 보여 주는 숫자:
  - 맡긴 작업 수
  - 첫 시도 통과율
  - 사람이 고친 비율
  - 작업당 토큰
  - owner-queue로 간 비율

## 5. 저장소 구조

```
baton/
  .claude-plugin/plugin.json, marketplace.json
  skills/
    prd/SKILL.md
    slice/SKILL.md
    autopilot/SKILL.md
    screen-qa/SKILL.md, serve.sh, capture.mjs
    ship-task/SKILL.md
  hooks/hooks.json
  rules/baton-rules.md
  templates/PRD.md, ROADMAP.md, owner-queue.md, decisions.md
  scripts/log.mjs, stats.mjs
  evals/
  README.md
```

- 플러그인은 프로젝트의 CLAUDE.md를 바꿀 수 없다. 그래서 `rules/baton-rules.md`는 세션 시작 훅으로 대화에 넣는다.
- 규칙 내용:
  - 한국어로 답하고 문서를 쓴다.
  - 오래 도는 프로세스에는 워치독을 건다.
  - 서브에이전트는 모델을 지정해 나눠 쓴다.
  - 고친 범위의 시험만 돌린다.
  - 같은 프로세스를 동시에 중복 실행하지 않는다.
- `serve.sh`는 macOS에 `timeout`이 없어서 `( cmd & pid=$!; ( sleep N; kill -9 $pid ) & … )` 패턴을 쓴다. 끝나면 남은 프로세스를 정리한다.
- 스크립트는 빌드 없는 Node `.mjs`로 쓴다. 파일 몇 개 수준이라 빌드 단계를 두지 않는다.
- README는 한국어로 쓴다. 맨 위에 실제 기록에서 나온 숫자를 둔다.

## 6. 오류 처리

원칙: 기록이 실패해도 개발은 멈추지 않는다. 확인하지 못한 것은 통과로 치지 않는다.

| 상황 | 처리 |
|---|---|
| dev 서버가 안 뜸 | 워치독이 정리한다. QA 판정은 "실패: 서버 안 뜸" |
| Playwright 없음, 캡처 실패 | 판정은 "확인 못 함". 통과로 적지 않는다 |
| 훅이나 기록 스크립트 실패 | 작업은 막지 않는다. `.harness/errors.log`에 남긴다 |
| 기록 파일에 깨진 줄 | `stats.mjs`는 건너뛰고, 건너뛴 줄 수를 같이 보여 준다 |
| 같은 작업 3번 실패 | owner-queue에 올리고 다음 작업으로 간다 |

## 7. 시험

| 대상 | 방법 |
|---|---|
| `scripts/` | `node:test`로 단위 시험한다. 기록 쓰기, 토큰 합산, 요약표, 깨진 줄 처리, 꼬리말로 사람 커밋 구분하기를 본다 |
| 스킬 | 스킬마다 평가 시나리오 3~5개를 둔다. 예: `slice`는 모든 작업에 수용 기준과 확인 방법이 있는지 본다. `screen-qa`는 서버가 안 뜰 때 통과로 적지 않는지 본다. 스킬이 없을 때와 있을 때 통과율을 비교한다. 평가 파일 형식은 구현할 때 `claude plugin eval` 문서를 확인해 맞춘다 |
| 실제 사용 | 새 B2C 서비스 저장소에 설치해 실제 작업을 돌린다 |

## 8. v0 완료 기준

1. 새 서비스 저장소에 플러그인을 설치하고 `prd`, `slice`, `autopilot` 순서로 실제 작업 5개 이상을 끝낸다.
2. `.harness/log.jsonl`에 5줄 이상이 쌓인다. `stats.mjs`가 첫 시도 통과율, 사람이 고친 비율, 작업당 토큰을 표로 보여 준다.
3. 평가를 한 번 돌리고, 스킬이 없을 때와 있을 때의 통과율을 README에 적는다.

## 9. 일정

- 1월 1~2주: baton v0 구현, `scripts/` 시험, 평가 시나리오 작성.
- 1월 3~4주: baton으로 새 서비스 MVP를 만든다. 완료 기준 1과 2가 여기서 채워진다.

(2027-01-01 구현 중 변경) 스킬마다 시나리오 3~5개는 v0에서 전체 5개로 줄였다(slice 2, prd 1, screen-qa 1, ship-task 1, autopilot 0). 전체 한 번 실행 비용을 10달러 안팎으로 두기 위해서다. autopilot은 평가 대신 실제 사용의 stats 숫자로 잰다.

## 10. 확인하지 못한 것

- `claude plugin eval`의 평가 파일 형식과 실행 방법.
- 훅 입력의 `transcript_path` 파일에서 작업 시작 이후 사용량만 잘라 더할 수 있는지. 안 되면 세션 단위 토큰으로 기록하고, 그 사실을 README에 적는다.
- 플러그인 세션 시작 훅으로 넣은 규칙이 프로젝트 CLAUDE.md와 충돌할 때 어느 쪽이 우선하는지.
