/**
 * 管理CLIの子Processで、Coordinatorの公開回復APIだけを固定結果の代役にする。
 * @packageDocumentation
 * @responsibility 照会・回復の呼出しを一回ずつ記録し、試験が指定した結果をそのまま返す。
 * @trace ERB-IT-004
 * @level IT
 * @boundary Coordinatorの公開入口だけを代役にする。保存・Docker・Hostには触れない。回復の事後条件はCoordinatorの試験が所有する。
 */
import { mock } from "node:test";

const actual = await import("@qual-lab/crdd-coordinator");
const planned: unknown = JSON.parse(
  process.env.CRDD_TEST_COORDINATOR_RECOVERY_RESULT ?? "null",
);
if (planned === null || typeof planned !== "object")
  throw new Error("coordinator_recovery_double_result_missing");

/** 呼ばれた公開APIと回復参照を標準エラーへ一行で記録する。 @trace ERB-IT-004 */
function record(operation: string, request: unknown) {
  const recoveryId =
    request && typeof request === "object" && "recoveryId" in request
      ? request.recoveryId
      : null;
  process.stderr.write(
    `fixture_coordinator_call ${JSON.stringify({ operation, recoveryId })}\n`,
  );
}

mock.module("@qual-lab/crdd-coordinator", {
  namedExports: {
    ...actual,
    readRecovery(request: unknown) {
      record("readRecovery", request);
      return planned;
    },
    async recoverExecution(request: unknown) {
      record("recoverExecution", request);
      return planned;
    },
  },
});
