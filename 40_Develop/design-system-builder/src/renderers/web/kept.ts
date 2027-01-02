/**
 * 並びの項目の、変わっていない描画の使い回し。
 *
 * @responsibility 並びを描き直すとき、前と同じ内容の項目を描き直さない。何が変わったかは、渡した入力の比較だけで決め、値の保管・変更の監視・画面ごとの指定は持たない。
 * @trace ARCH-000003
 */
import { type ComponentType, isValidElement, memo } from "react";

/** 処理 → その処理が何をするかを決める値。同じ値から作った処理は、描くたびに作り直しても同じとみなす。 */
const ties = new WeakMap<object, readonly unknown[]>();
/** 処理に、何をするかを決める値を添える。処理は、呼ばれたときに表示している内容で働くため、前に作ったものを使い続けてよい。
 *  受け取った処理をそのまま渡すときは、渡した側が添えた値を残す。 */
export function tied<T>(run: T, by: readonly unknown[]): T {
  if (typeof run === "function" && by[0] !== run) ties.set(run, by);
  return run;
}
type Plain = Readonly<Record<string, unknown>>;
const isPlain = (x: object): x is Plain => {
  const proto: unknown = Object.getPrototypeOf(x);
  return proto === Object.prototype || proto === null;
};
/** 比べる深さの限り。自分自身を含む値でも、比較を終える。 */
const deepest = 32;
const sameFields = (a: Plain, b: Plain, depth: number): boolean => {
  const names = Object.keys(a);
  // 読むときに初めて求める値は、比べるために求めず、違うとみなす。
  const ready = (x: Plain, k: string) =>
    !Object.getOwnPropertyDescriptor(x, k)?.get;
  return (
    names.length === Object.keys(b).length &&
    names.every(
      (k) =>
        Object.hasOwn(b, k) &&
        ready(a, k) &&
        ready(b, k) &&
        same(a[k], b[k], depth),
    )
  );
};
/** 同じ内容か。分からないものは、違うとみなして描き直す。 */
export function same(a: unknown, b: unknown, depth = 0): boolean {
  if (Object.is(a, b)) return true;
  if (depth > deepest) return false;
  const next = depth + 1;
  if (typeof a === "function" && typeof b === "function") {
    const one = ties.get(a),
      other = ties.get(b);
    return !!one && !!other && same(one, other, next);
  }
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a))
    return (
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((x, i) => same(x, b[i], next))
    );
  // 差し込んだ中身は、何をどの入力で描くかで比べる。
  if (isValidElement(a))
    return (
      isValidElement(b) &&
      a.type === b.type &&
      a.key === b.key &&
      sameFields(a.props as Plain, b.props as Plain, next)
    );
  return (
    isPlain(a) && isPlain(b) && !isValidElement(b) && sameFields(a, b, next)
  );
}
/** 部品 → 同じ入力では描き直さない部品。一つの部品に一つだけ作る。 */
const made = new WeakMap<object, unknown>();
/** 同じ入力では描き直さない部品。テーマ・言語などの文脈が替わったときは、入力が同じでも描き直す。 */
export function kept<T extends object>(part: T): T {
  let found = made.get(part) as T | undefined;
  if (!found) {
    found = memo(part as ComponentType<Plain>, (a, b) =>
      sameFields(a, b, 0),
    ) as unknown as T;
    made.set(part, found);
  }
  return found;
}
