/**
 * 実Browser試験で使う合成のAI選定設定を生成する。
 * @packageDocumentation
 * @responsibility 現行の技術Catalogに対応した役割別の希望を、保存・表示・実行の試験入力として返す。
 * @trace RFD-ST-016
 * @level IT
 * @scope AI選定の保存・表示と分割試行の合成設定。
 * @boundary 合成設定の固定値だけ。設定の検査規則は設定モデル自身の試験が所有する。
 */

/**
 * 新形式の合成AI選定設定を返す。
 * @trace RFD-ST-016
 * @returns 呼出しごとに新しい設定Object。
 */
export function selectionConfig() {
  const executor = {
    provider: "codex",
    model: "gpt-5.5",
    effort: "medium",
  } as const;
  const reviewer = {
    provider: "claude",
    model: "opus",
    effort: "high",
  } as const;
  return {
    roleDefaults: {
      executor,
      independent_reviewer: reviewer,
    },
    workTypes: { coding: { label: "コード" } },
    overrides: {},
  };
}
