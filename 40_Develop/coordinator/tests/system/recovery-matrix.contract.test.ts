/**
 * coordinator:system:signed-recovery-matrix-verificationの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:system:signed-recovery-matrix-verificationが所有する検証責務を実行する。
 * @trace PRL-ST-004
 * @level ST
 * @scope 固定ワーカー、回復、再入場
 * @boundary PRL-ST-004=System/E2E: 公開入口→Runtime→耐久Store→回復再入場
 */
import assert from "node:assert/strict";
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

import {
  describeRecoveryMatrixContract,
  RECOVERY_MATRIX_CONTRACT,
  RECOVERY_MATRIX_CONTRACT_REVISION,
} from "./manual/verify-recovery-matrix.ts";

/**
 * 固定Worker回復Matrixは通常Task入力へFault注入面を追加しないことを検証する。
 *
 * @responsibility 固定Worker回復Matrixが通常Task入力へFault注入面を追加しないことの合否判定を所有する。
 * @trace PRL-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 固定Worker回復Matrixの契約説明を取得する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("固定Worker回復Matrixは通常Task入力へFault注入面を追加しない", () => {
  const contract = describeRecoveryMatrixContract();
  assert.equal(contract.contract, RECOVERY_MATRIX_CONTRACT);
  assert.equal(contract.contractRevision, RECOVERY_MATRIX_CONTRACT_REVISION);
  assert.equal(contract.normalTaskSchemaChanged, false);
  assert.equal(contract.publicScenarioArgumentsAllowed, false);
  assert.equal(
    contract.parentLoss,
    "real_child_process_termination_then_fresh_recovery",
  );
  assert.deepEqual(contract.fixedScenarios, [
    "nonzero_exit",
    "timeout",
    "output_limit",
    "invalid_output",
    "cancel",
    "parent_process_loss_then_fresh_recovery",
    "cleanup_observation_unknown_then_recover",
  ]);
  assert.equal(contract.providerCredentialAllowed, false);
  assert.equal(contract.providerNetworkAllowed, false);
  assert.equal(contract.apiKeyFallbackAllowed, false);
  assert.equal(contract.paidApiFallbackAllowed, false);
  assert.equal(contract.signatureRequired, false);
  assert.equal(contract.packageVerification, "not_required");
  assert.equal(contract.contractRevision, 3);
});

/**
 * 回復試験の実本文が署名資格なしで同じ七形へ進むことを確認する。
 * @responsibility Node拒否、実行順序と回復失敗の公開結果を独立した期待値で照合する。
 * @trace PRL-ST-004
 * @precondition 実Script本文と既存固定シナリオを読み取れる。
 * @stimulus 対応／未対応Node、回復失敗、一般例外、Node判定の省略と後置を与える。
 * @observation 呼出し順序、結果field、exact回復IDを観測する。
 * @oracle 未対応時のEffectは0、対応時は七形、失敗は非成功のままIDを保持する。
 * @cleanup N/A: VM内の模擬シナリオだけで、実Docker／Host資源を作らない。
 * @boundary Script入口→既存シナリオの呼出し。実シナリオの成立とは区別する。
 */
