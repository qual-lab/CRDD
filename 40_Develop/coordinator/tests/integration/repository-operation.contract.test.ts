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
import path from "node:path";
import test, { type TestContext } from "node:test";
import { readWorkHostRecovery } from "@qual-lab/crdd-execution-model";
import {
  bindWorkRepositorySource,
  borrowCoordinatorRecoveryRepository,
  borrowOwnedDockerExecutionPaths,
  captureExecutionDirectory,
  getOwnedHostRecoveryId,
  recoveryStorageInput,
  requireReadyRepositoryExecutionDataArea,
  resolveRepositoryExecutionDataPaths,
  verifyOwnedMountCapability,
  verifyOwnedOperationManagementMountBinding,
  verifyRepositoryBindingCapability,
} from "../../src/lifecycle/host.ts";
import {
  createRecoveryRepositoryReplacementFixture,
  writeRepositoryFixture,
} from "../support/recovery-repository.ts";
import { observeEnvironmentRoot } from "../../src/lifecycle/capability.ts";
import { startFixtureTaskHost } from "../support/task-host-fixture.ts";
import {
  getTestRepository,
  readTestRepositoryLocation,
  resolveTestRepositoryRoot,
  type TestRepository,
} from "../support/git-repository.ts";
import {
  createTestRepositoryEnvironmentFrom,
  testEnvironmentOf,
} from "../support/repository-environment.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { ensureTestExecutionDataArea } from "../support/execution-data-area.ts";

const firstRevision = "1".repeat(40);
const secondRevision = "2".repeat(40);

/**
 * 実行Directoryを捕捉する本番入口で、実体IDの境界と差替えを確認する。
 * @responsibility OS固有のID表現と、不明な所在や別の実体を区別する。
 * @trace PRL-IT-012
 * @boundary 現行Hostの捕捉・再観測。自己生成Directoryのstat応答だけを置き換える。
 */
