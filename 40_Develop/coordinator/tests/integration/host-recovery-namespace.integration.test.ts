/**
 * Node本番初期化と停止時の失敗保全を局所確認する。
 *
 * @packageDocumentation
 * @responsibility Nodeの本番接続と、試験子の失敗・終了不明時の保全を確認する。
 * @trace ERB-IT-003
 * @level IT
 * @scope 通常作成のNode直接接続と自己生成領域での本番正常系。
 * @boundary 失敗保全は有限のファイル観測、現行の受動診断は専用一時領域と実Node子で確認する。
 */
import assert from "node:assert/strict";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { prepareWorkMaintenanceStorage } from "@qual-lab/crdd-execution-model";
import {
  classifyDoctorOperationInitializationFailure,
  createDoctorIsolationOperation,
} from "../../src/lifecycle/environment.ts";
import { classifyOwnedOperationDirectoryCreationFailure } from "../../src/lifecycle/host.ts";
import {
  createHostNamespaceFixture,
  prepareFixtureRecovery,
} from "../support/recovery-repository.ts";
import {
  registerTestRepositoryIgnore,
  testEnvironmentOf,
} from "../support/repository-environment.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

/**
 * 子の正常終了でだけ、作成時の実体に結び付いた空領域の清掃へ進む。
 * @trace ERB-IT-003
 * @effect 起動・終了不能では清掃を発行しない。
 */
function removeCompletedDoctorTestDirectory(
  result: Pick<
    SpawnSyncReturns<string>,
    "error" | "signal" | "status" | "stderr"
  >,
  fixture: Readonly<{ path: string; cleanupEmpty: () => void }>,
) {
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(
    result.status,
    0,
    `${result.stderr}\n保持した試験Root: ${fixture.path}`,
  );
  fixture.cleanupEmpty();
}

/**
 * 現行の受動診断を自己生成の一時領域とNode子に隔離する。
 * @trace ERB-IT-003
 * @precondition Node.jsと自己生成Repository-local親。
 * @observation 子Process終了、用途別assertion、試験領域の不存在。
 * @cleanup 子Process終了後、作成時の実体と空を確認して領域だけを回収する。
 */
function runPassiveDoctorChild(source: string): void {
  const fixture = createRepositoryTestDirectory("passive-doctor-");
  const root = fixture.path;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "--eval", source],
    {
      cwd: fileURLToPath(new URL("../../", import.meta.url)),
      env: { ...process.env, TEMP: root, TMP: root, TMPDIR: root },
      encoding: "utf8",
      timeout: 100_000,
      maxBuffer: 1024 * 1024,
      windowsHide: true,
    },
  );
  removeCompletedDoctorTestDirectory(result, fixture);
}

/**
 * 実境界試験の子の終了を確かめられなければ、試験領域の清掃を発行しない。
 * @trace ERB-IT-003
 * @precondition 実際の終了判定へ有限の終了観測を渡す。
 * @stimulus 起動失敗、非0終了、Signal終了、終了値の欠測と正常。
 * @observation 同一の試験領域の清掃回数。
 * @cleanup 実資源は作成しない。
 */
test("受動診断の試験は子失敗・終了不明では清掃に進まない", () => {
  for (const scenario of [
    "failed",
    "error",
    "signal",
    "not_closed",
    "normal",
  ]) {
    let cleanups = 0;
    const cleanup = () =>
      removeCompletedDoctorTestDirectory(
        {
          status:
            scenario === "failed" ? 1 : scenario === "not_closed" ? null : 0,
          error: scenario === "error" ? new Error("fixture") : undefined,
          signal: scenario === "signal" ? "SIGTERM" : null,
          stderr: "fixture",
        },
        {
          path: "owned-fixture",
          cleanupEmpty: () => {
            cleanups++;
          },
        },
      );
    if (scenario === "normal") cleanup();
    else assert.throws(cleanup);
    assert.equal(cleanups, scenario === "normal" ? 1 : 0, scenario);
  }
});

/**
 * 空領域の清掃は、未知の残存と作成後の実体差替えを拒否する。
 * @trace ERB-IT-003
 * @stimulus 残存あり、作成後のRoot差替え、一覧取得後の祖先差替え、正常な空領域。
 * @observation 実領域の存否、観測の到達とrmdirの発行。
 * @oracle 作成時の祖先とRootが同じで、空を確認できた場合だけ削除する。
 * @cleanup 自己生成した代役と領域だけを回収する。
 */