test("回復Matrixは署名資格を要求せずNode境界と七形を保持する", async () => {
  const source = fs.readFileSync(
    new URL("./manual/verify-recovery-matrix.ts", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(
    source,
    /package-verification\.ts|issueVerifiedCoordinatorPackageCapability|qualLabManifestCryptographicMatch|verifySignedPackagePrerequisite/u,
  );
  const classBody = source.slice(
    source.indexOf("class RecoveryMatrixFailure"),
    source.indexOf("\n/**", source.indexOf("class RecoveryMatrixFailure")),
  );
  const blockedBody = source.slice(
    source.indexOf("function blocked("),
    source.indexOf("\n/**", source.indexOf("function blocked(")),
  );
  const start = source.indexOf(
    "export async function runRecoveryMatrixVerification()",
  );
  const body = source
    .slice(start, source.indexOf("\n/**", start))
    .replace("export ", "");
  const nodeCheck =
    '  if (!isSupportedNodeRuntime(process.versions.node))\n    return blocked("signed_recovery_matrix_node_version_unsupported");\n';
  assert.equal(body.split(nodeCheck).length, 2);
  /**
   * 実本文を閉じた模擬環境で評価する。
   * @responsibility 呼出し母集団と公開結果を実際のScript本文へ結合する。
   * @trace PRL-ST-004
   * @precondition 本文のNode判定位置を一意に確認済み。
   * @stimulus 対応状態と失敗形を固定する。
   * @observation シナリオ呼出し順序と結果を返す。
   * @oracle 実外部Effectを使わず本文の条件を観測する。
   * @cleanup N/A: VM局所値のみ。
   * @boundary VM内のScript本文と固定模擬依存。
   */
  const evaluate = async (
    candidate: string,
    supported: boolean,
    failure: "none" | "recovery" | "general" = "none",
  ) => {
    const events: string[] = [];
    let injected: unknown;
    const context = {
      RECOVERY_MATRIX_CONTRACT,
      RECOVERY_MATRIX_CONTRACT_REVISION,
      MINIMUM_COORDINATOR_NODE_VERSION: "24.12.0",
      process: { versions: { node: "24.19.0" } },
      isSupportedNodeRuntime: (version: string) => {
        assert.equal(version, "24.19.0");
        events.push("node");
        return supported;
      },
      verifyDynamicFakeProviderFailures: () => {
        events.push("failures");
        return {
          scenarios: [
            "nonzero_exit",
            "timeout",
            "output_limit",
            "invalid_output",
          ].map((scenario) => ({
            scenario,
            status: "verified",
            reason: "fixed",
            cleanup: true,
            residualOperationDirectory: false,
          })),
        };
      },
      verifyDynamicFakeProviderCancellation: async () => {
        events.push("cancel");
        return {
          status: "verified",
          reason: "fixed",
          cleanup: true,
          residualOperationDirectory: false,
        };
      },
      verifyCleanupUnknownThenRecover: async () => {
        events.push("cleanup");
        if (injected) throw injected;
        return { scenario: "cleanup_observation_unknown_then_recover" };
      },
      verifyParentLossThenRecover: async () => {
        events.push("parent");
        return { scenario: "parent_process_loss_then_fresh_recovery" };
      },
    };
    const compiled = stripTypeScriptTypes(
      `${classBody}\n${blockedBody}\n${candidate}\n({ run: runRecoveryMatrixVerification, Failure: RecoveryMatrixFailure });`,
    );
    const actual = runInNewContext(compiled, context) as {
      run: () => Promise<Record<string, unknown>>;
      Failure: new (reason: string, id: string, manual: boolean) => Error;
    };
    const id = `docker-task.${"a".repeat(64)}.${"b".repeat(64)}.${"c".repeat(64)}`;
    if (failure === "recovery")
      injected = new actual.Failure("fixed_recovery_failed", id, true);
    if (failure === "general") injected = new Error("not a public reason");
    const result = JSON.parse(JSON.stringify(await actual.run()));
    if (!supported) {
      assert.deepEqual(events, ["node"]);
      assert.equal(result.status, "blocked");
      assert.equal(
        result.reason,
        "signed_recovery_matrix_node_version_unsupported",
      );
      assert.equal(result.cleanupConfirmed, false);
    } else if (failure === "none") {
      assert.deepEqual(events, [
        "node",
        "failures",
        "cancel",
        "cleanup",
        "parent",
      ]);
      assert.equal(result.status, "completed");
      assert.equal(result.contractRevision, 3);
      assert.equal(result.packageVerification, "not_required");
      assert.equal(result.signatureRequired, false);
      assert.deepEqual(
        result.scenarios.map((item: { scenario: string }) => item.scenario),
        [
          "nonzero_exit",
          "timeout",
          "output_limit",
          "invalid_output",
          "cancel",
          "cleanup_observation_unknown_then_recover",
          "parent_process_loss_then_fresh_recovery",
        ],
      );
    } else {
      assert.deepEqual(events, ["node", "failures", "cancel", "cleanup"]);
      assert.deepEqual(result, {
        contract: RECOVERY_MATRIX_CONTRACT,
        contractRevision: 3,
        status: "blocked",
        reason:
          failure === "recovery"
            ? "fixed_recovery_failed"
            : "signed_recovery_matrix_failed_closed",
        cleanupConfirmed: false,
        manualRecoveryRequired: failure === "recovery",
        rawProviderOutputReported: false,
        hostPathReported: false,
        credentialReported: false,
        ...(failure === "recovery"
          ? {
              recoveryId: id,
              childProcessTerminationObserved: null,
              childProcessStopFailure: null,
            }
          : {}),
      });
    }
  };
  await evaluate(body, false);
  await evaluate(body, true);
  await evaluate(body, true, "recovery");
  await evaluate(body, true, "general");
  await assert.rejects(
    evaluate(body.replace(nodeCheck, ""), false),
    assert.AssertionError,
  );
  await assert.rejects(
    evaluate(
      body
        .replace(nodeCheck, "")
        .replace(
          "    const failures = verifyDynamicFakeProviderFailures();",
          `    const failures = verifyDynamicFakeProviderFailures();\n${nodeCheck}`,
        ),
      false,
    ),
    assert.AssertionError,
  );
});

/**
 * 回復試験の両子モードでRoot生成前のNode拒否を確認する。
 * @responsibility 子入口の判定順序と署名なしの既存残存生成への接続を照合する。
 * @trace PRL-ST-004
 * @precondition 実Script本文を読み取れる。
 * @stimulus 両モードの対応／未対応Nodeと判定省略・Root後への後置を与える。
 * @observation 判定・Root・残存生成・出力・待機の順序を観測する。
 * @oracle 未対応ではRoot生成0、対応時だけ既存処理へ到達する。
 * @cleanup N/A: 子Processや実Rootは作らずVM内で待機を代役にする。
 * @boundary 内部子入口→Rootと残存生成。実回復の成功は主張しない。
 */
test("回復Matrixの両子モードはRoot生成前にNodeを拒否する", async () => {
  const source = fs.readFileSync(
    new URL("./manual/verify-recovery-matrix.ts", import.meta.url),
    "utf8",
  );
  const start = source.indexOf("async function runInternalResidueChild(");
  const body = source.slice(start, source.indexOf("\n/**", start));
  const checkStart = body.indexOf("  if (!isSupportedNodeRuntime(");
  const repositoryStart = body.indexOf("  const location =");
  const rootStart = body.indexOf(
    "  const owned = createDoctorIsolationOperation(",
  );
  assert.ok(repositoryStart > checkStart && rootStart > repositoryStart);
  assert.ok(checkStart > 0 && rootStart > checkStart);
  const check = body.slice(checkStart, repositoryStart);
  /**
   * 実子入口を固定した局所環境で照合する。
   * @responsibility 判定前Effectの有無と二モードの待機差を観測する。
   * @trace PRL-ST-004
   * @precondition Node判定範囲とRoot生成点が一意。
   * @stimulus 本文候補、対応状態と子モードを渡す。
   * @observation 呼出し順序、出力と終了code。
   * @oracle 未対応でRoot0、対応でRootと残存生成が各一回。
   * @cleanup N/A: VM局所値のみ。
   * @boundary 実本文→模擬Root／残存生成。
   */
  const evaluate = async (
    candidate: string,
    supported: boolean,
    wait: boolean,
  ) => {
    const events: string[] = [];
    let output = "";
    const owned = Object.freeze({ root: "owned-test-root" });
    const repository = Object.freeze({});
    const childProcess = {
      versions: { node: "24.19.0" },
      cwd: () => "fixture-directory",
      exitCode: undefined as number | undefined,
      stdout: {
        write: (value: string) => {
          events.push("output");
          output += value;
        },
      },
    };
    const compiled = stripTypeScriptTypes(
      `${candidate}\nrunInternalResidueChild;`,
    );
    const run = runInNewContext(compiled, {
      process: childProcess,
      CHILD_READY_CONTRACT:
        "crdd-coordinator/signed-recovery-matrix-parent-loss-child",
      isSupportedNodeRuntime: (version: string) => {
        assert.equal(version, "24.19.0");
        events.push("node");
        return supported;
      },
      getRepositoryFromWorkingDirectory: (directory: string) => {
        assert.equal(directory, "fixture-directory");
        events.push("repository");
        return { status: "completed", capability: repository };
      },
      resolveVerifiedRepositoryRoot: (capability: unknown) => {
        assert.equal(capability, repository);
        events.push("resolve");
        return "fixture-directory";
      },
      createDoctorIsolationOperation: (root: unknown) => {
        assert.equal(root, repository);
        events.push("root");
        return owned;
      },
      createDynamicFakeProviderRecoverableResidue: (value: unknown) => {
        assert.equal(value, owned);
        events.push("residue");
        return {
          status: "ready",
          reason: "fixed",
          recoveryId: "exact-test-id",
          manualRecoveryRequired: true,
        };
      },
      setInterval: () => {
        events.push("wait");
        throw new Error("fixed_wait_boundary");
      },
    }) as (wait: boolean) => Promise<void>;
    if (supported && wait)
      await assert.rejects(run(wait), /fixed_wait_boundary/u);
    else {
      let failure: unknown;
      try {
        await run(wait);
      } catch (error) {
        failure = error;
      }
      assert.equal(failure, undefined);
    }
    const result = JSON.parse(output);
    if (!supported) {
      assert.deepEqual(events, ["node", "output"]);
      assert.deepEqual(result, {
        contract: "crdd-coordinator/signed-recovery-matrix-parent-loss-child",
        status: "blocked",
        reason: "signed_recovery_matrix_node_version_unsupported",
      });
      assert.equal(childProcess.exitCode, 2);
    } else {
      assert.deepEqual(events, [
        "node",
        "repository",
        "resolve",
        "root",
        "residue",
        "output",
        ...(wait ? ["wait"] : []),
      ]);
      assert.equal(childProcess.exitCode, undefined);
      assert.deepEqual(result, {
        contract: "crdd-coordinator/signed-recovery-matrix-parent-loss-child",
        status: "ready",
        reason: "fixed",
        recoveryId: "exact-test-id",
        operationRoot: "owned-test-root",
        manualRecoveryRequired: true,
      });
    }
  };
  for (const wait of [false, true]) {
    await evaluate(body, false, wait);
    await evaluate(body, true, wait);
    await assert.rejects(
      evaluate(body.replace(check, ""), false, wait),
      assert.AssertionError,
    );
    const residueStart = body.indexOf("  const residue =", rootStart);
    assert.ok(residueStart > rootStart);
    const moved =
      body.slice(0, checkStart) +
      body.slice(repositoryStart, residueStart) +
      check +
      body.slice(residueStart);
    await assert.rejects(evaluate(moved, false, wait), assert.AssertionError);
  }
});

/**
 * 公開CLIは引数なし以外を固定JSONでEffect前に拒否するを検証する。
 *
 * @responsibility 公開CLIは引数なし以外を固定JSONでEffect前に拒否するの合否判定を所有する。
 * @trace PRL-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 公開CLIは引数なし以外を固定JSONでEffect前に拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("公開CLIは引数なし以外を固定JSONでEffect前に拒否する", () => {
  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(
        new URL("./manual/verify-recovery-matrix.ts", import.meta.url),
      ),
      "--scenario",
      "timeout",
    ],
    {
      cwd: path.resolve("."),
      encoding: "utf8",
      windowsHide: true,
    },
  );
  assert.equal(result.status, 2);
  const output = JSON.parse(result.stdout);
  assert.equal(output.status, "blocked");
  assert.equal(output.reason, "signed_recovery_matrix_arguments_invalid");
  assert.equal(output.cleanupConfirmed, false);
  assert.equal(output.manualRecoveryRequired, false);
  assert.equal(output.rawProviderOutputReported, false);
  assert.equal(output.hostPathReported, false);
  assert.equal(output.credentialReported, false);
});

/**
 * 回復MatrixのNode子環境をPAや実Matrixから独立して確認する。
 * @trace PRL-ST-004
 * @precondition 実Helper本文だけをメモリ上の所在へ接続する。
 * @stimulus 所在・観測の欠測、非対応OS、必要所在と中立化値を与える。
 * @observation null、限定envと有界Node子の選択済み環境だけ。
 * @oracle 親PATH・Proxy・任意Node設定を継承せず、coverage出力も抑止する。
 * @cleanup 子の同期終了を確認。File・Native・AI・Docker・保持物は操作しない。
 * @boundary Helperの値契約と固定Node子のenv搬送だけ。実回復成立を主張しない。
 */
test("回復Matrixの固定Node子は必要所在だけを搬送しWindowsの暗黙補完を中立化する", () => {
  const source = fs.readFileSync(
    new URL("./manual/verify-recovery-matrix.ts", import.meta.url),
    "utf8",
  );
  const begin = source.indexOf(
    "function createRecoveryMatrixChildEnvironment(",
  );
  const end = source.indexOf("\n/**", begin);
  assert.ok(begin > 0 && end > begin);
  assert.equal(source.includes("createChildProcessEnvironment"), false);
  const body = stripTypeScriptTypes(source.slice(begin, end));
  const windowsDirectory = process.env.SystemRoot ?? "C:\\Windows";
  const profile = "C:\\Users\\fixture";
  const temporary = path.win32.join(profile, "AppData", "Local", "Temp");
  const locations = {
    SystemRoot: windowsDirectory,
    WINDIR: windowsDirectory,
    TEMP: temporary,
    TMP: temporary,
  };
  const neutral = {
    HOMEDRIVE: "",
    HOMEPATH: "",
    LOGONSERVER: "",
    PATH: "",
    SYSTEMDRIVE: "",
    USERDOMAIN: "",
    USERNAME: "",
    USERPROFILE: "",
  };
  const expected = { ...locations, NODE_V8_COVERAGE: "", ...neutral };
  let normal: NodeJS.ProcessEnv | undefined;
  for (const mode of [
    "normal",
    "settings",
    "user",
    "realpath",
    "stat",
    "link",
    "file",
    "root",
    "platform",
  ]) {
    const create = runInNewContext(`(${body})`, {
      process: { platform: mode === "platform" ? "linux" : "win32" },
      path: path.win32,
      getIsolationSettings: () => {
        if (mode === "settings") throw Error("unavailable");
        return { windowsDirectory };
      },
      os: {
        userInfo: () => {
          if (mode === "user") throw Error("unavailable");
          return { homedir: profile };
        },
      },
      fs: {
        realpathSync: {
          native: (value: string) => {
            if (mode === "realpath") throw Error("unavailable");
            return mode === "root" ? "C:\\" : value;
          },
        },
        lstatSync: () => {
          if (mode === "stat") throw Error("unavailable");
          return {
            isDirectory: () => mode !== "file",
            isSymbolicLink: () => mode === "link",
          };
        },
      },
    }) as () => NodeJS.ProcessEnv | null;
    const environment = create();
    if (mode !== "normal") {
      assert.equal(environment, null, mode);
      continue;
    }
    assert.ok(environment);
    assert.deepEqual({ ...environment }, expected);
    normal = environment;
  }
  assert.ok(normal);
  const child = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    const selected={};for(const key of ['SystemRoot','WINDIR','TEMP','TMP','NODE_V8_COVERAGE'])selected[key]=process.env[key];
    const forbidden=['NODE_OPTIONS','NODE_PATH','HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','NO_PROXY'].filter(key=>Object.hasOwn(process.env,key));
    const unneutralized=${JSON.stringify(Object.keys(neutral))}.filter(key=>process.env[key]!=='');
    process.stdout.write(JSON.stringify({selected,forbidden,unneutralized,keys:Object.keys(process.env).sort()}));
  `,
    ],
    {
      env: normal,
      shell: false,
      windowsHide: true,
      encoding: "utf8",
      timeout: 5000,
      maxBuffer: 16384,
    },
  );
  assert.equal(child.error, undefined);
  assert.equal(child.signal, null);
  assert.equal(child.status, 0);
  assert.deepEqual(JSON.parse(child.stdout), {
    selected: { ...locations, NODE_V8_COVERAGE: "" },
    forbidden: [],
    unneutralized: [],
    keys: Object.keys(expected).sort(),
  });
});

/**
 * 回復Matrixの親だけの停止を実本文で反証する。
 * @trace PRL-ST-004
 * @precondition Script本文を模擬ChildProcessへ接続する。
 * @stimulus kill受理・拒否・例外、close欠落、別Signal。
 * @observation 停止回数、回復呼出回数と元Recovery ID。
 * @oracle 正常closeだけ回復へ進み、不成立は元IDを保持して停止する。
 * @cleanup 実Process・Docker・Filesystem書込みは行わない。
 * @boundary 回復検証Scriptの親停止Gate。
 */
test("回復Matrixは親kill失敗・close欠落で回復を発行せず元IDを保持する", async () => {
  const source = fs.readFileSync(
    new URL("./manual/verify-recovery-matrix.ts", import.meta.url),
    "utf8",
  );
  const start = source.indexOf("async function verifyParentLossThenRecover(");
  const end = source.indexOf("\n/**", start);
  assert.ok(start > 0 && end > start);
  const body = stripTypeScriptTypes(source.slice(start, end)).replaceAll(
    "import.meta.url",
    '"file:///fixed-script"',
  );
  const helperStart = source.indexOf("function waitForChildClose(");
  const helperEnd = source.indexOf("\n/**", helperStart);
  const failureStart = source.indexOf("async function finishFailedChild(");
  const failureEnd = source.indexOf("\n/**", failureStart);
  const helpers = stripTypeScriptTypes(
    source.slice(helperStart, helperEnd) +
      source.slice(failureStart, failureEnd),
  );
  class FixtureFailure extends Error {
    readonly recoveryId: string | null;
    constructor(message: string, recoveryId: string | null = null) {
      super(message);
      this.recoveryId = recoveryId;
    }
  }
  for (const mode of ["normal", "false", "throw", "no_close", "wrong_signal"]) {
    let kills = 0,
      recoveries = 0;
    const child = Object.assign(new EventEmitter(), {
      pid: 12345,
      exitCode: null,
      signalCode: null as NodeJS.Signals | null,
      kill: (signal: string) => {
        kills++;
        assert.equal(signal, "SIGKILL");
        if (mode === "throw") throw Error("synthetic_kill_failure");
        if (mode === "false") return false;
        if (mode !== "no_close")
          queueMicrotask(() => {
            child.signalCode = mode === "wrong_signal" ? "SIGTERM" : "SIGKILL";
            child.emit("close");
          });
        return true;
      },
    });
    const invoke = runInNewContext(
      `${helpers};${body};verifyParentLossThenRecover`,
      {
        AbortController,
        createRecoveryMatrixChildEnvironment: () => ({}),
        spawn: () => child,
        process: { execPath: "fixed-node", cwd: () => "fixed-root" },
        fileURLToPath: () => "fixed-script",
        INTERNAL_CHILD_ARGUMENT: "fixed-child",
        CHILD_READY_CONTRACT: "fixed-ready",
        CHILD_EXIT_TIMEOUT_MS: 5,
        setTimeout,
        clearTimeout,
        RecoveryMatrixFailure: FixtureFailure,
        waitForChildReady: async () => ({
          contract: "fixed-ready",
          status: "ready",
          recoveryId: "fixed-recovery",
          manualRecoveryRequired: true,
          operationRoot: "fixed-root",
        }),
        getRepositoryFromWorkingDirectory: () => ({
          status: "completed",
          capability: "fixed-repository",
        }),
        resolveVerifiedRepositoryRoot: () => "fixed-root",
        recoverExecution: (
          request: { recoveryId: string },
          access: { rootCapability: string },
          signal: AbortSignal,
        ) => {
          assert.deepEqual({ ...request }, { recoveryId: "fixed-recovery" });
          assert.deepEqual(
            { ...access },
            { rootCapability: "fixed-repository" },
          );
          assert.equal(signal.aborted, false);
          recoveries++;
          return {};
        },
        recoveryCompleted: () => true,
      },
    ) as () => Promise<unknown>;
    let error: unknown;
    try {
      await invoke();
    } catch (failure) {
      error = failure;
    }
    assert.equal(kills, 1, mode);
    assert.equal(recoveries, mode === "normal" ? 1 : 0, mode);
    if (mode === "normal") assert.equal(error, undefined);
    else {
      assert.ok(error instanceof FixtureFailure);
      assert.equal(error.recoveryId, "fixed-recovery");
    }
    child.emit("close");
  }
});

/**
 * 両固定子のready前失敗を、実待機・清掃本文と有限イベントで反証する。
 * @trace PRL-ST-004
 * @precondition 子ProcessはEventEmitter、I/Oはメモリstream。
 * @stimulus timeout、不正JSON／契約、早期exit、error、停止拒否／throw、close遅延／欠落。
 * @observation 一次理由、停止回数、close事実、元ID、回復件数、終了後の購読。
 * @oracle close未確認を成功にせず、一次理由を清掃失敗で上書きしない。
 * @cleanup 実Process・Filesystem・Docker資源は作らない。全購読・timerを解除。
 */
test("回復Matrixの両子はready前失敗でも停止後closeを確認し一次理由を保持する", async () => {
  const source = fs.readFileSync(
    new URL("./manual/verify-recovery-matrix.ts", import.meta.url),
    "utf8",
  );
  const declaration = (name: string) => {
    const start = source.indexOf(name);
    const end = source.indexOf("\n/**", start);
    assert.ok(start > 0 && end > start, name);
    return stripTypeScriptTypes(source.slice(start, end)).replaceAll(
      "import.meta.url",
      '"file:///fixed-script"',
    );
  };
  const shared = [
    "class RecoveryMatrixFailure",
    "function waitForChildReady(",
    "function waitForChildClose(",
    "async function finishFailedChild(",
  ]
    .map(declaration)
    .join("\n");
  for (const name of [
    "verifyParentLossThenRecover",
    "verifyCleanupUnknownThenRecover",
  ]) {
    const body = declaration(`async function ${name}(`);
    for (const mode of [
      "timeout",
      "json",
      "contract",
      "early_exit",
      "early_close",
      "error",
      "kill_false",
      "kill_throw",
      "no_close",
      "exit_without_close",
      "late_error",
      "recovery_throw",
    ]) {
      let kills = 0,
        recoveries = 0;
      const stdout = new PassThrough();
      const child = Object.assign(new EventEmitter(), {
        pid: 12345,
        stdout,
        exitCode: null as number | null,
        signalCode: null as NodeJS.Signals | null,
        kill: () => {
          kills++;
          if (mode === "kill_throw") throw Error("synthetic_stop_failed");
          if (mode === "kill_false") return false;
          if (mode === "late_error")
            child.emit("error", Error("late_stop_error"));
          if (mode !== "no_close" && mode !== "exit_without_close")
            queueMicrotask(() => {
              child.signalCode = "SIGKILL";
              child.emit("close");
            });
          else if (mode === "exit_without_close") {
            child.signalCode = "SIGKILL";
            child.emit("exit");
          }
          return true;
        },
      });
      const ready = {
        contract: "fixed-ready",
        status: "ready",
        recoveryId: "fixed-recovery",
        manualRecoveryRequired: true,
        operationRoot: "fixed-root",
      };
      const invoke = runInNewContext(`${shared};${body};${name}`, {
        Error,
        AbortController,
        setTimeout,
        clearTimeout,
        CHILD_READY_TIMEOUT_MS: 5,
        CHILD_EXIT_TIMEOUT_MS: 5,
        CHILD_READY_CONTRACT: "fixed-ready",
        INTERNAL_CHILD_ARGUMENT: "fixed-child",
        INTERNAL_CLEANUP_UNKNOWN_CHILD_ARGUMENT: "fixed-cleanup-child",
        createRecoveryMatrixChildEnvironment: () => ({}),
        process: { execPath: "fixed-node", cwd: () => "fixed-root" },
        fileURLToPath: () => "fixed-script",
        spawn: () => {
          queueMicrotask(() => {
            if (mode === "early_close") {
              child.emit("close");
            } else if (mode === "early_exit") {
              child.exitCode = 1;
              child.emit("exit");
              queueMicrotask(() => child.emit("close"));
            } else if (mode === "error") {
              child.emit("error", Error("synthetic_spawn_failed"));
              queueMicrotask(() => child.emit("close"));
            } else if (mode === "json") stdout.emit("data", "{invalid\n");
            else if (mode === "contract")
              stdout.emit(
                "data",
                `${JSON.stringify({ ...ready, contract: "other" })}\n`,
              );
            else if (mode === "recovery_throw") {
              stdout.emit("data", `${JSON.stringify(ready)}\n`);
              if (name === "verifyCleanupUnknownThenRecover")
                queueMicrotask(() => {
                  child.exitCode = 0;
                  child.emit("close");
                });
            }
          });
          return child;
        },
        getRepositoryFromWorkingDirectory: () => ({
          status: "completed",
          capability: "fixed-repository",
        }),
        resolveVerifiedRepositoryRoot: () => "fixed-root",
        recoverExecution: (
          request: { recoveryId: string },
          access: { rootCapability: string },
          signal: AbortSignal,
        ) => {
          assert.deepEqual({ ...request }, { recoveryId: "fixed-recovery" });
          assert.deepEqual(
            { ...access },
            { rootCapability: "fixed-repository" },
          );
          assert.equal(signal.aborted, false);
          recoveries++;
          throw Error("synthetic_recovery_failed");
        },
        recoveryCompleted: () => false,
      }) as () => Promise<unknown>;
      let error:
        | {
            message: string;
            recoveryId: string | null;
            manualRecoveryRequired: boolean;
            childProcessTerminationObserved: boolean;
            childProcessStopFailure: string | null;
          }
        | undefined;
      try {
        await invoke();
      } catch (caught) {
        error = caught as typeof error;
      }
      assert.ok(error, `${name}:${mode}`);
      assert.equal(error.manualRecoveryRequired, true);
      assert.equal(
        error.recoveryId,
        mode === "recovery_throw" ? "fixed-recovery" : null,
      );
      assert.equal(recoveries, mode === "recovery_throw" ? 1 : 0);
      assert.equal(
        kills,
        ["early_exit", "early_close"].includes(mode) ||
          (mode === "recovery_throw" &&
            name === "verifyCleanupUnknownThenRecover")
          ? 0
          : 1,
      );
      assert.equal(
        error.childProcessTerminationObserved,
        ![
          "kill_false",
          "kill_throw",
          "no_close",
          "exit_without_close",
        ].includes(mode),
      );
      assert.equal(
        error.childProcessStopFailure,
        ["kill_false", "kill_throw"].includes(mode)
          ? "stop_request_failed"
          : ["no_close", "exit_without_close"].includes(mode)
            ? "close_unconfirmed"
            : null,
      );
      if (
        [
          "timeout",
          "kill_false",
          "kill_throw",
          "no_close",
          "exit_without_close",
          "late_error",
        ].includes(mode)
      )
        assert.equal(
          error.message,
          "signed_recovery_matrix_parent_child_timeout",
        );
      if (mode === "json")
        assert.equal(
          error.message,
          "signed_recovery_matrix_parent_child_output_invalid",
        );
      if (["early_exit", "early_close"].includes(mode))
        assert.equal(
          error.message,
          "signed_recovery_matrix_parent_child_exited_early",
        );
      if (mode === "error")
        assert.equal(error.message, "synthetic_spawn_failed");
      if (mode === "recovery_throw")
        assert.equal(error.message, "synthetic_recovery_failed");
      assert.equal(child.listenerCount("close"), 0);
      assert.equal(child.listenerCount("error"), 0);
      assert.equal(child.listenerCount("exit"), 0);
      assert.equal(stdout.listenerCount("data"), 0);
    }
  }
});

/**
 * @trace PRL-ST-004
 * @precondition 実Node子は固定の不正JSON一行と2秒以内の自発終了だけ。
 * @stimulus Matrixの実ready待機・停止・close確認を固定子へ接続する。
 * @observation 元子のclose、Signal、購読解除、元失敗理由。
 * @oracle Recoveryを発行せず、実子のclose後にだけ失敗が返る。
 * @cleanup 元子はclose確認済み。File・Native・Docker資源なし。
 */
test("回復Matrixのready前拒否は固定Node実子のcloseを待って返る", async () => {
  const source = fs.readFileSync(
    new URL("./manual/verify-recovery-matrix.ts", import.meta.url),
    "utf8",
  );
  const declaration = (name: string) => {
    const start = source.indexOf(name);
    const end = source.indexOf("\n/**", start);
    assert.ok(start > 0 && end > start);
    return stripTypeScriptTypes(source.slice(start, end)).replaceAll(
      "import.meta.url",
      '"file:///fixed-script"',
    );
  };
  const shared = [
    "class RecoveryMatrixFailure",
    "function waitForChildReady(",
    "function waitForChildClose(",
    "async function finishFailedChild(",
  ]
    .map(declaration)
    .join("\n");
  for (const name of [
    "verifyParentLossThenRecover",
    "verifyCleanupUnknownThenRecover",
  ]) {
    let child: ChildProcess | null = null;
    let closed = false;
    const invoke = runInNewContext(
      `${shared};${declaration(`async function ${name}(`)};${name}`,
      {
        Error,
        setTimeout,
        clearTimeout,
        CHILD_READY_TIMEOUT_MS: 60000,
        CHILD_EXIT_TIMEOUT_MS: 10000,
        CHILD_READY_CONTRACT: "fixed-ready",
        INTERNAL_CHILD_ARGUMENT: "fixed-child",
        INTERNAL_CLEANUP_UNKNOWN_CHILD_ARGUMENT: "fixed-cleanup-child",
        process: { execPath: process.execPath, cwd: () => process.cwd() },
        fileURLToPath: () => "fixed-script",
        createRecoveryMatrixChildEnvironment: () => ({
          SystemRoot: process.env.SystemRoot,
          WINDIR: process.env.SystemRoot,
          NODE_V8_COVERAGE: "",
        }),
        spawn: (_exe: string, _args: string[], options: object) => {
          child = spawn(
            process.execPath,
            [
              "-e",
              'process.stdout.write("{invalid\\n");setTimeout(()=>{},2000);',
            ],
            options,
          );
          child.once("close", () => {
            closed = true;
          });
          return child;
        },
        recoverDockerIsolationProbe: () => {
          throw Error("must_not_recover");
        },
      },
    ) as () => Promise<unknown>;
    await assert.rejects(invoke(), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(
        error.message,
        "signed_recovery_matrix_parent_child_output_invalid",
      );
      assert.equal(
        (error as Error & { childProcessTerminationObserved: boolean })
          .childProcessTerminationObserved,
        true,
      );
      return true;
    });
    assert.ok(closed);
    assert.ok(child);
    assert.equal((child as ChildProcess).signalCode, "SIGKILL");
    assert.equal((child as ChildProcess).listenerCount("close"), 0);
    assert.equal((child as ChildProcess).listenerCount("error"), 0);
  }
});
