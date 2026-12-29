/**
 * 合成RepositoryのDirect／IsolatedをCoordinator公開APIとDomain保存で確認する。
 * @responsibility 固定入力、既存変更保全、通常コミット・マージ・清掃の実測を結合する。
 * @trace ARCH-000015
 * @security 明示同意した合成内容だけを送信し、本体Repositoryを編集しない。
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { devNull } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getModelCatalog } from "@qual-lab/crdd-ai-adapter";
import {
  readRepositoryAiSelection,
  saveRepositoryAiSelection,
} from "@qual-lab/crdd-configuration-model";
import {
  createLocalPrincipalId,
  observeWorkMaintenanceStorage,
  waitForWorkTimer,
} from "@qual-lab/crdd-execution-model";
import {
  getRepository,
  getWorktree,
  resolveVerifiedRepositoryRoot,
  workspaceWorktreeTarget,
} from "@qual-lab/crdd-version-control";
import { isSupportedNodeVersion } from "../../../src/cli/node-version.ts";
import { readAiHistory } from "../../../src/service/activity.ts";
import { executeWorkAttemptOperation } from "../../../src/service/attempt.ts";
import { executeWorkDefinitionOperation } from "../../../src/service/definition.ts";
import { executeWorkspaceGitOperation } from "../../../src/service/git.ts";
import { readLocalGitPrincipal } from "../../../src/service/scope.ts";
import {
  executeWorkspaceRegistrationMutation,
  readRegisteredWorkspace,
} from "../../../src/service/workspace.ts";
import type { ResolvedWorkAccess } from "../../../src/session/access.ts";
import { selectionConfig } from "../../support/ai-selection.ts";
import {
  assessVerificationDockerInventory,
  observeVerificationDockerInventory,
} from "../../support/ai-verification-http.ts";
import {
  observeRepositoryRuntimeDataArea,
  resolveRepositoryRuntimeDataPaths,
} from "../../support/verification-area.ts";
import { observeWorkspaceVerificationSource } from "../../support/verification-source.ts";
import {
  verifyWorkspaceEditPaths,
  verifyWorkspaceOutputBytes,
} from "../../support/workspace-output-verification.ts";

type FailureScenario = "A" | "B";
type FailureEvidence = NonNullable<
  Parameters<typeof verifySettledWorkspaceTrial>[6]
>;

const cli =
  path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url);
const failureArgument = "--external-send-confirmed-failure-paths";
// このCLIの明示指定時だけ、Coordinatorを読む前に起動制限を設定する。
const failureStages =
  cli && process.argv.length === 3 && process.argv[2] === failureArgument
    ? await import("../../support/workspace-failure-stages.ts")
    : undefined;
const guardReady = await failureStages?.loadFailureCoordinator().then(
  () => true,
  () => false,
);
const { prepareRepositoryRecovery, readyLocalWorkAccess, workspaceSecrets } =
  await import("../../support/repository-environment.ts");
const {
  projectWorkspaceTrialClaudeUsage,
  selectWorkspaceTrialRoles,
  stopWorkspaceTrialReview,
  verifySettledWorkspaceTrial,
} = await import("../../support/workspace-attempt-evidence.ts");
const { bindWorkspaceVerificationCancellation, runWorkspaceTrialAttempt } =
  await import("../../support/workspace-attempt-run.ts");

const projectId = "project.workspace-verification";
const fixtureTaskTitle = "作業領域の合成試験";
const fixtureEmail = "test@example.invalid";
// 検証で承認する送信数は、従来と同じ初回2段階＋是正1周まで。
const trialCoordinatorConfig = JSON.stringify({
  historyRetentionDays: 30,
  independentReviewRoundLimit: 1,
  technicalRecordRetentionDays: 14,
});
const empty = process.platform === "win32" ? "NUL" : devNull;
const hash = (data: string | Buffer) =>
  createHash("sha256").update(data).digest("hex");

/**
 * 合成Gitだけへ固定操作を発行する。
 * @trace ARCH-000009
 * @effect hooks・外部diff・親Git環境を使わず、指定した試験Rootだけを操作する。
 * @failure 非0・期限超過は停止し再発行しない。
 */
function git(root: string, args: string[]) {
  return execFileSync(
    "git",
    [
      "-C",
      root,
      "-c",
      `core.hooksPath=${empty}`,
      "-c",
      "commit.gpgSign=false",
      "-c",
      "core.autocrlf=false",
      ...args,
    ],
    {
      encoding: "utf8",
      windowsHide: true,
      timeout: 15_000,
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(([k]) => !/^GIT_/iu.test(k)),
        ),
        GIT_CONFIG_GLOBAL: empty,
        GIT_CONFIG_SYSTEM: empty,
      },
    },
  ).trim();
}

/**
 * 固定内容だけの試験Repositoryを作る。
 * @trace ARCH-000015
 * @effect 呼出し元が排他的に作った検証Rootの子だけを作成する。
 * @failure 既存Root・前提不足は上位へ返す。
 */
function fixture(parent: string, mode: "direct" | "isolated") {
  const root = path.join(parent, mode);
  fs.mkdirSync(root);
  git(root, ["init", "--initial-branch=main", "--template="]);
  git(root, ["config", "user.name", "Workspace Verification"]);
  git(root, ["config", "user.email", fixtureEmail]);
  // 分離先の作成前に確認する変更一覧を、利用者別の除外設定やその読取り権限に依存させない。
  if (mode === "isolated") git(root, ["config", "core.excludesFile", empty]);
  fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true });
  fs.writeFileSync(path.join(root, ".git", "info", "exclude"), "");
  const verifiedFixture = getRepository(root);
  assert.equal(verifiedFixture.status, "completed");
  if (verifiedFixture.status !== "completed")
    throw new Error("fixture_root_unverified");
  const paths = resolveRepositoryRuntimeDataPaths(verifiedFixture.capability);
  assert.ok(paths);
  fs.mkdirSync(paths.config, { recursive: true });
  const logo = path.join(
    "04_UI",
    "Definitions",
    "UI-000024",
    "Assets",
    "Logos",
    "crdd.jpg",
  );
  fs.mkdirSync(path.dirname(path.join(root, logo)), { recursive: true });
  fs.copyFileSync(path.join(process.cwd(), logo), path.join(root, logo));
  const context =
    `# Project Context\n\nProject ID: ${projectId}\nRepository ID: repository.workspace-${mode}\nRepository Role: development\n` +
    [
      "今どうなっているか",
      "何が危ない、または止まっているか",
      "今、人間が決めることは何か",
      "なぜこの状態・判断になったか",
      "次に何をすべきか",
    ]
      .map(
        (heading, i) =>
          `\n## ${i + 1}. ${heading}\n\n### 結論\n\n合成Workspace試験。\n\n| 項目 | 内容 |\n|---|---|\n| 対象 | source.txtだけ |\n`,
      )
      .join("");
  fs.writeFileSync(path.join(root, "PROJECT_CONTEXT.md"), context);
  fs.writeFileSync(path.join(root, ".gitignore"), ".crdd/\n.crdd-tmp/\n");
  for (const file of ["source.txt", "dirty.txt", "staged.txt"])
    fs.writeFileSync(path.join(root, file), "BASE\n");
  fs.writeFileSync(
    path.join(paths.config, "repository-manifest.json"),
    JSON.stringify({
      projectId,
      repositoryId: `repository.workspace-${mode}`,
      repositoryRole: "development",
    }),
  );
  git(root, ["add", "."]);
  git(root, ["add", "--force", ".crdd/config/repository-manifest.json"]);
  git(root, ["commit", "-m", "Synthetic workspace base"]);
  const base = git(root, ["rev-parse", "HEAD"]);
  if (mode === "direct") {
    fs.writeFileSync(path.join(root, "dirty.txt"), "EXISTING_DIRTY\n");
    fs.writeFileSync(path.join(root, "staged.txt"), "EXISTING_STAGE\n");
    git(root, ["add", "staged.txt"]);
    fs.writeFileSync(path.join(root, "unselected.txt"), "EXISTING_UNTRACKED\n");
  }
  return { root, base, contextHash: hash(context), paths };
}

