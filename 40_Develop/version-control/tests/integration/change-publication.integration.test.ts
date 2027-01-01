/**
 * version-control:integration:change-publicationの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility 選択差分の準備、解除、Revision作成、確認済み通常公開および失敗分類を実Git境界で検証する。
 * @trace RFD-IT-014
 * @level IT
 * @scope version-control、git-adapter、local-repository、bare-remote
 * @boundary RFD-IT-014=Related 2 Blocks: Version Control Port→Git Adapter→Local bare Remote
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { renameSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test from "node:test";

import {
  commitChanges,
  pushAuthorizedWorkspaceRevision,
  pushRepositoryRevision,
  readOriginHttpsRemote,
  readRemoteTarget,
  stagePaths,
  unstagePaths,
} from "../../src/index.ts";
import {
  getRepository,
  resolveVerifiedRepositoryRootFromWorkingDirectory,
} from "../../src/location.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

const repositoryRoot = resolveVerifiedRepositoryRootFromWorkingDirectory(
  import.meta.dirname,
);

/**
 * 試験用Git Commandを固定作業Directoryで実行する。
 *
 * @responsibility Fixture構築と終了状態観測に必要なGit操作だけを同期実行する。
 * @trace RFD-IT-014
 * @input cwd、Git引数および任意の出力符号化を受け取る。
 * @returns stdout文字列を返す。
 * @precondition cwdはRepository-local試験領域内である。
 * @postcondition Commandは完了し子Processを残さない。
 * @effect 試験Fixture Repositoryまたはbare Remoteを変更し得る。
 * @failure 非0終了を試験失敗として送出する。
 * @invariant 実CRDD Repositoryを変更しない。
 * @stimulus gitの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成した一時資源、ListenerまたはProcessを清掃する。
 * @boundary RFD-IT-014=Direct Boundary: version-control Test Source→対象契約
 * @security shellを使わずCredentialを扱わない。
 * @concurrency 各Fixture内で直列実行する。
 */
function git(cwd: string, ...args: readonly string[]): string {
  return execFileSync("git", args, {
    env: fixtureGitEnv(cwd, args),
    cwd,
    encoding: "utf8",
    windowsHide: true,
  }).trim();
}

