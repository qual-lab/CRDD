/**
 * coordinator:integration:repository-operation-runtimeの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:integration:repository-operation-runtimeが所有する検証責務を実行する。
 * @trace PRL-IT-012
 * @level IT
 * @scope repository、operation、runtime
 * @boundary PRL-IT-012=Related 2 Blocks: CLI・MCP Adapter→Coordinator Application Port→Core
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";
import type { TestContext } from "node:test";
import test from "node:test";
import { runInNewContext } from "node:vm";
import {
  getRepository,
  type Repository,
  readRepositoryRevision,
  resolveVerifiedRepositoryRoot,
  resolveVerifiedRepositoryRootFromWorkingDirectory,
} from "@qual-lab/crdd-version-control";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import {
  bindWorkExternalSendPolicySource,
  borrowCoordinatorRecoveryRepository,
  borrowOwnedDockerExecutionPaths,
  ensureRepositoryExecutionDataAreaFromWorkingDirectory,
  getOwnedHostRecoveryId,
  recoveryStorageInput,
  requireReadyRepositoryExecutionDataArea,
  resolveExecutionStorageDirectory,
  resolveRepositoryExecutionDataPaths,
  verifyOwnedMountCapability,
  verifyOwnedOperationManagementMountBinding,
  verifyRepositoryBindingCapability,
} from "../../src/lifecycle/host.ts";
import {
  createRecoveryRepositoryReplacementFixture,
  writeRepositoryFixture,
} from "../support/recovery-repository.ts";
import { startFixtureTaskHost } from "../support/task-host-fixture.ts";

const firstRevision = "1".repeat(40);
const secondRevision = "2".repeat(40);

/**
 * 現行の実体ID取得点が同じOS別表現・拒否境界を持つことを確認する。
 * @responsibility Windows限定変換の境界と他の識別条件の維持を反証する。
 * @trace PRL-IT-012
 * @precondition 現行の実関数と同じSourceの私有依存関数をFilesystem観測だけの代役へ接続する。
 * @stimulus 符号境界、ゼロ、範囲外、POSIX、型・link・dev・時刻不正を与える。
 * @observation 返されたIDまたは拒否例外を観測する。
 * @oracle 同じ64bitだけを保存し、既存の識別不能条件を拒否する。
 * @cleanup N/A: メモリだけで外部Effectを発行しない。
 * @boundary 各Ownerの実体識別関数→OS観測値。
 */
test("現行の実体ID取得点はWindowsだけ符号を補正し他の拒否条件を維持する", () => {
  const sample = fs.lstatSync(import.meta.dirname, { bigint: true });
  for (const [sourcePath, names] of [
    ["../../../version-control/src/repository/layout.ts", ["identity"]],
    ["../../../configuration-model/src/storage/store.ts", ["identity"]],
    ["../../src/lifecycle/host.ts", ["readFilesystemIdentity"]],
  ] as const) {
    const source = stripTypeScriptTypes(
      fs.readFileSync(new URL(sourcePath, import.meta.url), "utf8"),
    );
    const dependencies = sourcePath.includes(
      "configuration-model/src/storage/store.ts",
    )
      ? source.match(/function normalizeFileId\([\s\S]*?\r?\n\}/u)?.[0]
      : "";
    if (sourcePath.includes("configuration-model/src/storage/store.ts"))
      assert.ok(dependencies, "normalizeFileId");
    for (const name of names) {
      const body = source.match(
        new RegExp(`function ${name}\\([\\s\\S]*?\\r?\\n\\}`, "u"),
      )?.[0];
      assert.ok(body, name);
      for (const platform of ["win32", "linux"]) {
        const metadata: fs.BigIntStats = Object.assign(
          Object.create(Object.getPrototypeOf(sample)),
          sample,
          {
            isFile: () => true,
            isDirectory: () => true,
            isSymbolicLink: () => false,
            size: 1n,
          },
        );
        const observe = runInNewContext(`${dependencies}\n(${body})`, {
          process: { platform },
          fs: { lstatSync: () => metadata, fstatSync: () => metadata },
        }) as (...args: unknown[]) => { ino: bigint };
        const args = sourcePath.includes("layout.ts")
          ? [metadata, "directory"]
          : sourcePath.includes("configuration-model/src/storage/store.ts")
            ? [metadata]
            : ["fixture"];
        for (const ino of [1n, 42n, 1n << 63n]) {
          metadata.ino = ino;
          assert.equal(observe(...args).ino, ino, `${name}/${platform}`);
        }
        for (const ino of [-(1n << 63n), -1n]) {
          metadata.ino = ino;
          if (platform === "win32")
            assert.equal(observe(...args).ino, BigInt.asUintN(64, ino));
          else assert.throws(() => observe(...args));
        }
        for (const ino of [0n, -(1n << 63n) - 1n, undefined, 42, "-1"]) {
          Reflect.set(metadata, "ino", ino);
          assert.throws(() => observe(...args));
        }
        metadata.ino = 42n;
        for (const field of ["dev", "birthtimeNs"] as const) {
          const original = metadata[field];
          metadata[field] = 0n;
          assert.throws(() => observe(...args));
          metadata[field] = original;
        }
        metadata.isFile = () => false;
        metadata.isDirectory = () => false;
        assert.throws(() => observe(...args));
        metadata.isFile = () => true;
        metadata.isDirectory = () => true;
        metadata.isSymbolicLink = () => true;
        assert.throws(() => observe(...args));
      }
    }
  }
});

