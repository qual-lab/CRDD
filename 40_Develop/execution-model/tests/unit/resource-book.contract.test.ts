/**
 * 元Snapshotと記録checkpointの相関を有限値で確認する。
 * @responsibility Intent・Receipt・不存在を区別し、現在の資源記録と操作の整合を確かめる。
 * @trace ERB-UT-023
 * @trace PRL-UT-006
 * @level UT
 * @boundary 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 * @packageDocumentation
 * @scope 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";
import { compileFunction } from "node:vm";
import {
  applyResourceCleanup,
  applyResourceEvent,
  canRegisterDockerOperation,
  prepareDockerOperationRecord,
} from "../../src/recovery/transition.ts";
import type {
  ExecutionOperationRecord,
  OperationResources,
} from "../../src/recovery/types.ts";
import {
  areTaskResourcesSettled,
  createDockerRestartRequestId,
  inspectDockerOperationRecord,
  validateOperationIdentity,
  validateResourceBook,
  validateResourceBookTransition,
} from "../../src/recovery/validation.ts";
import {
  encodeStateValue,
  hasExecutionStateRecordKeys,
  isSha256Hex,
} from "../../src/store/value.ts";
import {
  createResourceBookFixture,
  createResourceOperationFixture,
} from "../support/resource-operation.ts";
import { sourceDeclaration } from "../support/source-declaration.ts";

test("Docker開始の値判定はHost・同じHome・修復状態を照合する", () => {
  const { binding, host, operation, identity, ownershipLabel } =
    createResourceOperationFixture();
  assert.ok(host?.kind === "host_operation");
  const nextJson = `${JSON.stringify({ ...identity, operationNonce: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" })}\n`;
  const next = prepareDockerOperationRecord(
    nextJson,
    binding,
    identity.operationId,
  );
  assert.ok(next);
  assert.equal(
    prepareDockerOperationRecord(nextJson, binding, "OP-999999"),
    null,
  );
  assert.equal(prepareDockerOperationRecord(nextJson, "f".repeat(64)), null);
  assert.deepEqual(
    inspectDockerOperationRecord(next, binding, () => host)?.operation,
    next,
  );
  assert.equal(
    inspectDockerOperationRecord(next, binding, () => ({
      ...host,
      operationId: "OP-999999",
    })),
    null,
  );
  assert.equal(
    inspectDockerOperationRecord(
      { ...next, recoveryId: operation.recoveryId },
      binding,
      () => host,
    ),
    null,
  );
  assert.equal(canRegisterDockerOperation(next, host, [], true), false);
  assert.equal(
    canRegisterDockerOperation(
      next,
      { ...host, cleanup: "pending" },
      [],
      false,
    ),
    false,
  );
  assert.equal(canRegisterDockerOperation(next, host, [], false), true);
  const settled: ExecutionOperationRecord = {
    ...operation,
    phase: "settling",
    lease: "released",
    execution: { ...operation.execution, ownerEffect: "disabled" },
  };
  const peer = {
    previous: settled,
    current: settled,
    previousHost: host,
    currentHost: host,
    unresolved: false,
  };
  assert.equal(canRegisterDockerOperation(next, host, [peer], false), true);
  const foreignHost = {
    ...host,
    operationId: "OP-999999",
    cleanup: "confirmed",
  } as const;
  assert.equal(
    canRegisterDockerOperation(
      next,
      host,
      [{ ...peer, currentHost: foreignHost }],
      false,
    ),
    false,
  );
  const otherStart = prepareDockerOperationRecord(
    `${JSON.stringify({ ...identity, operationId: foreignHost.operationId, operationNonce: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee" })}\n`,
    binding,
  );
  assert.ok(otherStart);
  const otherActive = { ...foreignHost, cleanup: "not_requested" } as const;
  const formerTerminal = {
    ...settled,
    phase: "terminal",
    outcome: {
      status: "blocked",
      reason: "provider_result_invalid",
      cleanupConfirmed: true,
    },
  } as const;
  const formerHost = {
    ...host,
    phase: "terminal",
    cleanup: "confirmed",
  } as const;
  const pastEffectsUnknown = {
    ...formerTerminal,
    resources: createResourceBookFixture(ownershipLabel, "absent"),
    outcome: {
      status: "completed",
      reason: "provider_operation_completed",
      cleanupConfirmed: true,
    },
    execution: {
      ...formerTerminal.execution,
      providerStart: "unknown",
      externalSend: "unknown",
      sharedWrite: "unknown",
    },
  } as const;
  const closedSplitPeer = {
    previous: pastEffectsUnknown,
    current: pastEffectsUnknown,
    previousHost: formerHost,
    currentHost: formerHost,
    unresolved: false,
  };
  assert.equal(
    canRegisterDockerOperation(
      otherStart,
      otherActive,
      [closedSplitPeer],
      false,
    ),
    true,
  );
  assert.equal(
    canRegisterDockerOperation(
      otherStart,
      otherActive,
      [{ ...closedSplitPeer, unresolved: true }],
      false,
    ),
    false,
  );
  const unconfirmedPeer = {
    ...pastEffectsUnknown,
    outcome: formerTerminal.outcome,
  };
  const cancelled = {
    ...pastEffectsUnknown,
    outcome: {
      status: "cancelled",
      reason: "fixture_cancelled",
      cleanupConfirmed: true,
    },
  } as const;
  const cancelledPeer = {
    ...closedSplitPeer,
    previous: cancelled,
    current: cancelled,
  };
  assert.equal(
    canRegisterDockerOperation(otherStart, otherActive, [cancelledPeer], false),
    true,
  );
  assert.equal(
    canRegisterDockerOperation(
      otherStart,
      otherActive,
      [{ ...cancelledPeer, unresolved: true }],
      false,
    ),
    false,
  );
  assert.equal(
    canRegisterDockerOperation(
      otherStart,
      otherActive,
      [
        {
          ...cancelledPeer,
          currentHost: { ...formerHost, cleanup: "pending" },
        },
      ],
      false,
    ),
    false,
  );
  assert.equal(
    canRegisterDockerOperation(
      otherStart,
      otherActive,
      [
        {
          ...closedSplitPeer,
          previous: unconfirmedPeer,
          current: unconfirmedPeer,
        },
      ],
      false,
    ),
    false,
  );
  const unknownResourcePeer = {
    ...pastEffectsUnknown,
    resources: createResourceBookFixture(ownershipLabel, "unknown"),
  };
  assert.equal(
    canRegisterDockerOperation(
      otherStart,
      otherActive,
      [
        {
          ...closedSplitPeer,
          previous: unknownResourcePeer,
          current: unknownResourcePeer,
        },
      ],
      false,
    ),
    false,
  );
  assert.equal(
    canRegisterDockerOperation(
      otherStart,
      otherActive,
      [
        {
          previous: formerTerminal,
          current: formerTerminal,
          previousHost: formerHost,
          currentHost: formerHost,
          unresolved: false,
        },
      ],
      false,
    ),
    true,
  );
  assert.equal(
    canRegisterDockerOperation(
      next,
      host,
      [{ ...peer, unresolved: true }],
      false,
    ),
    false,
  );
  assert.equal(
    canRegisterDockerOperation(
      next,
      host,
      [{ ...peer, previous: operation }],
      false,
    ),
    false,
  );
  assert.equal(
    canRegisterDockerOperation(
      next,
      host,
      [
        {
          ...peer,
          previous: { ...settled, lease: "held" },
          current: { ...settled, lease: "held" },
        },
      ],
      false,
    ),
    false,
  );
  const scopeSha256 = "f".repeat(64);
  const requestId = createDockerRestartRequestId(
    binding,
    settled.identitySha256,
    settled.recoveryId,
    scopeSha256,
  );
  assert.ok(requestId);
  const observingRestart = inspectDockerOperationRecord(
    {
      ...settled,
      dockerRestart: {
        requestId,
        scopeSha256,
        request: "not_issued",
        cleanup: "not_required",
        result: null,
      },
    },
    binding,
    () => host,
  );
  assert.equal(observingRestart?.restartUnsettled, true);
});

/**
 * 技術要求前の終了とHome・Hostの回収を別条件として扱う。
 * @responsibility 元失敗を保ったまま資源終結を判定し、実解放やHost不存在を推定しない。
 * @trace PRL-UT-006
 * @precondition 現行形式の自己生成Docker操作を使う。実Process・保存は呼ばない。
 * @stimulus 未開始失敗、Lease保持／解放、開始・送信・Command観測の反証を与える。
 * @observation 資源判定、同版投影、Lifecycle候補と元失敗・回復参照。
 * @oracle 未発行の終了だけtrue、未知・観測済みEffectはfalse。結果や清掃済みは先書きしない。
 * @cleanup メモリ値のみ。
 * @boundary 値契約のUT。実Home解放・Host削除・保存成立は確認しない。
 */