/** 登録先に一致するHTTPS送信だけに本人資格が付き、再送や代替資格を使わない。 @trace RFD-IT-014 */
test("共有pushは登録先だけを本人資格で一度送信し、失効や送信先差分では発行しない", async (t) => {
  const area = createRepositoryTestDirectory("shared-push-");
  const root = area.path;
  t.after(area.cleanup);
  git(root, "init", "--initial-branch=main");
  git(root, "config", "user.name", "Fixture");
  git(root, "config", "user.email", "fixture@example.invalid");
  git(root, "commit", "--allow-empty", "-m", "Fixture revision");
  const head = git(root, "rev-parse", "HEAD");
  const address = "https://example.invalid/team/repository.git";
  const alternate = "https://example.invalid/team/other.git";
  git(root, "remote", "add", "origin", address);
  git(root, "config", "branch.main.remote", "origin");
  git(root, "config", "branch.main.merge", "refs/heads/main");
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") assert.fail("fixture_not_verified");
  const fixtureToken = "synthetic-test-token";
  const request = { workspaceId: "direct", revisionIdentity: head };
  let token: string | null = fixtureToken;
  let revokeAfterPush = false;
  let changeSettingsAfterPush = false;
  const privateTransport = `http.${address}.sslCAInfo`;
  let pushStatus = 0;
  const credential = { address, readAccessToken: () => token };
  const commands: string[] = [];
  const original = childProcess.spawnSync;
  t.mock.method(childProcess, "spawnSync", ((
    ...args: Parameters<typeof original>
  ) => {
    const [, argv, options] = args;
    const operation = argv?.find(
      (argument) => argument === "push" || argument === "ls-remote",
    );
    if (!operation) return original(...args);
    const environment = options?.env;
    assert.equal(environment?.GIT_ALLOW_PROTOCOL, "https");
    assert.ok(
      argv?.every(
        (argument) =>
          !argument.includes(fixtureToken) && !argument.includes(address),
      ),
    );
    assert.ok(argv?.every((argument) => !argument.startsWith("--force")));
    const settings = Array.from(
      { length: Number(environment?.GIT_CONFIG_COUNT) },
      (_, index) => [
        environment?.[`GIT_CONFIG_KEY_${index}`],
        environment?.[`GIT_CONFIG_VALUE_${index}`],
      ],
    );
    const lastSetting = (name: string) =>
      settings.findLast(([key]) => key === name)?.[1];
    assert.equal(
      lastSetting(`http.${address}.extraHeader`),
      `Authorization: Basic ${Buffer.from(`x-access-token:${fixtureToken}`).toString("base64")}`,
    );
    assert.equal(lastSetting(`http.${address}.followRedirects`), "false");
    assert.equal(lastSetting(`http.${address}.sslVerify`), "true");
    assert.equal(lastSetting("credential.helper"), "");
    commands.push(operation);
    if (operation === "push" && revokeAfterPush) token = null;
    if (operation === "push" && changeSettingsAfterPush)
      git(root, "config", privateTransport, "fixture-only-ca.pem");
    return {
      status: operation === "push" ? pushStatus : 0,
      signal: null,
      stdout: Buffer.from(
        operation === "ls-remote" ? `${head}\trefs/heads/main\n` : "",
      ),
    };
  }) as typeof original);
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });

  assert.equal(
    pushAuthorizedWorkspaceRevision(
      verified.capability,
      request,
      credential,
      () => true,
    ).status,
    "completed",
  );
  assert.deepEqual(commands, ["push", "ls-remote"]);
  commands.length = 0;
  pushStatus = 1;
  assert.equal(
    pushAuthorizedWorkspaceRevision(
      verified.capability,
      request,
      credential,
      () => true,
    ).status,
    "completed",
  );
  assert.deepEqual(commands, ["push", "ls-remote"]);
  pushStatus = 0;
  commands.length = 0;
  git(root, "remote", "set-url", "--push", "origin", alternate);
  assert.equal(
    pushAuthorizedWorkspaceRevision(
      verified.capability,
      request,
      credential,
      () => true,
    ).effectIssued,
    false,
  );
  git(root, "config", "--unset", "remote.origin.pushurl");
  git(root, "config", privateTransport, "fixture-only-ca.pem");
  assert.equal(
    pushAuthorizedWorkspaceRevision(
      verified.capability,
      request,
      credential,
      () => true,
    ).effectIssued,
    false,
  );
  git(root, "config", "--unset", privateTransport);
  token = null;
  assert.equal(
    pushAuthorizedWorkspaceRevision(
      verified.capability,
      request,
      credential,
      () => true,
    ).effectIssued,
    false,
  );
  assert.deepEqual(commands, []);
  token = fixtureToken;
  revokeAfterPush = true;
  const result = pushAuthorizedWorkspaceRevision(
    verified.capability,
    request,
    credential,
    () => true,
  );
  assert.equal(result.status, "unknown");
  assert.equal(result.effectIssued, true);
  assert.equal(result.revisionIdentity, head);
  assert.deepEqual(commands, ["push"]);
  assert.ok(!JSON.stringify(result).includes(fixtureToken));
  commands.length = 0;
  token = fixtureToken;
  revokeAfterPush = false;
  changeSettingsAfterPush = true;
  const changed = pushAuthorizedWorkspaceRevision(
    verified.capability,
    request,
    credential,
    () => true,
  );
  assert.equal(changed.status, "unknown");
  assert.equal(changed.effectIssued, true);
  assert.deepEqual(commands, ["push"]);
});

