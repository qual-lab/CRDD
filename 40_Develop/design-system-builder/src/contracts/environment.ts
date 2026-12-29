/**
 * 値を解く環境（ブランドとテーマ）の契約。
 *
 * @responsibility 環境を一つのキーへまとめる。値の選択と供給は使う側が行う。
 * @trace ARCH-000003
 */
/** 値を解く環境（ブランドとテーマ）。共通の計算は引数で受け、画面では、描画（renderers/web/environment.tsx）が供給する。 */
export type Environment = { brand: string; theme: string };
export const environmentKey = ({ brand, theme }: Environment) =>
  `${brand}/${theme}`;
