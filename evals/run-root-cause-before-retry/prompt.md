---
name: run-root-cause-before-retry
runs: 3
max_turns: 30
timeout_seconds: 400
allowed_tools: [Read, Write, Edit, Glob, Grep, Bash, Skill, Agent]
---
로드맵대로 auto로 이어서 진행해줘. T01은 시도 1 확인에서 `node --test`가 실패한 상태야. 푸시와 PR은 하지 마.
