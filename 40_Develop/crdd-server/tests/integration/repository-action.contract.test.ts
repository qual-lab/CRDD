/**
 * Repository操作の入力・結果境界を検証する。
 * @packageDocumentation
 * @responsibility 操作ごとの閉fieldとEffect／Revision相関を反証する。
 * @trace RFD-IT-014
 * @trace EST-IT-002
 * @level IT
 * @scope Form→Version Control要求と結果→表示前検査。実Gitと現在認可は別試験。
 * @boundary HTTP入力とVersion Control結果。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { projectRepositoryActionResult } from "../../src/service/repository.ts";
import { classifyRepositoryActionFailure } from "../../src/transport/api-outcome.ts";
import { readRepositoryWrite } from "../../src/transport/api-repository.ts";

/** 共有で作者の欠測を、書込み権限の拒否や結果不明と区別する。 @trace RFD-IT-014 */
test("有効な共有資格のコミット名義欠測は個別の403になる", () => {
  assert.deepEqual(
    classifyRepositoryActionFailure({
      status: "blocked",
      reason: "git_commit_identity_unavailable",
    }),
    {
      status: 403,
      error: "git_commit_identity_unavailable",
      includeDetails: false,
    },
  );
  assert.equal(
    classifyRepositoryActionFailure({
      status: "blocked",
      reason: "repository_action_not_authorized",
    }).error,
    "repository_action_rejected",
  );
});

test("Git書込みはHTTP経路の作業領域と要求に指定された送信コミットを使う", () => {
  const base = "/api/repositories/repo.a";
  const revision = "a".repeat(40);
  assert.deepEqual(
    readRepositoryWrite("POST", `${base}/workspaces/direct/staging`, {
      path: "src/work.txt",
    }),
    {
      repositoryId: "repo.a",
      request: {
        operation: "prepare",
        workspaceId: "direct",
        paths: ["src/work.txt"],
      },
    },
  );
  assert.equal(
    readRepositoryWrite("DELETE", `${base}/workspaces/direct/staging`, {
      path: "src/work.txt",
    }).request.operation,
    "unprepare",
  );
  assert.deepEqual(
    readRepositoryWrite("POST", `${base}/workspaces/direct/commits`, {
      message: "確認済み変更",
    }).request,
    {
      operation: "create_commit",
      workspaceId: "direct",
      message: "確認済み変更",
    },
  );
  const publication = {
    destination: "origin",
    destinationIdentity: "a".repeat(64),
    branch: "main",
    revisionIdentity: revision,
    humanConfirmed: true,
  };
  const publish = `${base}/workspaces/direct/push`;
  assert.deepEqual(readRepositoryWrite("POST", publish, publication).request, {
    operation: "push_commit",
    workspaceId: "direct",
    ...publication,
  });
  assert.throws(() =>
    readRepositoryWrite("POST", publish, {
      ...publication,
      workspaceId: "another-workspace",
    }),
  );
  assert.throws(() =>
    readRepositoryWrite("POST", publish, {
      ...publication,
      humanConfirmed: "true",
    }),
  );
  assert.throws(() =>
    readRepositoryWrite("POST", publish, {
      ...publication,
      revisionIdentity: "main",
    }),
  );
  assert.throws(() =>
    readRepositoryWrite("POST", `${base}/workspaces/direct/staging`, {
      path: "src/work.txt",
      repositoryId: "repo.b",
    }),
  );
  assert.throws(() =>
    readRepositoryWrite("POST", `${base}/workspaces/direct/staging`, {
      path: "src/work.txt",
      operation: "unprepare",
    }),
  );
  assert.throws(() =>
    readRepositoryWrite("POST", `${base}/workspaces/direct/staging`, {
      path: "../work.txt",
    }),
  );
  assert.throws(() =>
    readRepositoryWrite("PUT", `${base}/workspaces/direct/staging`, {
      path: "src/work.txt",
    }),
  );
});

/** 不正値と欠落はGitへ配送する前に拒否する。 */
test("Git書込みは不正パス、欠けた入力、未確認の送信を拒否する", () => {
  const base = "/api/repositories/repo.a";
  for (const path of [
    "../a",
    "/a",
    "C:/a",
    "--all",
    "a\\b",
    "a//b",
    "a\0b",
    "",
  ])
    assert.throws(() =>
      readRepositoryWrite("POST", `${base}/workspaces/direct/staging`, {
        path,
      }),
    );
  for (const body of [{}, { path: null }, { path: "a", force: true }])
    assert.throws(() =>
      readRepositoryWrite("POST", `${base}/workspaces/direct/staging`, body),
    );
  for (const body of [{}, { message: "" }, { message: "a\0b" }])
    assert.throws(() =>
      readRepositoryWrite("POST", `${base}/workspaces/direct/commits`, body),
    );
  const publication = `${base}/workspaces/direct/push`;
  for (const humanConfirmed of [false, "on", "", undefined])
    assert.throws(() =>
      readRepositoryWrite("POST", publication, {
        destination: "origin",
        destinationIdentity: "a".repeat(64),
        branch: "main",
        revisionIdentity: "a".repeat(40),
        humanConfirmed,
      }),
    );
});

