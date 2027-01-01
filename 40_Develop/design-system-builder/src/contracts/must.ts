/**
 * 値の受取り。
 *
 * @responsibility 定義と対応表の食い違いで値がないときに、その場で止める。形を確かめていない値が、項目を持つ値かを見分ける。場所の書き方を揃える。
 * @trace ARCH-000003
 */
/** あるはずの値を受け取る。定義や対応表の食い違いで値がないときは、その場で止める。 */
export function must<T>(value: T): NonNullable<T> {
  if (value === undefined || value === null)
    throw Error("あるはずの値がない（定義と対応表の食い違い）");
  return value;
}
/** 項目を持つ値か。並びは含めない。 */
export const isRecord = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
/** 場所の区切りを、OS によらず同じにする。 */
export const slash = (p: string): string => p.replaceAll("\\", "/");
