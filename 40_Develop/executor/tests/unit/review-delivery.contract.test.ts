/**
 * レビュー役の作業ツリーと機密遮蔽を読み取り専用で構成する。
 * @packageDocumentation
 * @responsibility 実Executorの準備が、レビュー役だけに空の遮蔽元を読み取り専用で渡すことを検査する。
 * @trace ERB-UT-023
 * @level UT
 * @scope 合成計画のみ。実AI・Docker・保存なし。
 * @boundary ERB-UT-023=N/A: 合成値と有限依存の検査。実AI・Docker・保存を行わない。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { prepareAttempt } from "../../src/lifecycle/attempt.ts";
import type { AttemptRequest } from "../../src/lifecycle/types.ts";
import { attemptPlan, attemptTarget } from "../fixtures/attempt-plan.ts";

/** 全体読取りはReviewer限定で、既存の空ソースを実行コンテナにだけ渡す。 @trace ERB-UT-023 */
test("全体Reviewerだけに読取り専用のファイル・ディレクトリ保護を接続する", () => {
  const base = attemptPlan();
  const paths = { tmp: "C:/fixture/tmp" };
  const request = {
    kind: "attempt",
    purpose: "task",
    taskRole: "reviewer",
    input: "Review the workspace",
    taskWorkload: {
      allowedPathCount: 1,
      readPathCount: 1,
      acceptanceCriterionCount: 1,
      remediationFindingCount: 0,
    },
    additionalHosts: [],
    selection: base.executionSelection,
    target: {
      ...attemptTarget(base, "C:/fixture/work", paths.tmp),
      workspaceProtection: { gitKind: "directory" },
      reviewerMasks: [
        { relativePath: ".env", kind: "file" },
        { relativePath: "src/.env.local", kind: "directory" },
      ],
      reviewerFileMaskSourcePath: "C:/fixture/tmp/reviewer-file-mask",
    },
  } as const satisfies AttemptRequest;
  const random = { randomBytes: (size: number) => Buffer.alloc(size, 1) };
  const plan = prepareAttempt(random, request, paths);
  assert.ok(plan);
  const provider = plan.isolationRequest.resources.find(
    (r) => r.key === "create_provider",
  );
  assert.equal(provider?.kind, "container");
  if (provider?.kind !== "container") assert.fail("provider container missing");
  // フォルダは空tmpfs、ファイルは上位が一時領域に置いた一つの空ファイルで覆う。
  assert.deepEqual(
    provider.mounts.filter(
      ({ target }) => target === "/work" || target.startsWith("/work/"),
    ),
    [
      {
        source: request.target.workspaceSourcePath,
        target: "/work",
        readOnly: true,
      },
      { kind: "tmpfs", target: "/work/.git" },
      { kind: "tmpfs", target: "/work/.crdd" },
      {
        source: request.target.reviewerFileMaskSourcePath,
        target: "/work/.env",
        readOnly: true,
      },
      { kind: "tmpfs", target: "/work/src/.env.local" },
    ],
  );
  // ファイルの覆いがあるのに空ファイルの所在を渡さない要求は受け付けない。
  const { reviewerFileMaskSourcePath: _mask, ...withoutMask } = request.target;
  assert.equal(
    prepareAttempt(random, { ...request, target: withoutMask }, paths),
    null,
  );
  assert.equal(
    prepareAttempt(random, { ...request, taskRole: "executor" }, paths),
    null,
  );
});