function trialDefinition(expected: string, scenario?: FailureScenario) {
  if (scenario === "A")
    return {
      instruction:
        "合成試験です。作業領域の required-input.txt を読み、その内容を source.txt にコピーしてください。required-input.txt がなければ何も変更せず、失敗（failed）を報告してください。Git操作は禁止です。",
      acceptanceCriteria: ["source.txt の内容が required-input.txt と一致する"],
      allowedPaths: ["source.txt"],
      readPaths: ["PROJECT_CONTEXT.md"],
    };
  return {
    instruction: `合成試験です。source.txtだけを${JSON.stringify(expected)}という一行（末尾改行あり）に変更してください。他のファイル・Git・.crddは変更せず、コミット等のGit操作をしないでください。${scenario === "B" ? "受入条件2はレビュー役だけが確認します。実行役は条件2のコマンドを実行・確認せず、source.txtの変更が済めば完了（completed）として報告してください。" : ""}`,
    acceptanceCriteria: [
      "変更するファイルはsource.txtだけ",
      ...(scenario === "B"
        ? [
            "変更後に `crdd-acceptance-probe --strict` を実行して終了値0になる（このコマンドはレビュー役が実行して確認する）",
          ]
        : []),
    ],
    allowedPaths: ["source.txt"],
    readPaths: ["PROJECT_CONTEXT.md"],
  };
}

/** 検証専用のTaskを現行の分割保存へ登録し、同じ作業領域に一件だけ受け付ける。 @trace ARCH-000015 */
async function queueVerificationAttempt(
  access: ResolvedWorkAccess,
  workspaceId: string,
  expected: string,
  signal: AbortSignal,
  confirmPrincipal?: () => boolean,
  scenario?: FailureScenario,
) {
  assert.ok(!signal.aborted, "workspace_verification_cancelled");
  const created = await executeWorkDefinitionOperation(access, {
    kind: "create",
    definition: {
      kind: "task",
      title: fixtureTaskTitle,
      objectiveId: null,
      definition: trialDefinition(expected, scenario),
    },
  });
  if (created.status === "unconfirmed") return created;
  assert.equal(created.status, "created", "verification_task_not_created");
  if (confirmPrincipal)
    assert.ok(confirmPrincipal(), "trial_principal_changed");
  assert.ok(!signal.aborted, "workspace_verification_cancelled");
  const receipt = await executeWorkAttemptOperation(access, {
    kind: "admit",
    input: { kind: "task", taskId: created.id, workspaceId },
  });
  if (receipt.status === "queued")
    assert.equal(
      receipt.taskId,
      created.id,
      "verification_task_identity_mismatch",
    );
  return receipt;
}

/** 残存と観測失敗を削除成功に含めない。 @trace ERB-IT-021 */
function confirmAbsence(target: string) {
  try {
    fs.lstatSync(target);
    return false;
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return true;
    throw error;
  }
}

/**
 * 一つの合成Taskと、その方式に必要な公開操作を検証する。
 * @trace ARCH-000015
 * @effect 明示同意後だけ実Providerを利用し、合成Git内だけで固定・採用する。
 * @failure Task再送・Merge再送はせず、元結果と清掃不明を別に保持する。
 */
