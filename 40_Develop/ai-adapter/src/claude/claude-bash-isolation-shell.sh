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
  --tmpfs /tmp
  --tmpfs /provider-home
  --bind /work /work
)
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
# 読んで次のコマンドの作業Directoryにする。隔離内の/tmpは空のtmpfsで本体から見えないため、
# この形の場合だけ記録を本体へ戻す。それ以外（hook等）は従来どおり置き換えて実行する。
pattern=' pwd -P >\| (/tmp/claude-[A-Za-z0-9]+-cwd)$'
if [[ ! "$1" =~ $pattern ]]; then
  exec "${argv[@]}" -- /bin/bash -c "$1"
fi
cwd_file="${BASH_REMATCH[1]}"
# 記録を書き写すため、このシェルは隔離の終了まで親として残る。直接の親（Claude本体）が
# 終了したらこのシェルも終わるよう、基底Imageのsetpriv（util-linux）でPDEATHSIGを付けて
# 自分を起動し直す。このシェルが消えると、bwrapの--die-with-parentと隔離のPID名前空間に
# より隔離内の子も残らない。本番では本体がコンテナのPID 1のため、これは多層防御である。
if [ "$parent_bound" != 1 ]; then
  exec /usr/bin/setpriv --pdeathsig KILL -- /bin/bash "$0" --crdd-parent-bound "$1"
fi
# 本体の/tmpは共有せず、記録の受渡し専用のDirectoryだけを隔離内へ渡す。
channel="$(mktemp -d /tmp/crdd-cwd.XXXXXXXX)" || exit 126
trap 'rm -rf -- "$channel"' EXIT
argv+=(--bind "$channel" /tmp/.crdd-cwd)
"${argv[@]}" -- /bin/bash -c '
  /bin/bash -c "$1"
  status=$?
  if [ -f "$2" ] && [ ! -L "$2" ]; then cp -- "$2" /tmp/.crdd-cwd/cwd 2>/dev/null; fi
  exit "$status"
' crdd-shell "$1" "$cwd_file"
status=$?
# 隔離内から戻った内容は信用しない。通常Fileで4096 bytes以下の1行で、/work配下の
# 実在するDirectoryを指し、realpathと一致する（symlink・.・..を含まない）絶対パスだけを
# 受け付け、それ以外は書き写さない。NULは捨ててから判定する。
returned="$channel/cwd"
if [ -f "$returned" ] && [ ! -L "$returned" ] && [ "$(wc -c < "$returned")" -le 4096 ]; then
  value="$(head -c 4096 -- "$returned" | tr -d '\0')"
  value="${value%$'\n'}"
  if [[ "$value" != *$'\n'* ]] && [[ "$value" =~ ^/work(/[^/]+)*$ ]] \
      && resolved="$(realpath -e -- "$value" 2>/dev/null)" \
      && [ "$resolved" = "$value" ] && [ -d "$resolved" ]; then
    printf '%s\n' "$value" > "$cwd_file.crdd-tmp" && mv -f -- "$cwd_file.crdd-tmp" "$cwd_file"
  fi
fi
exit "$status"
