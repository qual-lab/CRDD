/**
 * 実行環境の観測を既存の技術Ownerで検証する。
 *
 * @packageDocumentation
 * @responsibility Repository Root、Provider Home、試行を所有するProcessの観測と拒否を確認する。
 * @trace PRL-UT-014
 * @level UT
 * @scope Coordinatorの実行環境観測。実AI・Docker・既存Provider Homeは対象外。
 * @boundary 検証済みRepositoryと、用途固定のNode.js観測。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { promisify } from "node:util";
import {
  inspectProviderHomeCandidate,
  providerHomesDirectoryCandidate,
} from "../../../src/lifecycle/environment.ts";
import {
  type LinuxProcessSource,
  parseLinuxBootInstance,
  parseLinuxMachineHost,
  parseLinuxProcessStarted,
  readLinuxExecutionProcess,
} from "../../../src/lifecycle/execution-process.ts";

/**
 * 不正Providerと非対応・観測不能なOSではHomeを探さない。
 * @responsibility fallbackなし・Provider Homeの観測前拒否を検証する。
 * @trace PRL-UT-014
 * @stimulus Windows・Linux上の不正Provider、非対応・欠測のOS値（macOSを含む）で有効なProviderを渡す。
 * @oracle 候補なしの閉じた拒否、Filesystem観測0。
 * @cleanup 変更したOS値とFilesystemの代役を復元する。
 */
test("非対応・欠測のOSと不正ProviderではHomeを観測しない", (t) => {
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform?.configurable);
  const fail = () => {
    throw Error("provider_home_io_forbidden");
  };
  const lstat = t.mock.method(fs, "lstatSync", fail);
  const readdir = t.mock.method(fs, "readdirSync", fail);
  const realpath = t.mock.method(fs.realpathSync, "native", fail);
  try {
    for (const [given, providers] of [
      ["win32", [42, "unknown-provider", null]],
      ["linux", [42, "unknown-provider", null]],
      ["darwin", ["codex", "claude"]],
      [undefined, ["codex", "claude"]],
    ] as const) {
      Object.defineProperty(process, "platform", { ...platform, value: given });
      for (const provider of providers) {
        const observed = inspectProviderHomeCandidate(provider);
        assert.equal(observed.status, "blocked");
        assert.equal(observed.reason, "provider_home_node_input_invalid");
        assert.equal(observed.providerHome, null);
      }
    }
  } finally {
    Object.defineProperty(process, "platform", platform);
  }
  assert.equal(lstat.mock.callCount(), 0);
  assert.equal(readdir.mock.callCount(), 0);
  assert.equal(realpath.mock.callCount(), 0);
});

type WindowsProcessReply = Readonly<{ stdout: string; stderr: string }>;
const windowsDirectory = "C:\\Windows\\System32";
const powerShellDirectory = path.win32.join(
  windowsDirectory,
  "WindowsPowerShell",
  "v1.0",
);
const windowsProcessId = process.pid === 4321 ? 4322 : 4321;

/**
 * 実モジュールでWindowsの経路を通し、OSへの要求だけを捕捉する。
 * @responsibility 模擬PowerShell・DLL一覧・実体照合・Signal 0を限定し、各試験で復元する。
 * @trace PRL-UT-014
 */
