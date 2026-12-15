/**
 * Provider編集・レビュー応答の内容Schemaと検査済み所見を所有する。
 * @packageDocumentation
 * @responsibility Provider搬送・実行・再試行許可を扱わず、内容の閉形式を検査する。
 * @trace ARCH-000015
 */

import { types } from "node:util";

import {
  hasExactKeys,
  snapshotPlainArray,
  snapshotPlainRecord,
  validString,
} from "./input.ts";

/**
 * 内容検査を通ったレビュー所見を表す。
 * @responsibility 内容の利用側へ本文と検査済み相関を渡す。
 * @trace ARCH-000015
 * @shape 重要度・Path・分類・受入条件番号・本文とHash。
 * @invariant TaskResultの要約へ本文を混ぜず、reviewFindingsとして分離して返す。
 * @boundary Provider応答内容検査と、認可を確認する利用側。
 * @security 未信頼本文は同意・秘密検査を迂回する許可ではない。
 * @compatibility 移管前の所見検査条件を維持する。
 */
export type TaskReviewFinding = Readonly<{
  severity: "critical" | "high" | "medium" | "low" | "info";
  path: string;
  category:
    | "acceptance_criterion_not_met"
    | "implementation_defect"
    | "verification_defect"
    | "security_or_authority_defect";
  criterionNumber: number;
  message: string;
}>;

/**
 * 編集・レビューの検査済み内容。実行観測や次試行の許可を含まない。
 * @responsibility 内容の明示契約を所有し、実装の返却値を型検査する。
 * @trace ARCH-000015
 * @invariant 内容成立を実行・清掃・採用の成立へ昇格しない。
 */
export type TaskResult =
  | Readonly<{
      /** failedは、AIが作業を完了できなかったと報告したことを表す。理由の本文は含めない。 */
      status: "completed" | "failed";
      changedPaths: readonly string[];
      verificationCount: number;
    }>
  | Readonly<{
      decision: "approved" | "changes_requested";
      findingCount: number;
      findingDiagnostics: readonly Omit<TaskReviewFinding, "message">[];
    }>;

/**
 * provider-task-structured-resultで使用する結果 Mismatch Reasonの値契約を定義する。
 *
 * @responsibility 結果 Mismatch ReasonのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000015
 * @shape ResultMismatchReasonが表すProperty、識別子およびRelationを型として固定する。
 * @invariant ResultMismatchReasonで宣言した値と責務の対応を維持する。
 * @boundary N/A: ResultMismatchReasonの宣言は外部境界を開かない。
 * @security ResultMismatchReasonはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility ResultMismatchReasonの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type ResultMismatchReason =
  | "provider_task_result_input_invalid"
  | "provider_task_executor_shape_invalid"
  | "provider_task_reviewer_shape_invalid"
  | "provider_task_reviewer_keys_invalid"
  | "provider_task_reviewer_decision_invalid"
  | "provider_task_reviewer_summary_invalid"
  | "provider_task_reviewer_findings_invalid"
  | "provider_task_reviewer_finding_invalid"
  | "provider_task_reviewer_decision_inconsistent";

const SEVERITIES = new Set(["critical", "high", "medium", "low", "info"]);

const FINDING_CATEGORIES = new Set([
  "acceptance_criterion_not_met",
  "implementation_defect",
  "verification_defect",
  "security_or_authority_defect",
]);

/**
 * 記録かを判定する。
 *
 * @responsibility 記録の判定条件とtrue／false境界を所有する。
 * @trace ARCH-000015
 * @input value: unknown
 * @returns value is Record<string, unknown>を返す。
 * @precondition 「value: unknown」がisRecordの入力契約を満たす。
 * @postcondition isRecordの責務を完了した結果だけを返す。
 * @effect N/A: isRecordは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isRecordは独自の失敗分岐を所有しない。
 * @invariant isRecordは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isRecordはProcess内の同一Subsystemで完結する。
 * @security isRecordはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: isRecordは共有非同期状態を持たない同期処理である。
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !types.isProxy(value) &&
    !Array.isArray(value)
  );
}

/**
 * Pathが有効か判定する。
 *
 * @responsibility Pathの有効条件、拒否条件、判定結果境界を所有する。
 * @trace ARCH-000015
 * @input value: unknown
 * @returns validPathの計算結果を返す。
 * @precondition 「value: unknown」がvalidPathの入力契約を満たす。
 * @postcondition validPathの責務を完了した結果だけを返す。
 * @effect N/A: validPathは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: validPathは独自の失敗分岐を所有しない。
 * @invariant validPathは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: validPathはProcess内の同一Subsystemで完結する。
 * @security validPathはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: validPathは共有非同期状態を持たない同期処理である。
 */
