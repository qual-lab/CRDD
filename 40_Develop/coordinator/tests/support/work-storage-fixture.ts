/**
 * 保存済みの空領域を前提にするCoordinator試験を準備する。
 * @responsibility 実行モデルの公開操作で空の分割保存を用意する。
 * @trace PRL-IT-013
 * @boundary 呼出し元が生成した試験リポジトリだけを対象にする。
 */
import {
  createAuthorizedWorkDefinition,
  deleteAuthorizedWorkDefinition,
} from "@qual-lab/crdd-execution-model";

/** 空の保存が前提の試験に限り使い、製品の初回作成契約は別に検証する。 @trace PRL-IT-013 */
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
