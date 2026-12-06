/**
 * 分割修復の完了前後を検証するための試験用記録を用意する。
 * @responsibility 元の回復参照と三用途の観測値を、試験で選んだ状態に固定する。
 * @trace PRL-IT-013
 * @level IT
 * @boundary 自己生成リポジトリの保存だけ。実Dockerや既存保持物を操作しない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type test from "node:test";
import { prepareRepairOperationRecord } from "../../src/attempt/repair.ts";
import {
  REPAIR_ACTIONS,
  REPAIR_DIRECTORIES,
} from "../../src/attempt/validation.ts";
import { readExecutionStorageBinding } from "../../src/storage/lock.ts";
import { registerDockerOperation } from "../../src/work/docker-home.ts";
import {
  readWorkDockerRepair,
  readWorkDockerRepairRecovery,
  saveWorkDockerRepair,
} from "../../src/work/docker-repair.ts";
import { prepareWorkStorage } from "../../src/work/storage.ts";
import { createRepositoryTestDirectory } from "./repository-test-directory.ts";
import { createResourceOperationFixture } from "./resource-operation.ts";

type Disposition =
  | "normal"
  | "retain"
  | "discard"
  | "unconfirmed"
  | "cancelled";
export const confirmRepairFixtureOwner = () => true;

export function createRepairCompletionFixture(
  t: test.TestContext,
  disposition: Disposition,
) {
  const directory = createRepositoryTestDirectory("split-repair-completion-");
  t.after(directory.cleanup);
  const root = { directory: directory.path };
  assert.equal(prepareWorkStorage(root.directory).status, "ready");
  const area = path.join(root.directory, ".crdd");
  const recovery = path.join(area, "recovery");
  const lock = path.join(area, "lock");
  for (const item of [recovery, lock]) fs.mkdirSync(item, { recursive: true });
  const file = path.join(recovery, "docker-repair.json");
  const pending = `${file}.pending`;
  const binding = readExecutionStorageBinding(root.directory);
  assert.ok(binding);
  const nonce = "e".repeat(64);
  const identityJson = `${JSON.stringify({
    schema: "crdd-coordinator/docker-repair-identity/v3",
    kind: "docker_repair",
    operationNonce: nonce,
    operationId: "OP-100004",
    repositoryBinding: binding,
    consumer: "coordinator_cli",
  })}\n`;
  const initial = prepareRepairOperationRecord(identityJson, binding);
  assert.ok(initial);
  const record = initial;
  const retained = ["retain", "discard", "unconfirmed"].includes(disposition);
  const targets = Object.fromEntries(
    REPAIR_DIRECTORIES.map((key, index) => [
      key,
      { dev: "1", ino: String(index + 3), birthtimeNs: "3" },
    ]),
  );
  const decidedAt = "2026-10-17T00:00:00.000Z";
  const body = {
    binding,
    revision: 2,
    previous: { revision: 1, payloadSha256: "1".repeat(64) },
    record: {
      ...record,
      phase: "settling",
      checkpoint: {
        actions: Object.fromEntries(
          REPAIR_ACTIONS.map((key) => [
            key,
            !retained && key.startsWith("retain_")
              ? {
                  intent: "not_saved",
                  request: "not_issued",
                  result: "not_required",
                }
              : { intent: "saved", request: "issued", result: "confirmed" },
          ]),
        ),
        directories: Object.fromEntries(
          REPAIR_DIRECTORIES.map((key) => [
            key,
            {
              expected: retained ? targets[key] : null,
              source: { state: "absent", identity: null },
              retained: retained
                ? { state: "present", identity: targets[key] }
                : { state: "absent", identity: null },
            },
          ]),
        ),
        engine: "ready",
        stale: retained ? "retained" : "absent",
        hostSafety: "safe",
        cleanup: "confirmed",
        cleanupFailure: null,
      },
      disposition:
        disposition === "retain"
          ? "retained_by_human_decision"
          : retained
            ? "discard"
            : "not_applicable",
      disposal:
        disposition === "discard" || disposition === "unconfirmed"
          ? {
              decidedAt,
              checkpoint: {
                directories: Object.fromEntries(
                  REPAIR_DIRECTORIES.map((key) => [
                    key,
                    {
                      intent: "saved",
                      request: "issued",
                      absence:
                        key === "primary" && disposition === "unconfirmed"
                          ? "unknown"
                          : "confirmed_absent",
                    },
                  ]),
                ),
              },
            }
          : null,
      ...(disposition === "retain" && {
        retention: {
          decidedAt,
          reviewAfter: "2026-10-24T00:00:00.000Z",
          targets,
        },
      }),
      outcome: {
        status: disposition === "cancelled" ? "cancelled" : "recovered",
        reason:
          disposition === "cancelled"
            ? "docker_repair_cancelled"
            : "docker_repair_recovered",
        cleanupConfirmed: true,
      },
    },
  };
  const write = (target: string, value: unknown) =>
    fs.writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`);
  write(file, body);
  const access = {
    purpose: "recovery",
    root,
    revalidate: confirmRepairFixtureOwner,
  };
  const id = record.recoveryId;
  const read = () => readWorkDockerRepair(access, id);
  const publicRead = () => readWorkDockerRepairRecovery(access, id);
  const save = (expected: unknown, change: unknown = { kind: "complete" }) =>
    saveWorkDockerRepair(
      access,
      id,
      { expected, change },
      confirmRepairFixtureOwner,
    );
  const newRepair = (nextNonce: string) => {
    const nextIdentity = `${JSON.stringify({
      ...JSON.parse(identityJson),
      operationId: "OP-100005",
      operationNonce: nextNonce,
    })}\n`;
    const next = prepareRepairOperationRecord(nextIdentity, binding);
    assert.ok(next);
    const nextId = next.recoveryId;
    return {
      id: nextId,
      create: (confirmOwner = confirmRepairFixtureOwner) =>
        saveWorkDockerRepair(
          access,
          nextId,
          {
            expected: null,
            change: { kind: "create", identityJson: nextIdentity },
          },
          confirmOwner,
        ),
      observe: () => readWorkDockerRepairRecovery(access, nextId),
    };
  };
  const admit = (operationNonce: string) => {
    const { identity } = createResourceOperationFixture();
    return registerDockerOperation(
      {
        observeRepository: () => ({
          root,
          purpose: "execution",
          operationId: identity.operationId,
          revalidate: confirmRepairFixtureOwner,
        }),
      },
      `${JSON.stringify({ ...identity, operationNonce, repositoryBinding: binding })}\n`,
    );
  };
  return {
    file,
    pending,
    body,
    id,
    access,
    lock,
    nonce,
    archive: path.join(recovery, `docker-repair.${nonce}.json`),
    read,
    publicRead,
    save,
    admit,
    write,
    newRepair,
  };
}