/** 同名ファイルでもステージ・解除は指定Indexだけを変更する。 @trace RFD-IT-014 */
test("Isolationのステージ・解除・コミットはDirectの作業内容に影響しない", async (t) => {
  const area = createRepositoryTestDirectory("workspace-stage-");
  const root = area.path;
  t.after(area.cleanup);
  const workspaceId = "4ea86344-3ce9-40db-832c-f7639f103ed0";
  const worktree = path.join(
    root,
    ".crdd",
    "workspaces",
    workspaceId,
    "worktree",
  );
  git(root, "init", "--initial-branch=main");
  git(root, "config", "--local", "user.name", "Fixture");
  git(root, "config", "--local", "user.email", "fixture@example.invalid");
  await writeFile(path.join(root, "source.txt"), "base\n");
  git(root, "add", "--", "source.txt");
  git(root, "commit", "-m", "Base");
  git(root, "worktree", "add", "-b", `crdd/workspace/${workspaceId}`, worktree);
  await writeFile(path.join(root, "source.txt"), "direct\n");
  await writeFile(path.join(worktree, "source.txt"), "isolation\n");
  const repository = getRepository(root);
  assert.ok(repository.status === "completed");

  const direct = { paths: ["source.txt"] };
  const isolation = { ...direct, workspaceId };
  const isolatedGitDirectory = path.resolve(
    git(worktree, "rev-parse", "--absolute-git-dir"),
  );
  const observedOperations: string[] = [];
  const marker = path.join(worktree, ".git");
  const heldMarker = path.join(worktree, ".git-held-for-test");
  let hideMarkerAfterRejection = false;
  let markerHidden = false;
  const originalSpawn = childProcess.spawnSync;
  const witness = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof originalSpawn>) => {
      const [command, argv, options] = args;
      if (
        typeof command === "string" &&
        Array.isArray(argv) &&
        options?.cwd === worktree
      ) {
        const operation = [
          "config",
          "add",
          "reset",
          "commit",
          "rev-parse",
        ].find((item) => argv.includes(item));
        if (operation) {
          const gitDir = argv.find((argument) =>
            argument.startsWith("--git-dir="),
          );
          assert.ok(gitDir);
          assert.equal(
            path.resolve(gitDir.slice("--git-dir=".length)),
            isolatedGitDirectory,
          );
          observedOperations.push(operation);
        }
      }
      const result = originalSpawn(...args);
      if (
        hideMarkerAfterRejection &&
        Array.isArray(argv) &&
        argv.includes("commit") &&
        options?.cwd === worktree &&
        result.status !== 0
      ) {
        renameSync(marker, heldMarker);
        markerHidden = true;
      }
      return result;
    },
  );
  syncBuiltinESMExports();
  t.after(() => {
    witness.mock.restore();
    syncBuiltinESMExports();
  });
  assert.equal(
    stagePaths(repository.capability, isolation, {
      authorize: () => true,
      containsSecret: () => false,
    }).status,
    "completed",
  );
  assert.equal(git(root, "show", ":source.txt"), "base");
  assert.equal(git(worktree, "show", ":source.txt"), "isolation");
  assert.equal(
    stagePaths(repository.capability, direct, {
      authorize: () => true,
      containsSecret: () => false,
    }).status,
    "completed",
  );
  assert.equal(
    unstagePaths(repository.capability, isolation, () => true).status,
    "completed",
  );
  assert.equal(git(worktree, "show", ":source.txt"), "base");
  assert.equal(git(root, "show", ":source.txt"), "direct");
  const primaryHead = git(root, "rev-parse", "HEAD");
  assert.equal(
    stagePaths(repository.capability, isolation, {
      authorize: () => true,
      containsSecret: () => false,
    }).status,
    "completed",
  );
  await writeFile(path.join(worktree, "source.txt"), "unstaged later\n");
  const committed = commitChanges(
    repository.capability,
    {
      workspaceId,
      message: "Isolation only",
    },
    () => true,
  );
  assert.equal(committed.status, "completed");
  assert.equal(
    git(worktree, "show", `${committed.revisionIdentity}:source.txt`),
    "isolation",
  );
  assert.equal(git(root, "rev-parse", "HEAD"), primaryHead);
  assert.equal(git(root, "show", ":source.txt"), "direct");
  assert.equal(git(worktree, "diff", "--name-only"), "source.txt");
  assert.deepEqual(observedOperations, [
    "config",
    "add",
    "reset",
    "config",
    "add",
    // コミット前のHEAD（宣言から外れた子の整理に使う、H8）。
    "rev-parse",
    "commit",
    "rev-parse",
  ]);
  const noStagedCommit = { workspaceId, message: "No staged change" };
  assert.equal(
    commitChanges(repository.capability, noStagedCommit, () => true).reason,
    "revision_creation_rejected",
  );
  try {
    hideMarkerAfterRejection = true;
    const unconfirmed = commitChanges(
      repository.capability,
      noStagedCommit,
      () => true,
    );
    assert.equal(markerHidden, true);
    assert.equal(unconfirmed.status, "unknown");
    assert.equal(unconfirmed.revisionIdentity, null);
  } finally {
    hideMarkerAfterRejection = false;
    if (markerHidden) renameSync(heldMarker, marker);
  }
  git(worktree, "checkout", "-b", "different-branch");
  assert.throws(
    () =>
      stagePaths(repository.capability, isolation, {
        authorize: () => true,
        containsSecret: () => false,
      }),
    /worktree_target_mismatch/u,
  );
  assert.equal(git(worktree, "show", ":source.txt"), "isolation");
});

