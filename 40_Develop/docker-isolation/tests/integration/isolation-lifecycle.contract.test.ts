/**
 * 共通技術入口の開始・通知・取消・終了・回収を検証する。
 * @packageDocumentation
 * @responsibility 共通技術入口の保証を有限代役で反証する。
 * @trace ERB-IT-004
 * @level IT
 * @scope 模擬CLI・Process・Directory。実Docker・AI・保持物は使用しない。
 * @boundary ERB-IT-004=Direct Boundary: 本番DIから有限CLI／Process／Directoryへの接続。
 */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { buildWorkspaceSubmoduleMountPair } from "../../src/execution/preparation.ts";
import type { IsolationRequest } from "../../src/execution/types.ts";
import { createIsolationFixture } from "../support/isolation.ts";

const ISOLATION_SETTINGS = Object.freeze({
  windowsDirectory: "C:\\Windows",
  userHomeDirectory: "C:\\Users\\test",
});

/**
 * config終了の明示不存在と観測不能を通常・単独回収で区別する。
 * @responsibility Docker資源の回収成功からFilesystem終了を推定しない。
 * @trace ERB-IT-004
 * @precondition 有限FS代役だけを用いる。
 * @stimulus ENOENT、再出現、権限・I/Oエラー、削除失敗を与える。
 * @observation Completionのconfig終了・全体回収boolと元資源IDを確認する。
 * @oracle ENOENTのみ成功。Docker不存在でも他の条件は未確認。
 * @cleanup 代役を復元し当該実行を終了まで待つ。
 * @boundary 実Docker・AI・保持物を使用しない。
 */
test("config終了はENOENTだけを不存在とし再出現・観測不能・削除失敗を成功にしない", async (t) => {
  for (const mode of ["normal", "standalone"] as const)
    for (const observation of [
      "ENOENT",
      "present",
      "EACCES",
      "EPERM",
      "EIO",
      "remove_failed",
    ])
      await t.test(`${mode}:${observation}`, async (t) => {
        const f = await createIsolationFixture(t);
        const prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
        assert.ok(prepared);
        if (mode === "normal") {
          f.configObservation = observation;
          if (observation === "remove_failed") f.configCloseError = "EACCES";
        }
        let result = await f.api.executeIsolation(prepared).completion;
        if (mode === "standalone") {
          assert.equal(result.cleanup.confirmed, true);
          f.configObservation = observation;
          if (observation === "remove_failed") f.configCloseError = "EACCES";
          result = await f.api.cleanupIsolation(
            {
              managementDirectory: f.request.managementDirectory,
              resources: result.resources,
              cleanupOrder: ["container"],
              setupTimeoutMs: 10_000,
              unreceiptedAbsence: "retain",
              verifyLabelAbsence: false,
              previouslyAbsent: [],
            },
            ISOLATION_SETTINGS,
          ).completion;
        }
        assert.equal(
          result.cleanup.configCleanupConfirmed,
          observation === "ENOENT",
        );
        assert.equal(result.cleanup.confirmed, observation === "ENOENT");
        assert.equal(f.ids.size, 0);
        assert.equal(
          result.resources.resources[0]?.identity.dockerId,
          "a".repeat(64),
        );
      });
});

/** 本番と同じ共通Ownerへ固定された有限Transportだけを接続する。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */

/**
 * 準備後の実体差をEffect前の型付き失敗へ保持する。
 * @responsibility 初回再検証の拒否時点と一回使用を確認する。
 * @trace ERB-IT-004
 * @precondition 有限CLI・Directory・Process代役を使用する。
 * @stimulus 準備後のCLI既知例外・未知例外・Directory置換を与える。
 * @observation Failure、要求数、元準備の再使用、通知解放。
 * @oracle 要求0、分類保持、再使用拒否、生例外非公開。
 * @cleanup 有限代役を復元しCompletionまで待つ。
 * @boundary 実体の再検証からDocker Effect直前まで。実Docker・AIなし。
 */
test("開始時の再検証失敗はDI結果へ分類し要求を発行しない", async (t) => {
  for (const code of [
    "ENOENT",
    "EACCES",
    "EPERM",
    "private_unknown",
    "directory_changed",
  ]) {
    await t.test(code, async (t) => {
      const f = await createIsolationFixture(t);
      const prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
      assert.ok(prepared);
      if (code === "directory_changed") f.directoryIdentity = "replacement";
      else f.cliFailure = code;
      const execution = f.api.executeIsolation(prepared);
      assert.throws(() => f.api.executeIsolation(prepared), /already_started/u);
      const result = await execution.completion;
      assert.equal(result.failure?.stage, "preparation");
      assert.equal(
        result.failure?.exceptionCode,
        code === "private_unknown" || code === "directory_changed"
          ? "unclassified_exception"
          : code,
      );
      if (code === "directory_changed")
        assert.equal(
          result.failure?.reason,
          "docker_isolation_directory_changed",
        );
      assert.equal(result.failure?.commandHandleObtained, false);
      assert.equal(result.failure?.responseObserved, false);
      assert.equal(f.calls.length, 0);
      assert.equal(f.ids.size, 0);
      assert.ok(
        result.resources.resources.every((r) => r.request === "not_issued"),
      );
      assert.equal(result.cleanup.confirmed, true);
      assert.equal(result.callbackRegistrationReleased, true);
      assert.equal(
        JSON.stringify(result).includes("private diagnostic"),
        false,
      );
      assert.throws(
        () => f.api.executeIsolation({ ...prepared }),
        /preparation_invalid/u,
      );
    });
  }
});

/**
 * 元準備の一回性と通知・結果・回収の順序を確認する。
 * @responsibility 共通実行の元値と終了後条件を検証する。
 * @trace ERB-IT-004
 * @precondition 有限Transportだけを接続する。
 * @stimulus 元準備を実行し二回目を拒否させる。
 * @observation Snapshot、通知順、資源不存在。
 * @oracle 一回だけ発行し回収後に完了する。
 * @cleanup 代役を復元する。実Docker・AIは使用しない。
 * @boundary 元準備から共通Lifecycleまで。
 */
