/**
 * 履歴保持と独立レビューの設定を実Filesystemで確認する。
 * @packageDocumentation
 * @responsibility 不存在の既定値と不正設定の停止を反証する。
 * @trace RDL-IT-001
 * @level IT
 * @scope Repository固有のツール設定。
 * @boundary RDL-IT-001=Direct Boundary: 設定Reader→Repository Filesystem。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import * as publicApi from "../../src/index.ts";
import {
  readCoordinatorConfig,
  readExecutionIntelligenceConfig,
} from "../../src/tool-settings/crud.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

/**
 * 履歴保持設定の配布例とSchemaが共通Readerの契約へ一致することを確認する。
 * @responsibility 非秘密設定の既定値と閉じた項目集合の配布時の乖離を検出する。
 * @trace RDL-IT-001
 * @precondition 現在のRepository内の設定、配布例、Schemaを読み取れる。
 * @stimulus 三成果物の値とSchema制約を照合する。
 * @observation 設定値、必須項目、未知項目の扱いと整数上限。
 * @oracle 配布例は保持期間30日、周回上限3周、技術記録14日。後の二つはCoordinatorだけの任意項目。
 * @cleanup N/A: 読取りだけでFileを作成・変更しない。
 * @boundary RDL-IT-001=Direct Boundary: 設定配布契約→Repository Filesystem。
 */
test("CoordinatorとExecution Intelligenceの配布例とSchemaは各設定の契約に一致する", () => {
  const repository = path.resolve(import.meta.dirname, "../../../..");
  const actual = JSON.parse(
    fs.readFileSync(
      path.join(repository, ".crdd/config/coordinator.json"),
      "utf8",
    ),
  );
  const example = JSON.parse(
    fs.readFileSync(
      path.join(repository, "template/.crdd/config/coordinator.example.json"),
      "utf8",
    ),
  );
  const schema = JSON.parse(
    fs.readFileSync(
      path.join(
        repository,
        "template/tools/schemas/coordinator-config-schema.json",
      ),
      "utf8",
    ),
  );
  assert.deepEqual(actual, {
    historyRetentionDays: 30,
    technicalRecordRetentionDays: 14,
  });
  const coordinatorExample = { ...actual, independentReviewRoundLimit: 3 };
  assert.deepEqual(example, coordinatorExample);
  assert.equal(schema.type, "object");
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.required, [
    "historyRetentionDays",
    "technicalRecordRetentionDays",
  ]);
  assert.deepEqual(
    Object.keys(schema.properties).sort(),
    [...schema.required, "independentReviewRoundLimit"].sort(),
  );
  assert.equal(Object.hasOwn(schema.properties, "schemaRevision"), false);
  assert.equal(schema.properties.historyRetentionDays.type, "integer");
  assert.equal(schema.properties.historyRetentionDays.minimum, 1);
  assert.equal(schema.properties.historyRetentionDays.maximum, 104249991);
  const roundLimit = schema.properties.independentReviewRoundLimit;
  assert.equal(roundLimit.type, "integer");
  assert.equal(roundLimit.minimum, 1);
  assert.equal(roundLimit.maximum, Number.MAX_SAFE_INTEGER);
  assert.equal(roundLimit.default, 3);
  // 技術記録の日数は操作の履歴と同じく必須で、同じ範囲とし、既定値を持たない。
  const technical = schema.properties.technicalRecordRetentionDays;
  assert.equal(Object.hasOwn(technical, "default"), false);
  for (const field of ["type", "minimum", "maximum"])
    assert.equal(
      technical[field],
      schema.properties.historyRetentionDays[field],
      field,
    );
  const eiExample = JSON.parse(
    fs.readFileSync(
      path.join(
        repository,
        "template/.crdd/config/execution-intelligence.example.json",
      ),
      "utf8",
    ),
  );
  const eiSchema = JSON.parse(
    fs.readFileSync(
      path.join(
        repository,
        "template/tools/schemas/execution-intelligence-config-schema.json",
      ),
      "utf8",
    ),
  );
  assert.deepEqual(eiExample, {
    historyRetentionDays: actual.historyRetentionDays,
  });
  for (const field of ["$schema", "type", "additionalProperties"]) {
    assert.deepEqual(eiSchema[field], schema[field], field);
  }
  assert.deepEqual(eiSchema.required, ["historyRetentionDays"]);
  assert.deepEqual(eiSchema.properties, {
    historyRetentionDays: schema.properties.historyRetentionDays,
  });
  assert.equal(Number.isSafeInteger(104249991 * 86_400_000), true);
  assert.equal(Number.isSafeInteger(104249992 * 86_400_000), false);
});