/** 呼出し側が指定した名義は一回のCommitにだけ適用し、認証資格にはしない。 @trace RFD-IT-014 */
test("明示したCommit名義は著者とコミッターの双方に適用しGit設定を変更しない", async (t) => {
  const area = createRepositoryTestDirectory("commit-identity-");
  const fixture = area.path;
  t.after(area.cleanup);
  git(fixture, "init", "--initial-branch=main");
  git(fixture, "config", "--local", "user.name", "Repository default");
  git(fixture, "config", "--local", "user.email", "default@example.invalid");
  git(fixture, "config", "--local", "author.email", "other@example.invalid");
  git(fixture, "config", "--local", "committer.email", "other@example.invalid");
  git(fixture, "commit", "--allow-empty", "-m", "Base");
  const before = git(fixture, "rev-parse", "HEAD");
  const repository = getRepository(fixture);
  assert.ok(repository.status === "completed");
  await writeFile(path.join(fixture, "draft.txt"), "Fixture");
  git(fixture, "add", "--", "draft.txt");
  const staged = git(fixture, "diff", "--cached", "--name-only");
  assert.throws(
    () =>
      commitChanges(
        repository.capability,
        {
          message: "Invalid",
          identity: { name: "Invalid\nName", email: "person@example.invalid" },
        },
        () => true,
      ),
    /change_publication_identity_invalid/u,
  );
  assert.equal(git(fixture, "rev-parse", "HEAD"), before);
  assert.equal(git(fixture, "diff", "--cached", "--name-only"), staged);
  const committed = commitChanges(
    repository.capability,
    {
      message: "Changes",
      identity: { name: "試験利用者", email: "person@example.invalid" },
    },
    () => true,
  );
  assert.equal(committed.status, "completed");
  assert.equal(
    git(fixture, "log", "-1", "--format=%an|%ae|%cn|%ce"),
    "試験利用者|person@example.invalid|試験利用者|person@example.invalid",
  );
  assert.equal(
    git(fixture, "config", "--local", "author.email"),
    "other@example.invalid",
  );
  assert.equal(
    git(fixture, "config", "--local", "committer.email"),
    "other@example.invalid",
  );
  await writeFile(path.join(fixture, "draft.txt"), "Next");
  git(fixture, "add", "--", "draft.txt");
  assert.equal(
    commitChanges(
      repository.capability,
      { message: "Local commit" },
      () => true,
    ).status,
    "completed",
  );
  assert.equal(
    git(fixture, "log", "-1", "--format=%ae|%ce"),
    "other@example.invalid|other@example.invalid",
  );
});

