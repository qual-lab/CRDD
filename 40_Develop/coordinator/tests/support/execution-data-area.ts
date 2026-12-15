/**
 * 試験で使う名前付き実行領域を、本番と同じ環境の組立てで用意する。
 * @packageDocumentation
 * @responsibility 作業ディレクトリからRootを確認し、試験用の環境を通してCoordinatorの領域確保を呼ぶ。
 * @trace ARCH-000011
 * @boundary 試験専用。repository-environment.tsと分け、CoordinatorのHost実装を静的に読み込まない試験の模擬Moduleを妨げない。
 */
import { ensureRepositoryExecutionDataArea } from "../../src/lifecycle/host.ts";
import { findTestRepositoryRoot } from "./git-repository.ts";
import { createTestRepositoryEnvironment } from "./repository-environment.ts";

/**
 * 作業ディレクトリを含むリポジトリの名前付き実行領域を用意する。
 * @trace ARCH-000011
 * @input workingDirectory: リポジトリ配下の作業ディレクトリ。area: 名前付き領域。
 * @returns Coordinatorの領域確保の結果。Rootを検証できない場合はnull。
 */
export function ensureTestExecutionDataArea(
  workingDirectory: string,
  area: Parameters<typeof ensureRepositoryExecutionDataArea>[1],
) {
  const directory = findTestRepositoryRoot(workingDirectory);
  return directory === null
    ? null
    : ensureRepositoryExecutionDataArea(
        createTestRepositoryEnvironment(directory),
        area,
      );
}
