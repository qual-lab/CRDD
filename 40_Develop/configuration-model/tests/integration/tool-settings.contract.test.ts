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
 * @oracle 配布例は保持期間30日と周回上限3周。周回上限はCoordinatorだけの任意項目。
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
  assert.deepEqual(actual, { schemaRevision: 1, historyRetentionDays: 30 });
  const coordinatorExample = { ...actual, independentReviewRoundLimit: 3 };
  assert.deepEqual(example, coordinatorExample);
  assert.equal(schema.type, "object");
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.required, ["schemaRevision", "historyRetentionDays"]);
  assert.deepEqual(
    Object.keys(schema.properties).sort(),
    [...schema.required, "independentReviewRoundLimit"].sort(),
  );
  assert.deepEqual(schema.properties.schemaRevision, { const: 1 });
  assert.equal(schema.properties.historyRetentionDays.type, "integer");
  assert.equal(schema.properties.historyRetentionDays.minimum, 1);
  assert.equal(schema.properties.historyRetentionDays.maximum, 104249991);
  const roundLimit = schema.properties.independentReviewRoundLimit;
  assert.equal(roundLimit.type, "integer");
  assert.equal(roundLimit.minimum, 1);
  assert.equal(roundLimit.maximum, Number.MAX_SAFE_INTEGER);
  assert.equal(roundLimit.default, 3);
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
  assert.deepEqual(eiExample, actual);
  for (const field of ["$schema", "type", "additionalProperties", "required"]) {
    assert.deepEqual(eiSchema[field], schema[field], field);
  }
  assert.deepEqual(eiSchema.properties, {
    schemaRevision: schema.properties.schemaRevision,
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
    schemaRevision: 1,
    historyRetentionDays: 7,
  };
  fs.writeFileSync(file, JSON.stringify(valid));
  const result = readConfig(root);
  assert.equal(result.status, "ready");
  if (result.status !== "ready") throw new Error("valid");
  assert.deepEqual(result.config, { ...valid, independentReviewRoundLimit: 3 });
  assert.equal(result.source, "file");
  assert.equal(Object.isFrozen(result.config), true);
  fs.writeFileSync(eiFile, "invalid_other_tool");
  assert.equal(readConfig(root).status, "ready");
  assert.equal(readExecutionIntelligenceConfig(root).status, "blocked");
  fs.writeFileSync(
    eiFile,
    JSON.stringify({ schemaRevision: 1, historyRetentionDays: 90 }),
  );
  fs.writeFileSync(file, "invalid_other_tool");
  assert.equal(readConfig(root).status, "blocked");
  const ei = readExecutionIntelligenceConfig(root);
  assert.equal(ei.status, "ready");
  if (ei.status !== "ready") throw new Error("ei_valid");
  assert.equal(ei.config.historyRetentionDays, 90);
  fs.writeFileSync(
    coordinatorFile,
    JSON.stringify({ schemaRevision: 1, historyRetentionDays: 60 }),
  );
  const coordinator = readCoordinatorConfig(root);
  assert.equal(coordinator.status, "ready");
  if (coordinator.status !== "ready") throw new Error("coordinator_valid");
  assert.equal(coordinator.config.historyRetentionDays, 60);
  assert.equal(coordinator.source, "file");
  for (const invalid of [
    { ...valid, unknown: true },
    { ...valid, schemaRevision: 2 },
    { schemaRevision: 1 },
    { historyRetentionDays: 7 },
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
  const mock = t.mock.method(fs, "readFileSync", () => {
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
  const base = { schemaRevision: 1, historyRetentionDays: 15 };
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
    JSON.stringify({ ...base, independentReviewRoundLimit: 3 }),
  );
  assert.equal(
    readExecutionIntelligenceConfig(directory.path).status,
    "blocked",
  );
});