test("共有登録用のorigin観測は資格なしの単一HTTPS設定だけを返す", async () => {
  const area = createRepositoryTestDirectory("registration-origin-");
  const fixture = area.path;
  try {
    git(fixture, "init", "--initial-branch=main");
    const verified = getRepository(fixture);
    assert.equal(verified.status, "completed");
    if (verified.status !== "completed") return;
    assert.equal(readOriginHttpsRemote(verified.capability), null);
    const origin = "https://example.invalid/team/project.git";
    git(fixture, "config", "--local", "remote.origin.url", origin);
    assert.equal(readOriginHttpsRemote(verified.capability), origin);
    const captured = readOriginHttpsRemote(verified.capability, {
      captureConfiguration: true,
    });
    assert.ok(captured);
    assert.equal(captured.address, origin);
    assert.equal(captured.configurationIsCurrent(), true);
    git(fixture, "config", "--local", "user.name", "Fixture");
    assert.equal(captured.configurationIsCurrent(), false);
    assert.equal(readOriginHttpsRemote(verified.capability), origin);
    git(fixture, "config", "--local", "--add", "remote.origin.url", origin);
    assert.equal(readOriginHttpsRemote(verified.capability), null);
    assert.equal(
      readOriginHttpsRemote(verified.capability, {
        captureConfiguration: true,
      }),
      null,
    );
    git(
      fixture,
      "config",
      "--local",
      "--replace-all",
      "remote.origin.url",
      "https://fixture-only@example.invalid/team/project.git",
    );
    assert.equal(readOriginHttpsRemote(verified.capability), null);
  } finally {
    area.cleanup();
  }
});

/**
 * 選択差分だけをRevision化し確認済みRemoteへ通常公開できることを検証する。
 *
 * @responsibility prepare／unprepare、Local RevisionおよびRemote反映を別々に観測する。
 * @trace RFD-IT-014
 * @precondition Repository-local一時領域にLocal Repositoryとbare Remoteを構築する。
 * @stimulus 二ファイルのうち一方だけをprepareし、Revision作成後に確認済み対象へpublishする。
 * @observation 準備領域、Revision Identity、Remote Branchおよび残る作業差分を観測する。
 * @oracle 選択ファイルだけがRevisionとRemoteへ入り、未選択変更は作業領域に残る。
 * @cleanup finallyでLocal／Remote Fixtureを再帰削除する。
 * @boundary RFD-IT-014=Direct Boundary: version-control Test Source→対象契約
 */
