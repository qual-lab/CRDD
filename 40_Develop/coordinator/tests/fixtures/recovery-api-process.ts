/**
 * 別プロセスからCoordinatorの正式な回復照会・再開を一回だけ呼ぶ。
 *
 * @packageDocumentation
 * @responsibility 作業ディレクトリのRootから利用側と同じ読取り環境を組み立て、回復APIの結果だけを標準出力へ返す。
 * @trace ERB-IT-004
 * @level IT
 * @scope recovery、process
 * @boundary 別Process→Coordinatorの正式回復API。管理CLIの表示と終了値はcrdd-serverの試験が所有する。
 */
import { readRecovery, recoverExecution } from "../../src/index.ts";
import { findTestRepositoryRoot } from "../support/git-repository.ts";
import { createTestRepositoryEnvironment } from "../support/repository-environment.ts";

const [action, recoveryId] = process.argv.slice(2);
if ((action !== "inspect" && action !== "resume") || !recoveryId)
  throw new Error("recovery_api_process_arguments_invalid");
const root = findTestRepositoryRoot(process.cwd());
if (root === null) throw new Error("recovery_api_process_root_invalid");
const context = { environment: createTestRepositoryEnvironment(root) };
const signal = new AbortController().signal;
const result =
  action === "inspect"
    ? await readRecovery({ recoveryId }, context, signal)
    : await recoverExecution({ recoveryId }, context, signal);
process.stdout.write(`${JSON.stringify(result)}\n`);
