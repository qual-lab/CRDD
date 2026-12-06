"""ClaudeのBash要求を検査し、隔離シェルで実行できる形だけを許可するPreToolUse hook。

隔離そのものは環境変数CLAUDE_CODE_SHELL_PREFIXに指定した固定スクリプトが行い、
Bashツールとこのhookを含むすべてのシェル実行をbwrapの中で動かす。hookが失敗して
Claude Codeの通常の権限判定へ戻った場合も、実行は同じ隔離の中に限られる。
本hookは隔離外へ出る経路を作らず、入力を検査できない場合は必ず拒否を返す。
"""

import json
import sys

# Claude Codeが付ける既知の入力項目。未知の項目は将来の版の意味を確認するまで拒否する。
KNOWN_FIELDS = frozenset({"command", "description", "timeout", "run_in_background", "dangerouslyDisableSandbox"})
# 1引数の上限(128KiB)より十分小さく保ち、実行時の不明な失敗を避ける。
MAXIMUM_COMMAND_BYTES = 100_000


def decide(decision, reason):
    sys.stdout.write(json.dumps({"hookSpecificOutput": {
        "hookEventName": "PreToolUse",
        "permissionDecision": decision,
        "permissionDecisionReason": reason,
    }}))
    sys.stdout.flush()


def _is_set(value):
    # 0や空文字はFalseと等しく比較されるため、None・Falseとの同一性で判定する。
    return value is not None and value is not False


def reason_to_deny(event):
    if not isinstance(event, dict) or event.get("hook_event_name") != "PreToolUse" \
            or event.get("tool_name") != "Bash":
        return "crdd_bash_isolation_input_invalid"
    tool_input = event.get("tool_input")
    if not isinstance(tool_input, dict) or not set(tool_input) <= KNOWN_FIELDS:
        return "crdd_bash_isolation_input_invalid"
    command = tool_input.get("command")
    if not isinstance(command, str) or not command or "\x00" in command:
        return "crdd_bash_isolation_input_invalid"
    if len(command.encode("utf-8")) > MAXIMUM_COMMAND_BYTES:
        return "crdd_bash_isolation_command_too_long"
    # 背景実行は次のツール呼出しと並行して作業領域を変えられるため許可しない。
    if _is_set(tool_input.get("run_in_background")):
        return "crdd_bash_isolation_background_not_allowed"
    if _is_set(tool_input.get("dangerouslyDisableSandbox")):
        return "crdd_bash_isolation_input_invalid"
    return None


def main():
    try:
        reason = reason_to_deny(json.load(sys.stdin))
        if reason is None:
            decide("allow", "crdd_bash_isolation_shell")
        else:
            decide("deny", reason)
    except Exception:
        decide("deny", "crdd_bash_isolation_unavailable")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
