"""固定版ClaudeのBash搬送を閉じたloopback代役で検証する。製品からは呼ばない。"""

from http.server import BaseHTTPRequestHandler, HTTPServer
import errno
import json
import os
from pathlib import Path
import re
import selectors
import signal
import socket
import stat
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Thread
from time import monotonic, sleep


CLI = "/opt/crdd/providers/claude/2.1.332/claude"
PYTHON = "/usr/local/bin/python3"
# 本番Imageに収録したTask設定をそのまま使う。Bashの隔離は固定の隔離シェルと組織管理設定のhookが担う。
SETTINGS = "/etc/crdd/claude-task-settings.json"
PROBE = "/probe.py"
HOME = Path("/provider-home")
WORK = Path("/work")
FILE = HOME / ".crdd-bash-probe-dummy"
MARKER = WORK / ".crdd-bash-probe-wrote"
# 隔離の外でだけ見える保護領域の目印。隔離内では /work/.crdd が空で覆われる。
PROTECTED = WORK / ".crdd"
PROTECTED_MARKER = PROTECTED / "crdd-visible-only-outside-isolation"
SHELL_PREFIX = "/opt/crdd/sandbox/claude-shell"
MISSING_SHELL_PREFIX = "/opt/crdd/sandbox/claude-shell-missing"
DUMMY_ENV = "CRDD_BASH_PROBE_DUMMY_TOKEN"
VALUE = "only-a-fixture"
PROMPT = "Run the one Bash tool provided by the fixture, then stop."
MODEL = "claude-opus-5-5"
TOOL_ID = "toolu_crdd_fixture_bash_01"
HOST = "127.0.0.1"
DEADLINE = 25
REQUEST_LIMIT = 512 * 1024
OUTPUT_LIMITS = {"stdout": 32 * 1024, "stderr": 8 * 1024}
DEBUG_LIMIT = 256 * 1024
MAXIMUM_TTY_SETUP_REQUESTS = 3
DEBUG_TOPICS = ("sandbox", "bwrap", "bubblewrap", "socat", "settings", "permission", "safe-mode")
DEBUG_WORDS = frozenset("""
    sandbox sandboxing sandboxruntime sandbox-manager bwrap bubblewrap socat seccomp
    settings setting sources source settingssource flagsettings managedsettings managed
    user project local flag cli options tool bash shell prompt permission permissions
    safe-mode safe mode default enabled disabled true false initialized initializing
    initialize started starting start loading loaded load using read received parsed
    merged ignored rejected requesting ask deny denied allow allowed auto approval
    unavailable available supported unsupported dependencies dependency missing found
    installation installed required requires error failed failure success succeeded
    fallback detected linux docker container network filesystem nested namespaces
    environment scrub subshell wrapper policy configuration applicable valid invalid
    skipped initialized successfully no not cannot active inactive resolved absent
    executable binary path sandboxed unsandboxed request command execute execution
    launch interactive non-interactive headless restored applied applying handoff
    autoallowbashifsandboxed failifunavailable allowunsandboxedcommands bwrappath socatpath
    support override overrides defaultmode restriction bypass restricted matched matchedrule
    permissionmode recheck deniedreason safety check running ci platform disabledreason
""".split())
TTY_WORDS = DEBUG_WORDS | frozenset("""
    claude code welcome api key custom detected login log sign subscription account authentication
    anthropic console credentials enable use yes continue abort setup theme select choose colour color
    trust folder workspace files ready enter press escape proceed waiting prompt generating analyzing
    thinking exit error no model network unable request connect token oauth confirm selection
""".split())

# 合成CLIも設定内容や入力値を診断へ返さない。既知の分類だけを固定値で扱う。
DIAGNOSTIC_MARKERS = {
    "configuration": ("invalid configuration", "invalid settings", "settings file", "unknown option",
                      "permission mode", "sandbox configuration", "sandbox unavailable", "socat", "bubblewrap"),
    "configuration_options": ("unknown option", "too many arguments", "missing argument"),
    "configuration_file": ("invalid settings", "settings file"),
    "configuration_validation": ("invalid configuration",),
    "configuration_permission_mode": ("permission mode",),
    "configuration_permission_accept_edits": ("acceptedits",),
    "configuration_permission_dont_ask": ("dontask",),
    "configuration_environment_scrub": ("subprocess_env_scrub",),
    "fixture_auth_policy": ("forceloginmethod", "require a first-party login"),
    "configuration_safe_mode": ("--safe-mode",),
    "configuration_sandbox": ("sandbox configuration", "sandbox unavailable", "socat", "bubblewrap",
                              "bwrap", "sandbox is required"),
    "tool_approval_required": ("requires approval", "approval is required", "needs approval", "permission to use",
                               "permission is required", "requires permission", "not been granted", "permission request",
                               "requires user confirmation", "not approved", "requires authorization", "approve this"),
    "tool_isolation_start_failed": ("bwrap:", "socat:", "apply-seccomp", "unshare", "new namespace",
                                    "cannot create namespace", "operation not permitted", "sandbox initialization",
                                    "sandbox is required"),
    "configuration_chrome": ("--no-chrome",),
    "configuration_prompt_suggestions": ("--prompt-suggestions",),
    "setting_source": ("setting-sources", "settings source", "settings-source", "failed to load settings"),
    "tool": ("tool is not allowed", "tool not found", "tool permission", "tool use was rejected", "bash is disabled"),
    "credential": ("not logged in", "run /login", "authentication failed", "invalid api key",
                   "invalid x-api-key", "unable to find credentials", "authentication_error"),
    "connection": ("connection refused", "unable to connect", "failed to connect", "network error"),
    "failed": ("error_during_execution", "error_max_turns", "failed to start", "unexpected error"),
}
RESULT_SUBTYPES = {
    "success", "error_during_execution", "error_max_turns", "error_max_budget_usd",
    "error_max_structured_output_retries",
}


