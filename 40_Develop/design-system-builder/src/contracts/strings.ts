/**
 * 文言の契約。意味 ID の書き方・辞書の検査・ブランドとロケールに応じた解決。
 *
 * @responsibility 意味 ID を、選んだブランドとロケールの表示文言へ解く。画面・見本・一覧は、すべてこの解決だけを使う。ファイルの読み方と利用箇所の収集は持たない。
 * @trace ARCH-000003
 */
import type {
  Bind,
  Choose,
  Concat,
  Raised,
  Repeat,
  Value,
} from "./composition.ts";
/** 表示する文言。意味 ID と引数だけを持ち、ブランドとロケールに応じた文へは、表示するときに解く。 */
export type Str = {
  $: "str";
  id: string;
  params?: Readonly<Record<string, Value>>;
};
/** 文言。id は、名前空間を含む意味 ID を文字で直に書く。算出値と処理の中でも同じ書き方で使い、文へ直さずに返す。 */
export const str = (
  id: string,
  params?: Readonly<Record<string, Value>>,
): Str => ({ $: "str", id, ...(params ? { params } : {}) });
export const isStr = (x: unknown): x is Str =>
  !!x && typeof x === "object" && (x as { $?: unknown }).$ === "str";
/** 引数の型ごとに、書ける値。接続（bind・choose など）の中身の型は、構成の検査が公開入力の型から確かめる。 */
type Connected = Bind | Choose | Raised;
type Words = string | Connected | Concat | Str;
type Given = {
  number: number | Connected;
  text: Words;
  list: readonly Words[] | Connected | Repeat;
};
/** 意味 ID → 引数の名前と型。製品ごとに、辞書だけから作る。 */
export type StringSignatures = Readonly<
  Record<string, Readonly<Record<string, ParameterType>>>
>;
type Together<T> = (T extends unknown ? (x: T) => void : never) extends (
  x: infer X,
) => void
  ? X
  : never;
/** 引数。候補の ID が複数のときは、求める引数がすべて同じ場合だけ書ける。 */
type Params<P> = [P] extends [Together<P>]
  ? { readonly [K in keyof P]: Given[P[K] & ParameterType] }
  : never;
/** 表示できる文言に要る引数の並び。 */
type Filled<P> = [Params<P>] extends [never]
  ? [never]
  : keyof P extends never
    ? []
    : [params: Params<P>];
/** 製品の辞書にある意味 ID と、その引数だけを受ける str。 */
export type StrOf<S extends StringSignatures> = <K extends keyof S & string>(
  id: K,
  ...params: Filled<S[K]>
) => Str;
/** 製品の辞書から str を作る。作る値は str と同じ。 */
export const typedStr =
  <S extends StringSignatures>(): StrOf<S> =>
  (id, ...params) =>
    str(id, params[0] as Str["params"]);