test("選択差分だけをRevision化し確認済みRemoteへ通常公開する", async () => {
  const area = createRepositoryTestDirectory("change-publication-");
  const fixture = area.path;
  const local = path.join(fixture, "local");
  const remote = path.join(fixture, "remote.git");
  try {
    await mkdir(local);
    git(local, "init", "--initial-branch=main");
    git(local, "config", "user.name", "CRDD Test");
    git(local, "config", "user.email", "crdd-test@example.invalid");
    await writeFile(path.join(local, "selected.txt"), "base\n", "utf8");
    await writeFile(path.join(local, "remaining.txt"), "base\n", "utf8");
    git(local, "add", "--", "selected.txt", "remaining.txt");
    git(local, "commit", "--quiet", "--message", "base");
    git(fixture, "init", "--bare", remote);
    git(local, "remote", "add", "origin", remote);
    git(local, "push", "--quiet", "--set-upstream", "origin", "main");

    await writeFile(path.join(local, "selected.txt"), "selected\n", "utf8");
    await writeFile(path.join(local, "remaining.txt"), "remaining\n", "utf8");
    const verified = getRepository(local);
    assert.equal(verified.status, "completed");
    if (verified.status !== "completed") return;
    const target = readRemoteTarget(verified.capability);
    assert.equal(target.status, "available");
    assert.equal(target.destination, "origin");
    assert.equal(target.branch, "main");
    assert.equal(target.localBranch, "main");
    assert.equal(target.revisionIdentity, git(local, "rev-parse", "HEAD"));
    git(local, "tag", "main");
    git(local, "config", "branch.main.merge", "refs/heads/release");
    const distinct = readRemoteTarget(verified.capability);
    assert.equal(distinct.branch, "release");
    assert.equal(distinct.localBranch, "main");
    assert.equal(distinct.revisionIdentity, target.revisionIdentity);
    git(local, "tag", "-d", "main");
    git(local, "config", "branch.main.merge", "refs/heads/main");

    // ローカル設定の観測だけで分類し、URLや未登録名を公開しない。
    for (const destination of [".", "チーム/共有"]) {
      if (destination !== ".") git(local, "remote", "add", destination, remote);
      git(local, "config", "branch.main.remote", destination);
      assert.equal(
        readRemoteTarget(verified.capability).destination,
        destination,
      );
    }
    for (const destination of [
      "https://dummy:synthetic-secret@example.invalid/repo",
      remote,
      "unregistered",
    ]) {
      git(local, "config", "branch.main.remote", destination);
      const rejected = readRemoteTarget(verified.capability);
      assert.equal(rejected.status, "unknown");
      assert.equal(rejected.destination, null);
      assert.equal(JSON.stringify(rejected).includes(destination), false);
    }
    git(local, "config", "branch.main.remote", "origin");
    const originalSpawn = childProcess.spawnSync;
    try {
      for (const scenario of [
        "missing",
        "failed",
        "error",
        "signal",
        "mixed",
      ] as const) {
        childProcess.spawnSync = ((
          file: string,
          argv: readonly string[],
          options: object,
        ) => {
          const index = argv.indexOf("config");
          if (index >= 0 && argv[index + 1] === "--get") {
            const missing =
              scenario === "missing" ||
              (scenario === "mixed" &&
                argv[index + 2] === "branch.main.remote");
            return {
              status: missing ? 1 : 2,
              signal: scenario === "signal" ? "SIGTERM" : null,
              error:
                scenario === "error"
                  ? new Error("synthetic config failure")
                  : undefined,
              stdout: Buffer.alloc(0),
              stderr: Buffer.alloc(0),
              output: [],
              pid: 1,
            };
          }
          return originalSpawn(file, argv, options);
        }) as typeof childProcess.spawnSync;
        syncBuiltinESMExports();
        const observed = readRemoteTarget(verified.capability);
        assert.equal(
          observed.status,
          scenario === "missing" ? "not_configured" : "unknown",
        );
        assert.equal(observed.destination, null);
      }
    } finally {
      childProcess.spawnSync = originalSpawn;
      syncBuiltinESMExports();
    }

    const prepared = stagePaths(
      verified.capability,
      {
        paths: ["selected.txt", "remaining.txt"],
      },
      { authorize: () => true, containsSecret: () => false },
    );
    assert.equal(prepared.status, "completed");
    const unprepared = unstagePaths(
      verified.capability,
      {
        paths: ["remaining.txt"],
      },
      () => true,
    );
    assert.equal(unprepared.status, "completed");
    const revision = commitChanges(
      verified.capability,
      {
        message: "m".repeat(4097),
      },
      () => true,
    );
    assert.equal(revision.status, "completed");
    assert.ok(revision.revisionIdentity);
    const confirmed = readRemoteTarget(verified.capability);
    assert.ok(confirmed.destinationIdentity);
    const push = {
      workspaceId: "direct",
      destination: "origin",
      destinationIdentity: confirmed.destinationIdentity,
      branch: "main",
      revisionIdentity: revision.revisionIdentity,
      humanConfirmed: true,
    } as const;
    // 確認後にRevisionが変われば、送信前に拒否する。
    const changed = pushRepositoryRevision(
      verified.capability,
      {
        ...push,
        revisionIdentity: "0".repeat(40),
      },
      () => true,
    );
    assert.equal(changed.status, "blocked");
    assert.equal(changed.reason, "publication_revision_changed");
    assert.equal(changed.effectIssued, false);
    // Directでも、上流ブランチ名がローカルブランチ名と違えば送らない。
    git(local, "config", "branch.main.merge", "refs/heads/release");
    const renamed = pushRepositoryRevision(
      verified.capability,
      {
        ...push,
        branch: "release",
      },
      () => true,
    );
    assert.equal(renamed.status, "blocked");
    assert.equal(renamed.reason, "repository_action_not_authorized");
    assert.equal(renamed.effectIssued, false);
    git(local, "config", "branch.main.merge", "refs/heads/main");
    const publication = pushRepositoryRevision(
      verified.capability,
      push,
      () => true,
    );
    assert.equal(publication.status, "completed");
    assert.equal(git(local, "diff", "--name-only"), "remaining.txt");
    assert.equal(
      git(fixture, "--git-dir", remote, "rev-parse", "refs/heads/main"),
      revision.revisionIdentity,
    );
  } finally {
    area.cleanup();
  }
});

