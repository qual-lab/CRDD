/**
 * Serverの取り出し役が起動しないよう、試験で作業領域の実行枠を保持する。
 * @responsibility 受付済みの試行を待機のまま観測する区間だけ、製品と同じ名前と所有者の実行枠を取る。
 * @trace PRL-IT-013
 * @boundary 合成リポジトリの `.crdd/lock` だけを使う。解放は呼出し元が行う。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import path from "node:path";
import { acquireLock } from "@qual-lab/crdd-lock";
import { createLocalWorkObservationScope } from "../../src/service/scope.ts";

/** 作業領域の実行枠を取得し、保持中のロックを返す。 @trace PRL-IT-013 */
export function holdWorkspaceDispatch(
  directory: string,
  workspaceId = "direct",
) {
  const target = createLocalWorkObservationScope(directory)()?.targets[0];
  assert.ok(target);
  const name = `execution-model.dispatch.${createHash("sha256").update(workspaceId).digest("hex")}.lock`;
  const held = acquireLock({
    directory: path.join(directory, ".crdd", "lock"),
    name,
    identity: `${target.binding}:${name}`,
  });
  assert.equal(held.status, "acquired");
  return held.lock;
}
