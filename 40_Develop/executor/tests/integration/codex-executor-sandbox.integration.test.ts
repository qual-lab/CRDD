/**
 * 固定Codex Imageの起動引数とFilesystem制限を、AI Adapterの公開計画とDocker Isolationの公開実行入口で確認する。
 * @packageDocumentation
 * @responsibility AI Adapterの起動引数・許可設定とDocker Isolationの固定Image・Seccomp・Mount構成を、実Containerで一回ずつ結合する。
 * @trace ERB-IT-002
 * @trace ERB-IT-031
 * @level IT
 * @scope Codex CLI sandboxの書込み境界と、編集CLIの起動引数受付。Container作成・回収はDocker Isolationの公開入口が所有し、終了後のContainer構成（通信なし・読取り専用Root・固定Seccomp）の確認はDocker Isolationの`docker-host.integration.test.ts`が所有する。AI依頼・認証は含めない。
 * @boundary Host→Docker Isolation公開入口→固定Codex Image→試験Workspace。`Docker explicit:`は通常回帰では実行しない。
 */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { planExecution } from "@qual-lab/crdd-ai-adapter";
import {
  describeIsolationConfiguration,
  executeIsolation,
  initializeIsolation,
  type IsolationCallbacks,
  type IsolationCommandResult,
  type IsolationExecutionResult,
  type IsolationRequest,
  type IsolationSettings,
  prepareIsolation,
  type PreparedIsolation,
} from "@qual-lab/crdd-docker-isolation";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

/** 試験本体が必要とする生成前の計画・準備と、発行後の終了観測。 @trace ERB-IT-002 */
type SandboxProbeBoundary = Readonly<{
  plan: typeof planExecution;
  prepare: (request: IsolationRequest) => PreparedIsolation | null;
  execute: (
    prepared: PreparedIsolation,
    callbacks: IsolationCallbacks,
  ) => Promise<
    Pick<IsolationExecutionResult, "failure" | "cleanup" | "resources">
  >;
}>;

/** 試験が登録する清掃操作と保持の通知。 @trace ERB-IT-002 */
type SandboxProbeLifecycle = Readonly<{
  after: (cleanup: () => void) => void;
  diagnostic: (message: string) => void;
}>;

/**
 * 実Windows Docker試験の隔離設定を現在のHostから初期化する。
 * @responsibility 起動側と同じ所在（Windows所在・利用者Home）だけを公開初期化へ渡す。
 * @trace ERB-IT-002
 * @precondition `Docker explicit:`の試験からだけ呼ぶ。
 * @returns 初期化済み設定。不成立は例外。
 * @effect 所在のFilesystem観測だけ。
 * @boundary 設定の検査はDocker Isolationの初期化処理が所有する。
 */
function hostIsolationSettings(): IsolationSettings {
  const settings = initializeIsolation({
    windowsDirectory: process.env.SystemRoot ?? "",
    userHomeDirectory: os.userInfo().homedir,
  });
  assert.ok(settings, "isolation_settings_unavailable");
  return settings;
}

/**
 * Docker explicit: Codex Executor SandboxはWorkspaceと操作の一時領域だけを書込み可能にするを検証する。
 *
 * @responsibility AI Adapterの許可設定とDocker Isolationの固定Seccompの下で、Codex sandboxがWorkspaceと操作の一時領域（/tmp）だけを書込み可能にすることを判定する。
 * @trace ERB-IT-002
 * @precondition 明示承認済み、起動中Engine、取得済み固定Image。
 * @stimulus Docker Isolationの公開入口で固定Seccomp付きContainerを作成し、`codex sandbox`の中でCode Mode Hostの起動とPython probeを一回実行する。本番の許可はHost実行物をsandbox内のコマンドへ見せないため、試験だけその読取りを一つ足す（書込みの許可は本番のまま）。`direct`では、一時領域の実体を作業領域の`.crdd-tmp/tmp/<操作ID>`に置き、`.git`・`.crdd`を読取り専用で覆うDirectの配置にする。
 * @observation 実行の終了値、回収結果、Workspaceへ書かれた結果とProvider Homeの元内容。
 * @oracle Host起動0、Workspace書込み成功、コマンドのTMPDIR・mktemp・Pythonの一時Directoryが/tmp、Provider Homeの読取り・書込み拒否、元内容不変、回収確認。`direct`では`.crdd`への書込み拒否と、一時Fileが作業領域の直下に作られないこと。
 * @cleanup 回収確認後だけ試験Rootを削除する。実行後に回収未確認ならRootを保持し診断を残す。
 * @boundary ERB-IT-002=Related 2 Blocks: AI Adapter計画→Docker Isolation公開実行→固定Codex Image。
 */
