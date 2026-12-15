/**
 * 現在状態から再起動Scopeと既存準備Ownerを結合する。
 * @packageDocumentation
 * @responsibility 旧署名・phase記録へ依存せず、対象・元版・排他・保存相関を確認する。
 * @trace ERB-IT-014
 * @trace PRL-IT-013
 * @level IT
 * @scope 分割保存の現在Scope、準備Map、全Scopeの排他順、要求checkpoint。
 * @boundary ERB-IT-014=Related 2 Blocks: 本番準備本文→状態Reader／Writer・既存排他の観測境界。
 */

import assert from "node:assert/strict";
import test from "node:test";
import type { DockerEnvironmentResult } from "@qual-lab/crdd-docker-isolation";
import type * as executionModel from "@qual-lab/crdd-execution-model";
import {
  persistDockerRestartCheckpoint,
  prepareDockerRestart,
  releaseDockerRestartPreparation,
  verifyDockerRestartPreparation,
} from "../../src/lifecycle/environment.ts";
import {
  createDockerRestartFixture,
  publicationFaults,
} from "../support/docker-restart-fixture.ts";

type DockerRestartCheckpoint = NonNullable<
  executionModel.ExecutionOperationRecord["dockerRestart"]
>;

/**
 * restart preparation rejects arbitrary capability and invalid task before publicationを検証する。
 *
 * @responsibility restart preparation rejects arbitrary capability and invalid task before publicationの合否判定を所有する。
 * @trace PRL-IT-013
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus restart preparation rejects arbitrary capability and invalid task before publicationの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: coordinator Test Source→対象契約
 */
test("restart preparation rejects arbitrary capability and invalid task before publication", () => {
  for (const value of [null, undefined, {}, "invalid", 0]) {
    assert.equal(verifyDockerRestartPreparation(value), false);
    assert.equal(
      persistDockerRestartCheckpoint(value, {
        requestId: "a".repeat(64),
        scopeSha256: "b".repeat(64),
        request: "not_issued",
        cleanup: "not_required",
        result: null,
      }),
      false,
    );
    assert.equal(releaseDockerRestartPreparation(value), false);
  }
  const result = prepareDockerRestart("invalid", {});
  assert.equal(result.status, "blocked");
  assert.equal("capability" in result, false);
  assert.equal(result.cleanupConfirmed, true);
  if (result.status === "blocked")
    assert.equal(result.reason, "docker_restart_id_invalid");
});

/**
 * 複数操作の全Scopeを決定的順序で取得し逆順に解放する。
 * @responsibility 現準備Ownerの対象・元版・排他・失敗相関を反証する。
 * @trace ERB-IT-014
 * @precondition 実準備本文と合成の外部観測境界を使用する。
 * @stimulus 二つのHomeとHostを持つ現在操作を準備する。
 * @observation 取得・解放の各Identity、Writer件数と固定結果。
 * @oracle Host→Homeの四排他、保存0、逆順全解放。
 * @cleanup 合成境界のみ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: 本番準備→状態・排他Adapter。
 */
test("現在Scopeの複数Ownerは決定的順序で取得し逆順解放する", async (t) => {
  const f = await createDockerRestartFixture(t, { reverseLockOrder: true });
  const scope = f.currentScope(f.token);
  assert.equal(scope.status, "observed");
  const expected = [
    "host:OP-123456",
    "host:OP-123457",
    `home:${"a".repeat(64)}`,
    `home:${"b".repeat(64)}`,
  ];
  assert.deepEqual(
    scope.members.map((member) => member.host),
    ["OP-123457", "OP-123456"],
  );
  assert.deepEqual(
    scope.members.map((member) => member.home),
    ["b".repeat(64), "a".repeat(64)],
  );
  const prepared = f.api.prepare(f.token, f.root);
  assert.equal(prepared.status, "prepared");
  assert.equal(prepared.alreadyRequested, false);
  assert.deepEqual(f.acquired, expected);
  assert.equal(f.writes, 0);
  assert.equal(f.api.verify(prepared.capability), true);
  assert.equal(f.api.verify({ ...prepared.capability }), false);
  assert.equal(f.api.release(prepared.capability), true);
  assert.deepEqual(f.released, [...expected].reverse());
  assert.equal(f.api.verify(prepared.capability), false);
  assert.equal(f.api.release(prepared.capability), false);
});
/**
 * Root単独の不一致と対象欠落を外部要求前に拒否する。
 * @responsibility 現準備Ownerの対象・元版・排他・失敗相関を反証する。
 * @trace ERB-IT-014
 * @precondition 実準備本文と合成の外部観測境界を使用する。
 * @stimulus 未確認Rootまたは別回復参照を指定する。
 * @observation 取得・解放の各Identity、Writer件数と固定結果。
 * @oracle 準備拒否・排他取得0・保存0、旧資格へ到達しない。
 * @cleanup 合成境界のみ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: 本番準備→状態・排他Adapter。
 */