/**
 * 確認済みの送信先と照合できない送信は、Remote Effectを発行しないことを検証する。
 *
 * @responsibility 送信先の確認値がない要求を、作業領域の種類によらず公開前に拒否する。
 * @trace RFD-IT-014
 * @precondition 実Git Repositoryを持つが、送信先の確認値を渡さない。
 * @stimulus Directへpush_commitを一度要求する。
 * @observation status、reason、Effect発行および再送／Force fieldを観測する。
 * @oracle blockedかつEffect 0、自動再送0、Force公開0となる。Revisionの変化による拒否は実Gitの送信試験で確認する。
 * @cleanup N/A: Effect前拒否でRepositoryを変更しない。
 * @boundary RFD-IT-014=Direct Boundary: version-control Test Source→対象契約
 */
test("確認済みの送信先と照合できなければ公開Effect前に拒否する", () => {
  const verified = getRepository(repositoryRoot);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") return;
  const result = pushRepositoryRevision(
    verified.capability,
    {
      workspaceId: "direct",
      destination: "origin",
      branch: "main",
      revisionIdentity: "0".repeat(40),
      humanConfirmed: true,
    },
    () => true,
  );
  assert.equal(result.status, "blocked");
  assert.equal(result.effectIssued, false);
  assert.equal(result.reason, "repository_action_not_authorized");
});

/**
 * 通常公開の通信断と反映再観測不能を成功へ畳まず再送しないことを検証する。
 *
 * @responsibility Push要求とRemote反映観測の失敗段階を区別し、同じ公開Effectを自動再送しないことを検証する。
 * @trace RFD-IT-014
 * @precondition 固定Revisionを返し、公開または再観測だけを失敗させる差替Runnerを用意する。
 * @stimulus 通信断ScenarioとRemote観測不能Scenarioを各一回実行する。
 * @observation status、reason、Effect発行・確認、Command回数および再送fieldを観測する。
 * @oracle 両Scenarioはunknownとなり、Effect発行段階を保持し、自動再送とForce公開は0である。
 * @cleanup N/A: 差替Runnerは実RepositoryとRemoteを変更しない。
 * @boundary RFD-IT-014=Direct Boundary: version-control Test Source→対象契約
 */