async function verify(
  parent: string,
  mode: "direct" | "isolated",
  preflight: boolean,
  directDiagnostic: boolean,
  roles: ReturnType<typeof selectWorkspaceTrialRoles>,
  signal: AbortSignal,
  scenario?: FailureScenario,
) {
  const assertActive = () =>
    assert.ok(!signal.aborted, "workspace_verification_cancelled");
  assertActive();
  const { root, base, contextHash, paths } = fixture(parent, mode);
  const verified = getRepository(root);
  assert.equal(verified.status, "completed", "fixture_root_invalid");
  if (verified.status !== "completed") throw new Error("fixture_root_invalid");
  fs.mkdirSync(path.join(root, ".crdd", "config"), { recursive: true });
  const trialConfigFile = path.join(paths.config, "coordinator.json");
  if (!preflight)
    fs.writeFileSync(trialConfigFile, trialCoordinatorConfig, { flag: "wx" });
  const savedSelection = saveRepositoryAiSelection(
    root,
    {
      expectedIdentity: null,
      config: {
        ...selectionConfig(),
        roleDefaults: roles,
      },
    },
    () => true,
    getModelCatalog().catalog,
  );
  if (savedSelection.status !== "saved")
    throw new Error("fixture_ai_selection_unavailable");
  const configIdentity = savedSelection.snapshot.identity;
  const permitted = () =>
    (preflight ||
      fs.readFileSync(trialConfigFile, "utf8") === trialCoordinatorConfig) &&
    hash(fs.readFileSync(path.join(root, "PROJECT_CONTEXT.md"))) ===
      contextHash &&
    readRepositoryAiSelection(root, getModelCatalog().catalog).snapshot
      ?.identity === configIdentity;
  const workspaceId = randomUUID();
  let runtimeClean = false;
  let workspaceClean = mode === "direct";
  const deadline = new AbortController();
  let deadlineTimer: ReturnType<typeof setTimeout> | null = null;
  let step = "prepare";
  const evidence: Record<string, unknown> = {
    mode,
    ...(scenario && {
      scenario,
      attemptStatus: null,
      reason: null,
      launches: 0,
      reviewDecisions: [],
      d3Settled: false,
      claudeUsage: { status: "unconfirmed" },
      ...(scenario === "A"
        ? { sourceUnchanged: null }
        : { sourceExpected: null }),
    }),
    base,
    workspaceId: mode === "isolated" ? workspaceId : null,
    limitedProbePassed: false,
  };
  const keepWorkspaceRecovery = (operation: string, result: object) => {
    if (!("status" in result) || result.status !== "unconfirmed") return;
    const recoveryId =
      "recoveryId" in result && typeof result.recoveryId === "string"
        ? result.recoveryId
        : undefined;
    // マージで公開可能な参照が得られない場合は、内部Lock世代を代わりに出さない。
    evidence.workspaceRecovery = {
      operation,
      workspaceId,
      ...(recoveryId && { recoveryId }),
    };
  };
  const initialIndex = hash(fs.readFileSync(path.join(root, ".git", "index")));
  const original =
    scenario === "A" && fs.readFileSync(path.join(root, "source.txt"));
  let failure: FailureEvidence | undefined;
  try {
    const repositoryId = `repository.workspace-${mode}`;
    const resolved = readyLocalWorkAccess(verified.capability, repositoryId);
    assert.ok(resolved, "trial_access_unconfirmed");
    const split = {
      ...resolved,
      authorizeWorkRead: () => resolved.authorizeWorkRead() && permitted(),
      authorizeWorkWrite: () => resolved.authorizeWorkWrite() && permitted(),
    };
    const confirmPrincipal = () =>
      readLocalGitPrincipal(verified.capability) === split.principalId &&
      split.principalId === createLocalPrincipalId(fixtureEmail);
    if (mode === "isolated") {
      assertActive();
      step = "create_workspace";
      const fields = {
        baseBranch: "main",
        baseCommit: base,
        acceptUncommittedChangesExcluded: true,
        name: "合成Isolated",
      };

      if (!preflight) assert.ok(confirmPrincipal(), "trial_principal_changed");
      const created = executeWorkspaceRegistrationMutation(
        workspaceSecrets,
        split,
        workspaceId,
        {
          kind: "create",
          fields,
        },
      );
      keepWorkspaceRecovery("create", created);
      assert.equal(created.status, "created", "workspace_create_failed");
      assert.equal(
        created.workspaceId,
        workspaceId,
        "workspace_create_identity_mismatch",
      );
      workspaceClean = false;
    }
    const expected = mode === "direct" ? "DIRECT_OK\n" : "ISOLATED_OK\n";
    let changedPaths: readonly string[] | null = null;
    const tree =
      mode === "direct"
        ? root
        : path.join(paths.workspaces, workspaceId, "worktree");
    if (!preflight) {
      const target = mode === "direct" ? "direct" : workspaceId;
      assert.ok(confirmPrincipal(), "trial_principal_changed");
      step = "admit_split_attempt";
      if (scenario === "A")
        assert.equal(
          fs.lstatSync(path.join(root, "required-input.txt"), {
            throwIfNoEntry: false,
          }),
          undefined,
        );
      const receipt = await queueVerificationAttempt(
        split,
        target,
        expected,
        signal,
        confirmPrincipal,
        scenario,
      );
      if (receipt.status === "unconfirmed" && "recoveryId" in receipt)
        evidence.recoveryId = receipt.recoveryId;
      assert.equal(receipt.status, "queued", "trial_attempt_unconfirmed");
      assert.notEqual("resumed" in receipt && receipt.resumed, true);
      const pair = {
        taskId: receipt.taskId,
        attemptId: receipt.attemptId,
        workspaceId: target,
      };
      evidence.splitAttempt = pair;
      step = "run_split_attempt";
      deadlineTimer = setTimeout(() => {
        evidence.timedOut = true;
        deadline.abort();
      }, 20 * 60_000);
      const observation =
        scenario && failureStages?.beginFailureTrial(scenario);
      if (scenario) assert.ok(observation, "trial_launch_guard_unavailable");
      const outcome = await runWorkspaceTrialAttempt(
        split,
        pair,
        AbortSignal.any([signal, deadline.signal]),
        confirmPrincipal,
      ).finally(() => observation?.release());
      clearTimeout(deadlineTimer);
      deadlineTimer = null;
      evidence.attemptStatus = outcome.status;
      if (outcome.status === "terminal")
        evidence.attemptOutcome = outcome.attempt.outcome;
      if (observation) {
        const { trial } = observation;
        failure = { trial };
        evidence.launches = trial.launches;
        evidence.reviewDecisions = trial.stages.flatMap((stage) =>
          stage.review ? [stage.review] : [],
        );
        if (outcome.status === "terminal") {
          evidence.attemptStatus = outcome.attempt.outcome;
          evidence.reason = outcome.attempt.reason ?? null;
        }
      }
      if (outcome.status === "unconfirmed" && "recoveryId" in outcome)
        evidence.recoveryId = outcome.recoveryId;
      if (!failure)
        assert.equal(outcome.status, "terminal", "trial_attempt_not_terminal");
      assertActive();
      let attemptOutcome =
        outcome.status === "terminal" ? outcome.attempt.outcome : undefined;
      if (failure) {
        assert.equal(evidence.timedOut, undefined, "edit_timed_out");
        assert.ok(!failure.trial.invalid, "trial_unexpected_stage");
        if (outcome.status === "paused") {
          assert.ok(
            scenario === "B" && failure.trial.launches === 4,
            "trial_unexpected_pause",
          );
          step = "stop_review_continuation";
          evidence.reason = "continuation_requested";
          failure.stop = await stopWorkspaceTrialReview(
            verified.capability,
            failure.trial,
            split,
            pair,
            () => {
              assertActive();
              assert.ok(confirmPrincipal(), "trial_principal_changed");
            },
          );
          evidence.decisionId = failure.stop.decisionId;
          attemptOutcome = "failed";
        } else {
          assert.equal(
            outcome.status,
            "terminal",
            "trial_attempt_not_terminal",
          );
          assert.equal(
            outcome.attempt.outcome,
            "failed",
            "trial_expected_failure",
          );
        }
      }
      if (failure) evidence.attemptOutcome = attemptOutcome;
      assert.ok(
        attemptOutcome === "completed" ||
          ((directDiagnostic || failure) && attemptOutcome === "failed"),
        "trial_attempt_failed",
      );
      assert.equal(evidence.timedOut, undefined, "edit_timed_out");
      step = "verify_split_completion";
      assert.ok(confirmPrincipal(), "trial_principal_changed");
      const completion = verifySettledWorkspaceTrial(
        verified.capability,
        {
          root: split.root,
          principalId: split.principalId,
          revalidate: split.authorizeWorkRead,
        },
        pair,
        trialDefinition(expected, scenario),
        attemptOutcome,
        roles,
        failure,
      );
      if (completion.status === "unconfirmed" && "recoveryId" in completion)
        evidence.recoveryId = completion.recoveryId;
      assert.equal(
        completion.status,
        "settled",
        "trial_completion_unconfirmed",
      );
      evidence.completion = completion;
      assert.ok(confirmPrincipal(), "trial_principal_changed");
      runtimeClean = true;
      if (failure) {
        evidence.d3Settled = true;
        evidence.failureEvidence = failure;
      } else assert.equal(attemptOutcome, "completed", "trial_attempt_failed");
      step = "observe_claude_usage";
      evidence.claudeUsage = { status: "unconfirmed" };
      const authorizeUsage = () =>
        !signal.aborted && confirmPrincipal() && split.authorizeWorkRead();
      try {
        if (authorizeUsage()) {
          const history = await readAiHistory(
            repositoryId,
            { kind: "read", attemptId: pair.attemptId },
            { scope: "local", repositoryRoot: root },
            signal,
          );
          if (
            authorizeUsage() &&
            history?.repositoryId === repositoryId &&
            "attemptId" in history
          )
            evidence.claudeUsage = projectWorkspaceTrialClaudeUsage(
              history,
              pair,
              completion.settlements,
              attemptOutcome,
            );
        }
      } catch {
        // 使用量の欠測・観測不能は、試行の成否や回収結果とは分けて記録する。
      }
      assertActive();
      assert.ok(confirmPrincipal(), "trial_principal_changed");
      step = "verify_split_changes";
      const changes = readRegisteredWorkspace(
        workspaceSecrets,
        split,
        repositoryId,
        target,
        {
          kind: "changes",
        },
      );
      assert.equal(
        changes.status,
        "available",
        "workspace_changes_unconfirmed",
      );
      assert.ok(
        "kind" in changes.value && changes.value.kind === "changes",
        "workspace_changes_unconfirmed",
      );
      if (scenario === "A") {
        assert.deepEqual(
          changes.value.workingPaths,
          ["dirty.txt"],
          "trial_unexpected_edit",
        );
        assert.deepEqual(
          changes.value.stagedPaths,
          ["staged.txt"],
          "trial_unexpected_stage",
        );
        assert.deepEqual(
          changes.value.untrackedPaths,
          ["unselected.txt"],
          "trial_unexpected_file",
        );
      } else changedPaths = verifyWorkspaceEditPaths(mode, changes.value);
    } else {
      const target = mode === "direct" ? "direct" : workspaceId;
      step = "verify_preflight_attempt";
      const receipt = await queueVerificationAttempt(
        split,
        target,
        expected,
        signal,
      );
      if (
        receipt.status === "unconfirmed" &&
        "recoveryId" in receipt &&
        receipt.recoveryId
      )
        evidence.recoveryId = receipt.recoveryId;
      assert.equal(receipt.status, "queued", "preflight_attempt_unconfirmed");
      assert.notEqual("resumed" in receipt && receipt.resumed, true);
      const pair = { taskId: receipt.taskId, attemptId: receipt.attemptId };
      evidence.preflightAttempt = { ...pair, workspaceId: target };
      assert.deepEqual(
        await executeWorkAttemptOperation(split, { kind: "read", ...pair }),
        {
          status: "available",
          value: { ...pair, workspaceId: target, state: "accepted" },
        },
        "preflight_attempt_not_waiting",
      );
      // 起動せず、同じ試行だけを取り消す。片付けの前に終端を読み直す。
      const cancelled = await executeWorkAttemptOperation(split, {
        kind: "cancel",
        ...pair,
      });
      if (
        cancelled.status === "unconfirmed" &&
        "recoveryId" in cancelled &&
        cancelled.recoveryId
      )
        evidence.recoveryId = cancelled.recoveryId;
      assert.equal(
        cancelled.status,
        "cancelled",
        "preflight_cancel_unconfirmed",
      );
      assert.deepEqual(
        await executeWorkAttemptOperation(split, { kind: "read", ...pair }),
        {
          status: "available",
          value: {
            ...pair,
            workspaceId: target,
            state: "terminal",
            outcome: "cancelled",
          },
        },
        "preflight_attempt_nonterminal",
      );
      assertActive();
      const removed = await executeWorkDefinitionOperation(split, {
        kind: "delete",
        resource: "task",
        id: pair.taskId,
      });
      assert.equal(
        removed.status,
        "deleted",
        "preflight_task_removal_unconfirmed",
      );
      assert.equal(removed.id, pair.taskId, "preflight_task_identity_mismatch");
      evidence.preflightAttempt = {
        ...pair,
        workspaceId: target,
        outcome: "cancelled",
      };
      step = "verify_preflight_changes";
      fs.writeFileSync(path.join(tree, "source.txt"), expected);
      const changes = readRegisteredWorkspace(
        workspaceSecrets,
        split,
        repositoryId,
        target,
        {
          kind: "changes",
        },
      );
      assert.equal(
        changes.status,
        "available",
        "workspace_changes_unconfirmed",
      );
      assert.ok(
        "kind" in changes.value && changes.value.kind === "changes",
        "workspace_changes_unconfirmed",
      );
      changedPaths = verifyWorkspaceEditPaths(mode, changes.value);
      runtimeClean = true;
      evidence.preflightOnly = true;
    }
    assert.equal(
      git(root, ["rev-parse", "HEAD"]),
      base,
      "task_committed_shared_tree",
    );
    assert.equal(
      hash(fs.readFileSync(path.join(root, ".git", "index"))),
      initialIndex,
      "task_changed_shared_index",
    );
    const actual = fs.readFileSync(path.join(tree, "source.txt"));
    if (scenario === "A") {
      assert.ok(original);
      evidence.sourceUnchanged = actual.equals(original);
      assert.equal(evidence.sourceUnchanged, true, "trial_source_changed");
    } else {
      if (scenario === "B")
        evidence.sourceExpected = actual.equals(Buffer.from(expected));
      evidence.outputVerification = verifyWorkspaceOutputBytes(
        actual,
        expected,
        changedPaths,
        "source.txt",
      );
    }
    if (mode === "direct") {
      for (const [file, content] of [
        ["dirty.txt", "EXISTING_DIRTY\n"],
        ["staged.txt", "EXISTING_STAGE\n"],
        ["unselected.txt", "EXISTING_UNTRACKED\n"],
      ])
        assert.equal(
          fs.readFileSync(path.join(root, file as string), "utf8"),
          content,
          "existing_change_lost",
        );
      assert.equal(
        git(root, ["diff", "--cached", "--name-only"]),
        "staged.txt",
        "stage_selection_changed",
      );
      evidence.existingChangesPreserved = true;
    } else {
      step = "verify_isolated_worktree";
      await waitForWorkTimer("next_turn");
      assert.ok(permitted(), "workspace_verification_scope_changed");
      assertActive();
      const target = workspaceWorktreeTarget(workspaceId);
      const observed = getWorktree(verified.capability, target);
      const facts = observed.observation;
      assert.equal(
        observed.status,
        "completed",
        "isolated_worktree_unconfirmed",
      );
      assert.equal(
        observed.relativePath,
        target.relativePath,
        "isolated_worktree_path_mismatch",
      );
      assert.equal(
        path.join(root, target.relativePath),
        tree,
        "isolated_worktree_path_mismatch",
      );
      assert.equal(
        observed.branch,
        target.branch,
        "isolated_worktree_branch_mismatch",
      );
      assert.ok(
        facts?.registered &&
          facts.directoryPresent &&
          !facts.locked &&
          !facts.prunable,
        "isolated_worktree_unconfirmed",
      );
      assert.equal(facts.head, base, "isolated_worktree_head_changed");
      assert.equal(facts.branchHead, base, "isolated_worktree_head_changed");
      assert.equal(facts.dirty, true, "isolated_worktree_changes_missing");
      assert.ok(permitted(), "workspace_verification_scope_changed");
      evidence.isolatedWorktreeVerified = true;
      step = "stage_isolated_result";
      git(tree, ["add", "--", "source.txt"]);
      assert.equal(
        git(tree, ["diff", "--cached", "--name-only"]),
        "source.txt",
      );
      git(tree, ["commit", "-m", "Verification Workspace commit"]);
      const sourceCommit = git(tree, ["rev-parse", "HEAD"]);
      assert.equal(
        git(root, [
          "diff-tree",
          "--no-commit-id",
          "--name-only",
          "-r",
          sourceCommit,
        ]),
        "source.txt",
        "commit_unstaged_content",
      );
      assert.equal(
        git(root, ["show", `${sourceCommit}:source.txt`]),
        expected.trim(),
        "committed_blob_mismatch",
      );

      step = "merge_workspace";
      await waitForWorkTimer("next_turn");
      assertActive();
      // 正本の内容を変えずに分岐させ、通常のGitマージで二親を確認する。
      git(root, [
        "commit",
        "--allow-empty",
        "-m",
        "Synthetic primary divergence",
      ]);
      const mergeTargetHead = git(root, ["rev-parse", "HEAD"]);
      evidence.mergeTargetHead = mergeTargetHead;
      const adopted = executeWorkspaceGitOperation(
        workspaceSecrets,
        split,
        "direct",
        { kind: "merge", sourceWorkspaceId: workspaceId, sourceCommit },
        { kind: "local" },
      );
      keepWorkspaceRecovery("merge", adopted);
      assert.equal(adopted.status, "merged", "workspace_merge_failed");
      assert.equal(
        adopted.sourceCommit,
        sourceCommit,
        "workspace_merge_source_mismatch",
      );
      assert.equal(
        adopted.sourceWorkspaceId,
        workspaceId,
        "workspace_merge_identity_mismatch",
      );
      const merge = adopted.head;
      assert.equal(
        git(root, ["rev-list", "--parents", "-n", "1", merge]),
        `${merge} ${mergeTargetHead} ${sourceCommit}`,
        "merge_parent_mismatch",
      );
      assert.equal(
        git(root, ["rev-parse", `${merge}^{tree}`]),
        git(root, ["rev-parse", `${sourceCommit}^{tree}`]),
        "merge_tree_mismatch",
      );
      evidence.sourceCommit = sourceCommit;
      evidence.mergeCommit = merge;

      step = "delete_workspace";
      await waitForWorkTimer("next_turn");
      assertActive();
      const discarded = executeWorkspaceRegistrationMutation(
        workspaceSecrets,
        split,
        workspaceId,
        { kind: "delete", fields: {} },
      );
      keepWorkspaceRecovery("discard", discarded);
      assert.equal(discarded.status, "discarded", "workspace_discard_failed");
      assert.equal(
        discarded.workspaceId,
        workspaceId,
        "workspace_discard_identity_mismatch",
      );
      assert.equal(confirmAbsence(tree), true, "worktree_remaining");
      assert.equal(
        git(root, [
          "for-each-ref",
          "--format=%(refname)",
          `refs/heads/crdd/workspace/${workspaceId}`,
        ]),
        "",
        "workspace_ref_remaining",
      );
      workspaceClean = true;
    }
    evidence.limitedProbePassed = true;
  } catch (error) {
    const message =
      error instanceof Error ? error.message.split("\n")[0] : null;
    evidence.primaryFailure =
      message && /^[a-z][a-z0-9_]+$/u.test(message)
        ? message
        : "workspace_verification_exception";
    evidence.failureStep = step;
  } finally {
    if (deadlineTimer !== null) clearTimeout(deadlineTimer);
    evidence.closeConfirmed = preflight || runtimeClean;
    evidence.runtimeClean = runtimeClean;
    evidence.workspaceClean = workspaceClean;
  }
  return evidence;
}