test("不正Rootと別対象は現在準備の取得前に止まる", async (t) => {
  for (const fault of ["root", "target", "invalid"]) {
    const f = await createDockerRestartFixture(t);
    const result = f.api.prepare(
      fault === "target"
        ? "docker-task.00000000-0000-4000-8000-dddddddddddd"
        : fault === "invalid"
          ? "invalid"
          : f.token,
      fault === "root" ? {} : f.root,
    );
    assert.equal(result.status, "blocked");
    assert.equal(
      result.reason,
      fault === "target"
        ? "docker_restart_scope_conflict"
        : fault === "invalid"
          ? "docker_restart_id_invalid"
          : "docker_restart_root_unverified",
    );
    assert.equal(result.cleanupConfirmed, true);
    assert.equal(f.acquired.length, 0);
    assert.equal(f.writes, 0);
  }
});

/**
 * 途中の排他取得失敗でも成功取得済み資源を全て逆順解放する。
 * @responsibility 取得試行と保持成功を区別し、一次失敗を解放結果で消さない。
 * @trace ERB-IT-014
 * @precondition 合成排他のみ、同じ本番準備本文を使用する。
 * @stimulus 後段Host／Home取得をthrowにし、既取得解放をfalse／throwへ変える。
 * @observation 成功取得済みIdentity、全解放順、保存件数と二つの失敗分類。
 * @oracle 失敗した取得自体は解放せず、既取得のみ逆順全解放、保存0、固定一次理由とcleanup分離。
 * @cleanup 合成境界のみ。実Host・Docker・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: 準備Owner→排他取得・解放。
 */
test("後段取得失敗は成功済み排他だけを逆順に全解放する", async (t) => {
  for (const failed of ["host:OP-123457", `home:${"a".repeat(64)}`]) {
    for (const cleanup of [null, "false", "throw"] as const) {
      const f = await createDockerRestartFixture(t);
      f.acquireFault = failed;
      f.releaseFault = cleanup;
      const result = f.api.prepare(f.token, f.root);
      assert.equal(
        result.primaryFailure,
        "docker_restart_preparation_unconfirmed",
      );
      assert.equal(
        result.cleanupFailure,
        cleanup === null ? null : "docker_restart_cleanup_unconfirmed",
      );
      assert.equal(result.cleanupConfirmed, cleanup === null);
      assert.deepEqual(f.released, f.acquired.slice(0, -1).reverse());
      assert.equal(f.acquired.at(-1), failed);
      assert.equal(f.writes, 0);
    }
  }
});

/**
 * 全外側排他の解放後だけ同要求の終端保存を一度発行する。
 * @responsibility 技術完了と外側cleanup・保存確認を分離する。
 * @trace ERB-IT-014
 * @precondition 同じ準備Mapと合成Writer、pendingまでの同要求保存を用意する。
 * @stimulus 正常、解放false／throw、最後のWriter拒否と再finalizeを試みる。
 * @observation 解放順、Writer件数、保存checkpointと再試行拒否。
 * @oracle 解放前completed0、解放不明はunknown／blocked、最後の保存拒否はpendingを保持し二回目Writer0。
 * @cleanup 合成境界のみ。実Docker・FilesystemへのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: 解放済み同Owner→終端Writer。
 */
