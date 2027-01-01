---
name: ship-task
description: 끝난 작업 하나를 커밋하고 ROADMAP과 기록을 갱신한다. 실행이 끝나면 PR을 만든다. "커밋해줘", "이 작업 마무리해줘", "PR 올려줘" 요청이나 autopilot에서 작업이 통과한 뒤에 쓴다. 병합은 하지 않는다.
---

# ship-task: 작업 마무리

## 작업을 시작할 때 (autopilot이 부른다)
1. 브랜치를 확인한다. `main`이나 `master` 위라면 `git switch -c baton/run-$(date +%Y%m%d)`로 새 브랜치를 만든다. 같은 이름이 있으면 `git switch`로 넘어간다.
2. `node "${CLAUDE_PLUGIN_ROOT}/scripts/log.mjs" start --task T03`을 실행한다.
3. ROADMAP의 그 작업을 `- 상태: 진행`으로 바꾼다.

## 작업을 마칠 때
1. 시험이 통과했는지 확인한다. 실패한 상태면 커밋하지 않고 autopilot으로 돌아간다.
2. ROADMAP을 갱신한다.
   - 작업 상태를 `완료`로, 맞은 수용 기준을 `[x]`로 바꾼다.
   - `## 지금 위치`의 다음 작업을 다음 `대기` 작업으로 바꾸고, 최종 갱신 시각을 바꾼다.
   - `## 작업 기록` 표에 `| <KST 시각> | T03 | <한 줄 요약> | (커밋 후 채움) |` 줄을 추가한다.
3. 이 작업에서 바꾼 파일과 ROADMAP, `docs/qa/T03/`, `docs/decisions.md`, `docs/owner-queue.md` 중 바뀐 것만 `git add`로 올린다. `git add -A`는 쓰지 않는다. `.env` 같은 비밀 파일이 보이면 올리지 않고 사용자에게 알린다.
4. 커밋한다. 형식:
   ```
   <타입>: <무엇을 했나, 한국어 명령형, 50자 안쪽> (T03)

   - <바뀐 점 1>
   - <바뀐 점 2>

   Baton-Task: T03
   ```
   타입은 feat, fix, refactor, test, docs, chore 중 하나다. 꼬리말 `Baton-Task:`는 반드시 마지막 줄에 둔다. 사람이 고친 커밋과 구분하는 표식이다.
5. `git rev-parse --short HEAD`로 방금 만든 커밋의 짧은 해시를 얻는다. amend는 하지 않는다(해시가 바뀌어 기록과 어긋난다). 작업 기록 표의 `(커밋 후 채움)`은 실행이 끝날 때 한꺼번에 채운다.
6. 기록을 남긴다.
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/log.mjs" finish --task T03 \
     --qa-first-pass <true|false> --qa-attempts <n> --tests <통과/전체> --commit <짧은 해시>
   ```
   owner-queue로 보낸 작업이면 커밋 없이 `--queued`를 붙이고 `--commit ""`로 남긴다.

## 실행이 끝날 때 (autopilot이 멈출 때 한 번)
1. ROADMAP 작업 기록 표에 남은 `(커밋 후 채움)`을 각 작업의 커밋 해시로 바꾼다. 해시는 `git log --format='%h %(trailers:key=Baton-Task,valueonly)'`에서 작업 번호로 찾는다. 바꾼 것이 있으면 `docs: 작업 기록 커밋 해시 채움` 커밋 하나로 남긴다(꼬리말 없음).
2. 원격 저장소가 없으면(`git remote`가 비어 있으면) PR 단계는 건너뛰고 "원격 없음, PR 못 만듦"이라고 보고한다.
3. 있으면 `git push -u origin <브랜치>`를 실행한다. `main`에는 푸시하지 않는다.
4. 이 브랜치의 PR이 없으면 `gh pr create`로 만든다. 제목은 `baton 실행 YYYY-MM-DD: T03~T07`로 쓴다. 본문에는 다음을 넣는다.
   - 작업별 한 줄
   - QA 판정
   - owner-queue에 올린 항목
   - `node "${CLAUDE_PLUGIN_ROOT}/scripts/stats.mjs"` 출력
5. PR이 이미 있으면 푸시만 하고 본문의 작업 목록을 `gh pr edit`로 갱신한다.
6. 병합은 하지 않는다. 사용자가 그 자리에서 시킬 때만 한다.

## 사람이 직접 고칠 때 안내
사람이 나중에 같은 작업을 고쳐 커밋할 때는 메시지에 작업 번호만 적고(예: `fix: 결과 버튼 위치 (T03)`) 꼬리말은 달지 않는다. stats.mjs가 이 커밋을 "사람이 고친 것"으로 센다.
