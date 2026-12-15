/**
 * 合成Workspaceの完了済み試行を公開読取りと終了証跡で照合する。
 * @trace ARCH-000015
 * @boundary 自己所有の試験リポジトリだけ。物理資源の観測・回収・削除は行わない。
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readCoordinatorConfig } from "@qual-lab/crdd-configuration-model";
import type { AiHistoryAttempt } from "@qual-lab/crdd-coordinator";
import {
  listAuthorizedWorkDecisions,
  readAuthorizedWorkDecision,
  readAuthorizedWorkDefinition,
  readWorkAttemptDetail,
  readWorkAttemptState,
  readWorkDockerRecovery,
  readWorkHostRecovery,
  readWorkWriteRecovery,
} from "@qual-lab/crdd-execution-model";
import {
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import { executeWorkDecisionOperation } from "../../src/service/decision.ts";
import type { ResolvedWorkAccess } from "../../src/session/access.ts";
import { prepareRepositoryRecovery } from "./repository-environment.ts";
import {
  type beginFailureTrial,
  hasVerificationDefect,
} from "./workspace-failure-stages.ts";

type FailureTrial = ReturnType<typeof beginFailureTrial>["trial"];

type TrialLaunch = Readonly<{
  taskId: string;
  attemptId: string;
  workspaceId: string;
  launchGeneration: string;
}>;
type TrialStage = Readonly<{
  provider: "codex" | "claude";
  role: "executor" | "independent_reviewer";
  round: number;
}>;

const trialSelections = {
  codex: { provider: "codex", model: "gpt-6.1-sol", effort: "medium" },
  claude: { provider: "claude", model: "claude-opus-5-5", effort: "medium" },
} as const;

/** 承認された実行役に対応する固定選定。独立レビューはもう一方の提供元で行う。 */
export function selectWorkspaceTrialRoles(
  executor: keyof typeof trialSelections,
) {
  return {
    executor: trialSelections[executor],
    independent_reviewer:
      trialSelections[executor === "codex" ? "claude" : "codex"],
  };
}

type TrialRoles = ReturnType<typeof selectWorkspaceTrialRoles>;

/** 終了証跡と同じ試行・段の、Claudeが報告した数値だけを取り出す。 @trace ARCH-000015 */
export function projectWorkspaceTrialClaudeUsage(
  history: AiHistoryAttempt | null,
  target: Readonly<{ taskId: string; attemptId: string }>,
  settlements: readonly Readonly<{
    provider: TrialStage["provider"];
    taskRole: "executor" | "reviewer";
    round: number;
  }>[],
  expectedStatus: "completed" | "failed" = "completed",
) {
  const unconfirmed = { status: "unconfirmed" } as const;
  if (
    !history ||
    history.taskId !== target.taskId ||
    history.attemptId !== target.attemptId ||
    history.objectiveId !== null ||
    history.status !== expectedStatus ||
    history.endedAt === null ||
    history.stages.length !== settlements.length
  )
    return unconfirmed;
  const expected = new Map(
    settlements.map((stage) => [
      `${stage.taskRole}.${stage.round}`,
      stage.provider,
    ]),
  );
  if (expected.size !== settlements.length) return unconfirmed;
  const stages = [];
  for (const stage of history.stages) {
    const key = `${stage.role}.${stage.round}`;
    if (
      stage.taskId !== target.taskId ||
      stage.attemptId !== target.attemptId ||
      stage.stageId !== `${target.attemptId}.${key}` ||
      stage.objectiveId !== null ||
      stage.status !== "completed" ||
      stage.endedAt === null ||
      expected.get(key) !== stage.provider
    )
      return unconfirmed;
    expected.delete(key);
    if (stage.provider !== "claude") continue;
    const cost = stage.cost;
    stages.push({
      role: stage.role,
      round: stage.round,
      inputTokens: stage.inputTokens,
      outputTokens: stage.outputTokens,
      cacheReadTokens: stage.cacheReadTokens,
      cacheWriteTokens: stage.cacheWriteTokens,
      providerDurationMs: stage.providerDurationMs,
      reportedCostUsd:
        cost?.source === "reported" &&
        cost.kind === "currency" &&
        cost.unit === "USD"
          ? cost.amount
          : null,
    });
  }
  if (stages.length === 0) return unconfirmed;
  const reported = stages.some(
    (stage) =>
      stage.inputTokens !== null ||
      stage.outputTokens !== null ||
      stage.cacheReadTokens !== null ||
      stage.cacheWriteTokens !== null ||
      stage.providerDurationMs !== null ||
      stage.reportedCostUsd !== null,
  );
  return {
    status: reported ? ("reported" as const) : ("not_reported" as const),
    stages,
  };
}

