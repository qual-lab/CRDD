/**
 * 部品をまたいで同じ意味を持つ公開入力の型。
 *
 * @responsibility データ・操作・実行時の状態だけを扱う。意匠とレイアウトは appearance が持つ。
 * @trace ARCH-000003
 */
/** 選択肢。順は配列の順。disabled は項目だけを無効にし、部品全体の disabled が優先する。図柄・説明・補足は部品ごとに足す。 */
export type Option<K extends string = string> = {
  id: K;
  label: string;
  disabled?: boolean | undefined;
};
/** 表示名の対応表から選択肢を作る（順は表の順。整数の形の id は表の順にならないため、配列で書く）。 */
export const toOptions = <K extends string>(
  names: Readonly<Record<K, string>>,
): Option<K>[] =>
  (Object.keys(names) as K[]).map((id) => ({ id, label: names[id] }));
/** 押したときの修飾キー。複数の選択の操作が読む。 */
export type Press = { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean };
