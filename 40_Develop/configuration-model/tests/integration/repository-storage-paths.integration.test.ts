/**
 * 設定の固定配置・実体・Reader境界を検証する。
 * @packageDocumentation
 * @responsibility 汎用Runtime領域を再公開せずconfig固有の保証を保持する。
 * @trace RDL-IT-001
 * @level IT
 * @scope 設定領域とFilesystem。
 * @boundary 自己生成Repository-local Fixtureのみ。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import {
  configurationPaths,
  observeConfigurationDirectory,
  readStableFileSnapshot,
  sameStableFileIdentity,
} from "../../src/storage/store.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import {
  readCoordinatorConfig,
  readNetworkPolicy,
  readRepositoryManifest,
} from "../../src/index.ts";
const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");
/**
 * WindowsのFile ID表現を上限付き保存Readerへ接続する。
 * @responsibility 上位bit・欠測・不正範囲・読取り中の別実体を区別する。
 * @trace RDL-IT-001
 * @precondition Repository内の自己生成Fileだけを使用する。
 * @stimulus lstatとfstatに同じ符号付き64bit表現または不正値を返す。
 * @observation 読取り結果、正規化したIDと拒否例外を観測する。
 * @oracle 同じFile IDだけを受理し欠測・範囲外・別実体を拒否する。
 * @cleanup mockを復元し専用Rootを回収する。
 * @boundary Domain保存Reader→Filesystem。
 */
test("Windows Only: Windowsの上位bit付きFile IDで保存Readerの同一性確認を維持する", {
  skip: process.platform !== "win32",
}, (t) => {
  // 試験領域は実体を確かめた`.crdd-tmp/tests`の直下にだけ作り、同じ実体だけを片付ける。
  // 片付けは実体の識別子を読むため、先にこの試験の差替えを戻す。
  const area = createRepositoryTestDirectory("bounded-id-");
  const root = area.path;
  t.after(() => {
    t.mock.restoreAll();
    area.cleanup();
  });
  const file = path.join(root, "state.json");
  fs.writeFileSync(file, '{"state":"ready"}');
  const expected = BigInt.asUintN(
    64,
    fs.lstatSync(file, { bigint: true }).ino | (1n << 63n),
  );
  let invalid: bigint | null = null;
  let changed = false;
  for (const name of ["lstatSync", "fstatSync"] as const) {
    const original = fs[name];
    t.mock.method(fs, name, (...args: unknown[]) => {
      const metadata = Reflect.apply(original, fs, args) as fs.BigIntStats;
      if (typeof metadata.ino === "bigint") {
        metadata.ino = invalid ?? BigInt.asIntN(64, metadata.ino | (1n << 63n));
        if (changed && name === "fstatSync") metadata.ino ^= 1n;
      }
      return metadata;
    });
  }
  const observed = readStableFileSnapshot(file);
  assert.equal(observed.identity.ino, expected);
  assert.equal(observed.bytes.toString(), '{"state":"ready"}');
  const signed = { ...observed.identity, ino: BigInt.asIntN(64, expected) };
  assert.equal(sameStableFileIdentity(signed, observed.identity), true);
  assert.equal(sameStableFileIdentity(observed.identity, signed), true);
  assert.equal(
    sameStableFileIdentity(signed, {
      ...observed.identity,
      ino: expected ^ 1n,
    }),
    false,
  );
  for (const field of [
    "dev",
    "birthtimeNs",
    "ctimeNs",
    "mtimeNs",
    "size",
    "mode",
  ] as const) {
    assert.equal(
      sameStableFileIdentity(signed, {
        ...observed.identity,
        [field]: observed.identity[field] + 1n,
      }),
      false,
    );
  }
  assert.equal(
    sameStableFileIdentity(
      { ...signed, ino: -(1n << 63n) - 1n },
      {
        ...observed.identity,
        ino: (1n << 63n) - 1n,
      },
    ),
    false,
  );
  changed = true;
  assert.throws(() => readStableFileSnapshot(file), /file_snapshot_changed/);
  changed = false;
  for (const value of [0n, -(1n << 63n) - 1n]) {
    invalid = value;
    assert.throws(() => readStableFileSnapshot(file), /file_snapshot_invalid/);
  }
});