/**
 * Windowsの上位bit付き実体IDを操作の作成・再検証・回収へ接続する。
 * @responsibility Directory・File・descriptorの識別表現を全取得点で一致させる。
 * @trace PRL-IT-012
 * @precondition Repository内の自己生成領域だけを使用する。
 * @stimulus 全statに符号付き64bit表現を与え操作を生成・再検証・回収する。
 * @observation Capabilityの有効性と終了後の不存在を観測する。
 * @oracle 負表現でも同じ実体だけを受理し元の操作を回収できる。
 * @cleanup stat代役を復元し所有操作を回収する。
 * @boundary Coordinator所有領域→Filesystem。
 */
test("Windowsの上位bit付きIDで操作作成・再検証・回収が成立する", {
  skip: process.platform !== "win32",
}, async (t) => {
  for (const name of ["lstatSync", "fstatSync"] as const) {
    const original = fs[name];
    t.mock.method(fs, name, (...args: unknown[]) => {
      const metadata = Reflect.apply(original, fs, args) as
        | fs.BigIntStats
        | fs.Stats
        | undefined;
      if (metadata && typeof metadata.ino === "bigint")
        metadata.ino = BigInt.asIntN(64, metadata.ino | (1n << 63n));
      return metadata;
    });
  }
  const { reference, managementCapability, finish } = await workOperation(t);
  assert.ok(
    verifyRepositoryBindingCapability(
      reference,
      managementCapability,
      "external_send",
    ),
  );
  finish();
});

/**
 * 現行の試行に対応するマウント先とDocker作業用パスを照合する。
 * @responsibility 実体照合の重複と、元Host終了後の再利用を防ぐ。
 * @trace PRL-IT-012
 * @precondition 現在Repository内の試験一時領域だけを使用する。
 * @stimulus 現行の試行を引き渡し、二つの入口からHostの子Directoryを照合し、清掃後に再検証する。
 * @observation 正規マウント先とDocker用パス、子実体の観測回数、清掃結果。
 * @oracle 各入口で子実体を一回ずつ照合し、同じHostのものだけを返す。終了後は拒否する。
 * @cleanup Hostを清掃し、同じ試行の終端と実行枠の不存在を確認する。
 * @boundary PRL-IT-012=Direct Boundary: 分割試行のHost→マウントとDockerパス。
 */