async function withWindowsObservation(
  t: TestContext,
  caseName: string,
  options: Readonly<{
    reply(): WindowsProcessReply;
    probe(pid: number, signal: number): void;
    observeFile?(file: string): string;
    launcherIsFile?(): boolean;
  }>,
  run: (
    observe: (pid: number) => Promise<unknown>,
    executed: ReturnType<typeof createExecutionLog>,
    report: ReturnType<typeof createReportLog>,
  ) => Promise<void>,
) {
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform?.configurable);
  const executed = createExecutionLog(t, options.reply);
  const report = createReportLog(t);
  const restorations: Array<() => void> = [];
  try {
    const child = t.mock.module("node:child_process", {
      namedExports: {
        execFile: Object.assign(() => assert.fail("no real process"), {
          [promisify.custom]: executed,
        }),
      },
    });
    restorations.push(() => child.restore());
    const filesystem = t.mock.module("node:fs", {
      namedExports: {
        realpathSync: {
          native: options.observeFile ?? ((file: string) => file),
        },
        statSync: (file: string) => {
          assert.equal(
            file,
            path.win32.join(powerShellDirectory, "powershell.exe"),
          );
          return { isFile: options.launcherIsFile ?? (() => true) };
        },
      },
    });
    restorations.push(() => filesystem.restore());
    const windowsPath = t.mock.module("node:path", {
      defaultExport: path.win32,
    });
    restorations.push(() => windowsPath.restore());
    const kill = t.mock.method(process, "kill", options.probe);
    restorations.push(() => kill.mock.restore());
    const nativeReport = t.mock.method(process.report, "getReport", report);
    restorations.push(() => nativeReport.mock.restore());
    Object.defineProperty(process, "platform", { ...platform, value: "win32" });
    const module = new URL(
      "../../../src/lifecycle/execution-process.ts",
      import.meta.url,
    );
    module.searchParams.set("windows-observation", caseName);
    const { observeExecutionProcess } = (await import(
      module.href
    )) as typeof import("../../../src/lifecycle/execution-process.ts");
    await run(observeExecutionProcess, executed, report);
  } finally {
    Object.defineProperty(process, "platform", platform);
    for (const restore of restorations.reverse()) restore();
  }
}

/** 応答前に発行されたPowerShell要求を記録する。 */
function createExecutionLog(t: TestContext, reply: () => WindowsProcessReply) {
  return t.mock.fn(async (_file: string, _args: string[], _options: unknown) =>
    reply(),
  );
}

/** Nodeが読み込んだ基幹DLLの二箇所だけを供給する。 */
function createReportLog(t: TestContext) {
  return t.mock.fn(() => ({
    sharedObjects: [
      path.win32.join(windowsDirectory, "ntdll.dll"),
      path.win32.join(windowsDirectory, "kernel32.dll"),
    ],
  }));
}

const windowsMissing = {
  stdout: "87654321-4321-4321-4321-876543218765\n100\nmissing\n",
  stderr: "",
};

/**
 * 不正PIDはOS要求を発行しない。
 * @responsibility 入力拒否をProcess観測前に固定する。
 * @trace PRL-UT-014
 * @precondition Process.killを呼出し記録へ置換する。
 * @stimulus 不正PIDと正のPIDを渡す。
 * @observation 返却状態、呼出し回数とsignal。
 * @oracle 不正値はunknown・0要求、正のPIDはSignal 0だけ。
 * @cleanup Test mockを復元する。
 * @boundary PRL-UT-014=Direct Boundary: PID入力→Process API。
 */
test("PID検査は不正値で追加観測せず、OS上で見つからない正のPIDにSignal 0だけを出す", async (t) => {
  const kill = t.mock.fn(() => true);
  await withWindowsObservation(
    t,
    "pid",
    { reply: () => windowsMissing, probe: kill },
    async (observe, execute, report) => {
      for (const pid of [
        null,
        undefined,
        "1",
        0,
        -1,
        1.5,
        NaN,
        Infinity,
        {},
        0x80000000,
      ])
        assert.equal(await Reflect.apply(observe, undefined, [pid]), null);
      assert.equal(report.mock.callCount(), 0);
      assert.equal(kill.mock.callCount(), 0);
      assert.equal(execute.mock.callCount(), 0);
      // OS一覧にないがSignal 0が成功すれば、不在の根拠にはできない。
      assert.equal(await observe(windowsProcessId), null);
      assert.equal(report.mock.callCount(), 1);
      assert.equal(execute.mock.callCount(), 1);
      assert.equal(kill.mock.callCount(), 1);
      assert.deepEqual(kill.mock.calls[0]?.arguments, [windowsProcessId, 0]);
    },
  );
});

