/**
 * Provider準備の入力捕捉と計画契約を検査する。
 * @packageDocumentation
 * @responsibility 完全選定・用途・技術投影と不正入力を反証する。
 * @trace PRL-UT-014
 * @trace ERB-UT-023
 * @level UT
 * @scope Process内の値捕捉と有限準備依存のみ。
 * @boundary Coordinatorの準備OwnerとExecutorへの入力捕捉。
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import type {
  createExecutor,
  Executor,
  ExecutorRequest,
  RecordProjection,
} from "@qual-lab/crdd-executor";
import {
  capturePreparationInput,
  createPreparationFailure,
} from "../../../src/lifecycle/selection.ts";
import type {
  PreparationFailure,
  PreparationResult,
  PreparedAttemptPlan,
} from "../../../src/lifecycle/types.ts";
import { executionSelection } from "../../fixtures/ai-selection.ts";

/**
 * 公開createExecutorのAttempt overloadが受ける構成。
 * @responsibility Executorの公開関数型から、Attempt用の構成型だけを取り出す。
 * @trace ERB-UT-023
 * @shape paths・settingsを持つ実行構成。
 * @invariant 下位の内部型を直接参照しない。
 * @boundary Executorの公開入口の型。
 */
type DockerIsolationRuntimeOptions = typeof createExecutor extends {
  (
    request: ExecutorRequest<"attempt">,
    options: infer Options,
    random?: Readonly<{ randomBytes: (size: number) => Buffer }>,
  ): Executor<"attempt"> | null;
  (...args: never[]): unknown;
  (...args: never[]): unknown;
}
  ? Options
  : never;

/**
 * 準備計画の共有項目を固定する合成値。
 * @responsibility 実Path・Image・認証情報を使用しない共有項目だけを試験へ渡す。
 * @trace ERB-UT-023
 * @boundary 値だけの合成。実Command成立は主張しない。
 */
const SHARED_PLAN_RECORD = Object.freeze({
  provider: "claude" as const,
  operationId: "OP-123456",
  executionSelection: Object.freeze({
    provider: "claude" as const,
    modelIdentifier: "opus",
    identifierKind: "alias" as const,
    reasoningEffort: "low" as const,
    purpose: "task" as const,
  }),
  providerHomeSourcePath: "C:/synthetic-not-accessed/home",
  providerHomeIdentityHash: "a".repeat(64),
  stableLogicalHomeBindingHash: "d".repeat(64),
  authContainerName: "crdd-auth-0101010101010101",
  providerContainerName: "crdd-claude-0101010101010101",
  proxyContainerName: "crdd-proxy-0101010101010101",
  internalNetworkName: "crdd-internal-0101010101010101",
  egressNetworkName: "crdd-egress-0101010101010101",
  ownershipLabel: "crdd.executor.runtime=0101010101010101",
  providerImageDigest: `sha256:${"1".repeat(64)}`,
  proxyImageDigest: `sha256:${"2".repeat(64)}`,
  subscriptionOffering: "claude_max" as const,
  operationMode: "isolated_task" as const,
  taskRole: "executor" as const,
  workspaceSourcePath: null,
  workspaceMountMode: "read_write" as const,
  additionalHosts: null,
});

/**
 * 構成と準備結果の明示型が元の値契約を保持することを確認する。
 * @responsibility 必須callbackと拒否結果のnull／falseを型・実値の両方で固定する。
 * @trace PRL-UT-014
 * @precondition 合成値だけを扱い、実Hostや外部Effectを呼ばない。
 * @stimulus 必須／任意の構成と、両Providerの無効入力を渡す。
 * @observation 型負例の拒否、全拒否field、取消結果、一回消費不成立。
 * @oracle 型検査をcastで回避せず、拒否でEffectを発行しない。
 * @cleanup N/A: Process内の空Ownerだけ。
 */
/**
 * 共通計画の再利用で準備時の必須項目とProvider相関を緩めない。
 * @responsibility 計画の段階差を型正負例とexact key集合で固定する。
 * @trace ERB-UT-023
 * @precondition 型検査用の合成値だけを扱い、実行へ渡さない。
 * @stimulus 両Provider正例、欠測、購読種別不一致、任意purposeを構築する。
 * @observation 型負例の拒否と、準備計画の全key一致。
 * @oracle 実行計画へ渡せても準備時の追加保証は失わない。
 * @cleanup N/A: 値の構築のみ。
 * @boundary ERB-UT-023=N/A: 型・合成値・有限依存の検査。実AI・Docker・保存なし。
 */