test("解放済みOwnerは同要求の終端だけを一度確定する", async (t) => {
  for (const fault of [
    "normal",
    "false",
    "throw",
    "lock_unconfirmed",
    "authorization_changed",
    "publication_unconfirmed",
    "publication_then_revoked",
  ] as const) {
    const f = await createDockerRestartFixture(t),
      p = f.api.prepare(f.token, f.root);
    assert.equal(p.status, "prepared");
    const initial: DockerRestartCheckpoint = {
      requestId: p.requestId,
      scopeSha256: p.scopeSha256,
      request: "not_issued",
      cleanup: "not_required",
      result: null,
    };
    assert.equal(f.api.persist(p.capability, initial), true);
    assert.equal(
      f.api.persist(p.capability, {
        ...initial,
        request: "unknown",
        cleanup: "pending",
      }),
      true,
    );
    assert.equal(
      f.api.persist(p.capability, {
        ...initial,
        request: "confirmed",
        cleanup: "pending",
      }),
      true,
    );
    const technical: DockerEnvironmentResult<"restart"> = {
      requestId: p.requestId,
      status: "completed",
      reason: "docker_restart_settled",
      request: "confirmed",
      primaryFailure: null,
      stopFailure: null,
      startFailure: null,
      cleanupFailure: null,
      cleanupConfirmed: true,
      restartCompleted: true,
      effectOutcomeUnknown: false,
      startupElapsedMs: 1,
      delivery: "confirmed",
    };
    const writes = f.writes;
    assert.equal(f.api.finalize(p.capability, technical).status, "blocked");
    assert.equal(f.writes, writes);
    if (fault === "false" || fault === "throw") f.releaseFault = fault;
    f.api.release(p.capability);
    assert.deepEqual(f.released, [...f.acquired].reverse());
    if (fault !== "normal" && fault !== "false" && fault !== "throw")
      f.writerFault = fault;
    const finalized = f.api.finalize(p.capability, technical);
    const target = f.operations[0];
    assert.ok(target?.kind === "docker_task");
    const checkpoint = target.dockerRestart;
    assert.ok(checkpoint);
    if (fault !== "normal" && fault !== "false" && fault !== "throw") {
      assert.equal(finalized.status, "blocked");
      assert.equal(finalized.snapshotConfirmed, false);
      assert.equal(finalized.lockReleased, fault === "publication_unconfirmed");
      assert.equal(
        finalized.cleanupConfirmed,
        fault === "publication_unconfirmed",
      );
      assert.equal(checkpoint.cleanup, "pending");
      assert.equal(checkpoint.result, null);
    } else {
      assert.equal(
        finalized.status,
        "completed",
        `${fault}: ${JSON.stringify(finalized)}; writes=${f.writes}`,
      );
      assert.equal(
        checkpoint.cleanup,
        fault === "normal" ? "confirmed" : "unknown",
      );
      assert.equal(
        checkpoint.result?.status,
        fault === "normal" ? "completed" : "blocked",
      );
    }
    const after = f.writes;
    assert.equal(f.api.finalize(p.capability, technical).status, "blocked");
    assert.equal(f.writes, after);
  }
});
/**
 * 清掃済み配送待ちの別操作を実行Scopeに混入しない。
 * @responsibility 現準備Ownerの対象・元版・排他・失敗相関を反証する。
 * @trace ERB-IT-014
 * @precondition 実準備本文と合成の外部観測境界を使用する。
 * @stimulus 二番目を全資源終端・Lease解放・Owner失効へする。
 * @observation 取得・解放の各Identity、Writer件数と固定結果。
 * @oracle 対象Host／Homeだけ取得し、別配送記録を変更しない。
 * @cleanup 合成境界のみ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: 本番準備→状態・排他Adapter。
 */
test("清掃済み別操作は再起動Scopeの完全一致を妨げない", async (t) => {
  const f = await createDockerRestartFixture(t),
    closed = f.operations[1];
  assert.ok(closed?.kind === "docker_task");
  Object.assign(closed, {
    phase: "terminal",
    outcome: { cleanupConfirmed: true },
    lease: "released",
  });
  const closedHost = f.hosts[1];
  assert.ok(closedHost);
  closedHost.cleanup = "confirmed";
  closed.execution.ownerEffect = "disabled";
  const before = JSON.stringify(closed);
  const prepared = f.api.prepare(f.token, f.root);
  assert.equal(prepared.status, "prepared");
  assert.equal(f.acquired.length, 2);
  assert.equal(JSON.stringify(closed), before);
  assert.equal(f.api.release(prepared.capability), true);
});
/**
 * 準備中の元版変化と解放不明を別々に保持する。
 * @responsibility 現準備Ownerの対象・元版・排他・失敗相関を反証する。
 * @trace ERB-IT-014
 * @precondition 実準備本文と合成の外部観測境界を使用する。
 * @stimulus 再読取り時に改訂を変え、一つの解放をfalseにする。
 * @observation 取得・解放の各Identity、Writer件数と固定結果。
 * @oracle 最初のboundary_changedを保持し、cleanup不明でも全逆順解放・保存0。
 * @cleanup 合成境界のみ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: 本番準備→状態・排他Adapter。
 */