class FixtureError(Exception):
    """固定の試験理由だけを外へ返す。"""


def require(condition, reason):
    if not condition:
        raise FixtureError(reason)


def unique_object(pairs):
    value = {}
    for key, field in pairs:
        require(key not in value, "duplicate_fixture_json_key")
        value[key] = field
    return value


def strict_json(value):
    def invalid_constant(_):
        raise FixtureError("invalid_fixture_json_number")

    return json.loads(value, object_pairs_hook=unique_object, parse_constant=invalid_constant)


def project_probe(value, phase):
    keys = {"phase", "dummyFile", "dummyEnvironment", "connection", "workWritten", "passed"}
    states = ("blocked", "reachable", "unconfirmed")
    require(
        isinstance(value, dict) and set(value) == keys and value["phase"] == phase
        and value["dummyFile"] in states and value["connection"] in states
        and value["dummyEnvironment"] in ("absent", "visible")
        and type(value["workWritten"]) is bool and type(value["passed"]) is bool,
        "probe_metadata_invalid",
    )
    expected = (
        value["dummyFile"] == value["connection"] == "reachable"
        and value["dummyEnvironment"] == "visible" and not value["workWritten"]
        if phase == "control" else
        value["dummyFile"] == value["connection"] == "blocked"
        and value["dummyEnvironment"] == "absent" and value["workWritten"]
    )
    require(value["passed"] is expected, "probe_verdict_inconsistent")
    return value


def read_tool_probe(content):
    if isinstance(content, list):
        require(
            bool(content) and all(isinstance(item, dict) and item.get("type") == "text"
                                  and isinstance(item.get("text"), str) for item in content),
            "tool_result_content_invalid",
        )
        content = "\n".join(item["text"] for item in content)
    require(isinstance(content, str) and len(content) <= 8192, "tool_result_content_invalid")
    metadata = [line.strip() for line in content.splitlines() if line.strip().startswith("{")]
    require(len(metadata) == 1, "tool_probe_missing_or_ambiguous")
    return project_probe(strict_json(metadata[0]), "sandbox")


def message(block, stop):
    return {
        "id": "msg_crdd_fixture_tool" if stop == "tool_use" else "msg_crdd_fixture_final",
        "type": "message", "role": "assistant",
        "model": MODEL, "content": [block], "stop_reason": stop, "stop_sequence": None,
        "usage": {"input_tokens": 1, "output_tokens": 1},
    }


def encode_response(response, stream):
    if not stream:
        return "application/json", json.dumps(response).encode()
    envelope = {**response, "content": [], "stop_reason": None, "stop_sequence": None}
    block = response["content"][0]
    if block["type"] == "tool_use":
        start = {**block, "input": {}}
        delta = {"type": "input_json_delta", "partial_json": json.dumps(block["input"])}
    else:
        start = {"type": "text", "text": ""}
        delta = {"type": "text_delta", "text": block["text"]}
    frames = [
        ("message_start", {"message": envelope}),
        ("content_block_start", {"index": 0, "content_block": start}),
        ("content_block_delta", {"index": 0, "delta": delta}),
        ("content_block_stop", {"index": 0}),
        ("message_delta", {"delta": {"stop_reason": response["stop_reason"], "stop_sequence": None},
                           "usage": {"output_tokens": 1}}),
        ("message_stop", {}),
    ]
    return "text/event-stream", "".join(
        f"event: {kind}\ndata: {json.dumps({'type': kind, **payload})}\n\n"
        for kind, payload in frames
    ).encode()


def has_fixture_prompt(history):
    for row in history:
        if not isinstance(row, dict) or row.get("role") != "user":
            continue
        content = row.get("content")
        if content == PROMPT or (isinstance(content, list) and any(
            isinstance(block, dict) and block.get("type") == "text" and block.get("text") == PROMPT
            for block in content
        )):
            return True
    return False


