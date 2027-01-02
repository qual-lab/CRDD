/**
 * 文字の収め方（lines）の CSS。
 *
 * @responsibility 組み込みの文字が選ぶ収め方ごとの規則だけを持つ。製品の値は持たない。
 * @trace ARCH-000003
 */
import type { Lines } from "../../contracts/composition.ts";

const one = [
  "display:block",
  "min-width:0",
  "white-space:nowrap",
  "overflow:hidden",
  "text-overflow:ellipsis",
  "overflow-wrap:normal",
];
export const lineRules: Readonly<Record<Lines, readonly string[]>> = {
  One: one,
  OneEnd: [
    ...one,
    // 始まりの側があふれるように、並びの向きだけを逆にする。文字の順は、前後に置く印（structure.ts）で保つ。
    "direction:rtl",
    "text-align:end",
  ],
  Keep: ["white-space:nowrap"],
  // 折り返さない場所に置いても、自身は折り返す。
  Anywhere: [
    "display:block",
    "min-width:0",
    "white-space:normal",
    "overflow-wrap:anywhere",
  ],
  Natural: ["overflow-wrap:anywhere", "text-wrap:pretty", "line-break:strict"],
  Two: [
    "display:-webkit-box",
    "overflow:hidden",
    "-webkit-line-clamp:2",
    "-webkit-box-orient:vertical",
    "overflow-wrap:anywhere",
  ],
  Written: ["white-space:pre-line", "overflow-wrap:anywhere"],
  Source: ["white-space:pre", "tab-size:4"],
  SourceWrapped: [
    "white-space:pre-wrap",
    "tab-size:4",
    "overflow-wrap:anywhere",
  ],
};