test("未開始失敗は元失敗を保持して技術資源だけを終結できる", () => {
  const fixture = createResourceOperationFixture();
  const failure: NonNullable<ExecutionOperationRecord["primaryFailure"]> = {
    purpose: null,
    stage: "command_restriction",
    reason: "docker_process_controller_execution_restricted",
    exceptionCode: null,
    commandHandleObtained: false,
    responseObserved: false,
    receiptRecorded: false,
  };
  const startFailures = (
    [
      ["docker_process_controller_plan_invalid", "plan_validation"],
      ["docker_process_controller_recovery_unavailable", "home_lock"],
      [
        "docker_process_controller_home_lock_initialization_failed",
        "home_lock",
      ],
      [
        "docker_process_controller_home_lock_descriptor_close_unconfirmed",
        "home_lock",
      ],
    ] as const
  ).flatMap(([reason, stage]) => [
    { ...failure, reason, stage },
    { ...failure, reason, stage, commandObservation: null },
  ]);
  const cases = [
    null,
    failure,
    { ...failure, commandObservation: null },
    ...startFailures,
  ];
  for (const lease of ["held", "released"] as const) {
    for (const primaryFailure of cases) {
      const operation: ExecutionOperationRecord = {
        ...fixture.operation,
        phase: "settling",
        lease,
        execution: { ...fixture.operation.execution, ownerEffect: "disabled" },
        primaryFailure,
      };
      assert.equal(areTaskResourcesSettled(operation), true);
      if (primaryFailure && primaryFailure.stage !== "command_restriction") {
        const saved = operation;
        const decodeOperation = (value: unknown) =>
          inspectDockerOperationRecord(
            value,
            fixture.binding,
            () => fixture.host,
          );
        assert.ok(decodeOperation(saved));
        for (const execution of [
          { ...saved.execution, providerStart: "started" },
          { ...saved.execution, providerStart: "unknown" },
          { ...saved.execution, externalSend: "issued" },
          { ...saved.execution, externalSend: "unknown" },
          { ...saved.execution, sharedWrite: "possible" },
          { ...saved.execution, sharedWrite: "unknown" },
          { ...saved.execution, ownerEffect: "active" },
          { ...saved.execution, ownerEffect: "unknown" },
        ]) {
          assert.equal(decodeOperation({ ...saved, execution }), null);
          assert.ok(
            decodeOperation({ ...saved, execution, primaryFailure: null }),
          );
        }
        const issued = createResourceBookFixture(
          fixture.ownershipLabel,
          "unknown",
        );
        assert.equal(decodeOperation({ ...saved, resources: issued }), null);
        assert.ok(
          decodeOperation({
            ...saved,
            resources: issued,
            primaryFailure: null,
          }),
        );
        const outcome = {
          status: "blocked",
          reason: primaryFailure.reason,
          cleanupConfirmed: false,
        };
        assert.ok(decodeOperation({ ...saved, outcome }));
        assert.equal(
          decodeOperation({ ...saved, outcome, primaryFailure: null }),
          null,
        );
        for (const changed of [
          {
            status: "completed",
            reason: "provider_operation_completed",
            cleanupConfirmed: true,
          },
          {
            status: "cancelled",
            reason: "provider_operation_cancelled",
            cleanupConfirmed: false,
          },
          {
            status: "blocked",
            reason: "provider_network_unavailable",
            cleanupConfirmed: false,
          },
          {
            status: "blocked",
            reason:
              primaryFailure.reason === "docker_process_controller_plan_invalid"
                ? "docker_process_controller_recovery_unavailable"
                : "docker_process_controller_plan_invalid",
            cleanupConfirmed: false,
          },
        ])
          assert.equal(decodeOperation({ ...saved, outcome: changed }), null);
      }
      const denied: readonly ExecutionOperationRecord[] = [
        { ...operation, phase: "executing" },
        { ...operation, lease: "unknown" },
        {
          ...operation,
          execution: { ...operation.execution, ownerEffect: "active" },
        },
        {
          ...operation,
          execution: { ...operation.execution, ownerEffect: "unknown" },
        },
        {
          ...operation,
          execution: { ...operation.execution, providerStart: "started" },
        },
        {
          ...operation,
          execution: { ...operation.execution, providerStart: "unknown" },
        },
        {
          ...operation,
          execution: { ...operation.execution, externalSend: "issued" },
        },
        {
          ...operation,
          execution: { ...operation.execution, externalSend: "unknown" },
        },
        {
          ...operation,
          execution: { ...operation.execution, sharedWrite: "possible" },
        },
        {
          ...operation,
          execution: { ...operation.execution, sharedWrite: "unknown" },
        },
        {
          ...operation,
          primaryFailure: { ...failure, commandHandleObtained: true },
        },
        {
          ...operation,
          primaryFailure: { ...failure, responseObserved: true },
        },
        {
          ...operation,
          primaryFailure: {
            ...failure,
            responseObserved: true,
            receiptRecorded: true,
          },
        },
        {
          ...operation,
          primaryFailure: {
            ...failure,
            responseObserved: true,
            commandObservation: { exitCode: 0, stdoutBytes: 0, stderrBytes: 0 },
          },
        },
      ];
      for (const refused of denied)
        assert.equal(areTaskResourcesSettled(refused), false);
    }
  }
  assert.equal(areTaskResourcesSettled(fixture.operation), false);
});

