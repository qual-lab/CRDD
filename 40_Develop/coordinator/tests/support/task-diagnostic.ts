/**
 * 検証ツールが読み戻すTask診断JSONを検査する。
 * @packageDocumentation
 * @responsibility 未信頼の診断だけを捕捉し、既存の診断組立てへ渡す。
 * @trace ERB-IT-021
 * @boundary 検証用のJSON受入。本番Sourceからは参照しない。下位の診断値域の詳細はExecutor・AI Adapterの試験が所有する。
 */
import type { PrimaryFailureDiagnostic } from "@qual-lab/crdd-executor";
import {
  createTaskStageDiagnostic,
  snapshotPlainRecord,
} from "../../src/lifecycle/validation.ts";

/**
 * Executorの公開一次失敗診断が持つ必須field。
 * @responsibility Coordinatorが通知へそのまま載せる公開型の外形だけを表す。
 * @trace ERB-IT-021
 */
const PRIMARY_FAILURE_KEYS = [
  "purpose",
  "stage",
  "reason",
  "exceptionCode",
  "commandHandleObtained",
  "responseObserved",
  "receiptRecorded",
  "commandObservation",
] as const satisfies readonly (keyof PrimaryFailureDiagnostic)[];

/**
 * Executorの公開一次失敗診断が持ち得る任意field。
 * @responsibility 公開型の任意fieldだけを許し、それ以外の本文を受け付けない。
 * @trace ERB-IT-021
 */
const PRIMARY_FAILURE_OPTIONAL_KEYS = [
  "isolationFailure",
  "authenticationStatus",
  "claudeFailureOutput",
] as const satisfies readonly (keyof PrimaryFailureDiagnostic)[];

/**
 * Docker Isolationの公開停止点が持つfield。
 * @responsibility 一次失敗に含まれる下位停止点の外形だけを表す。
 * @trace ERB-IT-021
 */
const ISOLATION_FAILURE_KEYS = [
  "stepKey",
  "stage",
  "reason",
  "notification",
  "commandHandleObtained",
  "responseObserved",
  "exceptionCode",
  "kind",
] as const satisfies readonly (keyof NonNullable<
  PrimaryFailureDiagnostic["isolationFailure"]
>)[];

/**
 * 固定語彙として扱える非秘密の識別子かを判定する。
 * @responsibility 自由文・Path・本文を固定語彙として受け付けない。
 * @trace ERB-IT-021
 */
function isToken(value: unknown): value is string {
  return typeof value === "string" && /^[a-z][a-z0-9_]{0,159}$/iu.test(value);
}

/**
 * JSON由来の値が閉じたfield集合を持つ通常objectかを判定する。
 * @responsibility 必須fieldの欠測と、宣言外fieldの混入を区別せず拒否する。
 * @trace ERB-IT-021
 */
function hasClosedKeys(
  value: unknown,
  required: readonly string[],
  optional: readonly string[] = [],
): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return (
    required.every((key) => keys.includes(key)) &&
    keys.every((key) => required.includes(key) || optional.includes(key))
  );
}

/**
 * Coordinatorが発行する境界終了通知の一次失敗投影を検査する。
 * @responsibility Executorの公開一次失敗診断を、固定語彙・真偽値・件数だけの外形として受け付ける。
 * @trace ERB-IT-021
 * @precondition 利用側がJSONと通知の外形を確認済みである。
 * @boundary 境界終了通知と下位の固定診断。通知内の既存診断を変換しない。理由語彙の閉集合はExecutorの試験が所有する。
 */
