/**
 * 実行要求と公開状態の値契約を、副作用なしで扱う。
 * @responsibility 入力の捕捉・機密検査と、状態・公開結果の組立て及び整合確認。
 * @trace ARCH-000010
 * @trace ARCH-000014
 * @trace ARCH-000015
 */

import { createHash } from "node:crypto";
import { types } from "node:util";
import {
  workAttemptExecutionFailureReasons,
  isResourceId,
} from "@qual-lab/crdd-execution-model";
import type {
  AttemptDiagnosticNotice,
  CompletionResult,
} from "@qual-lab/crdd-executor";

/**
 * own Data Valueを決定する。
 *
 * @responsibility own Data Valueの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input value: unknown、key: string
 * @returns unknownを返す。
 * @precondition 「value: unknown、key: string」がownDataValueの入力契約を満たす。
 * @postcondition ownDataValueの責務を完了した結果だけを返す。
 * @effect N/A: ownDataValueは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure ownDataValueは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant ownDataValueは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security ownDataValueはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: ownDataValueは共有非同期状態を持たない同期処理である。
 */
export function ownDataValue(value: unknown, key: string): unknown {
  if (!value || typeof value !== "object") return undefined;
  try {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor && "value" in descriptor ? descriptor.value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 試行結果へ現在公開されるDocker起動・実行・取消の固定理由。
 *
 * 発行元はDocker Isolationの起動処理、Executorの実行・取消とExecution Modelの完了理由で、
 * 作業領域の試行はDocker起動の理由をこの集合で閉じる。保存済み記録はExecution Modelが自身の集合で検査する。
 */
export const coordinatorTaskPublicReasons = Object.freeze([
  "docker_environment_start_input_invalid",
  "docker_environment_start_boundary_unconfirmed",
  "docker_environment_start_observation_unknown",
  "docker_environment_start_unavailable",
  "docker_environment_start_request_unconfirmed",
  "docker_environment_start_timeout",
  "docker_environment_start_cancelled",
  "docker_environment_start_cleanup_unconfirmed",
  ...workAttemptExecutionFailureReasons,
  "executor_provider_home_lock_unavailable",
  "provider_cancellation_grace_exceeded",
  "provider_cancellation_requested",
  "provider_operation_cancelled",
] as const);

/**
 * Provider境界の設定と終了後の診断を表す。
 *
 * @responsibility 設定、一次失敗と清掃観測を区別して搬送する。
 * @trace ARCH-000008
 * @shape configuredとsettledの固定Event集合。
 * @invariant 設定や診断をEffect成立の根拠へ変換しない。
 * @boundary Runtimeから受動診断の利用側への搬送。
 * @security 秘密値、Pathや生出力を含めない。
 * @compatibility 診断失敗で処理結果を変更しない。
 */
export type ProviderBoundaryDiagnosticNotice =
  | Readonly<{
      event: "coordinator_task_stage_observed";
      taskRole: "executor" | "reviewer";
      provider: "codex" | "claude";
      operationId: string;
      taskAttempt: number;
      recoveryCorrelationId: string | null;
      diagnostic: TaskStageDiagnostic;
    }>
  | (AttemptDiagnosticNotice &
      Readonly<{
        taskAttempt: number | null;
        recoveryCorrelationId: string | null;
      }>);

/** 最初の編集・レビューを0とする試行内の周回番号。 @trace ARCH-000015 */
export function isTaskStageRound(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** Executor段階の非秘密診断。判定条件・実行許可・保存状態を所有しない。
 * @responsibility 申告Path件数と既存の型付き実行観測を保持する。
 * @trace ERB-IT-021
 */
type ExecutorStageResultDiagnostic = Readonly<{
  reportedPathCount: number | null;
  providerExecutionObservation: CompletionResult<"attempt">["providerExecutionObservation"];
}>;

/** 各試行の申告Path件数・実行観測又はレビュー分類だけを表す受動診断。
 * @responsibility 本文・Pathを複製せず、初回と限定是正の観測を分離する。
 * @trace ERB-IT-021
 */
export type TaskStageDiagnostic =
  | Readonly<{
      taskRole: "executor";
      result: ExecutorStageResultDiagnostic;
    }>
  | Readonly<{
      taskRole: "reviewer";
      decision: "approved" | "changes_requested";
      findingCount: number;
      categoryCounts: readonly number[];
    }>;

/** 段階診断の閉じたfieldと件数相関を検査する。採否・Authorityは変更しない。
 * @responsibility 自由文、余分field、欠測を成功観測へ変換しない。
 * @trace ERB-IT-021
 */
export function createTaskStageDiagnostic(
  raw:
    | Readonly<{
        taskRole: "executor";
        result: Parameters<typeof createExecutorStageResultDiagnostic>[0];
      }>
    | Readonly<{
        taskRole: "reviewer";
        decision: unknown;
        findingCount: unknown;
        categoryCounts: unknown;
      }>,
): TaskStageDiagnostic | null {
  const executor = snapshotPlainRecord(raw, new Set(["taskRole", "result"]));
  if (executor?.taskRole === "executor" && raw.taskRole === "executor") {
    const result = createExecutorStageResultDiagnostic(raw.result);
    return result ? Object.freeze({ taskRole: "executor", result }) : null;
  }
  const reviewer = snapshotPlainRecord(
    raw,
    new Set(["taskRole", "decision", "findingCount", "categoryCounts"]),
  );
  if (
    reviewer?.taskRole !== "reviewer" ||
    !["approved", "changes_requested"].includes(reviewer.decision as string) ||
    !Number.isSafeInteger(reviewer.findingCount) ||
    (reviewer.findingCount as number) < 0
  )
    return null;
  const counts = snapshotPlainArray<unknown>(reviewer.categoryCounts, 4);
  if (
    counts.status !== "ok" ||
    counts.value.length !== 4 ||
    !counts.value.every((n) => Number.isSafeInteger(n) && (n as number) >= 0)
  )
    return null;
  const categoryCounts = counts.value as number[];
  const total = categoryCounts.reduce((a, b) => a + b, 0);
  if (
    !Number.isSafeInteger(total) ||
    total !== reviewer.findingCount ||
    (reviewer.decision === "approved") !== (reviewer.findingCount === 0)
  )
    return null;
  return Object.freeze({
    taskRole: "reviewer",
    decision: reviewer.decision as "approved" | "changes_requested",
    findingCount: reviewer.findingCount as number,
    categoryCounts: Object.freeze([...categoryCounts]),
  });
}

/** 申告件数を検査し、型付き実行観測を本文・Path・余分fieldなしで渡す。
 * @responsibility Executor段階診断の値境界を所有する。
 * @trace ERB-IT-021
 */
function createExecutorStageResultDiagnostic(
  raw: Readonly<{
    reportedPathCount: unknown;
    providerExecutionObservation: CompletionResult<"attempt">["providerExecutionObservation"];
  }>,
): ExecutorStageResultDiagnostic | null {
  const value = snapshotPlainRecord(
    raw,
    new Set(["reportedPathCount", "providerExecutionObservation"]),
  );
  if (!value) return null;
  const count = value.reportedPathCount;
  if (
    count !== null &&
    (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0)
  )
    return null;
  return Object.freeze({
    reportedPathCount: count,
    providerExecutionObservation: raw.providerExecutionObservation,
  });
}

/**
 * Plain Containerかを判定する。
 *
 * @responsibility Plain Containerの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns value is objectを返す。
 * @precondition 「value: unknown」がisPlainContainerの入力契約を満たす。
 * @postcondition isPlainContainerの責務を完了した結果だけを返す。
 * @effect N/A: isPlainContainerは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure isPlainContainerは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant isPlainContainerは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security isPlainContainerはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: isPlainContainerは共有非同期状態を持たない同期処理である。
 */
export function isPlainContainer(value: unknown): value is object {
  try {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      types.isProxy(value)
    )
      return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  } catch {
    return false;
  }
}

/**
 * 既存の要求相関用IDを同じ区切り・桁数で生成する。
 * @responsibility prefixと入力順、NUL区切り、SHA-256先頭40桁の保存契約を維持する。
 * @trace ARCH-000004
 * @input 既存の用途prefixと順序付き識別値。
 * @returns 既存形式の相関ID。Authorityではない。
 * @effect なし。入力だけをHash化する。
 * @invariant 区切り方式やUnicodeの正規化を変更しない。
 * @boundary Coordinator内部のIdentity値契約。
 */
export function createCoordinatorStableId(
  prefix: string,
  parts: readonly string[],
): string {
  return `${prefix}-${createHash("sha256").update(parts.join("\0")).digest("hex").slice(0, 40)}`;
}

/**
 * 既存の要求内容をSHA-256の全64桁で照合する。
 * @responsibility 相関IDの切詰めと内容Hashを混同しない。
 * @trace ARCH-000004
 * @input 呼出しOwnerが既存規則で構成した本文。
 * @returns 小文字16進64桁のHash。
 * @effect なし。保存・認可・外部実行は行わない。
 * @boundary Coordinator内部の内容照合。
 */
export function hashCoordinatorContent(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

/**
 * Identityが有効か判定する。
 *
 * @responsibility Identityの有効条件、拒否条件、判定結果境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns 共有Identityの形式が成立した場合だけ文字列へ型を絞る。
 * @precondition 「value: unknown」がvalidIdentityの入力契約を満たす。
 * @postcondition validIdentityの責務を完了した結果だけを返す。
 * @effect N/A: validIdentityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: validIdentityは独自の失敗分岐を所有しない。
 * @invariant validIdentityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: validIdentityはProcess内の同一Subsystemで完結する。
 * @security N/A: validIdentityはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: validIdentityは共有非同期状態を持たない同期処理である。
 */
const validIdentity = isResourceId;

export { validIdentity };

/**
 * Coordinator 回復 Identityかを判定する。
 *
 * @responsibility Coordinator 回復 Identityの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns value is stringを返す。
 * @precondition 「value: unknown」がisCoordinatorRecoveryIdentityの入力契約を満たす。
 * @postcondition isCoordinatorRecoveryIdentityの責務を完了した結果だけを返す。
 * @effect N/A: isCoordinatorRecoveryIdentityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isCoordinatorRecoveryIdentityは独自の失敗分岐を所有しない。
 * @invariant isCoordinatorRecoveryIdentityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isCoordinatorRecoveryIdentityはProcess内の同一Subsystemで完結する。
 * @security N/A: isCoordinatorRecoveryIdentityはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: isCoordinatorRecoveryIdentityは共有非同期状態を持たない同期処理である。
 */
export function isCoordinatorRecoveryIdentity(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 512 &&
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(value)
  );
}

/**
 * 検証済みRepository Rootの保存Bindingを得る。
 * @responsibility 従来のstable(binding, root)と同じbyte列・長さを保つ。
 * @trace ARCH-000004
 * @input 検証済みのexact Root文字列。
 * @returns 既存形式のbinding ID。
 * @precondition 呼出側が今回要求の入力範囲を確定している。
 * @postcondition 確認できた値だけを返し、観測不能を成功へ変換しない。
 * @effect N/A: 純粋計算だけ。
 * @failure N/A: 固定文字列をHash化する。
 * @invariant 現在状態と履歴の観測を独立保持する。
 * @boundary Coordinator活動Ownerと内部Consumer。
 * @security 資格、内部Pathと保存Bindingを公開しない。
 * @concurrency 一回の要求を同期観測し、共有Cacheを持たない。
 */
export function deriveCoordinatorRepositoryBindingId(root: string): string {
  return `binding-${createHash("sha256").update(root).digest("hex").slice(0, 40)}`;
}

const executionAbortedGetter = Object.getOwnPropertyDescriptor(
  AbortSignal.prototype,
  "aborted",
)?.get;

/**
 * 実行・認証操作の取消値を組込みgetterだけで読む。
 * @responsibility APIと直接呼出しの双方で偽Signal・accessor実行を拒否する。
 * @trace ARCH-000010
 * @input signal: 任意の取消入力又は省略。
 * @returns 取消boolean、不正時null。省略はfalse。
 * @precondition N/A: 利用者定義Propertyを評価する前に呼ぶ。
 * @postcondition 入力のProxy／getterを実行しない。
 * @effect N/A: 局所値の検査だけ。
 * @failure brand・prototype・descriptor不正はnull。
 * @invariant 不正値を未取消へ丸めない。
 * @boundary 公開入力と実行Lifecycleの取消観測。
 * @security 偽のprototypeだけではAbortSignalとして受理しない。
 * @concurrency 待機後も同じ組込みgetterで現在値を読む。
 */
export function readExecutionCancellation(signal: unknown): boolean | null {
  if (signal === undefined) return false;
  if (
    !signal ||
    typeof signal !== "object" ||
    types.isProxy(signal) ||
    Object.getPrototypeOf(signal) !== AbortSignal.prototype ||
    Object.getOwnPropertyDescriptor(signal, "aborted") !== undefined ||
    !executionAbortedGetter
  )
    return null;
  try {
    return executionAbortedGetter.call(signal) as boolean;
  } catch {
    return null;
  }
}

/**
 * 入力JSON値をdata descriptorだけから独立コピーする。
 * @responsibility 保存codecに依存せず、既存入力の型・深度・未知実行Property拒否を維持する。
 * @trace ARCH-000014
 * @input value: 未信頼値、depth: 内部再帰位置。
 * @returns 入力と参照を共有しないJSON値。
 * @effect N/A: 入力観測と局所コピーだけ。
 * @failure Proxy、accessor、symbol、不正数、深度超過は例外。
 * @boundary Coordinatorの入力捕捉。保存SchemaやHashを生成しない。
 * @security getterやtoJSONを実行しない。
 */
export function snapshotJsonValue(value: unknown, depth = 0): unknown {
  if (depth > 32 || types.isProxy(value)) throw new Error("input_json_invalid");
  if (value === null || typeof value === "boolean" || typeof value === "string")
    return value;
  if (typeof value === "number" && Number.isSafeInteger(value))
    return Object.is(value, -0) ? 0 : value;
  if (!value || typeof value !== "object")
    throw new Error("input_json_invalid");
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(descriptors);
  if (
    keys.some((key) => typeof key !== "string") ||
    Object.values(descriptors).some(
      (descriptor) => !Object.hasOwn(descriptor, "value"),
    )
  )
    throw new Error("input_json_invalid");
  if (Array.isArray(value)) {
    const length = descriptors.length?.value;
    if (!Number.isSafeInteger(length) || keys.length !== length + 1)
      throw new Error("input_json_invalid");
    return Array.from({ length }, (_, index) => {
      const item = descriptors[String(index)];
      if (!item) throw new Error("input_json_invalid");
      return snapshotJsonValue(item.value, depth + 1);
    });
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null)
    throw new Error("input_json_invalid");
  return Object.fromEntries(
    Object.keys(descriptors)
      .sort()
      .map((key) => [
        key,
        snapshotJsonValue(descriptors[key]?.value, depth + 1),
      ]),
  );
}

/**
 * HostのFilesystemを参照せずRepository相対Pathを正規化する。
 *
 * @responsibility Repository Relative Pathの入力検証、正規化規則、不正値の拒否境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns string | nullを返す。
 * @precondition 「value: unknown」がnormalizeRepositoryRelativePathの入力契約を満たす。
 * @postcondition normalizeRepositoryRelativePathの責務を完了した結果だけを返す。
 * @effect N/A: normalizeRepositoryRelativePathは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: normalizeRepositoryRelativePathは独自の失敗分岐を所有しない。
 * @invariant normalizeRepositoryRelativePathは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: normalizeRepositoryRelativePathはProcess内の同一Subsystemで完結する。
 * @security N/A: normalizeRepositoryRelativePathはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: normalizeRepositoryRelativePathは共有非同期状態を持たない同期処理である。
 */
export function normalizeRepositoryRelativePath(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    /[\u0000-\u001f\u007f]/u.test(value)
  )
    return null;
  const normalized = value.replaceAll("\\", "/");
  if (
    normalized.startsWith("/") ||
    /^[A-Za-z]:($|\/)/u.test(normalized) ||
    normalized
      .split("/")
      .some((segment) => segment === "" || segment === "." || segment === "..")
  )
    return null;
  return normalized;
}

/**
 * repository Path Withinを決定する。
 *
 * @responsibility repository Path Withinの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input candidate: string、roots: readonly string[]
 * @returns repositoryPathWithinの計算結果を返す。
 * @precondition 「candidate: string、roots: readonly string[]」がrepositoryPathWithinの入力契約を満たす。
 * @postcondition repositoryPathWithinの責務を完了した結果だけを返す。
 * @effect N/A: repositoryPathWithinは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: repositoryPathWithinは独自の失敗分岐を所有しない。
 * @invariant repositoryPathWithinは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: repositoryPathWithinはProcess内の同一Subsystemで完結する。
 * @security N/A: repositoryPathWithinはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: repositoryPathWithinは共有非同期状態を持たない同期処理である。
 */
export function repositoryPathWithin(
  candidate: string,
  roots: readonly string[],
) {
  const normalizedCandidate = normalizeRepositoryRelativePath(candidate);
  if (normalizedCandidate === null) return false;
  const candidateKey = normalizedCandidate.toUpperCase();
  return roots.some((rootValue) => {
    const root = normalizeRepositoryRelativePath(rootValue);
    if (root === null) return false;
    const rootKey = root.toUpperCase();
    return candidateKey === rootKey || candidateKey.startsWith(`${rootKey}/`);
  });
}

/**
 * Plain Dataの複製で使用するData Descriptorの値契約を定義する。
 *
 * @responsibility Data DescriptorのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000014
 * @shape DataDescriptorが表すProperty、識別子およびRelationを型として固定する。
 * @invariant DataDescriptorで宣言した値と責務の対応を維持する。
 * @boundary N/A: DataDescriptorの宣言は外部境界を開かない。
 * @security DataDescriptorはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility DataDescriptorの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type DataDescriptor = PropertyDescriptor & { value: unknown };

/**
 * Plain Dataの複製で使用するPlain Array Snapshotの値契約を定義する。
 *
 * @responsibility Plain Array SnapshotのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000014
 * @shape PlainArraySnapshotが表すProperty、識別子およびRelationを型として固定する。
 * @invariant PlainArraySnapshotで宣言した値と責務の対応を維持する。
 * @boundary N/A: PlainArraySnapshotの宣言は外部境界を開かない。
 * @security PlainArraySnapshotはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility PlainArraySnapshotの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type PlainArraySnapshot<T> =
  | Readonly<{ status: "ok"; reason: null; value: readonly T[] }>
  | Readonly<{
      status: "blocked";
      reason:
        | "not_plain_array"
        | "array_length_invalid"
        | "array_length_exceeded"
        | "array_shape_invalid"
        | "array_input_invalid";
      value: null;
    }>;

/**
 * data Descriptorを決定する。
 *
 * @responsibility data Descriptorの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000014
 * @input descriptor: PropertyDescriptor | undefined、shouldBeEnumerable
 * @returns descriptor is DataDescriptorを返す。
 * @precondition 「descriptor: PropertyDescriptor | undefined、shouldBeEnumerable」がdataDescriptorの入力契約を満たす。
 * @postcondition dataDescriptorの責務を完了した結果だけを返す。
 * @effect N/A: dataDescriptorは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: dataDescriptorは独自の失敗分岐を所有しない。
 * @invariant dataDescriptorは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: dataDescriptorはProcess内の同一Subsystemで完結する。
 * @security dataDescriptorはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: dataDescriptorは共有非同期状態を持たない同期処理である。
 */
function dataDescriptor(
  descriptor: PropertyDescriptor | undefined,
  shouldBeEnumerable = true,
): descriptor is DataDescriptor {
  return Boolean(
    descriptor &&
      Object.hasOwn(descriptor, "value") &&
      descriptor.get === undefined &&
      descriptor.set === undefined &&
      (!shouldBeEnumerable || descriptor.enumerable === true),
  );
}

/**
 * Plain 記録を所有Snapshotへ変換する。
 *
 * @responsibility Plain 記録の取得範囲、plain-data制約、拒否境界を所有する。
 * @trace ARCH-000014
 * @input value: unknown、allowedKeys: ReadonlySet<K>
 * @returns Readonly<Record<K, unknown>> | nullを返す。
 * @precondition 「value: unknown、allowedKeys: ReadonlySet<K>」がsnapshotPlainRecordの入力契約を満たす。
 * @postcondition snapshotPlainRecordの責務を完了した結果だけを返す。
 * @effect N/A: snapshotPlainRecordは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure snapshotPlainRecordは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant snapshotPlainRecordは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: snapshotPlainRecordはProcess内の同一Subsystemで完結する。
 * @security snapshotPlainRecordはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: snapshotPlainRecordは共有非同期状態を持たない同期処理である。
 */
export function snapshotPlainRecord<const K extends string>(
  value: unknown,
  allowedKeys: ReadonlySet<K>,
  optionalKey?: K,
): Readonly<Record<K, unknown>> | null {
  try {
    if (
      !value ||
      typeof value !== "object" ||
      types.isProxy(value) ||
      Array.isArray(value)
    )
      return null;
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return null;
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const keys = Reflect.ownKeys(descriptors);
    const hasOptional =
      optionalKey !== undefined && Object.hasOwn(descriptors, optionalKey);
    if (
      keys.length !== allowedKeys.size + Number(hasOptional) ||
      keys.some(
        (key) =>
          typeof key !== "string" ||
          (!allowedKeys.has(key as K) && key !== optionalKey),
      )
    )
      return null;
    const snapshot = Object.create(null) as Record<K, unknown>;
    for (const key of allowedKeys) {
      const descriptor = descriptors[key];
      if (!dataDescriptor(descriptor)) return null;
      snapshot[key] = descriptor.value;
    }
    if (hasOptional && optionalKey !== undefined) {
      const descriptor = descriptors[optionalKey];
      if (!dataDescriptor(descriptor) || descriptor.value === undefined)
        return null;
      snapshot[optionalKey] = descriptor.value;
    }
    return Object.freeze(snapshot);
  } catch {
    return null;
  }
}

/**
 * Plain Arrayを所有Snapshotへ変換する。
 *
 * @responsibility Plain Arrayの取得範囲、plain-data制約、拒否境界を所有する。
 * @trace ARCH-000014
 * @input value: unknown、maximumLength: number
 * @returns PlainArraySnapshot<T>を返す。
 * @precondition 「value: unknown、maximumLength: number」がsnapshotPlainArrayの入力契約を満たす。
 * @postcondition snapshotPlainArrayの責務を完了した結果だけを返す。
 * @effect N/A: snapshotPlainArrayは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure snapshotPlainArrayは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant snapshotPlainArrayは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: snapshotPlainArrayはProcess内の同一Subsystemで完結する。
 * @security snapshotPlainArrayはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: snapshotPlainArrayは共有非同期状態を持たない同期処理である。
 */
export function snapshotPlainArray<T = unknown>(
  value: unknown,
  maximumLength: number,
): PlainArraySnapshot<T> {
  try {
    if (
      !value ||
      typeof value !== "object" ||
      types.isProxy(value) ||
      !Array.isArray(value) ||
      Object.getPrototypeOf(value) !== Array.prototype
    ) {
      return Object.freeze({
        status: "blocked",
        reason: "not_plain_array",
        value: null,
      });
    }
    const initialLength = Object.getOwnPropertyDescriptor(value, "length");
    if (
      !dataDescriptor(initialLength, false) ||
      !Number.isSafeInteger(initialLength.value) ||
      initialLength.value < 0
    )
      return Object.freeze({
        status: "blocked",
        reason: "array_length_invalid",
        value: null,
      });
    if (initialLength.value > maximumLength) {
      return Object.freeze({
        status: "blocked",
        reason: "array_length_exceeded",
        value: null,
      });
    }
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const keys = Reflect.ownKeys(descriptors);
    const currentLength = (
      descriptors as unknown as Record<string, PropertyDescriptor | undefined>
    ).length;
    if (
      keys.length !== initialLength.value + 1 ||
      !dataDescriptor(currentLength, false) ||
      currentLength.value !== initialLength.value
    ) {
      return Object.freeze({
        status: "blocked",
        reason: "array_shape_invalid",
        value: null,
      });
    }
    const snapshotItems: T[] = [];
    for (let index = 0; index < initialLength.value; index += 1) {
      const key = String(index);
      const descriptor = descriptors[key];
      if (!dataDescriptor(descriptor)) {
        return Object.freeze({
          status: "blocked",
          reason: "array_shape_invalid",
          value: null,
        });
      }
      snapshotItems.push(descriptor.value as T);
    }
    return Object.freeze({
      status: "ok",
      reason: null,
      value: Object.freeze(snapshotItems),
    });
  } catch {
    return Object.freeze({
      status: "blocked",
      reason: "array_input_invalid",
      value: null,
    });
  }
}

const PROVIDER_TURN_OBSERVATION_KEYS = new Set([
  "provider",
  "taskRole",
  "requestedMaximumTurns",
  "providerReportedTurns",
]);

const REVIEWER_FINDING_DIAGNOSTIC_KEYS = new Set([
  "severity",
  "path",
  "category",
  "criterionNumber",
]);

const REVIEWER_PROJECTION_KEYS = new Set([
  "status",
  "candidateSnapshotId",
  "projectionHash",
  "withheldFileCount",
  "totalBytes",
  "files",
  "workspaceReview",
]);

/**
 * own Plain Data Valueを決定する。
 *
 * @responsibility own Plain Data Valueの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown、key: string
 * @returns ownPlainDataValueの計算結果を返す。
 * @precondition 「value: unknown、key: string」がownPlainDataValueの入力契約を満たす。
 * @postcondition ownPlainDataValueの責務を完了した結果だけを返す。
 * @effect N/A: ownPlainDataValueは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure ownPlainDataValueは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant ownPlainDataValueは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: ownPlainDataValueはProcess内の同一Subsystemで完結する。
 * @security ownPlainDataValueはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: ownPlainDataValueは共有非同期状態を持たない同期処理である。
 */
function ownPlainDataValue(value: unknown, key: string): unknown {
  if (!isPlainContainer(value)) return undefined;
  try {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return dataDescriptor(descriptor) ? descriptor.value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Provider Turn Observationを公開結果へ投影する。
 *
 * @responsibility Provider Turn Observationの公開field、秘匿境界、投影不能時の結果境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns projectProviderTurnObservationの計算結果を返す。
 * @precondition 「value: unknown」がprojectProviderTurnObservationの入力契約を満たす。
 * @postcondition projectProviderTurnObservationの責務を完了した結果だけを返す。
 * @effect N/A: projectProviderTurnObservationは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: projectProviderTurnObservationは独自の失敗分岐を所有しない。
 * @invariant projectProviderTurnObservationは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: projectProviderTurnObservationはProcess内の同一Subsystemで完結する。
 * @security projectProviderTurnObservationはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: projectProviderTurnObservationは共有非同期状態を持たない同期処理である。
 */
export function projectProviderTurnObservation(value: unknown) {
  const record = snapshotPlainRecord(value, PROVIDER_TURN_OBSERVATION_KEYS);
  if (!record) return null;
  const provider = record.provider;
  const taskRole = record.taskRole;
  const requestedMaximumTurns = record.requestedMaximumTurns;
  const providerReportedTurns = record.providerReportedTurns;
  if (
    provider !== "claude" ||
    (taskRole !== "executor" && taskRole !== "reviewer") ||
    !Number.isSafeInteger(requestedMaximumTurns) ||
    (requestedMaximumTurns as number) < 1 ||
    !Number.isSafeInteger(providerReportedTurns) ||
    (providerReportedTurns as number) < 1 ||
    (taskRole === "executor"
      ? (requestedMaximumTurns as number) < 8
      : (requestedMaximumTurns as number) < 4) ||
    (requestedMaximumTurns as number) > 16
  )
    return null;
  return Object.freeze({
    provider,
    taskRole,
    requestedMaximumTurns: requestedMaximumTurns as number,
    providerReportedTurns: providerReportedTurns as number,
  });
}

/**
 * sha256 Valueを決定する。
 *
 * @responsibility sha256 Valueの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns value is stringを返す。
 * @precondition 「value: unknown」がsha256Valueの入力契約を満たす。
 * @postcondition sha256Valueの責務を完了した結果だけを返す。
 * @effect N/A: sha256Valueは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: sha256Valueは独自の失敗分岐を所有しない。
 * @invariant sha256Valueは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: sha256ValueはProcess内の同一Subsystemで完結する。
 * @security sha256ValueはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: sha256Valueは共有非同期状態を持たない同期処理である。
 */
function sha256Value(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/u.test(value);
}

/**
 * Reviewer 結果 Diagnosticsを公開結果へ投影する。
 *
 * @responsibility Reviewer 結果 Diagnosticsの公開field、秘匿境界、投影不能時の結果境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns projectReviewerResultDiagnosticsの計算結果を返す。
 * @precondition 「value: unknown」がprojectReviewerResultDiagnosticsの入力契約を満たす。
 * @postcondition projectReviewerResultDiagnosticsの責務を完了した結果だけを返す。
 * @effect N/A: projectReviewerResultDiagnosticsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: projectReviewerResultDiagnosticsは独自の失敗分岐を所有しない。
 * @invariant projectReviewerResultDiagnosticsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: projectReviewerResultDiagnosticsはProcess内の同一Subsystemで完結する。
 * @security projectReviewerResultDiagnosticsはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: projectReviewerResultDiagnosticsは共有非同期状態を持たない同期処理である。
 */
export function projectReviewerResultDiagnostics(value: unknown) {
  const decision = ownPlainDataValue(value, "decision");
  const findingCount = ownPlainDataValue(value, "findingCount");
  const diagnostics = snapshotPlainArray<unknown>(
    ownPlainDataValue(value, "findingDiagnostics"),
    Number.MAX_SAFE_INTEGER,
  );
  if (
    (decision !== "approved" && decision !== "changes_requested") ||
    !Number.isSafeInteger(findingCount) ||
    (findingCount as number) < 0 ||
    diagnostics.status !== "ok" ||
    diagnostics.value.length !== findingCount
  )
    return null;
  const projectedDiagnostics = diagnostics.value.map((item) => {
    const record = snapshotPlainRecord(item, REVIEWER_FINDING_DIAGNOSTIC_KEYS);
    if (
      !record ||
      typeof record.severity !== "string" ||
      typeof record.path !== "string" ||
      typeof record.category !== "string" ||
      !Number.isSafeInteger(record.criterionNumber)
    )
      return null;
    return Object.freeze({
      severity: record.severity,
      path: record.path,
      category: record.category,
      criterionNumber: record.criterionNumber,
    });
  });
  if (projectedDiagnostics.some((item) => item === null)) return null;
  return Object.freeze({
    decision,
    findingCount: findingCount as number,
    findingDiagnostics: Object.freeze(projectedDiagnostics),
  });
}

/**
 * Executor 結果 Diagnosticsを公開結果へ投影する。
 *
 * @responsibility Executor 結果 Diagnosticsの公開field、秘匿境界、投影不能時の結果境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns projectExecutorResultDiagnosticsの計算結果を返す。
 * @precondition 「value: unknown」がprojectExecutorResultDiagnosticsの入力契約を満たす。
 * @postcondition projectExecutorResultDiagnosticsの責務を完了した結果だけを返す。
 * @effect N/A: projectExecutorResultDiagnosticsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: projectExecutorResultDiagnosticsは独自の失敗分岐を所有しない。
 * @invariant projectExecutorResultDiagnosticsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: projectExecutorResultDiagnosticsはProcess内の同一Subsystemで完結する。
 * @security projectExecutorResultDiagnosticsはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: projectExecutorResultDiagnosticsは共有非同期状態を持たない同期処理である。
 */
export function projectExecutorResultDiagnostics(
  value: unknown,
  executionObservation: CompletionResult<"attempt">["providerExecutionObservation"] = null,
) {
  const status = ownPlainDataValue(value, "status");
  const changedPaths = snapshotPlainArray<unknown>(
    ownPlainDataValue(value, "changedPaths"),
    Number.MAX_SAFE_INTEGER,
  );
  const verificationCount = ownPlainDataValue(value, "verificationCount");
  if (
    status !== "completed" ||
    changedPaths.status !== "ok" ||
    !changedPaths.value.every((path) => typeof path === "string") ||
    !Number.isSafeInteger(verificationCount) ||
    (verificationCount as number) < 0
  )
    return null;
  return Object.freeze({
    status,
    changedPaths: Object.freeze([...changedPaths.value] as string[]),
    verificationCount: verificationCount as number,
    ...(executionObservation
      ? { providerExecutionObservation: executionObservation }
      : {}),
  });
}

/**
 * Reviewer Projection Evidenceを公開結果へ投影する。
 *
 * @responsibility Reviewer Projection Evidenceの公開field、秘匿境界、投影不能時の結果境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns projectReviewerProjectionEvidenceの計算結果を返す。
 * @precondition 「value: unknown」がprojectReviewerProjectionEvidenceの入力契約を満たす。
 * @postcondition projectReviewerProjectionEvidenceの責務を完了した結果だけを返す。
 * @effect N/A: projectReviewerProjectionEvidenceは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: projectReviewerProjectionEvidenceは独自の失敗分岐を所有しない。
 * @invariant projectReviewerProjectionEvidenceは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: projectReviewerProjectionEvidenceはProcess内の同一Subsystemで完結する。
 * @security projectReviewerProjectionEvidenceはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: projectReviewerProjectionEvidenceは共有非同期状態を持たない同期処理である。
 */
export function projectReviewerProjectionEvidence(value: unknown) {
  const record = snapshotPlainRecord(value, REVIEWER_PROJECTION_KEYS);
  const files = record
    ? snapshotPlainArray<unknown>(record.files, Number.MAX_SAFE_INTEGER)
    : null;
  if (
    record?.status !== "projected" ||
    record.workspaceReview !== true ||
    typeof record.candidateSnapshotId !== "string" ||
    !/^[a-f0-9]{64}$/u.test(record.candidateSnapshotId) ||
    !sha256Value(record.projectionHash) ||
    !Number.isSafeInteger(record.withheldFileCount) ||
    (record.withheldFileCount as number) < 0 ||
    record.totalBytes !== 0 ||
    files?.status !== "ok" ||
    files.value.length !== 0
  )
    return null;
  return Object.freeze({
    candidateSnapshotId: record.candidateSnapshotId,
    projectionHash: record.projectionHash,
    withheldFileCount: record.withheldFileCount,
    totalBytes: record.totalBytes,
    files: files.value,
    contentReported: false,
  });
}

/**
 * 回復 Reasonを安全条件の下で処理する。
 *
 * @responsibility 回復 Reasonの安全条件、拒否条件、終了結果境界を所有する。
 * @trace ARCH-000008
 * @input error: unknown、fallback: string
 * @returns safeRecoveryReasonの計算結果を返す。
 * @precondition 「error: unknown、fallback: string」がsafeRecoveryReasonの入力契約を満たす。
 * @postcondition safeRecoveryReasonの責務を完了した結果だけを返す。
 * @effect N/A: safeRecoveryReasonは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: safeRecoveryReasonは独自の失敗分岐を所有しない。
 * @invariant safeRecoveryReasonは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: safeRecoveryReasonはProcess内の同一Subsystemで完結する。
 * @security safeRecoveryReasonはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: safeRecoveryReasonは共有非同期状態を持たない同期処理である。
 */
export function safeRecoveryReason(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : "";
  return /^(?:docker_task|host_recovery)_[a-z0-9_]{1,120}$/u.test(message)
    ? message
    : fallback;
}