const ID = "a".repeat(64);
const EVIDENCE = {
  recoveryId: "same-operation",
  previousPayloadSha256: "b".repeat(64),
};
const CLEANUP = {
  cleanupOrder: ["first", "second"],
  setupTimeoutMs: 1000,
  unreceiptedAbsence: "observe",
  verifyLabelAbsence: true,
} as const;

/**
 * 資源更新の次値検査を遷移検査へ一体化する。
 * @responsibility previousと次値を各一回検査し、不正候補を引き続き拒否する。
 * @trace ERB-UT-023
 * @precondition 実検査と製品の更新・遷移宣言を使う。
 * @stimulus Intent・回収観測、不正次値、不正previousを与える。
 * @observation 検査回数と更新／拒否結果。
 * @oracle 正常更新はpreviousと次値の二検査。不正形状はnullで保存しない。
 * @cleanup メモリ内だけ。Docker・Filesystem Effectなし。
 * @boundary 未信頼資源通知と保存値の更新。
 */
test("資源更新は次Bookの検査を遷移と一体で一回だけ行う", () => {
  const source = fs.readFileSync(
    new URL("../../src/recovery/transition.ts", import.meta.url),
    "utf8",
  );
  const validation = fs.readFileSync(
    new URL("../../src/recovery/validation.ts", import.meta.url),
    "utf8",
  );
  const body = [
    "applyResourceEvent",
    "applyResourceCleanup",
    "validateResourceBookTransition",
  ]
    .map((name) =>
      stripTypeScriptTypes(
        sourceDeclaration(
          name === "validateResourceBookTransition" ? validation : source,
          name,
        ),
      ),
    )
    .join("\n");
  let validations = 0;
  const update = compileFunction(
    `${body}\nreturn { applyResourceEvent, applyResourceCleanup };`,
    [
      "validateResourceBook",
      "encodeStateValue",
      "hasExecutionStateRecordKeys",
      "isSha256Hex",
      "createHash",
    ],
  )(
    (value: unknown) => {
      validations += 1;
      return validateResourceBook(value);
    },
    encodeStateValue,
    hasExecutionStateRecordKeys,
    isSha256Hex,
    createHash,
  ) as {
    applyResourceEvent: typeof applyResourceEvent;
    applyResourceCleanup: typeof applyResourceCleanup;
  };
  const event = {
    event: "submission",
    key: "first",
    snapshot: snapshot(),
    cleanup: CLEANUP,
  };
  const book = update.applyResourceEvent(null, event);
  assert.deepEqual(book, initial());
  assert.ok(book);
  assert.equal(validations, 2);
  validations = 0;
  const observed = [
    { key: "first", observation: "absent" },
    { key: "second", observation: "not_requested" },
  ];
  assert.deepEqual(
    update.applyResourceCleanup(book, snapshot(), observed, EVIDENCE),
    applyResourceCleanup(book, snapshot(), observed, EVIDENCE),
  );
  assert.equal(validations, 2);
  assert.equal(
    update.applyResourceEvent(null, { ...event, cleanup: {} }),
    null,
  );
  assert.equal(
    update.applyResourceEvent({} as OperationResources, event),
    null,
  );
  assert.equal(validateResourceBookTransition(null, { invalid: true }), false);
});

