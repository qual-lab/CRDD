/**
 * 活動ReaderのCoordinator公開入口への接続を検証する。
 * @packageDocumentation
 * @responsibility 活動ReaderがCoordinatorの公開Rootを使うことを確認する。
 * @trace PRL-IT-012
 * @level IT
 * @scope 本番の活動Readerが読み取る公開入口。
 * @boundary Workbench活動Reader→Coordinator公開入口。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

/**
 * 活動ReaderがCoordinatorの公開Rootへ直接接続することを確認する。
 * @responsibility 呼出し先のOwner迂回を検出する。
 * @trace PRL-IT-012
 * @precondition Repository内の現行Sourceが読取り可能である。
 * @stimulus 活動ReaderのSourceを読み取る。
 * @observation CoordinatorのModule specifierを取得する。
 * @oracle 統合Rootへの接続を維持する。
 * @cleanup N/A: Sourceの読取りのみ。
 * @boundary Workbench活動Reader→Coordinator公開入口のSource配線。
 */
test("Workbenchの活動Readerは業務Ownerへ直接接続する", () => {
  const source = fs.readFileSync(
    new URL("../../src/service/execution-activity.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /export async function readAuthorizedExecutionActivity[\s\S]*?const \{ queryActivity \} = await import\(\s*"@qual-lab\/crdd-coordinator"/u,
  );
});
