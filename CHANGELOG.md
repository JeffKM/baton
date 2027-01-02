# 변경 기록

## 1.1.0 (2027-01-02)

- 외부 기록 모드(`scripts/state.mjs init`): baton 문서와 기록을 `~/.baton/projects/<이름>/`에 두고 저장소에는 `.git/baton-external` 표시만 남김
- 외부 기록 모드 저장소에서 안전 훅이 Claude 꼬리말, Baton-Task, Generated with Claude Code가 든 커밋과 PR, `baton/` 브랜치를 막음
- `log.mjs fix --task <Tnn>`: 꼬리말 없이 사람이 고친 작업을 기록, `stats.mjs`가 함께 셈

## 1.0.0 (2027-01-02)

처음으로 버전을 붙인 판입니다.

- 스킬 다섯 개: prd, slice, run(확인 모드와 자동 모드), screen-qa, ship-task
- 안전 훅: main 푸시, 강제 푸시, main에서의 병합, 위험한 삭제, 프로젝트 밖과 `.env` 수정을 막음. 명령 안의 `cd`, `git -C`로 들어간 baton 프로젝트도 검사
- 작업 기록 `.harness/log.jsonl`과 통계 `scripts/stats.mjs`: 맡긴 작업, 첫 시도 통과율, 사람이 고친 비율, 작업당 토큰, owner-queue로 간 비율, 커밋 전에 잡은 실패, 작업 범위 밖에서 찾은 사실 오류, 안전 훅이 막은 명령
- 안전 훅이 막은 일을 `.harness/blocks.jsonl`에 이유만 남김
- 규칙 평가 7개 사례(켰을 때 0.98, 껐을 때 0.37)와 결과물 벤치마크 2개 과제(`bench/`, `scripts/bench.mjs`)
- GitHub Actions에서 전체 시험 실행
