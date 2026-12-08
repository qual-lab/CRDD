/**
 * Workbench合成診断の最初のCodex説明文だけを、元結果を変えず確認する。
 * @packageDocumentation
 * @responsibility 試験Process限定の観測・本文検査・終了後破棄を所有する。
 * @trace ERB-IT-002
 * @boundary 製品APIではない。Module計測付き診断で、通常E2Eの成立根拠にしない。
 */
import { mock } from "node:test";
import { extractProviderResult } from "../../../ai-adapter/tests/support/ai-adapter-test.ts";
import * as original from "@qual-lab/crdd-ai-adapter";
import {
  type ProviderResultInput,
  type ProviderResultParseResult,
  parseExecutionContent,
} from "../../../ai-adapter/src/provider/result.ts";

type Parser = (input: ProviderResultInput) => ProviderResultParseResult;
type Dependencies = Readonly<{
  normalize: Parser;
  parse: typeof extractProviderResult;
  secret: (relativePath: string | null, value: string | Uint8Array) => boolean;
}>;
type SettledStage = Readonly<{
  provider: unknown;
  taskRole: unknown;
  round: unknown;
  recoveryId: unknown;
}>;
type BoundaryMatch = ReturnType<
  typeof import("../../../coordinator/tests/support/work-attempt-boundary-observation.ts").createWorkAttemptBoundaryObservation
>["matches"];
type TrialReport = {
  instrumentedDiagnostic?: unknown;
  sourceUnchanged?: unknown;
  resources?: { status?: unknown };
  resultWriteFailure?: unknown;
  cancellationRequested?: unknown;
  signalListenerCleanupUnconfirmed?: unknown;
  fixtureRootsRemoved?: unknown;
  fixtureCleanupFailures?: unknown;
  fixtureRemovalGates?: {
    mode?: unknown;
    eligible?: unknown;
    reason?: unknown;
    terminalVerified?: unknown;
    recoveryId?: unknown;
  }[];
  results?: {
    mode: unknown;
    closeConfirmed: unknown;
    runtimeClean: unknown;
    workspaceClean: unknown;
    attemptStatus: unknown;
    attemptOutcome: unknown;
    recoveryId?: unknown;
    splitAttempt?: {
      taskId?: unknown;
      attemptId?: unknown;
      workspaceId?: unknown;
    };
    completion?: {
      status?: unknown;
      taskId?: unknown;
      attemptId?: unknown;
      workspaceId?: unknown;
      outcome?: unknown;
      launchGeneration?: unknown;
      operationId?: unknown;
      stageCount?: unknown;
      settlements?: SettledStage[];
    };
  }[];
};

/** 元関数を一回だけ呼び、検査済み説明文一件だけをTask終了まで保持する。
 * @trace ERB-IT-002
 * @effect 構築・観測はメモリのみ。finishの明示呼出しだけが表示を試みる。
 * @failure 観測故障は元return／例外を変えず、表示だけ拒否する。
 */
