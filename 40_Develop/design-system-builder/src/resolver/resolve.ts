/**
 * 値の解決。
 *
 * @responsibility 共通の役割・部品の値を、ブランド・テーマ・幅・入力方式の条件ごとに型付きの値まで解く。出力先（CSS など）を知らない。
 * @trace ARCH-000003
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve as path } from "node:path";
import { type IconOverrides, validateIcons } from "@product/icons";
import { materials } from "@product/materials";
import { prefix, roles as standard } from "@product/roles";
import { folders, sources } from "@product/sources";
import {
  type Choice,
  choices,
  type Held,
  idOf,
  locate,
  project,
  type Structure,
  target,
} from "../contracts/attributes.ts";
import {
  aliasOf,
  type Formula,
  isColor,
  isFormula,
} from "../contracts/color.ts";
import type { Environment } from "../contracts/environment.ts";
import { parse } from "../contracts/json.ts";
import { type MaterialValue, roleAt, unfit } from "../contracts/materials.ts";
import { must } from "../contracts/must.ts";
import { warn } from "../contracts/notice.ts";
import type { Roles } from "../contracts/roles.ts";
import { motionPart } from "../contracts/root.ts";
import {
  choicesOf,
  literal,
  declared as open,
  outside,
  type Property,
  supplied,
} from "../contracts/style-properties.ts";
import {
  convert,
  type Declared,
  type Dict,
  flatColor,
  readAuthored,
  redirect,
  references,
  type Size,
  solve,
  type Token,
  type TokenType,
  wrong as unlike,
} from "../contracts/token-types.ts";
import { customs, logical } from "../registry/logical.ts";
import type { Layer as SourceLayer } from "../registry/sources.ts";
export type Open = Record<string, Declared>;
/** 色の参照先になれるブランドの値。テーマが識別色と意図して連動するときだけ参照する。 */
const mark = "brand.mark";
/** 条件が切り替わる所。狭い幅は表示領域の幅（置いた場所の幅ではない）、coarse は指などの粗い入力。両方のときは narrowCoarse を使う。 */
export const thresholds = sources.conditions;
/** 定義に書いた指定を、解く前の値にする。 */
const declare = ({ property, type }: Held, source: string): Declared => ({
  $type: type,
  $value: open(property, source) as Declared["$value"],
});
/** 選んだ式だけを解決した色へ変え、参照はそのまま残す。 */
export const settled = (
  t: Declared,
  get: (id: string) => Token,
  chosen: (f: Formula) => boolean,
): unknown =>
  convert(
    t.$type,
    t.$value,
    (r) => `{${r.id}}`,
    (_, v) =>
      isFormula(v) && chosen(v)
        ? solve("color", v, ({ id }) => get(id).$value)
        : v,
  );
