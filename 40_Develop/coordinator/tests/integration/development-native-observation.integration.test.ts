/**
 * coordinator:integration:development-native-observationの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:integration:development-native-observationが所有する検証責務を実行する。
 * @trace ERB-IT-004
 * @level IT
 * @scope development、native、observation
 * @boundary ERB-IT-004=Direct Boundary: Observer→Effect Gate
 */
import assert from "node:assert/strict";
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { observeProviderHome } from "../support/provider-home.ts";
import { inspectProviderHomeCandidate } from "../../src/lifecycle/environment.ts";

test("Windows Only: Provider HomeはNode実体を観測し内容更新を許し旧LockとLinkを拒否する", {
  skip: process.platform !== "win32",
}, () => {
  const fixture = createRepositoryTestDirectory("provider-home-node-");
  const previous = process.env.LOCALAPPDATA;
  const parent = path.join(fixture.path, "Qual-Lab", "CRDD", "ProviderHomes");
  const home = path.join(parent, "codex");
  const other = path.join(parent, "claude");
  try {
    process.env.LOCALAPPDATA = fixture.path;
    mkdirSync(home, { recursive: true });
    mkdirSync(other);
    const first = inspectProviderHomeCandidate("codex");
    assert.equal(first.status, "candidate");
    assert.equal(first.processEffectIssued, false);
    for (const key of [
      "helperSpawnAttempts",
      "helperSpawned",
      "helperExitConfirmed",
      "nativeSourceRevision",
      "artifactVerifiedBeforeAndAfter",
      "processTreeTerminationConfirmed",
    ])
      assert.equal(Object.hasOwn(first, key), false);
    assert.equal("providerHomeProtectionHash" in first, false);
    assert.equal("localUserBindingHash" in first, false);
    const observed = "providerHome" in first ? first.providerHome : null;
    assert.ok(observed);
    for (const candidate of [home, home.toUpperCase()]) {
      const standalone = observeProviderHome("codex", candidate);
      assert.equal(standalone.status, "candidate");
      assert.equal(
        standalone.providerHomeIdentityHash,
        observed.providerHomeIdentityHash,
      );
      assert.equal(
        standalone.stableLogicalHomeBindingHash,
        observed.stableLogicalHomeBindingHash,
      );
    }
    writeFileSync(path.join(home, "non-secret-fixture.txt"), "updated");
    const updated = inspectProviderHomeCandidate("codex");
    const current = "providerHome" in updated ? updated.providerHome : null;
    assert.ok(current);
    assert.equal(
      current.providerHomeIdentityHash,
      observed.providerHomeIdentityHash,
    );
    assert.equal(
      current.stableLogicalHomeBindingHash,
      observed.stableLogicalHomeBindingHash,
    );
    const claude = inspectProviderHomeCandidate("claude");
    const separate = "providerHome" in claude ? claude.providerHome : null;
    assert.ok(separate);
    assert.notEqual(
      separate.stableLogicalHomeBindingHash,
      current.stableLogicalHomeBindingHash,
    );
    const priorLock = path.join(
      parent,
      `executor.provider-home.${"a".repeat(64)}.lock`,
    );
    writeFileSync(priorLock, "unresolved-fixture");
    assert.equal(
      inspectProviderHomeCandidate("codex").reason,
      "provider_home_prior_lock_unresolved",
    );
    assert.equal(readFileSync(priorLock, "utf8"), "unresolved-fixture");
    assert.equal(observeProviderHome("codex", home).status, "blocked");
    rmSync(priorLock);
    const saved = path.join(parent, "saved-codex");
    renameSync(home, saved);
    symlinkSync(saved, home, "junction");
    assert.equal(inspectProviderHomeCandidate("codex").status, "blocked");
    rmSync(home);
    writeFileSync(home, "not-directory");
    assert.equal(inspectProviderHomeCandidate("codex").status, "blocked");
    rmSync(home);
    assert.equal(inspectProviderHomeCandidate("codex").status, "blocked");
  } finally {
    if (previous === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = previous;
    fixture.cleanup();
  }
});
