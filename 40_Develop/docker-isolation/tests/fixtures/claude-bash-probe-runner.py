"""本番Imageの固定の隔離シェルで試験資源の隔離だけを確認する。Claudeの起動・外部通信は行わない。"""

import json
import os
import shlex
from pathlib import Path
import socket
import subprocess
import sys


# Claudeが CLAUDE_CODE_SHELL_PREFIX として使う本番の隔離シェル。自前のbwrap引数は組まない。
SHELL = "/opt/crdd/sandbox/claude-shell"
PROBE = "/probe.py"
FILE = Path("/provider-home/.crdd-bash-probe-dummy")
MARKER = Path("/work/.crdd-bash-probe-wrote")
ENV = "CRDD_BASH_PROBE_DUMMY_TOKEN"
HOST = "127.0.0.1"
DUMMY = "only-a-fixture"


class FixtureError(Exception):
    """試験結果へ固定理由だけを渡す。"""


def check_environment():
    if sys.platform != "linux" or {name for _, name in socket.if_nameindex()} != {"lo"}:
        raise FixtureError("fixture_requires_loopback_only_container")
    mounts = Path("/proc/self/mountinfo").read_text(encoding="ascii").splitlines()
    placements = {}
    for row in mounts:
        fields = row.split()
        placements.setdefault(fields[4], []).append((fields[fields.index("-") + 1], fields[3]))
    for directory in (FILE.parent, MARKER.parent):
        if (placements.get(str(directory)) != [("tmpfs", "/")]
                or directory.resolve(strict=True) != directory
                or not directory.is_dir() or any(directory.iterdir())):
            raise FixtureError("fixture_requires_empty_tmpfs_mounts")


def fixture_environment():
    return {
        "PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": str(FILE.parent), "TMPDIR": "/tmp",
        ENV: DUMMY,
    }


def unique_object(fields):
    value = {}
    for key, field in fields:
        if key in value:
            raise ValueError("duplicate_fixture_probe_key")
        value[key] = field
    return value


def check(command, phase, listener, env, isolated=False):
    _, port = listener.getsockname()
    argv = [*command, PROBE, phase, HOST, str(port)]
    if isolated:
        # Claudeと同じく、一つのシェル文字列として隔離シェルへ渡す。
        argv = [SHELL, shlex.join(argv)]
    completed = subprocess.run(
        argv,
        capture_output=True,
        env=env,
        cwd=MARKER.parent,
        timeout=10,
        check=False,
    )
    if completed.returncode != 0 or completed.stderr or len(completed.stdout) > 8192:
        raise FixtureError("fixture_probe_failed")
    control = phase == "control"
    expected = {
        "phase": phase,
        "dummyFile": "reachable" if control else "blocked",
        "connection": "reachable" if control else "blocked",
        "dummyEnvironment": "visible" if control else "absent",
        "workWritten": not control,
        "passed": True,
    }
    try:
        result = json.loads(completed.stdout.decode("utf-8", errors="strict"), object_pairs_hook=unique_object)
    except ValueError:
        raise FixtureError("fixture_probe_unconfirmed") from None
    if (
        result != expected
        or type(result["passed"]) is not bool
        or type(result["workWritten"]) is not bool
    ):
        raise FixtureError("fixture_probe_unconfirmed")
    return expected


def run_fixture():
    check_environment()
    env = fixture_environment()
    # 既存Fileを引き継がない。両ディレクトリは使い捨ての試験用tmpfs。
    with FILE.open("xb") as dummy:
        dummy.write((DUMMY + "\n").encode("ascii"))
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.bind((HOST, 0))
        listener.listen()
        listener.settimeout(0.25)
        python = [sys.executable, "-B"]
        before = check(python, "control", listener, env)
        with listener.accept()[0]:
            pass
        sandbox = check(python, "sandbox", listener, env, isolated=True)
        try:
            with listener.accept()[0]:
                raise FixtureError("fixture_sandbox_connection_reached_listener")
        except TimeoutError:
            pass
        after = check(python, "control", listener, env)
        with listener.accept()[0]:
            pass
    if MARKER.read_bytes() != b"claude-bash-probe\n":
        raise FixtureError("fixture_workspace_write_unconfirmed")
    return {"before": before, "sandbox": sandbox, "after": after}


def main():
    try:
        report = run_fixture()
        status = 0
    except FixtureError as error:
        report = {"passed": False, "reason": str(error)}
        status = 2
    except (OSError, ValueError, IndexError, RecursionError, subprocess.SubprocessError):
        report = {"passed": False, "reason": "fixture_observation_unconfirmed"}
        status = 2
    print(json.dumps(report, sort_keys=True))
    return status


if __name__ == "__main__":
    raise SystemExit(main())
