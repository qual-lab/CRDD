/**
 * Repository固有のツール設定を読取り専用で収集する。
 * @responsibility 設定の閉じた値契約と安全な読取りを所有し、削除判断は所有しない。
 * @trace ARCH-000011
 */
import fs from "node:fs";
import path from "node:path";
import { configurationPaths, readConfigurationFile } from "../storage/store.ts";

import type {
  CoordinatorConfig,
  ExecutionIntelligenceConfig,
  HistoryRetentionSettings,
  ToolSettingsReadResult,
} from "./types.ts";
import {
  readIndependentReviewRoundLimit,
  readRetentionDays,
  readSettingsRecord,
} from "./validation.ts";

const historyKeys = ["historyRetentionDays"] as const;
const defaultHistorySettings = Object.freeze({
  historyRetentionDays: 30,
});
const reviewRoundLimitKey = "independentReviewRoundLimit";
const technicalRetentionKey = "technicalRecordRetentionDays";
const defaultCoordinatorSettings: CoordinatorConfig = Object.freeze({
  ...defaultHistorySettings,
  [reviewRoundLimitKey]: 3,
  [technicalRetentionKey]: 14,
});

function captureHistorySettings(
  value: Record<string, unknown>,
): HistoryRetentionSettings {
  return {
    historyRetentionDays: readRetentionDays(value.historyRetentionDays),
  };
}

/**
 * 検証済みRootの設定を読取り専用で取得する。
 * @responsibility 不存在、破損、alias、観測不能を区別する。
 * @trace ARCH-000011
 * @input 呼出し側が確認した絶対ディレクトリと固定ツール名。
 * @returns 既定値または検証済み設定、あるいはblocked。
 * @precondition 設定を利用する履歴所有者が自身の排他を保持する。
 * @postcondition 親Directoryの同一性を再確認し、Fileは設定共通の読取り条件で読む。
 * @effect Fileの読取りhandleを閉じる。作成・変更は行わない。
 * @failure Root不正、空、不正UTF-8、重複key、未知値、alias、置換、観測不能ではblocked。
 * @invariant 期間設定は削除許可や未解決義務の解除ではない。
 * @boundary 検証済みRepositoryのconfig領域。
 * @security symbolic link、hard link、Root越境を拒否する。
 * @concurrency 一回の呼出しで不変Snapshotを返し、利用側が処理全体へ適用する。
 */
function readToolSettings<Config>(
  repositoryRoot: string | null,
  tool: "execution-intelligence" | "coordinator",
  defaults: Config,
  capture: (value: unknown) => Config,
): ToolSettingsReadResult<Config> {
  try {
    const paths = configurationPaths(repositoryRoot);
    if (!paths) throw new Error("root");
    const parents = [paths.repositoryRoot, paths.root, paths.config];
    const observations: { file: string; stat: fs.Stats }[] = [];
    let isAbsent = false;
    for (const file of parents) {
      try {
        const stat = fs.lstatSync(file);
        if (
          !stat.isDirectory() ||
          stat.isSymbolicLink() ||
          fs.realpathSync.native(file) !== file
        )
          throw new Error("directory");
        observations.push({ file, stat });
      } catch (error) {
        if (file === paths.repositoryRoot) throw error;
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        isAbsent = true;
        break;
      }
    }
    const file = path.join(paths.config, `${tool}.json`);
    let config: Config;
    let source: "default" | "file" = "default";
    const read = isAbsent ? null : readConfigurationFile(file);
    if (read && read.status !== "missing") {
      if (read.status !== "read") throw new Error("file");
      config = Object.freeze(capture(read.value));
      source = "file";
    } else {
      config = defaults;
      const missing = isAbsent ? parents[observations.length] : file;
      if (!missing) throw new Error("missing_boundary");
      try {
        fs.lstatSync(missing);
        throw new Error("appeared");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
    for (const { file: parent, stat } of observations) {
      const after = fs.lstatSync(parent);
      if (
        !after.isDirectory() ||
        after.isSymbolicLink() ||
        after.ino !== stat.ino ||
        after.dev !== stat.dev ||
        fs.realpathSync.native(parent) !== parent
      )
        throw new Error("changed");
    }
    return Object.freeze({ status: "ready", source, config });
  } catch {
    return Object.freeze({
      status: "blocked",
      reason: "tool_runtime_config_invalid",
    });
  }
}

/**
 * Execution Intelligence専用の設定を取得する。
 * @responsibility 他ツールの不正設定で実行履歴を停止させない。
 * @trace ARCH-000011
 * @input 呼出し側が確認した絶対ディレクトリ。
 * @returns 自ツールの設定Snapshotまたはblocked。
 * @precondition 履歴所有者が必要な排他を保持する。
 * @postcondition execution-intelligence.jsonだけを読取り済み。
 * @effect 読取りのみ。設定を作成・修正しない。
 * @failure 不正設定・観測不能はblocked。
 * @invariant 他ツールの設定を読まない。
 * @boundary Repository-local config。
 * @security 秘密値とAuthorityを扱わない。
 * @concurrency Snapshotを一処理内で固定する。
 */
export function readExecutionIntelligenceConfig(
  repositoryRoot: string | null,
): ToolSettingsReadResult<ExecutionIntelligenceConfig> {
  return readToolSettings(
    repositoryRoot,
    "execution-intelligence",
    defaultHistorySettings,
    (parsed) => captureHistorySettings(readSettingsRecord(parsed, historyKeys)),
  );
}

/**
 * Coordinator独自の履歴保持、技術記録の保持と独立レビューの設定を読む。
 * @responsibility 読取り時に任意の周回上限と技術記録の保持日数を既定値へ解決する。
 * @trace ARCH-000011
 * @input repositoryRoot: 検証済みRepository Root。
 * @returns 自Toolの設定Snapshotまたはblocked。
 * @precondition 検証済みリポジトリを指定する。履歴用の排他は利用側が必要な処置で取得する。
 * @postcondition coordinator.jsonだけを読取り済み。
 * @effect 読取りのみ。設定を作成・修正しない。
 * @failure 不正設定・観測不能はblocked。
 * @invariant 未解決状態やCandidateの削除許可を発行しない。
 * @boundary Repository-local config。
 * @security 秘密値・Authorityを設定へ持たせない。
 * @concurrency Snapshotを一処理内で固定する。
 */
export function readCoordinatorConfig(
  repositoryRoot: string | null,
): ToolSettingsReadResult<CoordinatorConfig> {
  return readToolSettings(
    repositoryRoot,
    "coordinator",
    defaultCoordinatorSettings,
    (parsed) => {
      const value = readSettingsRecord(
        parsed,
        [...historyKeys, technicalRetentionKey],
        [reviewRoundLimitKey],
      );
      return {
        ...captureHistorySettings(value),
        [reviewRoundLimitKey]: Object.hasOwn(value, reviewRoundLimitKey)
          ? readIndependentReviewRoundLimit(value[reviewRoundLimitKey])
          : defaultCoordinatorSettings[reviewRoundLimitKey],
        // 操作の履歴と同じく、設定ファイルがあれば必須とし、同じ日数の規則で読む。
        [technicalRetentionKey]: readRetentionDays(
          value[technicalRetentionKey],
        ),
      };
    },
  );
}