/** 未発行の技術終端と、Host・Lease・結果の確定を混同しない。 */
test("要求前の切断は資源終端だけを満たし、単独条件の欠測・不明を拒否する", () => {
  const fixture = createResourceOperationFixture();
  const original = fixture.operation;
  const stopped = {
    ...original,
    phase: "settling" as const,
    execution: { ...original.execution, ownerEffect: "disabled" as const },
  };
  assert.equal(areTaskResourcesSettled(stopped), true);
  assert.equal(fixture.host.cleanup, "not_requested");
  assert.equal(
    areTaskResourcesSettled({ ...stopped, lease: "released" }),
    true,
  );
  assert.equal(stopped.lease, "held");
  assert.equal(stopped.outcome, null);
  for (const [label, change] of [
    ["phase", { phase: "executing" }],
    ["lease", { lease: "unknown" }],
    ["resources_missing", { resources: undefined }],
    [
      "outcome",
      {
        outcome: { status: "blocked", reason: "test", cleanupConfirmed: false },
      },
    ],
    ["primaryFailure", { primaryFailure: { reason: "test" } }],
    ["restart", { dockerRestart: {} }],
    ...["ownerEffect", "providerStart", "externalSend", "sharedWrite"].map(
      (key) =>
        [
          key,
          { execution: { ...stopped.execution, [key]: "unknown" } },
        ] as const,
    ),
  ] as const) {
    const value = { ...stopped, ...change } as unknown as typeof stopped;
    assert.equal(areTaskResourcesSettled(value), false, String(label));
  }
});

