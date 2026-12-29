/**
 * あるはずの値の受取り。
 *
 * @responsibility 定義と対応表の食い違いで値がないときに、その場で止める。
 * @trace ARCH-000003
 */
/** あるはずの値を受け取る。定義や対応表の食い違いで値がないときは、その場で止める。 */
export function must<T>(value: T): NonNullable<T> {
  if (value === undefined || value === null)
    throw Error("あるはずの値がない（定義と対応表の食い違い）");
  return value;
}
