/**
 * HTTPとMCPが共用するWorkspaceの入出力契約。
 * @responsibility 操作と入力形、読取り失敗を表す。
 * @trace ARCH-000012
 * @boundary 通信方式別の受付から専門Ownerへの接続。
 */
import { GIT_OBJECT_ID, UUID } from "../transport/parse-json.ts";

/** 独立作業領域の作成は空白・制御文字を含まないブランチを指定する。 */
export const WORKSPACE_BASE_BRANCH = /^[^\u0000-\u0020\u007f]+$/u;
export const workspaceDiffFields = {
  comparison: { type: "string", enum: ["working", "committed", "staging"] },
  path: { type: "string", minLength: 1 },
} as const;
export type WorkspaceDiffComparison =
  (typeof workspaceDiffFields.comparison.enum)[number];

export function isWorkspaceDiffComparison(
  value: unknown,
): value is WorkspaceDiffComparison {
  return workspaceDiffFields.comparison.enum.some(
    (comparison) => comparison === value,
  );
}

/** Gitで単一のリポジトリ相対ファイルを選ぶ。ステージ比較ではリテラル名の角括弧も読める。 */
export function isWorkspaceDiffPath(
  value: unknown,
  comparison: WorkspaceDiffComparison,
): value is string {
  return (
    typeof value === "string" &&
    value
      .split("/")
      .every(
        (segment) =>
          segment.length > 0 &&
          segment !== "." &&
          segment !== ".." &&
          segment.trim() === segment &&
          !/[. ]$/u.test(segment) &&
          !/^\.(?:git|crdd)$/iu.test(segment) &&
          !/[\\:\x00-\x1f\x7f*?]/u.test(segment) &&
          (comparison === "staging" || !/[[\]]/u.test(segment)),
      )
  );
}
export const workspaceRegistrationFields = {
  workspaceId: { type: "string", pattern: UUID.source },
  name: { type: "string", minLength: 1, maxLength: 128 },
  baseBranch: { type: "string", pattern: WORKSPACE_BASE_BRANCH.source },
  baseCommit: { type: "string", pattern: GIT_OBJECT_ID.source },
  acceptUncommittedChangesExcluded: { type: "boolean" },
} as const;
export const workspaceRegistrationRequired = [
  "workspaceId",
  "name",
  "baseBranch",
  "baseCommit",
] as const;

/** Gitに一つの安全なリポジトリ相対Pathを渡す。 */
export const workspaceIndexPathSchema = {
  type: "string",
  minLength: 1,
  maxLength: 4096,
  pattern:
    /^(?![-/]|[A-Za-z][A-Za-z0-9+.-]*:)(?![\s\S]*(?:^|\/)\.{1,2}(?:\/|$))[^/\\\u0000-\u001f\u007f]+(?:\/[^/\\\u0000-\u001f\u007f]+)*$(?![\s\S])/u
      .source,
} as const;

/** HTTPとMCPがIndexを指定するコミット入力を共有する。 */
export const workspaceCommitMessageSchema = {
  type: "string",
  maxLength: 4096,
  pattern: /^(?=[\s\S]*\S)[^\u0000\u007f]+$(?![\s\S])/u.source,
} as const;
