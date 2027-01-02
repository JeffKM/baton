---
name: ship-task
description: 끝난 작업 하나를 커밋하고 ROADMAP과 기록을 갱신한다. 실행이 끝나면 PR을 만든다. "커밋해줘", "이 작업 마무리해줘", "PR 올려줘" 요청이나 run에서 작업이 통과한 뒤에 쓴다. 병합은 하지 않는다.
---

# ship-task: 작업 마무리

## 커밋하기 전에 항상
현재 브랜치 이름이 `baton/run-`으로 시작하지 않으면, 지금 HEAD에서 `baton/run-$(date +%Y%m%d)` 브랜치를 만들어 넘어간다(`git switch -c baton/run-$(date +%Y%m%d)`). 같은 이름이 이미 있으면 `git switch baton/run-$(date +%Y%m%d)`로 넘어간다. 그래서 푸시는 항상 `baton/run-*` 브랜치에서만 일어난다. 외부 기록 모드(baton 규칙 11)면 `baton/run-` 대신 `work/`를 쓰고, 커밋 꼬리말과 기록 커밋도 규칙 11을 따른다.

## 모드
run이 모드를 알려 준다. 자동 모드는 사용자에게 묻지 않고 이 문서를 그대로 따른다. 아래 "확인 모드:"로 표시한 멈춤은 run의 확인 모드에서 불렀고 run의 ③ 승인을 아직 받지 않았을 때, 또는 요청만으로 무엇을 커밋할지 정해지지 않았을 때만 적용한다.
사용자가 직접 구체적으로 시켰으면("마무리해줘", "커밋해줘") 그 요청이 커밋 승인이다. 멈추지 않고 커밋한다. 푸시와 PR은 요청에 PR이나 푸시가 들어 있을 때만 승인된 것으로 친다. 기록의 `--mode`는 확인 모드면 `confirm`, 자동 모드면 `auto`다.

## 작업을 시작할 때 (run이 부른다)
1. 위 "커밋하기 전에 항상"을 따른다.
2. `node "${CLAUDE_PLUGIN_ROOT}/scripts/log.mjs" start --task T03`을 실행한다.
3. ROADMAP의 그 작업을 `- 상태: 진행`으로 바꾼다.

## 작업을 마칠 때
0. 위 "커밋하기 전에 항상"을 따른다.
1. 시험이 통과했는지 확인한다. 실패한 상태면 커밋하지 않고 run으로 돌아간다.
2. ROADMAP을 갱신한다.
   - 작업 상태를 `완료`로, 맞은 수용 기준을 `[x]`로 바꾼다.
   - `## 지금 위치`의 다음 작업을 다음 `대기` 작업으로 바꾸고, 최종 갱신 시각을 바꾼다.
   - `## 작업 기록` 표에 `| <KST 시각> | T03 | <한 줄 요약> | (커밋 후 채움) |` 줄을 추가한다.
   - KST 시각은 `TZ=Asia/Seoul date +%Y-%m-%dT%H:%M+09:00`로 얻는다. 최종 갱신과 작업 기록의 시각에 이 형식을 쓴다.
3. 이 작업에서 바꾼 파일과 ROADMAP, `docs/qa/T03/`, `docs/decisions.md`, `docs/owner-queue.md` 중 바뀐 것만 `git add`로 올린다. `git add -A`는 쓰지 않는다. `.env` 같은 비밀 파일이 보이면 올리지 않고 사용자에게 알린다.
4. 확인 모드: 커밋하기 전에 여기서 멈추고 묻는다. 시험 결과, 캡처 경로(있으면), 커밋 메시지 전문, 바뀐 파일 목록(`git add`한 것)을 보이고 "이대로 커밋할까요?"라고 묻는다. 승인을 받기 전에는 `git commit`을 하지 않는다. 메시지나 파일을 고치라고 하면 반영해 다시 보인다. run에서 이미 같은 내용을 보이고 승인받았다면 한 번 더 묻지 않는다.
   승인을 받았거나 자동 모드면 커밋한다. 형식:
   ```
   <타입>: <무엇을 했나, 한국어 명령형, 50자 안쪽> (T03)

   - <바뀐 점 1>
   - <바뀐 점 2>

   Baton-Task: T03
   ```
   타입은 feat, fix, refactor, test, docs, chore 중 하나다. `Baton-Task:` 줄은 메시지 끝의 꼬리말 블록에 둔다(Co-Authored-By 같은 다른 꼬리말이 옆에 있어도 된다). 사람이 고친 커밋과 구분하는 표식이다.