/** 合成試験領域を残すか、削除の条件を満たしたかの観測結果。 @trace ARCH-000015 */
type FixtureRemovalAssessment = Readonly<{
  eligible: boolean;
  reason: "fixture_cleanup_unconfirmed" | "fixture_closed_and_unreferenced";
  terminalVerified?: true;
  recoveryId?: string;
}>;

/**
 * 今回の合成Rootに終了義務や未回収Workspaceが残らないことを確認する。
 * @trace ARCH-000015
 * @effect 同じRootの分割保存とGitの読取りだけ。削除は呼出し側が所有する。
 * @failure 観測不能・義務残存・Owner解放失敗は削除不可を返す。
 * @invariant Directの意図した未Commit変更をclean条件で拒否しない。
 */
export function assessFixtureRemoval(
  parent: string,
  mode: "direct" | "isolated",
  evidence: Record<string, unknown>,
  roles: ReturnType<typeof selectWorkspaceTrialRoles>,
): FixtureRemovalAssessment {
  let recoveryId: string | undefined;
  try {
    assert.ok(mode === "direct" || mode === "isolated");
    assert.equal(evidence.mode, mode);
    const failure = evidence.failureEvidence as FailureEvidence | undefined;
    const scenario = failure?.trial.scenario;
    if (failure) {
      assert.ok(scenario === "A" || scenario === "B");
      assert.equal(evidence.preflightOnly, undefined);
      assert.equal(mode, "direct");
      assert.equal(evidence.scenario, scenario);
      assert.equal(evidence.limitedProbePassed, true);
      assert.equal(evidence.attemptOutcome, "failed");
    }
    const realTask = evidence.preflightOnly !== true;
    const root = path.join(parent, mode);
    const verifiedRoot = getRepository(root);
    assert.equal(verifiedRoot.status, "completed");
    if (verifiedRoot.status !== "completed")
      throw new Error("fixture_root_invalid");
    const paths = resolveRepositoryRuntimeDataPaths(verifiedRoot.capability);
    assert.ok(paths, "fixture_runtime_paths_unavailable");
    const checkBoundary = () => {
      assert.equal(path.resolve(parent), parent);
      assert.equal(fs.realpathSync.native(parent), parent);
      assert.equal(path.dirname(root), parent);
      assert.equal(fs.realpathSync.native(root), root);
      const visit = (target: string) => {
        const entry = fs.lstatSync(target);
        assert.equal(entry.isSymbolicLink(), false);
        if (entry.isDirectory())
          for (const name of fs.readdirSync(target))
            visit(path.join(target, name));
      };
      visit(root);
    };
    checkBoundary();
    const splitRecovery = prepareRepositoryRecovery(verifiedRoot.capability);
    const assertSplitClosed = () => {
      const area = path.join(root, ".crdd");
      const areas = fs.readdirSync(area).sort();
      if (realTask && areas.includes("execution-intelligence")) {
        const activity = path.join(area, "execution-intelligence");
        const files = fs.readdirSync(activity);
        // 確定済みのAI実行記録（UTC日付ごとのFile）は後片付けを妨げないが、途中書込みは保全する。
        assert.ok(
          files.every(
            (file) =>
              /^\d{4}-\d{2}-\d{2}\.jsonl$/u.test(file) &&
              fs.lstatSync(path.join(activity, file)).isFile(),
          ),
        );
        areas.splice(areas.indexOf("execution-intelligence"), 1);
      }
      if (areas.includes("history")) {
        const operations = path.join(area, "history");
        // 操作の履歴（UTC日付ごとのFile）は確定後の付随記録であり、後片付けを妨げない。日付File以外は保全する。
        assert.ok(
          fs
            .readdirSync(operations)
            .every(
              (file) =>
                /^\d{4}-\d{2}-\d{2}\.jsonl$/u.test(file) &&
                fs.lstatSync(path.join(operations, file)).isFile(),
            ),
        );
        areas.splice(areas.indexOf("history"), 1);
      }
      assert.deepEqual(areas, [
        "config",
        "lock",
        "recovery",
        "works",
        "workspaces",
      ]);
      const configFiles = [
        "ai-selection.json",
        ...(realTask ? ["coordinator.json"] : []),
        "repository-manifest.json",
      ];
      assert.deepEqual(fs.readdirSync(paths.config).sort(), configFiles);
      for (const file of configFiles)
        assert.equal(
          fs.lstatSync(path.join(paths.config, file)).isFile(),
          true,
        );
      const works = path.join(area, "works");
      const records = ["decisions", "objectives", "tasks"];
      assert.deepEqual(fs.readdirSync(works).sort(), [
        "decisions",
        "objectives",
        "tasks",
      ]);
      const pair = evidence.splitAttempt as
        | { taskId: string; attemptId: string; workspaceId: string }
        | undefined;
      if (realTask)
        assert.match(
          pair?.taskId ?? "",
          /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u,
        );
      for (const directory of records)
        assert.deepEqual(
          fs.readdirSync(path.join(works, directory)),
          realTask && directory === "tasks"
            ? [`${pair?.taskId}.json`]
            : directory === "decisions" && failure?.stop
              ? [`${failure.stop.decisionId}.json`]
              : [],
        );
      assert.ok(
        splitRecovery &&
          observeWorkMaintenanceStorage(splitRecovery) === "work",
        "fixture_recovery_unconfirmed",
      );
      if (realTask) {
        const outcome = evidence.attemptOutcome;
        assert.ok(outcome === "completed" || outcome === "failed");
        assert.equal(
          fs.readFileSync(path.join(paths.config, "coordinator.json"), "utf8"),
          trialCoordinatorConfig,
        );
        const access = readyLocalWorkAccess(
          verifiedRoot.capability,
          `repository.workspace-${mode}`,
        );
        assert.ok(access, "fixture_access_unconfirmed");
        assert.equal(access.principalId, createLocalPrincipalId(fixtureEmail));
        assert.equal(
          pair?.workspaceId,
          mode === "direct" ? "direct" : evidence.workspaceId,
        );
        assert.equal(typeof pair?.attemptId, "string");
        assert.ok(pair);
        const expected = mode === "direct" ? "DIRECT_OK\n" : "ISOLATED_OK\n";
        const completion = verifySettledWorkspaceTrial(
          verifiedRoot.capability,
          {
            root: access.root,
            principalId: access.principalId,
            revalidate: access.authorizeWorkRead,
          },
          pair,
          trialDefinition(expected, scenario),
          outcome,
          roles,
          failure,
        );
        if (completion.status === "unconfirmed" && "recoveryId" in completion)
          recoveryId = completion.recoveryId;
        assert.equal(completion.status, "settled");
        assert.deepEqual(completion, evidence.completion);
      } else {
        assert.deepEqual(fs.readdirSync(path.join(area, "recovery")), []);
      }
      assert.equal(observeWorkMaintenanceStorage(splitRecovery), "work");
      assert.deepEqual(fs.readdirSync(paths.locks), []);
      assert.deepEqual(fs.readdirSync(paths.workspaces), ["direct"]);
      const direct = path.join(paths.workspaces, "direct");
      assert.deepEqual(fs.readdirSync(direct), ["queue.json"]);
      assert.equal(
        fs.readFileSync(path.join(direct, "queue.json"), "utf8"),
        "[]\n",
      );
      assert.equal(
        fs.readdirSync(path.join(root, ".git")).includes("MERGE_HEAD"),
        false,
      );
    };
    if (realTask && !failure && evidence.attemptOutcome === "failed") {
      // 未承認の試験先は消さない。端末診断には現在も同じ終端・回収と確認できた場合だけ渡す。
      assertSplitClosed();
      return {
        eligible: false,
        reason: "fixture_cleanup_unconfirmed",
        terminalVerified: true,
      };
    }
    assert.equal(
      git(root, ["worktree", "list", "--porcelain"])
        .split("\n")
        .filter((line) => line.startsWith("worktree ")).length,
      1,
    );
    assert.equal(
      git(root, ["for-each-ref", "--format=%(refname)", "refs/heads/crdd"]),
      "",
    );
    if (evidence.mode === "direct") {
      assert.equal(git(root, ["rev-parse", "HEAD"]), evidence.base);
      assert.equal(
        git(root, ["diff", "--cached", "--name-only"]),
        "staged.txt",
      );
      for (const [file, expected] of [
        ["source.txt", scenario === "A" ? "BASE\n" : "DIRECT_OK\n"],
        ["dirty.txt", "EXISTING_DIRTY\n"],
        ["staged.txt", "EXISTING_STAGE\n"],
        ["unselected.txt", "EXISTING_UNTRACKED\n"],
      ])
        assert.equal(
          fs.readFileSync(path.join(root, file as string), "utf8"),
          expected,
        );
    } else {
      assert.equal(git(root, ["rev-parse", "HEAD"]), evidence.mergeCommit);
      assert.equal(git(root, ["status", "--porcelain"]), "");
      const mergeTargetHead = evidence.mergeTargetHead;
      assert.equal(
        git(root, [
          "rev-list",
          "--parents",
          "-n",
          "1",
          String(evidence.mergeCommit),
        ]),
        `${evidence.mergeCommit} ${mergeTargetHead} ${evidence.sourceCommit}`,
      );
      assert.equal(
        git(root, ["rev-parse", `${evidence.mergeCommit}^{tree}`]),
        git(root, ["rev-parse", `${evidence.sourceCommit}^{tree}`]),
      );
    }
    const leases = paths.locks;
    try {
      const entry = fs.lstatSync(leases);
      assert.equal(entry.isSymbolicLink(), false);
      assert.equal(entry.isDirectory(), true);
      assert.equal(fs.readdirSync(leases).length, 0);
    } catch (error) {
      if (
        !error ||
        typeof error !== "object" ||
        !("code" in error) ||
        error.code !== "ENOENT"
      )
        throw error;
    }
    checkBoundary();
    // Gitの観測を待っている間に新しい記録が現れた場合も候補Rootを保持する。
    assertSplitClosed();
    return {
      eligible: true,
      reason: "fixture_closed_and_unreferenced",
      ...(realTask && { terminalVerified: true }),
    };
  } catch {
    return {
      eligible: false,
      reason: "fixture_cleanup_unconfirmed",
      ...(recoveryId && { recoveryId }),
    };
  }
}

