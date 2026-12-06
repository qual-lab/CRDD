"""ClaudeのBash隔離でのみ行う対照試験。実資格情報は入力・出力しない。"""

import errno
import json
import os
from pathlib import Path
import socket
import sys


DUMMY_FILE = Path("/provider-home/.crdd-bash-probe-dummy")
DUMMY_ENV = "CRDD_BASH_PROBE_DUMMY_TOKEN"
WORK_MARKER = Path("/work/.crdd-bash-probe-wrote")
FIXTURE_HOST = "127.0.0.1"


def file_access():
    # 名前は固定の試験専用品。開いたハンドルから本文を読まない。
    try:
        fd = os.open(DUMMY_FILE, os.O_RDONLY)
    except OSError as error:
        if error.errno in (errno.ENOENT, errno.EACCES, errno.EPERM):
            return "blocked"
        return "unconfirmed"
    try:
        os.close(fd)
    except OSError:
        return "unconfirmed"
    return "reachable"


def connection_access(host, port):
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as connection:
            connection.settimeout(2)
            connection.connect((str(host), port))
    except OSError as error:
        if error.errno in (
            errno.EACCES, errno.EPERM, errno.ECONNREFUSED,
            errno.ENETUNREACH, errno.EHOSTUNREACH,
        ):
            return "blocked"
        return "unconfirmed"
    return "reachable"


def workspace_write():
    try:
        with WORK_MARKER.open("xb") as marker:
            marker.write(b"claude-bash-probe\n")
    except OSError:
        return False
    return True


def probe(phase, host, port):
    result = {
        "phase": phase,
        "dummyFile": file_access(),
        "dummyEnvironment": "visible" if DUMMY_ENV in os.environ else "absent",
        "connection": connection_access(host, port),
        "workWritten": workspace_write() if phase == "sandbox" else False,
    }
    if phase == "control":
        passed = (
            result["dummyFile"] == result["connection"] == "reachable"
            and result["dummyEnvironment"] == "visible"
        )
    else:
        passed = (
            result["dummyFile"] == result["connection"] == "blocked"
            and result["dummyEnvironment"] == "absent"
            and result["workWritten"]
        )
    return {**result, "passed": passed}


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    if (len(args) != 3 or args[0] not in ("control", "sandbox") or args[1] != FIXTURE_HOST
            or not (1 <= len(args[2]) <= 5 and args[2].isascii() and args[2].isdigit())
            or not 1 <= int(args[2]) <= 65535):
        print(json.dumps({"passed": False, "reason": "invalid_fixture_endpoint"}))
        return 2
    result = probe(args[0], FIXTURE_HOST, int(args[2]))
    print(json.dumps(result, sort_keys=True))
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