export function createTaskSummaryObservation(dependencies: Dependencies) {
  let candidate: string | null = null;
  let reason = "summary_missing";
  let invalid = false;
  let finished = false;
  const calls: string[] = [];
  const wrapped = (
    input: ProviderResultInput,
    resolved?: ProviderResultParseResult,
  ): ProviderResultParseResult => {
    let result: ProviderResultParseResult;
    try {
      result = resolved ?? dependencies.normalize(input);
    } catch (error) {
      invalid = true;
      candidate = null;
      throw error;
    }
    try {
      if (result.status !== "confirmed") {
        invalid = true;
        candidate = null;
        return result;
      }
      if (input.purpose !== "task") return result;
      if (finished || calls.length >= 4)
        throw Error("summary_call_sequence_invalid");
      calls.push(`${input.provider}:${input.taskRole}`);
      if (calls.length !== 1) return result;
      if (
        input.provider !== "codex" ||
        input.taskRole !== "executor" ||
        result.status !== "confirmed"
      )
        throw Error("summary_first_call_invalid");
      const parsed = dependencies.parse({
        provider: "codex",
        purpose: "task",
        taskRole: "executor",
        raw: input.raw as string,
      });
      if (
        parsed.status !== "confirmed" ||
        !parsed.value ||
        typeof parsed.value !== "object"
      )
        throw Error("summary_parse_unconfirmed");
      const descriptor = Object.getOwnPropertyDescriptor(
        parsed.value,
        "summary",
      );
      const text: unknown =
        descriptor && "value" in descriptor ? descriptor.value : null;
      if (
        typeof text !== "string" ||
        text.length === 0 ||
        /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text) ||
        /(?:^|[\s"'`(])(?:[a-zA-Z]:[\\/]|\/|~[\\/]|\\\\|\.\.[\\/])|https?:\/\//u.test(
          text,
        ) ||
        dependencies.secret("summary.txt", text) !== false
      )
        throw Error("summary_text_rejected");
      candidate = text;
      reason = "summary_captured";
    } catch {
      invalid = true;
      candidate = null;
      reason = "summary_inspection_rejected";
    }
    return result;
  };
  return {
    wrapped,
    /** 外側の単一Task終了と順序を確認して一回だけ表示する。本文は返さない。
     * @trace ERB-IT-002
     * @effect 許可したdisplay一回だけ。結果・Fileには本文を含めない。
     */
    finish(
      report: unknown,
      display: (text: string) => void,
      matchesBoundary: BoundaryMatch,
    ) {
      if (finished)
        return { displayed: false, reason: "summary_already_finished" };
      finished = true;
      try {
        if (invalid || candidate === null) return { displayed: false, reason };
        const value = report as TrialReport;
        const rows = value?.results;
        if (
          !Array.isArray(rows) ||
          rows.length !== 1 ||
          value.instrumentedDiagnostic !== true ||
          value.sourceUnchanged !== true ||
          value.resources?.status !== "verified" ||
          value.resultWriteFailure !== undefined ||
          value.cancellationRequested !== undefined ||
          value.signalListenerCleanupUnconfirmed !== undefined
        )
          throw Error("summary_outer_result_invalid");
        const gates = value.fixtureRemovalGates;
        const failures = value.fixtureCleanupFailures;
        if (
          !Array.isArray(gates) ||
          gates.length !== 1 ||
          gates[0]?.mode !== "direct" ||
          gates[0].terminalVerified !== true ||
          gates[0].recoveryId !== undefined ||
          typeof gates[0].eligible !== "boolean" ||
          gates[0].reason !==
            (gates[0].eligible
              ? "fixture_closed_and_unreferenced"
              : "fixture_cleanup_unconfirmed") ||
          typeof value.fixtureRootsRemoved !== "boolean" ||
          !Array.isArray(failures) ||
          (value.fixtureRootsRemoved
            ? !gates[0].eligible || failures.length !== 0
            : failures.length !== 1 ||
              failures[0] !== "direct_fixture_removal_failed")
        )
          throw Error("summary_fixture_disposition_unconfirmed");
        const row = rows[0];
        const attempt = row?.splitAttempt;
        const completion = row?.completion;
        if (
          row?.mode !== "direct" ||
          row.closeConfirmed !== true ||
          row.runtimeClean !== true ||
          row.workspaceClean !== true ||
          row.attemptStatus !== "terminal" ||
          (row.attemptOutcome !== "completed" &&
            row.attemptOutcome !== "failed") ||
          row.recoveryId !== undefined ||
          !attempt ||
          typeof attempt.taskId !== "string" ||
          !attempt.taskId ||
          typeof attempt.attemptId !== "string" ||
          !attempt.attemptId ||
          attempt.workspaceId !== "direct" ||
          completion?.status !== "settled" ||
          completion.taskId !== attempt.taskId ||
          completion.attemptId !== attempt.attemptId ||
          completion.workspaceId !== attempt.workspaceId ||
          completion.outcome !== row.attemptOutcome ||
          typeof completion.launchGeneration !== "string" ||
          !completion.launchGeneration
        )
          throw Error("summary_task_unsettled");
        const stages = completion.settlements;
        if (
          !Array.isArray(stages) ||
          ![2, 4].includes(stages.length) ||
          stages.length !== completion.stageCount ||
          typeof completion.operationId !== "string"
        )
          throw Error("summary_stages_unconfirmed");
        const expected = stages.map((_, i) =>
          i % 2 === 0 ? "codex:executor" : "claude:reviewer",
        );
        if (JSON.stringify(calls) !== JSON.stringify(expected))
          throw Error("summary_sequence_mismatch");
        const required = stages.map<Parameters<BoundaryMatch>[1][number]>(
          (stage, i) => {
            const provider = i % 2 === 0 ? "codex" : "claude";
            const taskRole = i % 2 === 0 ? "executor" : "reviewer";
            if (
              !stage ||
              stage.provider !== provider ||
              stage.taskRole !== taskRole ||
              stage.round !== Math.floor(i / 2) ||
              typeof stage.recoveryId !== "string"
            )
              throw Error("summary_identity_or_cleanup_invalid");
            return { provider, taskRole, recoveryId: stage.recoveryId };
          },
        );
        if (!matchesBoundary(completion.operationId, required))
          throw Error("summary_identity_or_cleanup_invalid");
        display(candidate);
        return {
          displayed: true,
          reason: "summary_displayed_after_task_close",
        };
      } catch {
        return {
          displayed: false,
          reason: "summary_display_or_correlation_unconfirmed",
        };
      } finally {
        candidate = null;
      }
    },
    clear() {
      candidate = null;
      finished = true;
    },
  };
}

/** consumer import前に試験Module観測を設置する。復元の終点は専用子Process終了。
 * @trace ERB-IT-002
 * @effect このProcessのModule参照だけを計測する。製品Fileは変更しない。
 */
export function installTaskSummaryObservation(secret: Dependencies["secret"]) {
  const observation = createTaskSummaryObservation({
    normalize: parseExecutionContent,
    parse: extractProviderResult,
    secret,
  });
  const replacement = mock.module(
    new URL(import.meta.resolve("@qual-lab/crdd-ai-adapter")).href,
    {
      namedExports: {
        ...original,
        parseProviderResult: (
          plan: original.ExecutionPlan,
          output: Readonly<{
            stdout: string;
            stderr: string;
            exitCode: number | null;
          }>,
          detail?: "with_review_summary",
        ) => {
          const resolved = detail
            ? original.parseProviderResult(plan, output, detail)
            : original.parseProviderResult(plan, output);
          if (plan.status === "ready")
            observation.wrapped(
              {
                ...plan.plan.resultContext,
                raw: output.stdout,
              } as ProviderResultInput,
              resolved,
            );
          return resolved;
        },
      },
    },
  );
  return {
    finish: observation.finish,
    close() {
      observation.clear();
      replacement.restore();
    },
  };
}