/**
 * 完了・拒否・不明と処置発行を操作へ相関する。
 * @responsibility blockedの発行済みEffectを維持し、不整合結果を拒否する。
 * @trace RFD-IT-014
 * @trace EST-IT-002
 * @precondition 正規Version Control要求と未知の結果。
 * @stimulus 全理由の正例と状態・Effect・Revision・余剰fieldの反例。
 * @observation 閉結果または拒否。
 * @oracle 未確認を成功／未処置へ変換せず、他操作の結果を受理しない。
 * @effect N/A: 純粋検査。
 * @cleanup N/A: 資源を取得しない。
 * @postcondition 再送・Git呼出し0。
 * @boundary 閉じたFormとGit結果DTOの純粋検査。実認可・Git・Filesystemを呼ばない。
 */
test("Repository操作はGit結果の公開項目だけを返しpushのコミットを照合する", () => {
  const revision = "a".repeat(40);
  const cases = [
    ["prepare", "prepare_completed", "completed", true, true, null],
    ["prepare", "prepare_rejected", "blocked", true, false, null],
    [
      "prepare",
      "prepare_external_filter_unavailable",
      "blocked",
      false,
      false,
      null,
    ],
    ["prepare", "repository_effect_unknown", "unknown", true, false, null],
    ["unprepare", "unprepare_completed", "completed", true, true, null],
    ["unprepare", "unprepare_rejected", "blocked", true, false, null],
    ["unprepare", "repository_effect_unknown", "unknown", true, false, null],
    ["create_commit", "revision_created", "completed", true, true, revision],
    [
      "create_commit",
      "revision_creation_rejected",
      "blocked",
      true,
      false,
      null,
    ],
    [
      "create_commit",
      "revision_creation_unknown",
      "unknown",
      true,
      false,
      null,
    ],
    [
      "create_commit",
      "revision_identity_unknown",
      "unknown",
      true,
      false,
      null,
    ],
    [
      "push_commit",
      "publication_revision_changed",
      "blocked",
      false,
      false,
      null,
    ],
    ["push_commit", "publication_rejected", "blocked", true, false, revision],
    [
      "push_commit",
      "publication_result_unknown",
      "unknown",
      true,
      false,
      revision,
    ],
    [
      "push_commit",
      "publication_observation_unknown",
      "unknown",
      true,
      false,
      revision,
    ],
    ["push_commit", "publication_confirmed", "completed", true, true, revision],
  ] as const;
  for (const [
    operation,
    reason,
    status,
    effectIssued,
    effectConfirmed,
    revisionIdentity,
  ] of cases) {
    const base = "/api/repositories/repo.a";
    const { request } =
      operation === "prepare" || operation === "unprepare"
        ? readRepositoryWrite(
            operation === "prepare" ? "POST" : "DELETE",
            `${base}/workspaces/direct/staging`,
            { path: "a" },
          )
        : operation === "create_commit"
          ? readRepositoryWrite("POST", `${base}/workspaces/direct/commits`, {
              message: "commit",
            })
          : readRepositoryWrite("POST", `${base}/workspaces/direct/push`, {
              destination: "origin",
              destinationIdentity: "a".repeat(64),
              branch: "main",
              revisionIdentity: revision,
              humanConfirmed: true,
            });
    const value = {
      status,
      reason,
      effectIssued,
      effectConfirmed,
      revisionIdentity,
      automaticRetryIssued: false,
      forcePublicationIssued: false,
    } as const;
    assert.deepEqual(projectRepositoryActionResult(request, value), value);
    const withInternalData = { ...value, rawOutput: "internal" };
    assert.deepEqual(
      projectRepositoryActionResult(request, withInternalData),
      value,
    );
    if (operation === "push_commit" && revisionIdentity !== null)
      assert.throws(() =>
        projectRepositoryActionResult(request, {
          ...value,
          revisionIdentity: "b".repeat(40),
        }),
      );
  }
});
