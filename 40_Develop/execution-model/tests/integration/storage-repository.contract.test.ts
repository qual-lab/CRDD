/**
 * 保存移管の用途別Root観測を実Repositoryへ接続する。
 * @packageDocumentation
 * @responsibility Root真正性、四用途の現在性と同期観測拒否を確認する。
 * @trace PRL-IT-012
 * @level IT
 * @scope Domain保存の内部Repository境界。AI・Docker・実行Authorityは使用しない。
 * @boundary Host Context→Domain保存観測→Version Control。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import * as domain from "../../src/index.ts";
import {
  observeExecutionSettlementRepository,
  observeExecutionStorageRepository,
  observeOperationRepository,
  observeWorkRecoveryRepository,
} from "../../src/store/lock.ts";
import {
  createRepositoryTestDirectory,
  prepareFixtureRecovery,
} from "../support/repository-test-directory.ts";

/** ファイル実体が得られないRootを保存先の証明に使わない。 @trace PRL-IT-012 */
test("GitのないRootでも実体を照合し、実体不明では結合しない", (t) => {
  const owned = createRepositoryTestDirectory("runtime-physical-area-");
  t.after(owned.cleanup);
  const root = owned.path;
  const binding = domain.readExecutionStorageBinding(root);
  assert.match(binding ?? "", /^[0-9a-f]{64}$/u);
  const originalStat = fs.lstatSync;
  const missingFileId = t.mock.method(
    fs,
    "lstatSync",
    (...args: Parameters<typeof originalStat>) => {
      const stat = Reflect.apply(originalStat, fs, args);
      if (stat && String(args[0]) === root && typeof stat.ino === "bigint") {
        stat.ino = 0n;
      }
      return stat;
    },
  );
  try {
    assert.equal(domain.readExecutionStorageBinding(root), null);
  } finally {
    missingFileId.mock.restore();
  }
  assert.equal(domain.readExecutionStorageBinding(root), binding);
  assert.deepEqual(fs.readdirSync(root), []);
});

test("確定済みRootは正規パスの後に一度だけ実体を照合し、途中の差替えを拒否する", (t) => {
  const owned = createRepositoryTestDirectory("storage-root-revalidate-");
  t.after(owned.cleanup);
  const root = path.join(owned.path, "root");
  fs.mkdirSync(root);
  const observe = fs.lstatSync;
  const realpath = fs.realpathSync.native;
  const events: string[] = [];
  let fault: "none" | "alias" | "replace" = "none";
  const stat = t.mock.method(
    fs,
    "lstatSync",
    (...args: Parameters<typeof observe>) => {
      if (args[0] === root) events.push("stat");
      return observe(...args);
    },
  );
  const resolve = t.mock.method(
    fs.realpathSync,
    "native",
    (name: fs.PathLike) => {
      const resolved = realpath(name);
      if (name !== root) return resolved;
      events.push("realpath");
      if (fault === "alias") return path.join(owned.path, "alias");
      if (fault === "replace") {
        fault = "none";
        fs.renameSync(root, path.join(owned.path, "previous"));
        fs.mkdirSync(root);
      }
      return resolved;
    },
  );
  try {
    const repository = observeExecutionStorageRepository({ directory: root });
    assert.ok(repository);
    assert.deepEqual(events.splice(0), ["stat", "realpath", "stat"]);
    assert.equal(repository.revalidate(), true);
    assert.deepEqual(events.splice(0), ["realpath", "stat"]);
    assert.equal(
      domain.readExecutionStorageBinding(root, repository.repositoryBinding),
      repository.repositoryBinding,
    );
    assert.deepEqual(events.splice(0), ["realpath", "stat"]);
    assert.equal(domain.readExecutionStorageBinding(root, "other"), null);
    assert.deepEqual(events.splice(0), ["realpath", "stat"]);
    fault = "alias";
    assert.equal(
      domain.readExecutionStorageBinding(root, repository.repositoryBinding),
      null,
    );
    assert.deepEqual(events.splice(0), ["realpath"]);
    fault = "replace";
    assert.equal(
      domain.readExecutionStorageBinding(root, repository.repositoryBinding),
      null,
    );
    assert.deepEqual(events.splice(0), ["realpath", "stat"]);
  } finally {
    stat.mock.restore();
    resolve.mock.restore();
  }
});

/** 現行の技術記録の入口は、書込み前にRootの形を確認する。 @trace PRL-IT-012 */
test("Host技術記録は生Path・偽Rootを変更前に拒否する", (t) => {
  const directory = createRepositoryTestDirectory("runtime-root-rejection-");
  t.after(directory.cleanup);
  const before = fs.readdirSync(directory.path);
  const operationId = "OP-000091";
  const recoveryId = `host-operation.${operationId}`;
  for (const root of [
    directory.path,
    {},
    { contract: "crdd-version-control/repository-location" },
  ]) {
    const access = { root, revalidate: () => true } as never;
    const record = {
      kind: "host_operation",
      operationId,
      recoveryId,
      purpose: "task",
      resources: null,
      createdAt: "2026-12-01T00:00:00.000Z",
      phase: "preparing",
      tmpIdentity: null,
      cleanup: "not_requested",
    } as const;
    assert.equal(
      domain.observeWorkHostRecord(access, recoveryId).status,
      "blocked",
    );
    assert.equal(
      domain.saveWorkHostRecord(access, record, null).status,
      "blocked",
    );
    assert.deepEqual(fs.readdirSync(directory.path), before);
  }
});