test("分割試行のHostは各パスを一回照合し清掃後は使えない", async (t) => {
  const {
    managementCapability: management,
    mountCapability: mount,
    finish,
  } = await workOperation(t);
  const mounts = verifyOwnedMountCapability(mount);
  const observeIdentity = t.mock.method(fs, "lstatSync");
  try {
    assert.deepEqual(
      verifyOwnedOperationManagementMountBinding(management, mount).mounts,
      mounts,
    );
    for (const child of Object.values(mounts))
      assert.equal(
        observeIdentity.mock.calls.filter(
          ({ arguments: [target, options] }) =>
            target === child && options?.bigint === true,
        ).length,
        1,
      );
    observeIdentity.mock.resetCalls();
    assert.deepEqual(borrowOwnedDockerExecutionPaths(management), {
      tmp: mounts.tmp,
      management: mounts.management,
    });
    for (const child of Object.values(mounts))
      assert.equal(
        observeIdentity.mock.calls.filter(
          ({ arguments: [target, options] }) =>
            target === child && options?.bigint === true,
        ).length,
        1,
      );
  } finally {
    observeIdentity.mock.restore();
  }
  finish();
  assert.throws(() => verifyOwnedMountCapability(mount));
  assert.throws(() =>
    verifyOwnedOperationManagementMountBinding(management, mount),
  );
  assert.throws(() => borrowOwnedDockerExecutionPaths(management));
});

/**
 * temporaryRepositoryのTest準備責務を実行する。
 *
 * @responsibility temporaryRepositoryがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace PRL-IT-012
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus temporaryRepositoryを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
 */
function temporaryRepository(
  t: TestContext,
  parent = requireReadyRepositoryExecutionDataArea(
    ensureRepositoryExecutionDataAreaFromWorkingDirectory(
      import.meta.dirname,
      "tests",
    ),
    "repository_fixture_root",
  ).directory,
) {
  const root = fs.mkdtempSync(path.join(parent, "crdd-operation-repository-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  writeRepositoryFixture(root);
  return root;
}

/** 正常な元リポジトリで発行した参照を、改訂の負例にも使う。 @trace PRL-IT-012 */
function captureFixtureRevision(root: string) {
  const repo = getRepository(root);
  assert.equal(repo.status, "completed");
  assert.equal(
    readRepositoryRevision(repo.capability)?.revisionIdentity,
    firstRevision,
  );
  return repo.capability;
}

/** 自己生成Repoの現行試行を、改訂を照合する本物の送信方針参照に接続する。 @trace PRL-IT-012 */
async function workOperation(
  t: TestContext,
  configure?: (root: string) => void,
) {
  const fixture = createRepositoryTestDirectory("work-operation-repository-");
  const root = fixture.path;
  const onExit: (() => void)[] = [];
  t.after(() => {
    for (const close of onExit.toReversed()) close();
    fixture.cleanup();
  });
  writeRepositoryFixture(root);
  configure?.(root);
  const host = await startFixtureTaskHost(root, "repository-operation", onExit);
  const reference = bindWorkExternalSendPolicySource(host.managementCapability);
  assert.ok(reference);
  return { ...host, root, reference };
}

/**
 * 保存先と名前付き領域の解決を、最寄りGit境界の一回観測へ結合する。
 * @trace PRL-IT-012
 * @precondition 自己生成Repositoryの配下に作業Directoryがある。
 * @stimulus 正規Rootの確認と、二つのCoordinator入口を同じ起点で個別に呼ぶ。
 * @observation `.git/HEAD`を開いた回数と返却された正規Root・保存先。
 * @oracle 一回の配置探索と同数で同じRootを返し、内部Rootは公開しない。
 * @cleanup 代役を復元し、終了時に自己生成Rootだけを回収する。
 * @boundary 最寄りRootの読取り。保存・回復・実Dockerを実行しない。
 */
test("保存先と名前付き領域は最寄りGit配置を重ねて観測しない", (t) => {
  const root = temporaryRepository(t);
  const nested = path.join(root, "nested");
  fs.mkdirSync(nested);
  const head = path.join(root, ".git", "HEAD");
  const open = fs.openSync;
  let opens = 0;
  const watched = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === head) opens++;
      return Reflect.apply(open, fs, args);
    },
  );
  try {
    assert.equal(
      resolveVerifiedRepositoryRootFromWorkingDirectory(nested),
      root,
    );
    const baseline = opens;
    assert.ok(baseline > 0);
    opens = 0;
    assert.deepEqual(resolveExecutionStorageDirectory(nested), {
      directory: root,
    });
    assert.equal(opens, baseline);
    const repository = getRepository(root);
    assert.equal(repository.status, "completed");
    if (repository.status !== "completed") throw Error("fixture");
    opens = 0;
    const paths = resolveRepositoryExecutionDataPaths(repository.capability);
    assert.equal(paths?.repositoryRoot, root);
    assert.equal(paths?.locks, path.join(root, ".crdd", "lock"));
    assert.equal(Object.hasOwn(paths ?? {}, "root"), false);
    assert.equal(opens, baseline);
  } finally {
    watched.mock.restore();
  }
});