/**
 * 初回Intent前のEM保存Snapshotだけを構成する。
 * @responsibility 固定Identityの非秘密ResourceSnapshotを構築する
 * @trace ERB-UT-023
 * @precondition 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 * @stimulus 固定Identityの非秘密ResourceSnapshotを構築する。
 * @observation 構築した候補、有限応答または検出した例外。
 * @oracle 呼出し元の対照試験へ固定入力・観測を渡し、実処理の成功を捏造しない。
 * @cleanup 実資源の所有は呼出し元Caseに残し、構築した合成値自体に解放処理はない。
 * @boundary 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 */
function snapshot(
  id: string | null = null,
  request: "not_issued" | "unknown" | "issued" = "not_issued",
): OperationResources["snapshot"] {
  return {
    resources: ["first", "second"].map((key, index) => ({
      key,
      identity: {
        kind: "container",
        name: `crdd-${key}`,
        ownershipLabel: "crdd.owner=fixture",
        dockerId: index === 0 ? id : null,
      },
      request: index === 0 ? request : "not_issued",
      configuration: {
        image: null,
        command: null,
        environmentNames: null,
        mounts: null,
        networks: null,
        internal: null,
      },
    })),
  };
}

/**
 * 必須通知の保存候補が成立した場合だけ次試験へ進む。
 * @responsibility 元Snapshotに結合した初期資源記録を構築する
 * @trace ERB-UT-023
 * @precondition 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 * @stimulus 元Snapshotに結合した初期資源記録を構築する。
 * @observation 構築した候補、有限応答または検出した例外。
 * @oracle 呼出し元の対照試験へ固定入力・観測を渡し、実処理の成功を捏造しない。
 * @cleanup 実資源の所有は呼出し元Caseに残し、構築した合成値自体に解放処理はない。
 * @boundary 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 */
function initial(): OperationResources {
  const book = applyResourceEvent(null, {
    event: "submission",
    key: "first",
    snapshot: snapshot(),
    cleanup: CLEANUP,
  });
  assert.ok(book);
  return book;
}

/**
 * 既存Host契約を満たす自己生成Operationを、製品codecで初期化する。
 * @responsibility 操作の識別情報を現行の契約で検証する。
 * @trace ERB-UT-023
 * @precondition 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 * @stimulus 正しい識別情報と、相関が異なる入力を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 同じ操作と保存先に対応する識別情報だけを受理する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 */

