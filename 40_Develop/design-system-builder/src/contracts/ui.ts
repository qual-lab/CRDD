/**
 * UI の定義（definition.ts）の形。
 *
 * @responsibility 識別・継承・条件の意味を一つの形で受け、書き間違いを項目名付きで止める。値と描画は持たない。
 * @trace ARCH-000003
 */

import type { Attribute } from "./attributes.ts";
import type { Composed, Value } from "./composition.ts";
import { checkMaterials, type MaterialDefinition } from "./materials.ts";
import { movedText } from "./moved.ts";
import { isRecord } from "./must.ts";

/** UI が描くもの。名前・公開入力・処理・構成と、外観を適用する範囲のブランド・テーマ・狭い幅・ロケール。surface を書かない UI は、置いた側の外観をそのまま使う。 */
export type UIView = Composed & {
  /** 生成する描画の名前。 */
  name: string;
  surface?: { brand: Value; theme: Value; narrow: Value; locale?: Value };
};
/** 条件の意味。narrow は表示領域の幅が maxWidth（CSS px）以下、coarse は主な入力が指などの粗い入力。二つは別の条件で、両方が一致することもある。 */
export type Conditions = {
  narrow: { basis: "viewport"; maxWidth: number };
  coarse: { pointer: "coarse" };
};
export type UIDefinition = {
  id: string;
  /** 参照の名前と生成先に使う技術名。 */
  namespace: string;
  /** 継承する共通の UI。書かなければ、この UI が共通の標準になる。 */
  inherits?: string;
  defaultBrand?: string;
  /** 表示する言語の既定（BCP 47。例 ja-JP）。テーマとは独立に選ぶ。 */
  defaultLocale?: string;
  conditions?: Partial<Conditions>;
  /** 画面全体の下地と、部品が自身の値を持たないときの文字・焦点の枠。値は共通の役割の参照で書く。継承した UI は、書いた属性だけを置き換える。 */
  styles?: { tokens: readonly Attribute[] };
  /** 面の質感の登録。継承する UI も、同じ名前で使える。 */
  materials?: Readonly<Record<string, MaterialDefinition>>;
  /** この UI が描くもの。描かない UI（共通の標準）は持たない。 */
  view?: UIView;
};
/** 画面全体で決められる属性。 */
const surfaceStyles: readonly string[] = [
  "Background.Fill",
  "Text.Fill",
  "Text.FontFamily",
  "Text.FontSize",
  "Text.FontWeight",
  "Text.LineHeight",
  "FocusRing.Fill",
  "FocusRing.Width",
];
/** UI と画面の、構成の定義の形。項目の過不足は normalize.ts が調べる。 */
export function checkComposed(
  value: Readonly<Record<string, unknown>>,
  wrong: (why: string) => never,
): void {
  if (value.name === undefined) wrong("描画の名前（name）がない");
  if (typeof value.name !== "string" || !/^[A-Z][A-Za-z0-9]*$/.test(value.name))
    wrong(`名前の書き方が不正 ${String(value.name)}`);
  if (!isRecord(value.composition)) wrong("構成（composition）がない");
}
export function checkUI(
  value: unknown,
  id: string,
  file: string,
): UIDefinition {
  const wrong = (why: string): never => {
    throw Error(`UI の定義が不正 ${file} ${why}`);
  };
  if (!isRecord(value)) return wrong("default で定義を公開していない");
  const fields = [
      "id",
      "namespace",
      "inherits",
      "defaultBrand",
      "defaultLocale",
      "conditions",
      "styles",
      "materials",
      "view",
    ],
    unknown = Object.keys(value).filter((k) => !fields.includes(k));
  if (unknown.length)
    wrong(`定義にない項目 ${unknown.map(movedText).join("・")}`);
  if (value.id !== id) wrong(`ID がフォルダーと違う ${String(value.id)}`);
  const text = (k: string, needed = false) => {
    const v = value[k];
    if (v === undefined && !needed) return;
    if (typeof v !== "string" || !v) wrong(`${k} の値がない`);
  };
  text("namespace", true);
  if (!/^[A-Z][A-Za-z0-9]*$/.test(value.namespace as string))
    wrong(`名前空間の書き方が不正 ${String(value.namespace)}`);
  text("inherits");
  text("defaultBrand");
  text("defaultLocale");
  const { conditions: c, styles, view } = value;
  if (styles !== undefined) {
    if (!isRecord(styles) || !Array.isArray(styles.tokens))
      return wrong("styles");
    const seen = new Set<string>();
    for (const t of styles.tokens as readonly Partial<Attribute>[]) {
      const path = `${t.part}.${t.property}`;
      if (!surfaceStyles.includes(path))
        wrong(`styles で決められない属性 ${path}`);
      if (seen.has(path)) wrong(`styles の属性の重複 ${path}`);
      seen.add(path);
      if (
        typeof t.source !== "string" ||
        !/^(?:Solid\()?Base\.[\w.]+\)?$/.test(t.source)
      )
        wrong(`styles の値は共通の役割の参照で書く ${path}`);
    }
  }
  if (value.materials !== undefined) checkMaterials(value.materials, wrong);
  if (view !== undefined) {
    if (!isRecord(view)) return wrong("構成（composition）");
    checkComposed(view, wrong);
    const s = view.surface;
    if (
      s !== undefined &&
      (!isRecord(s) ||
        Object.keys(s)
          .filter((k) => k !== "locale")
          .sort()
          .join() !== "brand,narrow,theme")
    )
      wrong("surface は brand・theme・narrow を書く（locale は省ける）");
  }
  if (c !== undefined) {
    if (!isRecord(c)) return wrong("conditions");
    const shapes: Readonly<Record<string, readonly string[]>> = {
      narrow: ["basis", "maxWidth"],
      coarse: ["pointer"],
    };
    for (const [name, v] of Object.entries(c)) {
      const keys = shapes[name];
      if (!keys || !isRecord(v)) return wrong(`conditions.${name}`);
      for (const k of Object.keys(v))
        if (!keys.includes(k)) wrong(`conditions.${name}.${k}`);
    }
    const { narrow, coarse } = c as Record<string, Record<string, unknown>>;
    if (narrow) {
      const width = narrow.maxWidth;
      if (!(typeof width === "number" && width > 0 && width < 1e5))
        wrong("conditions.narrow.maxWidth");
      if (narrow.basis !== "viewport") wrong("conditions.narrow.basis");
    }
    if (coarse && coarse.pointer !== "coarse")
      wrong("conditions.coarse.pointer");
  }
  return value as UIDefinition;
}