/**
 * 現行回復の保存先はGitの改訂ではなく保存先の実体に結び付く。
 * @trace PRL-IT-012
 * @stimulus HEADとGit管理Directoryを変え、最後に同名の別実体へ置き換える。
 * @oracle Git側だけの変化は回復を止めず、保存先の実体変更は拒否する。
 * @boundary 回復入口とVersion Controlの実観測。保存・Docker・AIは呼ばない。
 */
test("回復の保存先はHEADやGit管理Directoryの変更で失効せず別実体を拒否する", async (t) => {
  const fixture = createRecoveryRepositoryReplacementFixture(t);
  const verified = getRepository(fixture.root);
  assert.equal(verified.status, "completed");
  const recovery = borrowCoordinatorRecoveryRepository(verified.capability);
  const input = recoveryStorageInput(recovery);
  assert.ok(input);
  assert.deepEqual(Object.keys(input).sort(), [
    "purpose",
    "revalidate",
    "root",
  ]);
  const canonicalRoot = fs.realpathSync.native(fixture.root);
  assert.deepEqual(input.root, { directory: canonicalRoot });
  assert.ok(recovery);
  assert.equal(recovery.root, verified.capability);
  assert.equal(recovery.purpose, "recovery");
  assert.equal(resolveVerifiedRepositoryRoot(recovery.root), canonicalRoot);
  assert.equal(Object.isFrozen(recovery), true);
  assert.equal("root" in { ...recovery }, false);
  assert.equal("purpose" in { ...recovery }, false);
  assert.equal(JSON.stringify(recovery).includes('"root"'), false);
  assert.equal(JSON.stringify(recovery).includes('"purpose"'), false);
  assert.equal("operationId" in recovery, false);

  assert.equal(recovery.revalidate(), true);
  assert.equal(input.revalidate(), true);
  fixture.changeHead();
  assert.equal(recovery.revalidate(), true);
  assert.equal(input.revalidate(), true);
  await fixture.replaceGitDirectory();
  assert.equal(recovery.revalidate(), true);
  assert.equal(input.revalidate(), true);
  await fixture.replaceRoot();
  assert.equal(recovery.revalidate(), false);
  assert.equal(input.revalidate(), false);
});

test("確定済み保存先の回復ReaderはGit配置を再観測しない", (t) => {
  const root = temporaryRepository(t);
  const issued = getRepository(root);
  assert.equal(issued.status, "completed");
  const open = fs.openSync;
  let gitReads = 0;
  const gitPrefix = path.join(root, ".git") + path.sep;
  const interception = t.mock.method(fs, "openSync", ((
    target: fs.PathLike,
    ...args: unknown[]
  ) => {
    if (String(target).startsWith(gitPrefix)) gitReads++;
    return Reflect.apply(open, fs, [target, ...args]);
  }) as typeof fs.openSync);
  try {
    const repository = borrowCoordinatorRecoveryRepository(
      issued.capability,
      root,
    );
    const input = recoveryStorageInput(repository);
    assert.ok(input);
    for (let index = 0; index < 3; index++)
      assert.equal(input.revalidate(), true);
    assert.equal(gitReads, 0);
  } finally {
    interception.mock.restore();
  }
});