/** 引数の型。list は、並んだ文字をロケールの書き方でつなぐ。日付や単位は、表示する文字に直してから text として渡す。 */
export type ParameterType = "number" | "text" | "list";
export type Parameter = {
  type: ParameterType;
  /** 翻訳する人に見せる値の例。 */
  example?: string;
  note?: string;
};
/** 意味の定義一つ分。draft は翻訳の原文と、正式な訳がないときの表示を兼ねる。 */
export type StringEntry = {
  /** 所有する UI の ID と名前空間。 */
  owner: string;
  namespace: string;
  file: string;
  draft: string;
  description: string;
  parameters: Readonly<Record<string, Parameter>>;
};
/** 一つの UI が持つ、一つのブランド・ロケールの訳。texts のキーは、名前空間を含む意味 ID。 */
export type Dictionary = {
  owner: string;
  namespace: string;
  brand: string;
  locale: string;
  file: string;
  texts: Readonly<Record<string, string>>;
};
export type Strings = {
  /** 選んでいる UI。訳の出どころの区別の基準になる。 */
  owner: string;
  /** 名前空間を含む意味 ID → 定義。 */
  entries: Readonly<Record<string, StringEntry>>;
  /** 継承元から順。同じ意味 ID は、後の辞書が優先する。 */
  dictionaries: readonly Dictionary[];
  /** ブランド → 一覧で状況を示すロケール。辞書がまだないものを含む。 */
  locales: Readonly<Record<string, readonly string[]>>;
  defaultLocale: string;
};
/** 訳の出どころ。Direct は選んだ UI 自身の辞書、Inherited は所有元の辞書、Override は所有元より製品に近い辞書、Draft は正式な訳がなく仮文言。 */
export type StringSource = "Direct" | "Inherited" | "Override" | "Draft";
/** 解決に使う分だけの文言。描画の束は、説明などを持たない。 */
export type StringBook = Pick<Strings, "owner" | "dictionaries"> & {
  entries: Readonly<Record<string, Pick<StringEntry, "owner" | "draft">>>;
};
export type Resolution = {
  text: string;
  source: StringSource;
  dictionary?: Dictionary;
};
/** 意味 ID。英大文字で始まる語を「.」で二つ以上つなぐ。 */
export const stringKey = /^[A-Z][A-Za-z0-9]*(?:\.[A-Z][A-Za-z0-9]*)+$/;
const slot = /\{([a-z][A-Za-z0-9]*)\}/g;
/** 文の中の引数の名前。引数でない波括弧があれば undefined。 */
export function slotsOf(text: string): readonly string[] | undefined {
  if (/[{}]/.test(text.replace(slot, ""))) return;
  return [...new Set([...text.matchAll(slot)].map(([, name]) => name ?? ""))];
}
/** 文と引数の食い違い。合っていれば undefined。 */
export function textWrong(
  text: unknown,
  parameters: Readonly<Record<string, unknown>>,
): string | undefined {
  if (typeof text !== "string") return "文字で書く";
  if (!text.trim()) return "空白だけの文";
  const used = slotsOf(text);
  if (!used) return "波括弧は、引数の {名前} だけに使う";
  const extra = used.filter((k) => !Object.hasOwn(parameters, k)),
    missing = Object.keys(parameters).filter((k) => !used.includes(k));
  if (extra.length) return `宣言のない引数 ${extra.join("・")}`;
  if (missing.length) return `使っていない引数 ${missing.join("・")}`;
  return;
}
/** 訳の出どころの表示。 */
export const sourceNames: Readonly<Record<StringSource, string>> = {
  Direct: "翻訳済み（直接）",
  Inherited: "翻訳済み（継承）",
  Override: "翻訳済み（製品上書き）",
  Draft: "未翻訳（仮文言）",
};
/** 選んだブランドとロケールでの解決。ほかのロケールの訳は使わない。 */
export function resolveString(
  strings: StringBook,
  { brand, locale }: { brand: string; locale: string },
  id: string,
): Resolution {
  const entry = Object.hasOwn(strings.entries, id)
    ? strings.entries[id]
    : undefined;
  if (!entry) throw Error(`意味 ID の定義がない ${id}`);
  const dictionary = strings.dictionaries.findLast(
    (d) =>
      d.brand === brand && d.locale === locale && Object.hasOwn(d.texts, id),
  );
  if (!dictionary) return { text: entry.draft, source: "Draft" };
  return {
    text: dictionary.texts[id] ?? entry.draft,
    source:
      dictionary.owner !== entry.owner
        ? "Override"
        : entry.owner === strings.owner
          ? "Direct"
          : "Inherited",
    dictionary,
  };
}
/** 引数を埋めた文。値はそのまま文字として扱い、文の一部として読み直さない。 */
export const fillString = (
  text: string,
  values: Readonly<Record<string, string | number | readonly string[]>>,
  locale: string,
): string =>
  text.replace(slot, (whole, name: string) => {
    const v = Object.hasOwn(values, name) ? values[name] : undefined;
    return v === undefined
      ? whole
      : typeof v === "number"
        ? new Intl.NumberFormat(locale, { useGrouping: false }).format(v)
        : typeof v === "string"
          ? v
          : new Intl.ListFormat(locale, { type: "conjunction" }).format(v);
  });
export type StringState = {
  total: number;
  translated: number;
  untranslated: readonly string[];
};
/** 翻訳の状況。意味 ID を一度だけ数え、利用の回数や上書きの段では増やさない。 */
export function stringState(
  strings: Strings,
  at: { brand: string; locale: string },
  ids: readonly string[] = Object.keys(strings.entries),
): StringState {
  const untranslated = ids.filter(
    (id) => resolveString(strings, at, id).source === "Draft",
  );
  return {
    total: ids.length,
    translated: ids.length - untranslated.length,
    untranslated,
  };
}
