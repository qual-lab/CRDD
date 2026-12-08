/**
 * Serverの試験で空の分割保存が必要な場合に、公開操作で準備する。
 * @responsibility 呼出し元が生成した試験リポジトリで初回の保存準備を通し、定義は残さない。
 * @trace PRL-IT-013
 * @boundary 実行モデルの公開入口。製品の初回定義作成は個別の公開境界試験で確認する。
 */
import {
  createAuthorizedWorkDefinition,
  deleteAuthorizedWorkDefinition,
} from "@qual-lab/crdd-execution-model";

/** 合成のObjectiveを作成・削除し、空の保存領域にする。 @trace PRL-IT-013 */
export function prepareFixtureWorkStorage(
  access: {
    root: { directory: string };
    principalId?: string;
    revalidate: () => boolean;
  },
  prepareDirectory: () => boolean = () => true,
) {
  const authority = {
    ...access,
    principalId: access.principalId ?? "test-owner",
  };
  const created = createAuthorizedWorkDefinition(
    authority,
    {
      kind: "objective",
      title: "試験保存の準備",
      definition: {
        purpose: "試験保存の準備",
        acceptanceCriteria: ["空の保存"],
      },
    },
    () => true,
    prepareDirectory,
  );
  if (created.status !== "created") return created;
  const deleted = deleteAuthorizedWorkDefinition(
    authority,
    "objective",
    created.id,
  );
  return deleted.status === "deleted"
    ? ({ status: "ready" } as const)
    : deleted;
}