/**
 * linkedRepositoryのTest準備責務を実行する。
 *
 * @responsibility linkedRepositoryがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace PRL-IT-012
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus linkedRepositoryを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
 */
function linkedRepository(t: TestContext) {
  const parent = fs.mkdtempSync(
    path.join(
      requireReadyRepositoryExecutionDataArea(
        ensureRepositoryExecutionDataAreaFromWorkingDirectory(
          import.meta.dirname,
          "tests",
        ),
        "linked_fixture",
      ).directory,
      "crdd-operation-linked-repository-",
    ),
  );
  const root = path.join(parent, "linked");
  const commonGitDirectory = path.join(parent, "main.git");
  const git = path.join(commonGitDirectory, "worktrees", "linked");
  fs.mkdirSync(root);
  fs.mkdirSync(path.join(commonGitDirectory, "refs", "heads"), {
    recursive: true,
  });
  fs.mkdirSync(git, { recursive: true });
  fs.writeFileSync(path.join(root, ".git"), `gitdir: ${git}\n`, "utf8");
  fs.writeFileSync(path.join(git, "commondir"), "../..\n", "utf8");
  fs.writeFileSync(path.join(git, "HEAD"), "ref: refs/heads/main\n", "utf8");
  fs.writeFileSync(
    path.join(commonGitDirectory, "config"),
    "[core]\n\trepositoryformatversion = 0\n\tbare = false\n",
    "utf8",
  );
  fs.writeFileSync(
    path.join(commonGitDirectory, "refs", "heads", "main"),
    `${firstRevision}\n`,
    "utf8",
  );
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  return { root, commonGitDirectory };
}

/** 分割試行の送信方針参照は同じ操作と改訂にだけ結び付く。 @trace PRL-IT-012 */
test("分割試行の送信方針参照は同じ操作と改訂にだけ結び付く", async (t) => {
  const { root, reference, managementCapability, owned, finish } =
    await workOperation(t);
  const bound = verifyRepositoryBindingCapability(
    reference,
    managementCapability,
    "external_send",
  );
  assert.ok(bound);
  assert.deepEqual(bound, {
    operationId: getOwnedHostRecoveryId(owned).slice("host-operation.".length),
    revision: firstRevision,
    repositoryBound: true,
    revisionCurrent: true,
  });
  assert.deepEqual(Reflect.ownKeys(reference), []);
  assert.equal(JSON.stringify(bound).includes(root), false);
  assert.equal(
    bindWorkExternalSendPolicySource(managementCapability),
    reference,
  );
  assert.equal(
    verifyRepositoryBindingCapability(
      {},
      managementCapability,
      "external_send",
    ),
    null,
  );
  assert.equal(
    verifyRepositoryBindingCapability(reference, {}, "external_send"),
    null,
  );
  finish();
  assert.equal(
    verifyRepositoryBindingCapability(
      reference,
      managementCapability,
      "external_send",
    ),
    null,
  );
});

/** 分割試行の開始後にHEADが変われば元の送信方針参照は失効する。 @trace PRL-IT-012 */
test("分割試行の開始後にHEADが変われば元の送信方針参照は失効する", async (t) => {
  const { root, reference, managementCapability, finish } =
    await workOperation(t);
  const before = verifyRepositoryBindingCapability(
    reference,
    managementCapability,
    "external_send",
  );
  assert.equal(before?.revision, firstRevision);
  const branch = path.join(root, ".git", "refs", "heads", "main");
  try {
    fs.writeFileSync(branch, `${secondRevision}\n`, "utf8");
    assert.equal(
      verifyRepositoryBindingCapability(
        reference,
        managementCapability,
        "external_send",
      ),
      null,
    );
    assert.equal(bindWorkExternalSendPolicySource(managementCapability), null);
  } finally {
    fs.writeFileSync(branch, `${firstRevision}\n`, "utf8");
  }
  finish();
});