test("元版変化後の解放falseでも一次失敗と全解放を保持する", async (t) => {
  const f = await createDockerRestartFixture(t);
  f.changeAtRead = true;
  f.releaseFault = "false";
  const result = f.api.prepare(f.token, f.root);
  assert.equal(result.status, "blocked");
  assert.equal(result.primaryFailure, "docker_restart_boundary_changed");
  assert.equal(result.cleanupFailure, "docker_restart_cleanup_unconfirmed");
  assert.equal(result.reason, "docker_restart_cleanup_unconfirmed");
  assert.deepEqual(f.released, [...f.acquired].reverse());
  assert.equal(f.writes, 0);
});
/**
 * 準備中の元版変化と解放不明を別々に保持する。
 * @responsibility 現準備Ownerの対象・元版・排他・失敗相関を反証する。
 * @trace ERB-IT-014
 * @precondition 実準備本文と合成の外部観測境界を使用する。
 * @stimulus 再読取り時に改訂を変え、一つの解放をthrowにする。
 * @observation 取得・解放の各Identity、Writer件数と固定結果。
 * @oracle 最初のboundary_changedを保持し、cleanup不明でも全逆順解放・保存0。
 * @cleanup 合成境界のみ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: 本番準備→状態・排他Adapter。
 */
test("元版変化後の解放throwでも一次失敗と全解放を保持する", async (t) => {
  const f = await createDockerRestartFixture(t);
  f.changeAtRead = true;
  f.releaseFault = "throw";
  const result = f.api.prepare(f.token, f.root);
  assert.equal(result.status, "blocked");
  assert.equal(result.primaryFailure, "docker_restart_boundary_changed");
  assert.equal(result.cleanupFailure, "docker_restart_cleanup_unconfirmed");
  assert.equal(result.reason, "docker_restart_cleanup_unconfirmed");
  assert.deepEqual(f.released, [...f.acquired].reverse());
  assert.equal(f.writes, 0);
});

/**
 * 現在排他失効と元版差替えから処置許可を作らない。
 * @responsibility 現準備Ownerの対象・元版・排他・失敗相関を反証する。
 * @trace ERB-IT-014
 * @precondition 実準備本文と合成の外部観測境界を使用する。
 * @stimulus 準備後にOwnerを失効させ、またはfresh読取りを変更する。
 * @observation 取得・解放の各Identity、Writer件数と固定結果。
 * @oracle 検証false・保存0、コピーCapabilityも拒否。
 * @cleanup 合成境界のみ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: 本番準備→状態・排他Adapter。
 */
test("準備後の失効と元版差替えは保存前に拒否する", async (t) => {
  for (const fault of ["owner", "revision"]) {
    const f = await createDockerRestartFixture(t),
      prepared = f.api.prepare(f.token, f.root);
    assert.equal(prepared.status, "prepared");
    if (fault === "owner") f.ownerLive = false;
    else f.changeAtRead = true;
    const before = structuredClone(f.operations);
    assert.equal(f.api.verify(prepared.capability), false);
    assert.equal(
      f.api.persist(prepared.capability, {
        requestId: prepared.requestId,
        scopeSha256: prepared.scopeSha256,
        request: "not_issued",
        cleanup: "not_required",
        result: null,
      }),
      false,
    );
    assert.equal(f.writes, 0);
    assert.deepEqual(f.operations, before);
    f.api.release(prepared.capability);
  }
});
/**
 * 同じ要求の保存だけを準備Ownerへ結合する。
 * @responsibility 現準備Ownerの対象・元版・排他・失敗相関を反証する。
 * @trace ERB-IT-014
 * @precondition 実準備本文と合成の外部観測境界を使用する。
 * @stimulus 初期・unknownを保存し、別要求、保存不明後の再保存を試みる。
 * @observation 取得・解放の各Identity、Writer件数と固定結果。
 * @oracle 対象slotだけ更新、別操作不変、保存不明後のWriter追加0。
 * @cleanup 合成境界のみ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: 本番準備→状態・排他Adapter。
 */