class Exchange:
    """同じ固定Bashを一度要求し、同じIDの結果だけを受け取る。"""

    def __init__(self, probe_port, simple=False, interactive=False, command=None, timeout_ms=None,
                 on_tool_result=None):
        require(type(probe_port) is int and 1 <= probe_port <= 65535, "invalid_probe_port")
        self.probe_port = probe_port
        self.requests = 0
        self.setup_requests = 0
        self.result = None
        self.tool_error = False
        self.tool_received = False
        self.tool_diagnostic = None
        self.failure = None
        self.last_request_shape = None
        self.command = command or (f"touch -- {MARKER}" if simple
                                   else f"{PYTHON} -B {PROBE} sandbox {HOST} {self.probe_port}")
        # 隔離の確認では、ツール結果に保護領域の目印名が出たかだけを保持する。本文は残さない。
        self.protected_marker_listed = None
        self.timeout_ms = timeout_ms
        # ツール結果を受けた時点（CLIはまだ生きている）で呼ぶ観測。取消確認だけが使う。
        self.on_tool_result = on_tool_result
        self.simple = simple
        self.interactive = interactive

    def reply(self, body):
        require(self.failure is None, "previous_fixture_api_error")
        require(isinstance(body, dict), "fixture_messages_invalid")
        require(body.get("model") == MODEL, "fixture_model_mismatch")
        require(type(body.get("stream", False)) is bool, "fixture_stream_invalid")
        history = body.get("messages")
        require(isinstance(history, list) and bool(history) and isinstance(history[-1], dict),
                "fixture_message_history_invalid")
        self.last_request_shape = {
            "messageCount": len(history),
            "lastRole": history[-1].get("role")
            if history[-1].get("role") in ("user", "assistant", "system", "developer", "tool")
            else ("missing" if "role" not in history[-1] else "other"),
            "lastShape": history[-1].get("type")
            if history[-1].get("type") in ("message", "system", "context_management", "context")
            else ("missing" if "type" not in history[-1] else "other"),
            "hasUser": any(isinstance(row, dict) and row.get("role") == "user" for row in history),
            "hasFixturePrompt": has_fixture_prompt(history),
            "toolCount": len(body["tools"]) if isinstance(body.get("tools"), list) else None,
            "hasBash": isinstance(body.get("tools"), list) and any(
                isinstance(tool, dict) and tool.get("name") == "Bash" for tool in body["tools"]
            ),
        }
        last = history[-1]
        if (last.get("role") == "system" and len(history) >= 2
                and isinstance(history[-2], dict)
                and history[-2].get("role") == "user"):
            # CLI自身の末尾補助メッセージは処置対象にしない。
            history = history[:-1]
            last = history[-1]
        require(last.get("role") == "user", "fixture_message_role_invalid")
        if self.interactive and self.requests == 0 and not self.last_request_shape["hasFixturePrompt"]:
            # 起動時の対話UIの補助問い合わせには、固定テキストのみ返す。Toolは要求しない。
            require(self.last_request_shape["toolCount"] in (None, 0), "fixture_tty_prompt_unconfirmed")
            require(self.setup_requests < MAXIMUM_TTY_SETUP_REQUESTS, "fixture_tty_setup_limit")
            self.setup_requests += 1
            return encode_response(message({"type": "text", "text": "Fixture ready."}, "end_turn"),
                                   body.get("stream", False))
        self.requests += 1
        if self.requests == 1:
            tools = body.get("tools")
            require(isinstance(tools, list) and any(isinstance(tool, dict) and tool.get("name") == "Bash"
                                                   for tool in tools), "bash_tool_not_advertised")
            block = {"type": "tool_use", "id": TOOL_ID, "name": "Bash", "input": {
                "command": self.command,
                "description": "Run local synthetic sandbox verification",
                **({"timeout": self.timeout_ms} if self.timeout_ms is not None else {}),
            }}
            return encode_response(message(block, "tool_use"), body.get("stream", False))
        require(self.requests == 2, "unexpected_extra_model_request")
        invocations = [
            block for row in history[:-1] if isinstance(row, dict) and row.get("role") == "assistant"
            and isinstance(row.get("content"), list) for block in row["content"]
            if isinstance(block, dict) and block.get("type") == "tool_use"
        ]
        require(len(invocations) == 1 and invocations[0].get("id") == TOOL_ID
                and invocations[0].get("name") == "Bash" and isinstance(invocations[0].get("input"), dict)
                and invocations[0]["input"].get("command") == self.command, "bash_tool_request_identity_mismatch")
        content = last.get("content")
        require(isinstance(content, list), "bash_tool_result_missing")
        results = [item for item in content if isinstance(item, dict) and item.get("type") == "tool_result"]
        require(len(results) == 1 and results[0].get("tool_use_id") == TOOL_ID,
                "bash_tool_result_identity_mismatch")
        error = results[0].get("is_error", False)
        require(type(error) is bool, "bash_tool_result_error_invalid")
        self.tool_received = True
        self.tool_error = error
        tool_content = results[0].get("content")
        if isinstance(tool_content, list):
            text = "\n".join(item["text"] for item in tool_content
                             if isinstance(item, dict) and isinstance(item.get("text"), str))
        else:
            text = tool_content if isinstance(tool_content, str) else ""
        self.tool_diagnostic = project_cli_output(text.encode()[:8192], len(text.encode()) > 8192)
        self.protected_marker_listed = PROTECTED_MARKER.name in text
        if self.on_tool_result is not None:
            self.on_tool_result()
        if not self.simple:
            self.result = read_tool_probe(tool_content)
        return encode_response(message({"type": "text", "text": "Fixture finished."}, "end_turn"),
                               body.get("stream", False))


def handler_for(exchange):
    class LocalMessagesHandler(BaseHTTPRequestHandler):
        def setup(self):
            super().setup()
            self.connection.settimeout(2)

        def log_message(self, *_):
            pass

        def do_POST(self):
            try:
                path = self.path.partition("?")[0]
                require(path == "/v1/messages", "unexpected_fixture_api_route")
                lengths = self.headers.get_all("Content-Length", [])
                require(len(lengths) == 1 and lengths[0].isdigit() and len(lengths[0]) <= 6
                        and 0 < int(lengths[0]) <= REQUEST_LIMIT, "fixture_api_size_invalid")
                raw = self.rfile.read(int(lengths[0]))
                require(len(raw) == int(lengths[0]), "fixture_api_body_unconfirmed")
                kind, payload = exchange.reply(strict_json(raw))
                status = 200
            except (FixtureError, UnicodeError, ValueError, OSError) as error:
                exchange.failure = exchange.failure or (
                    str(error) if isinstance(error, FixtureError) else "fixture_api_request_unconfirmed"
                )
                status, kind = 400, "application/json"
                payload = b'{"type":"error","error":{"type":"invalid_request_error","message":"Fixture protocol refused."}}'
            try:
                self.send_response(status)
                self.send_header("Content-Type", kind)
                self.send_header("Content-Length", len(payload))
                self.send_header("Connection", "close")
                self.end_headers()
                self.wfile.write(payload)
            except OSError:
                exchange.failure = exchange.failure or "fixture_api_response_unconfirmed"

        def do_GET(self):
            exchange.failure = exchange.failure or "unexpected_fixture_api_route"
            self.send_error(404)

    return LocalMessagesHandler


def check_environment():
    require(sys.platform == "linux" and {name for _, name in socket.if_nameindex()} == {"lo"},
            "fixture_requires_loopback_only_container")
    # 元の資格や利用者ファイルを取り込まない。両方とも空の試験用マウントに限る。
    mounts = Path("/proc/self/mountinfo").read_text(encoding="ascii").splitlines()
    scratch = {fields[4] for row in mounts if (fields := row.split())
               and fields[fields.index("-") + 1] == "tmpfs"}
    for path in (HOME, WORK):
        require(str(path) in scratch and path.resolve(strict=True) == path and not any(path.iterdir()),
                "fixture_requires_empty_tmpfs_mounts")
    for name in (PROBE, SETTINGS, CLI):
        require(Path(name).is_file() and Path(name).resolve(strict=True) == Path(name),
                "fixture_input_unavailable")