test("共通入口は元準備を一回だけ実行し非秘密Snapshotと回収結果を返す", async (t) => {
  const f = await createIsolationFixture(t),
    notices: string[] = [];
  const prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
  assert.ok(prepared);
  assert.equal(JSON.stringify(prepared).includes("synthetic-secret"), false);
  assert.equal(f.calls.length, 0);
  assert.equal(prepared.resources.resources[0]?.request, "not_issued");
  assert.throws(
    () => f.api.executeIsolation({ ...prepared }),
    /preparation_invalid/u,
  );
  const execution = f.api.executeIsolation(prepared, {
    onSubmitting: (s) => {
      notices.push(`intent:${s.key}`);
    },
    onCreated: (s, r) => {
      notices.push(`receipt:${s.key}`);
      assert.equal(r.resources[0]?.identity.dockerId, "a".repeat(64));
    },
    onCompleted: (s) => {
      notices.push(`completed:${s.key}`);
    },
    onCleanupSubmitting: () => {
      notices.push("cleanup");
    },
  });
  assert.throws(() => f.api.executeIsolation(prepared), /already_started/u);
  const result = await execution.completion;
  assert.equal(result.failure, null);
  assert.equal(result.cleanup.confirmed, true);
  assert.equal(result.processTerminationConfirmed, true);
  assert.equal(result.callbackRegistrationReleased, true);
  assert.equal(result.resources.resources[0]?.request, "issued");
  assert.equal(
    JSON.stringify(result.resources).includes("synthetic-secret"),
    false,
  );
  assert.ok(notices.indexOf("receipt:create") < notices.indexOf("intent:run"));
  assert.equal(notices.at(-1), "cleanup");
  assert.equal(f.ids.size, 0);
  assert.equal((await execution.cancel()).cancellationRequested, false);
});

/** 開始前取消と二重取消を前進・再実行へ読み替えない。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("共通入口はService開始と資源集合Snapshot・逆順回収を同じOwnerで確定する", async (t) => {
  const f = await createIsolationFixture(t, true);
  const prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
  assert.ok(prepared);
  const receipts: string[] = [],
    cleanup: string[] = [];
  const result = await f.api.executeIsolation(prepared, {
    onCreated: (step, snapshot) => {
      assert.equal(snapshot.resources.length, 2);
      const received = snapshot.resources.find((r) => r.key === step.resource);
      assert.equal(received?.request, "issued");
      assert.ok(received?.identity.dockerId);
      receipts.push(step.resource);
    },
    onCleanupSubmitting: (key) => {
      cleanup.push(key);
    },
  }).completion;
  assert.equal(result.failure, null);
  assert.equal(result.cleanup.confirmed, true);
  assert.equal(result.resources.resources.length, 2);
  assert.ok(
    result.resources.resources.every(
      (r) => r.request === "issued" && r.identity.dockerId,
    ),
  );
  assert.deepEqual(receipts, ["service", "container"]);
  assert.deepEqual(cleanup, ["container", "service"]);
  assert.deepEqual(f.waitTimeouts, [10_000, 300_000]);
  assert.ok(f.calls.some((a) => a[0] === "start" && !a.includes("--attach")));
  assert.equal(f.ids.size, 0);
});

/** 開始前取消と二重取消を前進・再実行へ読み替えない。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("通常と単独Cleanupは同じ元Snapshot・技術回収を使い再実行しない", async (t) => {
  const f = await createIsolationFixture(t),
    prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
  assert.ok(prepared);
  const first = await f.api.executeIsolation(prepared).completion;
  assert.equal(first.cleanup.confirmed, true);
  const creates = f.calls.filter((a) => a[0] === "create").length;
  const runs = f.calls.filter((a) => a[0] === "start").length;
  f.ids.add("a".repeat(64));
  const resources = {
    resources: first.resources.resources.map((r) => ({
      ...r,
      configuration: {
        ...r.configuration,
        image: "diagnostic-only-different-image",
      },
    })),
  };
  const result = await f.api.cleanupIsolation(
    {
      managementDirectory: f.request.managementDirectory,
      resources,
      cleanupOrder: ["container"],
      setupTimeoutMs: 10_000,
      unreceiptedAbsence: "retain",
      verifyLabelAbsence: false,
      previouslyAbsent: [],
    },
    ISOLATION_SETTINGS,
  ).completion;
  assert.equal(result.cleanup.confirmed, true);
  assert.equal(
    result.resources.resources[0]?.identity.dockerId,
    "a".repeat(64),
  );
  assert.equal(
    result.resources.resources[0]?.configuration.image,
    "diagnostic-only-different-image",
  );
  assert.equal(f.calls.filter((a) => a[0] === "create").length, creates);
  assert.equal(f.calls.filter((a) => a[0] === "start").length, runs);
  assert.equal(f.ids.size, 0);
});

/** 回収中の読取り待ちで失効しても、次の物理削除を発行しない。 @trace ERB-IT-004 */
test("単独Cleanupはinspect後の回復Owner失効でrmを起動しない", async (t) => {
  const f = await createIsolationFixture(t);
  const prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
  assert.ok(prepared);
  const first = await f.api.executeIsolation(prepared).completion;
  assert.equal(first.cleanup.confirmed, true);
  const start = f.calls.length;
  const dockerId = "a".repeat(64);
  f.ids.add(dockerId);
  const result = await f.api.cleanupIsolation(
    {
      managementDirectory: f.request.managementDirectory,
      resources: first.resources,
      cleanupOrder: ["container"],
      setupTimeoutMs: 10_000,
      unreceiptedAbsence: "retain",
      verifyLabelAbsence: false,
      previouslyAbsent: [],
    },
    ISOLATION_SETTINGS,
    {
      isCleanupCurrent: () =>
        !f.calls.slice(start).some((argv) => argv.includes("inspect")),
    },
  ).completion;
  const calls = f.calls.slice(start);
  assert.ok(calls.some((argv) => argv.includes("inspect")));
  assert.equal(
    calls.some((argv) => argv.includes("rm")),
    false,
  );
  assert.equal(f.ids.has(dockerId), true);
  assert.equal(result.cleanup.confirmed, false);
  assert.equal(result.processTerminationConfirmed, true);
  assert.equal(result.cleanup.configCleanupConfirmed, true);
});

