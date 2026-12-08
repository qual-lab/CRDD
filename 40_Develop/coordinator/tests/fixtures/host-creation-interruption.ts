/**
 * 分割Hostの作成途中を、本番の処置を変えず子プロセスで停止する。
 * @trace ERB-IT-003
 * @boundary 自己生成の試験リポジトリだけ。Docker・Providerは起動しない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { mock } from "node:test";
import { getRepository } from "@qual-lab/crdd-version-control";
import {
  classifyDoctorOperationInitializationFailure,
  createDoctorIsolationOperation,
} from "../../src/lifecycle/environment.ts";

const [root, mode] = process.argv.slice(2);
assert.ok(root && mode);
assert.equal(
  path.dirname(root),
  path.resolve(import.meta.dirname, "../../../../.crdd/tests"),
);
assert.match(path.basename(root), /^node-host-namespace-[A-Za-z0-9]+$/u);
assert.equal(fs.realpathSync(root), root);
const repository = getRepository(root);
assert.ok(repository.status === "completed");
const hostParent = path.join(root, ".crdd", "coordinator");
const recovery = path.join(root, ".crdd", "recovery");
const originalMkdir = fs.mkdirSync;
const originalRename = fs.renameSync;
const originalRead = fs.readFileSync;
let interruptedId: string | undefined;

function stopWith(operationId: string): never {
  fs.writeSync(
    1,
    JSON.stringify({ recoveryId: `host-operation.${operationId}` }),
  );
  process.exit(73);
}

if (mode === "crash_after_root") {
  mock.method(fs, "mkdirSync", (...args: Parameters<typeof fs.mkdirSync>) => {
    const made = Reflect.apply(originalMkdir, fs, args);
    const target = args[0];
    if (
      typeof target === "string" &&
      path.dirname(target) === hostParent &&
      /^OP-[0-9]{6,}$/u.test(path.basename(target))
    )
      stopWith(path.basename(target));
    return made;
  });
} else {
  mock.method(fs, "renameSync", (source: fs.PathLike, target: fs.PathLike) => {
    if (typeof source === "string" && typeof target === "string") {
      const name = /^host-operation\.repository\.(OP-[0-9]{6,39})\.json$/u.exec(
        path.basename(target),
      );
      const operationId = name?.[1];
      if (
        !interruptedId &&
        operationId &&
        path.dirname(target) === recovery &&
        source === `${target}.pending`
      ) {
        const { record } = JSON.parse(originalRead(source, "utf8"));
        const childCount = Object.keys(record.childIdentities).length;
        const expectedCount = [
          "crash_after_child",
          "child_receipt_refused",
        ].includes(mode)
          ? 1
          : 0;
        if (record.rootIdentity && childCount === expectedCount) {
          assert.equal(record.recoveryId, `host-operation.${operationId}`);
          interruptedId = record.recoveryId;
          if (
            ["crash_after_child", "root_receipt_response_lost"].includes(mode)
          )
            originalRename(source, target);
          if (mode === "crash_after_child") stopWith(operationId);
          throw Object.assign(Error("fixture_host_receipt_publication"), {
            code: "EIO",
          });
        }
      }
    }
    return originalRename(source, target);
  });
}
syncBuiltinESMExports();

let failure: unknown;
try {
  createDoctorIsolationOperation(repository.capability);
} catch (error) {
  failure = error;
} finally {
  mock.restoreAll();
  syncBuiltinESMExports();
}
assert.ok(interruptedId);
const classified = classifyDoctorOperationInitializationFailure(failure);
assert.ok(classified);
assert.equal(
  classified.reason,
  "doctor_operation_initialization_cleanup_unknown",
);
assert.equal(classified.hostRecoveryId, interruptedId);
assert.equal(classified.manualRecoveryRequired, true);
process.stdout.write(JSON.stringify({ recoveryId: interruptedId }));
