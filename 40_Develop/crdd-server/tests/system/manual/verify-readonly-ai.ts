/**
 * 明示同意した一Providerの読取り助言を公開HTTPから一回検証する。
 * @responsibility 固定選定・Context・質問、終端・回収・前後観測を結合する。
 * @trace ARCH-000015
 * @security 本文・資格を保存せず、編集・採用・再送・再起動を行わない。
 */

import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { getModelCatalog } from "@qual-lab/crdd-ai-adapter";
import {
  type AiSelectionChoice,
  readRepositoryAiSelection,
} from "@qual-lab/crdd-configuration-model";
import { openTaskSession } from "@qual-lab/crdd-coordinator";
import { createLocalPrincipalId } from "@qual-lab/crdd-execution-model";
import {
  getRepository,
  readGitUser,
  readRepositoryRevision,
} from "@qual-lab/crdd-version-control";
import { startWorkbench } from "../../../src/app.ts";
import type {
  AiRequestSnapshot,
  AiRequests,
} from "../../../src/service/ai-request.ts";
import { readProjectViewData } from "../../../src/service/project-context.ts";
import {
  assessVerificationDockerInventory,
  observeVerificationDockerInventory,
  projectVerificationTransportFailure,
} from "../../support/ai-verification-http.ts";
import { createReadonlyVerificationTiming } from "../../support/readonly-request-timing.ts";
import { createWorkbenchAiVerificationHttpClient } from "../../support/workbench-ai-client.ts";

/**
 * 固定の一回実行だけを受け付ける。
 * @trace ARCH-000015
 * @effect 明示同意後にloopback HTTPと一Providerを使用し、既存Ownerで回収する。
 * @failure 結果不明時は再送せず、一次失敗とclose・最終観測を分離する。
 */