/** 保存済み不存在を、再出現した資源への削除許可へ変えない。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("単独Cleanupは既不存在Checkpointと現在残存の矛盾で削除しない", async (t) => {
  const f = await createIsolationFixture(t, true),
    prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
  assert.ok(prepared);
  const first = await f.api.executeIsolation(prepared).completion;
  f.ids.add("a".repeat(64));
  f.ids.add("b".repeat(64));
  const removals = f.calls.filter((a) => a.includes("rm")).length;
  const result = await f.api.cleanupIsolation(
    {
      managementDirectory: f.request.managementDirectory,
      resources: first.resources,
      cleanupOrder: ["container", "service"],
      setupTimeoutMs: 10_000,
      unreceiptedAbsence: "retain",
      verifyLabelAbsence: false,
      previouslyAbsent: ["container"],
    },
    ISOLATION_SETTINGS,
  ).completion;
  assert.equal(result.cleanup.confirmed, false);
  assert.equal(f.calls.filter((a) => a.includes("rm")).length, removals);
  assert.equal(f.ids.size, 2);
  assert.equal(result.cleanup.configCleanupConfirmed, true);
});

/** 単独回収取消後の追加削除を止め、自作configだけは終了する。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("単独Cleanupは取消後の次資源を削除せずconfig終了を確認する", async (t) => {
  const f = await createIsolationFixture(t, true),
    prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
  assert.ok(prepared);
  const first = await f.api.executeIsolation(prepared).completion;
  f.ids.add("a".repeat(64));
  f.ids.add("b".repeat(64));
  const before = f.calls.filter((argv) => argv.includes("rm")).length;
  const execution = f.api.cleanupIsolation(
    {
      managementDirectory: f.request.managementDirectory,
      resources: first.resources,
      cleanupOrder: ["container", "service"],
      setupTimeoutMs: 10_000,
      unreceiptedAbsence: "retain",
      verifyLabelAbsence: false,
      previouslyAbsent: [],
    },
    ISOLATION_SETTINGS,
    {
      onCleanupCompleted: async (key) => {
        if (key === "container") await execution.cancel();
      },
    },
  );
  const result = await execution.completion;
  assert.equal(result.cancellationRequested, true);
  assert.equal(result.cleanup.confirmed, false);
  assert.equal(result.cleanup.configCleanupConfirmed, true);
  assert.equal(
    f.calls.filter((argv) => argv.includes("rm")).length - before,
    1,
  );
  assert.equal(f.ids.has("b".repeat(64)), true);
});

/** 認証資源だけが未受領のとき、通常回収は読み取りにとどまる。 @trace ERB-IT-004 */
test("単独Cleanupは認証資源の未受領を確認しても削除を発行しない", async (t) => {
  const f = await createIsolationFixture(t);
  const key = "create_subscription_auth_probe";
  const name = "crdd-auth-0123456789abcdef";
  const label = "crdd.coordinator.runtime=0123456789abcdef";
  f.observationFilter = (argv, result) =>
    argv[0] === "container" &&
    argv[1] === "inspect" &&
    argv[2] === name &&
    result
      ? {
          ...result,
          status: 1,
          stdout: "",
          stderr: `Error response from daemon: No such container: ${name}\n`,
        }
      : result;
  const inventory = [
    [key, name],
    ["create_provider", "crdd-claude-0123456789abcdef"],
    ["create_proxy", "crdd-proxy-0123456789abcdef"],
    ["create_internal_network", "crdd-internal-0123456789abcdef"],
    ["create_egress_network", "crdd-egress-0123456789abcdef"],
  ] as const;
  const planned = inventory.map(([resource]) => resource);
  const resources = inventory.map(([resource, name]) => ({
    key: resource,
    identity: {
      kind: resource.endsWith("_network")
        ? ("network" as const)
        : ("container" as const),
      name,
      dockerId: null,
      ownershipLabel: label,
    },
    request: resource === key ? ("unknown" as const) : ("not_issued" as const),
    configuration: {
      image: null,
      command: null,
      environmentNames: null,
      mounts: null,
      networks: null,
      internal: null,
    },
  }));
  const result = await f.api.cleanupIsolation(
    {
      managementDirectory: f.request.managementDirectory,
      resources: { resources },
      cleanupOrder: planned,
      setupTimeoutMs: 10_000,
      unreceiptedAbsence: "observe",
      verifyLabelAbsence: true,
      previouslyAbsent: [],
    },
    ISOLATION_SETTINGS,
  ).completion;
  const list = [
    "container",
    "ls",
    "--all",
    "--no-trunc",
    "--filter",
    "name=^/crdd-auth-0123456789abcdef$",
  ];
  assert.deepEqual(f.calls, [
    ["version", "--format", "{{.Server.Os}}"],
    [...list, "--format", "{{.ID}}"],
    [
      ...list,
      "--filter",
      "label=crdd.coordinator.runtime=0123456789abcdef",
      "--format",
      "{{.ID}}",
    ],
    ["container", "inspect", name],
    [
      "container",
      "ls",
      "--all",
      "--no-trunc",
      "--filter",
      "label=crdd.coordinator.runtime=0123456789abcdef",
      "--format",
      "{{.ID}}",
    ],
  ]);
  assert.equal(result.processTerminationConfirmed, true);
  assert.equal(result.cleanup.configCleanupConfirmed, true);
  assert.deepEqual(
    JSON.parse(JSON.stringify(result.resources.resources)),
    resources,
  );
  assert.deepEqual(
    result.cleanup.observations,
    planned.map((resource) => ({
      key: resource,
      observation: resource === key ? "absent" : "not_requested",
    })),
  );
});