/**
 * 同じ物理結合の用途差と元相関を確認する。
 * @responsibility Revision変更とOwner失効を別に観測し、新しい資格を作らない。
 * @trace PRL-IT-012
 * @precondition Repository内の新しい合成Gitだけを使う。
 * @stimulus 同じRootを借用しHEAD変更とHost現在性失効を与える。
 * @observation binding一致、再検証、偽Root・交差用途の拒否。
 * @oracle 回復と上位から現在性を受け取る実行だけが、呼出し側の観測結果で失効する。
 * @cleanup 今回生成した合成Rootだけをhookで削除する。
 * @boundary Domain内部のRoot観測。保存完了や実行成功の根拠にはしない。
 */
test("四用途は同じ実体結合を使いながら現在性条件を混同しない", (t) => {
  const directory = createRepositoryTestDirectory("runtime-repository-");
  t.after(directory.cleanup);
  const root = directory.path;
  const git = path.join(root, ".git");
  fs.mkdirSync(path.join(git, "refs", "heads"), { recursive: true });
  fs.writeFileSync(
    path.join(git, "config"),
    "[core]\nrepositoryformatversion = 0\nbare = false\n",
  );
  fs.writeFileSync(path.join(git, "HEAD"), "ref: refs/heads/main\n");
  const reference = path.join(git, "refs", "heads", "main");
  fs.writeFileSync(reference, `${"1".repeat(40)}\n`);
  const storageInput = { directory: root };
  const storage = observeExecutionStorageRepository(storageInput);
  let sourceCurrent = true;
  const recovery = observeWorkRecoveryRepository(
    prepareFixtureRecovery(root, () => sourceCurrent),
  );
  assert.ok(storage);
  assert.ok(recovery);
  let live = true;
  const identity = Object.freeze({});
  const access = Object.freeze({
    identity,
    observeRepository: () =>
      Object.freeze({
        root: storageInput,
        purpose: "execution",
        operationId: "operation-a",
        revalidate: () => live && recovery.revalidate(),
      }),
  });
  const execution = observeOperationRepository(access);
  const settlement = observeExecutionSettlementRepository({
    root: storageInput,
    purpose: "settlement",
    operationId: "operation-a",
    revalidate: () => storage.revalidate(),
  });
  assert.ok(execution);
  assert.ok(settlement);
  for (const observed of [storage, recovery, execution, settlement]) {
    assert.equal(observed.repositoryBinding, storage.repositoryBinding);
    assert.equal(observed.revalidate(), true);
  }
  for (const purpose of ["storage", "recovery", "settlement"]) {
    assert.equal(
      observeOperationRepository({
        ...access,
        observeRepository: () => ({
          root: storageInput,
          purpose,
          operationId: "operation-a",
          revalidate: () => true,
        }),
      }),
      null,
    );
  }
  assert.equal(
    Reflect.apply(observeExecutionStorageRepository, undefined, [
      { repositoryRoot: root },
    ]),
    null,
  );
  assert.equal(
    observeOperationRepository({
      ...access,
      observeRepository: () => ({
        root: {},
        purpose: "execution",
        operationId: "operation-a",
        revalidate: () => true,
      }),
    }),
    null,
  );
  fs.writeFileSync(reference, `${"2".repeat(40)}\n`);
  assert.equal(recovery.revalidate(), true);
  sourceCurrent = false;
  assert.equal(recovery.revalidate(), false);
  assert.equal(execution.revalidate(), false);
  assert.equal(storage.revalidate(), true);
  assert.equal(settlement.revalidate(), true);
  live = false;
  assert.equal(execution.revalidate(), false);
  let hostValid = true;
  const executionWithLiveHost = observeOperationRepository({
    ...access,
    observeRepository: () => ({
      root: storageInput,
      purpose: "execution",
      operationId: "operation-a",
      revalidate: () => hostValid,
    }),
  });
  const settlementWithLiveHost = observeExecutionSettlementRepository({
    root: storageInput,
    purpose: "settlement",
    operationId: "operation-a",
    revalidate: () => hostValid,
  });
  assert.ok(executionWithLiveHost);
  assert.ok(settlementWithLiveHost);
  const originalGit = path.join(root, ".git-original");
  fs.renameSync(git, originalGit);
  fs.cpSync(originalGit, git, { recursive: true });
  // 保存領域が同じなら通常保存の結合は変わらない。Gitの変更を受けて停止するかはHostが判断する。
  assert.equal(storage.revalidate(), true);
  assert.equal(executionWithLiveHost.revalidate(), true);
  assert.equal(settlementWithLiveHost.revalidate(), true);
  hostValid = false;
  assert.equal(executionWithLiveHost.revalidate(), false);
  assert.equal(settlementWithLiveHost.revalidate(), false);
});
/**
 * 継承したthenを評価せず保存先の資格付与を拒否する。
 * @responsibility 実際の同期観測に同一実行環境の継承プロパティが混入する場合を反証する。
 * @trace PRL-IT-012
 * @precondition 正規の試験領域と、隔離された試験ファイルの実行環境を使う。
 * @stimulus 同じ観測を、継承したthen getterがある時とない時に呼ぶ。
 * @observation 観測の呼出し一回、getter呼出し0、Root照合0。
 * @oracle 同期でない可能性のある結果から保存先を導出しない。
 * @cleanup awaitを挟まずfinallyで試験実行環境のPrototypeを元へ戻す。
 * @boundary 保存内部の同期Host観測。
 */
