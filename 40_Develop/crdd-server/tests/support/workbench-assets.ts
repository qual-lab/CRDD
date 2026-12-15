/**
 * Server試験へ渡す小さな偽の画面配布物とロゴの所在を提供する。
 *
 * @packageDocumentation
 * @responsibility 画面の生成済み配布物に依存せず、起動側の入力として所在を渡す。
 * @trace ARCH-000012
 * @level IT
 * @scope Workbench Serverの起動と配信。
 * @boundary 試験Fixtureの読取りだけ。画面の実装・生成物を検証しない。
 */
import { fileURLToPath } from "node:url";
import type { WorkbenchAssetLocation } from "../../src/transport/http.ts";

/** 偽配布物の所在。index.html・workbench.css・assets/workbench-client.jsとロゴを持つ。 */
export const testWorkbenchAssets: WorkbenchAssetLocation = Object.freeze({
  clientDirectory: fileURLToPath(
    new URL("../fixtures/workbench-assets/client", import.meta.url),
  ),
  logoFile: fileURLToPath(
    new URL("../fixtures/workbench-assets/logo.jpg", import.meta.url),
  ),
});

/** 起動入口を子プロセスで試験するときに、起動側と同じ環境変数で所在を渡す。 */
export const testWorkbenchAssetEnvironment = Object.freeze({
  CRDD_WORKBENCH_CLIENT_DIRECTORY: testWorkbenchAssets.clientDirectory,
  CRDD_WORKBENCH_LOGO_FILE: testWorkbenchAssets.logoFile,
});