/** 削除要求を受理した後の応答欠測は、再観測まで不存在にしない。 @trace ERB-IT-004 */
test("単独Cleanupは2件目の削除応答欠測を保全し、再入場で二重削除しない", async (t) => {
  const f = await createIsolationFixture(t, true);
  const prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
  assert.ok(prepared);
  const original = await f.api.executeIsolation(prepared).completion;
  assert.equal(original.cleanup.confirmed, true);
  const firstId = "a".repeat(64);
  const secondId = "b".repeat(64);
  f.ids.add(firstId);
  f.ids.add(secondId);
  const target = {
    managementDirectory: f.request.managementDirectory,
    resources: original.resources,
    cleanupOrder: ["container", "service"],
    setupTimeoutMs: 10_000,
    unreceiptedAbsence: "retain" as const,
    verifyLabelAbsence: false,
  };
  const removals = (from: number) =>
    f.calls
      .slice(from)
      .filter((argv) => argv.includes("rm"))
      .map((argv) => argv.at(-1));
  const before = f.calls.length;
  const terminationsBefore = f.terminateCount;
  let lost = 0;
  f.waitGate = async (argv) => {
    if (argv.includes("rm") && argv.at(-1) === secondId) {
      assert.equal(f.ids.has(secondId), false, "代役は削除を受理済み");
      lost++;
      throw Error("synthetic_cleanup_response_lost");
    }
  };
  const partial = await f.api.cleanupIsolation(
    { ...target, previouslyAbsent: [] },
    ISOLATION_SETTINGS,
  ).completion;
  f.waitGate = null;
  // 一つの削除Handleで最初のwaitと終了後の読戻しがともに失敗する。
  assert.equal(lost, 2);
  assert.equal(f.terminateCount - terminationsBefore, 1);
  assert.deepEqual(removals(before), [firstId, secondId]);
  assert.equal(partial.cleanup.confirmed, false);
  assert.deepEqual(partial.cleanup.observations, [
    { key: "container", observation: "absent" },
    { key: "service", observation: "unknown" },
  ]);
  const beforeResume = f.calls.length;
  // 共用代役のinspectは固定本文を返す。再観測だけは代役が保持する資源の有無に従う。
  f.observationFilter = (argv, result) =>
    argv.includes("inspect") &&
    argv.at(-1) === secondId &&
    !f.ids.has(secondId) &&
    result
      ? { ...result, status: 1, stdout: "" }
      : result;
  const finished = await f.api.cleanupIsolation(
    { ...target, previouslyAbsent: ["container"] },
    ISOLATION_SETTINGS,
  ).completion;
  assert.deepEqual(removals(beforeResume), []);
  assert.ok(
    f.calls
      .slice(beforeResume)
      .some((argv) => argv.includes("inspect") && argv.at(-1) === secondId),
  );
  assert.equal(finished.cleanup.confirmed, true);
  assert.deepEqual(finished.cleanup.observations, [
    { key: "container", observation: "absent" },
    { key: "service", observation: "absent" },
  ]);
});

/** 発見前のID欠測という由来を保持し、構成差を削除拒否にせず、必須発見通知の完了を要求する。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("単独Cleanupは構成差を識別不一致にせず発見通知欠測では削除しない", async (t) => {
  for (const mode of [
    "normal",
    "changed",
    "changed_name",
    "changed_label",
    "rejected_notice",
    "missing_notice",
  ] as const)
    await t.test(mode, async (t) => {
      const f = await createIsolationFixture(t),
        id = "a".repeat(64);
      f.ids.add(id);
      const identity = {
        kind: "network" as const,
        name: "crdd-internal-0123456789abcdef",
        dockerId: null,
        ownershipLabel: "crdd.coordinator.runtime=0123456789abcdef",
      };
      const result = await f.api.cleanupIsolation(
        {
          managementDirectory: f.request.managementDirectory,
          resources: {
            resources: [
              {
                key: "network",
                identity,
                request: "unknown",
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
          cleanupOrder: ["network"],
          setupTimeoutMs: 10_000,
          unreceiptedAbsence: "retain",
          verifyLabelAbsence: false,
          previouslyAbsent: [],
        },
        ISOLATION_SETTINGS,
        mode === "missing_notice"
          ? {}
          : {
              onResourceIdentified: async (_key, snapshot) => {
                assert.equal(snapshot.resources[0]?.identity.dockerId, id);
                assert.equal(snapshot.resources[0]?.request, "unknown");
                if (mode === "changed") f.networkInternal = false;
                if (mode === "changed_name")
                  f.networkName = "crdd-foreign-0123456789abcdef";
                if (mode === "changed_label")
                  f.networkLabel = "fedcba9876543210";
                if (mode === "rejected_notice") throw Error("record_failed");
              },
            },
      ).completion;
      assert.equal(result.resources.resources[0]?.identity.dockerId, id);
      assert.equal(
        result.cleanup.confirmed,
        ["normal", "changed"].includes(mode),
      );
      if (mode === "missing_notice" || mode === "rejected_notice")
        assert.equal(result.failure?.stage, "notification");
      assert.equal(
        f.calls.filter((argv) => argv.includes("rm")).length,
        ["normal", "changed"].includes(mode) ? 1 : 0,
      );
      assert.equal(result.cleanup.configCleanupConfirmed, true);
    });
});

/** 開始前取消と二重取消を前進・再実行へ読み替えない。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("共通入口は開始前取消でDocker要求0を維持する", async (t) => {
  const f = await createIsolationFixture(t),
    prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
  assert.ok(prepared);
  const execution = f.api.executeIsolation(prepared);
  assert.equal((await execution.cancel()).cancellationRequested, true);
  assert.equal((await execution.cancel()).cancellationRequested, false);
  const result = await execution.completion;
  assert.equal(result.cancellationRequested, true);
  assert.equal(result.cleanup.confirmed, true);
  assert.equal(f.calls.length, 0);
});

/** 既定config・直接constructor・疎配列の経路で準備検査を迂回しない。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("共通準備は全構築入口で検査し疎配列とconfig省略を拒否する", async (t) => {
  const f = await createIsolationFixture(t),
    prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
  assert.ok(prepared);
  const missingConfig = {
    ...f.request,
    managementDirectory: null,
  } as unknown as IsolationRequest;
  assert.equal(f.api.prepareIsolation(missingConfig, ISOLATION_SETTINGS), null);
  const resource = f.request.resources[0];
  assert.ok(resource?.kind === "container");
  const wrongImage = {
    ...f.request,
    resources: [{ ...resource, image: "unknown" }],
  };
  assert.throws(
    () =>
      Reflect.construct(prepared.constructor, [wrongImage, ISOLATION_SETTINGS]),
    /isolation_container_invalid/u,
  );
  assert.equal(Object.isFrozen(Object.getPrototypeOf(prepared)), true);
  assert.throws(
    () =>
      Object.defineProperty(Object.getPrototypeOf(prepared), "take", {
        value: () => undefined,
      }),
    TypeError,
  );
  const sparse = Array<string>(2);
  sparse[0] = "synthetic";
  Object.defineProperty(sparse, "4294967295", {
    value: "outside",
    enumerable: true,
  });
  assert.equal(
    f.api.prepareIsolation(
      {
        ...f.request,
        resources: [{ ...resource, argv: sparse }],
      },
      ISOLATION_SETTINGS,
    ),
    null,
  );
  assert.equal(f.calls.length, 0);
});

/** Reviewerの覆いは準備・実行直前・Docker構成・Receiptで同じものを使う。
 * @responsibility 読取り専用Workspace外へ可変Mount先や秘密を含むSourceを開かない。
 * @trace ERB-IT-004
 * @precondition 有限CLI・Filesystem代役を使用する。
 * @stimulus 同じ準備へFile／Directory、誤配置・可変・別型を与える。
 * @observation 起動前条件、要求Mountと実構成、元資源記録を確認する。
 * @oracle 完成経路だけ二つの空Sourceを適用し、失敗では外部要求を発行しない。
 * @cleanup 有限実行の完了まで待ち代役を復元する。
 * @boundary 実Docker・AI・保持物を使用しない。
 */