async function main() {
  const args = process.argv.slice(2);
  if (
    args.length !== 3 ||
    args[0] !== "--provider" ||
    !["codex", "claude"].includes(args[1] ?? "") ||
    args[2] !== "--external-send-confirmed"
  ) {
    process.stderr.write(
      "使い方: verify-readonly-ai --provider codex|claude --external-send-confirmed\n送信先・PROJECT_CONTEXT.md・固定質問の許可を確認してから実行してください。\n",
    );
    process.exitCode = 64;
    return;
  }
  const provider = args[1];
  if (provider !== "codex" && provider !== "claude")
    throw Error("provider_invalid");
  const root = process.cwd();
  const verified = getRepository(root);
  if (verified.status !== "completed") throw new Error("root_unverified");
  const hash = (v: string | Buffer) =>
    createHash("sha256").update(v).digest("hex");
  const canonical = () => {
    const revision = readRepositoryRevision(getRepository(root).capability);
    if (revision === null) throw new Error("revision_unobserved");
    return {
      commit: revision.revisionIdentity,
      context: hash(readFileSync(join(root, "PROJECT_CONTEXT.md"))),
    };
  };
  const before = canonical();
  const inventory = observeVerificationDockerInventory();
  if (
    inventory === null ||
    inventory.containers.some(
      (c) => !["created", "exited", "dead"].includes(c.state),
    )
  )
    throw new Error("docker_preflight_unconfirmed");
  const selection = readRepositoryAiSelection(root, getModelCatalog().catalog);
  if (selection.status !== "available")
    throw new Error("ai_selection_not_configured");
  const configHash = selection.snapshot.identity;
  const choice: AiSelectionChoice = {
    provider,
    model: provider === "codex" ? "gpt-6.1-sol" : "claude-opus-5-5",
    effort: "medium",
  };
  const permitted = () =>
    hash(JSON.stringify(canonical())) === hash(JSON.stringify(before)) &&
    readRepositoryAiSelection(root, getModelCatalog().catalog).snapshot
      ?.identity === configHash;
  const surface = await readProjectViewData(root);
  const gitUser = readGitUser(verified.capability);
  const principalId =
    gitUser.status === "completed"
      ? createLocalPrincipalId(gitUser.email)
      : null;
  if (!principalId) throw new Error("local_git_user_unavailable");
  const owner = openTaskSession({
    rootCapability: verified.capability,
    projectId: surface.context.projectId,
    principalId,
    authorize: permitted,
  });
  const timing = createReadonlyVerificationTiming();
  const handle = await startWorkbench({
    workingDirectory: root,
    port: 0,
    aiRequests: {
      ...owner,
      start: (request, signal) => owner.start(request, signal),
      observe: (requestId) =>
        timing.observeOwner(() => owner.observe(requestId)),
    },
  });
  let primaryFailure: string | null = null;
  let closeFailure: string | null = null;
  let clientCloseFailure: string | null = null;
  let closeConfirmed = false;
  let timedOut = false;
  let result: AiRequestSnapshot | null = null;
  let acceptedRequestId: string | null = null;
  let client: AiRequests | null = null;
  let clientCleanupUnconfirmed = false;
  let failureStep: "start" | "observe" | "cancel" = "start";
  let transportFailure: ReturnType<typeof projectVerificationTransportFailure> =
    null;
  let cancellationRequested = false;
  let cancellationResultObserved = false;
  let cancellationFailure: string | null = null;
  const classify = (e: unknown) =>
    e instanceof Error && /^[a-z][a-z0-9_]+$/u.test(e.message)
      ? e.message
      : "verification_exception";
  try {
    timing.bind(handle.baseUrl);
    assert.equal(permitted(), true, "selection_or_repository_changed");
    client = await createWorkbenchAiVerificationHttpClient(
      handle.baseUrl,
      timing.client,
    );
    timing.setStage("start");
    const start = await client.start({
      requestId: `request-${randomUUID()}`,
      mode: "read_only_advice",
      workType: null,
      choice,
      prompt:
        "PROJECT_CONTEXT.mdだけを根拠として、現在の状況を一文、残件を一件、次の候補を一件、日本語で簡潔に整理してください。確認できる事実と追加推論を区別し、参照はPROJECT_CONTEXT.mdだけを使ってください。ファイル編集やコマンド実行はしないでください。",
      contextReferences: ["PROJECT_CONTEXT.md"],
      allowedPaths: [],
      workspaceId: null,
    });
    if (start.status !== "accepted" || start.requestId === null)
      throw new Error("verification_start_rejected");
    acceptedRequestId = start.requestId;
    failureStep = "observe";
    timing.setStage("observe");
    const deadline = Date.now() + 10 * 60_000;
    result = await client.observe(start.requestId);
    while (
      ["accepted", "running"].includes(result.status) &&
      Date.now() < deadline
    ) {
      await setTimeout(1500);
      result = await client.observe(start.requestId);
    }
    timedOut = ["accepted", "running"].includes(result.status);
    if (timedOut) {
      failureStep = "cancel";
      timing.setStage("cancel");
      cancellationRequested = true;
      const cancelled = await client.cancel(start.requestId);
      assert.equal(
        cancelled.requestId,
        acceptedRequestId,
        "readonly_result_identity_mismatch",
      );
      result = cancelled;
      cancellationResultObserved = true;
    }
  } catch (error) {
    primaryFailure = classify(error);
    transportFailure = projectVerificationTransportFailure(error);
    clientCleanupUnconfirmed =
      error instanceof Error &&
      (error.message ===
        "workbench_verification_client_process_cleanup_unknown" ||
        (error.message === "workbench_ai_http_start_outcome_unknown" &&
          error.cause !== null &&
          typeof error.cause === "object" &&
          "clientCleanupConfirmed" in error.cause &&
          error.cause.clientCleanupConfirmed === false));
    if (
      error instanceof Error &&
      error.message === "workbench_ai_http_start_outcome_unknown" &&
      error.cause &&
      typeof error.cause === "object" &&
      "requestId" in error.cause &&
      typeof error.cause.requestId === "string"
    )
      acceptedRequestId = error.cause.requestId;
    if (cancellationRequested && !cancellationResultObserved)
      cancellationFailure = "readonly_verification_cancel_unconfirmed";
    if (acceptedRequestId !== null && !cancellationRequested) {
      // 壊れたHTTP経路へ再送せず、同じOwnerのTaskだけを一度取り消す。
      // 元の通信失敗と、取消・回収の結果を別々に保持してからcloseする。
      cancellationRequested = true;
      try {
        timing.setStage("cancel");
        const cancelled = await owner.cancel(acceptedRequestId);
        assert.equal(
          cancelled.requestId,
          acceptedRequestId,
          "readonly_result_identity_mismatch",
        );
        result = cancelled;
        cancellationResultObserved = true;
      } catch {
        cancellationFailure = "readonly_verification_cancel_unconfirmed";
      }
    }
  } finally {
    timing.setStage("close");
    let clientClosed = false;
    try {
      await client?.close?.();
      clientClosed = !clientCleanupUnconfirmed;
    } catch (error) {
      clientCloseFailure = classify(error);
    } finally {
      // 以後HTTP要求は発行しない。Server／Ownerの終了待ちから計測の解除を独立させる。
      timing.dispose();
    }
    try {
      await handle.close();
      closeConfirmed = clientClosed;
    } catch (error) {
      closeFailure = classify(error);
    }
  }
  let projectContextUnchanged: boolean | null = null;
  let revisionUnchanged: boolean | null = null;
  try {
    const after = canonical();
    projectContextUnchanged = before.context === after.context;
    revisionUnchanged = before.commit === after.commit;
  } catch {
    /* 欠測をfalse／不変へ畳まない。 */
  }
  const resources = assessVerificationDockerInventory(
    inventory,
    observeVerificationDockerInventory(),
    result?.cleanupConfirmed === true,
  );
  const passed =
    result?.status === "completed" &&
    result.executionStatus === "completed" &&
    !timedOut &&
    result.cleanupConfirmed === true &&
    (result.recoveryIds?.length ?? 0) === 0 &&
    (result.secondaryFailures?.length ?? 0) === 0 &&
    closeConfirmed &&
    primaryFailure === null &&
    clientCloseFailure === null &&
    closeFailure === null &&
    projectContextUnchanged === true &&
    revisionUnchanged === true &&
    resources.status === "verified";
  console.log(
    JSON.stringify({
      contract: "crdd/workbench-readonly-verification",
      provider,
      selection: choice,
      commit: before.commit,
      baseline: {
        containers: inventory.containers.map((c) => c.id),
        networks: inventory.networks.map((n) => n.id),
      },
      result:
        result === null
          ? null
          : {
              requestId: result.requestId,
              status: result.status,
              reason: result.reason,
              executionStatus: result.executionStatus,
              primaryFailure: result.primaryFailure,
              cleanupConfirmed: result.cleanupConfirmed,
              recoveryIds: result.recoveryIds,
              secondaryFailures: result.secondaryFailures,
              resultCounts: {
                facts: result.facts.length,
                sharedAnalysis: result.sharedAnalysis.length,
                additionalInferences: result.additionalInferences.length,
                nextOptions: result.nextOptions.length,
              },
            },
      timedOut,
      primaryFailure,
      acceptedRequestId,
      failureStep: primaryFailure === null ? null : failureStep,
      transportFailure,
      httpTiming: timing.snapshot(),
      cancellationRequested,
      cancellationResultObserved,
      cancellationFailure,
      clientCloseFailure,
      closeFailure,
      closeConfirmed,
      projectContextUnchanged,
      revisionUnchanged,
      wholeRepositoryUnchangedClaimed: false,
      resources,
      limitedProbePassed: passed,
      fullE2eVerified: false,
      rawProviderOutputReported: false,
    }),
  );
  process.exitCode = passed ? 0 : 2;
}
await main().catch(() => {
  process.stderr.write("readonly_verification_preflight_failed\n");
  process.exitCode = 2;
});