test("準備計画は共有項目を再利用しProvider相関と段階差を維持する", () => {
  const record = SHARED_PLAN_RECORD;
  const codex: PreparedAttemptPlan<"codex"> = {
    ...record,
    temporarySourcePath: "synthetic",
    workspaceSourcePath: "synthetic",
    executor: {} as never,
    consumer: "coordinator",
    executionSelection: executionSelection(),
    taskAttempt: 0,
    taskPacketRef: null,
    taskPacketHash: null,
    provider: "codex",
    subscriptionOffering: "chatgpt_subscription_oauth",
    recoveryCorrelationId: null,
    workspaceProtection: { gitKind: "directory" },
  };
  const claude: PreparedAttemptPlan<"claude"> = {
    ...codex,
    provider: "claude",
    subscriptionOffering: "claude_max",
    taskWorkload: null,
  };
  const execution: RecordProjection<"attempt"> = codex;
  const legacyMode: PreparedAttemptPlan<"codex"> = {
    ...codex,
    // @ts-expect-error 準備済みTask計画に下位の読み取りモードを混ぜない。
    operationMode: "workbench_advice",
  };
  const mismatch: PreparedAttemptPlan<"codex"> = {
    ...codex,
    // @ts-expect-error Codexの購読種別を他Providerへ替えない。
    subscriptionOffering: "claude_max",
  };
  const extraWorkload: PreparedAttemptPlan<"codex"> = {
    ...codex,
    // @ts-expect-error Codexの新規計画へClaude専用項目を加えない。
    taskWorkload: null,
  };
  const invalidCommand: PreparedAttemptPlan<"codex"> = {
    ...codex,
    // @ts-expect-error 準備計画のpurposeを任意文字列へ広げない。
    commands: [{ purpose: "arbitrary", argv: [] }],
  };
  const { taskWorkload: ignoredWorkload, ...withoutWorkload } = claude;
  // @ts-expect-error Claudeの準備計画は仕事量を必須にする。
  const missingWorkload: PreparedAttemptPlan<"claude"> = withoutWorkload;
  const { recoveryCorrelationId: ignored0, ...without0 } = codex;
  // @ts-expect-error 準備時にrecoveryCorrelationIdを省略しない。
  const missing0: PreparedAttemptPlan<"codex"> = without0;
  void [ignored0, missing0];
  const expectedKeys: Record<keyof PreparedAttemptPlan<"codex">, true> = {
    provider: true,
    operationId: true,
    recoveryCorrelationId: true,
    consumer: true,
    executionSelection: true,
    taskAttempt: true,
    providerHomeSourcePath: true,
    providerHomeIdentityHash: true,
    stableLogicalHomeBindingHash: true,
    authContainerName: true,
    providerContainerName: true,
    proxyContainerName: true,
    internalNetworkName: true,
    egressNetworkName: true,
    ownershipLabel: true,
    providerImageDigest: true,
    proxyImageDigest: true,
    additionalHosts: true,
    subscriptionOffering: true,
    operationMode: true,
    taskRole: true,
    taskPacketRef: true,
    taskPacketHash: true,
    executor: true,
    temporarySourcePath: true,
    workspaceSourcePath: true,
    workspaceProtection: true,
    reviewerMasks: true,
    reviewerFileMaskSourcePath: true,
    workspaceSubmodules: true,
    workspaceMountMode: true,
  };
  // このExecutor計画には、レビュー用の遮蔽もサブモジュールもない。
  const executorKeys = Reflect.ownKeys(expectedKeys).filter(
    (key) =>
      key !== "reviewerMasks" &&
      key !== "reviewerFileMaskSourcePath" &&
      key !== "workspaceSubmodules",
  );
  assert.deepEqual(Reflect.ownKeys(codex).sort(), [...executorKeys].sort());
  assert.deepEqual(
    Reflect.ownKeys(claude).sort(),
    [...executorKeys, "taskWorkload"].sort(),
  );
  void [
    execution,
    legacyMode,
    mismatch,
    extraWorkload,
    invalidCommand,
    ignoredWorkload,
    missingWorkload,
  ];
});
/**
 * 準備構成の必須接続と開始拒否値を明示型・実値で固定する。
 * @responsibility 準備構成の必須接続と開始拒否値を明示型・実値で固定する。
 * @trace ERB-UT-023
 * @precondition 模擬Storeと両Providerの無効入力だけを使う。
 * @stimulus 構成の型負例と準備失敗・取消を与える。
 * @observation expect-error、拒否fieldと一回消費結果。
 * @oracle 必須項目を緩めず拒否時の外部Effectを零に保つ。
 * @cleanup N/A: 合成値とProcess内Storeのみ。
 * @boundary ERB-UT-023=N/A: 型・合成値・有限依存の検査。実AI・Docker・保存なし。
 */