test("受動診断の試験は未知の残存と作成後の実体差替えを保全する", async (t) => {
  for (const scenario of [
    "nonempty",
    "root_changed",
    "parent_changed_after_list",
    "empty",
    "absence_unconfirmed",
  ] as const) {
    await t.test(scenario, (sub) => {
      const fixture = createRepositoryTestDirectory("doctor-cleanup-");
      const root = fixture.path;
      const parent = path.dirname(root);
      const residue = path.join(root, "synthetic-residue.txt");
      const lstat = fs.lstatSync;
      const readdir = fs.readdirSync;
      const rmdir = fs.rmdirSync;
      let read = false;
      let substitutionObserved = false;
      let rootRemoved = false;
      let absenceObservations = 0;
      const list = sub.mock.method(
        fs,
        "readdirSync",
        (...args: Parameters<typeof fs.readdirSync>) => {
          if (args[0] === root) read = true;
          return Reflect.apply(readdir, fs, args);
        },
      );
      const observe = sub.mock.method(
        fs,
        "lstatSync",
        (...args: Parameters<typeof fs.lstatSync>) => {
          if (rootRemoved && args[0] === root) {
            absenceObservations++;
            if (scenario === "absence_unconfirmed")
              throw Object.assign(Error("synthetic_unobservable"), {
                code: "EACCES",
              });
          }
          const actual = Reflect.apply(lstat, fs, args);
          if (
            (scenario === "root_changed" && args[0] === root) ||
            (scenario === "parent_changed_after_list" &&
              read &&
              args[0] === parent)
          ) {
            substitutionObserved = true;
            assert.ok(actual);
            return {
              ...actual,
              ino: BigInt(actual.ino) + 1n,
              isDirectory: () => true,
              isSymbolicLink: () => false,
            };
          }
          return actual;
        },
      );
      const removed: unknown[] = [];
      const remove = sub.mock.method(
        fs,
        "rmdirSync",
        (...args: Parameters<typeof fs.rmdirSync>) => {
          removed.push(args[0]);
          assert.ok(scenario === "empty" || scenario === "absence_unconfirmed");
          assert.equal(args[0], root);
          Reflect.apply(rmdir, fs, args);
          rootRemoved = true;
        },
      );
      let residueCreated = false;
      try {
        if (scenario === "nonempty") {
          fs.writeFileSync(residue, "synthetic", { flag: "wx" });
          residueCreated = true;
        }
        if (scenario === "empty" || scenario === "absence_unconfirmed") {
          if (scenario === "empty") fixture.cleanupEmpty();
          else assert.throws(fixture.cleanupEmpty, { code: "EACCES" });
          assert.deepEqual(removed, [root]);
          assert.equal(absenceObservations, 1);
          assert.throws(() => lstat(root), { code: "ENOENT" });
        } else {
          assert.throws(fixture.cleanupEmpty, {
            message:
              scenario === "nonempty"
                ? "testing_directory_not_empty"
                : "testing_directory_identity_changed",
          });
          assert.deepEqual(removed, []);
          assert.equal(absenceObservations, 0);
          if (scenario === "nonempty")
            assert.equal(fs.readFileSync(residue, "utf8"), "synthetic");
        }
        assert.equal(read, scenario !== "root_changed");
        assert.equal(
          substitutionObserved,
          scenario === "root_changed" ||
            scenario === "parent_changed_after_list",
        );
      } finally {
        remove.mock.restore();
        observe.mock.restore();
        list.mock.restore();
        if (residueCreated) fs.unlinkSync(residue);
        if (!rootRemoved) fixture.cleanupEmpty();
      }
    });
  }
});

/**
 * 受動診断がHost領域とNamespaceを作成しないことを確認する。
 * @trace ERB-IT-003
 * @precondition 検証済みリポジトリと自己生成の空の一時領域を使う。
 * @stimulus 実AI・Dockerを開始せず本番の受動診断を呼ぶ。
 * @observation 診断応答とNamespaceの観測結果。
 * @oracle 受動診断の応答契約を満たし、専用一時領域には何も作らない。
 * @cleanup 自己生成領域だけを回収する。
 * @boundary Coordinator→既存Node Owner→Node Filesystem。
 */
