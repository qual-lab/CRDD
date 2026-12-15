/**
 * ProviderのModel識別子構文と固定環境変数を検査する。
 *
 * @responsibility Model識別子の構文と固定CLI環境の拒否条件を保持し、現在の利用可否は判断しない。
 * @trace ARCH-000010
 * @boundary Provider固有の固定設定と共通実行計画の間。
 * @effect N/A: 同期の値検査だけで、実観測・設定保存・Process起動を行わない。
 * @security 検査の成功から認証成立・実行Authority・隔離成立を推定しない。
 */

import type { Provider } from "./types.ts";

import { CLAUDE_FORBIDDEN_ENVIRONMENT_NAMES } from "../claude/plan.ts";

import { CODEX_FORBIDDEN_ENVIRONMENT_NAMES } from "../codex/plan.ts";

/**
 * 検証した環境値または拒否結果を表す。
 * @responsibility 空の正常環境と拒否を区別する。
 * @trace ARCH-000010
 * @shape readyでは値組、blockedでは固定理由を返す。
 * @invariant 拒否時に部分環境を返さない。
 * @boundary 固定計画と環境搬送。
 * @security 禁止変数を受理しない。
 * @compatibility 検査・値取得順序を維持する。
 */
export type ProviderEnvironmentResult =
  | Readonly<{
      status: "ready";
      entries: readonly (readonly [string, string])[];
    }>
  | Readonly<{ status: "blocked"; reason: "provider_environment_invalid" }>;

const codexForbiddenEnvironmentNames = new Set(
  CODEX_FORBIDDEN_ENVIRONMENT_NAMES,
);

const claudeForbiddenEnvironmentNames = new Set(
  CLAUDE_FORBIDDEN_ENVIRONMENT_NAMES,
);

/**
 * 固定Provider環境の一回Snapshotを検査し、元の順序で返す。
 *
 * @responsibility Provider別禁止環境名、文字列以外の値およびNULを拒否する。
 * @trace ARCH-000010
 * @input provider: 計画のProvider。environment: 固定CLI計画から取得した環境値。
 * @returns readyと取得順の名前・値組、またはblockedと固定拒否理由。
 * @precondition 呼出し側は固定CLI計画を選択済みで、任意環境を実行へ昇格しない。
 * @postcondition 入力を変更せず、一回取得した同じ値を利用側へ返す。
 * @effect N/A: 環境Snapshotを検査するだけでProcessへ設定しない。
 * @failure 禁止名、文字列以外またはNULをblockedで拒否する。取得例外は呼出し側の既存準備失敗境界へ伝播する。
 * @invariant Proxy認証値、Docker引数、MountまたはAuthorityを生成しない。
 * @boundary AI Adapter内部の固定CLI環境と共通実行計画の間。
 * @security API KeyとProvider接続先の上書きを既存禁止集合で拒否する。
 * @concurrency N/A: 共有集合を変更しない同期検査である。
 */
export function prepareProviderEnvironment(
  provider: Provider,
  environment: Readonly<Record<string, string>>,
): ProviderEnvironmentResult {
  const forbiddenNames =
    provider === "codex"
      ? codexForbiddenEnvironmentNames
      : claudeForbiddenEnvironmentNames;
  const entries = Object.entries(environment);
  if (
    entries.some(
      ([name, value]) =>
        forbiddenNames.has(name) ||
        typeof value !== "string" ||
        value.includes("\0"),
    )
  )
    return Object.freeze({
      status: "blocked",
      reason: "provider_environment_invalid",
    });
  return Object.freeze({ status: "ready", entries });
}