function validPath(value: unknown) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    !value.startsWith("/") &&
    !value.includes("\\") &&
    !value.includes("\0") &&
    value
      .split("/")
      .every(
        (segment) => segment.length > 0 && segment !== "." && segment !== "..",
      )
  );
}

/**
 * rejectedを決定する。
 *
 * @responsibility rejectedの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000015
 * @input reason: ResultMismatchReason
 * @returns rejectedの計算結果を返す。
 * @precondition 「reason: ResultMismatchReason」がrejectedの入力契約を満たす。
 * @postcondition rejectedの責務を完了した結果だけを返す。
 * @effect N/A: rejectedは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: rejectedは独自の失敗分岐を所有しない。
 * @invariant rejectedは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: rejectedはProcess内の同一Subsystemで完結する。
 * @security rejectedはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: rejectedは共有非同期状態を持たない同期処理である。
 */
function rejected(reason: ResultMismatchReason) {
  return Object.freeze({ normalizedResult: null, reason });
}

/**
 * 実行役の結果を検査し、変更パスと検証件数を投影する。
 *
 * @responsibility 完了・失敗の報告の必須項目、検証項目と変更パスの値・重複を検査する。
 * @trace ARCH-000015
 * @returns 検査済みの結果。完了の説明本文は返さない。失敗の報告では、要約を理由の本文として内部搬送用に分けて返す。
 * @effect N/A: 取得済みの値だけを検査する。
 * @failure 形・状態・パス・検証項目が不正なら固定理由で拒否する。
 * @security 失敗理由はAI由来の未信頼本文であり、機密検査と開示の判断は利用側が行う。
 */
function inspectExecutorTaskContent(value: Record<string, unknown>) {
  const paths = snapshotPlainArray(value.changedPaths, Number.MAX_SAFE_INTEGER);
  const verification = snapshotPlainArray(
    value.verification,
    Number.MAX_SAFE_INTEGER,
  );
  value = {
    ...value,
    changedPaths: paths.status === "ok" ? paths.value : null,
    verification: verification.status === "ok" ? verification.value : null,
  };
  if (
    !hasExactKeys(value, [
      "status",
      "summary",
      "changedPaths",
      "verification",
    ]) ||
    (value.status !== "completed" && value.status !== "failed") ||
    !validString(value.summary) ||
    !Array.isArray(value.changedPaths) ||
    !value.changedPaths.every(validPath) ||
    new Set(value.changedPaths.map((item) => item.toUpperCase())).size !==
      value.changedPaths.length ||
    !Array.isArray(value.verification) ||
    !value.verification.every((item) => validString(item))
  ) {
    return rejected("provider_task_executor_shape_invalid");
  }
  const status = value.status as "completed" | "failed";
  return Object.freeze({
    ...(status === "failed" && { failureSummary: value.summary as string }),
    normalizedResult: Object.freeze({
      status,
      changedPaths: Object.freeze([...(value.changedPaths as string[])]),
      verificationCount: value.verification.length,
    }),
    reason: null,
  });
}

/**
 * レビュー役の結果を検査し、判定と読み取った所見を投影する。
 *
 * @responsibility 結果の必須項目と、報告された判定と所見の整合を確認する。
 * @trace ARCH-000015
 * @returns 検査済みの判定・要約・所見。上位への開示可否はここでは判定しない。
 * @effect N/A: 検査済み所見と内容の値を返すだけである。
 * @failure 余剰項目、不正な判定・要約・所見、判定と所見の不一致をそれぞれ固定理由で拒否する。
 */
