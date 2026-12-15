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
import path from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  CHILD_READY_CONTRACT,
  createRecoveryMatrixChildEnvironment,
  describeRecoveryMatrixContract,
  RECOVERY_MATRIX_CONTRACT,
  RECOVERY_MATRIX_CONTRACT_REVISION,
  runRecoveryMatrixResidueChild,
  runRecoveryMatrixVerification,
  verifyCleanupUnknownThenRecover,
  verifyParentLossThenRecover,
} from "./manual/verify-recovery-matrix.ts";
import { projectVerificationResult } from "../support/verification-result-record.ts";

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
 * 固定の回復検証の開始条件と七形の完了報告を確認する。
 * @trace PRL-ST-004
 * @precondition 現行の検証関数へ有限のシナリオを渡す。
 * @stimulus 対応・未対応Node、元参照付きの回復失敗、自由記述の例外を与える。
 * @observation 実行順、公開結果、元の回復参照。
 * @oracle 未対応Nodeでは処置を始めず、失敗後の処置を発行しない。
 * @cleanup メモリ内の子代役だけ。実Docker・Hostの作業領域を作らない。
 */
test("回復MatrixはNodeの事前確認、七形の実行順、失敗時の元参照を保つ", async () => {
  const recoveryId = "docker-task.00000000-0000-4000-8000-aaaaaaaaaaaa";
  const summary = {
    status: "verified",
    reason: "fixed",
    cleanup: "confirmed",
    residualOperationDirectory: false,
  } as const;
  for (const mode of [
    "unsupported",
    "completed",
    "recovery_failure",
    "other_failure",
  ] as const) {
    const events: string[] = [];
    const result = await runRecoveryMatrixVerification({
      readNodeVersion: () => {
        events.push("node");
        return mode === "unsupported" ? "24.11.9" : "24.12.0";
      },
      verifyFailures: async () => {
        events.push("failures");
        return {
          scenarios: [
            "nonzero_exit",
            "timeout",
            "output_limit",
            "invalid_output",
          ].map((scenario) => ({
            scenario,
            ...summary,
            internalDetail: "PRIVATE",
          })),
        };
      },
      verifyCancellation: async () => {
        events.push("cancel");
        return { ...summary, internalDetail: "PRIVATE" };
      },
      verifyCleanup: async () => {
        events.push("cleanup");
        if (mode === "other_failure") throw new Error("not a public reason");
        if (mode !== "recovery_failure")
          return { scenario: "cleanup_observation_unknown_then_recover" };

        const stdout = new PassThrough();
        const child = Object.assign(new EventEmitter(), {
          pid: 1,
          stdout,
          exitCode: null as number | null,
          signalCode: null,
          kill: () => assert.fail("完了した子を停止しない"),
        });
        try {
          return await verifyCleanupUnknownThenRecover({
            readEnvironment: () => ({}),
            startChild: () => {
              queueMicrotask(() => {
                stdout.write(
                  `${JSON.stringify({
                    contract: CHILD_READY_CONTRACT,
                    status: "ready",
                    recoveryId,
                    manualRecoveryRequired: true,
                  })}\n`,
                );
                queueMicrotask(() => {
                  child.exitCode = 0;
                  child.emit("close");
                });
              });
              return child as unknown as ChildProcess;
            },
            recover: async (requested, signal) => {
              events.push("recover");
              assert.equal(requested, recoveryId);
              assert.equal(signal.aborted, false);
              assert.equal(child.exitCode, 0);
              throw new Error("fixed_recovery_failed");
            },
            readyTimeoutMs: 10_000,
            closeTimeoutMs: 10_000,
          });
        } finally {
          stdout.destroy();
        }
      },
      verifyParentLoss: async () => {
        events.push("parent");
        return { scenario: "parent_process_loss_then_fresh_recovery" };
      },
    });
    if (mode === "completed") {
      assert.deepEqual(events, [
        "node",
        "failures",
        "cancel",
        "cleanup",
        "parent",
      ]);
      assert.equal(result.status, "completed");
      assert.equal(
        result.contract,
        "crdd-coordinator/signed-recovery-matrix-verification",
      );
      assert.equal(result.contractRevision, 3);
      assert.equal(result.packageVerification, "not_required");
      assert.equal(result.signatureRequired, false);
      assert.equal(result.cleanupConfirmed, true);
      assert.deepEqual(
        result.scenarios.map((item) => item.scenario),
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
      assert.doesNotMatch(JSON.stringify(result), /PRIVATE/u);
      continue;
    }
    assert.deepEqual(
      events,
      mode === "unsupported"
        ? ["node"]
        : [
            "node",
            "failures",
            "cancel",
            "cleanup",
            ...(mode === "recovery_failure" ? ["recover"] : []),
          ],
    );
    const recoveryFailure = mode === "recovery_failure";
    assert.deepEqual(result, {
      contract: RECOVERY_MATRIX_CONTRACT,
      contractRevision: RECOVERY_MATRIX_CONTRACT_REVISION,
      status: "blocked",
      reason:
        mode === "unsupported"
          ? "signed_recovery_matrix_node_version_unsupported"
          : recoveryFailure
            ? "fixed_recovery_failed"
            : "signed_recovery_matrix_failed_closed",
      cleanupConfirmed: false,
      manualRecoveryRequired: recoveryFailure,
      rawProviderOutputReported: false,
      hostPathReported: false,
      credentialReported: false,
      ...(recoveryFailure
        ? {
            recoveryId,
            childProcessTerminationObserved: true,
            childProcessStopFailure: null,
          }
        : {}),
    });
  }
});

/**
 * 回復検証の子が、Node確認と資源準備の両方を通ってから待機することを確認する。
 * @trace PRL-ST-004
 * @precondition 現行の子の実行関数へ有限の残存生成・出力・停止待機を接続する。
 * @stimulus 未対応Node、資源準備の失敗、資源準備の成功を二つの待機モードに渡す。
 * @observation 資源作成・出力・終了指定・停止待機の順と元の参照。
 * @oracle 未対応では資源生成なし、準備の失敗では停止を待たない。
 * @cleanup 実子・実Docker・実ファイルは作成しない。
 */
test("回復Matrixの両子モードはNode確認前に資源を作らず、応答後だけ停止を待つ", async () => {
  for (const wait of [false, true]) {
    for (const mode of ["unsupported", "blocked", "ready"] as const) {
      const events: string[] = [];
      const output: unknown[] = [];
      let exitCode: number | undefined;
      let rejectStop: ((error: Error) => void) | undefined;
      const stop = new Promise<never>((_resolve, reject) => {
        rejectStop = reject;
      });
      const residue = {
        status: mode === "ready" ? "ready" : "blocked",
        reason: "fixed",
        recoveryId: "docker-task.00000000-0000-4000-8000-aaaaaaaaaaaa",
        operationRoot: "owned-test-root",
        manualRecoveryRequired: true,
      } as const;
      const running = runRecoveryMatrixResidueChild(wait, {
        readNodeVersion: () => {
          events.push("node");
          return mode === "unsupported" ? "24.11.9" : "24.12.0";
        },
        createResidue: () => {
          events.push("residue");
          return residue;
        },
        write: (line) => {
          events.push("output");
          output.push(JSON.parse(line));
        },
        setExitCode: (code) => {
          events.push("block");
          assert.equal(exitCode, undefined);
          exitCode = code;
        },
        waitForStop: () => {
          events.push("wait");
          return stop;
        },
      });
      if (mode === "ready" && wait) {
        let settled = false;
        const settlement = running.then(
          () => {
            settled = true;
          },
          () => {
            settled = true;
          },
        );
        await new Promise<void>((resolve) => setImmediate(resolve));
        assert.equal(settled, false);
        assert.ok(rejectStop);
        rejectStop(Error("fixed_wait_boundary"));
        await assert.rejects(running, /fixed_wait_boundary/u);
        await settlement;
      } else await running;
      assert.equal(exitCode, mode === "ready" ? undefined : 2);
      assert.deepEqual(events, [
        "node",
        ...(mode === "unsupported" ? [] : ["residue"]),
        "output",
        ...(mode !== "ready" ? ["block"] : wait ? ["wait"] : []),
      ]);
      assert.deepEqual(output, [
        mode === "unsupported"
          ? {
              contract: CHILD_READY_CONTRACT,
              status: "blocked",
              reason: "signed_recovery_matrix_node_version_unsupported",
            }
          : { contract: CHILD_READY_CONTRACT, ...residue },
      ]);
    }
  }
});

/**
 * 現行の検証用資源作成・取消・再入場が、同じ確認済みリポジトリ環境を下位へ渡す。
 * @trace PRL-ST-004
 * @precondition リポジトリ観測・資源作成・公開回復は有限代役。検証器の実関数を使う。
 * @oracle 対象不明では未発行。取消検証が不成立なら次のシナリオを起動せず、残存時は元の回復参照を最終報告と記録に保持する。
 */
test("回復Matrixは確認済みのリポジトリに残存作成・取消・元の回復参照を結び付ける", async (t) => {
  const repositoryModule = await import("../support/git-repository.ts");
  const environmentModule = await import(
    "../support/repository-environment.ts"
  );
  const probeModule = await import("../support/probe-verification.ts");
  const lifecycleModule = await import("../../src/lifecycle/environment.ts");
  const hostModule = await import("../../src/lifecycle/host.ts");
  const apiModule = await import("../../src/api.ts");
  const directory = process.cwd();
  const repository = Object.freeze({});
  const environment = Object.freeze({});
  const owned = Object.freeze({ root: "synthetic-owned-root" });
  const recoveryId = "docker-task.00000000-0000-4000-8000-aaaaaaaaaaaa";
  const cancellationRecoveryId = "host-operation.OP-123456";
  const signal = new AbortController().signal;
  const events: string[] = [];
  let repositoryFound = true;
  let rootVerified = true;
  let cancellationNeedsRecovery = false;
  let canDiscloseCancellationRecovery = true;
  let cancellationInitializationFailed = false;
  const initializationError = Error("PRIVATE-INITIALIZATION-REASON");
  const recovered = {
    status: "recovered",
    hostCleanupCompleted: true,
    recoveryId: null,
  };
  const mocks = [
    t.mock.module(import.meta.resolve("../support/git-repository.ts"), {
      namedExports: {
        ...repositoryModule,
        getTestRepositoryFromWorkingDirectory: (candidate: unknown) => {
          events.push("repository");
          assert.equal(candidate, directory);
          return repositoryFound
            ? { status: "completed", capability: repository }
            : { status: "blocked" };
        },
        resolveTestRepositoryRoot: (candidate: unknown) => {
          events.push("root");
          assert.equal(candidate, repository);
          return rootVerified ? directory : null;
        },
      },
    }),
    t.mock.module(import.meta.resolve("../support/repository-environment.ts"), {
      namedExports: {
        ...environmentModule,
        testEnvironmentOf: (candidate: unknown) => {
          events.push("environment");
          assert.equal(candidate, repository);
          return environment;
        },
      },
    }),
    t.mock.module(import.meta.resolve("../../src/lifecycle/environment.ts"), {
      namedExports: {
        ...lifecycleModule,
        createDoctorIsolationOperation: (candidate: unknown) => {
          events.push("owned");
          assert.equal(candidate, environment);
          if (cancellationInitializationFailed) throw initializationError;
          return owned;
        },
        classifyDoctorOperationInitializationFailure: (error: unknown) => {
          events.push("initialization-failed");
          assert.equal(error, initializationError);
          return {
            reason: "doctor_operation_initialization_cleanup_unknown",
            hostRecoveryId: canDiscloseCancellationRecovery
              ? cancellationRecoveryId
              : null,
            manualRecoveryRequired: true,
          };
        },
      },
    }),
    t.mock.module(import.meta.resolve("../../src/lifecycle/host.ts"), {
      namedExports: {
        ...hostModule,
        canDiscloseWorkProbeRecovery: (candidate: unknown) => {
          events.push("disclosure");
          assert.equal(candidate, owned);
          return canDiscloseCancellationRecovery;
        },
      },
    }),
    t.mock.module(import.meta.resolve("../support/probe-verification.ts"), {
      namedExports: {
        ...probeModule,
        runSimulatedProviderCancellationVerification: async (
          candidate: unknown,
        ) => {
          events.push("cancel");
          assert.equal(candidate, owned);
          return {
            status: "blocked",
            reason: "PRIVATE-CANCELLATION-REASON",
            recoveryId: cancellationNeedsRecovery
              ? cancellationRecoveryId
              : null,
            manualRecoveryRequired: cancellationNeedsRecovery,
          };
        },
        createSimulatedProviderRecoverableResidue: (candidate: unknown) => {
          events.push("residue");
          assert.equal(candidate, owned);
          return {
            status: "ready",
            reason: "synthetic",
            recoveryId,
            manualRecoveryRequired: true,
          };
        },
      },
    }),
    t.mock.module(import.meta.resolve("../../src/api.ts"), {
      namedExports: {
        ...apiModule,
        recoverExecution: async (
          request: unknown,
          context: unknown,
          incoming: unknown,
        ) => {
          events.push("recover");
          assert.deepEqual(request, { recoveryId });
          assert.deepEqual(context, { environment });
          assert.equal(
            (context as { environment: unknown }).environment,
            environment,
          );
          assert.equal(incoming, signal);
          return recovered;
        },
      },
    }),
  ];
  let matrix: typeof import("./manual/verify-recovery-matrix.ts");
  let cancellation: typeof import("./manual/verify-simulated-provider-cancellation.ts");
  try {
    matrix = await import(
      new URL(
        "./manual/verify-recovery-matrix.ts?recovery-repository",
        import.meta.url,
      ).href
    );
    cancellation = await import(
      new URL(
        "./manual/verify-simulated-provider-cancellation.ts?recovery-repository",
        import.meta.url,
      ).href
    );
  } finally {
    for (const mock of mocks.reverse()) mock.restore();
  }
  for (const unavailable of ["repository", "root"] as const) {
    repositoryFound = unavailable !== "repository";
    rootVerified = false;
    const expected =
      unavailable === "repository" ? ["repository"] : ["repository", "root"];
    assert.throws(
      () => matrix.createRecoveryMatrixResidue(),
      /repository_identity_unavailable/u,
    );
    assert.deepEqual(events.splice(0), expected);
    await assert.rejects(
      matrix.recoverMatrixTarget(recoveryId, signal),
      (error) =>
        error instanceof Error &&
        error.message === "repository_identity_unavailable" &&
        "recoveryId" in error &&
        error.recoveryId === recoveryId,
    );
    assert.deepEqual(events.splice(0), expected);
  }
  repositoryFound = true;
  rootVerified = true;
  assert.deepEqual(matrix.createRecoveryMatrixResidue(), {
    status: "ready",
    reason: "synthetic",
    recoveryId,
    manualRecoveryRequired: true,
    operationRoot: owned.root,
  });
  assert.deepEqual(events.splice(0), [
    "repository",
    "root",
    "environment",
    "owned",
    "residue",
  ]);
  assert.equal(await matrix.recoverMatrixTarget(recoveryId, signal), recovered);
  assert.deepEqual(events.splice(0), [
    "repository",
    "root",
    "environment",
    "recover",
  ]);

  for (const [needsRecovery, canDisclose, initializationFailed] of [
    [false, false, false],
    [true, true, false],
    [true, false, false],
    [true, true, true],
    [true, false, true],
  ] as const) {
    cancellationNeedsRecovery = needsRecovery;
    canDiscloseCancellationRecovery = canDisclose;
    cancellationInitializationFailed = initializationFailed;
    const expectedRecoveryId =
      needsRecovery && canDisclose ? cancellationRecoveryId : null;
    const result = await runRecoveryMatrixVerification({
      readNodeVersion: () => "24.12.0",
      verifyFailures: async () => ({ scenarios: [] }),
      verifyCancellation: cancellation.verifySimulatedProviderCancellation,
      verifyCleanup: async () =>
        assert.fail("取消不成立後に清掃シナリオを起動しない"),
      verifyParentLoss: async () =>
        assert.fail("取消不成立後に親喪失シナリオを起動しない"),
    });
    assert.deepEqual(events.splice(0), [
      "repository",
      "root",
      "environment",
      "owned",
      ...(initializationFailed
        ? ["initialization-failed"]
        : ["cancel", ...(needsRecovery ? ["disclosure"] : [])]),
    ]);
    assert.deepEqual(result, {
      contract: RECOVERY_MATRIX_CONTRACT,
      contractRevision: RECOVERY_MATRIX_CONTRACT_REVISION,
      status: "blocked",
      reason: "simulated_provider_cancellation_verification_failed",
      cleanupConfirmed: false,
      manualRecoveryRequired: needsRecovery,
      recoveryId: expectedRecoveryId,
      rawProviderOutputReported: false,
      hostPathReported: false,
      credentialReported: false,
    });
    const recorded = projectVerificationResult(result);
    assert.equal(recorded.reason, result.reason);
    assert.equal(recorded.recoveryId, expectedRecoveryId);
    assert.equal(recorded.manualRecoveryRequired, needsRecovery);
    assert.equal(recorded.recoveryFieldsComplete, true);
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
test("Host Process: 公開CLIは引数なし以外を固定JSONでEffect前に拒否する", () => {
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
 * @precondition 現行の環境組立てへ有限のHost観測を接続する。
 * @stimulus 所在・観測の欠測、非対応OS、必要所在と中立化値を与える。
 * @observation null、限定envと有界Node子の選択済み環境だけ。
 * @oracle 親PATH・Proxy・任意Node設定を継承せず、coverage出力も抑止する。
 * @cleanup 子の同期終了を確認。File・Native・AI・Docker・保持物は操作しない。
 * @boundary Helperの値契約と固定Node子のenv搬送だけ。実回復成立を主張しない。
 */
test("Host Process: 回復Matrixの固定Node子は必要所在だけを搬送しWindowsの暗黙補完を中立化する", () => {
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
    const observed: string[] = [];
    const environment = createRecoveryMatrixChildEnvironment(
      mode === "platform" ? "linux" : "win32",
      {
        windowsDirectory: () => {
          observed.push("settings");
          if (mode === "settings") throw Error("unavailable");
          return windowsDirectory;
        },
        homeDirectory: () => {
          observed.push("home");
          if (mode === "user") throw Error("unavailable");
          return profile;
        },
        realpath: (value) => {
          observed.push(value);
          if (mode === "realpath") throw Error("unavailable");
          return mode === "root" && value === temporary ? "C:\\" : value;
        },
        kind: (directory) => {
          observed.push(directory);
          if (mode === "stat") throw Error("unavailable");
          return {
            isDirectory: () => mode !== "file",
            isSymbolicLink: () => mode === "link",
          };
        },
      },
    );
    assert.deepEqual(
      observed,
      mode === "platform"
        ? []
        : mode === "settings"
          ? ["settings"]
          : mode === "user"
            ? ["settings", "home"]
            : mode === "realpath"
              ? ["settings", "home", profile]
              : mode === "root"
                ? ["settings", "home", profile, temporary, "C:\\"]
                : ["settings", "home", profile, temporary, temporary],
    );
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
 * 回復Matrixの元の子の停止と、同じ回復参照での再入場を確認する。
 * @trace PRL-ST-004
 * @precondition 現行の親喪失の検証関数を子プロセス代役と有限の回復先へ接続する。
 * @stimulus kill受理・拒否・例外、close欠落、別Signal。
 * @observation 停止回数、回復呼出回数と元Recovery ID。
 * @oracle 正常closeだけ回復へ進み、不成立は元IDを保持して停止する。
 * @cleanup 実Process・Docker・Filesystem書込みは行わない。
 * @boundary 回復検証Scriptの親停止Gate。
 */
test("回復Matrixは親kill失敗・close欠落で回復を発行せず元IDを保持する", async () => {
  const recoveryId = "docker-task.00000000-0000-4000-8000-aaaaaaaaaaaa";
  for (const mode of ["normal", "false", "throw", "no_close", "wrong_signal"]) {
    let kills = 0,
      recoveries = 0;
    let closed = false;
    const stdout = new PassThrough();
    const child = Object.assign(new EventEmitter(), {
      pid: 12345,
      stdout,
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
            closed = true;
            child.emit("close");
          });
        return true;
      },
    });
    const environment = {};
    const expectedEntry = fileURLToPath(
      new URL("./manual/verify-recovery-matrix.ts", import.meta.url),
    );
    let error: unknown;
    try {
      await verifyParentLossThenRecover({
        readEnvironment: () => environment,
        startChild: (executable, args, options) => {
          assert.equal(executable, process.execPath);
          assert.deepEqual(args, [
            expectedEntry,
            "--internal-parent-loss-child",
          ]);
          assert.equal(options.env, environment);
          assert.equal(options.shell, false);
          assert.deepEqual(options.stdio, ["ignore", "pipe", "pipe"]);
          queueMicrotask(() =>
            stdout.write(
              `${JSON.stringify({
                contract: CHILD_READY_CONTRACT,
                status: "ready",
                recoveryId,
                manualRecoveryRequired: true,
              })}\n`,
            ),
          );
          return child as unknown as ChildProcess;
        },
        // ここでは実Docker・保存へ進めない。渡された参照とclose観測だけを記録する。
        recover: async (requested, signal) => {
          recoveries++;
          assert.equal(requested, recoveryId);
          assert.equal(signal.aborted, false);
          assert.equal(closed, true);
          return {
            status: "recovered",
            hostCleanupCompleted: true,
            recoveryId: null,
          };
        },
        readyTimeoutMs: 10_000,
        closeTimeoutMs: 5,
      });
    } catch (failure) {
      error = failure;
    }
    assert.equal(kills, 1, mode);
    assert.equal(recoveries, mode === "normal" ? 1 : 0, mode);
    if (mode === "normal") assert.equal(error, undefined);
    else {
      assert.ok(error instanceof Error && "recoveryId" in error);
      assert.equal(error.recoveryId, recoveryId);
      assert.equal(
        error.message,
        mode === "false" || mode === "throw"
          ? "signed_recovery_matrix_parent_child_kill_failed"
          : "signed_recovery_matrix_parent_child_exit_unconfirmed",
      );
    }
    assert.equal(child.listenerCount("close"), 0);
    assert.equal(child.listenerCount("error"), 0);
    assert.equal(stdout.listenerCount("data"), 0);
    stdout.destroy();
  }
});

/**
 * 両固定子のready前の失敗を、現行の待機・清掃関数と有限イベントで確認する。
 * @trace PRL-ST-004
 * @precondition 子ProcessはEventEmitter、I/Oはメモリstream。
 * @stimulus timeout、不正JSON／契約、早期exit、error、停止拒否／throw、close遅延／欠落。
 * @observation 一次理由、停止回数、close事実、元ID、回復件数、終了後の購読。
 * @oracle close未確認を成功にせず、一次理由を清掃失敗で上書きしない。
 * @cleanup 実Process・Filesystem・Docker資源は作らない。全購読・timerを解除。
 */
test("回復Matrixの両子はready前失敗でも停止後closeを確認し一次理由を保持する", async () => {
  for (const verify of [
    verifyParentLossThenRecover,
    verifyCleanupUnknownThenRecover,
  ]) {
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
      "ready_exit_without_close",
    ]) {
      if (
        mode === "ready_exit_without_close" &&
        verify !== verifyCleanupUnknownThenRecover
      )
        continue;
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
        contract: CHILD_READY_CONTRACT,
        status: "ready",
        recoveryId: "fixed-recovery",
        manualRecoveryRequired: true,
        operationRoot: "fixed-root",
      };
      const invoke = () =>
        verify({
          readyTimeoutMs: 5,
          closeTimeoutMs: 5,
          readEnvironment: () => ({}),
          startChild: (executable, args, options) => {
            assert.equal(executable, process.execPath);
            assert.deepEqual(args, [
              fileURLToPath(
                new URL("./manual/verify-recovery-matrix.ts", import.meta.url),
              ),
              verify === verifyParentLossThenRecover
                ? "--internal-parent-loss-child"
                : "--internal-cleanup-unknown-child",
            ]);
            assert.equal(options.cwd, process.cwd());
            assert.equal(options.shell, false);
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
              else if (
                mode === "recovery_throw" ||
                mode === "ready_exit_without_close"
              ) {
                stdout.emit("data", `${JSON.stringify(ready)}\n`);
                if (verify === verifyCleanupUnknownThenRecover)
                  queueMicrotask(() => {
                    child.exitCode = 0;
                    child.emit("exit");
                    if (mode === "recovery_throw") child.emit("close");
                  });
              }
            });
            return child as unknown as ChildProcess;
          },
          recover: async (recoveryId, signal) => {
            recoveries++;
            assert.equal(recoveryId, ready.recoveryId);
            assert.equal(signal.aborted, false);
            assert.equal(
              child.exitCode === 0 || child.signalCode === "SIGKILL",
              true,
            );
            throw Error("synthetic_recovery_failed");
          },
        });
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
      assert.ok(error, `${verify.name}:${mode}`);
      assert.equal(error.manualRecoveryRequired, true);
      assert.equal(
        error.recoveryId,
        mode === "recovery_throw" || mode === "ready_exit_without_close"
          ? "fixed-recovery"
          : null,
      );
      assert.equal(recoveries, mode === "recovery_throw" ? 1 : 0);
      assert.equal(
        kills,
        ["early_exit", "early_close", "ready_exit_without_close"].includes(
          mode,
        ) ||
          (mode === "recovery_throw" &&
            verify === verifyCleanupUnknownThenRecover)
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
          "ready_exit_without_close",
        ].includes(mode),
      );
      assert.equal(
        error.childProcessStopFailure,
        ["kill_false", "kill_throw"].includes(mode)
          ? "stop_request_failed"
          : [
                "no_close",
                "exit_without_close",
                "ready_exit_without_close",
              ].includes(mode)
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
      if (mode === "ready_exit_without_close")
        assert.equal(
          error.message,
          "signed_recovery_matrix_cleanup_child_exit_unconfirmed",
        );
      assert.equal(child.listenerCount("close"), 0);
      assert.equal(child.listenerCount("error"), 0);
      assert.equal(child.listenerCount("exit"), 0);
      assert.equal(stdout.listenerCount("data"), 0);
      stdout.destroy();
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
test("Host Process: 回復Matrixのready前拒否は固定Node実子のcloseを待って返る", async () => {
  for (const verify of [
    verifyParentLossThenRecover,
    verifyCleanupUnknownThenRecover,
  ]) {
    const children: ChildProcess[] = [];
    let closed = false;
    let recoveries = 0;
    const invoke = () =>
      verify({
        readEnvironment: () => ({
          SystemRoot: process.env.SystemRoot,
          WINDIR: process.env.SystemRoot,
          NODE_V8_COVERAGE: "",
        }),
        readyTimeoutMs: 60_000,
        closeTimeoutMs: 10_000,
        startChild: (executable, _args, options) => {
          assert.equal(executable, process.execPath);
          const child = spawn(
            executable,
            [
              "-e",
              'process.stdout.write("{invalid\\n");setTimeout(()=>{},2000);',
            ],
            options,
          );
          children.push(child);
          child.once("close", () => {
            closed = true;
          });
          return child;
        },
        recover: async () => {
          recoveries++;
          throw Error("must_not_recover");
        },
      });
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
    assert.equal(closed, true);
    assert.equal(recoveries, 0);
    assert.equal(children.length, 1);
    const child = children[0];
    assert.ok(child);
    assert.equal(child.signalCode, "SIGKILL");
    assert.equal(child.listenerCount("close"), 0);
    assert.equal(child.listenerCount("error"), 0);
    assert.equal(child.listenerCount("exit"), 0);
    assert.equal(child.stdout?.listenerCount("data"), 0);
  }
});