/**
 * 不存在と観測不能を分ける。
 * @responsibility OS失敗の閉じた分類を維持する。
 * @trace PRL-UT-014
 * @precondition Process.killを固定失敗へ置換する。
 * @stimulus ESRCH、EPERM、その他の失敗を注入する。
 * @observation 各状態。
 * @oracle ESRCHだけabsent、他はunknown。
 * @cleanup Test mockを復元する。
 * @boundary PRL-UT-014=Direct Boundary: OS失敗→観測結果。
 */
test("OS一覧で見つからずESRCHの場合だけ不存在とし、EPERMと未知の失敗を不明に残す", async (t) => {
  let failure: unknown;
  const kill = t.mock.fn(() => {
    throw failure;
  });
  const scenarios = [
    [Object.assign(new Error("missing"), { code: "ESRCH" }), true],
    [Object.assign(new Error("permission"), { code: "EPERM" }), false],
    [Object.assign(new Error("access"), { code: "EACCES" }), false],
    [new Error("synthetic"), false],
    [{ code: "ESRCH" }, false],
    [null, false],
  ] as const;
  await withWindowsObservation(
    t,
    "missing",
    { reply: () => windowsMissing, probe: kill },
    async (observe, execute) => {
      for (const [error, absent] of scenarios) {
        failure = error;
        assert.deepEqual(
          await observe(windowsProcessId),
          absent
            ? {
                pid: windowsProcessId,
                host: createHash("sha256")
                  .update("windows:87654321-4321-4321-4321-876543218765")
                  .digest("hex"),
                boot: "100",
                started: null,
              }
            : null,
        );
      }
      assert.equal(execute.mock.callCount(), scenarios.length);
      assert.deepEqual(
        kill.mock.calls.map((call) => call.arguments),
        scenarios.map(() => [windowsProcessId, 0]),
      );
    },
  );
});

/**
 * 確定した固定実体からだけ観測を発行し、正規応答と観測不能を分ける。
 * @responsibility Module差替え・stderr・開始時刻不整合を成功や不在に補完しない。
 * @trace PRL-UT-014
 */
test("Windowsは検証したPowerShellだけを呼び、応答と実体不一致を区別する", async (t) => {
  const valid = {
    stdout: windowsMissing.stdout.replace("missing", "101"),
    stderr: "",
  };
  const replies = [
    valid,
    { ...valid, stdout: valid.stdout.replace("101", "99") },
    { ...valid, stderr: "unexpected" },
    { ...valid, stdout: `${valid.stdout}extra\n` },
  ];
  let reply = valid;
  let changedFile: "powershell.exe" | "CimCmdlets.psd1" | null = null;
  let launcherIsFile = true;
  const probe = t.mock.fn(() =>
    assert.fail("only a missing process may receive Signal 0"),
  );
  await withWindowsObservation(
    t,
    "launcher",
    {
      reply: () => reply,
      observeFile: (file) =>
        changedFile !== null && path.win32.basename(file) === changedFile
          ? path.win32.join(windowsDirectory, "replacement", changedFile)
          : file,
      launcherIsFile: () => launcherIsFile,
      probe,
    },
    async (observe, execute) => {
      for (const item of replies) {
        reply = item;
        assert.deepEqual(
          await observe(windowsProcessId),
          item === valid
            ? {
                pid: windowsProcessId,
                host: createHash("sha256")
                  .update("windows:87654321-4321-4321-4321-876543218765")
                  .digest("hex"),
                boot: "100",
                started: "101",
              }
            : null,
        );
      }
      assert.equal(execute.mock.callCount(), replies.length);
      const call = execute.mock.calls[0];
      assert.ok(call);
      const [file, args, options] = call.arguments;
      assert.equal(
        file,
        path.win32.join(powerShellDirectory, "powershell.exe"),
      );
      assert.deepEqual(args.slice(0, -1), [
        "-NoLogo",
        "-NoProfile",
        "-NonInteractive",
        "-Command",
      ]);
      assert.match(
        args.at(-1) ?? "",
        new RegExp(`ProcessId = ${windowsProcessId}`, "u"),
      );
      assert.deepEqual(options, {
        cwd: powerShellDirectory,
        env: {
          SystemRoot: "C:\\Windows",
          WINDIR: "C:\\Windows",
          PSModulePath: path.win32.join(powerShellDirectory, "Modules"),
        },
        encoding: "utf8",
        timeout: 3000,
        maxBuffer: 8192,
        windowsHide: true,
      });
      for (const name of ["powershell.exe", "CimCmdlets.psd1"] as const) {
        changedFile = name;
        assert.equal(await observe(windowsProcessId), null, name);
        assert.equal(execute.mock.callCount(), replies.length, name);
      }
      changedFile = null;
      launcherIsFile = false;
      assert.equal(await observe(windowsProcessId), null);
      assert.equal(execute.mock.callCount(), replies.length);
      assert.equal(probe.mock.callCount(), 0);
    },
  );
});