/** 分割試行はdetached HEADとpacked refでも開始改訂を照合する。 @trace PRL-IT-012 */
test("分割試行はdetached HEADとpacked refでも開始改訂を照合する", async (t) => {
  const detached = await workOperation(t, (root) => {
    fs.writeFileSync(
      path.join(root, ".git", "HEAD"),
      `${firstRevision}\n`,
      "utf8",
    );
  });
  assert.equal(
    verifyRepositoryBindingCapability(
      detached.reference,
      detached.managementCapability,
      "external_send",
    )?.revision,
    firstRevision,
  );
  const packed = await workOperation(t, (root) => {
    fs.rmSync(path.join(root, ".git", "refs", "heads", "main"));
    fs.writeFileSync(
      path.join(root, ".git", "packed-refs"),
      `# pack-refs with: peeled fully-peeled sorted\n${secondRevision} refs/heads/main\n`,
      "utf8",
    );
  });
  assert.equal(
    verifyRepositoryBindingCapability(
      packed.reference,
      packed.managementCapability,
      "external_send",
    )?.revision,
    secondRevision,
  );
  assert.equal(
    verifyRepositoryBindingCapability(
      detached.reference,
      packed.managementCapability,
      "external_send",
    ),
    null,
  );
  detached.finish();
  packed.finish();
});

/**
 * SHA-256 RepositoryはOperation capability発行前の専用preflightで拒否するを検証する。
 *
 * @responsibility SHA-256 RepositoryはOperation capability発行前の専用preflightで拒否するの合否判定を所有する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus SHA-256 RepositoryはOperation capability発行前の専用preflightで拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
 */
test("Git入口はSHA-256 Repositoryに操作用Capabilityを発行しない", (t) => {
  const repository = temporaryRepository(t);
  const prior = getRepository(repository);
  assert.equal(prior.status, "completed");
  assert.ok(prior.capability);
  const priorRecovery = recoveryStorageInput(
    borrowCoordinatorRecoveryRepository(prior.capability),
  );
  assert.ok(priorRecovery);
  const revision = "a".repeat(64);
  fs.writeFileSync(
    path.join(repository, ".git", "refs", "heads", "main"),
    `${revision}\n`,
    "utf8",
  );
  fs.writeFileSync(
    path.join(repository, ".git", "config"),
    "[core]\n\trepositoryformatversion = 1\n\tbare = false\n[extensions]\n\tobjectformat = sha256\n",
    "utf8",
  );
  assert.deepEqual(getRepository(repository), {
    status: "blocked",
    reason: "repository_object_format_unsupported",
    objectFormat: "sha256",
    capability: null,
  });
  assert.equal(priorRecovery.revalidate(), true);
  assert.equal(
    recoveryStorageInput(borrowCoordinatorRecoveryRepository(prior.capability)),
    null,
  );
});

/**
 * 宣言Object Formatとdetached／loose／packed Revision幅の不一致をpreflightで拒否するを検証する。
 *
 * @responsibility 宣言Object Formatとdetached／loose／packed Revision幅の不一致をpreflightで拒否するの合否判定を所有する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 宣言Object Formatとdetached／loose／packed Revision幅の不一致をpreflightで拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
 */
