/**
 * 空の分割保存に依存する試験の準備を、実行モデルの公開操作で行う。
 * @responsibility 準備のための一時Objectiveを作成し、確定後に同じ対象を削除する。
 * @trace PRL-IT-013
 * @boundary モデル公開入口。対象は呼出し元が生成した試験Repositoryだけ。
 */
import {
  createAuthorizedWorkDefinition,
  deleteAuthorizedWorkDefinition,
} from "../../src/index.ts";

/** 空の保存が前提の回帰だけで使う。製品の初回作成契約は実際の定義作成で試す。 */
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
  const id = "bootstrap-fixture-only";
  const created = createAuthorizedWorkDefinition(
    authority,
    {
      kind: "objective",
      id,
      definition: {
        purpose: "試験保存の準備",
        acceptanceCriteria: ["空の保存"],
      },
    },
    () => true,
    prepareDirectory,
  );
  if (created.status !== "created") return created;
  const deleted = deleteAuthorizedWorkDefinition(authority, "objective", id);
  return deleted.status === "deleted"
    ? ({ status: "ready" } as const)
    : deleted;
}