const linuxBoot = "0f8b6a52-3c1d-4e2f-9a7b-1c2d3e4f5a6b";
const linuxMachine = "0123456789abcdef0123456789ABCDEF";

function linuxStat(pid: number, comm: string, started: string) {
  // 3番目の状態から21番目までを埋め、22番目に開始時刻を置く。
  const fields = ["S", ...Array.from({ length: 18 }, (_, i) => String(i))];
  return `${pid} (${comm}) ${[...fields, started, "4096", "12"].join(" ")}\n`;
}

function linuxSource(
  files: Record<string, string | Error>,
  probe: (pid: number) => void = () => {},
): LinuxProcessSource & { reads: string[] } {
  const reads: string[] = [];
  return {
    reads,
    async readFile(file) {
      reads.push(file);
      const value = files[file];
      if (value === undefined)
        throw Object.assign(new Error("missing"), { code: "ENOENT" });
      if (value instanceof Error) throw value;
      return value;
    },
    probe,
  };
}

/**
 * Linuxの観測値は文字列の代役で解析し、実機へ要求しない。
 * @responsibility boot_id・machine-id・statの解析と、ホスト照合値の式を固定する。
 * @trace PRL-UT-014
 * @stimulus 正常・不正なboot_id、machine-id、名前欄に括弧や空白を含むstatを渡す。
 * @oracle 小文字UUID・正のtickだけを受け取り、ホスト照合値はsha256("linux:"+小文字machine-id)。
 * @cleanup 読取りなし。Linux実機での動作は未検証。
 */
test("Linuxの起動識別・ホスト・開始時刻を純粋に解析する", () => {
  assert.equal(parseLinuxBootInstance(`${linuxBoot}\n`), linuxBoot);
  assert.equal(parseLinuxBootInstance(linuxBoot), linuxBoot);
  for (const invalid of [
    linuxBoot.toUpperCase(),
    `${linuxBoot}\n\n`,
    ` ${linuxBoot}`,
    "00000000-0000-0000-0000-000000000000\n",
    "",
  ])
    assert.equal(parseLinuxBootInstance(invalid), null);
  assert.equal(
    parseLinuxMachineHost(`${linuxMachine}\n`),
    createHash("sha256")
      .update(`linux:${linuxMachine.toLowerCase()}`)
      .digest("hex"),
  );
  for (const invalid of ["0".repeat(32), "g".repeat(32), "abc", ""])
    assert.equal(parseLinuxMachineHost(invalid), null);
  assert.equal(parseLinuxProcessStarted(7, linuxStat(7, "node", "345")), "345");
  assert.equal(
    parseLinuxProcessStarted(7, linuxStat(7, "a) b (c", "345")),
    "345",
  );
  for (const [pid, text] of [
    [8, linuxStat(7, "node", "345")],
    [7, linuxStat(7, "node", "0")],
    [7, linuxStat(7, "node", "-1")],
    [7, "7 (node) S 1 2"],
    [7, "7 node S"],
    [7, ""],
  ] as const)
    assert.equal(parseLinuxProcessStarted(pid, text), null);
});

