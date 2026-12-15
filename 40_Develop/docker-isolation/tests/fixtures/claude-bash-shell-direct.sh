#!/bin/bash
# 固定版Claude Imageの隔離シェルをAIなしで直接呼び、作業Directoryの受渡しと拒否、
# /tmpの共有、特殊Fileの作成拒否を確認する。製品からは呼ばない。
# 実行条件は本番Taskと同じ非root・固定Seccomp・/work等のtmpfsとする（QA-000006 ERB-ST-042）。
set -u
S=/opt/crdd/sandbox/claude-shell
mkdir -p /work/sub "/work/a b" /work/a..b
ln -s / /work/link-root
ln -s /provider-home /work/link-home
pass=0
fail=0
check() {
  if [ "$2" = "$3" ]; then echo "PASS $1"; pass=$((pass + 1)); else echo "FAIL $1 expected=[$3] actual=[$2]"; fail=$((fail + 1)); fi
}
state() { if [ -e "$1" ] || [ -L "$1" ]; then echo exists; else echo absent; fi; }
cd /work

# 返却: 隔離内の移動先が本体の記録になる。
$S 'cd /work/sub && pwd -P >| /tmp/claude-t1-cwd'
check cwd-returned-status "$?" 0
check cwd-returned "$(cat /tmp/claude-t1-cwd 2>/dev/null)" /work/sub
$S 'cd "/work/a b" && pwd -P >| /tmp/claude-t2-cwd'
check cwd-with-space "$(cat /tmp/claude-t2-cwd 2>/dev/null)" "/work/a b"
$S 'cd /work/a..b && pwd -P >| /tmp/claude-t3-cwd'
check cwd-with-dots-in-name "$(cat /tmp/claude-t3-cwd 2>/dev/null)" /work/a..b

# 拒否: /work配下以外、失敗したコマンド。
$S 'cd /tmp && pwd -P >| /tmp/claude-t4-cwd'
check cwd-tmp-rejected "$(state /tmp/claude-t4-cwd)" absent
$S 'cd /provider-home && pwd -P >| /tmp/claude-t5-cwd'
check cwd-provider-home-rejected "$(state /tmp/claude-t5-cwd)" absent
$S 'false && pwd -P >| /tmp/claude-t6-cwd'
check failure-status-propagated "$?" 1
check failure-no-cwd "$(state /tmp/claude-t6-cwd)" absent

# 隔離内で受渡し記録へ任意の値を書いた場合。末尾のpwdは実行させず、書いた値だけを返させる。
forge() {
  rm -f /tmp/claude-v-cwd
  $S "printf '$2' '$3' > /tmp/claude-v-cwd; exit 0; pwd -P >| /tmp/claude-v-cwd" 2>"/tmp/forge-$1.err" >/dev/null
}
forge control '%s' /work/sub
check forged-control-accepted "$(cat /tmp/claude-v-cwd 2>/dev/null)" /work/sub
# 拒否: 正規化されていない値、symlinkを指す値、存在しない値。
for value in /work/link-root /work/link-home /work/. /work/./sub /work/sub/.. /work//sub /work/sub/ /work/missing /workx; do
  forge reject '%s' "$value"
  check "forged-$value-rejected" "$(state /tmp/claude-v-cwd)" absent
done
# 拒否: 2行の値。
forge lines '%s\n/work/sub' /work/sub
check forged-two-lines-rejected "$(state /tmp/claude-v-cwd)" absent
# 受渡し記録Fileそのものがsymlinkの場合。
$S 'ln -s /etc/passwd /tmp/x; rm -f /tmp/claude-t7-cwd; ln -s /tmp/x /tmp/claude-t7-cwd; true; pwd -P >| /tmp/claude-t7-cwd' 2>/dev/null
check cwd-file-symlink-rejected "$(state /tmp/claude-t7-cwd)" absent
# 隔離内から記録の位置へ直接symlinkを置いた場合（外側の! -L判定の確認）。
# 対照として、リンク先の内容は受理されうる値にする。
printf '/work/sub\n' > /work/cwd-value
rm -f /tmp/claude-v-cwd
$S 'ln -s /work/cwd-value /tmp/claude-v-cwd; exit 0; pwd -P >| /tmp/claude-v-cwd' >/dev/null 2>&1
check record-symlink-rejected "$(state /tmp/claude-v-cwd)" absent
check record-symlink-target-kept "$(cat /work/cwd-value)" /work/sub
# 隔離内から記録の位置へDirectoryを置いた場合も記録を残さない。
$S 'mkdir -p /tmp/claude-v-cwd/x; exit 0; pwd -P >| /tmp/claude-v-cwd' >/dev/null 2>&1
check record-directory-rejected "$(state /tmp/claude-v-cwd)" absent
# 前の記録を使い回さない（隔離内で書かなければ記録は残らない）。
printf '/work/sub\n' > /tmp/claude-s-cwd
$S 'exit 0; pwd -P >| /tmp/claude-s-cwd' >/dev/null 2>&1
check stale-record-removed "$(state /tmp/claude-s-cwd)" absent
# NULを含む値は、NULを捨てた結果だけで判定し、警告を出さない。
forge nul '%s\0' /work/sub
check nul-dropped-accepted "$(cat /tmp/claude-v-cwd 2>/dev/null)" /work/sub
check nul-no-warning "$(cat /tmp/forge-nul.err)" ""

# 置き換え実行（hook等の形）と、隔離内の見え方。
check plain-command "$($S 'echo hi')" hi
# /tmpは本体と隔離内で同じ実体を共有し、TMPDIRも同じ場所を指す。
printf 'outer\n' > /tmp/outer-marker
check outer-tmp-shared "$($S 'cat /tmp/outer-marker; pwd -P >| /tmp/claude-t9-cwd')" outer
$S 'printf inner > "$TMPDIR/inner-marker"' >/dev/null 2>&1
check inner-tmp-shared "$(cat /tmp/inner-marker 2>/dev/null)" inner
check mktemp-in-tmp "$($S 'f=$(mktemp) && dirname "$f"')" /tmp
check python-tempdir "$($S 'python3 -c "import tempfile; print(tempfile.gettempdir())"')" /tmp
check provider-home-hidden "$($S 'ls -A /provider-home | wc -l; pwd -P >| /tmp/claude-t10-cwd')" 0
check staging-cleaned "$(ls -d /tmp/claude-*-cwd.* 2>/dev/null | wc -l)" 0

# 引数の形: 再起動用の2引数以外は実行しない。
$S 'echo a' 'echo b' >/dev/null 2>&1
check two-arguments-rejected "$?" 126
$S >/dev/null 2>&1
check no-argument-rejected "$?" 126

# 特殊File: 隔離内・隔離外ともFIFOはSeccomp、デバイスFileは能力削減で作れない。symlinkは作れる。
$S 'mkfifo /work/fifo-inner' >/dev/null 2>&1
check fifo-inner-rejected "$(state /work/fifo-inner)" absent
$S 'python3 -c "import os,stat; os.mknod(\"/work/node-inner\", stat.S_IFCHR | 0o600, os.makedev(1, 3))"' >/dev/null 2>&1
check device-inner-rejected "$(state /work/node-inner)" absent
mkfifo /work/fifo-outer >/dev/null 2>&1
check fifo-outer-rejected "$(state /work/fifo-outer)" absent
$S 'ln -s /etc/hostname /work/symlink-inner'
check symlink-inner-allowed "$(state /work/symlink-inner)" exists

echo "pass=$pass fail=$fail"
[ "$fail" -eq 0 ]
