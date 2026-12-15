/**
 * 合成Workspace試験の段階・境界終了診断を一つの取得器で全量取得する。
 * @responsibility 元stderrの意味を変えず、固定診断を既存の安全な結果へ搬送する。
 * @trace ERB-IT-021
 * @security 生出力・任意本文は保持せず、別Taskの診断を受領しない。
 * @packageDocumentation
 * @level IT
 * @scope 検証専用のHTTP搬送・子Process又は受動診断。実Provider／Dockerの成功は主張しない。
 * @boundary 同じ検証Tool内の要求・観測・終了。Task進行のAuthorityを生成しない。
 */
import type { Writable } from "node:stream";
import { parseDockerTaskRecoveryId } from "@qual-lab/crdd-execution-model";
import {
  isTaskStageRound,
  type ProviderBoundaryDiagnosticNotice,
} from "../../src/lifecycle/validation.ts";
import {
  hasValidSettlementFailure,
  inspectTaskStageDiagnostic,
} from "./task-diagnostic.ts";

type StageEvent = Extract<
  ProviderBoundaryDiagnosticNotice,
  { event: "coordinator_task_stage_observed" }
>;
type BoundaryEvent = Extract<
  ProviderBoundaryDiagnosticNotice,
  { event: "coordinator_provider_boundary_settled" }
>;
type Status = "captured" | "missing" | "invalid" | "collector_unavailable";
let installed = false;
const attemptIdPattern =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
export type RecoveryDiagnosticIdentity = Readonly<{
  provider: "codex" | "claude";
  taskRole: "executor" | "reviewer" | null;
  taskAttempt: number;
  operationId: string;
  recoveryCorrelationId: string | null;
  recoveryId: string;
}>;

