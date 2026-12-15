/**
 * Taskの準備入力の捕捉と、Codexの準備段階での拒否を検証する。
 *
 * @packageDocumentation
 * @responsibility 不正な用途・能力・利用側を、計画と実行要求の発行前に拒否することを確かめる。
 * @trace PRL-UT-014
 * @level UT
 * @scope 準備入力の捕捉、未発行の参照、退役した利用側。
 * @boundary 準備段階の入力と拒否結果。外部実行は発行しない。
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  capturePreparationInput,
  createPreparationFailure,
  prepareProviderAttempt,
} from "../../../src/lifecycle/selection.ts";
import { executionSelection } from "../../fixtures/ai-selection.ts";

/**
 * 用途別の準備入力を一回捕捉する境界とCapabilityの搬送を確認する。
 * @trace PRL-UT-014
 * @precondition 各用途に同じメモリ内の準備情報を使う。
 * @stimulus 正規のTask、退役したprobe、未知用途・不足・余剰・getter・Proxyを与える。
 * @observation 捕捉結果、元参照、入力を介したコード実行の有無。
 * @oracle 正規用途だけを受付し、元Capabilityを再生成せず、無効入力のtrapを呼ばない。
 * @cleanup N/A: メモリのみ。実AI・Dockerを使わない。
 */
test("準備入力は用途ごとの正確な形だけを捕捉しCapabilityを作り直さない", () => {
  const managementCapability = Object.freeze({});
  const mountCapability = Object.freeze({});
  const packetCapability = Object.freeze({});
  const selection = executionSelection("executor");
  const providerHome = {
    provider: selection.provider,
    providerHomeSourcePath: "synthetic",
    providerHomeIdentityHash: "a".repeat(64),
    stableLogicalHomeBindingHash: "b".repeat(64),
  };
  const probe = {
    purpose: "probe",
    managementCapability,
    mountCapability,
    providerHome,
    executionSelection: selection,
    taskAttempt: 0,
    recoveryCorrelationId: null,
    consumer: "coordinator",
  };
  const { executionSelection: _selection, ...common } = probe;
  const task = {
    ...common,
    purpose: "task",
    packetCapability,
    packetRef: "TASKPKT-00112233445566778899AABBCCDDEEFF",
  };
  const result = capturePreparationInput(task);
  assert.ok(result);
  assert.equal(result.purpose, "task");
  assert.ok(Object.isFrozen(result));
  assert.ok(Object.isFrozen(result.providerHome));
  assert.notStrictEqual(result.providerHome, providerHome);
  assert.deepEqual({ ...result.providerHome }, providerHome);
  assert.strictEqual(result.managementCapability, managementCapability);
  assert.strictEqual(result.mountCapability, mountCapability);
  assert.strictEqual(result.packetCapability, packetCapability);
  let trapCalls = 0;
  const unexpected = () => {
    trapCalls++;
    throw Error("gated input executed code");
  };
  for (const input of [
    probe,
    { ...task, purpose: "other" },
    { ...probe, purpose: "task" },
    { ...probe, executionSelection: { ...selection, role: "unknown" } },
    { ...task, executionSelection: { ...selection, purpose: "advice" } },
    { ...task, packetRef: "different-packet-ref" },
    { ...task, unexpected: true },
    {
      ...task,
      get purpose() {
        return unexpected();
      },
    },
    { ...task, [Symbol()]: true },
    Object.assign(Object.create({ purpose: "task" }), {
      ...task,
      purpose: undefined,
    }),
    new Proxy(task, {
      getOwnPropertyDescriptor: unexpected,
      ownKeys: unexpected,
    }),
    {
      ...task,
      providerHome: {
        ...providerHome,
        get provider() {
          return unexpected();
        },
      },
    },
  ]) {
    assert.equal(capturePreparationInput(input), null);
  }
  assert.equal(trapCalls, 0);
});

/** 発行前の準備失敗は計画・操作参照・外部作用を返さない。 @trace PRL-UT-014 */
test("準備拒否は計画・操作参照を持たず発行前の固定結果を返す", () => {
  const result = createPreparationFailure("fixed_preparation_failure");
  assert.equal(Object.isFrozen(result), true);
  assert.deepEqual(result, {
    status: "blocked",
    reason: "fixed_preparation_failure",
    plan: null,
    operationId: null,
    dockerEffectIssued: false,
    filesystemEffectIssued: false,
    networkEffectIssued: false,
    processEffectIssued: false,
    providerRequestIssued: false,
    operationCapabilityIssued: false,
    hostPathReported: false,
    proxyCredentialReported: false,
  });
});

/**
 * 現行のTask準備が、発行元のない参照と退役した利用側を受け入れないことを確認する。
 * @trace PRL-UT-014
 * @precondition 発行済みの操作、マウント、制御参照を持たない。
 * @stimulus Workspace試行と同じ準備関数へ未発行の参照と現行・退役の利用側を渡す。
 * @observation 拒否理由、計画、操作参照および発行の有無。
 * @oracle 計画・操作参照の生成前に拒否し、処置を発行しない。
 * @cleanup N/A: 計画も資源も作られない。
 * @boundary CoordinatorのTask準備。
 */
test("Task準備は未発行の操作参照と退役したWorkbench利用側を区別して拒否する", () => {
  const input = {
    purpose: "task",
    packetCapability: {},
    managementCapability: {},
    mountCapability: {},
    providerHome: {
      provider: "codex",
      providerHomeSourcePath: "C:\\home",
      providerHomeIdentityHash: "a".repeat(64),
      stableLogicalHomeBindingHash: "b".repeat(64),
    },
    packetRef: "TASKPKT-00112233445566778899AABBCCDDEEFF",
    taskAttempt: 0,
    recoveryCorrelationId: null,
    consumer: "coordinator",
  } as const;
  const prepared = prepareProviderAttempt("codex", input);
  assert.equal(prepared.status, "blocked");
  assert.equal(
    prepared.reason,
    "codex_docker_runtime_task_preparation_failed_closed",
  );
  assert.equal(prepared.plan, null);
  assert.equal(prepared.operationId, null);
  assert.equal(prepared.dockerEffectIssued, false);
  assert.equal(prepared.processEffectIssued, false);
  assert.equal(prepared.providerRequestIssued, false);
  assert.deepEqual(
    prepareProviderAttempt("codex", { ...input, consumer: "workbench" }),
    createPreparationFailure("codex_docker_runtime_consumer_invalid"),
  );
});
