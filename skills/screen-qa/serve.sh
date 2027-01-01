#!/usr/bin/env bash
# dev 서버를 띄워 준비될 때까지 기다리고, 캡처 명령을 실행한 뒤 반드시 정리한다.
# 사용: serve.sh --port 3000 --max 300 --cmd "npm run dev" -- node capture.mjs ...
set -u
port=""; max=300; cmd=""
while [ $# -gt 0 ]; do
  case "$1" in
    --port) port=$2; shift 2 ;;
    --max) max=$2; shift 2 ;;
    --cmd) cmd=$2; shift 2 ;;
    --) shift; break ;;
    *) echo "알 수 없는 인자: $1"; exit 64 ;;
  esac
done
[ -n "$port" ] && [ -n "$cmd" ] || { echo "--port와 --cmd가 필요합니다"; exit 64; }
[ $# -gt 0 ] || { echo "사용: serve.sh --port N [--max 초] --cmd \"서버 명령\" -- 캡처 명령..."; exit 64; }
if [ -n "$(lsof -ti tcp:"$port" 2>/dev/null)" ]; then echo "확인 못 함: 포트 $port 사용 중"; exit 4; fi
mkdir -p .harness

# 프로세스 그룹을 따로 만들어 npm 아래 자식까지 한 번에 죽인다
set -m
bash -c "$cmd" > .harness/serve.log 2>&1 < /dev/null &
spid=$!
set +m
cpid=""
# 워치독: 그룹을 죽인 뒤 본 스크립트에 TERM을 보내 124로 끝나게 한다
( sleep "$max"; kill -9 -- -"$spid" 2>/dev/null; [ -n "$(cat .harness/cpid 2>/dev/null)" ] && kill -9 -- -"$(cat .harness/cpid)" 2>/dev/null; kill -TERM $$ 2>/dev/null ) > /dev/null 2>&1 &
wd=$!
rm -f .harness/cpid

# 워치독 서브셸만 죽이면 안의 sleep이 남으므로 자식부터 정리한다
cleanup() {
  rm -f .harness/cpid
  kill -9 -- -"$spid" 2>/dev/null
  [ -n "$cpid" ] && kill -9 -- -"$cpid" 2>/dev/null
  pkill -P "$wd" 2>/dev/null; kill "$wd" 2>/dev/null; wait "$spid" 2>/dev/null
}
trap cleanup EXIT
trap 'echo "실패: 시간 초과 (--max 초과)"; exit 124' TERM

ready=0
for _ in $(seq 1 60); do
  if ! kill -0 "$spid" 2>/dev/null; then break; fi
  if curl -s -o /dev/null --max-time 2 "http://localhost:$port"; then ready=1; break; fi
  sleep 1
done
if [ "$ready" -ne 1 ]; then
  echo "실패: 서버 안 뜸 (로그: .harness/serve.log)"
  exit 2
fi

set -m
"$@" &
cpid=$!
set +m
echo "$cpid" > .harness/cpid
wait "$cpid"
exit $?