test("継承したthenはgetterを評価せずRoot照合前に拒否する", (t) => {
  const owned = createRepositoryTestDirectory("storage-inherited-then-");
  t.after(owned.cleanup);
  let getterCalls = 0;
  let observationCalls = 0;
  let currentCalls = 0;
  let rootCalls = 0;
  // 外側の入力ではなく、観測が返す値だけにthenが継承される。
  const access = Object.assign(Object.create(null), {
    observeRepository: () => {
      observationCalls++;
      return {
        purpose: "execution",
        root: { directory: owned.path },
        operationId: "operation-a",
        revalidate: () => {
          currentCalls++;
          return true;
        },
      };
    },
  });
  const lstatSync = fs.lstatSync;
  const stat = t.mock.method(
    fs,
    "lstatSync",
    (...args: Parameters<typeof lstatSync>) => {
      if (args[0] === owned.path) rootCalls++;
      return lstatSync(...args);
    },
  );
  assert.equal(
    Object.getOwnPropertyDescriptor(Object.prototype, "then"),
    undefined,
  );
  let rejected: ReturnType<typeof observeOperationRepository>;
  // biome-ignore lint/suspicious/noThenProperty: 継承したthenを読まない契約の反例。
  Object.defineProperty(Object.prototype, "then", {
    configurable: true,
    get() {
      getterCalls++;
      throw Error("then_accessed");
    },
  });
  try {
    rejected = observeOperationRepository(access);
  } finally {
    Reflect.deleteProperty(Object.prototype, "then");
  }
  assert.equal(rejected, null);
  assert.equal(observationCalls, 1);
  assert.equal(getterCalls, 0);
  assert.equal(currentCalls, 0);
  assert.equal(rootCalls, 0);
  assert.ok(observeOperationRepository(access));
  assert.equal(observationCalls, 2);
  assert.equal(currentCalls, 1);
  assert.ok(rootCalls > 0);
  stat.mock.restore();
});

/**
 * 観測不能なHost入力を評価せず拒否する。
 * @responsibility accessor・Proxy・thenable・拒否Promiseから保存資格を作らない。
 * @trace PRL-IT-012
 * @precondition 実Filesystemや認証情報を必要としない。
 * @stimulus 不正なHost Contextと六値照合callbackを与える。
 * @observation 呼出し列、未処理拒否、Root観測のnullを確認する。
 * @oracle 同期trueだけを認め、then getterやProxy trapを呼ばない。
 * @cleanup unhandledRejection監視をfinallyで外す。
 * @boundary 同期Host観測とDomain保存入力。
 */
test("不正Contextと非同期観測を拒否し内部Host読取りだけを受ける", async () => {
  let effects = 0;
  const getter = Object.defineProperty({}, "observeRepository", {
    get() {
      effects++;
      throw Error("getter");
    },
  });
  const proxy = new Proxy(
    {},
    {
      getOwnPropertyDescriptor() {
        effects++;
        throw Error("proxy");
      },
    },
  );
  assert.equal(observeOperationRepository(getter), null);
  assert.equal(observeOperationRepository(proxy), null);
  // biome-ignore lint/suspicious/noThenProperty: then getterを評価しない拒否境界の反例。
  const thenable = Object.defineProperty({}, "then", {
    get() {
      effects++;
      throw Error("then");
    },
  });
  assert.equal(
    observeOperationRepository({ observeRepository: () => thenable }),
    null,
  );
  assert.equal(effects, 0);
  const unhandled: unknown[] = [];
  const listener = (reason: unknown) => {
    unhandled.push(reason);
  };
  process.on("unhandledRejection", listener);
  try {
    for (const callback of [
      () => {
        throw Error("observation");
      },
      () => Promise.reject(Error("rejected")),
      () => Promise.resolve(true),
      () => thenable,
      () => false,
    ]) {
      assert.equal(
        observeOperationRepository({ observeRepository: callback }),
        null,
      );
    }
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.deepEqual(unhandled, []);
    assert.equal(effects, 0);
  } finally {
    process.removeListener("unhandledRejection", listener);
  }
});