test("Reviewerの覆いは所有する空File・Directoryを読取り専用の作業先だけに接続する", async (t) => {
  const f = await createIsolationFixture(t);
  const resource = f.request.resources[0];
  assert.ok(resource?.kind === "container");
  const masks = path.join(f.request.managementDirectory, "reviewer-masks");
  const workspace = {
    source: "C:\\fixture\\workspace",
    target: "/work",
    readOnly: true,
  };
  const file = {
    source: path.join(masks, "file"),
    target: "/work/config/.env",
    readOnly: true,
  };
  const directory = {
    source: path.join(masks, "directory"),
    target: "/work/.ssh",
    readOnly: true,
  };
  const nestedGit = { ...file, target: "/work/vendor/.git" };
  const nestedInternal = { ...directory, target: "/work/vendor/.crdd" };
  const mountTargets = new Map([
    [path.join(workspace.source, "config", ".env"), "file:observed"],
    [path.join(workspace.source, ".ssh"), "directory:observed"],
    [path.join(workspace.source, "vendor", ".git"), "file:observed"],
    [path.join(workspace.source, "vendor", ".crdd"), "directory:observed"],
  ]);
  f.reviewerMaskTargets = mountTargets;
  const requestWith = (mounts: typeof resource.mounts): IsolationRequest => ({
    ...f.request,
    resources: [{ ...resource, workingDirectory: "/work", mounts }],
  });
  for (const mounts of [
    [file],
    [{ ...workspace, readOnly: false }, file],
    [workspace, { ...file, readOnly: false }],
    [workspace, { ...file, source: "C:\\fixture\\external" }],
    [workspace, { ...file, target: "/work/../.env" }],
    [workspace, { ...file, target: "/work/link\\.env" }],
    [workspace, { ...file, target: '/work/"unsafe"' }],
    [workspace, { ...file, target: "/work/unsafe,ro" }],
    [workspace, { ...file, target: "/work/.git/config" }],
    [workspace, { ...file, target: "/work/.crdd/config" }],
    [workspace, directory, { ...file, target: "/work/.ssh/file" }],
    [workspace, file, { ...file, target: "/work/config/.ENV" }],
    [workspace, { ...file, source: directory.source }],
  ])
    assert.equal(
      f.api.prepareIsolation(requestWith(mounts), ISOLATION_SETTINGS),
      null,
    );

  const mounts = [workspace, file, directory, nestedGit, nestedInternal];
  const input = requestWith(mounts);
  f.reviewerMaskEmpty = false;
  assert.equal(f.api.prepareIsolation(input, ISOLATION_SETTINGS), null);
  f.reviewerMaskEmpty = true;
  const changed = f.api.prepareIsolation(input, ISOLATION_SETTINGS);
  assert.ok(changed);
  f.reviewerMaskEmpty = false;
  const stopped = await f.api.executeIsolation(changed).completion;
  assert.ok(stopped.failure);
  assert.equal(f.calls.length, 0);

  f.reviewerMaskEmpty = true;
  f.useRequest(input, "codex");
  const prepared = f.api.prepareIsolation(input, ISOLATION_SETTINGS);
  assert.ok(prepared);
  assert.deepEqual(
    prepared.resources.resources[0]?.configuration.mounts?.map((mount) => ({
      ...mount,
    })),
    mounts,
  );
  const completed = await f.api.executeIsolation(prepared).completion;
  assert.equal(completed.failure, null);
  assert.equal(completed.cleanup.confirmed, true);
  assert.deepEqual(
    f.calls
      .find(([command]) => command === "create")
      ?.filter((part) => part.startsWith("type=bind")),
    mounts.map(
      ({ source, target }) =>
        `type=bind,src=${source},dst=${target},bind-propagation=rprivate,readonly`,
    ),
  );
});

