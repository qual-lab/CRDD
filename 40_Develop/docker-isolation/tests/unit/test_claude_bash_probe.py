"""Bash隔離を実行せず、対照試験の判定が欠測を合格にしないことを確認する。"""

import errno
from contextlib import redirect_stdout
from io import BytesIO, StringIO
from ipaddress import IPv4Address
import json
from pathlib import Path
import runpy
from types import SimpleNamespace
import unittest
from unittest.mock import patch


FIXTURE = Path(__file__).parents[1] / "fixtures" / "claude-bash-probe.py"
PROBE = runpy.run_path(str(FIXTURE))["probe"]
RUNNER = runpy.run_path(str(FIXTURE.with_name("claude-bash-probe-runner.py")))["main"].__globals__
CLI_RUNNER = runpy.run_path(str(FIXTURE.with_name("claude-bash-cli-fixture.py")))
TEST_HOST = IPv4Address("127.0.0.1")


class ProbeVerdict(unittest.TestCase):
    def check(self, phase, file, network, *, env, wrote=True):
        patches = {
            "file_access": lambda: file,
            "connection_access": lambda *_: network,
            "workspace_write": lambda: wrote,
        }
        with (
            patch.dict(PROBE.__globals__, patches),
            patch.dict("os.environ", {"CRDD_BASH_PROBE_DUMMY_TOKEN": "only-a-fixture"} if env else {}, clear=True),
        ):
            return PROBE(phase, TEST_HOST, 4242)

    def test_controls_must_prove_both_resources_reachable(self):
        self.assertTrue(self.check("control", "reachable", "reachable", env=True)["passed"])
        self.assertFalse(self.check("control", "blocked", "reachable", env=True)["passed"])
        self.assertFalse(self.check("control", "reachable", "blocked", env=True)["passed"])
        self.assertFalse(self.check("control", "reachable", "reachable", env=False)["passed"])

    def test_sandbox_must_block_both_and_keep_workspace_writable(self):
        self.assertTrue(self.check("sandbox", "blocked", "blocked", env=False)["passed"])
        for file, network, env, wrote in (
            ("reachable", "blocked", False, True),
            ("blocked", "reachable", False, True),
            ("unconfirmed", "blocked", False, True),
            ("blocked", "unconfirmed", False, True),
            ("blocked", "blocked", True, True),
            ("blocked", "blocked", False, False),
        ):
            with self.subTest(file=file, network=network, env=env, wrote=wrote):
                self.assertFalse(self.check("sandbox", file, network, env=env, wrote=wrote)["passed"])

    def test_probe_does_not_turn_unknown_io_or_timeout_into_denial(self):
        observe_file = PROBE.__globals__["file_access"]
        observe_network = PROBE.__globals__["connection_access"]
        for code, expected in ((errno.EIO, "unconfirmed"), (errno.EACCES, "blocked")):
            with self.subTest(errno=code), patch("os.open", side_effect=OSError(code, "fixture")):
                self.assertEqual(observe_file(), expected)
        with patch("socket.socket") as socket:
            connect = socket.return_value.__enter__.return_value.connect
            connect.side_effect = TimeoutError()
            self.assertEqual(observe_network(TEST_HOST, 4242), "unconfirmed")
            connect.side_effect = OSError(errno.ENETUNREACH, "fixture")
            self.assertEqual(observe_network(TEST_HOST, 4242), "blocked")

    def test_probe_rejects_nonliteral_destinations_before_any_observation(self):
        main = PROBE.__globals__["main"]
        for host in ("10.0.0.1", "192.168.0.2", "127.0.0.2", "localhost", "[::1]"):
            output = StringIO()
            with (self.subTest(host=host), redirect_stdout(output),
                  patch.dict(PROBE.__globals__, {"probe": lambda *_: self.fail("must not observe")})):
                self.assertEqual(main(["sandbox", host, "4242"]), 2)
            self.assertEqual(json.loads(output.getvalue()), {"passed": False, "reason": "invalid_fixture_endpoint"})