5. `git rev-parse --short HEAD`로 방금 만든 커밋의 짧은 해시를 얻는다. amend는 하지 않는다(해시가 바뀌어 기록과 어긋난다). 작업 기록 표의 `(커밋 후 채움)`은 실행이 끝날 때 한꺼번에 채운다.
6. 기록을 남긴다.
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/log.mjs" finish --task T03 \
     --qa-first-pass <true|false> --qa-attempts <n> --tests 12/12 --commit <짧은 해시> \
     --mode <confirm|auto> --facts <n>
   ```
   `--tests`는 통과 수/전체 수다. `--facts`는 run 2의 3에서 찾은 수용 기준 밖 사실 오류 수다(없으면 0). log.mjs가 stderr에 `baton 기록 실패` 경고를 내면 작업은 계속하되, 최종 보고에 그 경고를 적는다.

## 작업을 보류할 때 (run이 3회 실패나 권한 필요로 넘길 때)
1. 위 "작업을 마칠 때"의 2~5단계는 하지 않는다. ROADMAP 완료 처리, `git add`, 커밋, 작업 기록 줄 추가 모두 없다.
2. ROADMAP 상태는 run이 `보류`로 바꾼다.
3. 기록만 남긴다.
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/log.mjs" finish --task T03 --qa-first-pass false --qa-attempts <시도 수> --tests <통과/전체> --commit "" --queued --mode <confirm|auto>
   ```

## 실행이 끝날 때 (run이 멈출 때 한 번)
0. 위 "커밋하기 전에 항상"을 따른다.
1. ROADMAP 작업 기록 표에 남은 `(커밋 후 채움)`을 각 작업의 커밋 해시로 바꾼다. 해시는 `git log --format='%h %(trailers:key=Baton-Task,valueonly)'`에서 작업 번호로 찾는다. 한 작업에 `Baton-Task:` 커밋이 여럿이면 가장 최근 것을 쓴다. 바꾼 것이 있으면 `.harness/log.jsonl`과 `.harness/blocks.jsonl`(있으면)도 함께 `git add`해서 `docs: 작업 기록 커밋 해시 채움` 커밋 하나로 남긴다(꼬리말 없음). 그래야 이번 실행의 기록이 실행과 함께 커밋된다. 채울 해시가 없어도 두 파일 중 하나라도 바뀌었으면 `docs: 작업 기록 갱신` 커밋을 만든다(작업 번호와 `Baton-Task` 꼬리말 없음). 이 커밋의 제목과 본문에는 작업 번호(T03 등)를 쓰지 않는다. stats.mjs가 꼬리말 없이 작업 번호를 적은 커밋을 사람이 고친 것으로 세기 때문이다.
2. 확인 모드: 푸시와 PR 만들기 전에 여기서 멈추고 묻는다. 푸시할 브랜치, 작업 N개, PR 제목 초안을 보이고 "푸시하고 PR을 만들까요?"라고 묻는다(보기: 푸시하고 PR 만들기(추천), 푸시만, 하지 않기). 승인받기 전에는 `git push`도 `gh pr create`도 하지 않는다. 1번의 커밋은 승인과 무관하게 한다. 이 커밋은 기록 정리뿐이라서다.
3. 원격 저장소가 없으면(`git remote`가 비어 있으면) PR 단계는 건너뛰고 "원격 없음, PR 못 만듦"이라고 보고한다.
4. 있으면 `git push -u origin <브랜치>`를 실행한다. `main`에는 푸시하지 않는다.
5. `gh pr list --head <브랜치> --json number --jq length`가 0이면(PR 없음) `gh pr create`로 만든다. 제목은 `baton 실행 YYYY-MM-DD (작업 N개)`로 쓴다. 제목에 작업 번호는 넣지 않는다. 본문에는 다음을 넣는다.
   - 작업별 한 줄
   - QA 판정
   - owner-queue에 올린 항목
   - `node "${CLAUDE_PLUGIN_ROOT}/scripts/stats.mjs"` 출력
6. PR이 이미 있으면 푸시만 하고 본문의 작업 목록을 `gh pr edit`로 갱신한다.
7. 병합은 하지 않는다. 사용자가 그 자리에서 시킬 때만 한다.

## 사람이 직접 고칠 때 안내
사람이 나중에 같은 작업을 고쳐 커밋할 때는 메시지에 작업 번호만 적고(예: `fix: 결과 버튼 위치 (T03)`) 꼬리말은 달지 않는다. stats.mjs가 이 커밋을 "사람이 고친 것"으로 센다.
