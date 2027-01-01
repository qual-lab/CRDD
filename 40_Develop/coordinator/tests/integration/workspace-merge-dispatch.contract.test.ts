/**
 * Directのマージ競合中に、調停の起動と単発Taskの処置を区別することを確認する。
 * @packageDocumentation
 * @responsibility 作業領域の評価に競合中のPathがある場合、調停用の引渡しを拒否し、単発Taskだけを引き渡す。
 * @trace PRL-IT-013
 * @level IT
 * @scope Directの実マージ競合、受付済み単発Task、引渡しと終端保存。
 * @boundary Coordinatorの作業領域引渡し。Gitは試験補助のGit CLIで準備し、AI・Docker・Providerは使用しない。
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  admitAuthorizedWorkAttempt,
  createAuthorizedWorkDefinition,
  readWorkAttemptState,
} from "@qual-lab/crdd-execution-model";
import { prepareWorkspaceWorkAttempt } from "../../src/lifecycle/workspace.ts";
import { getTestRepository } from "../support/git-repository.ts";
import {
  createTestRepositoryEnvironment,
  registerTestRepositoryIgnore,
} from "../support/repository-environment.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";

/**
 * 競合中のDirectは調停の引渡しを拒否し、単発Taskとしてだけ引き渡す。
 * @trace PRL-IT-013
 * @precondition 試験所有のRepositoryで実マージ競合を起こし、Directに単発Taskを一件受け付ける。
 * @stimulus 起点を指定しない引渡しと、単発Taskとしての引渡しを順に行う。
 * @observation 引渡しの結果、試行の状態、HEADとMERGE_HEAD。
 * @oracle 調停用は `workspace_unavailable` で状態を変えず、単発Taskは引き渡されて完了でき、マージ状態を変えない。
 * @cleanup 試験所有のRootを回収する。
 * @boundary 実Git・実保存。外部通信なし。
 */
test("競合中のDirectは調停として引き渡さず、単発Taskとしてだけ引き渡す", async (t) => {
  const directory = createRepositoryTestDirectory("work-merge-dispatch-");
  t.after(directory.cleanup);
  const root = directory.path;
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      env: fixtureGitEnv(root, args),
      cwd: root,
      windowsHide: true,
      encoding: "utf8",
    }).trim();
  git("init", "--quiet", "--template=");
  git("config", "user.name", "Fixture");
  git("config", "user.email", "fixture@example.test");
  git("config", "core.autocrlf", "false");
  git("config", "commit.gpgSign", "false");
  fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true });
  const file = "example.txt";
  const commit = (body: string) => {
    fs.writeFileSync(path.join(root, file), `${body}\n`);
    git("add", "--", file);
    git("commit", "-qm", body);
    return git("rev-parse", "HEAD");
  };
  commit("base");
  const baseBranch = git("symbolic-ref", "--short", "HEAD");
  git("checkout", "-q", "-b", "source");
  const sourceCommit = commit("source");
  git("checkout", "-q", baseBranch);
  const primaryHead = commit("primary");
  const repository = getTestRepository(root);
  assert.equal(repository.status, "completed");
  const authority = {
    root: { directory: root },
    principalId: "fixture",
    revalidate: () => true,
  };
  assert.deepEqual(
    prepareFixtureWorkStorage(authority, () =>
      registerTestRepositoryIgnore(repository.capability),
    ),
    { status: "ready" },
  );
  const created = createAuthorizedWorkDefinition(
    authority,
    {
      kind: "task",
      title: "direct-task",
      objectiveId: null,
      definition: {
        instruction: "有限の試験",
        acceptanceCriteria: ["完了"],
        allowedPaths: [file],
        readPaths: [],
      },
    },
    () => true,
  );
  assert.equal(created.status, "created");
  const admitted = admitAuthorizedWorkAttempt(
    authority,
    {
      requester: { kind: "local", principalId: authority.principalId },
      kind: "task",
      taskId: created.id,
      workspaceId: "direct",
    },
    () => true,
  );
  assert.equal(admitted.status, "queued");
  assert.throws(() => git("merge", "--no-edit", sourceCommit), {
    status: 1,
  });
  const before = readWorkAttemptState(
    authority,
    created.id,
    admitted.attemptId,
  );
  assert.equal(before.status, "available");
  assert.deepEqual(
    await prepareWorkspaceWorkAttempt(
      authority,
      createTestRepositoryEnvironment(root),
      "direct",
    ),
    {
      status: "blocked",
      reason: "workspace_unavailable",
    },
  );
  assert.deepEqual(
    readWorkAttemptState(authority, created.id, admitted.attemptId),
    before,
  );
  assert.equal(git("rev-parse", "HEAD"), primaryHead);
  assert.equal(git("rev-parse", "MERGE_HEAD"), sourceCommit);
  const direct = await prepareWorkspaceWorkAttempt(
    authority,
    createTestRepositoryEnvironment(root),
    "direct",
    { taskId: created.id, attemptId: admitted.attemptId },
    "standalone",
  );
  assert.equal(direct.status, "prepared");
  assert.equal(direct.item.attemptId, admitted.attemptId);
  assert.equal(
    (await direct.settle({ cleanup: "confirmed", outcome: "completed" }))
      .status,
    "settled",
  );
  assert.equal(git("rev-parse", "HEAD"), primaryHead);
  assert.equal(git("rev-parse", "MERGE_HEAD"), sourceCommit);
  git("merge", "--abort");
});