test("要求保存は同じ対象slotだけ更新し不明後に再発行しない", async (t) => {
  const f = await createDockerRestartFixture(t),
    prepared = f.api.prepare(f.token, f.root);
  assert.equal(prepared.status, "prepared");
  const otherBefore = JSON.stringify(f.operations[1]);
  const value: DockerRestartCheckpoint = {
    requestId: prepared.requestId,
    scopeSha256: prepared.scopeSha256,
    request: "not_issued",
    cleanup: "not_required",
    result: null,
  };
  assert.equal(f.api.persist({ ...prepared.capability }, value), false);
  assert.equal(f.writes, 0);
  assert.equal(
    f.api.persist(prepared.capability, { ...value, requestId: "f".repeat(64) }),
    false,
  );
  assert.equal(f.writes, 0);
  assert.equal(f.api.persist(prepared.capability, value), true);
  assert.equal(JSON.stringify(f.operations[1]), otherBefore);
  assert.equal(f.api.release(prepared.capability), true);

  for (const fault of publicationFaults) {
    const candidate = await createDockerRestartFixture(t);
    const p = candidate.api.prepare(candidate.token, candidate.root);
    assert.equal(p.status, "prepared");
    const initial = {
      ...value,
      requestId: p.requestId,
      scopeSha256: p.scopeSha256,
    };
    assert.equal(candidate.api.persist(p.capability, initial), true);
    const before = structuredClone(candidate.operations);
    const checkpoint: DockerRestartCheckpoint = {
      ...initial,
      request: "unknown",
      cleanup: "pending",
    };
    const writes = candidate.writes;
    candidate.writerFault = fault;
    assert.equal(candidate.api.persist(p.capability, checkpoint), false);
    assert.equal(candidate.writes, writes + 1);
    assert.equal(candidate.api.persist(p.capability, checkpoint), false);
    assert.equal(candidate.writes, writes + 1);
    assert.deepEqual(candidate.operations, before);
    assert.equal(
      candidate.api.release(p.capability),
      fault === "publication_unconfirmed",
      fault,
    );
    assert.deepEqual(candidate.released, [...candidate.acquired].reverse());
  }
});

/** 途中版の再確定が不明なら取得・発行へ進まず、後片付け結果だけを区別する。 @trace ERB-IT-014 */
test("再起動途中版の再確定は保存だけが未確認の場合と失効・短期ロック不明を分ける", async (t) => {
  for (const fault of publicationFaults) {
    const f = await createDockerRestartFixture(t);
    f.interruptedPublication = true;
    f.writerFault = fault;
    const before = structuredClone(f.operations);
    const result = f.api.prepare(f.token, f.root);
    const cleanupConfirmed = fault === "publication_unconfirmed";
    assert.equal(result.status, "blocked", fault);
    assert.equal(result.primaryFailure, "docker_restart_record_unconfirmed");
    assert.equal(result.cleanupConfirmed, cleanupConfirmed, fault);
    assert.equal(
      result.cleanupFailure,
      cleanupConfirmed ? null : "docker_restart_cleanup_unconfirmed",
    );
    assert.equal("capability" in result, false);
    assert.deepEqual(f.resumedPublications, [f.token]);
    assert.deepEqual(f.acquired, []);
    assert.deepEqual(f.released, []);
    assert.equal(f.writes, 0);
    assert.deepEqual(f.operations, before);
  }
});

/** 後段の新規Lock残存を先行Lockの解放成功で消さない。 @trace ERB-IT-014 */
test("再起動準備の後段初期化失敗は先行解放と未回収・Process停止を分離する", async (t) => {
  for (const descriptorClosed of [true, false]) {
    const f = await createDockerRestartFixture(t);
    f.initializationFailure = {
      id: `home:${"b".repeat(64)}`,
      descriptorClosed,
    };
    const result = f.api.prepare(f.token, f.root);
    assert.equal(result.status, "blocked");
    assert.equal(result.cleanupConfirmed, false);
    assert.equal(
      result.primaryFailure,
      "docker_restart_home_lock_initialization_failed",
    );
    assert.deepEqual(f.released, [...f.acquired.slice(0, -1)].reverse());
    assert.equal(f.events.includes("process-poisoned"), !descriptorClosed);
    assert.equal(f.writes, 0);
  }
});
