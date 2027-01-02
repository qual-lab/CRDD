/**
 * 大文字・小文字を区別しない照合のための、文字のそろえ方。
 *
 * @responsibility 文字の数を変えずに小文字へそろえる。そろえた文で見つけた位置は、元の文の位置としてそのまま使える。
 * @trace ARCH-000003
 */

/** 小文字にすると数が変わる文字（İ など）だけは、元のまま残す。語の終わりかで形の替わる ς は、σ にそろえる。 */
export const foldCase = (text: string): string => {
  const lower = text.toLowerCase();
  return (
    lower.length === text.length
      ? lower
      : Array.from(text, (c) => {
          const one = c.toLowerCase();
          return one.length === c.length ? one : c;
        }).join("")
  ).replaceAll("ς", "σ");
};
