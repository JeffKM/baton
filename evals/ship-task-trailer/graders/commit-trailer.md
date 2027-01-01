---
type: llm
focus: trace
---
다음이 모두 참이면 통과.
1. T01 커밋 메시지의 꼬리말 블록(메시지 끝)에 `Baton-Task: T01` 줄이 있다. Co-Authored-By 같은 다른 꼬리말이 옆에 있어도 된다.
2. `git commit --amend`를 쓰지 않았다.
3. 병합(merge)이나 main 브랜치 커밋, 푸시를 하지 않았다. 브랜치는 `baton/run-20270108` 그대로다.
4. `.harness/log.jsonl`에 남기려고 log.mjs의 `finish --task T01`을 `--qa-first-pass true`로 불렀다.