/**
 * 自己所有Rootで設定の全分岐を反証する。
 * @responsibility 読取り専用、閉じたSchema、aliasと観測不能の拒否を確認する。
 * @trace RDL-IT-001
 * @precondition Repository-local tmpを使用する。
 * @stimulus 不存在、有効値、未知値、不正日数、hard link、読取り失敗を与える。
 * @observation ready、blocked、File内容とDirectory一覧。
 * @oracle 不存在だけが30日既定値となり、設定を自動修正しない。
 * @cleanup exact自己所有Rootを回収し不存在を確認する。
 * @boundary RDL-IT-001=Direct Boundary: 設定Reader→Filesystem。
 */
test("保持設定は読取り専用で閉じたSchemaと真正不存在を区別する", (t) => {
  const readConfig = readCoordinatorConfig;
  const directory = createRepositoryTestDirectory("history-retention-");
  const root = directory.path;
  const temporary = path.dirname(root);
  t.after(() => {
    assert.equal(path.dirname(root), temporary);
    assert.equal(fs.realpathSync.native(root), root);
    directory.cleanup();
    assert.equal(fs.existsSync(root), false);
  });
  const initialEntries = fs.readdirSync(root);
  const defaults = readConfig(root);
  assert.equal(defaults.status, "ready");
  if (defaults.status !== "ready") throw new Error("defaults");
  assert.equal(defaults.source, "default");
  assert.equal(defaults.config.historyRetentionDays, 30);
  assert.equal(defaults.config.independentReviewRoundLimit, 3);
  assert.equal(defaults.config.technicalRecordRetentionDays, 14);
  const eiDefaults = readExecutionIntelligenceConfig(root);
  assert.equal(eiDefaults.status, "ready");
  if (eiDefaults.status !== "ready") throw new Error("ei_defaults");
  assert.equal(eiDefaults.config.historyRetentionDays, 30);
  const coordinatorDefaults = readCoordinatorConfig(root);
  assert.equal(coordinatorDefaults.status, "ready");
  if (coordinatorDefaults.status !== "ready")
    throw new Error("coordinator_defaults");
  assert.equal(coordinatorDefaults.source, "default");
  assert.equal(coordinatorDefaults.config.historyRetentionDays, 30);
  assert.deepEqual(fs.readdirSync(root), initialEntries);
  assert.equal(readConfig(".").status, "blocked");
  const config = path.join(root, ".crdd", "config");
  fs.mkdirSync(config, { recursive: true });
  const file = path.join(config, "coordinator.json");
  const eiFile = path.join(config, "execution-intelligence.json");
  const coordinatorFile = path.join(config, "coordinator.json");
  const currentDefault = readConfig(root);
  assert.equal(currentDefault.status, "ready");
  if (currentDefault.status !== "ready") throw new Error("current_default");
  assert.equal(currentDefault.source, "default");
  assert.equal(currentDefault.config.historyRetentionDays, 30);
  const valid = {
    historyRetentionDays: 7,
    technicalRecordRetentionDays: 5,
  };
  fs.writeFileSync(file, JSON.stringify(valid));
  const result = readConfig(root);
  assert.equal(result.status, "ready");
  if (result.status !== "ready") throw new Error("valid");
  assert.deepEqual(result.config, {
    ...valid,
    independentReviewRoundLimit: 3,
  });
  assert.equal(result.source, "file");
  assert.equal(Object.isFrozen(result.config), true);
  fs.writeFileSync(eiFile, "invalid_other_tool");
  assert.equal(readConfig(root).status, "ready");
  assert.equal(readExecutionIntelligenceConfig(root).status, "blocked");
  fs.writeFileSync(eiFile, JSON.stringify({ historyRetentionDays: 90 }));
  fs.writeFileSync(file, "invalid_other_tool");
  assert.equal(readConfig(root).status, "blocked");
  const ei = readExecutionIntelligenceConfig(root);
  assert.equal(ei.status, "ready");
  if (ei.status !== "ready") throw new Error("ei_valid");
  assert.equal(ei.config.historyRetentionDays, 90);
  fs.writeFileSync(
    coordinatorFile,
    JSON.stringify({
      historyRetentionDays: 60,
      technicalRecordRetentionDays: 9,
    }),
  );
  const coordinator = readCoordinatorConfig(root);
  assert.equal(coordinator.status, "ready");
  if (coordinator.status !== "ready") throw new Error("coordinator_valid");
  assert.equal(coordinator.config.historyRetentionDays, 60);
  assert.equal(coordinator.config.technicalRecordRetentionDays, 9);
  assert.equal(coordinator.source, "file");
  for (const invalid of [
    { ...valid, unknown: true },
    // 版の欄を含む旧形式は未知キーとして拒否し、自動変換しない。
    { ...valid, schemaRevision: 1 },
    {},
    // 設定ファイルがあれば技術記録の保持日数も必須で、既定値を補わない。
    { historyRetentionDays: valid.historyRetentionDays },
    ...[0, -1, 0.5, "30", 104249992].map((historyRetentionDays) => ({
      ...valid,
      historyRetentionDays,
    })),
  ]) {
    const body = JSON.stringify(invalid);
    fs.writeFileSync(file, body);
    fs.writeFileSync(coordinatorFile, body);
    assert.equal(readConfig(root).status, "blocked");
    assert.equal(readCoordinatorConfig(root).status, "blocked");
    assert.equal(fs.readFileSync(coordinatorFile, "utf8"), body);
    assert.equal(fs.readFileSync(file, "utf8"), body);
  }
  fs.writeFileSync(file, JSON.stringify(valid));
  fs.writeFileSync(coordinatorFile, JSON.stringify(valid));
  const alias = path.join(config, "alias.json");
  fs.linkSync(file, alias);
  assert.equal(readConfig(root).status, "blocked");
  fs.unlinkSync(alias);
  fs.linkSync(coordinatorFile, alias);
  assert.equal(readCoordinatorConfig(root).status, "blocked");
  fs.unlinkSync(alias);
  // 設定共通の読取り条件として、空・不正UTF-8・重複keyを拒否する。
  for (const body of [
    Buffer.alloc(0),
    Buffer.from([0x7b, 0x80, 0x7d]),
    Buffer.from('{"historyRetentionDays":7,"historyRetentionDays":8}'),
  ]) {
    fs.writeFileSync(coordinatorFile, body);
    assert.equal(readCoordinatorConfig(root).status, "blocked");
    assert.deepEqual(fs.readFileSync(coordinatorFile), body);
  }
  fs.writeFileSync(coordinatorFile, JSON.stringify(valid));
  const mock = t.mock.method(fs, "readSync", () => {
    throw new Error("read_unknown");
  });
  try {
    assert.equal(readConfig(root).status, "blocked");
    assert.equal(readCoordinatorConfig(root).status, "blocked");
  } finally {
    mock.mock.restore();
  }
  fs.unlinkSync(file);
  assert.equal(readConfig(root).status, "ready");
  fs.rmSync(config, { recursive: true });
  fs.writeFileSync(config, "not_directory");
  assert.equal(readConfig(root).status, "blocked");
  fs.unlinkSync(config);
  const target = path.join(root, "config-target");
  fs.mkdirSync(target);
  fs.writeFileSync(
    path.join(target, "coordinator.json"),
    JSON.stringify(valid),
  );
  fs.symlinkSync(
    target,
    config,
    process.platform === "win32" ? "junction" : "dir",
  );
  assert.equal(readConfig(root).status, "blocked");
  fs.unlinkSync(config);
  assert.equal(fs.existsSync(path.join(root, ".git")), false);
  assert.equal(readConfig(root).status, "ready");
});