function inspectReviewerTaskContent(value: Record<string, unknown>) {
  const snapshot = snapshotPlainArray(value.findings, Number.MAX_SAFE_INTEGER);
  value = {
    ...value,
    findings: snapshot.status === "ok" ? snapshot.value : null,
  };
  if (!hasExactKeys(value, ["decision", "summary", "findings"]))
    return rejected("provider_task_reviewer_keys_invalid");
  if (value.decision !== "approved" && value.decision !== "changes_requested")
    return rejected("provider_task_reviewer_decision_invalid");
  if (!validString(value.summary))
    return rejected("provider_task_reviewer_summary_invalid");
  if (!Array.isArray(value.findings))
    return rejected("provider_task_reviewer_findings_invalid");
  const findings = value.findings.map((rawFinding) => {
    const finding = snapshotPlainRecord(
      rawFinding,
      new Set(["severity", "path", "category", "criterionNumber", "message"]),
    );
    if (
      !isRecord(finding) ||
      !hasExactKeys(finding, [
        "severity",
        "path",
        "category",
        "criterionNumber",
        "message",
      ]) ||
      typeof finding.severity !== "string" ||
      !SEVERITIES.has(finding.severity) ||
      !validPath(finding.path) ||
      typeof finding.category !== "string" ||
      !FINDING_CATEGORIES.has(finding.category) ||
      typeof finding.criterionNumber !== "number" ||
      !Number.isSafeInteger(finding.criterionNumber) ||
      finding.criterionNumber < 1 ||
      !validString(finding.message)
    ) {
      return null;
    }
    return Object.freeze({
      severity: finding.severity as
        | "critical"
        | "high"
        | "medium"
        | "low"
        | "info",
      path: finding.path as string,
      category: finding.category as
        | "acceptance_criterion_not_met"
        | "implementation_defect"
        | "verification_defect"
        | "security_or_authority_defect",
      criterionNumber: finding.criterionNumber as number,
      message: finding.message as string,
    });
  });
  if (findings.some((finding) => finding === null))
    return rejected("provider_task_reviewer_finding_invalid");
  if (value.decision === "approved" && findings.length > 0)
    return rejected("provider_task_reviewer_decision_inconsistent");
  if (value.decision === "changes_requested" && findings.length === 0)
    return rejected("provider_task_reviewer_decision_inconsistent");
  return Object.freeze({
    reviewSummary: value.summary,
    reviewFindings: Object.freeze([...(findings as TaskReviewFinding[])]),
    normalizedResult: Object.freeze({
      decision: value.decision as "approved" | "changes_requested",
      findingCount: findings.length,
      findingDiagnostics: Object.freeze(
        (findings as NonNullable<(typeof findings)[number]>[]).map(
          ({ severity, path, category, criterionNumber }) =>
            Object.freeze({
              severity,
              path,
              category,
              criterionNumber,
            }),
        ),
      ),
    }),
    reason: null,
  });
}

/**
 * 解析済みTask内容を役割別の正規値へ検査する。
 * @responsibility 編集内容・レビュー所見の閉形式と相関を所有する。
 * @trace ARCH-000015
 * @input value: Envelope解析済み値、role: executor又はreviewer。
 * @returns 検査済み内容と内部所見・失敗理由、又は内容なしの固定理由。
 * @precondition Envelopeの妥当性はAI Adapterが別途検査する。
 * @postcondition 生Envelopeや実行許可を生成しない。
 * @effect N/A: 値検査と非秘密Hash計算のみ。
 * @failure 不正field・Path・decision相関は拒否する。
 * @invariant 所見本文は内部搬送用で、通常内容にはHash投影だけを返す。
 * @boundary AI AdapterのTask内容と単段実行の接続。
 * @security getter・Proxyを評価せず、次試行Capabilityを発行しない。
 * @concurrency N/A: 共有状態なし。
 */
export function inspectTaskResultContent(
  value: unknown,
  role: "executor" | "reviewer",
) {
  if (role !== "executor" && role !== "reviewer")
    return rejected("provider_task_result_input_invalid");
  if (!isRecord(value))
    return rejected(
      role === "executor"
        ? "provider_task_executor_shape_invalid"
        : "provider_task_reviewer_shape_invalid",
    );
  const record = snapshotPlainRecord(
    value,
    new Set(
      role === "executor"
        ? ["status", "summary", "changedPaths", "verification"]
        : ["decision", "summary", "findings"],
    ),
  );
  if (!record)
    return rejected(
      role === "executor"
        ? "provider_task_executor_shape_invalid"
        : "provider_task_reviewer_keys_invalid",
    );
  return role === "executor"
    ? inspectExecutorTaskContent(record)
    : inspectReviewerTaskContent(record);
}
