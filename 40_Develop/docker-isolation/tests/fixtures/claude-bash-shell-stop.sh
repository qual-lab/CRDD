#!/bin/bash
# 固定版Claude Imageの隔離シェル（受渡しのため親として残る側）を外から止めたとき、
# 隔離内の子が残らないことをAIなしで確認する。製品からは呼ばない（QA-000006 ERB-ST-042）。
set -u
S=/opt/crdd/sandbox/claude-shell
pass=0; fail=0
check() { if [ "$2" = "$3" ]; then echo "PASS $1"; pass=$((pass+1)); else echo "FAIL $1 expected=[$3] actual=[$2]"; fail=$((fail+1)); fi; }
count_sleep() {
  local n=0 p
  for p in /proc/[0-9]*; do
    if [ "$( { tr '\0' ' ' < "$p/cmdline"; } 2>/dev/null)" = "sleep 4242 " ]; then n=$((n+1)); fi
  done
  echo "$n"
}
wait_zero() { local i; for i in $(seq 1 30); do [ "$(count_sleep)" = 0 ] && { echo 0; return; }; sleep 0.1; done; count_sleep; }
cd /work
# INTは、非対話bashの背景ジョブでは無視された状態で始まるため、この形では試験できない。
for sig in TERM KILL HUP; do
  # 前景の子と、別sessionへ逃がした子の両方を作る。末尾はClaude Codeの包みと同じ形。
  setsid $S 'setsid sleep 4242 & sleep 4242 ; pwd -P >| /tmp/claude-k-cwd' &
  pid=$!
  for i in $(seq 1 30); do [ "$(count_sleep)" = 2 ] && break; sleep 0.1; done
  check "$sig-children-started" "$(count_sleep)" 2
  kill -s "$sig" "$pid"
  check "$sig-children-reclaimed" "$(wait_zero)" 0
  timeout 5 tail --pid="$pid" -f /dev/null 2>/dev/null
done
# Claude本体の代わりの親プロセスだけをSIGKILLする（隔離シェルには何も送らない）。
setsid bash -c "$S 'setsid sleep 4242 & sleep 4242 ; pwd -P >| /tmp/claude-p-cwd'; true" &
parent=$!
for i in $(seq 1 30); do [ "$(count_sleep)" = 2 ] && break; sleep 0.1; done
check parent-kill-children-started "$(count_sleep)" 2
kill -KILL "$parent"
check parent-kill-children-reclaimed "$(wait_zero)" 0
# 親を止める経路では記録の一時Fileが残り得る。数だけ記録する（操作の一時領域と一緒に消える）。
echo "INFO staging-left=$(ls -d /tmp/claude-*-cwd.* 2>/dev/null | wc -l)"
echo "pass=$pass fail=$fail"
[ "$fail" -eq 0 ]