/** 段階数・順序の期待値は、保存された終了証跡以外から呼出し側が渡す。 */
export function verifyWorkspaceAttemptEvidence(
  repository: Repository,
  expected: TrialLaunch,
  stages: readonly TrialStage[],
  paused?: FailureTrial,
) {
  const directory = resolveVerifiedRepositoryRoot(repository);
  const access = prepareRepositoryRecovery(repository);
  assert.ok(directory && access);
  const records = path.join(directory, ".crdd", "recovery");
  const names = fs.readdirSync(records).sort();
  const receipts = names.filter((name) =>
    /^work-completion\.OP-[0-9]+\.json$/u.test(name),
  );
  const [receiptName] = receipts;
  // 判断待ちは直接終端した試行と異なり、work-completionが発行されない。
  // 元通知の順序で確定した記録を判断の適用前後と削除直前に照合する。
  if (paused)
    assert.ok(
      !receipts.length && paused.scenario === "B" && paused.launches === 4,
    );
  else assert.ok(receipts.length === 1 && receiptName);
  const receiptPath = receiptName && path.join(records, receiptName);
  const receiptBytes = receiptPath && fs.readFileSync(receiptPath);
  const receipt = receiptBytes && JSON.parse(receiptBytes.toString("utf8"));
  if (!paused) {
    assert.deepEqual(receipt.attempt, expected);
    assert.equal(receipt.docker.scope, "stage");
  }
  const hostId = receiptName
    ? receiptName.replace(/^work-completion\./u, "host-operation.").slice(0, -5)
    : `host-operation.${paused?.stages[0]?.operationId}`;
  const host = readWorkHostRecovery(access, hostId);
  assert.equal(host.status, "recorded");
  assert.equal(host.record.phase, "terminal");
  assert.equal(host.record.cleanup, "confirmed");
  assert.deepEqual(host.attempt, expected);
  const hash = (bytes: Buffer) =>
    createHash("sha256").update(bytes).digest("hex");
  const hostName = `host-operation.${expected.taskId}.${host.record.operationId}.json`;
  const hostPayloadSha256 = hash(fs.readFileSync(path.join(records, hostName)));
  if (!paused) assert.equal(hostPayloadSha256, receipt.hostPayloadSha256);
  const docker = new Map(
    names
      .filter(
        (name) =>
          name.startsWith(`docker-task.${expected.taskId}.`) &&
          name.endsWith(".json"),
      )
      .map((name) => {
        const bytes = fs.readFileSync(path.join(records, name));
        const token: string = JSON.parse(bytes.toString("utf8")).operation
          .recoveryId;
        return [token, { name, sha256: hash(bytes) }] as const;
      }),
  );
  assert.deepEqual(
    [...docker.values()]
      .map(({ name }) => name)
      .concat(hostName, receiptName ? [receiptName] : [])
      .sort(),
    names,
  );
  assert.equal(docker.size, stages.length);
  const entries: { recoveryId: string; payloadSha256: string }[] = paused
    ? paused.stages.map(({ recoveryId, operationId }) => {
        assert.equal(operationId, host.record.operationId);
        const item = docker.get(recoveryId);
        assert.ok(item, "trial_stage_record_missing");
        return { recoveryId, payloadSha256: item.sha256 };
      })
    : receipt.docker.records;
  assert.equal(entries.length, stages.length, "incomplete stage evidence");
  assert.equal(
    new Set(entries.map(({ recoveryId }) => recoveryId)).size,
    stages.length,
  );
  const { launchGeneration: _launchGeneration, ...attempt } = expected;
  const settlements: Array<
    Readonly<{
      recoveryId: string;
      provider: TrialStage["provider"];
      taskRole: "executor" | "reviewer";
      round: number;
    }>
  > = [];
  for (const [index, item] of entries.entries()) {
    assert.equal(docker.get(item.recoveryId)?.sha256, item.payloadSha256);
    const stage = readWorkDockerRecovery(access, item.recoveryId);
    assert.equal(stage.status, "recorded");
    assert.deepEqual(stage.attempt, attempt);
    assert.equal(stage.hostCleanup, "confirmed");
    assert.equal(stage.record.phase, "terminal");
    assert.equal(stage.record.lease, "released");
    assert.equal(stage.record.outcome?.cleanupConfirmed, true);
    const identity = JSON.parse(stage.record.identityJson);
    const planned = stages[index];
    assert.ok(planned);
    assert.equal(identity.operationId, host.record.operationId);
    assert.equal(identity.taskAttempt, planned.round);
    assert.equal(
      identity.workspaceMountMode,
      planned.role === "executor" ? "read_write" : "read_only",
    );
    assert.equal(identity.executionSelection.role, planned.role);
    assert.equal(identity.provider, planned.provider);
    settlements.push({
      recoveryId: item.recoveryId,
      provider: planned.provider,
      taskRole: planned.role === "executor" ? "executor" : "reviewer",
      round: planned.round,
    });
  }
  assert.ok(access.revalidate());
  if (receiptPath) assert.deepEqual(fs.readFileSync(receiptPath), receiptBytes);
  assert.equal(
    hash(fs.readFileSync(path.join(records, hostName))),
    hostPayloadSha256,
  );
  for (const { name, sha256 } of docker.values())
    assert.equal(hash(fs.readFileSync(path.join(records, name))), sha256);
  assert.deepEqual(fs.readdirSync(records).sort(), names);
  assert.ok(access.revalidate());
  return {
    operationId: host.record.operationId,
    stageCount: stages.length,
    ...(paused && { pausedHashes: { hostPayloadSha256, entries } }),
    settlements,
  };
}

