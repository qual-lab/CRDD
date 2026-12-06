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
import { types } from "node:util";
import vm from "node:vm";
import * as domain from "../../src/index.ts";
import {
  observeExecutionSettlementRepository,
  observeExecutionStorageRepository,
  observeOperationRepository,
  observeWorkRecoveryRepository,
} from "../../src/storage/lock.ts";
import {
  createRepositoryTestDirectory,
  prepareFixtureRecovery,
} from "../support/repository-test-directory.ts";
import { sourceDeclaration } from "../support/source-declaration.ts";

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
    { contract: "crdd-version-control/repository-location/v1" },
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
      rootIdentity: null,
      childIdentities: {},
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
 * inherited thenを評価せず拒否する。
 * @responsibility 実宣言を隔離VMで実行しPrototype汚染による非同期値の混入を反証する。
 * @trace PRL-IT-012
 * @precondition 製品と同じdata・synchronous・通常観測宣言を使う。
 * @stimulus VMだけのObject.prototypeへthen getterを置く。
 * @observation 観測拒否、getter呼出し0、Root照合0。
 * @oracle 同期でない可能性のある結果から保存先を導出しない。
 * @cleanup VMだけを破棄し親ProcessのPrototypeを変更しない。
 * @boundary 保存内部の同期Host観測。
 */
test("継承したthenはgetterを評価せずRoot照合前に拒否する", () => {
  const source = fs.readFileSync(
    new URL("../../src/storage/lock.ts", import.meta.url),
    "utf8",
  );
  const context = vm.createContext({ types });
  vm.runInContext(
    ["data", "synchronous", "observeOperationRepository"]
      .map((name) => sourceDeclaration(source, name))
      .join("\n") +
      `\nlet getterCalls = 0, rootCalls = 0;
    function observeExecutionStorageRepository() { rootCalls++; return {}; }
    Object.defineProperty(Object.prototype, "then", { configurable: true, get() { getterCalls++; throw Error("then_accessed"); } });
    const observed = observeOperationRepository({ observeRepository: () => ({ purpose: "execution", root: {}, operationId: "op", revalidate: () => true }) });
    globalThis.result = { observed, getterCalls, rootCalls };`,
    context,
  );
  const result = context.result;
  assert.equal(result.observed, null);
  assert.equal(result.getterCalls, 0);
  assert.equal(result.rootCalls, 0);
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