/** 子のreadonly Mountは同じ親と空Gitマスクを検査し、親の通常書込みを妨げない。 @trace ERB-IT-004 */
test("子の実体だけを読み取り専用にし、同型の空マスクでGitを隠す", async (t) => {
  const f = await createIsolationFixture(t);
  const resource = f.request.resources[0];
  assert.ok(resource?.kind === "container");
  const workspace = {
    source: "C:\\fixture\\workspace",
    target: "/work",
    readOnly: false,
  };
  const protection = [
    { source: "C:\\fixture\\mask-git", target: "/work/.git", readOnly: true },
    { source: "C:\\fixture\\mask-crdd", target: "/work/.crdd", readOnly: true },
  ];
  const management = f.request.managementDirectory;
  const pair = buildWorkspaceSubmoduleMountPair(
    workspace.source,
    management,
    "vendor/child",
    "file",
  );
  assert.ok(pair);
  const [child, childGit] = pair;
  const secretMask = {
    source: path.join(management, "reviewer-masks", "file"),
    target: "/work/vendor/child/.env",
    readOnly: true,
  };
  f.reviewerMaskTargets = new Map([
    [path.join(child.source, ".git"), "file:checked"],
    [path.join(child.source, ".env"), "file:checked"],
  ]);
  const requestWith = (mounts: typeof resource.mounts): IsolationRequest => ({
    ...f.request,
    resources: [{ ...resource, workingDirectory: "/work", mounts }],
  });
  const onlyChild = [workspace, ...protection, child, childGit];
  for (const mounts of [
    [workspace, ...protection, child], // 空マスクの欠測。
    [workspace, ...protection, childGit],
    [workspace, child, childGit], // 既存の親Gitと状態の保護を外せない。
    [workspace, ...protection, childGit, child], // 親の子Mountでマスクを覆わない。
    [workspace, ...protection, { ...child, readOnly: false }, childGit],
    [
      workspace,
      ...protection,
      { ...child, source: "C:\\fixture\\other" },
      childGit,
    ],
    [
      workspace,
      ...protection,
      child,
      { ...childGit, target: "/work/vendor/.git" },
    ],
    [...onlyChild, secretMask], // 一般Reviewerマスクを編集役へ広げない。
  ]) {
    assert.equal(
      f.api.prepareIsolation(requestWith(mounts), ISOLATION_SETTINGS),
      null,
    );
  }
  for (const relative of [
    "../other",
    "/absolute",
    "vendor/../other",
    "vendor/.git",
    "vendor/bad,name",
    "vendor/COM1",
    "vendor/alias~1",
  ]) {
    assert.equal(
      buildWorkspaceSubmoduleMountPair(
        workspace.source,
        management,
        relative,
        "file",
      ),
      null,
    );
  }
  const reviewer = requestWith([
    { ...workspace, readOnly: true },
    ...protection,
    child,
    childGit,
    secretMask,
  ]);
  assert.ok(f.api.prepareIsolation(reviewer, ISOLATION_SETTINGS));
  const input = requestWith(onlyChild);
  f.useRequest(input, "codex");
  const prepared = f.api.prepareIsolation(input, ISOLATION_SETTINGS);
  assert.ok(prepared);
  const completed = await f.api.executeIsolation(prepared).completion;
  assert.equal(completed.failure, null);
  assert.equal(completed.cleanup.confirmed, true);
  assert.deepEqual(
    f.calls
      .find(([command]) => command === "create")
      ?.filter((part) => part.startsWith("type=bind")),
    onlyChild.map(
      ({ source, target, readOnly }) =>
        `type=bind,src=${source},dst=${target},bind-propagation=rprivate${readOnly ? ",readonly" : ""}`,
    ),
  );

  const count = f.calls.length;
  const ready = f.api.prepareIsolation(input, ISOLATION_SETTINGS);
  assert.ok(ready);
  const swapped = await f.api.executeIsolation(ready, {
    onSubmitting: (step) => {
      if (step.action === "create")
        f.nestedDirectoryIdentities = new Map([[child.source, "replaced"]]);
    },
  }).completion;
  assert.ok(swapped.failure);
  assert.equal(
    f.calls.slice(count).some(([command]) => command === "create"),
    false,
  );

  f.nestedDirectoryIdentities = new Map();
  f.writableMountTargets = new Set([child.target]);
  const writable = f.api.prepareIsolation(input, ISOLATION_SETTINGS);
  assert.ok(writable);
  const before = f.calls.length;
  const mismatched = await f.api.executeIsolation(writable).completion;
  assert.ok(mismatched.failure);
  assert.equal(
    f.calls.slice(before).some(([command]) => command === "start"),
    false,
  );
});

/** request起算は開始観測が停止しても起動要求からの期限を一回だけ使用する。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("起動要求起算の期限は開始観測待機でリセットしない", {
  timeout: 2_000,
}, async (t) => {
  const f = await createIsolationFixture(t);
  f.pendingStarted = true;
  const steps = f.request.steps.map((s) =>
    s.action === "run"
      ? { ...s, timeoutMs: 250, deadlineOrigin: "request" as const }
      : s,
  );
  const prepared = f.api.prepareIsolation(
    { ...f.request, steps },
    ISOLATION_SETTINGS,
  );
  assert.ok(prepared);
  let notices = 0;
  const result = await f.api.executeIsolation(prepared, {
    onStarted: () => {
      notices++;
    },
  }).completion;
  assert.equal(result.failure, null);
  assert.equal(f.startedCalls, 1);
  assert.deepEqual(f.waitTimeouts, [250]);
  f.releaseStarted(true);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(notices, 0);
});

/** 期限起算と開始通知を分離し、登録済み通知の一回完了を確認する。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("要求起算でも観測できた開始は一回通知する", async (t) => {
  const f = await createIsolationFixture(t);
  const steps = f.request.steps.map((s) =>
    s.action === "run" ? { ...s, deadlineOrigin: "request" as const } : s,
  );
  const prepared = f.api.prepareIsolation(
    { ...f.request, steps },
    ISOLATION_SETTINGS,
  );
  assert.ok(prepared);
  let notices = 0;
  const result = await f.api.executeIsolation(prepared, {
    onStarted: () => {
      notices++;
    },
  }).completion;
  assert.equal(notices, 1);
  assert.equal(result.failure, null);
  assert.equal(result.cleanup.confirmed, true);
  assert.deepEqual(f.waitTimeouts, [300_000]);
});

/** 要求起算の開始通知拒否も後続Effectを止め、回収を完了する。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("要求起算の開始通知失敗は捕捉され回収結果へ接続される", async (t) => {
  const f = await createIsolationFixture(t);
  const steps = f.request.steps.map((s) =>
    s.action === "run" ? { ...s, deadlineOrigin: "request" as const } : s,
  );
  const prepared = f.api.prepareIsolation(
    { ...f.request, steps },
    ISOLATION_SETTINGS,
  );
  assert.ok(prepared);
  const result = await f.api.executeIsolation(prepared, {
    onStarted: () => {
      throw Error("notification_failed");
    },
  }).completion;
  assert.equal(result.failure?.stage, "notification");
  assert.equal(result.notificationDeliveryConfirmed, false);
  assert.equal(result.cleanup.confirmed, true);
});

/** 通知が拒否しても元IDを保持し、後続runを停止し補償回収する。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("共通入口はReceipt通知失敗後に前進せず元IDだけを回収する", async (t) => {
  const f = await createIsolationFixture(t),
    prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
  assert.ok(prepared);
  const result = await f.api.executeIsolation(prepared, {
    onCreated: async () => {
      throw Error("save_failed");
    },
  }).completion;
  assert.equal(result.failure?.stage, "notification");
  assert.equal(result.notificationDeliveryConfirmed, false);
  assert.equal(result.cleanup.confirmed, true);
  assert.equal(
    f.calls.some((a) => a[0] === "start"),
    false,
  );
  assert.equal(
    result.resources.resources[0]?.identity.dockerId,
    "a".repeat(64),
  );
});

/** 回収通知が失敗すれば元IDがあっても削除を発行しない。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("共通入口は回収前通知の失敗を削除許可へ変換しない", async (t) => {
  const f = await createIsolationFixture(t),
    prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
  assert.ok(prepared);
  const result = await f.api.executeIsolation(prepared, {
    onCleanupSubmitting: () => {
      throw Error("save_failed");
    },
  }).completion;
  assert.equal(result.cleanup.confirmed, false);
  assert.equal(
    f.calls.some((a) => a.includes("rm")),
    false,
  );
  assert.equal(result.notificationDeliveryConfirmed, false);
});

/** 実行中取消は一回配送し、Process終了未確認では削除しない。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("共通入口の実行中取消は終了確認と回収可否を分離する", async (t) => {
  for (const confirmed of [true, false])
    await t.test(String(confirmed), async (t) => {
      const f = await createIsolationFixture(t);
      f.pendingRun = true;
      f.processTermination = confirmed;
      const prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
      assert.ok(prepared);
      let ready: () => void = () => undefined;
      const started = new Promise<void>((resolve) => {
        ready = resolve;
      });
      const execution = f.api.executeIsolation(prepared, {
        onStarted: () => {
          ready();
        },
      });
      await started;
      const cancelled = await execution.cancel();
      assert.equal(cancelled.processTerminationObserved, confirmed);
      const result = await execution.completion;
      assert.equal(result.processTerminationConfirmed, confirmed);
      assert.equal(result.cleanup.confirmed, confirmed);
      assert.equal(
        f.calls.some((a) => a.includes("rm")),
        confirmed,
      );
      assert.equal(f.terminateCount, 1);
    });
});

/**
 * 共通実行Ownerが同じ観測から分類し同期通知へ渡すことを反証する。
 * @responsibility byte上限・Signal・終了値・未観測を別軸で保持する。
 * @trace ERB-IT-004
 * @precondition CLI・Processはfixtureの有限代役のみ。
 * @stimulus null、UTF-8、byte境界、超過とSignal、126／127、通知の例外とPromise返却。
 * @observation 通知の元結果・分類・終了値分類と回収状態。
 * @oracle errorCodeとは独立した分類を元結果から一度生成し通知する。
 * @cleanup 共通OwnerのCompletionを待ち、fixtureの代役を復元する。
 * @boundary 実Docker・実AI・過去保持物は扱わない。
 */