/**
 * Linuxでも不在と観測不能を分ける。
 * @responsibility statの欠測とSignal 0のESRCHが揃う場合だけ不在とする。
 * @trace PRL-UT-014
 * @stimulus 正常なstat、ENOENT＋ESRCH／EPERM／成功、ENOENT以外の読取り失敗、不正値を注入する。
 * @oracle 正常は相対tick、ENOENT＋ESRCHだけstarted null、他はnull（観測不能）。不正PIDは読取り0。
 * @cleanup 代役のみ。Linux実機での動作は未検証。
 */
test("Linuxではstatの欠測とESRCHが揃う場合だけ不在とし、他は観測不能に残す", async () => {
  const pid = 4321;
  const base = {
    "/etc/machine-id": `${linuxMachine}\n`,
    "/proc/sys/kernel/random/boot_id": `${linuxBoot}\n`,
  };
  const host = parseLinuxMachineHost(linuxMachine);
  assert.deepEqual(
    await readLinuxExecutionProcess(
      pid,
      linuxSource({
        ...base,
        [`/proc/${pid}/stat`]: linuxStat(pid, "node", "77"),
      }),
    ),
    { pid, host, boot: linuxBoot, started: "77" },
  );
  const fail = (code?: string) => {
    throw Object.assign(new Error("probe"), code ? { code } : {});
  };
  assert.deepEqual(
    await readLinuxExecutionProcess(
      pid,
      linuxSource(base, () => fail("ESRCH")),
    ),
    { pid, host, boot: linuxBoot, started: null },
  );
  for (const probe of [() => fail("EPERM"), () => fail(), () => {}])
    assert.equal(
      await readLinuxExecutionProcess(pid, linuxSource(base, probe)),
      null,
    );
  for (const files of [
    {
      ...base,
      [`/proc/${pid}/stat`]: Object.assign(new Error("denied"), {
        code: "EACCES",
      }),
    },
    { ...base, [`/proc/${pid}/stat`]: "broken" },
    { "/etc/machine-id": `${linuxMachine}\n` },
    { "/proc/sys/kernel/random/boot_id": `${linuxBoot}\n` },
    { ...base, "/etc/machine-id": "0".repeat(32) },
  ])
    assert.equal(
      await readLinuxExecutionProcess(
        pid,
        linuxSource(files, () => fail("ESRCH")),
      ),
      null,
    );
  for (const invalid of [0, -1, 1.5, 0x80000000]) {
    const source = linuxSource(base);
    assert.equal(await readLinuxExecutionProcess(invalid, source), null);
    assert.equal(source.reads.length, 0);
  }
});

function withLinuxEnvironment(
  values: Readonly<Record<"XDG_STATE_HOME" | "HOME", string | undefined>>,
  run: () => void,
) {
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform?.configurable);
  const saved = {
    XDG_STATE_HOME: process.env.XDG_STATE_HOME,
    HOME: process.env.HOME,
  };
  const assign = (next: typeof values) => {
    for (const [name, value] of Object.entries(next))
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
  };
  try {
    Object.defineProperty(process, "platform", { ...platform, value: "linux" });
    assign(values);
    run();
  } finally {
    Object.defineProperty(process, "platform", platform);
    assign(saved);
  }
}

