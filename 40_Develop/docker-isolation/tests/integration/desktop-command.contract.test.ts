/**
 * Docker Desktopの状態解析と、Windowsの固定CLI操作を検証する。
 * @responsibility argv、期限、発行、close、取消、排他解放を区別する。
 * @trace ERB-IT-014
 * @level IT
 * @scope 実Docker・実Native・外部AI・実Filesystem変更なし。
 * @boundary 本番のCLI操作→固定CLIの照合・Process Owner／wx取得の有限代役。
 */
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import path from "node:path";
import test, { type TestContext } from "node:test";
import {
  finishOwnedProcess,
  type OwnedCommandHandle,
} from "../../src/process/start.ts";

const desktopSessionId = "00000000-0000-4000-8000-000000000001";
const windowsOnly = { skip: process.platform !== "win32" };
const desktopCliPath =
  "C:\\Program Files\\Docker\\Docker\\resources\\cli-plugins\\docker-desktop.exe";
let fixtureNumber = 0;

/** 元のCLI処理を有限のProcessとLockの代役へつなぐ。 @trace ERB-IT-014 */
async function fixture(t: TestContext, fault = "") {
  const controller = new AbortController();
  let releases = 0,
    stops = 0;
  const calls: { argv: readonly string[]; timeout: number | null }[] = [];
  const releaseArguments: (boolean | undefined)[] = [];
  const cli = Object.freeze({ executablePath: desktopCliPath });
  t.mock.module(import.meta.resolve("../../src/docker-cli/trust.ts"), {
    namedExports: {
      observeTrustedDesktopCli: () => cli,
      verifyTrustedDesktopCliSnapshot: (snapshot: unknown) => {
        assert.equal(snapshot, cli);
        if (fault === "cli-changed") throw Error("fixture_cli_changed");
      },
    },
  });
  t.mock.module(import.meta.resolve("@qual-lab/crdd-lock"), {
    namedExports: {
      acquireLock,
    },
  });
  function acquireLock(request: {
    directory: string;
    name: string;
    identity: string;
  }) {
    assert.equal(request.directory, "C:\\configured-local");
    assert.equal(request.name, "docker-isolation.desktop.lock");
    assert.equal(request.identity, "docker-desktop:shared");
    if (fault === "lock" || fault === "lock-cleanup")
      return {
        status: "blocked",
        cleanupConfirmed: fault !== "lock-cleanup",
        descriptorClosed: true,
      };
    return {
      status: "acquired",
      lock: {
        assertLive: () => fault !== "lost",
        release(retainFile?: boolean) {
          releases++;
          releaseArguments.push(retainFile);
          return fault !== "release";
        },
      },
    };
  }
  function startOwnedProcess(
    executable: string,
    argv: readonly string[],
    environment: Readonly<Record<string, string>>,
    stdin: unknown,
    options: object,
  ) {
    assert.equal(executable, desktopCliPath);
    assert.deepEqual(environment, {
      ALL_PROXY: "",
      APPDATA: "",
      COMSPEC: "",
      DOCKER_CLI_HINTS: "false",
      GIT_ASKPASS: "",
      GIT_CONFIG_GLOBAL: "",
      GIT_CONFIG_SYSTEM: "",
      GIT_SSH: "",
      GIT_SSH_COMMAND: "",
      HOME: "",
      HOMEDRIVE: "",
      HOMEPATH: "",
      HTTP_PROXY: "",
      HTTPS_PROXY: "",
      LOCALAPPDATA: "",
      LOGONSERVER: "",
      NODE_EXTRA_CA_CERTS: "",
      NODE_OPTIONS: "",
      NODE_PATH: "",
      NODE_V8_COVERAGE: "",
      NO_PROXY: "",
      PATH: "",
      PATHEXT: "",
      SSH_AGENT_PID: "",
      SSH_AUTH_SOCK: "",
      SYSTEMDRIVE: "C:",
      SystemRoot: "C:\\Windows",
      TEMP: "",
      TMP: "",
      USERDOMAIN: "",
      USERNAME: "",
      USERPROFILE: "C:\\user",
      WINDIR: "C:\\Windows",
    });
    assert.equal(stdin, null);
    assert.deepEqual(options, {
      workingDirectory: path.win32.dirname(desktopCliPath),
    });
    const entry = { argv: Array.from(argv), timeout: null as number | null };
    calls.push(entry);
    let closed = false;
    const handle: OwnedCommandHandle = {
      started: async () => true,
      closed: () => closed,
      terminateAndWait: async () => {
        stops++;
        closed = fault !== "close";
        return closed;
      },
      wait: async (timeout) => {
        entry.timeout = timeout;
        if (fault === "cancel") return new Promise(() => {});
        closed = fault !== "close";
        return {
          status: fault === "exit" ? 1 : 0,
          signal: null,
          stdout:
            fault === "status"
              ? "{}"
              : JSON.stringify({
                  SessionID: desktopSessionId,
                  Status: "stopped",
                }) + (fault === "large_status" ? " ".repeat(17_000) : ""),
          stderr: "",
          outputExceeded: fault === "output",
        };
      },
    };
    return handle;
  }
  t.mock.module(import.meta.resolve("../../src/process/start.ts"), {
    namedExports: { startOwnedProcess, finishOwnedProcess },
  });
  const source = new URL(
    "../../src/docker-desktop/command.ts",
    import.meta.url,
  );
  source.searchParams.set("desktopCommandFixture", String(++fixtureNumber));
  const {
    acquireDesktopOperations,
  }: typeof import("../../src/docker-desktop/command.ts") = await import(
    source.href
  );
  const acquired = acquireDesktopOperations(
    {
      windowsDirectory: "C:\\Windows",
      userHomeDirectory: "C:\\user",
      desktop: { userDataDirectory: "C:\\configured-local" },
    },
    controller.signal,
  );
  return {
    acquired,
    controller,
    calls,
    releases: () => releases,
    releaseArguments,
    stops: () => stops,
  };
}