/**
 * 同じ単発試行のレビュー上限だけを公開判断で停止する。再開や追加起動は許可しない。
 * @trace ERB-IT-021
 */
export async function stopWorkspaceTrialReview(
  repository: Repository,
  trial: FailureTrial,
  access: ResolvedWorkAccess,
  target: Omit<TrialLaunch, "launchGeneration">,
  assertCurrent: () => void,
) {
  assertCurrent();
  const listed = listAuthorizedWorkDecisions(
    {
      root: access.root,
      principalId: access.principalId,
      revalidate: access.authorizeWorkRead,
    },
    { limit: 2 },
  );
  assert.equal(listed.status, "available");
  assert.equal(listed.value.decisions.length, 1);
  const [decision] = listed.value.decisions;
  assert.ok(
    decision &&
      decision.status === "open" &&
      decision.kind === "continuation" &&
      decision.continuation?.reviewLimit &&
      decision.continuation.workspaceId === "direct" &&
      decision.target.kind === "task" &&
      decision.target.id === target.taskId &&
      decision.basis.taskId === target.taskId &&
      decision.basis.attemptId === target.attemptId,
    "trial_review_decision_mismatch",
  );
  const id = decision.id;
  const before = verifyWorkspaceAttemptEvidence(
    repository,
    { ...target, launchGeneration: decision.continuation.launchGeneration },
    [0, 1].flatMap((round) => [
      { provider: "codex" as const, role: "executor" as const, round },
      {
        provider: "claude" as const,
        role: "independent_reviewer" as const,
        round,
      },
    ]),
    trial,
  );
  assert.ok(before.pausedHashes);
  assertCurrent();
  const answer = await executeWorkDecisionOperation(access, {
    kind: "answer",
    id,
    input: { selectedOption: "cancel", comment: null },
  });
  assert.equal(answer.status, "saved", "trial_review_answer_unconfirmed");
  assertCurrent();
  const applied = await executeWorkDecisionOperation(access, {
    kind: "apply",
    id,
  });
  assert.equal(applied.status, "applied", "trial_review_stop_unconfirmed");
  assertCurrent();
  return { decisionId: id, pausedHashes: before.pausedHashes };
}

/**
 * 元の単発Task正本から完了・レビュー・実行枠解放を確認する。
 * 試行に対応する記録を持たない、別の試行、未確認の保存は完了と扱わない。
 */
