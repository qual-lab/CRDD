/**
 * 製品の範囲で使う値の出どころの一覧。
 *
 * @responsibility ブランド・テーマのファイルと、共通の Token の定義を継承元から順に重ね、既定のテーマの有無を確かめる。値は解かない。
 * @trace ARCH-000003
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Glyph, readIcons } from "../contracts/icons.ts";
import { parse } from "../contracts/json.ts";
import { readBase } from "../contracts/roles.ts";
import type { Conditions } from "../contracts/ui.ts";
import { json, type UI } from "./collect.ts";
/** 値のファイル。name は「名前空間/UI の中のパス」で、同名のファイルを製品の間で取り違えない。 */
export type Layer = { name: string; namespace: string };
export type BrandSource = {
  name: string;
  logo: string;
  image: string;
  icons: Record<string, string>;
  defaultTheme: string;
  /** 文言を翻訳する対象のロケール。辞書がまだないものも書ける。 */
  locales?: readonly string[];
  themes: Record<
    string,
    {
      name: string;
      source: string;
      logo?: string;
      image?: string;
      icons?: Record<string, string>;
    }
  >;
  files: readonly Layer[];
  themeFiles: Record<string, readonly Layer[]>;
  assets: Record<string, string>;
};
export type Sources = {
  brands: Record<string, BrandSource>;
  defaultBrand: string;
  conditions: Conditions;
  /** 画面全体の属性（部位.属性）→ 共通の役割の参照。 */
  styles: Readonly<Record<string, string>>;
};
const read = json;
const list = (dir: string, end: string) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(end))
        .sort()
    : [];
export function sourcesOf(chain: readonly UI[]): Sources {
  const brands: Record<string, BrandSource> = {};
  const styles: Record<string, string> = {};
  let conditions: Partial<Conditions> = {},
    defaultBrand = "";
  for (const ui of chain) {
    const layer = (path: string): Layer => ({
      name: `${ui.namespace}/${path}`,
      namespace: ui.namespace,
    });
    defaultBrand = ui.definition.defaultBrand ?? defaultBrand;
    conditions = { ...conditions, ...ui.definition.conditions };
    for (const t of ui.definition.styles?.tokens ?? [])
      styles[`${t.part}.${t.property}`] = t.source as string;
    for (const id of existsSync(join(ui.dir, "Brands"))
      ? readdirSync(join(ui.dir, "Brands")).sort()
      : []) {
      const base = `Brands/${id}`,
        old = brands[id],
        file = join(ui.dir, base, "brand.json"),
        // 継承したブランドへ、訳や値だけを加えるときは、宣言を繰り返さない。
        own = (
          old && !existsSync(file) ? {} : read(file)
        ) as Partial<BrandSource>;
      // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
      const next = (brands[id] = {
        ...(old ?? {
          icons: {},
          themes: {},
          files: [],
          themeFiles: {},
          assets: {},
        }),
        ...own,
        icons: { ...old?.icons, ...own.icons },
        themes: { ...old?.themes },
        files: [
          ...(old?.files ?? []),
          ...list(join(ui.dir, base), ".tokens.json").map((f) =>
            layer(`${base}/${f}`),
          ),
        ],
        themeFiles: { ...old?.themeFiles },
        assets: { ...old?.assets },
      } as BrandSource);
      for (const [theme, t] of Object.entries(own.themes ?? {}))
        next.themes[theme] = { ...old?.themes[theme], ...t, source: theme };
      for (const f of list(join(ui.dir, base, "Themes"), ".tokens.json")) {
        const theme = f.slice(0, -".tokens.json".length);
        if (!next.themes[theme])
          throw Error(`テーマの登録がない ${ui.namespace}/${base}/Themes/${f}`);
        next.themeFiles[theme] = [
          ...(next.themeFiles[theme] ?? []),
          layer(`${base}/Themes/${f}`),
        ];
      }
      // 素材の割り当て（ファイル名）を、その割り当てを書いた UI の実体へ結ぶ。
      for (const file of [
        own.logo,
        own.image,
        ...Object.values(own.themes ?? {}).flatMap((t) => [t.logo, t.image]),
      ])
        if (file) next.assets[file] = `${ui.namespace}/Logos/${file}`;
    }
  }
  for (const [id, b] of Object.entries(brands))
    if (!Object.hasOwn(b.themes, b.defaultTheme))
      throw Error(
        "既定のテーマがない " +
          chain.map((u) => u.id).join(" → ") +
          " Brands/" +
          id +
          "/brand.json → " +
          b.defaultTheme,
      );
  if (!conditions.narrow || !conditions.coarse)
    throw Error(
      `条件の定義がない ${chain.map((u) => u.id).join(" → ")}（definition.ts conditions）`,
    );
  if (!brands[defaultBrand])
    throw Error(
      "既定のブランドがない " +
        chain.map((u) => u.id).join(" → ") +
        " " +
        defaultBrand,
    );
  return {
    brands,
    defaultBrand,
    conditions: conditions as Conditions,
    styles,
  };
}
/** 継承元から順に、図柄の一覧を合わせる。 */
export const symbolsOf = (
  chain: readonly UI[],
): Readonly<Record<string, Glyph>> =>
  Object.assign(
    {},
    ...chain.map((ui) => {
      const file = join(ui.dir, "Assets/Icons/symbols.json");
      return existsSync(file)
        ? readIcons(read(file), `${ui.id}/Assets/Icons/symbols.json`)
        : {};
    }),
  );
/** 継承元から順に、共通の Token の定義を読んで合わせる。 */
export const baseOf = (chain: readonly UI[]) =>
  readBase(
    chain.flatMap((ui) =>
      list(join(ui.dir, "Tokens"), ".tokens.json").map((f) => {
        const file = join(ui.dir, "Tokens", f);
        return {
          from: `${ui.id} ${ui.namespace}`,
          file: `${ui.id}/Tokens/${f}`,
          data: parse(readFileSync(file, "utf8"), file) as Record<
            string,
            unknown
          >,
        };
      }),
    ),
  );
