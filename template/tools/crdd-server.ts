#!/usr/bin/env node
/**
 * CRDD固定配布物からServerを起動する。
 * @packageDocumentation
 * @responsibility 同じ版の画面配布物とロゴの所在を起動入力として渡し、起動引数と終了値を既存CLIへそのまま渡す。
 * @trace ARCH-000012
 * @boundary 採用Repositoryの起動とCRDD ServerのCLI。
 * @effect 起動プロセスの環境へ所在2項目を設定する。既に指定された所在は上書きしない。
 */
import { fileURLToPath } from "node:url";

process.env.CRDD_WORKBENCH_CLIENT_DIRECTORY ??= fileURLToPath(
  new URL("../../40_Develop/workbench-ui/dist/client", import.meta.url),
);
process.env.CRDD_WORKBENCH_LOGO_FILE ??= fileURLToPath(
  new URL(
    "../../04_UI/Definitions/UI-000024/Assets/Logos/crdd.jpg",
    import.meta.url,
  ),
);
// 所在の設定後にCLIを読み込む。
await import("../../40_Develop/crdd-server/bin/crdd-server.ts");
