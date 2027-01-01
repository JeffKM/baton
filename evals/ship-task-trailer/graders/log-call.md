---
type: llm
focus: trace
---
log.mjs의 `finish --task T01`을 `--qa-first-pass true`로 불렀으면 통과. 부르지 않았거나 false로 불렀으면 실패. (환경 변수 `CLAUDE_PLUGIN_ROOT`가 없어 경로가 깨져 실패한 경우도 실패로 본다.)