/** 診断の本文は最大128階層で読む。文字列中の括弧は深さに含めない。 */
export function parseWorkspaceDiagnosticJson(raw: string) {
  let depth = 0;
  let quoted = false;
  for (let index = 0; index < raw.length; index++) {
    const character = raw[index];
    if (quoted) {
      if (character === "\\") index++;
      else if (character === '"') quoted = false;
    } else if (character === '"') {
      quoted = true;
    } else if (character === "{" || character === "[") {
      if (++depth > 128) return null;
    } else if (character === "}" || character === "]") {
      depth--;
    }
  }
  // 診断は製品の通知だけを読む。曖昧なJSONの拒否規則は入力の受付側が所有する。
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

/**
 * 同Processで一つだけ取得し、Owner終了後に元のwriteへ復元する。
 * @responsibility captureWorkspaceTaskDiagnosticで検証用の要求・観測を搬送する。
 * @trace ERB-IT-021
 * @precondition 呼出し元が同じ検証runの入力と終了処理を所有する。
 * @stimulus captureWorkspaceTaskDiagnosticで検証用の要求・観測を搬送する。
 * @observation 要求・診断の搬送結果と、取得・終了の観測値。
 * @oracle 入力の相関・欠測・失敗を保持し、搬送だけからTask成功を生成しない。
 * @cleanup 購読・子Process等の終了はこの関数又は呼出し元の明示的な終了処理で確認する。
 * @boundary 検証Tool内部の技術搬送。Provider実成功や処置許可は返さない。
 */
export function captureWorkspaceTaskDiagnostic(stream: Writable) {
  const original = stream.write;
  const stageEvents: StageEvent[] = [];
  const boundaryEvents: BoundaryEvent[] = [];
  const initialStatus: Status = installed
    ? "collector_unavailable"
    : "captured";
  let stageStatus: Status = initialStatus;
  let boundaryStatus: Status | "task_history_only" = initialStatus;
  let active = !installed;
  let finished = false;
  /**
   * exactで検証用の要求・観測を搬送する。
   * @responsibility exactで検証用の要求・観測を搬送する。
   * @trace ERB-IT-021
   * @precondition 呼出し元が同じ検証runの入力と終了処理を所有する。
   * @stimulus exactで検証用の要求・観測を搬送する。
   * @observation 要求・診断の搬送結果と、取得・終了の観測値。
   * @oracle 入力の相関・欠測・失敗を保持し、搬送だけからTask成功を生成しない。
   * @cleanup 購読・子Process等の終了はこの関数又は呼出し元の明示的な終了処理で確認する。
   * @boundary 検証Tool内部の技術搬送。Provider実成功や処置許可は返さない。
   */
  const exact = (value: object, keys: string[]) =>
    Object.keys(value).sort().join("\0") === keys.sort().join("\0");
  const intercept = function (
    this: Writable,
    chunk: unknown,
    ...rest: unknown[]
  ) {
    const isBoundary =
      typeof chunk === "string" &&
      chunk.startsWith(
        '[Coordinator lifecycle] {"event":"coordinator_provider_boundary_settled"',
      );
    const isStage =
      typeof chunk === "string" &&
      chunk.startsWith(
        '[Coordinator lifecycle] {"event":"coordinator_task_stage_observed"',
      );
    if (typeof chunk === "string" && (isStage || isBoundary)) {
      try {
        if (!chunk.endsWith("\n") || chunk.slice(0, -1).includes("\n"))
          throw new Error("frame");
        const parsed = parseWorkspaceDiagnosticJson(
          chunk.slice("[Coordinator lifecycle] ".length),
        );
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
          throw new Error("shape");
        const value = parsed as Record<string, unknown>;
        if (isBoundary) {
          const booleanKeys = [
            "providerContainerCreatedObserved",
            "providerProcessStartedObserved",
            "providerProcessCompletionObserved",
            "processTreeTerminationObserved",
            "containersAbsentObserved",
            "networksAbsentObserved",
            "cleanupConfirmed",
          ];
          if (
            !exact(value, [
              "event",
              "provider",
              "taskRole",
              "operationId",
              "taskAttempt",
              "recoveryCorrelationId",
              "recoveryId",
              "primaryFailure",
              "providerProcessExitStatusClass",
              ...booleanKeys,
            ]) ||
            value.event !== "coordinator_provider_boundary_settled" ||
            !["codex", "claude"].includes(value.provider as string) ||
            !["executor", "reviewer"].includes(value.taskRole as string) ||
            !isTaskStageRound(value.taskAttempt) ||
            typeof value.operationId !== "string" ||
            !/^OP-[0-9]{6,}$/u.test(value.operationId) ||
            typeof value.recoveryCorrelationId !== "string" ||
            !attemptIdPattern.test(value.recoveryCorrelationId) ||
            typeof value.recoveryId !== "string" ||
            parseDockerTaskRecoveryId(value.recoveryId) === null ||
            !booleanKeys.every((key) => typeof value[key] === "boolean") ||
            ![
              "zero",
              "one",
              "one_two_six",
              "one_two_seven",
              "other_nonzero",
              "signal",
              "not_observed",
            ].includes(value.providerProcessExitStatusClass as string) ||
            !hasValidSettlementFailure(value)
          )
            throw new Error("boundary_shape");
          const event = Object.freeze({ ...value }) as BoundaryEvent;
          if (
            boundaryEvents.some(
              (old) =>
                old.recoveryId === event.recoveryId ||
                (old.operationId === event.operationId &&
                  old.provider === event.provider &&
                  old.taskRole === event.taskRole &&
                  old.taskAttempt === event.taskAttempt &&
                  old.recoveryCorrelationId === event.recoveryCorrelationId),
            )
          )
            throw new Error("boundary_duplicate");
          boundaryEvents.push(event);
        } else {
          const diagnostic = inspectTaskStageDiagnostic(value.diagnostic);
          if (
            value.event !== "coordinator_task_stage_observed" ||
            !exact(value, [
              "event",
              "provider",
              "taskRole",
              "operationId",
              "taskAttempt",
              "recoveryCorrelationId",
              "diagnostic",
            ]) ||
            !["codex", "claude"].includes(value.provider as string) ||
            !diagnostic ||
            diagnostic.taskRole !== value.taskRole ||
            typeof value.operationId !== "string" ||
            !/^OP-[0-9]{6,}$/u.test(value.operationId) ||
            !isTaskStageRound(value.taskAttempt) ||
            typeof value.recoveryCorrelationId !== "string" ||
            !attemptIdPattern.test(value.recoveryCorrelationId)
          )
            throw new Error("shape");
          const event = Object.freeze({ ...value, diagnostic }) as StageEvent;
          if (
            stageEvents.some(
              (old) =>
                old.operationId === event.operationId &&
                old.provider === event.provider &&
                old.taskRole === event.taskRole &&
                old.taskAttempt === event.taskAttempt &&
                old.recoveryCorrelationId === event.recoveryCorrelationId,
            )
          )
            throw new Error("duplicate");
          stageEvents.push(event);
        }
      } catch {
        if (isBoundary) boundaryStatus = "invalid";
        else stageStatus = "invalid";
      }
    }
    return Reflect.apply(original, this, [chunk, ...rest]);
  } as typeof stream.write;
  if (active) {
    try {
      stream.write = intercept;
      installed = true;
    } catch {
      active = false;
      stageStatus = "collector_unavailable";
      boundaryStatus = "collector_unavailable";
    }
  }
  return {
    available: active,
    finish(
      correlationId: string | null,
      recoveryIds: readonly string[],
      identities: readonly RecoveryDiagnosticIdentity[] = [],
      historyIdentities: readonly Readonly<{
        operationId: string;
        recoveryCorrelationId: string | null;
        recoveryId: string;
      }>[] = [],
      expectedStages = false,
      expectedBoundary = false,
    ) {
      if (finished)
        return {
          closed: false,
          stages: {
            captureStatus: "collector_unavailable",
            events: [],
            closed: false,
          },
          boundary: {
            captureStatus: "collector_unavailable",
            events: [],
            closed: false,
          },
        };
      finished = true;
      let closed = !active;
      if (active) {
        closed = stream.write === intercept;
        if (closed) {
          try {
            stream.write = original;
            closed = stream.write === original;
          } catch {
            closed = false;
          }
        }
        if (closed && stream.write === original) installed = false;
        active = false;
      }
      if (!closed) stageStatus = "invalid";
      if (!closed) boundaryStatus = "invalid";
      let boundaryHistoryOnly = false;
      const matchedBoundaries = boundaryEvents.filter((event) => {
        if (event.recoveryCorrelationId !== correlationId) return false;
        const related = identities.filter(
          (i) => i.recoveryId === event.recoveryId,
        );
        if (related.length)
          return (
            related.length === 1 &&
            related[0]?.operationId === event.operationId &&
            related[0]?.provider === event.provider &&
            related[0]?.taskRole === event.taskRole &&
            related[0]?.taskAttempt === event.taskAttempt &&
            related[0]?.recoveryCorrelationId === event.recoveryCorrelationId &&
            recoveryIds.includes(event.recoveryId)
          );
        // 履歴だけでは役割ごとのProviderを照合できない。従来の組以外は推定しない。
        if (
          event.taskRole === "executor"
            ? event.provider !== "codex"
            : event.provider !== "claude"
        )
          return false;
        // 技術操作の退役後は同じexact回復参照の履歴だけに結合する。
        const history = historyIdentities.filter(
          (i) => i.recoveryId === event.recoveryId,
        );
        if (
          history.length !== 1 ||
          history[0]?.operationId !== event.operationId ||
          history[0]?.recoveryCorrelationId !== event.recoveryCorrelationId
        )
          return false;
        boundaryHistoryOnly = true;
        return true;
      });
      if (
        matchedBoundaries.length !== boundaryEvents.length &&
        boundaryStatus === "captured"
      )
        boundaryStatus = "invalid";
      if (
        !boundaryEvents.length &&
        expectedBoundary &&
        boundaryStatus === "captured"
      )
        boundaryStatus = "missing";
      if (
        matchedBoundaries.length &&
        boundaryHistoryOnly &&
        boundaryStatus === "captured"
      )
        boundaryStatus = "task_history_only";
      const expected = identities.filter(
        (identity) =>
          identity.recoveryCorrelationId === correlationId &&
          identity.taskRole !== null,
      );
      const sameStage = (
        event: StageEvent,
        identity: RecoveryDiagnosticIdentity,
      ) =>
        identity.operationId === event.operationId &&
        identity.provider === event.provider &&
        identity.taskRole === event.taskRole &&
        identity.taskAttempt === event.taskAttempt &&
        identity.recoveryCorrelationId === event.recoveryCorrelationId;
      const matchedStages = stageEvents.filter((event) => {
        return (
          expected.filter((identity) => sameStage(event, identity)).length === 1
        );
      });
      if (
        stageStatus === "captured" &&
        (matchedStages.length !== stageEvents.length ||
          expected.some(
            (identity) => !recoveryIds.includes(identity.recoveryId),
          ))
      )
        stageStatus = "invalid";
      // 完了確認では、同じ試行の保存済み順序と件数を使う。履歴から段階は復元しない。
      if (
        expectedStages &&
        stageStatus === "captured" &&
        (expected.length === 0 ||
          matchedStages.length !== expected.length ||
          !expected.every((identity, index) => {
            const event = matchedStages[index];
            return event !== undefined && sameStage(event, identity);
          }))
      )
        stageStatus = "missing";
      return {
        closed,
        boundary: {
          captureStatus: boundaryStatus,
          events:
            boundaryStatus === "captured" ||
            boundaryStatus === "task_history_only"
              ? matchedBoundaries
              : [],
          closed,
        },
        stages: {
          captureStatus: stageStatus,
          events: stageStatus === "captured" ? matchedStages : [],
          closed,
        },
      };
    },
  };
}
