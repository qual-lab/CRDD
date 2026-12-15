/**
 * Coordinatorが所有する実Docker境界を実Windows Dockerで確認する。
 *
 * @packageDocumentation
 * @responsibility 既存認証記録からの別Process再入場と本番清掃を観測する。
 * @trace ERB-IT-017
 * @level IT
 * @scope 既存認証記録と別Process再入場。AI依頼・認証・Desktop修復は含めない。Docker Isolation単独の実資源・公式Image・借用三Mountの確認はDocker Isolationの`docker-host.integration.test.ts`、Codex編集CLIの起動引数とSandboxはExecutorの`codex-executor-sandbox.integration.test.ts`が所有する。
 * @boundary Host Process→Docker Engine→資源不存在。
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  createProviderAuthenticationDependencies,
  createProviderAuthenticationRecoveryRecord,
  readProviderAuthenticationResources,
} from "../../src/lifecycle/authentication.ts";
import { prepareAuthenticationProjection } from "../support/authentication.ts";
import { requireTestIsolationSettings } from "../support/repository-environment.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

/**
 * 別Processで保存した実IDから本番認証清掃へ再入場する。
 * @responsibility 資源順、作成順、記録読戻し、現在排他とfresh清掃を一体で確認する。
 * @trace ERB-IT-002
 * @trace ERB-IT-017
 * @precondition 起動済みDockerと自己生成Provider Home、固定Imageを使う。
 * @stimulus 子が未起動五資源を保存し終了、親が本番依存構成でexisting_idleへ再入場する。
 * @observation 設定用子の非作成、合成した旧configの実体、保存実ID、ID／名前不存在、settledと排他解放。
 * @oracle 新規にCLI設定を作らず、旧configを採用せず、五資源の全確認後だけ完了する。
 * @cleanup 全不存在・保存完了・排他解放後だけ自己生成Rootを削除する。
 * @boundary 別Process→既存認証記録→実Docker清掃。
 */
test("Docker explicit: 認証保存記録から別Processの本番清掃へ再入場する", {
  timeout: 180_000,
}, async () => {
  const testDirectory = createRepositoryTestDirectory(
    "claude-authentication-record-",
  );
  const directory = testDirectory.path;
  const home = path.join(directory, "ProviderHomes", "claude");
  fs.mkdirSync(home, { recursive: true });
  const hash = randomBytes(32).toString("hex");
  const fixture = fileURLToPath(
    new URL(
      "../fixtures/provider-authentication-create-recovery-fixture.ts",
      import.meta.url,
    ),
  );
  const settings = requireTestIsolationSettings();
  const child = spawnSync(
    process.execPath,
    ["--experimental-test-module-mocks", fixture, directory, hash],
    {
      // 親の環境を継承せず、Windows所在とDocker CLIの案内抑止だけを渡す。
      env: {
        SystemRoot: settings.windowsDirectory ?? "",
        WINDIR: settings.windowsDirectory ?? "",
        DOCKER_CLI_HINTS: "false",
      },
      shell: false,
      windowsHide: true,
      encoding: "utf8",
      timeout: 120_000,
      maxBuffer: 1_048_576,
    },
  );
  assert.equal(child.error, undefined);
  assert.equal(
    child.status,
    0,
    "creation fixture failed; exact record retained",
  );
  assert.deepEqual(JSON.parse(child.stdout.trim()), {
    completed: true,
    lockReleased: true,
  });
  const plan = prepareAuthenticationProjection(
    "claude",
    "login",
    home,
    hash.slice(0, 16),
    randomBytes(32).toString("hex"),
  );
  assert.ok(plan);
  const record = createProviderAuthenticationRecoveryRecord(home, hash, plan);
  assert.ok(record);
  const dependencies = createProviderAuthenticationDependencies(settings);
  const acquisition = dependencies.acquireProviderHomeLock(
    hash,
    path.dirname(home),
  );
  assert.ok(acquisition.status === "acquired");
  const lock = acquisition.lock;
  let complete = false;
  let released = false;
  try {
    assert.equal(dependencies.beginRecovery(record), "existing_idle");
    // 現行の認証は記録の隣に管理領域を作らない。
    assert.deepEqual(
      fs
        .readdirSync(path.dirname(record.recordPath))
        .filter((name) => name.includes(".management")),
      [],
    );
    const observed = readProviderAuthenticationResources(record);
    assert.ok(observed?.resources);
    let book = observed.resources;
    assert.ok(
      book.snapshot.resources.every((item) =>
        /^[a-f0-9]{64}$/u.test(item.identity.dockerId ?? ""),
      ),
    );
    const { cleanupResources } = await import("@qual-lab/crdd-executor");
    const session = cleanupResources(
      {
        ...book.cleanup,
        resources: book.snapshot,
        previouslyAbsent: [],
      },
      settings,
      {
        onCleanupSubmitting: (key) => {
          assert.ok(lock.assertLive());
          assert.equal(
            dependencies.setRecoveryCommandState(
              record,
              "in_flight",
              "remove_" + key,
            ),
            true,
          );
        },
        onCleanupCompleted: () => {
          assert.equal(
            dependencies.setRecoveryCommandState(record, "idle", null),
            true,
          );
        },
        onResourceIdentified: (key, snapshot) => {
          assert.equal(
            dependencies.recordResource(record, {
              event: "identified",
              key,
              snapshot,
              cleanup: book.cleanup,
            }),
            true,
          );
        },
        onResourcesClosed: (snapshot, observations) => {
          assert.equal(
            dependencies.recordResource(record, {
              event: "cleanup",
              snapshot,
              observations,
            }),
            true,
          );
        },
      },
    );
    const result = await session.completion;
    assert.equal(
      result.cleanup.confirmed,
      true,
      JSON.stringify({
        failure: result.failure,
        cleanup: result.cleanup,
        notificationDeliveryConfirmed: result.notificationDeliveryConfirmed,
      }),
    );
    assert.equal(result.processTerminationConfirmed, true);
    assert.notEqual(result.notificationDeliveryConfirmed, false);
    const closed = readProviderAuthenticationResources(record);
    assert.ok(closed?.resources);
    book = closed.resources;
    assert.ok(book.checkpoints.every((item) => item.observation === "absent"));
    assert.equal(dependencies.completeRecovery(record), true);
    const settled = JSON.parse(fs.readFileSync(record.recordPath, "utf8"));
    assert.equal(settled.state, "settled");
    assert.deepEqual(settled.resources, book);
    complete = true;
  } finally {
    released = lock.release();
    if (complete && released) testDirectory.cleanup();
  }
  assert.equal(released, true);
});