test("操作の識別情報は同じ操作と保存先に対応する場合だけ受理する", () => {
  const { identity, binding } = createResourceOperationFixture();
  assert.equal(identity.schema, "crdd-coordinator/operation-identity/v6");
  assert.equal(
    validateOperationIdentity(identity, identity.operationNonce, binding),
    true,
  );
  assert.equal(
    validateOperationIdentity(identity, "f".repeat(64), binding),
    false,
  );
  assert.equal(
    validateOperationIdentity(
      { ...identity, unexpected: true },
      identity.operationNonce,
      binding,
    ),
    false,
  );
});

/**
 * Receipt又は発見通知だけが実IDを確定しCleanupでは補完しない。
 * @responsibility Receipt又は発見通知だけが実IDを確定しCleanupでは補完しない
 * @trace ERB-UT-023
 * @precondition 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 * @stimulus Receipt又は発見通知だけが実IDを確定しCleanupでは補完しないの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle Receipt又は発見通知だけが実IDを確定しCleanupでは補完しないという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 */
test("Receipt又は発見通知だけが実IDを確定しCleanupでは補完しない", () => {
  const before = initial();
  const observed = [
    { key: "first", observation: "absent" },
    { key: "second", observation: "not_requested" },
  ];
  assert.equal(
    applyResourceCleanup(before, snapshot(ID, "issued"), observed, EVIDENCE),
    null,
  );
  for (const event of ["receipt", "identified"]) {
    const recorded = applyResourceEvent(before, {
      event,
      key: "first",
      snapshot: snapshot(ID, "issued"),
      cleanup: CLEANUP,
    });
    assert.ok(recorded);
    assert.equal(
      recorded.checkpoints[0]?.receiptSource,
      event === "receipt" ? "docker_create_result" : "docker_observation",
    );
    const closed = applyResourceCleanup(
      recorded,
      recorded.snapshot,
      observed,
      EVIDENCE,
    );
    assert.ok(closed);
    assert.equal(closed.checkpoints[0]?.observation, "absent");
    const evidence = closed.checkpoints[0]?.absenceEvidenceSha256;
    assert.ok(evidence);
    assert.match(evidence, /^[a-f0-9]{64}$/u);
    const repeated = applyResourceCleanup(closed, closed.snapshot, observed, {
      ...EVIDENCE,
      previousPayloadSha256: "c".repeat(64),
    });
    assert.deepEqual(
      repeated,
      closed,
      "同じ不存在の再導出で最初の証拠を変更しない",
    );
    assert.equal(
      applyResourceCleanup(
        recorded,
        snapshot("c".repeat(64), "issued"),
        observed,
        EVIDENCE,
      ),
      null,
    );
    assert.equal(
      applyResourceCleanup(recorded, snapshot(), observed, EVIDENCE),
      null,
    );
  }
});

/**
 * 未発行は元Snapshotが未発行の場合だけ記録でき、ID欠測から推測しない。
 * @responsibility 未発行は元Snapshotが未発行の場合だけ記録でき、ID欠測から推測しない
 * @trace ERB-UT-023
 * @precondition 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 * @stimulus 未発行は元Snapshotが未発行の場合だけ記録でき、ID欠測から推測しないの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 未発行は元Snapshotが未発行の場合だけ記録でき、ID欠測から推測しないという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 */
test("未発行は元Snapshotが未発行の場合だけ記録でき、ID欠測から推測しない", () => {
  const before = initial();
  assert.ok(
    applyResourceEvent(before, {
      event: "not_issued",
      key: "first",
    }),
  );
  const unknown = { ...before, snapshot: snapshot(null, "unknown") };
  assert.equal(validateResourceBook(unknown), true);
  assert.equal(
    applyResourceEvent(unknown, {
      event: "not_issued",
      key: "first",
    }),
    null,
  );
  assert.equal(
    applyResourceCleanup(
      before,
      snapshot(),
      [
        { key: "first", observation: "not_requested" },
        { key: "second", observation: "not_requested" },
      ],
      EVIDENCE,
    ),
    null,
  );
});

/**
 * 構成観測の更新は許可するが実ID・名前・所有Label・回収契約の差替えを拒否する。
 * @responsibility 構成観測の更新は許可するが実ID・名前・所有Label・回収契約の差替えを拒否する
 * @trace ERB-UT-023
 * @precondition 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 * @stimulus 構成観測の更新は許可するが実ID・名前・所有Label・回収契約の差替えを拒否するの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 構成観測の更新は許可するが実ID・名前・所有Label・回収契約の差替えを拒否するという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 */