/** 設定だけの自己生成Rootを作り、mock復元後に同じ実体を回収する。 @trace RDL-IT-001 */
function fixture(t: TestContext) {
  const directory = createRepositoryTestDirectory("configuration-boundary-");
  const root = directory.path;
  t.after(() => {
    t.mock.restoreAll();
    directory.cleanup();
  });
  return root;
}

/** configの観測は作成と分離し、不明・置換・Linkを保持する。 @trace RDL-IT-001 */
test("設定Ownerの観測は不存在・境界置換・観測不能をEffect0で区別する", (t) => {
  const root = fixture(t);
  const missingRoot = path.join(root, "unavailable-root");
  assert.equal(observeConfigurationDirectory(missingRoot).status, "blocked");
  assert.equal(readRepositoryManifest(missingRoot).status, "blocked");
  assert.equal(readNetworkPolicy(missingRoot).status, "blocked");
  assert.equal(readCoordinatorConfig(missingRoot).status, "blocked");
  assert.equal(fs.existsSync(missingRoot), false);
  const initial = fs.readdirSync(root);
  assert.equal(observeConfigurationDirectory(root).status, "not_observed");
  assert.deepEqual(fs.readdirSync(root), initial);
  assert.equal(observeConfigurationDirectory(".").status, "blocked");
  const runtime = path.join(root, ".crdd"),
    config = path.join(runtime, "config");
  fs.writeFileSync(runtime, "not-directory");
  assert.equal(observeConfigurationDirectory(root).status, "blocked");
  assert.equal(fs.readFileSync(runtime, "utf8"), "not-directory");
  fs.unlinkSync(runtime);
  const linkTarget = path.join(root, "link-target");
  fs.mkdirSync(linkTarget);
  fs.symlinkSync(
    linkTarget,
    runtime,
    process.platform === "win32" ? "junction" : "dir",
  );
  assert.equal(observeConfigurationDirectory(root).status, "blocked");
  assert.deepEqual(fs.readdirSync(linkTarget), []);
  fs.unlinkSync(runtime);
  fs.rmdirSync(linkTarget);
  fs.mkdirSync(runtime);
  assert.equal(observeConfigurationDirectory(root).status, "not_observed");
  fs.mkdirSync(config);
  const first = observeConfigurationDirectory(root);
  if (first.status !== "ready") assert.fail("first_invalid");
  assert.equal(first.effectIssued, false);
  assert.equal(first.directory, config);
  assert.equal(Object.hasOwn(first, "root"), false);
  assert.match(first.boundaryIdentity, /^[a-f0-9]{64}$/u);
  const old = path.join(root, "prior-config");
  fs.renameSync(config, old);
  fs.mkdirSync(config);
  const replaced = observeConfigurationDirectory(root);
  assert.equal(replaced.status, "ready");
  if (replaced.status === "ready")
    assert.notEqual(replaced.boundaryIdentity, first.boundaryIdentity);
  const stat = fs.lstatSync,
    mkdir = fs.mkdirSync;
  let creates = 0;
  t.mock.method(fs, "mkdirSync", (...args: Parameters<typeof fs.mkdirSync>) => {
    creates++;
    return mkdir(...args);
  });
  t.mock.method(fs, "lstatSync", (target: fs.PathLike, ...args: unknown[]) => {
    if ([runtime, config].includes(path.resolve(String(target))))
      throw Object.assign(new Error("unobservable"), { code: "EACCES" });
    return Reflect.apply(stat, fs, [target, ...args]);
  });
  const unknown = observeConfigurationDirectory(root);
  assert.equal(unknown.status, "blocked");
  if (unknown.status === "blocked")
    assert.equal(
      unknown.reason,
      "repository_runtime_data_area_observation_failed",
    );
  assert.equal(creates, 0);
});