test("Host Process: 受動診断は専用一時領域を空のまま保つ", {
  timeout: 120_000,
}, () => {
  runPassiveDoctorChild(
    `
import assert from "node:assert/strict";
import os from "node:os";
import { findTestRepositoryRoot } from ${JSON.stringify(new URL("../support/git-repository.ts", import.meta.url).href)};
import { createTestRepositoryEnvironment } from ${JSON.stringify(new URL("../support/repository-environment.ts", import.meta.url).href)};
import { runDoctor, REQUIRED_CHECK_IDS } from ${JSON.stringify(new URL("../../src/lifecycle/environment.ts", import.meta.url).href)};

  // 利用側（Server）と同じく、作業ディレクトリから検証したRootの読取り環境を渡す。
  const root = findTestRepositoryRoot(process.cwd());
  assert.ok(root);
  assert.equal(os.tmpdir(), process.env.TEMP);
  const report = await runDoctor({
    activeIsolation: false,
    cwd: root,
  }, createTestRepositoryEnvironment(root));
  assert.deepEqual(Object.keys(report).sort(), [
    "blockers", "checks", "credentials", "diagnosticMode", "egress",
    "fakeProviderLifecycle", "filesystem", "node", "platform",
    "providerLifecycle", "providers", "recovery", "repository",
    "repositoryLocation", "status",
  ]);
  for (const removedKey of [
    "runtimeRoot",
    "runtimeRootPathIdentity",
    "runtimeActivation",
    "runtimeRootEvaluation",
    "runtimeRootProtectionPrecheck",
  ]) {
    assert.equal(Object.hasOwn(report, removedKey), false);
  }
  assert.equal(Object.hasOwn(report.egress, "authorityRoot"), false);
  assert.equal(Object.hasOwn(report.egress, "activation"), false);
  assert.equal(REQUIRED_CHECK_IDS.includes("runtime.root"), false);
  assert.equal(report.diagnosticMode, "passive_preflight");
  assert.equal(report.filesystem.policy, null);
  assert.equal(report.recovery.required, false);
  const directories = report.checks.find(item => item.id === "operation.directories");
  assert.equal(directories.status, "not_implemented");
  assert.equal(directories.reason, "owned_operation_directories_not_requested");
  assert.equal(report.blockers.some(item => item.id === "operation.directories" && item.reason === directories.reason), true);
  assert.equal(Object.hasOwn(report.credentials, "forwardedNames"), false);
  assert.equal(Object.hasOwn(report.credentials, "environmentFiltered"), false);
  assert.equal(report.credentials.valuesRecorded, false);
  assert.ok(Array.isArray(report.credentials.detectedNames));
  assert.equal(REQUIRED_CHECK_IDS.includes("execution.credential_environment"), false);
  assert.equal(report.checks.some(item => item.id === "execution.credential_environment"), false);
  assert.equal(Object.hasOwn(report, "repositoryLocation"), true);
  assert.equal(Object.hasOwn(report, "repositoryGitLayout"), false);
  assert.equal(report.repositoryLocation.pathReported, false);
  assert.deepEqual(report.providerLifecycle.providers, ["codex", "claude"]);
  assert.equal(report.providerLifecycle.billingPolicy.defaultProfile, "subscription_only");
  assert.equal(report.providerLifecycle.dedicatedProviderHome.sharedAcrossRepositoriesForSameHome, true);
  assert.equal(report.providerLifecycle.operationCapabilityIssued, false);
  assert.equal(report.fakeProviderLifecycle.status, "not_evaluated");
  assert.equal(report.fakeProviderLifecycle.fakeProviderExecuted, false);
`,
  );
});

/**
 * 本番の新しいCoordinator親で不正実体の保全と自己生成物の回収を確認する。
 * @trace ERB-IT-003
 * @precondition 毎回独立した試験Repositoryと固定の試験資源を使う。
 * @stimulus 親をFileまたはlinkにし、別Caseで子の作成を一度失敗させる。
 * @observation 既存実体、link先、失敗分類と新規作業領域の有無。
 * @oracle 既存実体へ書かず、部分作成が回収済みのときだけ回収成功を返す。
 * @cleanup 自己生成のlinkを明示解除し、残りは今回のfixtureだけを回収する。
 * @boundary 本番OperationとNode Filesystem。実AI・Dockerは使わない。
 */
