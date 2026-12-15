/**
 * Executor通知とEM資源記録の接続を上位Ownerで検証する。
 * @packageDocumentation
 * @responsibility Intent・Receipt・最終観測の搬送と同じBookへの適用を確認する。
 * @trace ERB-UT-023
 * @level UT
 * @scope Executor公開入口とDocker Isolation公開入口の有限代役、純粋なEM値更新のみ。
 * @boundary 耐久保存・実AI・Docker・Filesystemの成立は主張しない。
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  applyResourceCleanup,
  applyResourceEvent,
  type OperationResources,
} from "@qual-lab/crdd-execution-model";
import type { Executor, ExecutorRequest } from "@qual-lab/crdd-executor";
import { installIsolationDouble } from "../../support/isolation-double.ts";

type ExecutorStart = Parameters<Executor<"attempt">["start"]>[0];

// Docker Isolationの公開入口を、ExecutorとCoordinatorのfixtureを読み込む前に有限代役へ差し替える。
const isolation = await installIsolationDouble();
const { createExecutor } = await import("@qual-lab/crdd-executor");
const { executionSelection } = await import("../../fixtures/ai-selection.ts");

/**
 * 元DI通知をDomainの同じ記録へ順次適用する。
 * @responsibility 発行前Intent・Receipt・最終観測の順序を結合して確認する。
 * @trace ERB-UT-023
 * @boundary Executor公開入口と純粋Domain。Docker Isolationは公開入口の有限代役で、物理耐久性・Docker実体の主張ではない。
 * @precondition 助言用の要求をExecutor公開createExecutorで構築する。実Process・Docker・AIは使用しない。
 * @stimulus 公開startへ資源通知のハンドラーを渡し、代役が認証確認・Providerの成功出力と作成手順の発行済み通知を返す。
 * @observation 作成前Intent・作成Receipt・終了観測を適用した同じBookと、代役の作成手順。
 * @oracle 各通知後にBookが成立し、全checkpointが作成結果由来の不存在で閉じ、作成手順と同数のcheckpointを持つ。
 * @cleanup 完了を待つ。有限代役だけを使い実資源を取得しない。
 */
test("通常Attemptの必須通知は同じBookへIntent・Receipt・最終観測を接続できる", async () => {
  const selected = executionSelection("advice", {
    provider: "claude",
    model: "opus",
    effort: "low",
  });
  const request = Object.freeze({
    kind: "attempt",
    purpose: "advice",
    input: "Give advice from the supplied projection.",
    additionalHosts: [],
    allowedReferences: ["PROJECT_CONTEXT.md"],
    selection: {
      provider: "claude",
      modelIdentifier: selected.modelIdentifier,
      identifierKind: selected.identifierKind,
      reasoningEffort: selected.reasoningEffort,
      purpose: "advice",
    },
    target: {
      operationId: "OP-123456",
      provider: "claude",
      providerHomeSourcePath: "C:\\provider-homes\\claude",
      providerHomeIdentityHash: "d".repeat(64),
      stableLogicalHomeBindingHash: "1".repeat(64),
      workspaceSourcePath: "C:\\operation\\workspace",
      temporarySourcePath: "C:\\operation\\tmp",
    },
  }) as ExecutorRequest<"attempt">;
  let randomValue = 0;
  const executor = createExecutor(
    request,
    {
      settings: {
        windowsDirectory: "C:\\Windows",
        userHomeDirectory: "C:\\Users\\test",
      },
      paths: {
        tmp: "C:\\operation\\tmp",
      },
    },
    { randomBytes: (size) => Buffer.alloc(size, ++randomValue) },
  );
  assert.ok(executor);
  isolation.output = (step) => ({
    status: 0,
    stdout:
      step.key === "start_subscription_auth_probe_attached"
        ? JSON.stringify({
            loggedIn: true,
            authMethod: "claude.ai",
            apiProvider: "firstParty",
            forcedLoginMethod: "claudeai",
            subscriptionType: "max",
          })
        : JSON.stringify({
            type: "result",
            subtype: "success",
            is_error: false,
            num_turns: 1,
            total_cost_usd: 0,
            structured_output: { status: true },
          }),
    stderr: "",
  });
  let book: OperationResources | null = null;
  let closed = false;
  const callbacks: ExecutorStart["callbacks"] = {
    onCommandSubmitting: (purpose, resources) => {
      if (!purpose.startsWith("create_")) return;
      book = applyResourceEvent(
        book,
        JSON.parse(
          JSON.stringify({ ...resources, event: "submission", key: purpose }),
        ),
      );
      assert.ok(book, "後続Effect前に同じ資源のIntentが成立する");
    },
    onResourceCreated: (purpose, _id, resources) => {
      book = applyResourceEvent(
        book,
        JSON.parse(
          JSON.stringify({ ...resources, event: "receipt", key: purpose }),
        ),
      );
      assert.ok(book, "元SnapshotのReceiptだけを同じ記録に結合する");
    },
    onResourcesClosed: (observation) => {
      assert.ok(book);
      book = applyResourceCleanup(
        book,
        JSON.parse(JSON.stringify(observation.resourceSnapshot)),
        JSON.parse(JSON.stringify(observation.resources)),
        { recoveryId: "exact-recovery", previousPayloadSha256: "a".repeat(64) },
      );
      assert.ok(book);
      assert.ok(
        book.checkpoints.every(
          (c) =>
            c.receiptSource === "docker_create_result" &&
            c.observation === "absent",
        ),
      );
      closed = true;
    },
  };
  const started = executor.start({
    managementCapability: Object.freeze({}),
    reference: {
      recoveryId: "docker-task.11111111-2222-4333-8444-555555555555",
      homeBinding: request.target.stableLogicalHomeBindingHash,
      recoveryCapability: Object.freeze({}),
    },
    acquireHomeLease: () =>
      Object.freeze({
        status: "acquired" as const,
        lock: Object.freeze({
          reference: Object.freeze({}),
          assertLive: () => true,
          release: () => true,
        }),
      }) as ReturnType<NonNullable<ExecutorStart["acquireHomeLease"]>>,
    callbacks,
  });
  assert.equal(started.status, "started");
  assert.ok(started.completion);
  await started.completion;
  assert.equal(closed, true);
  const created = isolation.requests
    .at(-1)
    ?.steps.filter((step) => step.action === "create");
  assert.ok(created && created.length > 0);
  const closedBook = book as OperationResources | null;
  assert.ok(closedBook);
  assert.equal(closedBook.checkpoints.length, created.length);
});