test("明示した構成・準備型は既存必須項目と拒否値を保持する", () => {
  const paths: Pick<DockerIsolationRuntimeOptions, "paths"> = {
    paths: { tmp: "synthetic" },
  };
  // @ts-expect-error 所在借用は必須。
  const missing: Pick<DockerIsolationRuntimeOptions, "paths"> = {};
  const failure: PreparationFailure = createPreparationFailure("synthetic");
  const prepared: PreparationResult<"codex"> = failure;
  // @ts-expect-error 拒否時に操作参照を発行しない。
  const invalid: PreparationFailure = { ...failure, operationId: "synthetic" };
  assert.equal(failure.status, "blocked");
  assert.equal(failure.reason, "synthetic");
  const nullKeys = ["plan", "operationId"] as const;
  const falseKeys = [
    "dockerEffectIssued",
    "filesystemEffectIssued",
    "networkEffectIssued",
    "processEffectIssued",
    "providerRequestIssued",
    "operationCapabilityIssued",
    "hostPathReported",
    "proxyCredentialReported",
  ] as const;
  for (const key of nullKeys) assert.equal(failure[key], null, key);
  for (const key of falseKeys) assert.equal(failure[key], false, key);
  assert.deepEqual(
    Reflect.ownKeys(failure).sort(),
    ["status", "reason", ...nullKeys, ...falseKeys].sort(),
  );
  assert.equal(capturePreparationInput({}), null);
  void [paths, missing, prepared, invalid];
});

/**
 * 実際の準備関数のHost照合と乱数取得だけを、呼出しを記録する拒否へ接続する。
 * @trace ERB-UT-023
 * @effect 代役の記録だけ。実Host・資源・乱数は使わない。
 */
async function observePreparationBoundaries(t: test.TestContext) {
  const host = await import("../../../src/lifecycle/host.ts");
  const calls: Array<readonly [string, ...unknown[]]> = [];
  const hostMock = t.mock.module(
    import.meta.resolve("../../../src/lifecycle/host.ts"),
    {
      namedExports: {
        ...host,
        verifyOwnedOperationManagementMountBinding: (
          management: unknown,
          mount: unknown,
        ) => {
          calls.push(["host", management, mount]);
          throw Error("fixture_unavailable");
        },
      },
    },
  );
  const cryptoMock = t.mock.module("node:crypto", {
    namedExports: {
      ...crypto,
      randomBytes: (size: number) => {
        calls.push(["entropy", size]);
        throw Error("unexpected_plan_entropy");
      },
    },
  });
  try {
    const selection: typeof import("../../../src/lifecycle/selection.ts") =
      await import(
        new URL(
          `../../../src/lifecycle/selection.ts?preparation-observer=${encodeURIComponent(t.name)}`,
          import.meta.url,
        ).href
      );
    return { prepare: selection.prepareProviderAttempt, calls };
  } finally {
    cryptoMock.restore();
    hostMock.restore();
  }
}

/**
 * 回復参照の準備判定をOperation観測より前に行う。
 * @trace ERB-UT-023
 * @precondition 合成のTask要求と観測に失敗するHost代役。
 * @stimulus 不正参照と、参照を持たない既存の二表現を渡す。
 * @observation Operation照合回数、拒否理由と外部要求の有無。
 * @oracle 不正参照は照合前に止まり、参照なしでは元の照合失敗を返す。
 * @cleanup N/A: メモリ内のみ。
 * @boundary Provider準備とHost照合の順序。
 */
test("準備は不正な回復参照をHost照合前に拒否し参照なしの扱いを維持する", async (t) => {
  const { prepare, calls } = await observePreparationBoundaries(t);
  const input = {
    purpose: "task" as const,
    managementCapability: {},
    mountCapability: {},
    providerHome: {
      provider: "codex" as const,
      providerHomeSourcePath: "fixture",
      providerHomeIdentityHash: "a".repeat(64),
      stableLogicalHomeBindingHash: "b".repeat(64),
    },
    packetCapability: {},
    packetRef: "TASKPKT-00112233445566778899AABBCCDDEEFF",
    taskAttempt: 0 as const,
    consumer: "coordinator" as const,
  };
  for (const [recoveryCorrelationId, reason, count] of [
    [
      "invalid/reference",
      "codex_docker_runtime_recovery_correlation_invalid",
      0,
    ],
    [null, "codex_docker_runtime_task_preparation_failed_closed", 1],
    [undefined, "codex_docker_runtime_task_preparation_failed_closed", 2],
  ] as const) {
    const captured = capturePreparationInput({
      ...input,
      recoveryCorrelationId,
    });
    assert.ok(captured);
    const prepared = prepare("codex", captured);
    assert.equal(prepared.reason, reason);
    assert.equal(prepared.providerRequestIssued, false);
    assert.equal(prepared.plan, null);
    assert.deepEqual(
      calls,
      Array.from({ length: count }, () => [
        "host",
        input.managementCapability,
        input.mountCapability,
      ]),
    );
  }
});