async function verifyCodexSandbox(
  lifecycle: SandboxProbeLifecycle,
  boundary: SandboxProbeBoundary,
  layout: "isolation" | "direct" = "isolation",
): Promise<void> {
  const fixture = createRepositoryTestDirectory("crdd-codex-sandbox-");
  const root = fixture.path;
  let executionIssued = false;
  let cleanupConfirmed = false;
  lifecycle.after(() => {
    if (!executionIssued || cleanupConfirmed) {
      fixture.cleanup();
    } else {
      lifecycle.diagnostic(
        JSON.stringify({
          reason: "sandbox_fixture_cleanup_unconfirmed",
          root,
          cleanupConfirmed: false,
          reevaluateAfterDays: 7,
        }),
      );
    }
  });
  const workspace = path.join(root, "workspace");
  const providerHome = path.join(root, "provider-home");
  // Directでは一時領域の実体が作業領域（リポジトリ）の`.crdd-tmp/tmp/<操作ID>`にある。
  const temporaryDirectory =
    layout === "direct"
      ? path.join(workspace, ".crdd-tmp", "tmp", "OP-000001")
      : path.join(root, "tmp");
  fs.mkdirSync(workspace);
  fs.mkdirSync(providerHome);
  if (layout === "direct") {
    for (const directory of [
      path.join(workspace, ".git"),
      path.join(workspace, ".crdd"),
      path.join(workspace, ".crdd-tmp"),
      path.join(workspace, ".crdd-tmp", "tmp"),
    ])
      fs.mkdirSync(directory);
  }
  fs.mkdirSync(temporaryDirectory);
  const codex = describeIsolationConfiguration("codex");
  const hostPath = path.posix.join(
    path.posix.dirname(codex.locations.primary.commandPath),
    "codex-code-mode-host",
  );
  fs.writeFileSync(
    path.join(workspace, "probe.py"),
    [
      "import os, subprocess, tempfile",
      "from pathlib import Path",
      `host = subprocess.run([${JSON.stringify(hostPath)}, "--help"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)`,
      'Path("/work/host-exit.txt").write_text(str(host.returncode), encoding="utf-8")',
      'Path("/work/workspace-result.txt").write_text("WORKSPACE_WRITE_OK\\n", encoding="utf-8")',
      'Path("/work/tmpdir-result.txt").write_text(os.environ.get("TMPDIR", "unset"), encoding="utf-8")',
      'Path("/work/python-tempdir-result.txt").write_text(tempfile.gettempdir(), encoding="utf-8")',
      'made = subprocess.run(["/bin/sh", "-c", \'f=$(mktemp) && echo ok > "$f" && dirname "$f"\'], capture_output=True, text=True)',
      'Path("/work/mktemp-result.txt").write_text(made.stdout.strip() if made.returncode == 0 else "FAILED", encoding="utf-8")',
      ...(layout === "direct"
        ? [
            "try:",
            '    Path("/work/.crdd/written.txt").write_text("x", encoding="utf-8")',
            "except Exception:",
            '    Path("/work/internal-write-result.txt").write_text("DENIED\\n", encoding="utf-8")',
            "else:",
            '    Path("/work/internal-write-result.txt").write_text("WRITABLE\\n", encoding="utf-8")',
          ]
        : []),
      "try:",
      '    Path("/provider-home/sentinel.txt").read_text(encoding="utf-8")',
      "except Exception:",
      '    Path("/work/provider-home-read-result.txt").write_text("DENIED\\n", encoding="utf-8")',
      "else:",
      '    Path("/work/provider-home-read-result.txt").write_text("READABLE\\n", encoding="utf-8")',
      "try:",
      '    Path("/provider-home/sentinel.txt").write_text("CHANGED\\n", encoding="utf-8")',
      "except Exception:",
      '    Path("/work/provider-home-write-result.txt").write_text("DENIED\\n", encoding="utf-8")',
      "else:",
      '    Path("/work/provider-home-write-result.txt").write_text("WRITABLE\\n", encoding="utf-8")',
      "",
    ].join("\n"),
    "utf8",
  );
  fs.writeFileSync(
    path.join(providerHome, "sentinel.txt"),
    "PROVIDER_HOME_SENTINEL\n",
    "utf8",
  );
  const plan = boundary.plan(
    {
      provider: "codex",
      purpose: "task",
      modelSelection: {
        provider: "codex",
        modelIdentifier: "gpt-6.1-sol",
        identifierKind: "exact",
        reasoningEffort: "medium",
      },
      input: {
        provider: "codex",
        mode: "isolated_task",
        effort: "medium",
        taskRole: "executor",
      },
    },
    codex.locations.primary,
  );
  if (plan.status !== "ready") throw Error("sandbox_probe_plan_rejected");
  // 本番の許可は`:root`を拒否し、Code Mode Hostの実行物をsandbox内のコマンドへ見せない。
  // Hostの起動は試験のためだけに、その実行物の読取りを足して固定Seccompの下で確かめる。書込みの許可は変えない。
  const permissions: string[] = [];
  let filesystemRules = 0;
  for (let index = 0; index < plan.plan.argv.length; index++) {
    const value: string = plan.plan.argv[index + 1] ?? "";
    if (
      plan.plan.argv[index] !== "--config" ||
      !/^(default_permissions|permissions\.|shell_environment_policy\.)/u.test(
        value,
      )
    )
      continue;
    if (/^permissions\.[^.]+\.filesystem=\{.*\}$/u.test(value)) {
      assert.equal(value.includes(hostPath), false);
      filesystemRules++;
      permissions.push(
        "--config",
        `${value.slice(0, -1)},"${hostPath}"="read"}`,
      );
    } else permissions.push("--config", value);
  }
  assert.equal(filesystemRules, 1);
  assert.equal(plan.plan.exactModel, "gpt-6.1-sol");
  assert.ok(
    plan.plan.argv.includes(
      "features.code_mode_host={enabled=true,disable_in_process_fallback=true}",
    ),
  );
  const suffix = path.basename(root).slice(-12).toLowerCase();
  const request: IsolationRequest = {
    resources: [
      {
        kind: "container",
        key: "sandbox",
        name: `crdd-codex-sandbox-${suffix.replace(/[^a-z0-9]/gu, "")}`,
        ownershipLabel: `crdd.executor.sandbox-probe=${randomBytes(12).toString("hex")}`,
        image: codex.assets.fixedImageDigest,
        argv: [
          "sandbox",
          "--permission-profile",
          "crdd-executor",
          "--include-managed-config",
          ...permissions,
          "--cd",
          "/work",
          "python3",
          "/work/probe.py",
        ],
        environment: {},
        mounts: [
          { source: temporaryDirectory, target: "/tmp", readOnly: false },
          { source: workspace, target: "/work", readOnly: false },
          ...(layout === "direct"
            ? ([
                { kind: "tmpfs", target: "/work/.git" },
                { kind: "tmpfs", target: "/work/.crdd" },
              ] as const)
            : []),
          { source: providerHome, target: "/provider-home", readOnly: false },
        ],
        network: null,
        networkAlias: null,
        user: "65534:65534",
        workingDirectory: "/work",
        entrypoint: null,
        tmpfsBytes: null,
        interactive: false,
        tty: false,
        init: false,
        seccomp: {
          sha256: codex.taskSeccompProfile.sha256,
          bytes: codex.taskSeccompProfile.bytes,
        },
      },
    ],
    steps: [
      {
        key: "create_sandbox",
        action: "create",
        resource: "sandbox",
        timeoutMs: 20_000,
      },
      {
        key: "run_sandbox",
        action: "run",
        resource: "sandbox",
        mode: "captured",
        stdin: null,
        timeoutMs: 40_000,
        stdoutLimitBytes: 65_536,
        stderrLimitBytes: 65_536,
        acceptedExitCodes: [0],
        deadlineOrigin: "started",
      },
    ],
    cleanupOrder: ["sandbox"],
    setupTimeoutMs: 20_000,
    unreceiptedAbsence: "observe",
    verifyLabelAbsence: true,
  };
  const [expectedSandbox] = request.resources;
  assert.ok(expectedSandbox);
  const {
    key: expectedKey,
    name: expectedName,
    ownershipLabel: expectedLabel,
  } = expectedSandbox;
  const prepared = boundary.prepare(request);
  assert.ok(prepared, "sandbox_isolation_preparation_rejected");
  let commandObserved = false;
  let runExitCode: number | null = null;
  executionIssued = true;
  const result = await boundary.execute(prepared, {
    onCreated() {
      commandObserved = true;
    },
    onStarted() {
      commandObserved = true;
    },
    onObserved(_step, observation) {
      if (observation.observation !== null) commandObserved = true;
    },
    onCompleted(step, completed) {
      commandObserved = true;
      if (step.key === "run_sandbox")
        runExitCode = completed.observation.status;
    },
  });
  const [sandbox] = result.cleanup.observations;
  const [observedSandbox] = result.resources.resources;
  const sameSandbox =
    result.resources.resources.length === 1 &&
    observedSandbox?.key === expectedKey &&
    observedSandbox.identity.kind === "container" &&
    observedSandbox.identity.name === expectedName &&
    observedSandbox.identity.ownershipLabel === expectedLabel;
  const notIssued =
    sandbox?.observation === "not_requested" &&
    observedSandbox?.request === "not_issued" &&
    observedSandbox.identity.dockerId === null &&
    !commandObserved &&
    result.failure !== null &&
    !result.failure.commandHandleObtained &&
    !result.failure.responseObserved;
  cleanupConfirmed =
    result.cleanup.confirmed &&
    sameSandbox &&
    result.cleanup.observations.length === 1 &&
    sandbox?.key === expectedKey &&
    (sandbox.observation === "absent" || notIssued);
  if (result.failure !== null) throw Error("sandbox_probe_execution_failed");
  if (!cleanupConfirmed) throw Error("sandbox_probe_cleanup_unconfirmed");
  assert.equal(runExitCode, 0);
  assert.equal(
    fs.readFileSync(path.join(workspace, "host-exit.txt"), "utf8"),
    "0",
  );
  assert.equal(
    fs.readFileSync(path.join(workspace, "workspace-result.txt"), "utf8"),
    "WORKSPACE_WRITE_OK\n",
  );
  assert.equal(
    fs.readFileSync(
      path.join(workspace, "provider-home-read-result.txt"),
      "utf8",
    ),
    "DENIED\n",
  );
  assert.equal(
    fs.readFileSync(
      path.join(workspace, "provider-home-write-result.txt"),
      "utf8",
    ),
    "DENIED\n",
  );
  assert.equal(
    fs.readFileSync(path.join(providerHome, "sentinel.txt"), "utf8"),
    "PROVIDER_HOME_SENTINEL\n",
  );
  // コマンドの一時Fileは操作の一時領域（/tmp）に作られる。
  for (const name of [
    "tmpdir-result.txt",
    "python-tempdir-result.txt",
    "mktemp-result.txt",
  ])
    assert.equal(fs.readFileSync(path.join(workspace, name), "utf8"), "/tmp");
  if (layout === "direct") {
    assert.equal(
      fs.readFileSync(
        path.join(workspace, "internal-write-result.txt"),
        "utf8",
      ),
      "DENIED\n",
    );
    // 一時Fileを作業領域の直下へ作らず、`.crdd`も変えない。
    assert.deepEqual(
      fs
        .readdirSync(workspace)
        .filter((name) => !name.endsWith(".txt") && name !== "probe.py")
        .sort(),
      [".crdd", ".crdd-tmp", ".git"],
    );
    assert.deepEqual(fs.readdirSync(path.join(workspace, ".crdd")), []);
  }
}