export function verifySettledWorkspaceTrial(
  repository: Repository,
  access: Readonly<{
    root: unknown;
    principalId: string;
    revalidate: () => boolean;
  }>,
  target: Omit<TrialLaunch, "launchGeneration">,
  definition: Readonly<{
    instruction: string;
    acceptanceCriteria: readonly string[];
    allowedPaths: readonly string[];
    readPaths: readonly string[];
  }>,
  expectedOutcome: "completed" | "failed",
  roles: TrialRoles,
  failure?: {
    trial: FailureTrial;
    stop?: Awaited<ReturnType<typeof stopWorkspaceTrialReview>>;
  },
) {
  const directory = resolveVerifiedRepositoryRoot(repository);
  assert.ok(directory, "workspace_trial_root_unconfirmed");
  assert.match(target.taskId, /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u);
  const tasks = path.join(directory, ".crdd", "works", "tasks");
  assert.equal(fs.realpathSync.native(tasks), tasks);
  const file = path.join(tasks, `${target.taskId}.json`);
  assert.equal(fs.lstatSync(file).isFile(), true);
  const bytes = fs.readFileSync(file);
  const saved = readAuthorizedWorkDefinition(
    access,
    "task",
    target.taskId,
    () => true,
  );
  if (saved.status !== "available") return { status: "unconfirmed" } as const;
  assert.equal(saved.value.kind, "task");
  assert.equal(saved.value.objectiveId, null);
  assert.deepEqual(saved.value.definition, definition);
  const recover = () => {
    const records = path.join(directory, ".crdd", "recovery");
    if (
      !fs.lstatSync(records).isDirectory() ||
      fs.realpathSync.native(records) !== records
    )
      return { status: "unconfirmed" } as const;
    const scope = `work-write.t-${target.taskId}.`;
    for (const name of fs.readdirSync(records)) {
      if (!name.startsWith(scope)) continue;
      const digest = /^([a-f0-9]{64})\.json(?:\.pending)?$/u.exec(
        name.slice(scope.length),
      )?.[1];
      if (!digest) return { status: "unconfirmed" } as const;
      const id = `work-write.${digest}`;
      const recoveryAccess = prepareRepositoryRecovery(repository);
      if (!recoveryAccess || !access.revalidate())
        return { status: "unconfirmed" } as const;
      const observed = readWorkWriteRecovery(
        {
          ...recoveryAccess,
          revalidate: () => access.revalidate() && recoveryAccess.revalidate(),
        },
        id,
      );
      if (observed.status !== "recorded")
        return { status: "unconfirmed" } as const;
      if (
        observed.attempt?.taskId === target.taskId &&
        observed.attempt.attemptId === target.attemptId
      )
        return { status: "unconfirmed", recoveryId: id } as const;
    }
    return null;
  };
  const uncertain = recover();
  if (uncertain) return uncertain;
  const read = () =>
    readWorkAttemptState(access, target.taskId, target.attemptId);
  const current = read();
  assert.equal(current.status, "available", "workspace_trial_unconfirmed");
  assert.equal(current.value.taskId, target.taskId);
  assert.equal(current.value.attemptId, target.attemptId);
  assert.equal(current.value.workspaceId, target.workspaceId);
  assert.equal(current.value.state, "terminal");
  assert.equal(current.value.outcome, expectedOutcome);
  const review = current.value.review;
  // 継続判断で再開しないため、起動時の通常の周回上限を超えない。
  const settings = readCoordinatorConfig(directory);
  assert.equal(settings.status, "ready");
  if (failure) {
    assert.equal(expectedOutcome, "failed");
    assert.equal(target.workspaceId, "direct");
    assert.equal(settings.config.independentReviewRoundLimit, 1);
    const { trial } = failure;
    const decisionId = failure.stop?.decisionId;
    assert.ok(!trial.invalid && trial.launches === trial.stages.length);
    const detail = readWorkAttemptDetail(
      access,
      target.taskId,
      target.attemptId,
    );
    assert.equal(detail.status, "available");
    const value = detail.value;
    assert.equal(value.taskId, target.taskId);
    assert.equal(value.attemptId, target.attemptId);
    assert.equal(value.workspaceId, target.workspaceId);
    assert.equal(value.state, "terminal");
    assert.equal(value.outcome, "failed");
    assert.equal(value.reason, current.value.reason);
    assert.deepEqual(value.review, review);
    if (trial.scenario === "A") {
      assert.equal(trial.launches, 1);
      assert.equal(value.reason, "executor_reported_failure");
      assert.equal(review, undefined);
      assert.equal(decisionId, undefined);
    } else {
      assert.ok(review && review.decision === "changes_requested");
      assert.ok(review.roundCount === 0 || review.roundCount === 1);
      const last = trial.stages[2 * review.roundCount + 1]?.review;
      assert.ok(last && last.findingCount === review.findingCount);
      for (let round = 0; round <= review.roundCount; round++) {
        const stage = trial.stages[2 * round + 1];
        assert.ok(
          stage?.role === "reviewer" && hasVerificationDefect(stage.review),
          "trial_verification_defect_missing",
        );
      }
      if (value.reason === "executor_reported_failure") {
        assert.equal(trial.launches, 3);
        assert.equal(review.roundCount, 0);
        assert.equal(decisionId, undefined);
      } else {
        assert.equal(value.reason, "independent_review_not_approved");
        assert.equal(trial.launches, 2 * (review.roundCount + 1));
        assert.ok(
          "reviewDetails" in value && value.reviewDetails,
          "trial_review_details_unavailable",
        );
        const findings = value.reviewDetails.findings;
        assert.deepEqual(
          findings.map((f) => f.category),
          last.categories,
        );
        assert.deepEqual(
          findings.map((f) => f.criterionNumber),
          last.criterionNumbers,
        );
      }
    }
    assert.equal(
      trial.stages.at(-1)?.failed,
      value.reason === "executor_reported_failure",
    );
  } else {
    assert.ok(review, "workspace_trial_review_unconfirmed");
    assert.equal(
      review.decision === "approved",
      expectedOutcome === "completed",
    );
    assert.ok(review.roundCount <= settings.config.independentReviewRoundLimit);
  }
  const task = JSON.parse(bytes.toString("utf8"));
  assert.equal(task.id, target.taskId);
  assert.equal(task.attempts.length, 1);
  const [attempt] = task.attempts;
  assert.equal(attempt.id, target.attemptId);
  assert.equal(attempt.workspaceId, target.workspaceId);
  assert.equal(typeof attempt.launchGeneration, "string");
  const stages: TrialStage[] = [];
  if (failure?.stop) {
    const decision = readAuthorizedWorkDecision(
      access,
      failure.stop.decisionId,
      "display",
    );
    assert.equal(decision.status, "available");
    const savedDecision = decision.decision;
    assert.ok(
      savedDecision.status === "applied" &&
        savedDecision.kind === "continuation" &&
        savedDecision.answer.selectedOption === "cancel" &&
        savedDecision.continuation?.reviewLimit &&
        savedDecision.continuation.workspaceId === target.workspaceId &&
        savedDecision.continuation.launchGeneration ===
          attempt.launchGeneration &&
        savedDecision.basis.taskId === target.taskId &&
        savedDecision.basis.attemptId === target.attemptId &&
        attempt.reviewStop?.decisionId === failure.stop.decisionId &&
        attempt.reviewStop.stoppedAt === savedDecision.appliedAt &&
        review?.roundCount === 1,
    );
  } else if (failure) assert.equal(attempt.reviewStop, undefined);
  for (let round = 0; round <= (review?.roundCount ?? -1); round++) {
    stages.push(
      { provider: roles.executor.provider, role: "executor", round },
      {
        provider: roles.independent_reviewer.provider,
        role: "independent_reviewer",
        round,
      },
    );
  }
  if (failure && current.value.reason === "executor_reported_failure")
    stages.push({
      provider: roles.executor.provider,
      role: "executor",
      round: review ? 1 : 0,
    });
  const evidence = verifyWorkspaceAttemptEvidence(
    repository,
    { ...target, launchGeneration: attempt.launchGeneration },
    stages,
    failure?.stop && failure.trial,
  );
  if (failure) {
    assert.deepEqual(evidence.pausedHashes, failure.stop?.pausedHashes);
    assert.equal(evidence.stageCount, failure.trial.launches);
    for (const [i, stage] of failure.trial.stages.entries()) {
      assert.equal(stage.operationId, evidence.operationId);
      assert.equal(stage.recoveryId, evidence.settlements[i]?.recoveryId);
      assert.equal(stage.role, evidence.settlements[i]?.taskRole);
    }
  }
  const rechecked = read();
  const finalRecovery = recover();
  if (finalRecovery) return finalRecovery;
  assert.deepEqual(rechecked, current);
  assert.deepEqual(fs.readFileSync(file), bytes);
  return {
    status: "settled" as const,
    ...evidence,
    ...target,
    outcome: expectedOutcome,
    ...(failure && { reason: current.value.reason }),
    review,
    launchGeneration: attempt.launchGeneration as string,
  };
}