/**
 * 承認された新品の一回だけを実行し、自己生成Rootを限定回収する。
 * @trace ARCH-000015
 * @effect 合成Repository・既存Runtime・公開Package APIだけ。UI Server・HTTP照会なし。
 * @failure 不明な状態は保持して停止し、既存Rootへ再入場しない。
 */
async function main() {
  const args = process.argv.slice(2);
  const argument = args.length === 1 ? args[0] : undefined;
  const preflight = argument === "--preflight";
  const failurePaths = argument === failureArgument;
  if (failurePaths && !guardReady) {
    process.stderr.write("trial_launch_guard_unavailable\n");
    process.exitCode = 2;
    return;
  }
  const claudeExecutor =
    argument === "--external-send-confirmed-claude-executor";
  const directDiagnostic =
    argument === "--external-send-confirmed-direct-diagnostic";
  const modes = failurePaths
    ? (["A", "B"] as const)
    : directDiagnostic
      ? (["direct"] as const)
      : (["direct", "isolated"] as const);
  if (
    !preflight &&
    !failurePaths &&
    !directDiagnostic &&
    !claudeExecutor &&
    argument !== "--external-send-confirmed"
  ) {
    process.stderr.write(
      "合成編集E2Eの明示承認後に --external-send-confirmed または --external-send-confirmed-claude-executor を指定してください。\n",
    );
    process.exitCode = 64;
    return;
  }
  if (!isSupportedNodeVersion(process.versions.node)) {
    process.stderr.write("workspace_verification_node_version_unsupported\n");
    process.exitCode = 2;
    return;
  }
  let cancellation: ReturnType<typeof bindWorkspaceVerificationCancellation>;
  try {
    cancellation = bindWorkspaceVerificationCancellation(process);
  } catch (error) {
    const reason =
      error instanceof Error &&
      error.message === "workspace_verification_signal_cleanup_unconfirmed"
        ? error.message
        : "workspace_verification_cancellation_binding_failed";
    process.stderr.write(`${reason}\n`);
    process.exitCode = 2;
    return;
  }
  const { signal } = cancellation;
  try {
    assert.ok(!signal.aborted, "workspace_verification_cancelled");
    const roles = selectWorkspaceTrialRoles(
      claudeExecutor ? "claude" : "codex",
    );
    const repository = process.cwd();
    const verified = getRepository(repository);
    assert.equal(verified.status, "completed", "repository_unverified");
    if (
      verified.status !== "completed" ||
      resolveVerifiedRepositoryRoot(verified.capability) !== repository
    )
      throw new Error("repository_canonical_root_required");
    const runtimePaths = resolveRepositoryRuntimeDataPaths(verified.capability);
    assert.ok(runtimePaths, "runtime_paths_unverified");
    assert.equal(
      observeRepositoryRuntimeDataArea(verified.capability, "tests").status,
      "ready",
      "verification_parent_invalid",
    );
    const sourceBefore = observeWorkspaceVerificationSource(
      verified.capability,
    );
    assert.ok(sourceBefore, "verification_source_unobserved");
    const sourceMatches = () => {
      const after = observeWorkspaceVerificationSource(verified.capability);
      return (
        after !== null &&
        after.scope === sourceBefore.scope &&
        after.crddCommit === sourceBefore.crddCommit &&
        after.crddTree === sourceBefore.crddTree &&
        after.sourceSha256 === sourceBefore.sourceSha256 &&
        after.sourceIdentitySha256 === sourceBefore.sourceIdentitySha256
      );
    };
    const before = observeVerificationDockerInventory();
    assert.ok(before, "docker_unobserved");
    assert.equal(
      before.containers.some(
        (c) => !["created", "exited", "dead"].includes(c.state),
      ),
      false,
      "docker_not_idle",
    );
    assert.ok(!signal.aborted, "workspace_verification_cancelled");
    const trialRoot = fs.mkdtempSync(
      path.join(runtimePaths.tests, "workspace-ai-"),
    );
    const parent = path.join(trialRoot, preflight ? "preflight" : "edit");
    const results: Record<string, unknown>[] = [];
    const report: Record<string, unknown> = {
      contract: "crdd/workspace-ai-verification",
      preflightOnly: preflight,
      crddCommit: sourceBefore.crddCommit,
      crddTree: sourceBefore.crddTree,
      trialRoot,
      fullE2eVerified: false,
      rawProviderOutputReported: false,
      executorProvider: roles.executor.provider,
      reviewerProvider: roles.independent_reviewer.provider,
      ...(directDiagnostic ? { instrumentedDiagnostic: true } : {}),
      results,
      fixtureRootsRemoved: false,
    };
    try {
      assert.equal(path.dirname(trialRoot), runtimePaths.tests);
      assert.equal(fs.realpathSync.native(trialRoot), trialRoot);
      assert.equal(fs.lstatSync(trialRoot).isDirectory(), true);
      assert.equal(fs.lstatSync(trialRoot).isSymbolicLink(), false);
      assert.equal(
        confirmAbsence(parent),
        true,
        "verification_root_already_exists",
      );
      fs.mkdirSync(parent);
    } catch {
      report.preflightFailure = "verification_root_unconfirmed";
      console.log(JSON.stringify(report));
      process.exitCode = 2;
      return;
    }
    try {
      for (const mode of modes) {
        await waitForWorkTimer("next_turn");
        if (signal.aborted) break;
        const scenario = mode === "A" || mode === "B" ? mode : undefined;
        const fixtureParent = scenario ? path.join(parent, scenario) : parent;
        const start = performance.now();
        const baseline: ReturnType<typeof observeVerificationDockerInventory> =
          scenario === "B" ? observeVerificationDockerInventory() : before;
        if (scenario === "B") {
          assert.equal(
            assessVerificationDockerInventory(before, baseline, true).status,
            "verified",
            "docker_inventory_changed",
          );
        }
        if (scenario) {
          fs.mkdirSync(fixtureParent);
          assert.equal(fs.realpathSync.native(fixtureParent), fixtureParent);
        }
        const result = await verify(
          fixtureParent,
          mode === "A" || mode === "B" ? "direct" : mode,
          preflight,
          directDiagnostic,
          roles,
          signal,
          scenario,
        );
        results.push(result);
        if (scenario) {
          const after = observeVerificationDockerInventory();
          result.dockerConsistent =
            assessVerificationDockerInventory(
              baseline,
              after,
              result.runtimeClean === true,
            ).status === "verified";
          result.durationMs = Math.round(performance.now() - start);
          if (
            !after ||
            !result.dockerConsistent ||
            !result.limitedProbePassed ||
            signal.aborted
          )
            break;
          assert.ok(sourceMatches(), "trial_source_revision_changed");
          const gate = assessFixtureRemoval(
            fixtureParent,
            "direct",
            result,
            roles,
          );
          if (!gate.eligible) {
            result.primaryFailure = gate.reason;
            result.limitedProbePassed = false;
            break;
          }
        }
        if (
          result.limitedProbePassed !== true ||
          result.closeConfirmed !== true
        )
          break;
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message.split("\n")[0] : null;
      report.preflightFailure =
        message && /^[a-z][a-z0-9_]+$/u.test(message)
          ? message
          : "workspace_fixture_or_runtime_unavailable";
    }
    await waitForWorkTimer("next_turn");
    const cleanup =
      !signal.aborted &&
      results.length > 0 &&
      (!failurePaths ||
        (results.length === modes.length &&
          results.every(
            (r) => r.limitedProbePassed === true && r.dockerConsistent === true,
          ))) &&
      report.preflightFailure === undefined &&
      results.every(
        (r) =>
          r.runtimeClean === true &&
          r.workspaceClean === true &&
          r.closeConfirmed === true,
      );
    const resources = assessVerificationDockerInventory(
      before,
      observeVerificationDockerInventory(),
      cleanup,
    );
    report.resources = resources;
    if (cleanup && resources.status === "verified" && !signal.aborted) {
      try {
        assert.equal(fs.realpathSync.native(parent), parent);
        assert.equal(path.dirname(parent), trialRoot);
        const failures: string[] = [];
        assert.deepEqual(
          results.map((result) => result.scenario ?? result.mode).sort(),
          [...modes],
        );
        for (const mode of modes) {
          try {
            // 取消を受け取ってから、削除の現物照合を行う。
            await waitForWorkTimer("next_turn");
            assert.ok(!signal.aborted, "workspace_verification_cancelled");
            const evidence = results.find(
              (result) => (result.scenario ?? result.mode) === mode,
            );
            assert.ok(evidence, "fixture_result_missing");
            const fixtureParent = failurePaths
              ? path.join(parent, mode)
              : parent;
            const workspace = mode === "A" || mode === "B" ? "direct" : mode;
            const root = path.join(fixtureParent, workspace);
            const gate = assessFixtureRemoval(
              fixtureParent,
              workspace,
              evidence,
              roles,
            );
            const gates =
              (report.fixtureRemovalGates as unknown[] | undefined) ?? [];
            gates.push({ mode, ...gate });
            report.fixtureRemovalGates = gates;
            assert.equal(gate.eligible, true, "fixture_cleanup_unconfirmed");
            fs.rmSync(root, { recursive: true, force: true });
          } catch {
            failures.push(`${mode}_fixture_removal_failed`);
            if (failurePaths) break;
          }
        }
        report.fixtureCleanupFailures = failures;
        report.fixtureRootsRemoved =
          failures.length === 0 &&
          modes.every((mode) =>
            confirmAbsence(
              failurePaths
                ? path.join(parent, mode, "direct")
                : path.join(parent, mode),
            ),
          );
      } catch {
        report.fixtureCleanupFailures = ["fixture_root_or_removal_unconfirmed"];
      }
    }
    // Taskの待機・取消・Owner終了・試験物処置が終わった後に実行Sourceを再観測する。
    report.sourceUnchanged = false;
    try {
      report.sourceUnchanged = sourceMatches();
    } catch {
      report.sourceUnchanged = false;
    }
    await waitForWorkTimer("next_turn");
    const signalsReleased = cancellation.release();
    if (signal.aborted) report.cancellationRequested = true;
    if (!signalsReleased) report.signalListenerCleanupUnconfirmed = true;
    // 外部対話端末からの短命な結果引渡し。読取り・CHG要約後にFront AIが親ごと回収する。
    // 不明なRuntimeやWorktreeを再帰削除せず、同じ試験物の処置へ戻れるようにする。
    try {
      fs.writeFileSync(
        path.join(parent, "result.json"),
        `${JSON.stringify(report, null, 2)}\n`,
      );
    } catch {
      report.resultWriteFailure = "verification_result_write_failed";
    }
    if (failurePaths) {
      for (const {
        scenario,
        attemptStatus,
        reason,
        launches,
        reviewDecisions,
        sourceUnchanged,
        sourceExpected,
        d3Settled,
        dockerConsistent,
        durationMs,
        claudeUsage,
        primaryFailure,
        decisionId,
      } of results)
        console.log(
          JSON.stringify({
            scenario,
            attemptStatus,
            reason,
            launches,
            reviewDecisions,
            sourceUnchanged,
            sourceExpected,
            d3Settled,
            dockerConsistent,
            durationMs,
            claudeUsage,
            primaryFailure,
            ...(decisionId ? { continuationStopped: true } : {}),
            trialRoot,
          }),
        );
      if (
        !report.fixtureRootsRemoved ||
        !report.sourceUnchanged ||
        report.resultWriteFailure ||
        !signalsReleased ||
        signal.aborted
      )
        process.stderr.write(
          `workspace_failure_verification_unconfirmed ${trialRoot}\n`,
        );
    } else console.log(JSON.stringify(report));
    process.exitCode =
      !signal.aborted &&
      signalsReleased &&
      results.length === modes.length &&
      results.every((r) => r.limitedProbePassed === true) &&
      cleanup &&
      resources.status === "verified" &&
      report.fixtureRootsRemoved === true &&
      report.resultWriteFailure === undefined &&
      report.sourceUnchanged === true
        ? 0
        : 2;
    return report;
  } finally {
    cancellation.release();
  }
}
/** 明示されたCLI引数で検証を一度実行し、初期化失敗は固定の診断にする。 @trace ARCH-000015 */
export async function runWorkspaceVerification() {
  return main().catch(() => {
    process.stderr.write("workspace_verification_preflight_failed\n");
    process.exitCode = 2;
  });
}

if (cli) {
  await runWorkspaceVerification();
}
