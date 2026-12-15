/**
 * 固定Worker回復Matrixの作成IDと取消応答を分類する。
 * @packageDocumentation
 * @responsibility 試験専用の純粋分類を保持し、製品実行・Host状態・回復Authorityは扱わない。
 * @trace ARCH-000008
 * @boundary Process内の観測値。実Docker観測・削除は行わない。
 */
import type { SpawnSyncReturns } from "node:child_process";

const MAX_OUTPUT_BYTES = 64 * 1024;

/**
 * 固定取消の出力・終了値・猶予時間を閉じた事実へ分類する。
 * @responsibility 取消候補と実資源回収の成立を分離する。
 * @trace ARCH-000008
 * @input execution: Process観測、graceElapsedMs: 実計測、isCancellationRequested: 要求事実。
 * @returns 生出力を持たない取消候補。
 * @precondition SIGTERMの実発行とHandle終端は呼出し元が別に観測する。
 * @postcondition 値分類からContainer不存在やHost清掃を主張しない。
 * @effect N/A: 入力値だけの分類。
 * @failure 欠測・出力差・終了差・猶予超過は既存の理由でblocked。
 * @invariant 要求なし→猶予→出力→終了値の理由優先順を維持する。
 * @boundary 下位Process観測と機密を含まない技術事実。
 * @security stdout・stderr本文や例外本文を返さない。
 * @concurrency 同期分類だけ。
 */
export function classifyDockerProbeCancellation(
  execution: DockerExecution,
  graceElapsedMs: number,
  isCancellationRequested: boolean,
) {
  const ready = '{"marker":"crdd-coordinator-cancellation","state":"ready"}';
  const acknowledged =
    '{"marker":"crdd-coordinator-cancellation","state":"cancelled"}';
  const stdout = typeof execution.stdout === "string" ? execution.stdout : "";
  const stderr = typeof execution.stderr === "string" ? execution.stderr : "";
  const stdoutBytes = Buffer.byteLength(stdout, "utf8");
  const stderrBytes = Buffer.byteLength(stderr, "utf8");
  const validGrace =
    Number.isSafeInteger(graceElapsedMs) &&
    graceElapsedMs >= 0 &&
    graceElapsedMs <= 5_000;
  const exactOutput =
    stdout === `${ready}\n${acknowledged}\n` &&
    stderr === "" &&
    stdoutBytes <= MAX_OUTPUT_BYTES &&
    stderrBytes <= MAX_OUTPUT_BYTES;
  const exactTermination =
    !execution.error &&
    execution.status === 42 &&
    (execution.signal === null || execution.signal === undefined);
  const candidate =
    isCancellationRequested && validGrace && exactOutput && exactTermination;
  return Object.freeze({
    status: candidate ? ("candidate" as const) : ("blocked" as const),
    reason: candidate
      ? "simulated_provider_cancellation_candidate"
      : !isCancellationRequested
        ? "simulated_provider_cancellation_not_requested"
        : !validGrace
          ? "simulated_provider_cancellation_grace_exceeded"
          : !exactOutput
            ? "simulated_provider_cancellation_acknowledgement_invalid"
            : "simulated_provider_cancellation_termination_invalid",
    cancellationRequested: isCancellationRequested,
    cancellationSignalRequested: isCancellationRequested
      ? ("SIGTERM" as const)
      : null,
    readyObserved: stdout.startsWith(`${ready}\n`),
    cancellationAcknowledged: candidate,
    processTerminationObserved: candidate,
    graceElapsedMs: validGrace ? graceElapsedMs : null,
    stdoutBytes,
    stderrBytes,
    exitCode: typeof execution.status === "number" ? execution.status : null,
    signal: typeof execution.signal === "string" ? execution.signal : null,
  });
}

/**
 * 診断CLI応答の分類入力。
 * @responsibility 欠測fieldを成功へ補完せず受ける。
 * @trace ARCH-000008
 * @shape Node同期Process観測の部分値。
 * @invariant 実資源やAuthorityを保持しない。
 * @boundary CLI観測と値分類。
 * @security 生出力を診断へ公開する許可を含まない。
 * @compatibility 移管元の入力形を維持する。
 */
type DockerExecution = Partial<
  Pick<
    SpawnSyncReturns<string>,
    "error" | "signal" | "status" | "stderr" | "stdout"
  >
>;

/**
 * Container Idが有効か判定する。
 *
 * @responsibility Container Idの有効条件、拒否条件、判定結果境界を所有する。
 * @trace ARCH-000008
 * @input value: unknown
 * @returns value is stringを返す。
 * @precondition 「value: unknown」がvalidContainerIdの入力契約を満たす。
 * @postcondition validContainerIdの責務を完了した結果だけを返す。
 * @effect N/A: validContainerIdは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: validContainerIdは独自の失敗分岐を所有しない。
 * @invariant validContainerIdは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: validContainerIdはProcess内の同一Subsystemで完結する。
 * @security validContainerIdはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: validContainerIdは共有非同期状態を持たない同期処理である。
 */
function validContainerId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/u.test(value.trim());
}

/**
 * Container Creationを固定Schemaへ正規化する。
 *
 * @responsibility Container Creationの入力検証、正規化規則、不正値の拒否境界を所有する。
 * @trace ARCH-000008
 * @input execution: DockerExecution
 * @returns | Readonly<{ status: "confirmed"; id: string }> | Readonly<{ status: "blocked"; reason: "docker_container_identity_unknown"; }>を返す。
 * @precondition 「execution: DockerExecution」がnormalizeContainerCreationの入力契約を満たす。
 * @postcondition normalizeContainerCreationの責務を完了した結果だけを返す。
 * @effect N/A: normalizeContainerCreationは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: normalizeContainerCreationは独自の失敗分岐を所有しない。
 * @invariant normalizeContainerCreationは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: normalizeContainerCreationはProcess内の同一Subsystemで完結する。
 * @security normalizeContainerCreationはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: normalizeContainerCreationは共有非同期状態を持たない同期処理である。
 */
export function normalizeContainerCreation(execution: DockerExecution):
  | Readonly<{ status: "confirmed"; id: string }>
  | Readonly<{
      status: "blocked";
      reason: "docker_container_identity_unknown";
    }> {
  if (
    execution?.error ||
    execution?.status !== 0 ||
    !validContainerId(execution?.stdout)
  ) {
    return { status: "blocked", reason: "docker_container_identity_unknown" };
  }
  return { status: "confirmed", id: execution.stdout.trim() };
}