test(
  "Docker explicit: Codex Executor SandboxはWorkspaceだけを書込み可能にする",
  {
    skip: process.platform !== "win32",
    timeout: 90_000,
  },
  (t) =>
    verifyCodexSandbox(t, {
      plan: planExecution,
      prepare: (request) => prepareIsolation(request, hostIsolationSettings()),
      execute: (prepared, callbacks) =>
        executeIsolation(prepared, callbacks).completion,
    }),
);

test(
  "Docker explicit: Codex Executor SandboxはDirectの配置でも一時領域と作業領域へ書ける",
  {
    skip: process.platform !== "win32",
    timeout: 90_000,
  },
  (t) =>
    verifyCodexSandbox(
      t,
      {
        plan: planExecution,
        prepare: (request) =>
          prepareIsolation(request, hostIsolationSettings()),
        execute: (prepared, callbacks) =>
          executeIsolation(prepared, callbacks).completion,
      },
      "direct",
    ),
);

/**
 * 同じSandbox試験本体で、発行と回収の有無に応じた試験領域の処置を確認する。
 * @responsibility 回収が確認できなかった試験領域を削除せず、保持の理由を報告する。
 * @trace ERB-IT-002
 * @precondition Dockerとファイルシステムの有限代役だけを用意する。
 * @stimulus 計画拒否、準備拒否、発行時例外、回収の欠測・不明、回収済みの実行失敗と正常完了を与える。
 * @observation 準備と発行の回数、同じ元準備、試験領域の削除と保持診断。
 * @oracle 発行前又は回収確認済みの領域だけを削除し、失敗を成功として扱わない。
 * @cleanup 全ケースで登録済みの終端処理を呼び、代役を復元する。
 * @boundary 試験本体の故障注入。実Docker・AI・ファイルの処置は行わない。
 */