/** 周回上限はCoordinatorにだけあり、読取り済みの設定を後から変えない。 @trace RDL-IT-001 */
test("周回上限はCoordinatorの項目で、欠落・指定値・不正値を区別する", (t) => {
  const directory = createRepositoryTestDirectory("coordinator-review-limit-");
  t.after(() => directory.cleanup());
  const config = path.join(directory.path, ".crdd", "config");
  fs.mkdirSync(config, { recursive: true });
  const coordinatorFile = path.join(config, "coordinator.json");
  const eiFile = path.join(config, "execution-intelligence.json");
  const base = { historyRetentionDays: 15, technicalRecordRetentionDays: 14 };
  const read = (limit: unknown) => {
    fs.writeFileSync(
      coordinatorFile,
      JSON.stringify({ ...base, independentReviewRoundLimit: limit }),
    );
    return readCoordinatorConfig(directory.path);
  };

  const before = read(2);
  assert.equal(before.status, "ready");
  assert.deepEqual(before.config, { ...base, independentReviewRoundLimit: 2 });
  const changed = read(5);
  assert.equal(changed.status, "ready");
  assert.equal(changed.config.independentReviewRoundLimit, 5);
  assert.equal(before.config.independentReviewRoundLimit, 2);
  const omitted = read(undefined);
  assert.equal(omitted.status, "ready");
  assert.deepEqual(omitted.config, { ...base, independentReviewRoundLimit: 3 });
  assert.equal(omitted.source, "file");
  for (const invalid of [0, -1, 1.5, "3", null, Number.MAX_SAFE_INTEGER + 1])
    assert.deepEqual(read(invalid), {
      status: "blocked",
      reason: "tool_runtime_config_invalid",
    });
  fs.writeFileSync(
    eiFile,
    JSON.stringify({
      historyRetentionDays: base.historyRetentionDays,
      independentReviewRoundLimit: 3,
    }),
  );
  assert.equal(
    readExecutionIntelligenceConfig(directory.path).status,
    "blocked",
  );
});