/** 私有配置は設定だけを返し、他OwnerのPath集合を含めない。 @trace RDL-IT-001 */
test("検証済みRepository Rootだけから設定の固定配置を解決する", () => {
  assert.deepEqual(configurationPaths(repositoryRoot), {
    repositoryRoot,
    root: path.join(repositoryRoot, ".crdd"),
    config: path.join(repositoryRoot, ".crdd", "config"),
  });
  assert.equal(configurationPaths({} as never), null);
});

/** 固定Manifestの読取りは既存UTF-8復号本文のIdentityとSchemaを結合する。 @trace RDL-IT-001 */
test("Manifest読取りは正常Hash・真正不存在・不正SchemaをEffect0で区別する", (t) => {
  const root = fixture(t);
  const entries = fs.readdirSync(root);
  assert.deepEqual(readRepositoryManifest(root), {
    status: "missing",
    reason: "repository_manifest_missing",
  });
  assert.deepEqual(fs.readdirSync(root), entries);
  const directory = path.join(root, ".crdd", "config");
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, "repository-manifest.json");
  const manifest = {
    projectId: "qual-lab.crdd",
    repositoryId: "qual-lab.crdd-standard",
    repositoryRole: "crdd-standard",
  };
  const bytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(file, bytes);
  const observed = readRepositoryManifest(root);
  assert.equal(observed.status, "ready");
  if (observed.status !== "ready") assert.fail("manifest_not_ready");
  assert.deepEqual(observed.manifest, manifest);
  assert.equal(
    observed.identity,
    createHash("sha256").update(bytes.toString("utf8")).digest("hex"),
  );
  assert.deepEqual(fs.readFileSync(file), bytes);
  // Identityは読み取ったbytesのSHA-256。正常UTF-8では従来の復号本文のSHA-256と同じ値になる。
  assert.equal(
    observed.identity,
    createHash("sha256").update(bytes).digest("hex"),
  );
  // 設定共通の読取り条件として、重複key・hardlink・不正UTF-8を拒否する。
  const duplicate = Buffer.from(
    JSON.stringify(manifest).replace(
      '"repositoryRole":"crdd-standard"',
      '"repositoryRole":"first","repositoryRole":"crdd-standard"',
    ),
  );
  fs.writeFileSync(file, duplicate);
  assert.deepEqual(readRepositoryManifest(root), {
    status: "blocked",
    reason: "repository_manifest_invalid",
  });
  fs.writeFileSync(file, bytes);
  const linked = path.join(directory, "manifest-alias.json");
  fs.linkSync(file, linked);
  assert.deepEqual(readRepositoryManifest(root), {
    status: "blocked",
    reason: "repository_manifest_unavailable",
  });
  fs.unlinkSync(linked);
  assert.equal(readRepositoryManifest(root).status, "ready");

  const template = JSON.stringify({
    ...manifest,
    repositoryRole: "byte-placeholder",
  });
  const offset = template.indexOf("byte-placeholder");
  assert.ok(offset >= 0);
  for (const byte of [0x80, 0x81]) {
    const body = Buffer.concat([
      Buffer.from(template.slice(0, offset)),
      Buffer.from([byte]),
      Buffer.from(template.slice(offset + "byte-placeholder".length)),
    ]);
    fs.writeFileSync(file, body);
    assert.deepEqual(readRepositoryManifest(root), {
      status: "blocked",
      reason: "repository_manifest_invalid",
    });
  }
  // 撤去した表示名・能力・文脈・送信方針の欄を持つ旧形式は未知の欄として拒否する。
  for (const removed of [
    { displayName: "CRDD" },
    { capabilities: [] },
    { contextSurfaces: [] },
    { externalSendPolicy: null },
  ]) {
    fs.writeFileSync(file, JSON.stringify({ ...manifest, ...removed }));
    assert.deepEqual(readRepositoryManifest(root), {
      status: "blocked",
      reason: "repository_manifest_invalid",
    });
  }
  const bom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), bytes]);
  fs.writeFileSync(file, bom);
  assert.deepEqual(readRepositoryManifest(root), {
    status: "blocked",
    reason: "repository_manifest_invalid",
  });
  for (const invalid of [
    "{}",
    "{",
    "",
    JSON.stringify({ ...manifest, authority: true }),
  ]) {
    fs.writeFileSync(file, invalid);
    assert.deepEqual(readRepositoryManifest(root), {
      status: "blocked",
      reason: "repository_manifest_invalid",
    });
    assert.equal(fs.readFileSync(file, "utf8"), invalid);
  }
});