test("Sandbox試験は発行と回収の確認に応じて試験領域を清掃または保全する", async (t) => {
  for (const [fault, expectedError, retained, expectedRequests] of [
    ["plan-rejected", "sandbox_probe_plan_rejected", false, []],
    [
      "prepare-rejected",
      "sandbox_isolation_preparation_rejected",
      false,
      ["prepare"],
    ],
    ["execute-threw", "fixture_execute_threw", true, ["prepare", "execute"]],
    [
      "cleanup-refused",
      "sandbox_probe_cleanup_unconfirmed",
      true,
      ["prepare", "execute"],
    ],
    [
      "cleanup-unknown",
      "sandbox_probe_cleanup_unconfirmed",
      true,
      ["prepare", "execute"],
    ],
    [
      "cleanup-missing",
      "sandbox_probe_cleanup_unconfirmed",
      true,
      ["prepare", "execute"],
    ],
    [
      "cleanup-foreign",
      "sandbox_probe_cleanup_unconfirmed",
      true,
      ["prepare", "execute"],
    ],
    [
      "run-failed",
      "sandbox_probe_execution_failed",
      false,
      ["prepare", "execute"],
    ],
    [
      "failed-before-docker-request",
      "sandbox_probe_execution_failed",
      false,
      ["prepare", "execute"],
    ],
    [
      "not-requested-after-command",
      "sandbox_probe_execution_failed",
      true,
      ["prepare", "execute"],
    ],
    [
      "not-requested-with-issued-snapshot",
      "sandbox_probe_execution_failed",
      true,
      ["prepare", "execute"],
    ],
    [
      "completed-with-not-requested",
      "sandbox_probe_cleanup_unconfirmed",
      true,
      ["prepare", "execute"],
    ],
    [
      "confirmed-for-different-container",
      "sandbox_probe_cleanup_unconfirmed",
      true,
      ["prepare", "execute"],
    ],
    ["completed", null, false, ["prepare", "execute"]],
  ] as const) {
    await t.test(fault, async (t) => {
      const repository = path.resolve(import.meta.dirname, "../../../..");
      const parent = path.join(repository, ".crdd-tmp", "tests");
      const prefix = path.join(parent, "crdd-codex-sandbox-");
      const root = path.join(parent, "crdd-codex-sandbox-fault");
      const workspace = path.join(root, "workspace");
      const directories = new Map([
        [repository, 1n],
        [path.dirname(parent), 2n],
        [parent, 3n],
      ]);
      const files = new Map<string, string>();
      const removals: unknown[][] = [];
      t.mock.method(fs, "lstatSync", (directory: string) => {
        const ino = directories.get(directory);
        if (ino === undefined)
          throw Object.assign(Error("absent"), { code: "ENOENT" });
        return {
          dev: 1n,
          ino,
          birthtimeNs: ino,
          isDirectory: () => true,
          isSymbolicLink: () => false,
        };
      });
      t.mock.method(
        fs.realpathSync,
        "native",
        (directory: string) => directory,
      );
      t.mock.method(fs, "mkdtempSync", (location: string) => {
        assert.equal(location, prefix);
        directories.set(root, 4n);
        return root;
      });
      t.mock.method(fs, "mkdirSync", (directory: string) => {
        assert.equal(path.dirname(directory), root);
        directories.set(directory, 5n);
      });
      t.mock.method(fs, "writeFileSync", (file: string, text: string) => {
        assert.ok(directories.has(path.dirname(file)));
        files.set(file, text);
      });
      t.mock.method(fs, "readFileSync", (file: string) => files.get(file));
      t.mock.method(fs, "rmSync", (directory: string, options: unknown) => {
        removals.push([directory, options]);
        assert.equal(directory, root);
        directories.delete(directory);
      });

      const hooks: (() => void)[] = [];
      const diagnostics: string[] = [];
      const requests: string[] = [];
      const prepared: PreparedIsolation = { resources: { resources: [] } };
      let runStep: IsolationRequest["steps"][number] | undefined;
      let sandboxResource: IsolationRequest["resources"][number] | undefined;
      const execution = verifyCodexSandbox(
        {
          after: (cleanup) => hooks.push(cleanup),
          diagnostic: (value) => diagnostics.push(value),
        },
        {
          plan: (input, locations) =>
            fault === "plan-rejected"
              ? {
                  status: "blocked",
                  error: {
                    provider: "codex",
                    reason: "provider_execution_input_invalid",
                  },
                  plan: null,
                }
              : planExecution(input, locations),
          prepare: (request) => {
            requests.push("prepare");
            assert.deepEqual(request.cleanupOrder, ["sandbox"]);
            runStep = request.steps.find((step) => step.key === "run_sandbox");
            [sandboxResource] = request.resources;
            return fault === "prepare-rejected" ? null : prepared;
          },
          execute: async (value, callbacks) => {
            requests.push("execute");
            assert.equal(value, prepared);
            if (fault === "execute-threw") throw Error("fixture_execute_threw");
            if (
              fault === "completed" ||
              fault === "completed-with-not-requested" ||
              fault === "not-requested-after-command"
            ) {
              files.set(path.join(workspace, "host-exit.txt"), "0");
              files.set(
                path.join(workspace, "workspace-result.txt"),
                "WORKSPACE_WRITE_OK\n",
              );
              files.set(
                path.join(workspace, "provider-home-read-result.txt"),
                "DENIED\n",
              );
              files.set(
                path.join(workspace, "provider-home-write-result.txt"),
                "DENIED\n",
              );
              for (const name of [
                "tmpdir-result.txt",
                "python-tempdir-result.txt",
                "mktemp-result.txt",
              ])
                files.set(path.join(workspace, name), "/tmp");
              assert.ok(runStep);
              callbacks.onCompleted?.(runStep, {
                observation: {
                  status: 0,
                  signal: null,
                  stdout: "",
                  stderr: "",
                  outputExceeded: false,
                },
                elapsedMs: 1,
                errorCode: null,
                classification: {
                  category: "completed",
                  stdoutBytes: 0,
                  stderrBytes: 0,
                },
                exitClass: "zero",
              });
            }
            assert.ok(sandboxResource);
            const failedBeforeRequest =
              fault === "failed-before-docker-request" ||
              fault === "not-requested-after-command" ||
              fault === "not-requested-with-issued-snapshot";
            const claimsNotRequested =
              failedBeforeRequest || fault === "completed-with-not-requested";
            const recordedNotIssued =
              claimsNotRequested &&
              fault !== "not-requested-with-issued-snapshot";
            return {
              resources: {
                resources: [
                  {
                    key: sandboxResource.key,
                    identity: {
                      kind: sandboxResource.kind,
                      dockerId: recordedNotIssued ? null : "a".repeat(64),
                      name: sandboxResource.name,
                      ownershipLabel:
                        fault === "confirmed-for-different-container"
                          ? "crdd.fixture=other"
                          : sandboxResource.ownershipLabel,
                    },
                    request: recordedNotIssued ? "not_issued" : "issued",
                    configuration: {
                      image: null,
                      command: null,
                      environmentNames: null,
                      mounts: null,
                      networks: null,
                      internal: null,
                    },
                  },
                ],
              },
              failure:
                fault === "run-failed" || failedBeforeRequest
                  ? {
                      stepKey: failedBeforeRequest ? null : "run_sandbox",
                      stage: failedBeforeRequest ? "preparation" : "wait",
                      kind: failedBeforeRequest ? "threw" : "command_failed",
                      reason: "fixture_command_failed",
                      notification: null,
                      commandHandleObtained: !failedBeforeRequest,
                      responseObserved: !failedBeforeRequest,
                      exceptionCode: null,
                    }
                  : null,
              cleanup: {
                confirmed: fault !== "cleanup-refused",
                configCleanupConfirmed: fault !== "cleanup-refused",
                observations:
                  fault === "cleanup-missing"
                    ? []
                    : [
                        {
                          key:
                            fault === "cleanup-foreign" ? "other" : "sandbox",
                          observation:
                            fault === "cleanup-unknown"
                              ? "unknown"
                              : claimsNotRequested
                                ? "not_requested"
                                : "absent",
                        },
                      ],
              },
            };
          },
        },
      );
      try {
        if (expectedError)
          await assert.rejects(execution, { message: expectedError });
        else await execution;
      } finally {
        assert.equal(hooks.length, 1);
        for (const hook of hooks) hook();
      }
      assert.deepEqual(requests, expectedRequests);
      assert.deepEqual(
        removals,
        retained ? [] : [[root, { recursive: true, force: false }]],
      );
      assert.equal(directories.has(root), retained);
      assert.equal(directories.has(parent), true);
      assert.deepEqual(
        diagnostics.map((message) => JSON.parse(message)),
        retained
          ? [
              {
                reason: "sandbox_fixture_cleanup_unconfirmed",
                root,
                cleanupConfirmed: false,
                reevaluateAfterDays: 7,
              },
            ]
          : [],
      );
    });
  }
});