test("構成観測の更新は許可するが実ID・名前・所有Label・回収契約の差替えを拒否する", () => {
  const before = initial();
  const next = structuredClone(before);
  const changed = {
    ...next,
    snapshot: {
      resources: next.snapshot.resources.map((r) => ({
        ...r,
        configuration: { ...r.configuration, image: "observed-image" },
      })),
    },
  };
  assert.equal(validateResourceBookTransition(before, changed), true);
  for (const field of ["name", "ownershipLabel"] as const) {
    const invalid = {
      ...before,
      snapshot: {
        resources: before.snapshot.resources.map((r) => ({
          ...r,
          identity: { ...r.identity, [field]: "different" },
        })),
      },
    };
    assert.equal(validateResourceBookTransition(before, invalid), false);
  }
  assert.equal(
    validateResourceBookTransition(before, {
      ...before,
      cleanup: { ...before.cleanup, setupTimeoutMs: 2000 },
    }),
    false,
  );
  assert.equal(validateResourceBookTransition(before, null), false);
});

/**
 * 欠測・重複key・未正規化Command・環境値を保存しない。
 * @responsibility 欠測・重複key・未正規化Command・環境値を保存しない
 * @trace ERB-UT-023
 * @precondition 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 * @stimulus 欠測・重複key・未正規化Command・環境値を保存しないの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 欠測・重複key・未正規化Command・環境値を保存しないという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 純粋な値更新のみ。Docker・外部AI・Filesystem操作を行わない。
 */
test("欠測・重複key・未正規化Command・環境値を保存しない", () => {
  const book = initial();
  assert.equal(
    validateResourceBook({
      ...book,
      checkpoints: [book.checkpoints[0], book.checkpoints[0]],
    }),
    false,
  );
  assert.equal(
    validateResourceBook({
      ...book,
      cleanup: { ...book.cleanup, cleanupOrder: ["first", "first"] },
    }),
    false,
  );
  for (const configuration of [
    { command: ["raw-value"] },
    { environmentNames: ["TOKEN=value"] },
  ]) {
    const invalid = {
      ...book,
      snapshot: {
        resources: book.snapshot.resources.map((r) => ({
          ...r,
          configuration: { ...r.configuration, ...configuration },
        })),
      },
    };
    assert.equal(validateResourceBook(invalid), false);
  }
  assert.equal(
    applyResourceCleanup(
      book,
      book.snapshot,
      [
        { key: "first", observation: "unknown" },
        { key: "first", observation: "unknown" },
      ],
      EVIDENCE,
    ),
    null,
  );
});

/**
 * 同じBook受付で、元値指定時だけ遷移も検査する。
 * @responsibility 独立した公開比較入口なしで既知Identityの差替えを拒否する。
 * @trace ERB-UT-023
 * @precondition 正規の資源Bookを使用する。
 * @stimulus 元値省略・正規元値・欠測・不正比較Object・Getterを渡す。
 * @observation 受付結果とGetter実行数。
 * @oracle 形だけの受付と遷移受付を区別し、不正元値から成功を生成しない。
 * @cleanup N/A: メモリ値のみ。
 * @boundary 資源記録の純粋な受付。
 */
test("Book受付は元値指定で同じ遷移正本を使い比較入力の欠測を拒否する", () => {
  const before = initial();
  assert.ok(before.snapshot.resources[0]);
  const changed = {
    ...before,
    snapshot: {
      resources: before.snapshot.resources.map((resource, index) =>
        index === 0
          ? {
              ...resource,
              identity: { ...resource.identity, name: "different" },
            }
          : resource,
      ),
    },
  };
  assert.equal(validateResourceBook(changed), true);
  assert.equal(validateResourceBook(changed, { before }), false);
  assert.equal(validateResourceBook(before, { before }), true);
  assert.equal(validateResourceBook(null, { before }), false);
  assert.equal(validateResourceBook(null, { before: null }), true);
  assert.equal(validateResourceBook(before, { before: undefined }), false);
  assert.equal(validateResourceBook(before, {} as { before: unknown }), false);
  let reads = 0;
  const getter = Object.defineProperty({}, "before", {
    enumerable: true,
    get() {
      reads++;
      return before;
    },
  });
  assert.equal(
    validateResourceBook(before, getter as { before: unknown }),
    false,
  );
  assert.equal(reads, 0);
});