test("共通観測通知は出力分類と終了分類を保持し通知失敗でも回収する", async (t) => {
  const normal = {
    status: 0,
    signal: null,
    stdout: "あ",
    stderr: "",
    outputExceeded: false,
  };
  const cases = [
    {
      name: "not_observed",
      value: null,
      category: "deadline_exceeded",
      exit: "not_observed",
    },
    { name: "utf8", value: normal, category: "completed", exit: "zero" },
    {
      name: "stdout_boundary",
      value: { ...normal, stdout: "x".repeat(1_048_576) },
      category: "completed",
      exit: "zero",
    },
    {
      name: "stdout_exceeded",
      value: { ...normal, stdout: "x".repeat(1_048_577) },
      category: "output_limit_exceeded",
      exit: "zero",
    },
    {
      name: "stderr_exceeded",
      value: { ...normal, stderr: "x".repeat(262_145) },
      category: "output_limit_exceeded",
      exit: "zero",
    },
    {
      name: "signal_zero",
      value: { ...normal, signal: "SIGTERM" },
      category: "signalled",
      exit: "signal",
    },
    {
      name: "limit_signal",
      value: { ...normal, signal: "SIGTERM", outputExceeded: true },
      category: "output_limit_exceeded",
      exit: "signal",
    },
    {
      name: "126",
      value: { ...normal, status: 126 },
      category: "nonzero_exit",
      exit: "one_two_six",
    },
    {
      name: "127",
      value: { ...normal, status: 127 },
      category: "nonzero_exit",
      exit: "one_two_seven",
    },
  ];
  for (const c of cases)
    await t.test(c.name, async (t) => {
      const f = await createIsolationFixture(t);
      f.observation = c.value;
      const prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
      assert.ok(prepared);
      let observed = false;
      const result = await f.api.executeIsolation(prepared, {
        onObserved: (step, commandResult) => {
          assert.equal(Object.isFrozen(commandResult), true);
          const {
            observation: value,
            classification,
            exitClass,
          } = commandResult;
          if (step.key !== "run") return;
          observed = true;
          assert.strictEqual(value, c.value);
          assert.equal(classification.category, c.category);
          assert.equal(exitClass, c.exit);
          assert.ok(Object.isFrozen(classification));
          if (c.value && "stdoutBytes" in classification) {
            assert.equal(
              classification.stdoutBytes,
              Buffer.byteLength(c.value.stdout, "utf8"),
            );
            assert.equal(
              classification.stderrBytes,
              Buffer.byteLength(c.value.stderr, "utf8"),
            );
          } else assert.equal("stdoutBytes" in classification, false);
        },
      }).completion;
      assert.equal(observed, true);
      assert.equal(result.cleanup.confirmed, true);
      assert.equal(f.ids.size, 0);
    });
  for (const mode of ["throw", "promise"])
    await t.test(mode, async (t) => {
      const f = await createIsolationFixture(t),
        prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
      assert.ok(prepared);
      const result = await f.api.executeIsolation(prepared, {
        onObserved: (step) => {
          if (step.key !== "run") return;
          if (mode === "throw") throw Error("synthetic");
          return Promise.reject(Error("synthetic"));
        },
      }).completion;
      assert.equal(result.failure?.stage, "notification");
      assert.equal(result.cleanup.confirmed, true);
      assert.equal(f.ids.size, 0);
    });
});