/**
 * LinuxのHome基点は、XDG_STATE_HOMEを優先し、不正値を既定値へ戻さない。
 * @responsibility LinuxのProvider Home親所在の導出だけを、Filesystemへ触れずに固定する。
 * @trace PRL-UT-014
 * @stimulus OS値をLinuxへ置き換え、XDG_STATE_HOMEとHOMEの組合せを渡す。
 * @oracle 正しい値は共通分節を連結し、設定済みの不正値・不正なHOMEは候補なし。
 * @cleanup OS値と環境変数を復元する。Linux実機での動作は未検証。
 */
test("LinuxのProvider Home親所在はXDG_STATE_HOMEを優先し、不正値で停止する", () => {
  const root = ["Qual-Lab", "CRDD", "ProviderHomes"].join("/");
  for (const [values, expected] of [
    [{ XDG_STATE_HOME: "/var/state", HOME: "/home/u" }, `/var/state/${root}`],
    [
      { XDG_STATE_HOME: undefined, HOME: "/home/u" },
      `/home/u/.local/state/${root}`,
    ],
    [{ XDG_STATE_HOME: "relative/state", HOME: "/home/u" }, null],
    [{ XDG_STATE_HOME: "", HOME: "/home/u" }, null],
    [{ XDG_STATE_HOME: "/var/state/", HOME: "/home/u" }, null],
    [{ XDG_STATE_HOME: "/var/../state", HOME: "/home/u" }, null],
    [{ XDG_STATE_HOME: "C:\\state", HOME: "/home/u" }, null],
    [{ XDG_STATE_HOME: undefined, HOME: undefined }, null],
    [{ XDG_STATE_HOME: undefined, HOME: "/" }, null],
    [{ XDG_STATE_HOME: undefined, HOME: "home/u" }, null],
  ] as const)
    withLinuxEnvironment(values, () =>
      assert.equal(providerHomesDirectoryCandidate(), expected),
    );
});

/**
 * LinuxのHome観測は完全一致で比べ、作成時刻を返さないFilesystemでは停止する。
 * @responsibility Linuxの実体照合・Binding Hash・作成時刻の扱いを代役のFilesystemで確認する。
 * @trace PRL-UT-014
 * @stimulus Filesystemの観測を代役に置き換え、正常・大小文字違い・作成時刻0を返す。
 * @oracle 正常は大小文字を保ったBinding Hash、大小文字違いと作成時刻0は候補なし。
 * @cleanup OS値・環境変数・代役を復元する。Linux実機での動作は未検証。
 */
test("LinuxのProvider Home観測は完全一致で比べ、作成時刻のないFilesystemを停止する", (t) => {
  const source = "/home/U/.local/state/Qual-Lab/CRDD/ProviderHomes/codex";
  let canonical = source;
  let birthtimeNs = 5n;
  const stat = () => ({
    isDirectory: () => true,
    isSymbolicLink: () => false,
    dev: 1n,
    ino: 2n,
    birthtimeNs,
  });
  t.mock.method(fs, "lstatSync", stat);
  t.mock.method(fs, "readdirSync", () => []);
  t.mock.method(fs.realpathSync, "native", () => canonical);
  withLinuxEnvironment({ XDG_STATE_HOME: undefined, HOME: "/home/U" }, () => {
    const observed = inspectProviderHomeCandidate("codex");
    assert.equal(observed.status, "candidate");
    assert.equal(observed.providerHome?.providerHomeSourcePath, source);
    assert.equal(
      observed.providerHome?.stableLogicalHomeBindingHash,
      createHash("sha256")
        .update("crdd-provider-home-resource\0codex\0")
        .update(source)
        .digest("hex"),
    );
    canonical = source.toLowerCase();
    assert.equal(
      inspectProviderHomeCandidate("codex").reason,
      "provider_home_node_observation_unavailable",
    );
    canonical = source;
    birthtimeNs = 0n;
    assert.equal(
      inspectProviderHomeCandidate("codex").reason,
      "provider_home_node_observation_unavailable",
    );
  });
});