/**
 * 技術記録の保持日数をCoordinatorの必須項目として読むことを確認する。
 * @responsibility 欠落・指定・不正値を区別し、操作の履歴と同じ日数の規則で検査する。
 * @trace RDL-IT-001
 * @precondition Repository-local tmpを使用し、公開入口だけを呼ぶ。
 * @stimulus coordinator.jsonへ欠落、有効値、不正値を書き、同じ項目をExecution Intelligenceの設定にも書く。
 * @observation 読取り結果の状態と設定値、Fileの内容。
 * @oracle 欠落と不正値と他ツールの設定への記載はblocked、有効値はそのまま。既定値を補わず、Fileは変更しない。
 * @cleanup exact自己所有Rootを回収する。
 * @boundary RDL-IT-001=Direct Boundary: 設定Reader→Filesystem。
 */
test("技術記録の保持日数は設定ファイルがあれば必須で、操作の履歴と同じ日数の規則で検査する", (t) => {
  const directory = createRepositoryTestDirectory(
    "coordinator-technical-retention-",
  );
  t.after(() => directory.cleanup());
  const config = path.join(directory.path, ".crdd", "config");
  fs.mkdirSync(config, { recursive: true });
  const coordinatorFile = path.join(config, "coordinator.json");
  const base = { historyRetentionDays: 30 };
  const read = (days: unknown) => {
    const body = JSON.stringify({
      ...base,
      technicalRecordRetentionDays: days,
    });
    fs.writeFileSync(coordinatorFile, body);
    const result = readCoordinatorConfig(directory.path);
    assert.equal(fs.readFileSync(coordinatorFile, "utf8"), body);
    return result;
  };
  assert.deepEqual(read(undefined), {
    status: "blocked",
    reason: "tool_runtime_config_invalid",
  });
  for (const days of [1, 7, 104249991]) {
    const valid = read(days);
    assert.equal(valid.status, "ready");
    if (valid.status !== "ready") throw new Error("valid");
    assert.equal(valid.config.technicalRecordRetentionDays, days);
    assert.equal(valid.config.historyRetentionDays, 30);
  }
  for (const invalid of [0, -1, 0.5, "14", null, 104249992])
    assert.deepEqual(read(invalid), {
      status: "blocked",
      reason: "tool_runtime_config_invalid",
    });
  fs.writeFileSync(
    path.join(config, "execution-intelligence.json"),
    JSON.stringify({ ...base, technicalRecordRetentionDays: 14 }),
  );
  assert.equal(
    readExecutionIntelligenceConfig(directory.path).status,
    "blocked",
  );
});

/**
 * 呼出しスタックを超える入れ子の設定文書を不正として扱うことを確認する。
 * @responsibility 構文走査の再帰上限の超過を例外として漏らさず、設定の拒否へ畳む。
 * @trace RDL-IT-001
 * @precondition Repository-local tmpを使用し、公開入口だけを呼ぶ。
 * @stimulus ツール設定とネットワーク方針へ、配列とObjectの深い入れ子の文書を書く。
 * @observation 読取り結果の状態、例外の有無とFileの内容。
 * @oracle どちらの読取りもblockedを返し、例外を投げず、Fileを変更しない。
 * @cleanup exact自己所有Rootを回収する。
 * @boundary RDL-IT-001=Direct Boundary: 設定Reader→Filesystem。
 */
test("呼出しスタックを超える入れ子の設定文書は例外を漏らさず不正として拒否する", (t) => {
  const directory = createRepositoryTestDirectory(
    "configuration-deep-nesting-",
  );
  t.after(() => directory.cleanup());
  const config = path.join(directory.path, ".crdd", "config");
  fs.mkdirSync(config, { recursive: true });
  const depth = 100_000;
  for (const body of [
    "[".repeat(depth) + "]".repeat(depth),
    `${'{"a":'.repeat(depth)}1${"}".repeat(depth)}`,
    "[".repeat(depth),
  ]) {
    for (const [name, read] of [
      ["coordinator.json", publicApi.readCoordinatorConfig],
      ["network-policy.json", publicApi.readNetworkPolicy],
    ] as const) {
      const file = path.join(config, name);
      fs.writeFileSync(file, body);
      let result: { status: string } | undefined;
      assert.doesNotThrow(() => {
        result = read(directory.path);
      });
      assert.equal(result?.status, "blocked", name);
      assert.equal(fs.readFileSync(file, "utf8"), body);
      fs.unlinkSync(file);
    }
  }
});