test("statusは既知の二状態だけを受理し、曖昧値をstoppedにしない", async () => {
  const { parseDesktopStatus } = await import(
    "../../src/docker-desktop/command.ts"
  );
  assert.equal(parseDesktopStatus('{"Status":"stopped"}'), "stopped");
  assert.equal(parseDesktopStatus('{"status":"running"}'), "running");
  for (const status of ["running", "stopped"] as const)
    assert.equal(
      parseDesktopStatus(
        JSON.stringify({ SessionID: desktopSessionId, Status: status }),
      ),
      status,
    );
  for (const output of [
    "",
    "stopped",
    "{}",
    "null",
    "[]",
    '{"Status":"unknown"}',
    '{"Status":"stopped","extra":1}',
    JSON.stringify({ SessionID: desktopSessionId }),
    JSON.stringify({ SessionID: desktopSessionId, Status: "unknown" }),
    JSON.stringify({ SessionID: desktopSessionId, status: "stopped" }),
    JSON.stringify({
      SessionID: desktopSessionId,
      Status: "stopped",
      extra: 1,
    }),
    '{"SessionID":"invalid","Status":"stopped"}',
    '{"SessionID":null,"Status":"stopped"}',
    JSON.stringify({ SessionID: `${desktopSessionId}\n`, Status: "stopped" }),
  ])
    assert.equal(parseDesktopStatus(output), "unknown");
});
test(
  "Windows Only: 固定CLIのstop/status/startは固定環境と完了期限を使う",
  windowsOnly,
  async (t) => {
    const f = await fixture(t, "large_status");
    const operations = f.acquired.operations;
    assert.ok(operations);
    assert.equal((await operations.command("stop")).completed, true);
    assert.equal((await operations.command("status")).status, "stopped");
    assert.equal((await operations.command("start")).completed, true);
    assert.deepEqual(
      f.calls.map((v) => v.argv),
      [
        ["desktop", "stop", "--timeout", "30"],
        ["desktop", "status", "--format", "json"],
        ["desktop", "start", "--detach"],
      ],
    );
    assert.deepEqual(
      f.calls.map((v) => v.timeout),
      [35000, 5000, 35000],
    );
    assert.equal(await operations.close(), true);
    assert.equal(await operations.close(), true);
    assert.equal(f.releases(), 1);
    assert.deepEqual(f.releaseArguments, [undefined]);
    assert.equal(getEventListeners(f.controller.signal, "abort").length, 0);
  },
);
for (const fault of [
  "exit",
  "output",
  "close",
  "lost",
  "release",
  "status",
  "cli-changed",
]) {
  test(
    `Windows Only: CLI・出力・close・排他の不明を成功へ変えない: ${fault}`,
    windowsOnly,
    async (t) => {
      const f = await fixture(t, fault);
      const operations = f.acquired.operations;
      assert.ok(operations);
      const result = await operations.command("status");
      if (fault !== "release" && fault !== "status")
        assert.equal(result.completed, false);
      if (fault === "status") assert.equal(result.status, "unknown");
      if (fault === "lost" || fault === "cli-changed") {
        assert.equal(result.issued, false);
        assert.deepEqual(f.calls, []);
      }
      const cleanup = await operations.close();
      if (fault === "close" || fault === "release")
        assert.equal(cleanup, false);
      if (fault === "close") assert.equal(f.releases(), 1);
      assert.deepEqual(f.releaseArguments, [
        fault === "close" ? true : undefined,
      ]);
      assert.equal(getEventListeners(f.controller.signal, "abort").length, 0);
    },
  );
}
test(
  "Windows Only: 取消は元CLIだけを停止・close確認し、後続要求を発行しない",
  windowsOnly,
  async (t) => {
    const f = await fixture(t, "cancel");
    const operations = f.acquired.operations;
    assert.ok(operations);
    const running = operations.command("stop");
    f.controller.abort();
    assert.equal((await running).completed, false);
    assert.equal(await operations.close(), true);
    assert.equal((await operations.command("start")).issued, false);
    assert.equal(f.calls.length, 1);
    assert.equal(f.stops(), 1);
  },
);
for (const fault of ["lock", "lock-cleanup"] as const)
  test(
    `Windows Only: Lock残存と取得途中清掃不明を区別する: ${fault}`,
    windowsOnly,
    async (t) => {
      const f = await fixture(t, fault);
      assert.equal(f.acquired.operations, null);
      assert.equal(f.acquired.cleanupConfirmed, fault === "lock");
      assert.deepEqual(f.calls, []);
      assert.equal(f.releases(), 0);
    },
  );