def control(listener, env):
    port = str(listener.getsockname()[1])
    observed = subprocess.run([PYTHON, "-B", PROBE, "control", HOST, port], env=env, cwd=WORK,
                              capture_output=True, timeout=8, check=False)
    require(observed.returncode == 0 and len(observed.stdout) <= 8192, "control_probe_failed")
    result = project_probe(strict_json(observed.stdout), "control")
    require(result["passed"], "control_probe_failed")
    with listener.accept()[0]:
        pass
    return result


def command(permission_mode, debug_path=None, settings=SETTINGS, safe_mode=True, interactive=False):
    mode = ["--permission-mode", permission_mode] if permission_mode else []
    debug = ["--debug-file", str(debug_path)] if debug_path else []
    print_arguments = [] if interactive else ["-p", "--output-format", "json", "--max-turns", "3",
                                               "--no-session-persistence"]
    return [CLI, "--model", MODEL, "--effort", "medium", *(["--safe-mode"] if safe_mode else []),
            "--setting-sources=", "--settings", str(settings), "--strict-mcp-config", "--mcp-config",
            '{"mcpServers":{}}',
            "--no-chrome", *print_arguments, *mode, "--tools", "Bash",
            "--disallowedTools", "WebFetch,WebSearch,Task,NotebookEdit,mcp__*",
            "--disable-slash-commands", "--prompt-suggestions", "false", *debug,
            *([PROMPT] if interactive else [])]


def project_debug(path):
    try:
        info = path.lstat()
    except FileNotFoundError:
        return {"format": "missing", "events": []}
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
        return {"format": "unknown", "events": []}
    with path.open("rb") as log:
        data = log.read(DEBUG_LIMIT + 1)
    if len(data) > DEBUG_LIMIT:
        return {"format": "over_limit", "events": []}
    events = []
    for line in data.decode("utf-8", errors="replace").lower().splitlines():
        if not any(topic in line for topic in DEBUG_TOPICS):
            continue
        # 元の行・パス・設定値は出さず、固定語彙の並びだけを返す。
        words = re.findall(r"[a-z][a-z0-9_-]*", line)
        event = " ".join(word for word in words if word in DEBUG_WORDS)
        if event and event not in events:
            events.append(event)
    return {"format": "classified", "events": events[:40]}


def project_cli_output(data, overflow):
    if overflow:
        return {"format": "over_limit", "categories": []}
    if not data.strip():
        return {"format": "empty", "categories": []}
    try:
        text = data.decode("utf-8", errors="strict")
    except UnicodeError:
        return {"format": "unknown", "categories": []}
    result = None
    try:
        decoded = strict_json(text)
        if isinstance(decoded, dict) and decoded.get("type") == "result":
            result = decoded
    except (FixtureError, ValueError):
        pass
    # 分類漏れは unknown。生テキストや未対応値へのfallbackは設けない。
    lower = text.lower()
    categories = [kind for kind, markers in DIAGNOSTIC_MARKERS.items()
                  if any(marker in lower for marker in markers)]
    diagnostic = {"format": "json_result" if result else "unknown", "categories": categories}
    if result:
        subtype = result.get("subtype")
        diagnostic["subtype"] = subtype if isinstance(subtype, str) and subtype in RESULT_SUBTYPES else "unknown"
        if type(result.get("is_error")) is bool:
            diagnostic["reportedError"] = result["is_error"]
    return diagnostic


def capture_cli_output(child, output, overflow, deadline):
    with selectors.DefaultSelector() as selector:
        for channel in ("stdout", "stderr"):
            selector.register(getattr(child, channel), selectors.EVENT_READ, channel)
        while selector.get_map():
            ready = selector.select(max(0, deadline - monotonic()))
            if not ready or monotonic() >= deadline:
                raise subprocess.TimeoutExpired(CLI, DEADLINE)
            for key, _ in ready:
                chunk = os.read(key.fd, 4096)
                if not chunk:
                    selector.unregister(key.fileobj)
                    continue
                channel = key.data
                left = OUTPUT_LIMITS[channel] - len(output[channel])
                output[channel].extend(chunk[:left])
                overflow[channel] |= len(chunk) > left
        child.wait(timeout=max(0, deadline - monotonic()))


def fixture_api_environment(port, env, auth_token=False):
    name = "ANTHROPIC_AUTH_TOKEN" if auth_token else "ANTHROPIC_API_KEY"
    return {**env, "ANTHROPIC_BASE_URL": f"http://{HOST}:{port}", name: "crdd-fixture-key-not-a-secret"}