test("分割Probeは不正なHostの親と部分生成失敗を保全・回収で区別する", {
  timeout: 120_000,
}, async (t) => {
  for (const scenario of ["file", "link", "partial"] as const) {
    await t.test(scenario, (sub) => {
      const { input, parent, root } = createHostNamespaceFixture(sub);
      const recovery = prepareFixtureRecovery(input.root);
      assert.ok(recovery);
      assert.deepEqual(
        prepareWorkMaintenanceStorage(
          recovery,
          () => registerTestRepositoryIgnore(input.root),
          input.recordingCurrent,
          input.recordingCurrent,
        ),
        { status: "ready" },
      );
      const target = path.join(root, "link-target");
      let original: fs.Stats | null = null;
      let injected = false;
      const faults: ReturnType<typeof sub.mock.method>[] = [];
      if (scenario !== "partial")
        fs.mkdirSync(path.dirname(parent), { recursive: true });
      if (scenario === "file") {
        fs.writeFileSync(parent, "owned-fixture", { flag: "wx" });
        original = fs.lstatSync(parent);
      } else if (scenario === "link") {
        fs.mkdirSync(target);
        fs.symlinkSync(
          target,
          parent,
          process.platform === "win32" ? "junction" : "dir",
        );
        original = fs.lstatSync(target);
      } else {
        // 一時領域の実体を記録した後で、作成の途中に失敗させる。
        const mkdir = fs.mkdirSync;
        const rename = fs.renameSync;
        const lstat = fs.lstatSync;
        let ownedRoot: string | undefined;
        let armed = false;
        faults.push(
          sub.mock.method(
            fs,
            "mkdirSync",
            (...args: Parameters<typeof fs.mkdirSync>) => {
              if (path.dirname(String(args[0])) === parent)
                ownedRoot = String(args[0]);
              return Reflect.apply(mkdir, fs, args);
            },
          ),
          sub.mock.method(
            fs,
            "renameSync",
            (...args: Parameters<typeof fs.renameSync>) => {
              const [source] = args;
              const next =
                ownedRoot &&
                !injected &&
                typeof source === "string" &&
                path.basename(source).startsWith("host-operation.") &&
                source.endsWith(".pending")
                  ? JSON.parse(fs.readFileSync(source, "utf8"))
                  : null;
              const result = Reflect.apply(rename, fs, args);
              if (
                next?.record?.tmpIdentity &&
                next.record.phase === "preparing"
              )
                armed = true;
              return result;
            },
          ),
          sub.mock.method(
            fs,
            "lstatSync",
            (...args: Parameters<typeof fs.lstatSync>) => {
              if (armed && args[0] === ownedRoot) {
                armed = false;
                injected = true;
                throw Error("fixture_child_creation");
              }
              return Reflect.apply(lstat, fs, args);
            },
          ),
        );
      }
      try {
        assert.throws(
          () => createDoctorIsolationOperation(testEnvironmentOf(input.root)),
          (error) => {
            const projected =
              classifyDoctorOperationInitializationFailure(error);
            const failure =
              projected && error instanceof Error ? error.cause : error;
            assert.ok(failure instanceof Error);
            assert.ok(failure.cause instanceof Error);
            assert.equal(
              failure.cause.message,
              scenario === "partial"
                ? "fixture_child_creation"
                : "runtime_data_area_boundary_invalid",
            );
            const result =
              classifyOwnedOperationDirectoryCreationFailure(failure);
            assert.ok(result);
            assert.equal(
              result.manualRecoveryRequired,
              !result.cleanupConfirmed,
            );
            if (scenario === "partial")
              assert.equal(result.cleanupConfirmed, true);
            if (!result.cleanupConfirmed) {
              assert.match(
                result.hostRecoveryId ?? "",
                /^host-operation\.OP-[0-9]+$/u,
              );
              assert.equal(projected?.hostRecoveryId, result.hostRecoveryId);
            } else assert.equal(projected, null);
            return true;
          },
        );
        if (scenario === "file") {
          assert.equal(fs.readFileSync(parent, "utf8"), "owned-fixture");
          assert.equal(fs.lstatSync(parent).ino, original?.ino);
        } else if (scenario === "link") {
          assert.equal(fs.realpathSync(parent), target);
          assert.equal(fs.lstatSync(target).ino, original?.ino);
          assert.deepEqual(fs.readdirSync(target), []);
        } else {
          assert.equal(injected, true);
          assert.deepEqual(fs.readdirSync(parent), []);
        }
      } finally {
        for (const fault of faults) fault.mock.restore();
        if (
          scenario === "link" &&
          fs.lstatSync(parent).isSymbolicLink() &&
          fs.realpathSync(parent) === target
        )
          fs.unlinkSync(parent);
      }
    });
  }
});