/** Linkと読取り中の別実体を不存在へ変換しない。 @trace RDL-IT-001 */
test("Manifest読取りはLink・中途差替えを拒否し読取りdescriptorを閉じる", (t) => {
  const root = fixture(t);
  const directory = path.join(root, ".crdd", "config");
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, "repository-manifest.json");
  const target = path.join(directory, "original.json");
  fs.writeFileSync(target, "{}");
  fs.symlinkSync(target, file, "file");
  assert.deepEqual(readRepositoryManifest(root), {
    status: "blocked",
    reason: "repository_manifest_unavailable",
  });
  fs.unlinkSync(file);
  fs.writeFileSync(file, "{}");
  const originalOpen = fs.openSync;
  const originalRead = fs.readSync;
  const originalClose = fs.closeSync;
  let manifestDescriptor: number | null = null;
  let closes = 0;
  let replaced = false;
  t.mock.method(
    fs,
    "openSync",
    new Proxy(originalOpen, {
      apply(target, receiver, args) {
        const descriptor = Reflect.apply(target, receiver, args);
        if (
          String(args[0]) === file &&
          (args[1] === "r" || args[1] === fs.constants.O_RDONLY)
        )
          manifestDescriptor = descriptor;
        return descriptor;
      },
    }),
  );
  t.mock.method(fs, "readSync", (...args: Parameters<typeof originalRead>) => {
    const result = Reflect.apply(originalRead, fs, args);
    if (!replaced && args[0] === manifestDescriptor) {
      replaced = true;
      fs.renameSync(file, path.join(directory, "displaced.json"));
      fs.writeFileSync(file, "{}");
    }
    return result;
  });
  t.mock.method(fs, "closeSync", (descriptor: number) => {
    if (descriptor === manifestDescriptor) {
      closes++;
      manifestDescriptor = null;
    }
    originalClose(descriptor);
  });
  const replacedResult = readRepositoryManifest(root);
  assert.equal(replaced, true);
  assert.equal(closes, 1);
  assert.deepEqual(replacedResult, {
    status: "blocked",
    reason: "repository_manifest_unavailable",
  });
});

/** close失敗を正常な設定Snapshotへ変換しない。 @trace RDL-IT-001 */
test("Manifest読取りはclose失敗をunavailableとして返す", (t) => {
  const root = fixture(t);
  const directory = path.join(root, ".crdd", "config");
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, "repository-manifest.json");
  fs.writeFileSync(file, "{}");
  const originalOpen = fs.openSync;
  const originalClose = fs.closeSync;
  let manifestDescriptor: number | null = null;
  let closes = 0;
  t.mock.method(
    fs,
    "openSync",
    new Proxy(originalOpen, {
      apply(target, receiver, args) {
        const descriptor = Reflect.apply(target, receiver, args);
        if (
          String(args[0]) === file &&
          (args[1] === "r" || args[1] === fs.constants.O_RDONLY)
        )
          manifestDescriptor = descriptor;
        return descriptor;
      },
    }),
  );
  t.mock.method(fs, "closeSync", (descriptor: number) => {
    originalClose(descriptor);
    if (descriptor === manifestDescriptor) {
      closes++;
      manifestDescriptor = null;
      throw new Error("fixture_manifest_close_failed");
    }
  });
  assert.deepEqual(readRepositoryManifest(root), {
    status: "blocked",
    reason: "repository_manifest_unavailable",
  });
  assert.equal(closes, 1);
});
