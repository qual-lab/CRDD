/**
 * Repository追加通信先の読取りごとの値の固定を確認する。
 * @responsibility 環境が渡す設定読取りと技術Policy構成を分離し、上位にDI正本を複製しない。
 * @trace ERB-UT-023
 * @level UT
 * @scope 対象ディレクトリ選択と環境の設定読取りだけ有限化。実AI・Docker・保存操作なし。
 * @boundary この試験は通信強制やHost名の技術検査を主張しない。
 * @packageDocumentation
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createRepositoryEnvironment } from "../../../src/lifecycle/environment.ts";

/**
 * 取得済みの追加通信先を保持し、次の読取りで変更を反映する。
 * @responsibility 環境から読んだ設定を再利用や旧値fallbackへ変換しない。
 * @trace ERB-UT-023
 * @precondition Readerは合成Rootだけを受け付ける。
 * @stimulus 元配列の後発変更、次の読取り、読取り失敗。
 * @observation Reader回数、元Snapshotと更新後Snapshot。
 * @oracle 不変配列・次回更新・読取り失敗の明示拒否。
 * @cleanup N/A: 局所値だけ。
 * @boundary Process内の値搬送。通信制限はDI試験が所有する。
 */
test("追加通信先は読取りごとに固定し次の読取りで変更を反映する", async () => {
  const directory = "selected-repository-directory";
  const hosts = ["pypi.org", "registry.npmjs.org"];
  let unavailable = false,
    reads = 0,
    observations = 0;
  // 対象ディレクトリの選択だけを有限化した環境。Rootは呼出しごとに観測する。
  const unused = () => assert.fail("unused_repository_operation");
  const root = createRepositoryEnvironment({
    directory,
    observeRoot: () => {
      observations++;
      return directory;
    },
    observePlacement: unused,
    readRevision: unused,
    readSnapshot: unused,
    readLocation: unused,
    workspaceTreeDirectory: unused,
    assessWorkspace: unused,
    readManifest: unused,
    readNetworkPolicy(current: unknown) {
      reads++;
      assert.equal(current, directory);
      return unavailable
        ? { status: "blocked", reason: "synthetic_read_unavailable" }
        : { status: "ready", allowedHosts: hosts };
    },
    readAiSelection: unused,
    readExecutionIntelligenceConfig: unused,
    readCoordinatorConfig: unused,
  } as unknown as Parameters<typeof createRepositoryEnvironment>[0]);
  const { readRepositoryNetworkHosts } = await import(
    "../../../src/lifecycle/selection.ts"
  );
  const first = readRepositoryNetworkHosts(root);
  assert.equal(first.status, "ready");
  if (first.status !== "ready") assert.fail();
  assert.deepEqual(first.additionalHosts, hosts);
  assert.equal(Object.isFrozen(first.additionalHosts), true);
  hosts[0] = "changed.example.com";
  assert.equal(first.additionalHosts.includes("changed.example.com"), false);
  const next = readRepositoryNetworkHosts(root);
  assert.equal(next.status, "ready");
  if (next.status !== "ready") assert.fail();
  assert.deepEqual(next.additionalHosts, hosts);
  assert.notEqual(next.additionalHosts, hosts);
  unavailable = true;
  assert.deepEqual(readRepositoryNetworkHosts(root), {
    status: "blocked",
    reason: "synthetic_read_unavailable",
  });
  assert.equal(reads, 3);
  assert.equal(observations, 3);
});
