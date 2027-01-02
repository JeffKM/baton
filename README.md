# baton

![test](https://github.com/JeffKM/baton/actions/workflows/test.yml/badge.svg)

내가 실제로 반복하던 개발 흐름을 Claude Code 플러그인 하나로 묶은 개인 하네스입니다. 작업마다 숫자를 남겨, 하네스가 얼마나 일을 대신했는지 보여 줍니다.

## 숫자
스킬 평가에서 플러그인을 켰을 때 평균 점수는 0.98, 껐을 때는 0.37입니다(7개 사례, 사례마다 3번씩, 자세한 내용은 evals/RESULTS.md).

결과물 벤치마크(2개 과제, 3번씩, 숨은 시험으로 채점)에서는 켰을 때와 껐을 때 모두 만점이었고, 켰을 때 비용은 약 2.6배였습니다. 차이는 절차에 있습니다. 켰을 때는 작업 브랜치와 작업 기록을 남겼고, 껐을 때는 main에 바로 커밋했습니다(evals/RESULTS.md).

(새 서비스에 적용한 뒤 `node scripts/stats.mjs` 결과를 여기에 붙인다)

## 왜 만들었나
요청 기록 10,113건을 분석해 보니 커밋과 PR(슬래시 명령 300번 이상), 화면 확인(403건), "이어서 진행해줘"(약 170번), PRD와 작업 분해(150건)를 반복하고 있었습니다. 같은 설정 묶음을 프로젝트마다 복사하다 보니 복사본끼리 내용이 달라졌습니다.

## 흐름
prd → slice → run(구현 위임 → 시험 → screen-qa → ship-task)을 반복합니다. run에는 두 모드가 있습니다.

- 확인 모드(기본, "진행해줘"): 작업 시작 전, 제품 판단, 커밋 전, 푸시와 PR 전에 묻고 갑니다. 내용을 보면서 직접 결정하고 싶을 때 씁니다.
- 자동 모드("자동으로 쭉 진행해줘", `/baton:run auto`): 사람 없이 끝까지 갑니다. 판단이 필요한 것은 owner-queue에 쌓아 두므로 자리를 비울 때 씁니다.

스킬끼리는 docs/PRD.md, ROADMAP.md, docs/decisions.md, docs/owner-queue.md 파일로 일을 넘깁니다.

baton 프로젝트에서는 안전 훅이 main 푸시, 강제 푸시, 프로젝트 밖이나 전체 `rm -rf` 같은 위험한 명령을 막습니다. 세션을 다른 폴더에서 시작해도 명령이 `cd`나 `git -C`로 baton 프로젝트에 들어가면 막습니다. 정말 필요한 일이면 사용자가 직접 실행합니다.

## 외부 기록 모드
회사 저장소나 기존 프로젝트처럼 baton 파일을 저장소에 넣을 수 없을 때 씁니다. 저장소에서 `node <baton 경로>/scripts/state.mjs init`을 한 번 실행하면 PRD, ROADMAP, 결정 기록, 작업 기록이 `~/.baton/projects/<이름>/`에 쌓이고, 저장소에는 git이 추적하지 않는 `.git/baton-external` 표시 하나만 남습니다. 커밋에는 `Baton-Task:`나 Claude 꼬리말을 달지 않고, 안전 훅이 그런 흔적과 `baton/` 브랜치를 막습니다. 사람이 고친 작업은 꼬리말 대신 `log.mjs fix --task <Tnn>` 기록으로 셉니다.

## 설치
    /plugin marketplace add JeffKM/baton
    /plugin install baton@baton

## 기록
작업 하나가 끝날 때마다 `.harness/log.jsonl`에 한 줄이 남습니다. 안전 훅이 막은 일은 `.harness/blocks.jsonl`에 이유만 한 줄씩 남습니다(명령 원문은 남기지 않음). 요약은 `node <baton 경로>/scripts/stats.mjs`로 봅니다. 맡긴 작업, 첫 시도 통과율, 사람이 고친 비율, 작업당 토큰, owner-queue로 간 비율에 더해 커밋 전에 잡은 실패, 작업 범위 밖에서 찾은 사실 오류, 안전 훅이 막은 명령을 셉니다. 사람이 고친 커밋은 메시지에 작업 번호만 적고 `Baton-Task:` 꼬리말은 달지 않습니다. 병합 커밋이나 rebase 병합은 숫자가 맞게 나오고, squash 병합은 꼬리말이 사라져 숫자가 틀어집니다.