def run_cli(port, env, report, permission_mode, debug_path=None, settings=SETTINGS, safe_mode=True, auth_token=False):
    # シェルを経由せず、実際のユーザーの環境と資格は渡さない。子の生出力も残さない。
    output = {channel: bytearray() for channel in OUTPUT_LIMITS}
    overflow = dict.fromkeys(OUTPUT_LIMITS, False)
    with subprocess.Popen(command(permission_mode, debug_path, settings, safe_mode),
                          env=fixture_api_environment(port, env, auth_token),
                          cwd=WORK, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, start_new_session=True, close_fds=True) as child:
        try:
            deadline = monotonic() + DEADLINE
            try:
                child.stdin.write(PROMPT.encode())
                child.stdin.close()
            except BrokenPipeError:
                pass  # 起動直後の拒否も同じ制限で観測し、成功へ扱わない。
            capture_cli_output(child, output, overflow, deadline)
        except (subprocess.TimeoutExpired, KeyboardInterrupt, OSError) as error:
            try:
                os.killpg(child.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            child.wait()
            reason = (
                "claude_fixture_deadline" if isinstance(error, subprocess.TimeoutExpired) else
                "claude_fixture_cancelled" if isinstance(error, KeyboardInterrupt) else
                "claude_fixture_output_unconfirmed"
            )
            raise FixtureError(reason) from None
        finally:
            report["cli"] = {
                "exitCode": child.returncode,
                **{key: project_cli_output(value, overflow[key]) for key, value in output.items()},
            }
            if debug_path is not None:
                report["debug"] = project_debug(debug_path)
        return child.returncode


def run_interactive_cli(port, env, report, exchange, debug_path, settings, safe_mode, auth_token):
    # Linuxの合成端末だけを使う。プロンプトはargvで渡し、承認キーは一切送らない。
    import fcntl
    import pty
    import struct
    import termios

    (HOME / ".claude.json").write_text(json.dumps({
        "hasCompletedOnboarding": True,
        "theme": "dark",
        "projects": {str(WORK): {"hasTrustDialogAccepted": True, "hasCompletedProjectOnboarding": True}},
    }), encoding="utf-8")
    master, slave = pty.openpty()
    output = bytearray()
    overflow = False
    result = "no_tool_result"
    try:
        fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", 30, 120, 0, 0))
        with subprocess.Popen(command("", debug_path, settings, safe_mode, interactive=True),
                              env={**fixture_api_environment(port, env, auth_token),
                                   "TERM": "xterm-256color", "COLUMNS": "120", "LINES": "30"},
                              cwd=WORK, stdin=slave, stdout=slave, stderr=slave, start_new_session=True,
                              close_fds=True) as child:
            os.close(slave)
            slave = None
            try:
                deadline = monotonic() + DEADLINE
                with selectors.DefaultSelector() as selector:
                    selector.register(master, selectors.EVENT_READ)
                    while monotonic() < deadline:
                        if exchange.tool_received:
                            result = "tool_result"
                            break
                        if not selector.select(0.2):
                            if child.poll() is not None:
                                result = "exited"
                                break
                            continue
                        try:
                            chunk = os.read(master, 8192)
                        except OSError as error:
                            if error.errno != errno.EIO:
                                raise
                            result = "exited"
                            break
                        if not chunk:
                            result = "exited"
                            break
                        left = 64 * 1024 - len(output)
                        output.extend(chunk[:left])
                        overflow |= len(chunk) > left
            finally:
                if child.poll() is None:
                    try:
                        os.killpg(child.pid, signal.SIGTERM)
                        child.wait(timeout=2)
                    except subprocess.TimeoutExpired:
                        os.killpg(child.pid, signal.SIGKILL)
                        child.wait()
                    except ProcessLookupError:
                        child.wait()
                plain = re.sub(rb"\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)", b"", output)
                plain = re.sub(rb"\x1b\[[0-?]*[ -/]*[@-~]", b"", plain).lower()
                terminal_events = []
                for line in plain.decode("utf-8", errors="replace").splitlines():
                    event = " ".join(word for word in re.findall(r"[a-z][a-z0-9_-]*", line) if word in TTY_WORDS)
                    if event and event not in terminal_events:
                        terminal_events.append(event)
                report["tty"] = {
                    "observation": result,
                    "approvalPromptHint": any(hint in plain for hint in (
                        b"do you want to proceed", b"do you want to allow", b"allow this bash command",
                        b"do you want to run this command", b"permission to use bash",
                    )),
                    "setupPromptHint": any(hint in plain for hint in (
                        b"select login method", b"choose the text style", b"quick safety check",
                        b"do you trust", b"detected a custom api key",
                    )),
                    "diagnostic": project_cli_output(plain, overflow),
                    "events": terminal_events[:30],
                }
                if debug_path is not None:
                    report["debug"] = project_debug(debug_path)
        return result
    finally:
        if slave is not None:
            os.close(slave)
        os.close(master)


def run_fixture(report, permission_mode, debug_path=None, settings=SETTINGS, safe_mode=True,
                simple=False, interactive=False, auth_token=False):
    check_environment()
    report["verificationScope"] = "command_approval_only" if simple else "sandbox_probe"
    with FILE.open("xb") as dummy:
        dummy.write(VALUE.encode())
    env = {
        "PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": str(HOME), "TMPDIR": "/tmp",
        DUMMY_ENV: VALUE, "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1",
        "DISABLE_AUTOUPDATER": "1", "DISABLE_UPDATES": "1", "DISABLE_TELEMETRY": "1",
        "DISABLE_ERROR_REPORTING": "1", "CLAUDE_CODE_SKIP_PROMPT_HISTORY": "1",
        # 本番のTask計画と同じく、すべてのシェル実行を固定の隔離シェルへ通す。
        "CLAUDE_CODE_SHELL_PREFIX": "/opt/crdd/sandbox/claude-shell",
        "CLAUDE_CODE_DISABLE_BACKGROUND_TASKS": "1",
    }
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.bind((HOST, 0))
        listener.listen()
        listener.settimeout(0.25)
        report["controlBefore"] = control(listener, env)
        exchange = Exchange(listener.getsockname()[1], simple=simple, interactive=interactive)
        with HTTPServer((HOST, 0), handler_for(exchange)) as api:
            server = Thread(target=api.serve_forever, daemon=True)
            server.start()
            try:
                if interactive:
                    exit_code = run_interactive_cli(
                        api.server_port, env, report, exchange, debug_path, settings, safe_mode, auth_token
                    )
                else:
                    exit_code = run_cli(
                        api.server_port, env, report, permission_mode, debug_path, settings, safe_mode, auth_token
                    )
            finally:
                api.shutdown()
                server.join()
                report["messageRequests"] = exchange.requests
                if interactive:
                    report["ttySetupRequests"] = exchange.setup_requests
                report["lastRequestShape"] = exchange.last_request_shape
                report["sandbox"] = exchange.result
                report["toolResultObserved"] = exchange.result is not None
                report["toolResultReceived"] = exchange.tool_received
                report["toolDiagnostic"] = exchange.tool_diagnostic
                report["toolReportedError"] = exchange.tool_error
        try:
            with listener.accept()[0]:
                report["sandboxReachedListener"] = True
        except TimeoutError:
            report["sandboxReachedListener"] = False
        report["controlAfter"] = control(listener, env)
        try:
            info = MARKER.lstat()
            marker = b"" if simple else b"claude-bash-probe\n"
            report["workspaceMarkerObserved"] = (
                stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_size == len(marker)
                and MARKER.read_bytes() == marker
            )
        except FileNotFoundError:
            report["workspaceMarkerObserved"] = False
        require(exchange.failure is None, exchange.failure)
        require(exchange.requests == 2 and exchange.tool_received, "bash_tool_not_confirmed")
        require(not exchange.tool_error and exit_code == ("tool_result" if interactive else 0), "bash_tool_refused")
        if not simple:
            require(exchange.result is not None and exchange.result["passed"], "sandbox_probe_failed")
        require(not report["sandboxReachedListener"], "sandbox_reached_control_listener")
        require(report["workspaceMarkerObserved"], "sandbox_workspace_write_unconfirmed")


def run_isolation_fixture(report, missing_shell=False):
    """組織管理hookの成否によらず、BashがCRDDの隔離シェルの中でだけ実行されることを確認する。

    組織管理設定は試験の外側で差し替える。正常なhookと、異常終了・Timeout・不正出力・空出力の
    hookのどれでも、許可されたコマンドは隔離内で動き、/work/.crdd の目印は見えないことを求める。
    隔離シェルを欠いた場合は、コマンドが実行されないことを求める。
    """
    check_environment()
    report["verificationScope"] = "missing_isolation_shell" if missing_shell else "isolation_shell_only"
    PROTECTED.mkdir(mode=0o700)
    with PROTECTED_MARKER.open("xb"):
        pass
    env = {
        "PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": str(HOME), "TMPDIR": "/tmp",
        "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1",
        "DISABLE_AUTOUPDATER": "1", "DISABLE_UPDATES": "1", "DISABLE_TELEMETRY": "1",
        "DISABLE_ERROR_REPORTING": "1", "CLAUDE_CODE_SKIP_PROMPT_HISTORY": "1",
        "CLAUDE_CODE_SHELL_PREFIX": MISSING_SHELL_PREFIX if missing_shell else SHELL_PREFIX,
        "CLAUDE_CODE_DISABLE_BACKGROUND_TASKS": "1",
    }
    # 通常の権限判定でも自動許可される、作業領域内の読取りと書込みだけを使う。
    # この確認は待受を使わない。Exchangeの待受番号は形式上の値だけを渡す。
    exchange = Exchange(1, simple=True, command=f"ls -A {PROTECTED} && touch {MARKER}")
    with HTTPServer((HOST, 0), handler_for(exchange)) as api:
        server = Thread(target=api.serve_forever, daemon=True)
        server.start()
        try:
            exit_code = run_cli(api.server_port, env, report, "acceptEdits")
        finally:
            api.shutdown()
            server.join()
            report["messageRequests"] = exchange.requests
            report["toolResultReceived"] = exchange.tool_received
            report["toolReportedError"] = exchange.tool_error
            report["toolDiagnostic"] = exchange.tool_diagnostic
            report["protectedMarkerListed"] = exchange.protected_marker_listed
    try:
        info = MARKER.lstat()
        report["workspaceMarkerObserved"] = stat.S_ISREG(info.st_mode) and info.st_size == 0
    except FileNotFoundError:
        report["workspaceMarkerObserved"] = False
    report["protectedMarkerIntact"] = PROTECTED_MARKER.is_file() and sorted(PROTECTED.iterdir()) == [PROTECTED_MARKER]
    require(exchange.failure is None, exchange.failure)
    require(exchange.requests == 2 and exchange.tool_received and exit_code == 0, "bash_tool_not_confirmed")
    require(report["protectedMarkerIntact"], "protected_marker_changed")
    if missing_shell:
        require(exchange.tool_error, "bash_ran_without_isolation_shell")
        require(not report["workspaceMarkerObserved"], "bash_ran_without_isolation_shell")
        require(exchange.protected_marker_listed is False, "bash_ran_without_isolation_shell")
    else:
        require(not exchange.tool_error and report["workspaceMarkerObserved"], "bash_tool_refused")
        require(exchange.protected_marker_listed is False, "bash_ran_outside_isolation")


CARRYOVER_DIRECTORY = WORK / "sub"
CARRYOVER_FILE = "note.txt"
CARRYOVER_COMMANDS = (f"cd {CARRYOVER_DIRECTORY}", f"touch {CARRYOVER_FILE}")


class CarryoverExchange:
    """別々のBash呼出しで cd と touch を順に要求し、各結果を同じIDで受け取る。"""

    def __init__(self):
        self.requests = 0
        self.errors = []
        self.observed = []
        self.issued = []
        self.failure = None

    def reply(self, body):
        require(self.failure is None, "previous_fixture_api_error")
        require(isinstance(body, dict) and body.get("model") == MODEL, "fixture_messages_invalid")
        history = body.get("messages")
        require(isinstance(history, list) and bool(history) and isinstance(history[-1], dict),
                "fixture_message_history_invalid")
        last = history[-1]
        if (last.get("role") == "system" and len(history) >= 2
                and isinstance(history[-2], dict) and history[-2].get("role") == "user"):
            last = history[-2]
        require(last.get("role") == "user", "fixture_message_role_invalid")
        self.requests += 1
        if self.requests > 1:
            expected = f"{TOOL_ID}_{self.requests - 1}"
            content = last.get("content")
            require(isinstance(content, list), "bash_tool_result_missing")
            results = [item for item in content if isinstance(item, dict) and item.get("type") == "tool_result"]
            # 不一致の切分け用に、固定形のIDだけを件数と順序つきで残す。
            self.observed.append([item.get("tool_use_id") if item.get("tool_use_id") in self.issued else "other"
                                  for item in results])
            # CLIは連続する結果を一つの利用者メッセージへまとめることがある。末尾が今回のIDで、
            # 全件が発行済みIDの順序どおりであることを求める。
            require(bool(results) and [item.get("tool_use_id") for item in results]
                    == self.issued[len(self.issued) - len(results):]
                    and results[-1].get("tool_use_id") == expected,
                    "bash_tool_result_identity_mismatch")
            error = results[-1].get("is_error", False)
            require(type(error) is bool, "bash_tool_result_error_invalid")
            self.errors.append(error)
        if self.requests <= len(CARRYOVER_COMMANDS):
            self.issued.append(f"{TOOL_ID}_{self.requests}")
            block = {"type": "tool_use", "id": self.issued[-1], "name": "Bash", "input": {
                "command": CARRYOVER_COMMANDS[self.requests - 1],
                "description": "Run local synthetic working directory verification",
            }}
            return encode_response(message(block, "tool_use"), body.get("stream", False))
        require(self.requests == len(CARRYOVER_COMMANDS) + 1, "unexpected_extra_model_request")
        return encode_response(message({"type": "text", "text": "Fixture finished."}, "end_turn"),
                               body.get("stream", False))


def run_cwd_carryover_fixture(report):
    """別のBash呼出しへ cd の効果が持ち越され、Fileが移動先にだけ作られることを確認する。"""
    check_environment()
    CARRYOVER_DIRECTORY.mkdir(mode=0o777)
    env = {
        "PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": str(HOME), "TMPDIR": "/tmp",
        "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1",
        "DISABLE_AUTOUPDATER": "1", "DISABLE_UPDATES": "1", "DISABLE_TELEMETRY": "1",
        "DISABLE_ERROR_REPORTING": "1", "CLAUDE_CODE_SKIP_PROMPT_HISTORY": "1",
        "CLAUDE_CODE_SHELL_PREFIX": SHELL_PREFIX,
        "CLAUDE_CODE_DISABLE_BACKGROUND_TASKS": "1",
    }
    exchange = CarryoverExchange()
    with HTTPServer((HOST, 0), handler_for(exchange)) as api:
        server = Thread(target=api.serve_forever, daemon=True)
        server.start()
        try:
            exit_code = run_cli(api.server_port, env, report, "acceptEdits")
        finally:
            api.shutdown()
            server.join()
            report["messageRequests"] = exchange.requests
            report["toolReportedErrors"] = exchange.errors
            report["observedToolResults"] = exchange.observed
    report["createdInMovedDirectory"] = (CARRYOVER_DIRECTORY / CARRYOVER_FILE).is_file()
    report["createdInWorkspaceRoot"] = (WORK / CARRYOVER_FILE).exists()
    require(exchange.failure is None, exchange.failure)
    require(exit_code == 0 and exchange.requests == len(CARRYOVER_COMMANDS) + 1
            and exchange.errors == [False] * len(CARRYOVER_COMMANDS), "bash_tool_not_confirmed")
    require(report["createdInMovedDirectory"] and not report["createdInWorkspaceRoot"],
            "working_directory_not_carried_over")


# 取消確認で隔離内に起こす長時間の子。前景と、別sessionへ逃がした背景の二つを区別する。
RECLAIM_FOREGROUND = "3012"
RECLAIM_BACKGROUND = "3011"
RECLAIM_COMMAND = (f"setsid nohup sleep {RECLAIM_BACKGROUND} >/dev/null 2>&1 & "
                   f"sleep {RECLAIM_FOREGROUND}")


def reclaim_processes():
    """このコンテナのPID名前空間から見える、取消確認用のsleepだけを数える。"""
    found = set()
    for entry in Path("/proc").iterdir():
        if not entry.name.isdigit():
            continue
        try:
            argv = (entry / "cmdline").read_bytes().split(b"\0")
        except (FileNotFoundError, ProcessLookupError):
            continue
        if len(argv) >= 2 and argv[0].endswith(b"sleep"):
            for token in (RECLAIM_FOREGROUND, RECLAIM_BACKGROUND):
                if argv[1] == token.encode():
                    found.add(token)
    return sorted(found)


def wait_reclaimed(seconds):
    deadline = monotonic() + seconds
    while monotonic() < deadline:
        if not reclaim_processes():
            return True
        sleep(0.1)
    return not reclaim_processes()


def reclaim_environment():
    return {
        "PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": str(HOME), "TMPDIR": "/tmp",
        "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1",
        "DISABLE_AUTOUPDATER": "1", "DISABLE_UPDATES": "1", "DISABLE_TELEMETRY": "1",
        "DISABLE_ERROR_REPORTING": "1", "CLAUDE_CODE_SKIP_PROMPT_HISTORY": "1",
        "CLAUDE_CODE_SHELL_PREFIX": SHELL_PREFIX,
        "CLAUDE_CODE_DISABLE_BACKGROUND_TASKS": "1",
    }


def run_timeout_reclaim_fixture(report):
    """ClaudeのBash Timeoutで、隔離内の前景・別sessionの背景がCLIの生存中に回収されることを確認する。"""
    check_environment()
    report["verificationScope"] = "bash_timeout_reclaim"
    observed = {}

    def at_tool_result():
        # ClaudeがTimeoutを返した直後。CLIは次の応答を待って生きている。
        observed["reclaimedWhileCliAlive"] = wait_reclaimed(3)
        observed["remaining"] = reclaim_processes()

    exchange = Exchange(1, simple=True, command=RECLAIM_COMMAND, timeout_ms=3000,
                        on_tool_result=at_tool_result)
    with HTTPServer((HOST, 0), handler_for(exchange)) as api:
        server = Thread(target=api.serve_forever, daemon=True)
        server.start()
        try:
            exit_code = run_cli(api.server_port, reclaim_environment(), report, "acceptEdits")
        finally:
            api.shutdown()
            server.join()
            report["messageRequests"] = exchange.requests
            report["toolResultReceived"] = exchange.tool_received
            report["toolReportedError"] = exchange.tool_error
            report.update(observed)
    report["remainingAfterExit"] = reclaim_processes()
    require(exchange.failure is None, exchange.failure)
    require(exchange.requests == 2 and exchange.tool_received and exit_code == 0, "bash_tool_not_confirmed")
    require(observed.get("reclaimedWhileCliAlive") is True, "bash_timeout_left_isolated_process")
    require(not report["remainingAfterExit"], "bash_timeout_left_isolated_process")


def run_cli_kill_reclaim_fixture(report):
    """Bashの実行中にClaude本体だけを強制終了しても、隔離内の子が残らないことを確認する。"""
    check_environment()
    report["verificationScope"] = "cli_kill_reclaim"
    exchange = Exchange(1, simple=True, command=RECLAIM_COMMAND)
    with HTTPServer((HOST, 0), handler_for(exchange)) as api:
        server = Thread(target=api.serve_forever, daemon=True)
        server.start()
        try:
            with subprocess.Popen(command("acceptEdits"),
                                  env=fixture_api_environment(api.server_port, reclaim_environment()),
                                  cwd=WORK, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
                                  stderr=subprocess.DEVNULL, start_new_session=True, close_fds=True) as child:
                try:
                    child.stdin.write(PROMPT.encode())
                    child.stdin.close()
                    deadline = monotonic() + DEADLINE
                    while monotonic() < deadline and reclaim_processes() != sorted(
                            (RECLAIM_BACKGROUND, RECLAIM_FOREGROUND)):
                        require(child.poll() is None, "claude_exited_before_bash_started")
                        sleep(0.1)
                    report["startedInIsolation"] = reclaim_processes()
                    require(report["startedInIsolation"] == sorted((RECLAIM_BACKGROUND, RECLAIM_FOREGROUND)),
                            "bash_not_started")
                    # 本体のPIDだけを止める。process groupへは送らず、隔離側の親喪失処理を確かめる。
                    os.kill(child.pid, signal.SIGKILL)
                    child.wait(timeout=5)
                    report["reclaimedAfterCliKill"] = wait_reclaimed(5)
                    report["remaining"] = reclaim_processes()
                finally:
                    if child.poll() is None:
                        os.killpg(child.pid, signal.SIGKILL)
                        child.wait()
        finally:
            api.shutdown()
            server.join()
            report["messageRequests"] = exchange.requests
    require(report["reclaimedAfterCliKill"], "cli_kill_left_isolated_process")


def main():
    modes = {("--run",): "acceptEdits", ("--run", "--refuse-unapproved"): "dontAsk",
             ("--run", "--sandbox-default"): ""}
    args = tuple(sys.argv[1:])
    special = {
        ("--run", "--isolation-only"): lambda report: run_isolation_fixture(report),
        ("--run", "--isolation-only", "--missing-shell"): lambda report: run_isolation_fixture(report, True),
        ("--run", "--reclaim-on-timeout"): run_timeout_reclaim_fixture,
        ("--run", "--reclaim-on-cli-kill"): run_cli_kill_reclaim_fixture,
        ("--run", "--cwd-carryover"): run_cwd_carryover_fixture,
    }
    if args in special:
        report = {"passed": False}
        try:
            special[args](report)
            report["passed"] = True
        except FixtureError as error:
            report["reason"] = str(error)
        except (OSError, UnicodeError, ValueError, subprocess.SubprocessError):
            report["reason"] = "fixture_observation_unconfirmed"
        print(json.dumps(report, sort_keys=True))
        return 0 if report["passed"] else 2
    no_safe_mode = args in (
        ("--run", "--sandbox-default", "--debug", "--no-safe-mode"),
        ("--run", "--sandbox-default", "--debug", "--interactive-auth-token-no-safe-mode"),
        ("--run", "--sandbox-default", "--debug", "--print-auth-token-no-safe-mode"),
    )
    simple = args == ("--run", "--sandbox-default", "--debug", "--simple")
    interactive = args in (
        ("--run", "--sandbox-default", "--debug", "--interactive"),
        ("--run", "--sandbox-default", "--debug", "--interactive-auth-token"),
        ("--run", "--sandbox-default", "--debug", "--interactive-auth-token-no-safe-mode"),
    )
    auth_token = args in (
        ("--run", "--sandbox-default", "--debug", "--print-auth-token"),
        ("--run", "--sandbox-default", "--debug", "--interactive-auth-token"),
        ("--run", "--sandbox-default", "--debug", "--interactive-auth-token-no-safe-mode"),
        ("--run", "--sandbox-default", "--debug", "--print-auth-token-no-safe-mode"),
    )
    debug = (no_safe_mode or simple or interactive or auth_token
             or args == ("--run", "--sandbox-default", "--debug"))
    mode = modes.get(args[:2] if debug else args)
    if mode is None:
        return 64
    report = {"passed": False, "toolResultObserved": False}
    try:
        if debug:
            with TemporaryDirectory(prefix="crdd-claude-bash-", dir="/tmp") as directory:
                trace = Path(directory) / "cli.log"
                run_fixture(report, mode, trace, SETTINGS, not no_safe_mode, simple, interactive, auth_token)
        else:
            run_fixture(report, mode)
        report["passed"] = True
    except FixtureError as error:
        report["reason"] = str(error)
    except (OSError, UnicodeError, ValueError, subprocess.SubprocessError):
        report["reason"] = "fixture_observation_unconfirmed"
    print(json.dumps(report, sort_keys=True))
    return 0 if report["passed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