/** 共通の役割と部品の値を一つの対応表にし、ブランド・テーマの差を重ね終わってから、参照と式をまとめて解く。 */
function semanticBase(
  entries: readonly Held[],
  roles: Roles,
  id: Token,
  local: Open,
) {
  const links: Record<string, string[]> = {},
    formulas: Record<string, Formula> = {},
    declared: Open = {};
  function assign(key: string, t: Declared) {
    const v = t.$value;
    declared[key] = t;
    links[key] = references(t.$type, v).map((r) => r.id);
    // 単色の塗りの式も、その塗りの色を決める式として持つ。
    const color = flatColor(v);
    if (isFormula(color)) formulas[key] = color;
    else delete formulas[key];
  }
  const missing: string[] = [];
  const need = (key: string) => {
    const t = local[key];
    if (t) assign(key, t);
    else missing.push(key);
  };
  for (const [name, r] of Object.entries(roles))
    if (r.value === null) need(prefix + name);
    else assign(prefix + name, { $type: r.type, $value: r.value } as Declared);
  for (const e of entries)
    if (e.alias) assign(e.key, { $type: e.type, $value: `{${e.alias}}` });
    else if (e.recipe === supplied) need(e.key);
    else assign(e.key, declare(e, e.recipe));
  if (missing.length)
    throw Error(
      `必須の値がない ${missing.join("、")}（ブランドかテーマのファイルで指定する）`,
    );
  // ブランド・テーマの差。指定した ID だけを、その値・参照・式へ置き換える。
  for (const [key, t] of Object.entries(local)) {
    if (!declared[key]) throw Error(`論理 ID がない ${key}`);
    if (declared[key].$type !== t.$type) throw Error(`型不一致 ${key}`);
    assign(key, t);
  }
  const all = resolveTokens({ [mark]: id, ...declared });
  const tokens: Dict = {},
    usage: Dict = {},
    declarations: Dict = {};
  for (const k of Object.keys(declared)) {
    (k.startsWith(prefix) ? tokens : usage)[k] = must(all[k]);
    // 参照は保ち、式は解決した色で持つ。参照と式は links・formulas が持つ。
    const t = must(declared[k]);
    declarations[k] = {
      $type: t.$type,
      $value: settled(
        t,
        (id) => must(all[id]),
        () => true,
      ),
    } as Token;
  }
  return { tokens, usage, declarations, links, formulas, open: declared };
}
/** 条件ごとに置き換える値（論理 ID → 値・参照・式）。条件を持てるのは、定義元が条件の値を書いた ID だけ。 */
function conditionsOf(
  entries: readonly Held[],
  roles: Roles,
): Record<Choice, Open> {
  return Object.fromEntries(
    choices.map((choice) => [
      choice,
      Object.fromEntries([
        ...Object.entries(roles).flatMap(([name, r]) =>
          r.conditions?.[choice] === undefined
            ? []
            : [
                [
                  prefix + name,
                  { $type: r.type, $value: r.conditions[choice] } as Declared,
                ] as const,
              ],
        ),
        ...entries.flatMap((e) => {
          const source = e.when?.[choice];
          return source === undefined
            ? []
            : [[e.key, declare(e, source)] as const];
        }),
      ]),
    ]),
  ) as Record<Choice, Open>;
}
/** 共通の役割に書いた値を、参照・式・型付きの値へ読む。参照先は、同じ型の共通の役割だけ。 */
function readRoles(roles: Roles): Roles {
  const value = (name: string, v: unknown): unknown => {
    const type = must(roles[name]).type,
      where = prefix + name,
      made = readAuthored(type, v, where);
    for (const { id, type: wanted } of references(type, made)) {
      const other = id.startsWith(prefix)
        ? roles[id.slice(prefix.length)]
        : undefined;
      if (other?.type !== wanted)
        throw Error(`共通の役割の参照先・型が違う ${where} → ${id}`);
    }
    const why = aliasOf(made)
      ? undefined
      : outside(must(name.split(".").at(-1)), type, made);
    if (why) throw Error(`${why} ${where}`);
    return made;
  };
  return Object.fromEntries(
    Object.entries(roles).map(([name, r]) => {
      return [
        name,
        {
          ...r,
          value: r.value === null ? null : value(name, r.value),
          ...(r.conditions
            ? {
                conditions: Object.fromEntries(
                  Object.entries(r.conditions).map(([k, v]) => [
                    k,
                    value(name, v),
                  ]),
                ),
              }
            : {}),
        },
      ];
    }),
  );
}
/** 解いた値の範囲。 */
function ranged(entries: readonly Held[], usage: Dict) {
  for (const { key, property, type } of entries) {
    const why = outside(property, type, must(usage[key]).$value);
    if (why) throw Error(`${why} ${key}`);
  }
}
/** 質感を使うテーマと条件で、描けないときの面が、背景を透かさない一色に決まるか。使わないテーマの塗りは、質感の都合で縛らない。 */
function grounded(tokens: Dict, where: string) {
  const used = new Set(
    Object.values(tokens).map(({ $type, $value }) =>
      $type === "material" ? ($value as MaterialValue).kind : undefined,
    ),
  );
  for (const [kind, { owner, fallback }] of Object.entries(materials)) {
    if (!used.has(kind)) continue;
    for (const { part, source } of fallback.tokens) {
      const name = must(roleAt(source)),
        color = flatColor(tokens[prefix + name]?.$value);
      if (!isColor(color))
        throw Error(
          `質感の基本面の${part === "Border" ? "線" : "塗り"}が、一色に決まらない ${owner} ${kind} → ${name} ${where}`,
        );
      if (part === "Background" && color.alpha !== 1)
        throw Error(
          `質感の基本面の塗りが透ける ${owner} ${kind} → ${name} ${where}`,
        );
    }
  }
}
/** 質感の値が、登録した名前と入力に合うか。参照は、参照先で確かめる。 */
function fitted(set: Open | Dict, where: string) {
  for (const [key, { $type, $value }] of Object.entries(set)) {
    if ($type !== "material" || aliasOf($value)) continue;
    const why = unfit($value as MaterialValue, materials);
    if (why) throw Error(`${why} ${where} ${key}`);
  }
}
type Theme = {
  name: string;
  logo?: string;
  image?: string;
  icons?: IconOverrides;
};
type Brand = {
  assets: Record<string, string>;
  files: readonly SourceLayer[];
  themeFiles: Record<string, readonly SourceLayer[]>;
  defaultTheme: string;
  themes: Record<string, Theme>;
  name: string;
  logo: string;
  image: string;
  icons: IconOverrides;
};
/** 名前（名前空間/UI の中のパス）から、所有する UI のファイルを読む。 */
const fileOf = (name: string) =>
  path(
    folders[name.slice(0, name.indexOf("/"))] ?? "",
    name.slice(name.indexOf("/") + 1),
  );
