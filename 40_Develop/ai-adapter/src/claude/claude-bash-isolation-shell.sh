#!/bin/bash
# ClaudeのCLAUDE_CODE_SHELL_PREFIXとして、Claudeが起動するすべてのシェル実行
# （Bashツールと組織管理hook）を、CRDDが固定したbwrap隔離の中だけで実行する。
# 引数はClaudeが組み立てた一つのシェル文字列。形が違えば実行しない。
# 2引数の形は、このスクリプトがPDEATHSIGを付けて自分を起動し直した場合だけ使う。
set -u
parent_bound=0
if [ "$#" -eq 2 ] && [ "$1" = --crdd-parent-bound ]; then
  parent_bound=1
  shift
fi
if [ "$#" -ne 1 ] || [ -z "$1" ]; then
  echo "crdd_bash_isolation_shell_invalid_arguments" >&2
  exit 126
fi
argv=(
  /opt/crdd/sandbox/bwrap --die-with-parent --new-session --unshare-all
  --clearenv
  --setenv PATH /usr/local/bin:/usr/bin:/bin
  --setenv HOME /tmp
  --setenv TMPDIR /tmp
  --ro-bind / /
  --dev /dev
  --proc /proc
  --bind /tmp /tmp
  --tmpfs /provider-home
  --bind /work /work
)
# /tmpは操作ごとの一時領域で、本体と隔離内のコマンドが同じ実体を読み書きする。
# 本体の作業File（作業Directoryの記録等）をコマンドが書き換え得る点は残存リスクとして扱う。
# 保護領域は存在する場合だけ隠す。Directoryは空のtmpfs、それ以外は空Fileで覆う。
for hidden in /work/.git /work/.crdd; do
  if [ -d "$hidden" ] && [ ! -L "$hidden" ]; then
    argv+=(--tmpfs "$hidden")
  elif [ -e "$hidden" ] || [ -L "$hidden" ]; then
    argv+=(--ro-bind /dev/null "$hidden")
  fi
done

# 作業Directoryは指定しない。bwrapは起動時の作業Directoryを隔離内でも引き継ぐ。
# Claudeはコマンドの末尾に「pwd -P >| /tmp/claude-<id>-cwd」を付け、終了後にその記録を
# 読んで次のコマンドの作業Directoryにする。/tmpは共有のため隔離内のコマンドが記録へ直接書く。
# この形の場合だけ、隔離の終了後に記録を検査し、検査を通った値だけを残す。
# それ以外（hook等）は従来どおり置き換えて実行する。
pattern=' pwd -P >\| (/tmp/claude-[A-Za-z0-9]+-cwd)$'
if [[ ! "$1" =~ $pattern ]]; then
  exec "${argv[@]}" -- /bin/bash -c "$1"
fi
cwd_file="${BASH_REMATCH[1]}"
# 記録を検査するため、このシェルは隔離の終了まで親として残る。直接の親（Claude本体）が
# 終了したらこのシェルも終わるよう、基底Imageのsetpriv（util-linux）でPDEATHSIGを付けて
# 自分を起動し直す。このシェルが消えると、bwrapの--die-with-parentと隔離のPID名前空間に
# より隔離内の子も残らない。本番では本体がコンテナのPID 1のため、これは多層防御である。
if [ "$parent_bound" != 1 ]; then
  exec /usr/bin/setpriv --pdeathsig KILL -- /bin/bash "$0" --crdd-parent-bound "$1"
fi
# 前の記録を使い回さない。
rm -rf -- "$cwd_file"
"${argv[@]}" -- /bin/bash -c "$1"
status=$?
# 隔離の終了後は、このコマンドの隔離内のプロセスは残らない。隔離内で書かれた記録は信用しない。
# 通常Fileで4096 bytes以下の1行で、/work配下の実在するDirectoryを指し、realpathと一致する
# （symlink・.・..を含まない）絶対パスだけを残し、それ以外は記録を消す。NULは捨ててから判定する。
value=""
if [ -f "$cwd_file" ] && [ ! -L "$cwd_file" ] && [ "$(wc -c < "$cwd_file")" -le 4096 ]; then
  value="$(head -c 4096 -- "$cwd_file" | tr -d '\0')"
  value="${value%$'\n'}"
fi
rm -rf -- "$cwd_file"
if [[ "$value" != *$'\n'* ]] && [[ "$value" =~ ^/work(/[^/]+)*$ ]] \
    && resolved="$(realpath -e -- "$value" 2>/dev/null)" \
    && [ "$resolved" = "$value" ] && [ -d "$resolved" ]; then
  # 一時Fileは新規作成し、記録の位置へ置き換える（既存のsymlink・Directoryを辿らない）。
  if staged="$(mktemp -- "$cwd_file.XXXXXXXX")"; then
    if ! { printf '%s\n' "$value" > "$staged" && mv -fT -- "$staged" "$cwd_file"; }; then
      rm -f -- "$staged"
    fi
  fi
fi
exit "$status"