/**
 * 参照欠測時にTaskを別用途へ置き換えない。
 * @trace ERB-UT-023
 * @precondition 両Providerの合成選定と呼出し回数を記録する代役を使う。
 * @stimulus Task参照欠測、明示Probeを渡す。
 * @observation 準備・入力捕捉の拒否、Host観測・計画用乱数の取得回数。
 * @oracle 欠測と旧Probeのいずれでもすべて0回。
 * @cleanup N/A: メモリのみ。
 */
test("Taskの指示欠測はProbeに変換せず準備前に拒否する", async (t) => {
  const { prepare, calls } = await observePreparationBoundaries(t);
  for (const provider of ["codex", "claude"] as const) {
    const common = {
      managementCapability: {},
      mountCapability: {},
      providerHome: {
        provider,
        providerHomeSourcePath: "synthetic",
        providerHomeIdentityHash: "a".repeat(64),
        stableLogicalHomeBindingHash: "b".repeat(64),
      },
      taskAttempt: 0 as const,
      consumer: "coordinator",
      recoveryCorrelationId: null,
    };
    for (const missing of [null, undefined]) {
      const captured = capturePreparationInput({
        ...common,
        purpose: "task",
        packetRef: "TASKPKT-00112233445566778899AABBCCDDEEFF",
        packetCapability: missing,
      });
      assert.ok(captured);
      const task = prepare(provider, captured);
      assert.equal(task.status, "blocked");
      assert.equal(
        task.reason,
        `${provider}_docker_runtime_task_packet_invalid`,
      );
      assert.equal(task.dockerEffectIssued, false);
      assert.equal(task.providerRequestIssued, false);
    }
    assert.deepEqual(calls, []);
    const taskInput = {
      ...common,
      purpose: "task",
      packetCapability: {},
      packetRef: "TASKPKT-00112233445566778899AABBCCDDEEFF",
    };
    assert.ok(capturePreparationInput(taskInput));
    const probe = capturePreparationInput({ ...taskInput, purpose: "probe" });
    assert.equal(probe, null);
    assert.deepEqual(calls, []);
  }
});

/**
 * 用途限定の準備入力の捕捉を動的値から分離する。
 * @responsibility Domain非依存化で拒否条件を欠落させない。選定値の捕捉はExecutorの
 * executor/tests/unit/attempt/validation.contract.test.ts「用途限定入力は動的値・完全選定・欠測を拒否し技術五項目だけを固定する」が同じ反例で保証する。
 * @trace ERB-UT-023
 * @precondition 合成値のみ。
 * @stimulus 各field欠測・余剰・prototype・getter・Proxy・疎配列を渡す。
 * @observation null又は独立した凍結値、getter／trap零。
 * @oracle 保存元情報を受けず、実行Propertyを評価しない。
 * @cleanup N/A: 外部資源なし。
 * @boundary 上位Hostと準備・開始の局所値。
 */
test("用途限定の準備入力は動的値・欠測・余剰を拒否する", () => {
  let calls = 0;
  const input = {
    purpose: "task",
    managementCapability: {},
    mountCapability: {},
    providerHome: {
      provider: "codex",
      providerHomeSourcePath: "C:\\provider-home",
      providerHomeIdentityHash: "a".repeat(64),
      stableLogicalHomeBindingHash: "b".repeat(64),
    },
    packetCapability: {},
    packetRef: "TASKPKT-00112233445566778899AABBCCDDEEFF",
    taskAttempt: 0,
    recoveryCorrelationId: null,
    consumer: "coordinator",
  };
  assert.ok(capturePreparationInput(input));
  for (const key of Object.keys(input)) {
    const missing: Record<string, unknown> = { ...input };
    delete missing[key];
    assert.equal(capturePreparationInput(missing), null);
    const dynamic = Object.defineProperty({ ...input }, key, {
      get() {
        calls++;
        return "injected";
      },
      enumerable: true,
    });
    assert.equal(capturePreparationInput(dynamic), null);
    const hidden = Object.defineProperty({ ...input }, key, {
      value: "injected",
      enumerable: false,
    });
    assert.equal(capturePreparationInput(hidden), null);
  }
  for (const bad of [
    { ...input, extra: true },
    { ...input, [Symbol("x")]: true },
    Object.assign(Object.create({ inherited: true }), input),
    new Proxy(input, {
      ownKeys() {
        calls++;
        throw Error("must_not_read");
      },
    }),
  ])
    assert.equal(capturePreparationInput(bad), null);
  // 助言の許可参照の受理・拒否・元配列からの分離は、AI Adapterの
  // ai-adapter/tests/unit/provider/advice-result.contract.test.ts
  // 「助言の許可参照は一つの内容規則で検査され元配列から分離される」が同じ反例で保証する。
  assert.equal(calls, 0);
});