test("宣言Object Formatとdetached／loose／packed Revision幅の不一致をpreflightで拒否する", (t) => {
  const detached = temporaryRepository(t);
  const detachedRef = captureFixtureRevision(detached);
  fs.writeFileSync(
    path.join(detached, ".git", "HEAD"),
    `${"a".repeat(64)}\n`,
    "utf8",
  );
  assert.equal(readRepositoryRevision(detachedRef), null);

  const loose = temporaryRepository(t);
  const looseRef = captureFixtureRevision(loose);
  fs.writeFileSync(
    path.join(loose, ".git", "refs", "heads", "main"),
    `${"b".repeat(64)}\n`,
    "utf8",
  );
  assert.equal(readRepositoryRevision(looseRef), null);

  const packed = temporaryRepository(t);
  const packedRef = captureFixtureRevision(packed);
  fs.rmSync(path.join(packed, ".git", "refs", "heads", "main"));
  fs.writeFileSync(
    path.join(packed, ".git", "packed-refs"),
    `${"c".repeat(64)} refs/heads/main\n`,
    "utf8",
  );
  assert.equal(readRepositoryRevision(packedRef), null);

  const sha256WithSha1Revision = temporaryRepository(t);
  const incompatibleRef = captureFixtureRevision(sha256WithSha1Revision);
  fs.writeFileSync(
    path.join(sha256WithSha1Revision, ".git", "HEAD"),
    `${firstRevision}\n`,
    "utf8",
  );
  fs.writeFileSync(
    path.join(sha256WithSha1Revision, ".git", "config"),
    "[core]\n\trepositoryformatversion = 1\n\tbare = false\n[extensions]\n\tobjectformat = sha256\n",
    "utf8",
  );
  assert.equal(readRepositoryRevision(incompatibleRef), null);
});

/** 改訂の拒否だけでなく、境界外の読み取りとpackedへの切替がないことを検証する。 @trace PRL-IT-012 */
function assertRefRejected(
  t: TestContext,
  repository: Repository,
  forbidden: readonly string[],
) {
  const watched = t.mock.method(fs, "openSync");
  try {
    assert.equal(readRepositoryRevision(repository), null);
    assert.equal(
      watched.mock.calls.some(({ arguments: [target] }) =>
        forbidden.includes(String(target)),
      ),
      false,
    );
  } finally {
    watched.mock.restore();
  }
}

/**
 * loose refの中間junctionと最終symlinkをRepository境界外として改訂観測で拒否する。
 *
 * @responsibility loose refの中間junctionと最終symlinkをRepository境界外としてpreflightで拒否するの合否判定を所有する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus loose refの中間junctionと最終symlinkをRepository境界外としてpreflightで拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
 */
test("loose refのリンクを読まずリンク先の欠測でもpackedへ進まない", (t) => {
  for (const linkedSegment of ["refs", "refs/heads"] as const) {
    const repository = temporaryRepository(t);
    const capability = captureFixtureRevision(repository);
    const external = fs.mkdtempSync(
      path.join(path.dirname(repository), "crdd-operation-external-ref-"),
    );
    t.after(() => fs.rmSync(external, { recursive: true, force: true }));
    const link = path.join(repository, ".git", ...linkedSegment.split("/"));
    const ref = path.join(repository, ".git", "refs", "heads", "main");
    const packed = path.join(repository, ".git", "packed-refs");
    fs.writeFileSync(packed, `${secondRevision} refs/heads/main\n`);
    fs.rmSync(link, { recursive: true, force: true });
    const destination =
      linkedSegment === "refs"
        ? path.join(external, "refs")
        : path.join(external, "heads");
    fs.mkdirSync(
      linkedSegment === "refs" ? path.join(destination, "heads") : destination,
      { recursive: true },
    );
    const referent =
      linkedSegment === "refs"
        ? path.join(destination, "heads", "main")
        : path.join(destination, "main");
    fs.writeFileSync(referent, `${firstRevision}\n`, "utf8");
    fs.symlinkSync(
      destination,
      link,
      process.platform === "win32" ? "junction" : "dir",
    );
    assertRefRejected(t, capability, [ref, referent, packed]);
    fs.unlinkSync(referent);
    assertRefRejected(t, capability, [ref, referent, packed]);
  }

  const repository = temporaryRepository(t);
  const capability = captureFixtureRevision(repository);
  const externalFile = path.join(repository, "external-main");
  fs.writeFileSync(externalFile, `${firstRevision}\n`, "utf8");
  const ref = path.join(repository, ".git", "refs", "heads", "main");
  const packed = path.join(repository, ".git", "packed-refs");
  fs.writeFileSync(packed, `${secondRevision} refs/heads/main\n`);
  fs.rmSync(ref);
  assert.equal(
    readRepositoryRevision(capability)?.revisionIdentity,
    secondRevision,
  );
  fs.symlinkSync(externalFile, ref, "file");
  assertRefRejected(t, capability, [ref, externalFile, packed]);
  fs.unlinkSync(externalFile);
  assertRefRejected(t, capability, [ref, externalFile, packed]);
  fs.unlinkSync(ref);
  assert.equal(
    readRepositoryRevision(capability)?.revisionIdentity,
    secondRevision,
  );
  fs.renameSync(packed, externalFile);
  fs.symlinkSync(externalFile, packed, "file");
  assertRefRejected(t, capability, [externalFile, packed]);
});