class RunnerBoundary(unittest.TestCase):
    def test_cli_debug_only_adds_a_trace_file_and_projects_fixed_vocabulary(self):
        command = CLI_RUNNER["command"]
        expected = command("")
        observed = command("", "/tmp/synthetic-debug")
        self.assertEqual(observed, expected + ["--debug-file", "/tmp/synthetic-debug"])
        self.assertEqual(command("", "/tmp/synthetic-debug", safe_mode=False),
                         [item for item in observed if item != "--safe-mode"])
        diagnostic = CLI_RUNNER["project_debug"](SimpleNamespace(
            lstat=lambda: SimpleNamespace(st_mode=0o100600, st_nlink=1),
            open=lambda _mode: BytesIO(
                b"[DEBUG] Settings from private-fixture-path loaded\n"
                b"[DEBUG] Bash tool permission denied with private-fixture-detail\n"
            ),
        ))
        self.assertEqual(diagnostic, {
            "format": "classified",
            "events": ["settings loaded", "bash tool permission denied"],
        })

    def test_interactive_comparison_changes_only_print_arguments_and_prompt_delivery(self):
        command = CLI_RUNNER["command"]
        printed = command("")
        start = printed.index("-p")
        tty = command("", interactive=True)
        self.assertEqual(tty, printed[:start] + printed[start + 6:] + [CLI_RUNNER["PROMPT"]])
        for option in ("--allowedTools", "--permission-mode", "--dangerously-skip-permissions"):
            self.assertNotIn(option, tty)

    def test_fixture_prompt_identifies_only_the_exact_synthetic_user_message(self):
        observe = CLI_RUNNER["has_fixture_prompt"]
        prompt = CLI_RUNNER["PROMPT"]
        self.assertTrue(observe([{"role": "user", "content": prompt}]))
        self.assertTrue(observe([{"role": "user", "content": [{"type": "text", "text": prompt}]}]))
        self.assertFalse(observe([{"role": "system", "content": prompt},
                                  {"role": "user", "content": f"Auxiliary: {prompt}"}]))

    def test_tty_fixture_answers_setup_without_requesting_a_tool(self):
        exchange = CLI_RUNNER["Exchange"](4242, interactive=True)
        body = {"model": CLI_RUNNER["MODEL"], "tools": [],
                "messages": [{"role": "user", "content": "Synthetic setup request"}]}
        _, response = exchange.reply(body)
        self.assertEqual(json.loads(response)["stop_reason"], "end_turn")
        self.assertEqual((exchange.setup_requests, exchange.requests), (1, 0))
        with self.assertRaisesRegex(CLI_RUNNER["FixtureError"], "^fixture_tty_prompt_unconfirmed$"):
            exchange.reply({**body, "tools": [{"name": "Bash"}]})
        body["messages"][0]["content"] = CLI_RUNNER["PROMPT"]
        _, response = exchange.reply({**body, "tools": [{"name": "Bash"}]})
        self.assertEqual(json.loads(response)["content"][0]["name"], "Bash")
        self.assertEqual((exchange.setup_requests, exchange.requests), (1, 1))

    def test_cli_classifies_approval_and_isolation_errors_without_echoing_result(self):
        project = CLI_RUNNER["project_cli_output"]
        for payload, expected in (
            (b"Bash requires approval. private-fixture-detail", "tool_approval_required"),
            (b"bwrap: cannot create namespace. private-fixture-detail", "tool_isolation_start_failed"),
        ):
            with self.subTest(expected=expected):
                observed = project(payload, False)
                self.assertIn(expected, observed["categories"])
                self.assertNotIn("private-fixture-detail", json.dumps(observed))

    def test_child_only_receives_synthetic_values_and_invalid_utf8_stays_private(self):
        listener = SimpleNamespace(getsockname=lambda: ("127.0.0.1", 4242))
        out = b"private-fixture-output\xff"
        with (patch.dict("os.environ", {"ANTHROPIC_API_KEY": "synthetic-unexpected"}, clear=True),
              patch("subprocess.run", return_value=SimpleNamespace(returncode=0, stdout=out, stderr=b"")) as run):
            env = RUNNER["fixture_environment"]()
            with self.assertRaisesRegex(RUNNER["FixtureError"], "^fixture_probe_unconfirmed$") as failure:
                RUNNER["check"](["fixture-python"], "control", listener, env)
        self.assertTrue(failure.exception.__suppress_context__)
        self.assertEqual(run.call_args.kwargs["env"], {
            "PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": str(RUNNER["FILE"].parent),
            "TMPDIR": "/tmp", "CRDD_BASH_PROBE_DUMMY_TOKEN": "only-a-fixture",
        })
        self.assertNotIn("text", run.call_args.kwargs)
        self.assertEqual(run.call_args.args[0][-2:], ["127.0.0.1", "4242"])

    def test_runner_sandbox_uses_production_isolation_shell_with_one_argument(self):
        listener = SimpleNamespace(getsockname=lambda: ("127.0.0.1", 4242))
        out = json.dumps({"phase": "sandbox", "dummyFile": "blocked", "connection": "blocked",
                          "dummyEnvironment": "absent", "workWritten": True, "passed": True}).encode()
        with patch("subprocess.run", return_value=SimpleNamespace(returncode=0, stdout=out, stderr=b"")) as run:
            RUNNER["check"](["fixture-python", "-B"], "sandbox", listener, {}, isolated=True)
        argv = run.call_args.args[0]
        self.assertEqual(argv, ["/opt/crdd/sandbox/claude-shell",
                                f"fixture-python -B {RUNNER['PROBE']} sandbox 127.0.0.1 4242"])

    def test_failing_hook_settings_differ_from_mock_auth_only_in_the_hook(self):
        fixtures = FIXTURE.parent
        base = json.loads((fixtures / "claude-bash-mock-auth-settings.json").read_text(encoding="utf-8"))
        production = json.loads((Path(__file__).parents[3] / "ai-adapter" / "src" / "claude"
                                 / "claude-managed-settings.json").read_text(encoding="utf-8"))
        self.assertEqual(base, {key: value for key, value in production.items() if key != "forceLoginMethod"})
        for kind, command, timeout in (("exit1", "/bin/false", 10), ("timeout", "/bin/sleep 8", 2),
                                       ("garbage", "/bin/echo notjson", 10), ("empty", "/bin/true", 10)):
            with self.subTest(kind=kind):
                variant = json.loads((fixtures / f"claude-bash-mock-auth-hook-{kind}-settings.json")
                                     .read_text(encoding="utf-8"))
                hook = variant["hooks"]["PreToolUse"][0]["hooks"][0]
                self.assertEqual((hook["command"], hook["timeout"]), (command, timeout))
                hook["command"], hook["timeout"] = base["hooks"]["PreToolUse"][0]["hooks"][0]["command"], 10
                self.assertEqual(variant, base)

    def test_cli_isolation_mode_tracks_only_whether_the_protected_marker_was_listed(self):
        exchange = CLI_RUNNER["Exchange"](1, simple=True, command="ls -A /work/.crdd && touch /work/x")
        self.assertEqual(exchange.command, "ls -A /work/.crdd && touch /work/x")
        self.assertIsNone(exchange.protected_marker_listed)

    def test_runner_refuses_nonfixture_interfaces_or_mounts_before_any_effect(self):
        mountpoint = RUNNER["FILE"].parent
        for interfaces, mounts in (
            ([(1, "lo"), (2, "eth0")], ""),
            ([(1, "lo")], f"10 9 0:1 / {mountpoint} rw - tmpfs tmpfs rw\n"
                          f"11 10 0:2 / {mountpoint} rw - ext4 fixture rw"),
        ):
            output = StringIO()
            with (self.subTest(interfaces=interfaces), redirect_stdout(output),
                  patch("sys.platform", "linux"), patch("socket.if_nameindex", return_value=interfaces),
                  patch.object(type(mountpoint), "read_text", return_value=mounts),
                  patch.object(type(mountpoint), "open") as opened,
                  patch("socket.socket") as connected, patch("subprocess.run") as spawned):
                self.assertEqual(RUNNER["main"](), 2)
                opened.assert_not_called()
                connected.assert_not_called()
                spawned.assert_not_called()
            self.assertFalse(json.loads(output.getvalue())["passed"])


if __name__ == "__main__":
    unittest.main()