test("実行Directoryの捕捉はOS固有の実体IDと再観測を照合する", (t) => {
  const fixture = createRepositoryTestDirectory(
    "execution-directory-identity-",
  );
  t.after(() => fixture.cleanup());
  const directory = fs.realpathSync.native(fixture.path);
  const lstat = fs.lstatSync;
  const original = lstat(directory, { bigint: true });
  const baseline = {
    ino: 42n,
    dev: original.dev > 0n ? original.dev : 1n,
    birthtimeNs: original.birthtimeNs > 0n ? original.birthtimeNs : 1n,
    isDirectory: () => true,
    isSymbolicLink: () => false,
  };
  let observation: Partial<Omit<typeof baseline, "ino">> & { ino?: unknown } =
    {};
  const stat = t.mock.method(
    fs,
    "lstatSync",
    (...args: Parameters<typeof lstat>) => {
      if (args[0] !== directory || args[1]?.bigint !== true)
        return Reflect.apply(lstat, fs, args);
      return { ...baseline, ...observation };
    },
  );
  try {
    for (const ino of [1n, 42n, 1n << 63n]) {
      observation = { ino };
      const isCurrent = captureExecutionDirectory(directory);
      assert.ok(isCurrent);
      assert.equal(isCurrent(), true);
      observation = { ino: ino + 1n };
      assert.equal(isCurrent(), false);
    }
    for (const ino of [-(1n << 63n), -1n]) {
      observation = { ino };
      const isCurrent = captureExecutionDirectory(directory);
      if (process.platform === "win32") {
        assert.ok(isCurrent);
        observation = { ino: BigInt.asUintN(64, ino) };
        assert.equal(isCurrent(), true);
        observation = { ino: BigInt.asUintN(64, ino) - 1n };
        assert.equal(isCurrent(), false);
      } else assert.equal(isCurrent, null);
    }
    observation = {};
    const isCurrent = captureExecutionDirectory(directory);
    assert.ok(isCurrent);
    for (const invalid of [
      ...[0n, -(1n << 63n) - 1n, undefined, 42, "-1"].map((ino) => ({ ino })),
      { dev: 0n },
      { birthtimeNs: 0n },
      { isDirectory: () => false },
      { isSymbolicLink: () => true },
    ]) {
      observation = invalid;
      assert.equal(captureExecutionDirectory(directory), null);
      assert.equal(isCurrent(), false);
    }
    observation = {};
    assert.equal(isCurrent(), true);
  } finally {
    stat.mock.restore();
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
test("Windows Only: Windowsの上位bit付きIDで操作作成・再検証・回収が成立する", {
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
  const { owned, repository, reference, managementCapability, finish } =
    await workOperation(t);
  const signedId = fs.lstatSync(owned.root, { bigint: true }).ino;
  assert.ok(signedId < 0n);
  assert.equal(
    readFixtureHostIdentity(owned, repository).ino,
    BigInt.asUintN(64, signedId).toString(),
  );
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
    owned,
    repository,
    managementCapability: management,
    mountCapability: mount,
    finish,
  } = await workOperation(t);
  const observed = fs.lstatSync(owned.root, { bigint: true });
  assert.deepEqual(readFixtureHostIdentity(owned, repository), {
    dev: observed.dev.toString(),
    ino: (process.platform === "win32"
      ? BigInt.asUintN(64, observed.ino)
      : observed.ino
    ).toString(),
    birthtimeNs: observed.birthtimeNs.toString(),
  });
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
    ensureTestExecutionDataArea(import.meta.dirname, "tests"),
    "repository_fixture_root",
  ).directory,
) {
  const root = fs.mkdtempSync(path.join(parent, "crdd-operation-repository-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  writeRepositoryFixture(root);
  return root;
}

/** 自己生成Repoの現行試行を、改訂を照合する本物のRepository結合に接続する。 @trace PRL-IT-012 */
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
  const reference = bindWorkRepositorySource(host.managementCapability);
  assert.ok(reference);
  return { ...host, root, reference };
}

/** 元Hostの保存済み実体IDを、現行の回復Readerから読む。 @trace PRL-IT-012 */
function readFixtureHostIdentity(owned: unknown, repository: TestRepository) {
  const access = recoveryStorageInput(
    borrowCoordinatorRecoveryRepository(testEnvironmentOf(repository)),
  );
  assert.ok(access);
  const recovery = readWorkHostRecovery(access, getOwnedHostRecoveryId(owned));
  assert.equal(recovery.status, "recorded");
  assert.ok(recovery.record.tmpIdentity);
  return recovery.record.tmpIdentity;
}

/**
 * 保存先と名前付き領域の解決を、最寄りGit境界の一回観測へ結合する。
 * @trace PRL-IT-012
 * @precondition 自己生成Repositoryと、Root・配置の観測回数を数える試験用の読取り環境。
 * @stimulus Coordinatorの名前付き領域の解決を一回呼ぶ。
 * @observation 読取り環境のRoot観測・配置観測の回数と、返却された正規Root・保存先。
 * @oracle Root観測は一回だけで配置を重ねて観測せず、同じRootを返し、内部Rootは公開しない。
 * @cleanup 終了時に自己生成Rootだけを回収する。
 * @boundary 最寄りRootの読取り。保存・回復・実Dockerを実行しない。Git配置の探索自体はversion-controlの試験が所有する。
 */
test("保存先と名前付き領域は最寄りGit配置を重ねて観測しない", (t) => {
  const root = temporaryRepository(t);
  const repository = getTestRepository(root);
  assert.equal(repository.status, "completed");
  if (repository.status !== "completed") throw Error("fixture");
  let roots = 0;
  let placements = 0;
  const environment = createTestRepositoryEnvironmentFrom(
    repository.capability,
    root,
    {
      observeRoot: () => {
        roots++;
        return resolveTestRepositoryRoot(repository.capability);
      },
      observePlacement: () => {
        placements++;
        return readTestRepositoryLocation(root);
      },
    },
  );
  roots = 0;
  placements = 0;
  const paths = resolveRepositoryExecutionDataPaths(environment);
  assert.equal(paths?.repositoryRoot, root);
  assert.equal(paths?.locks, path.join(root, ".crdd", "lock"));
  assert.equal(Object.hasOwn(paths ?? {}, "root"), false);
  assert.deepEqual({ roots, placements }, { roots: 1, placements: 0 });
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
  const verified = getTestRepository(fixture.root);
  assert.equal(verified.status, "completed");
  const environment = testEnvironmentOf(verified.capability);
  const recovery = borrowCoordinatorRecoveryRepository(environment);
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
  assert.equal(recovery.root, environment);
  assert.equal(recovery.purpose, "recovery");
  assert.equal(observeEnvironmentRoot(recovery.root), canonicalRoot);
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
  const issued = getTestRepository(root);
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

/** 分割試行のRepository結合は同じ操作と改訂にだけ結び付く。 @trace PRL-IT-012 */
test("分割試行のRepository結合は同じ操作と改訂にだけ結び付く", async (t) => {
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
  assert.equal(bindWorkRepositorySource(managementCapability), reference);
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

/** 分割試行の開始後にHEADが変われば元のRepository結合は失効する。 @trace PRL-IT-012 */
test("分割試行の開始後にHEADが変われば元のRepository結合は失効する", async (t) => {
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
    assert.equal(bindWorkRepositorySource(managementCapability), null);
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
  const prior = getTestRepository(repository);
  assert.equal(prior.status, "completed");
  assert.ok(prior.capability);
  // 環境は破損前に発行し、Rootの観測は呼出しごとに行う。
  const priorEnvironment = testEnvironmentOf(prior.capability);
  const priorRecovery = recoveryStorageInput(
    borrowCoordinatorRecoveryRepository(priorEnvironment),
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
  // 拒否理由の詳細（repository_object_format_unsupported）はversion-controlの試験が所有する。
  assert.equal(getTestRepository(repository).status, "blocked");
  assert.equal(priorRecovery.revalidate(), true);
  assert.equal(
    recoveryStorageInput(borrowCoordinatorRecoveryRepository(priorEnvironment)),
    null,
  );
});