/** 素材の参照（名前空間/種別/ファイル）から、所有する UI のファイルを読む。 */
const assetFile = (ref: string) => fileOf(ref.replace("/", "/Assets/"));
// biome-ignore lint/suspicious/noExplicitAny: 外部の JSON の形は、読んだ後の検査で確かめる
const read = (file: string): any =>
  parse(readFileSync(fileOf(file), "utf8"), file);
function flatten(input: Record<string, unknown>, path = "", type = ""): Dict {
  const result: Dict = {};
  for (const [key, node] of Object.entries(input)) {
    if (key === "$type") continue;
    if (!/^[\w-]+$/.test(key) || !node || typeof node !== "object")
      throw Error(`対応外の定義 ${key}`);
    const name = path + key,
      t = node as Token;
    if ("$value" in node) {
      const extra = Object.keys(node).find(
        (k) => !["$type", "$value", "$description", "$extensions"].includes(k),
      );
      if (extra)
        throw Error(`対応外の定義 ${name}.${extra}：値と同じ階層には書けない`);
    }
    if ("$value" in node)
      result[name] = {
        $type: t.$type || (type as TokenType),
        $value: t.$value,
      };
    else
      Object.assign(
        result,
        flatten(node as Record<string, unknown>, `${name}.`, t.$type || type),
      );
  }
  return result;
}
export function resolveTokens(input: Open): Dict {
  const resolved: Dict = {},
    stack = new Set<string>();
  function get(key: string): Token {
    if (resolved[key]) return resolved[key];
    const t = input[key];
    if (!t || stack.has(key))
      throw Error(
        (t ? "参照の循環 " : "参照不足 ") + [...stack, key].join(" → "),
      );
    stack.add(key);
    // 参照と内側の値を解いてから、型の検査を通す。
    const solved = () => {
        try {
          return solve(t.$type, t.$value, ({ id, type, at }) => {
            const to = get(id);
            if (to.$type !== type)
              throw Error(
                `参照型不整合 ${key}（${type}）${at && ` の${at}`} → ${id}（${to.$type}）`,
              );
            return to.$value;
          });
        } catch (e) {
          // 式の計算は、どの値の式かを知らない。
          if (e instanceof Error && e.message.startsWith("against の on"))
            throw Error(`色の指定が不正 ${key}：${e.message}`);
          throw e;
        }
      },
      token = { $type: t.$type, $value: solved() } as Token,
      why = unlike(token.$type, token.$value);
    if (why) throw Error(`${why} ${key}`);
    stack.delete(key);
    // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
    return (resolved[key] = token);
  }
  for (const k of Object.keys(input)) get(k);
  return resolved;
}
/** テーマの差で組み合わせが崩れていないか。Fixed は寸法と組で、解けなければ止める。今の方式では効かない寸法・スクロールバーの見せ方は、方式を変えたときに効く値なので、保ったまま知らせる（appearance と同じ規則を、実効値で確かめる）。 */
function combined(
  usage: Dict,
  own: readonly string[],
  near: (id: string) => string,
  where: string,
) {
  for (const key of own) {
    const { node, slot } = must(locate(logical, key)),
      cut = slot.path.lastIndexOf("."),
      part = slot.path.slice(0, cut);
    const at = (property: Property) => {
      const path = `${part}.${property}`;
      return node.slots.has(path)
        ? usage[near(idOf(node, path))]?.$value
        : undefined;
    };
    const wrong = (reason: string) => {
        throw Error(`テーマの差が不正 ${where} ${key}：${reason}`);
      },
      idle = (reason: string) =>
        warn(
          "idle",
          `${node.owner}.${node.variant}`,
          "テーマの差",
          slot.path,
          reason,
          where,
        );
    for (const side of ["Width", "Height"] as const) {
      if (slot.property !== side && slot.property !== `${side}Mode`) continue;
      const size = at(side) as Size | undefined;
      if (
        slot.property === `${side}Mode` &&
        at(`${side}Mode` as Property) === "Fixed" &&
        size?.unit === "%" &&
        size.value === 100
      )
        wrong(`Fixed には ${side} の寸法が要る`);
      if (
        slot.property === side &&
        at(`${side}Mode` as Property) !== undefined &&
        at(`${side}Mode` as Property) !== "Fixed"
      )
        idle(`${side}Mode が Fixed のときだけ効く`);
    }
    if (
      slot.property === "Scrollbar" &&
      at("Scroll") === "None" &&
      !["Auto", undefined].includes(at("Scrollbar") as string | undefined)
    )
      idle("Scroll が None では効かない");
  }
}
/** テーマが軸（または追従先の状態）だけに書いた差へ、同じ場所の辺・行・列・状態を追従させる。返すのは、足す参照だけ。
 *  その場所に値を決めた辺と、その場所か受け継ぎ元で差を書いた辺は、軸より優先するので足さない。 */