test("通常公開の通信断と反映再観測不能を成功へ畳まず再送しない", (t) => {
  const verified = getRepository(repositoryRoot);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") return;
  const revisionIdentity = "1".repeat(40);
  const address = "https://example.invalid/repository.git";
  const request = {
    operation: "push_commit" as const,
    workspaceId: "direct",
    destination: "origin",
    destinationIdentity: createHash("sha256").update(address).digest("hex"),
    branch: "main",
    revisionIdentity,
    humanConfirmed: true as const,
  };
  // 送信先の観測（現在のブランチ・上流・登録済みのRemote）には固定の値を返す。
  const observed = (args: readonly string[]) => {
    const reply = (text: string, status = 0) => ({
      error: undefined,
      status,
      stdout: Buffer.from(text),
    });
    if (args[0] === "symbolic-ref") return reply("refs/heads/main");
    if (args[0] === "config" && args[2] === "branch.main.remote")
      return reply("origin");
    if (args[0] === "config" && args[2] === "branch.main.merge")
      return reply("refs/heads/main");
    if (args[0] === "check-ref-format") return reply("");
    // 入力を求めないsshの指定を作るための設定の観測（未設定）。
    if (args[0] === "config" && args.includes("core.sshCommand"))
      return reply("", 1);
    if (args[0] === "remote" && args.length === 1) return reply("origin");
    if (args[0] === "remote" && args[1] === "get-url") return reply(address);
    return null;
  };

  const communicationCalls: readonly string[][] = [];
  const communicationRunner = (
    _repositoryRoot: string,
    args: readonly string[],
  ) => {
    const fixed = observed(args);
    if (fixed) return fixed;
    (communicationCalls as string[][]).push([...args]);
    return args[0] === "rev-parse"
      ? { error: undefined, status: 0, stdout: Buffer.from(revisionIdentity) }
      : {
          error: new Error("simulated communication loss"),
          status: null,
          stdout: Buffer.alloc(0),
        };
  };
  const originalSpawn = childProcess.spawnSync;
  t.after(() => {
    childProcess.spawnSync = originalSpawn;
    syncBuiltinESMExports();
  });
  const install = (runner: typeof communicationRunner) => {
    childProcess.spawnSync = ((
      file: string,
      argv: readonly string[],
      options: { cwd?: string },
    ) => {
      assert.match(path.basename(file), /^git(?:\.exe)?$/iu);
      assert.equal(options.cwd, repositoryRoot);
      const index = argv.findIndex((arg) =>
        [
          "rev-parse",
          "push",
          "ls-remote",
          "symbolic-ref",
          "config",
          "check-ref-format",
          "remote",
        ].includes(arg),
      );
      assert.ok(index >= 0);
      const result = runner(repositoryRoot, argv.slice(index));
      return {
        ...result,
        stderr: Buffer.alloc(0),
        signal: null,
        output: [],
        pid: 1,
      };
    }) as unknown as typeof childProcess.spawnSync;
    syncBuiltinESMExports();
  };
  install(communicationRunner);
  const communication = pushRepositoryRevision(
    verified.capability,
    request,
    () => true,
  );
  assert.equal(communication.status, "unknown");
  assert.equal(communication.reason, "publication_result_unknown");
  assert.equal(communication.effectIssued, true);
  assert.equal(communicationCalls.length, 2);

  const observationCalls: string[][] = [];
  const observationRunner = (
    _repositoryRoot: string,
    args: readonly string[],
  ) => {
    const fixed = observed(args);
    if (fixed) return fixed;
    observationCalls.push([...args]);
    if (args[0] === "rev-parse")
      return {
        error: undefined,
        status: 0,
        stdout: Buffer.from(revisionIdentity),
      };
    if (args[0] === "push")
      return { error: undefined, status: 0, stdout: Buffer.alloc(0) };
    return { error: undefined, status: 1, stdout: Buffer.alloc(0) };
  };
  install(observationRunner);
  const observation = pushRepositoryRevision(
    verified.capability,
    request,
    () => true,
  );
  assert.equal(observation.status, "unknown");
  assert.equal(observation.reason, "publication_observation_unknown");
  assert.equal(observation.effectIssued, true);
  assert.equal(observationCalls.length, 3);
  // Signal終了は発行済みの不明であり、拒否・未実施へ読み替えない。
  childProcess.spawnSync = ((_file: unknown, args: unknown) => ({
    error: undefined,
    status: (args as string[]).includes("config") ? 1 : null,
    signal: (args as string[]).includes("config") ? null : "SIGTERM",
    stdout: Buffer.alloc(0),
    stderr: null,
    output: [],
    pid: 1,
  })) as unknown as typeof childProcess.spawnSync;
  syncBuiltinESMExports();
  // ステージは子（gitlink）の扱いを決めるIndexの観測を先に行うため、その観測の中断ではaddを発行しない。
  const stageInterrupted = stagePaths(
    verified.capability,
    {
      paths: ["synthetic-only.txt"],
    },
    { authorize: () => true, containsSecret: () => false },
  );
  assert.equal(stageInterrupted.status, "blocked");
  assert.equal(stageInterrupted.effectIssued, false);
  assert.equal(stageInterrupted.reason, "prepare_inspection_unavailable");
  const interrupted = unstagePaths(
    verified.capability,
    {
      paths: ["synthetic-only.txt"],
    },
    () => true,
  );
  assert.equal(interrupted.status, "unknown");
  assert.equal(interrupted.effectIssued, true);
  assert.equal(interrupted.reason, "repository_effect_unknown");
});