export function hasValidSettlementFailure(event: Record<string, unknown>) {
  if (event.event !== "coordinator_provider_boundary_settled") return false;
  if (!Object.hasOwn(event, "primaryFailure")) return true;
  const failure = event.primaryFailure;
  if (failure === null) return true;
  if (
    !hasClosedKeys(failure, PRIMARY_FAILURE_KEYS, PRIMARY_FAILURE_OPTIONAL_KEYS)
  )
    return false;
  const observation = failure.commandObservation;
  const isolation = failure.isolationFailure;
  return (
    (failure.purpose === null || isToken(failure.purpose)) &&
    isToken(failure.stage) &&
    isToken(failure.reason) &&
    (failure.exceptionCode === null || isToken(failure.exceptionCode)) &&
    typeof failure.commandHandleObtained === "boolean" &&
    typeof failure.responseObserved === "boolean" &&
    typeof failure.receiptRecorded === "boolean" &&
    (!failure.responseObserved || failure.commandHandleObtained) &&
    (observation === null ||
      (hasClosedKeys(observation, ["exitCode", "stdoutBytes", "stderrBytes"]) &&
        failure.responseObserved === true &&
        (observation.exitCode === null ||
          (Number.isSafeInteger(observation.exitCode) &&
            (observation.exitCode as number) >= 0)) &&
        [observation.stdoutBytes, observation.stderrBytes].every(
          (count) => Number.isSafeInteger(count) && (count as number) >= 0,
        ))) &&
    (!Object.hasOwn(failure, "isolationFailure") ||
      isolation === null ||
      (hasClosedKeys(isolation, ISOLATION_FAILURE_KEYS) &&
        (isolation.stepKey === null || isToken(isolation.stepKey)) &&
        isToken(isolation.stage) &&
        isToken(isolation.reason) &&
        isToken(isolation.kind) &&
        (isolation.notification === null || isToken(isolation.notification)) &&
        (isolation.exceptionCode === null ||
          isToken(isolation.exceptionCode)) &&
        typeof isolation.commandHandleObtained === "boolean" &&
        typeof isolation.responseObserved === "boolean")) &&
    (!Object.hasOwn(failure, "authenticationStatus") ||
      isToken(failure.authenticationStatus)) &&
    (!Object.hasOwn(failure, "claudeFailureOutput") ||
      isToken(failure.claudeFailureOutput))
  );
}

/**
 * Provider実行観測を、本文を含まない閉じた値として捕捉する。
 * @responsibility 固定語彙・真偽値・非負件数だけを受け付け、Path・Command・本文を診断へ通さない。
 * @trace ERB-IT-021
 * @boundary Provider固有のfield集合と件数相関はAI Adapterの試験が所有する。
 */
function captureExecutionObservation(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const prototype = Object.getPrototypeOf(raw);
  if (prototype !== Object.prototype && prototype !== null) return null;
  const entries = Object.entries(raw);
  if (
    entries.length === 0 ||
    !entries.every(
      ([key, value]) =>
        /^[a-z][A-Za-z0-9]{0,63}$/u.test(key) &&
        (typeof value === "boolean" ||
          (Number.isSafeInteger(value) && (value as number) >= 0) ||
          isToken(value)),
    )
  )
    return null;
  return Object.freeze(Object.fromEntries(entries));
}

/**
 * Executor段階診断の未検査fieldを捕捉する。
 * @responsibility Provider観測の検査を型付き本番結果から分離する。
 * @trace ERB-IT-021
 * @input JSON由来の未知値。
 * @returns 組立て用の入力又はnull。
 * @precondition 実行許可やTask状態を変更しない。
 * @postcondition 未知fieldと動的値を受け付けない。
 * @effect N/A: 値検査だけ。
 * @failure 欠測・不正観測はnull。
 * @invariant 旧観測の欠測を補完しない。
 * @boundary 検証JSONと診断組立ての間。
 * @security 本文・Pathを診断に追加しない。
 * @concurrency N/A: 同期処理。
 */
function captureExecutorStageDiagnostic(raw: unknown) {
  const value = snapshotPlainRecord(
    raw,
    new Set(["reportedPathCount", "providerExecutionObservation"]),
  );
  if (!value) return null;
  const observation =
    value.providerExecutionObservation === null
      ? null
      : captureExecutionObservation(value.providerExecutionObservation);
  if (value.providerExecutionObservation !== null && !observation) return null;
  return {
    reportedPathCount: value.reportedPathCount,
    providerExecutionObservation: observation,
  };
}

/** Task段階の診断JSONを捕捉し、件数と判断の相関を既存Ownerへ委ねる。
 * @responsibility 不正JSONを型付き本番診断として扱わない。
 * @trace ERB-IT-021
 */
export function inspectTaskStageDiagnostic(raw: unknown) {
  const executor = snapshotPlainRecord(raw, new Set(["taskRole", "result"]));
  if (executor?.taskRole === "executor") {
    const value = captureExecutorStageDiagnostic(executor.result);
    return value
      ? createTaskStageDiagnostic({ taskRole: "executor", result: value })
      : null;
  }
  const reviewer = snapshotPlainRecord(
    raw,
    new Set(["taskRole", "decision", "findingCount", "categoryCounts"]),
  );
  return reviewer?.taskRole === "reviewer"
    ? createTaskStageDiagnostic({
        taskRole: "reviewer",
        decision: reviewer.decision,
        findingCount: reviewer.findingCount,
        categoryCounts: reviewer.categoryCounts,
      })
    : null;
}