function followers(found: Open): Open {
  const added: Open = {},
    known = new Map<string, boolean>();
  const cellOf = (id: string) => {
    const at = locate(logical, id);
    return at && { ...at, cell: must(at.slot.cells[at.state]) };
  };
  const moved = (id: string): boolean => {
    if (Object.hasOwn(found, id)) return true;
    const seen = known.get(id);
    if (seen !== undefined) return seen;
    known.set(id, false);
    const { node, slot, state, cell } = must(cellOf(id)),
      to = cell.follow && target(node.slots, slot.path, state, cell.follow),
      axis = to && idOf(node, to[0], to[1]);
    if (!axis || !moved(axis)) return false;
    // 受け継ぎ元の同じ辺に差があれば、その値を受け継ぐ。
    for (
      let up = cellOf(cell.alias);
      up && up.slot.property === slot.property && up.state === state;
      up = cellOf(up.cell.alias)
    )
      if (Object.hasOwn(found, idOf(up.node, up.slot.path, up.state)))
        return false;
    if (cell.alias !== axis)
      added[id] = { $type: slot.type, $value: `{${axis}}` };
    known.set(id, true);
    return true;
  };
  if (Object.keys(found).length)
    for (const node of logical.nodes.values())
      for (const slot of node.slots.values())
        for (const [state, cell] of Object.entries(slot.cells))
          if (cell.follow) moved(idOf(node, slot.path, state));
  return added;
}
/** ブランド・テーマのファイルが持つ差（Semantic の ID → 値・参照・色の式）。共通の役割と、部品の公開デザイン属性を受ける。書き方・型・向きを、値を解く前に確かめる。 */
function differences(source: Dict, where: string, roles: Roles): Open {
  return Object.fromEntries(
    Object.entries(source).map(([key, t]): [string, Declared] => {
      const wrong = (reason: string): never => {
        throw Error(`テーマの差が不正 ${where} ${key}：${reason}`);
      };
      const at = locate(logical, key),
        role =
          key.startsWith(prefix) &&
          Object.hasOwn(roles, key.slice(prefix.length))
            ? key.slice(prefix.length)
            : "";
      if (!at && !role) return wrong("定義にない ID・状態");
      const type = at ? at.slot.type : must(roles[role]).type,
        property = at?.slot.property;
      if (t.$type !== type) return wrong(`型が違う（${type}）`);
      /** 参照先の有無・型・向き。値の中の参照は、その場所が求める型で確かめる。 */
      const check = (to: string, type: TokenType) => {
        if (to === mark && type === "color") return;
        const other = locate(logical, to);
        if (to === key) return wrong("自分自身の参照");
        if (!other) {
          const name = to.startsWith(prefix) ? to.slice(prefix.length) : "";
          if (!Object.hasOwn(roles, name)) return wrong(`参照先がない ${to}`);
          if (must(roles[name]).type !== type)
            return wrong(`参照先の型・属性が違う ${to}`);
          return;
        }
        if (role) return wrong(`共通の役割から部品への参照 ${to}`);
        if (
          other.slot.type !== type ||
          (type === "keyword" && other.slot.property !== property)
        )
          return wrong(`参照先の型・属性が違う ${to}`);
        if (!customs.has(must(at).node.owner) && customs.has(other.node.owner))
          return wrong(`標準から Custom への参照 ${to}`);
      };
      const v = readAuthored(type, t.$value, `${where} ${key}`),
        made = { $type: type, $value: v } as Declared;
      for (const r of references(type, v)) check(r.id, r.type);
      if (aliasOf(v)) return [key, made];
      if (type === "keyword" && !choicesOf(must(property)).includes(String(v)))
        return wrong(`列挙値にない ${v}`);
      if (type === "dimension") {
        const size = v as Size;
        if (size.unit !== "px") {
          if (!property) return wrong("共通の役割の寸法は px だけ");
          literal(
            property,
            size.unit === "none"
              ? "Value.None"
              : `Value.${size.value}${size.unit}`,
          );
        }
      }
      const why = outside(property ?? must(role.split(".").at(-1)), type, v);
      if (why) return wrong(why);
      return [key, made];
    }),
  );
}
/** すべての条件で解決した値。 */
export function resolve(load = read, from = sources, base: Roles = standard) {
  const roles = readRoles(base),
    assets = from.brands as Record<
      string,
      Brand & (typeof from.brands)[string]
    >,
    brands = Object.keys(assets),
    defaultBrand = from.defaultBrand,
    defaultMode = must(assets[defaultBrand]).defaultTheme;
  const resources: Record<
    string,
    Brand & { family: string[]; reason: string }
  > = {};
  const semantic: Record<
    string,
    Record<string, ReturnType<typeof semanticBase>>
  > = {};
  const files = new Map<string, Dict>();
  /** local はブランド・テーマが書いた値の全部。changed はそのうち、標準の指定がある共通の役割と、部品の ID の値（部品の ID では、テーマの値が条件に優先する）。written は、標準の指定を置き換えるためにファイルに直接書いた ID（追従で足した参照と、テーマが必ず決める ID を除く）。 */
  const written: Record<string, Record<string, readonly string[]>> = {},
    local: Record<string, Record<string, Open>> = {},
    changed: Record<string, Record<string, Open>> = {},
    touched = new Set<string>();
  /** 重ねる順：ブランド → テーマ。それぞれの中では、継承元の UI が先、製品の UI が後。後の値が優先する。 */
  function collect(brand: string, theme: string) {
    const own: Dict = {},
      asset = must(assets[brand]);
    if (!Object.hasOwn(asset.themes, theme))
      throw Error(`テーマ未提供 ${brand}/${theme}`);
    let id: Token | undefined;
    for (const [name, refs] of [
      ["ブランド", asset.files],
      ["テーマ", asset.themeFiles[theme] ?? []],
    ] as const) {
      const seen = new Set<string>();
      for (const { name: file, namespace } of refs) {
        if (!files.has(file)) files.set(file, flatten(load(file)));
        for (const [key, t] of Object.entries(must(files.get(file)))) {
          // 同じ UI の中で、同じ値を二度決めない。製品が継承元の値を変えるのは差として受ける。
          if (seen.has(`${namespace} ${key}`))
            throw Error(`同一条件での重複 ${file} ${key}`);
          seen.add(`${namespace} ${key}`);
          if (key.startsWith("Semantic.")) own[key] = t;
          else if (key === mark && name === "ブランド") {
            if (!isColor(readAuthored("color", t.$value, `${file} ${key}`)))
              throw Error(`識別色は型付きの色で指定する ${key}`);
            id = t;
          } else
            throw Error(
              `ここでは変えられない値 ${file} ${key}（${name}が書けるのは Semantic の ID${name === "ブランド" ? "と識別色" : ""}だけ）`,
            );
        }
      }
    }
    if (!id) throw Error(`識別色がない ${brand} ${mark}`);
    return { own, id };
  }
  const marks: Dict = {};
  // 差のある論理 ID は、どのテーマでも自身の Token を持つ（差のないテーマでは参照を保つ）。
  for (const brand of brands)
    for (const theme of Object.keys(assets[brand]?.themes ?? {})) {
      const own = differences(
          collect(brand, theme).own,
          `${brand}/${theme}`,
          roles,
        ),
        found = { ...own, ...followers(own) };
      /** 標準の値がある ID。テーマが必ず決める ID は、書いてあっても標準との差ではない。 */
      const optional = (key: string) => {
        const at = locate(logical, key);
        return at
          ? must(at.slot.cells[at.state]).source !== supplied
          : roles[key.slice(prefix.length)]?.value !== null;
      };
      // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
      (local[brand] ??= {})[theme] = found;
      // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
      (changed[brand] ??= {})[theme] = Object.fromEntries(
        Object.entries(found).filter(
          ([key]) => !key.startsWith(prefix) || optional(key),
        ),
      );
      // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
      (written[brand] ??= {})[theme] = Object.keys(own).filter(optional);
      for (const key of Object.keys(found))
        if (!key.startsWith(prefix)) touched.add(key);
    }
  const { entries, near } = project(logical, touched);
  const linked = (found: Open): Open =>
    Object.fromEntries(
      Object.entries(found).map(([key, t]) => [
        key,
        {
          ...t,
          $value: redirect(t.$type, t.$value, near) as Declared["$value"],
        },
      ]),
    );
  for (const brand of brands) {
    if (!/^[a-z][a-z0-9-]*$/.test(brand))
      throw Error(`ブランドID不正 ${brand}`);
    const asset = assets[brand];
    if (!asset) throw Error(`登録なし ${brand}`);
    semantic[brand] = {};
    if (!Object.hasOwn(asset.themes, asset.defaultTheme))
      throw Error(`既定テーマ未提供 ${brand} → ${asset.defaultTheme}`);
    validateIcons(asset.icons);
    for (const [id, option] of Object.entries(asset.themes)) {
      if (!/^[a-z][a-z0-9-]*$/.test(id) || !option.name)
        throw Error(`テーマ登録不正 ${id}`);
      if (option.icons) validateIcons(option.icons);
      for (const image of [option.image, option.logo])
        if (
          image &&
          (!/^[-\w]+\.(svg|png|jpg)$/.test(image) ||
            !existsSync(assetFile(asset.assets[image] ?? "")))
        )
          throw Error(`テーマ素材不正 ${image}`);
    }
    const missing = [asset.logo, asset.image].some(
      (p) =>
        !/^[-\w]+\.(svg|png|jpg)$/.test(p) ||
        !existsSync(assetFile(asset.assets[p] ?? "")),
    );
    const { id: identity } = collect(brand, asset.defaultTheme);
    marks[brand] = identity;
    for (const theme of Object.keys(asset.themes)) {
      let baseSet: ReturnType<typeof semanticBase>;
      try {
        baseSet = semanticBase(
          entries,
          roles,
          identity,
          linked(must(must(local[brand])[theme])),
        );
      } catch (e) {
        throw Error(`${brand}/${theme} ${(e as Error).message}`, {
          cause: e,
        });
      }
      ranged(entries, baseSet.usage);
      fitted(baseSet.open, `${brand}/${theme}`);
      combined(
        baseSet.usage,
        Object.keys(must(must(local[brand])[theme])).filter(
          (key) => !key.startsWith(prefix),
        ),
        near,
        `${brand}/${theme}`,
      );
      must(semantic[brand])[theme] = baseSet;
    }
    // ブランドが決める書体。ブランドの案内に示す。
    const face = Object.keys(roles).find(
      (k) =>
        roles[k]?.type === "fontFamily" &&
        roles[k].value === null &&
        local[brand]?.[asset.defaultTheme]?.[prefix + k],
    );
    resources[brand] = {
      ...asset,
      family: face
        ? (must(
            must(semantic[brand])[asset.defaultTheme]?.tokens[prefix + face],
          ).$value as string[])
        : [],
      reason: missing ? "必須のブランド素材がありません" : "",
    };
  }
  const conditions = conditionsOf(entries, roles);
  for (const [name, set] of Object.entries(conditions)) fitted(set, name);
  const all = {
    entries,
    near,
    differences: changed,
    written,
    semantic,
    defaultMode,
    marks,
    brands: resources,
    defaultBrand,
    /** 条件ごとに置き換える値。両方の条件が一致したときは、狭い幅の値の上に粗い入力の値を重ねる。 */
    conditions,
  };
  if (Object.keys(materials).length)
    for (const [brand, { themes }] of Object.entries(assets))
      for (const theme of Object.keys(themes))
        for (const c of situations)
          grounded(
            conditioned(all, { brand, theme }, c),
            [`${brand}/${theme}`, ...Object.keys(c)].join(" "),
          );
  return all;
}
export type Resolved = ReturnType<typeof resolve>;
export type Condition = { narrow?: boolean; coarse?: boolean };
/** 条件の、起こり得る組み合わせのすべて。 */
export const situations: readonly Condition[] = [
  {},
  { narrow: true },
  { coarse: true },
  { narrow: true, coarse: true },
];
const solved = new WeakMap<object, Map<string, Record<string, Token>>>();
/** 条件が一致したときの、すべての ID の値。 */
export function conditioned(
  r: Resolved,
  { brand, theme }: Environment,
  { narrow, coarse }: Condition,
): Record<string, Token> {
  const base = must(must(r.semantic[brand])[theme]),
    changed = must(must(r.differences[brand])[theme]);
  let map = solved.get(r);
  // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
  if (!map) solved.set(r, (map = new Map()));
  const key = [brand, theme, !!narrow, !!coarse].join(" "),
    found = map.get(key);
  if (found) return found;
  const open: Open = { "brand.mark": must(r.marks[brand]) };
  // 画面へ配る値は、層を持つ塗りのほかは、参照と式に分けて持つ。
  for (const [id, t] of Object.entries(base.declarations)) {
    const f = base.formulas[id];
    open[id] = f
      ? {
          ...t,
          $value: (t.$type === "fill"
            ? [{ kind: "solid", color: f }]
            : f) as never,
        }
      : t;
  }
  Object.assign(open, base.open);
  for (const diff of [
    ...(narrow ? [r.conditions.narrow] : []),
    ...(coarse ? [r.conditions.coarse] : []),
  ])
    for (const [id, t] of Object.entries(diff))
      if (id.startsWith(prefix) || !changed[id]) open[id] = t;
  const all = resolveTokens(open);
  map.set(key, all);
  return all;
}
/** どれかのブランド・テーマで、部品.Variant（part があれば、その部位）が動かす属性を持つか。 */
export const movesIn =
  (r: Pick<Resolved, "semantic" | "near">, s: Structure = logical) =>
  (owner: string, variant: string, part?: string): boolean => {
    const path = `${part ? `${part}.` : ""}${motionPart}.Target`,
      node = s.nodes.get(`${owner}.${variant}`);
    if (!node?.slots.has(path)) return false;
    const id = r.near(idOf(node, path));
    return Object.values(r.semantic)
      .flatMap((themes) => Object.values(themes))
      .some(({ usage, tokens }) => {
        const list = (usage[id] ?? tokens[id])?.$value;
        return Array.isArray(list) && list.length > 0;
      });
  };
/** 一色で決まらない塗りの ID と、そのブランド・テーマ（brand/theme）。幅・入力方式のどれかの条件で層を持てば数える。 */
export function layeredOf(r: Resolved): ReadonlyMap<string, readonly string[]> {
  const found = new Map<string, Set<string>>(),
    plain = (t: Declared | Token) =>
      t.$type !== "fill" ||
      !!aliasOf(t.$value) ||
      flatColor(t.$value) !== undefined;
  for (const [brand, themes] of Object.entries(r.semantic))
    for (const [theme, base] of Object.entries(themes)) {
      // 層を書いた値がなければ、解いた値も一色で決まる。
      if (
        [base.open, r.conditions.narrow, r.conditions.coarse].every((o) =>
          Object.values(o).every(plain),
        )
      )
        continue;
      for (const narrow of [false, true])
        for (const coarse of [false, true])
          for (const [id, t] of Object.entries(
            conditioned(r, { brand, theme }, { narrow, coarse }),
          ))
            if (!plain(t))
              found.set(
                id,
                (found.get(id) ?? new Set()).add(`${brand}/${theme}`),
              );
    }
  return new Map([...found].map(([id, on]) => [id, [...on]]));
}