/** 欠落観測中の親の置換を、正規の不存在へ誤変換しない。 @trace PRL-IT-012 */
test("loose refの欠落確認中に親が変わるとpackedへ進まない", (t) => {
  const root = temporaryRepository(t);
  const heads = path.join(root, ".git", "refs", "heads");
  const held = `${heads}-test-original`;
  const ref = path.join(heads, "topic", "main");
  const packed = path.join(root, ".git", "packed-refs");
  const empty = path.join(root, "empty-ref-fixture");
  fs.mkdirSync(path.join(heads, "topic"));
  fs.mkdirSync(path.join(empty, "topic"), { recursive: true });
  fs.writeFileSync(ref, `${firstRevision}\n`);
  fs.writeFileSync(
    path.join(root, ".git", "HEAD"),
    "ref: refs/heads/topic/main\n",
  );
  const capability = captureFixtureRevision(root);
  fs.unlinkSync(ref);
  fs.writeFileSync(packed, `${secondRevision} refs/heads/topic/main\n`);
  assert.equal(
    readRepositoryRevision(capability)?.revisionIdentity,
    secondRevision,
  );

  const original = fs.lstatSync;
  let renamed = false;
  let linked = false;
  const observed = t.mock.method(fs, "lstatSync", ((
    ...args: Parameters<typeof original>
  ) => {
    const info = Reflect.apply(original, fs, args);
    if (!renamed && args[0] === ref && args[1]?.throwIfNoEntry === false) {
      fs.renameSync(heads, held);
      renamed = true;
      fs.symlinkSync(
        empty,
        heads,
        process.platform === "win32" ? "junction" : "dir",
      );
      linked = true;
    }
    return info;
  }) as typeof original);
  try {
    assertRefRejected(t, capability, [
      ref,
      path.join(empty, "topic", "main"),
      packed,
    ]);
    assert.equal(linked, true, "欠落の走査中に親を置き換えた");
  } finally {
    observed.mock.restore();
    if (linked) fs.unlinkSync(heads);
    if (renamed) fs.renameSync(held, heads);
  }
  assert.equal(
    readRepositoryRevision(capability)?.revisionIdentity,
    secondRevision,
  );
});

/**
 * linked worktreeのCommon Git Directoryでもloose ref junctionをpreflightで拒否するを検証する。
 *
 * @responsibility linked worktreeのCommon Git Directoryでもloose ref junctionをpreflightで拒否するの合否判定を所有する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus linked worktreeのCommon Git Directoryでもloose ref junctionをpreflightで拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
 */
test("linked worktreeのCommon Git Directoryでもloose ref junctionをpreflightで拒否する", (t) => {
  const repository = linkedRepository(t);
  const capability = captureFixtureRevision(repository.root);
  const external = fs.mkdtempSync(
    path.join(
      path.dirname(path.dirname(repository.root)),
      "crdd-operation-linked-external-ref-",
    ),
  );
  t.after(() => fs.rmSync(external, { recursive: true, force: true }));
  fs.writeFileSync(path.join(external, "main"), `${firstRevision}\n`, "utf8");
  const heads = path.join(repository.commonGitDirectory, "refs", "heads");
  fs.rmSync(heads, { recursive: true, force: true });
  fs.symlinkSync(
    external,
    heads,
    process.platform === "win32" ? "junction" : "dir",
  );
  assertRefRejected(t, capability, [
    path.join(heads, "main"),
    path.join(external, "main"),
  ]);
});
