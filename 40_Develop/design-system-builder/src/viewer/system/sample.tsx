/**
 * 見本（各 ID の Samples）と閲覧画面の間の約束。
 *
 * @responsibility 見本はこの入口だけを読み、閲覧画面は登録された見本を順に扱う。部品・製品の名前は、ここにも閲覧画面にも書かない。
 * @trace ARCH-000003
 */

import {
  type ComponentType,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { must } from "../../contracts/must.ts";
import type { Find, Patch } from "../../contracts/sample.ts";
import { logical } from "../../registry/logical.ts";
import { variable } from "../../renderers/web/bindings.ts";
import {
  createPortal,
  type Mode,
  narrowWidth,
  useBrand,
  useSettled,
} from "./system.ts";
import type { Comparison } from "./variants.tsx";

export { useAxes } from "./axes.tsx";
export { pages, partLink, rootPath } from "./product.tsx";
export { defaultBrand, defaultMode } from "./system.ts";
export type { Comparison } from "./variants.tsx";
export { defined, Fixed } from "./variants.tsx";
export type Settings = Record<string, string>;
export type Options = Readonly<Record<string, readonly string[]>>;
/** skip は表の基準にしない側の要素、states は表に出す状態（既定は定義の全状態）。 */
/** selectable は選択状態の行を作る（'native' は選択をネイティブの checked で示し、Selected の Token を持たない部品、配列は選択を持つ Variant だけ）。expandable は開閉状態の行を作る Variant。
 *  scope は状態を付ける比較対象の項目、ring は焦点を受ける要素（複数の操作対象から一つ）、native は描画が実物の属性で示す状態。 */
/** targets は Variant の中で比べる対象（Split Button の左右、Tree Item の葉と子を持つ項目など）。対象ごとに選択・開閉の有無、状態を付ける範囲（scope）と焦点を受ける要素（ring）を持つ。
 *  focusDisabled は、比較対象の項目だけを無効にした列でも、実際に Tab で移る別の項目に焦点を重ねる（排他選択）。 */
/** targets は Variant ごとに変えられる（Container の Card・Panel など）。openDisabled は無効でも開いたままの部品（無効は開閉だけを止める）。 */
/** states は、その対象で成り立つ状態（既定は全て）。操作できる要素を持たない対象（例：現在地だけの Breadcrumb）の Hover は「—」にする。 */
export type Target = {
  id: string;
  label: string;
  select?: boolean;
  expand?: boolean;
  scope?: string | Find;
  ring?: string | Find;
  states?: readonly string[];
};
export type StateTable = {
  rows: { id: string; label: string; variant: string; group?: string }[];
  selectable?: boolean | "native" | readonly string[];
  expandable?: readonly string[];
  skip?: string;
  scope?: (variant: string) => string | Find | undefined;
  ring?: (variant: string) => string | Find | undefined;
  native?: readonly string[];
  note?: string;
  states?: readonly string[];
  selector?: { label: string; values: string[] };
  targets?: readonly Target[] | ((variant: string) => readonly Target[]);
  targetLabel?: string;
  focusDisabled?: boolean;
  openDisabled?: boolean;
  draw: (
    variant: string,
    selected: boolean,
    option?: string,
    row?: string,
    state?: string,
    expanded?: boolean,
    target?: string,
  ) => ReactNode;
};
/** 場面の値と、それに当たる選択肢を受け取る。 */
export type Watch = (
  values: Readonly<Record<string, unknown>>,
  c: Settings,
) => void;
/** 一つの部品の見本。 */
export type Sample = {
  /** Preview の選択肢。先頭が既定。 */
  options?: Options;
  /** Variant ごとに選択肢が違う部品。Variant が行になる。 */
  variants?: Readonly<Record<string, Options>>;
  /** 条件を満たすときだけ示す選択肢。 */
  when?: Readonly<Record<string, (c: Settings) => boolean>>;
  /** 先頭の選択肢とは違う、部品の実際の既定値。 */
  start?: Settings;
  /** 選び直したときに、ほかの選択肢を戻す値。 */
  resets?: Readonly<Record<string, Settings>>;
  /** 選び直しても作り直さず、変わった入力だけを渡す見本。 */
  live?: boolean;
  /** 操作して確かめる見本。 */
  Preview: ComponentType<{ c: Settings; update: (value: Settings) => void }>;
  /** 案内のページへ置く。set は選択肢にない値の上書き、watch は、いまの値に当たる選択肢を受け取る。 */
  Place?: ComponentType<{
    c: Settings;
    set?: Patch | undefined;
    watch?: Watch | undefined;
  }>;
  /** 一覧に置く見本。省くと Preview の既定。 */
  Card?: ComponentType;
  /** 個別に組み立てる比較。 */
  comparison?: (p: { pick: (row: string) => void }) => Comparison;
  /** 定義の状態から組み立てる比較。 */
  states?: StateTable;
  /** Variant ごとに Preview の既定を並べる比較。 */
  byVariant?: boolean;
  /** 選択肢が内容の場面だけで、Variations の切替にしない。 */
  previewOnly?: boolean;
  stacked?: boolean;
  /** 表示に操作が要り、固定見本にすると示せない。 */
  interactive?: boolean;
  /** 小さな部品を中央に寄せて並べる面。 */
  inline?: readonly ("preview" | "card")[];
  /** 一覧で横幅を2枚分使う。 */
  wide?: boolean;
  /** 見本を置く枠の幅（px）。部品の値ではない。 */
  width?: number;
  /** Preview の下に示す操作の説明。 */
  hint?: (c: Settings) => string;
};
export const pageTools = document.createElement("div");
pageTools.id = "page-tools";
/** ページの上端に固定する操作。 */
export function Tools({ children }: { children: ReactNode }) {
  return createPortal(<div className="picker">{children}</div>, pageTools);
}
/** 静的 HTML の data-live 位置へ描く。位置がなければ描かない。 */
export function Slot({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  const el = document.querySelector<HTMLElement>(`[data-live="${name}"]`);
  return el ? createPortal(children, el) : null;
}
/** 選択中のブランド・テーマで見本を置く面。 */
export function Mount({
  id,
  children,
  flow = false,
}: {
  id: Mode;
  children: ReactNode;
  flow?: boolean;
}) {
  const brand = useBrand(),
    ref = useRef<HTMLDivElement>(null);
  useSettled(ref, `${brand}/${id}`);
  return (
    <div className="mount">
      <div
        ref={ref}
        className="system specimen"
        data-brand={brand}
        data-mode={id}
      >
        <div className="plinth">
          <div className={flow ? "demo flow" : "demo"}>{children}</div>
        </div>
      </div>
    </div>
  );
}
/** 部品の Variant の名前。見本が、定義と同じ並びで比べるために使う。 */
export const variantsOf = (owner: string): readonly string[] =>
  logical.definitions.find((d) => d.owner === owner)?.variants ?? ["Primary"];
/** Variant の値を、選択中のブランド・テーマで解決した Semantic の値から示す。paths は 部位.属性。 */
export function ValueMeta({
  owner,
  variant,
  paths,
  separator,
}: {
  owner: string;
  variant: string;
  paths: readonly string[];
  separator: string;
}) {
  const ref = useRef<HTMLSpanElement>(null),
    [v, set] = useState(""),
    names = paths
      .map((p) => variable(`Semantic.Components.${owner}.${variant}.${p}`))
      .join();
  useLayoutEffect(() => {
    const read = () => {
      const c = getComputedStyle(must(ref.current));
      set(
        names
          .split(",")
          .map((n) => c.getPropertyValue(n).trim())
          .join(separator),
      );
    };
    read();
    const o = new MutationObserver(read),
      m = matchMedia(`(max-width:${narrowWidth}px)`);
    o.observe(document.documentElement, {
      attributes: true,
      subtree: true,
      attributeFilter: ["data-mode", "data-brand"],
    });
    m.addEventListener("change", read);
    return () => {
      o.disconnect();
      m.removeEventListener("change", read);
    };
  }, [names, separator]);
  return <span ref={ref}>{v}</span>;
}