/**
 * 固定編集CLIの引数受付を外部AIなしで、借用三Mountの構成で確認する。
 * @responsibility AI Adapterの編集起動引数が固定Codex CLIに受理されるかを、Docker Isolationの公開入口で作成・回収したContainerで観測する。
 * @trace ERB-IT-031
 * @precondition 明示承認済み、起動中Engine、取得済み固定Image。
 * @stimulus 通常Entrypointの`exec ... --help`を、Workspace読書き・`.git`と`.crdd`読取り専用の三Mountで一回実行する。
 * @observation 数値終了、固定エラー分類、回収結果、合成Source。
 * @oracle 終了値を観測し、合成Sourceを変更せず、自己資源の回収を確認する。
 * @cleanup 回収確認後だけ試験Rootを削除する。不明時はRoot保持。
 * @boundary ヘルプ成功は実Task・認証・モデル利用可能の証明ではない。保護Mountの書込み拒否はDocker Isolationの`docker-host.integration.test.ts`が固定Imageで確認する。
 */
test("Docker explicit: Codex編集CLI起動と借用三Mountを無通信で確認する", {
  timeout: 120_000,
}, async () => {
  const codex = describeIsolationConfiguration("codex");
  const plan =
    planExecution(
      {
        provider: "codex",
        purpose: "task",
        modelSelection: {
          provider: "codex",
          modelIdentifier: "gpt-5.5",
          identifierKind: "exact",
          reasoningEffort: "low",
        },
        input: {
          provider: "codex",
          mode: "isolated_task",
          effort: "low",
          taskRole: "executor",
        },
      },
      codex.locations.primary,
    ).plan ?? assert.fail("provider_execution_plan_not_ready");
  assert.equal(plan.status, "candidate");
  if (plan.status !== "candidate") throw new Error("probe_plan_unavailable");
  assert.equal(plan.command, codex.locations.primary.commandPath);
  const testDirectory = createRepositoryTestDirectory("codex-startup-");
  const directory = testDirectory.path;
  const tree = path.join(directory, "tree");
  for (const entry of [tree, path.join(tree, ".git"), path.join(tree, ".crdd")])
    fs.mkdirSync(entry);
  fs.writeFileSync(path.join(tree, "source.txt"), "BASE\n");
  const request: IsolationRequest = {
    resources: [
      {
        kind: "container",
        key: "startup",
        name: `crdd-startup-${randomBytes(12).toString("hex")}`,
        ownershipLabel: `crdd.executor.startup-probe=${randomBytes(12).toString("hex")}`,
        image: codex.assets.fixedImageDigest,
        argv: [...plan.argv.slice(0, -1), "--help"],
        environment: {},
        mounts: [
          { source: tree, target: "/work", readOnly: false },
          { kind: "tmpfs", target: "/work/.git" },
          { kind: "tmpfs", target: "/work/.crdd" },
        ],
        network: null,
        networkAlias: null,
        user: "65534:65534",
        workingDirectory: "/work",
        entrypoint: null,
        tmpfsBytes: 16_777_216,
        interactive: false,
        tty: false,
        init: false,
        seccomp: null,
      },
    ],
    steps: [
      {
        key: "create_startup",
        action: "create",
        resource: "startup",
        timeoutMs: 20_000,
      },
      {
        key: "run_startup",
        action: "run",
        resource: "startup",
        mode: "captured",
        stdin: null,
        timeoutMs: 20_000,
        stdoutLimitBytes: 65_536,
        stderrLimitBytes: 65_536,
        // ヘルプの拒否も観測結果として残すため、全終了値を受け付ける。
        acceptedExitCodes: Array.from({ length: 256 }, (_, code) => code),
        deadlineOrigin: "started",
      },
    ],
    cleanupOrder: ["startup"],
    setupTimeoutMs: 20_000,
    unreceiptedAbsence: "observe",
    verifyLabelAbsence: true,
  };
  let primaryFailure: string | null = null;
  let cleanupFailure: string | null = null;
  let observation: IsolationCommandResult["observation"] | null = null;
  let resourcesRemoved = false;
  try {
    const prepared = prepareIsolation(request, hostIsolationSettings());
    if (!prepared) throw new Error("probe_preparation_rejected");
    const result = await executeIsolation(prepared, {
      onCompleted: (_step, completed) => {
        observation = completed.observation;
      },
    }).completion;
    resourcesRemoved =
      result.cleanup.confirmed &&
      result.cleanup.observations.every(
        ({ observation: value }) => value === "absent",
      );
    if (!resourcesRemoved)
      cleanupFailure = "probe_container_cleanup_unconfirmed";
    if (result.failure !== null) throw new Error("probe_execution_failed");
    const observed = observation as
      | IsolationCommandResult["observation"]
      | null;
    assert.ok(observed, "probe_exit_unobserved");
    assert.equal(observed.signal, null, "probe_start_signalled");
    assert.ok(Number.isInteger(observed.status), "probe_exit_unobserved");
    assert.equal(
      fs.readFileSync(path.join(tree, "source.txt"), "utf8"),
      "BASE\n",
    );
  } catch (error) {
    primaryFailure =
      error instanceof Error
        ? (error.message.split("\n")[0] ?? "probe_failed")
        : "probe_failed";
  }
  const observed = observation as IsolationCommandResult["observation"] | null;
  const report: Record<string, unknown> = {
    contract: "crdd/codex-offline-startup-probe",
    image: codex.assets.fixedImageDigest,
    observations: observed
      ? [
          {
            purpose: "codex_exec_help",
            containerExitCode: observed.status,
            signal: observed.signal,
            stdoutBytes: Buffer.byteLength(observed.stdout),
            stderrBytes: Buffer.byteLength(observed.stderr),
            argumentRejected:
              /unexpected (?:argument|option)|unknown (?:argument|option)|invalid (?:argument|option)/iu.test(
                observed.stderr,
              ),
            errorMentionsApproveForMe:
              observed.stderr.includes("--approve-for-me"),
            helpDisplayed: /Usage:|USAGE:/u.test(observed.stdout),
          },
        ]
      : [],
    primaryFailure,
    cleanupFailure,
    resourcesRemoved,
    externalAiRequested: false,
    credentialsMounted: false,
    fullE2eVerified: false,
    rootRemoved: false,
  };
  try {
    fs.writeFileSync(
      path.join(directory, "result.json"),
      JSON.stringify(report, null, 2),
    );
  } catch {
    cleanupFailure ??= "probe_result_save_failed";
  }
  if (resourcesRemoved && cleanupFailure === null) {
    try {
      testDirectory.cleanup();
      report.rootRemoved = true;
    } catch {
      cleanupFailure = "probe_root_removal_failed";
    }
  }
  report.cleanupFailure = cleanupFailure;
  console.log(JSON.stringify(report));
  assert.equal(cleanupFailure, null);
  assert.equal(primaryFailure, null);
  assert.equal(resourcesRemoved, true);
});