/**
 * 期限切れで停止した子の終了Signalを、元コマンドの終了分類へ昇格しないことを確認する。
 * @responsibility 期限切れ後の停止Signalと、停止前に自ら終了した子の結果を区別する。
 * @trace ERB-IT-004
 * @precondition 有限Process代役だけを使い、期限を短縮する。
 * @stimulus 期限内に終わらずこの処理が停止する子と、停止前に終了していた子を与える。
 * @observation 同じ実行の観測通知の分類と回収結果。
 * @oracle 停止した子はdeadline_exceeded、停止前に終了した子は元の終了値で分類する。
 * @cleanup Completionまで待ち、有限代役を復元する。実Docker・AIなし。
 * @boundary ERB-IT-004=Direct Boundary: 本番DIから有限Processへの接続。
 */
test("期限切れで停止した子の終了Signalを元コマンドの結果にしない", async (t) => {
  const killed = Object.freeze({
    status: null,
    signal: "SIGKILL",
    stdout: "",
    stderr: "",
    outputExceeded: false,
  });
  const exited = Object.freeze({ ...killed, status: 0, signal: null });
  for (const c of [
    {
      name: "terminated_after_deadline",
      exitsBefore: false,
      category: "deadline_exceeded",
    },
    {
      name: "exited_before_termination",
      exitsBefore: true,
      category: "completed",
    },
  ] as const)
    await t.test(c.name, async (t) => {
      const f = await createIsolationFixture(t);
      let terminations = 0;
      f.startFixtureProcess = (argv) => {
        if (argv[0] !== "start") return null;
        let handleClosed = false;
        return {
          started: async () => true,
          closed: () => handleClosed,
          wait: async (timeoutMs: number) => {
            if (handleClosed) return c.exitsBefore ? exited : killed;
            await new Promise((resolve) =>
              setTimeout(resolve, Math.min(timeoutMs, 20)),
            );
            if (c.exitsBefore) handleClosed = true;
            return null;
          },
          terminateAndWait: async () => {
            terminations++;
            handleClosed = true;
            return true;
          },
        };
      };
      const steps = f.request.steps.map((s) =>
        s.action === "run"
          ? { ...s, timeoutMs: 20, deadlineOrigin: "request" as const }
          : s,
      );
      const prepared = f.api.prepareIsolation(
        { ...f.request, steps },
        ISOLATION_SETTINGS,
      );
      assert.ok(prepared);
      let category: string | null = null;
      const result = await f.api.executeIsolation(prepared, {
        onObserved: (step, commandResult) => {
          if (step.key === "run")
            category = commandResult.classification.category;
        },
      }).completion;
      assert.equal(category, c.category);
      assert.equal(terminations, c.exitsBefore ? 0 : 1);
      assert.equal(result.cleanup.confirmed, true);
      assert.equal(f.ids.size, 0);
    });
});

/**
 * @trace ERB-IT-004
 * @precondition コンテナ作成の子は有限代役で、実Dockerを呼ばない。
 * @stimulus 取消側の停止で、元の待機が終端へ入る直前に子が閉じる。
 * @observation 作成通知の結果、元の子の停止と資源回収。
 * @oracle 取消が起こした終了Signalを作成の応答にしない。
 * @cleanup 元子の停止は確認し、応答のない発行済み作成は回収未確認と区別する。
 */
test("取消側が先に子を停止しても作成の応答として扱わない", async (t) => {
  const f = await createIsolationFixture(t);
  let cancel: (() => Promise<unknown>) | undefined;
  let closed = false;
  let killed = 0;
  f.startFixtureProcess = (argv) =>
    argv[0] !== "create"
      ? null
      : {
          started: async () => true,
          closed: () => closed,
          wait: async () => {
            if (closed)
              return {
                status: null,
                signal: "SIGKILL",
                stdout: "",
                stderr: "",
                outputExceeded: false,
              };
            assert.ok(cancel);
            void cancel();
            return new Promise<null>(() => {});
          },
          terminateAndWait: async () => {
            killed++;
            closed = true;
            return true;
          },
        };
  const prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
  assert.ok(prepared);
  const observations: unknown[] = [];
  const active = f.api.executeIsolation(prepared, {
    onObserved: (step, command) => {
      if (step.action === "create") observations.push(command.observation);
    },
  });
  cancel = () => active.cancel();
  const completion = await active.completion;
  assert.equal(completion.cancellationRequested, true);
  assert.equal(killed, 1);
  assert.deepEqual(observations, [null]);
  assert.equal(completion.processTerminationConfirmed, true);
  assert.equal(completion.cleanup.confirmed, false);
  assert.equal(f.ids.size, 0);
});

/**
 * 新用途を既存技術構成で実行・回収できることを確認する。
 * @responsibility DIの用途一覧変更なしで安全な独自key・Name・Labelを処理する。
 * @trace ERB-IT-004
 * @precondition 共通Ownerと有限CLI・Process代役を使う。
 * @stimulus 既存Container構成をutilityの相関・Namespaceへ変更して実行する。
 * @observation 元Snapshot、受付・回収、全資源不存在。
 * @oracle 共通入口で完了し、所有Labelは期待したキー・値のまま照合される。
 * @cleanup Completionまで待ち、有限代役を復元する。実Docker・AIなし。
 * @boundary 公開DIの準備・実行・回収。
 */
test("用途一覧の変更なしで新しい相関key・Labelを実行回収する", async (t) => {
  const f = await createIsolationFixture(t);
  const resource = f.request.resources[0];
  assert.ok(resource);
  const request: IsolationRequest = {
    ...f.request,
    resources: [
      {
        ...resource,
        key: "utility",
        name: "crdd-utility-0123456789abcdef",
        ownershipLabel: "crdd.utility=0123456789abcdef",
      },
    ],
    steps: f.request.steps.map((step) => ({ ...step, resource: "utility" })),
    cleanupOrder: ["utility"],
  };
  f.useRequest(request, "codex");
  const prepared = f.api.prepareIsolation(request, ISOLATION_SETTINGS);
  assert.ok(prepared);
  const result = await f.api.executeIsolation(prepared).completion;
  assert.equal(result.failure, null);
  assert.equal(result.cleanup.confirmed, true);
  assert.equal(
    result.resources.resources[0]?.identity.ownershipLabel,
    "crdd.utility=0123456789abcdef",
  );
  assert.equal(result.resources.resources[0]?.key, "utility");
  assert.equal(f.ids.size, 0);
});
