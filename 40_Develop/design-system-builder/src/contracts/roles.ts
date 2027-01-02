/**
 * 共通の役割（Semantic.Base）の読み方。
 *
 * @responsibility 役割の一覧と値そのものは、UI の Tokens/*.tokens.json が持つ。ここは、値・用途・条件・分類・評価の組を一つの形へ読み、書ける範囲を確かめる。
 * @trace ARCH-000003
 */

import { isRecord, must } from "./must.ts";
import { warn } from "./notice.ts";
import { measures, type RolePair } from "./policy.ts";
import { roleType } from "./style-properties.ts";
import { type TokenType, tokenTypes } from "./token-types.ts";

/** 条件（幅・入力方式）。 */
type Choice = "narrow" | "coarse";
/** 一つの役割。value は標準の値・参照・式で、null はブランドかテーマが必ず決める。use は用途、change は一緒に変える理由。 */
export type Role = {
  type: TokenType;
  value: unknown;
  use: string;
  change: string;
  group?: string;
  conditions?: Partial<Record<Choice, unknown>>;
  /** 付随・装飾にだけ使う色か。読み取りや操作に必要な所には使わないため、文字と図柄の基準で合否を付けない。 */
  incidental?: true;
};
export type Roles = Readonly<Record<string, Role>>;
export const prefix = "Semantic.Base.";
/** 役割の分類。faces は、共通の役割の色を上に置く部品の面も並べる分類。 */
export type Group = { name: string; faces?: true };
/** 役割と一緒に、共通の Token の定義が決めること。 */
export type Base = {
  /** 画面の下地。透ける色を評価するときに最背面へ置く。 */
  canvas: string;
  /** 画面の下地に描く塗り。層を持つテーマでは、下地の色が場所で変わる。 */
  backdrop?: string;
  /** 間隔の段階を持つ群。 */
  spacing?: string;
  groups: readonly Group[];
  contrasts: readonly RolePair[];
};
type Json = Record<string, unknown>;
/** 継承元から順に、共通の Token の定義を合わせる。製品は役割・分類・評価の組を足せる。継承元の役割は値と、継承元が条件を書いた値だけを変えられ、意味と土台は変えられない。 */
export function readBase(
  list: readonly { from: string; file: string; data: Json }[],
): { roles: Record<string, Role>; base: Base } {
  const roles: Record<string, Role> = {},
    owners: Record<string, string> = {},
    first = list[0]?.from ?? "",
    groups = new Map<string, Group>(),
    contrasts: { from: string; pair: RolePair }[] = [],
    base: {
      canvas?: string;
      backdrop?: string;
      spacing?: string;
    } = {};
  const seen = new Set<string>();
  for (const { from, file, data } of list) {
    const wrong = (at: string, why: string): never => {
      throw Error(`共通の Token の定義が不正 ${file} ${at}：${why}`);
    };
    const extra = (node: Json, at: string, allowed: readonly string[]) => {
      const ext = node.$extensions;
      if (ext === undefined) return {};
      if (!isRecord(ext) || !isRecord(ext.design))
        return wrong(at, "$extensions.design がない");
      const unknown = Object.keys(ext.design).filter(
        (k) => !allowed.includes(k),
      );
      if (unknown.length) wrong(at, `定義にない項目 ${unknown.join("・")}`);
      return ext.design;
    };
    const mark = (name: "canvas" | "backdrop" | "spacing", at: string) => {
      if (from !== first)
        wrong(at, `共通の土台は継承元の UI だけが決める ${name}`);
      if (base[name] !== undefined)
        wrong(at, `土台の重複 ${name} → ${base[name]}・${at}`);
      base[name] = at;
    };
    const conditionsOf = (value: unknown, at: string) => {
      if (value === undefined) return;
      if (
        !isRecord(value) ||
        !Object.keys(value).length ||
        Object.keys(value).some((k) => k !== "narrow" && k !== "coarse")
      )
        return wrong(at, "conditions は narrow・coarse だけ");
      return value as Partial<Record<Choice, unknown>>;
    };
    const walk = (node: Json, path: readonly string[], group?: string) => {
      const at = path.join(".");
      if ("$type" in node || "$value" in node) {
        const design = extra(node, at, [
            "change",
            "conditions",
            "required",
            "group",
            "canvas",
            "backdrop",
            "incidental",
          ]),
          odd = Object.keys(node).filter(
            (k) =>
              !["$type", "$value", "$description", "$extensions"].includes(k),
          );
        if (odd.length) wrong(at, `値と同じ階層には書けない ${odd.join("・")}`);
        const id = `${from} ${at}`;
        if (seen.has(id)) wrong(at, "同じ UI の中での重複");
        seen.add(id);
        const conditions = conditionsOf(design.conditions, at),
          old = roles[at];
        if (old) {
          // 製品は、継承元の値と、継承元が許した条件の値だけを置き換える。
          const meaning = [
            ...(node.$description === undefined ? [] : ["$description"]),
            ...Object.keys(design).filter((k) => k !== "conditions"),
          ];
          if (meaning.length)
            wrong(
              at,
              `継承元（${owners[at]}）の役割の意味は変えられない ${meaning.join("・")}`,
            );
          if (node.$type !== old.type)
            wrong(at, `継承元と型が違う（${old.type}）`);
          for (const k of Object.keys(conditions ?? {}))
            if (!old.conditions || !Object.hasOwn(old.conditions, k))
              wrong(
                at,
                `この条件では変えられない ${k}（許すのは定義元 ${owners[at]}）`,
              );
          roles[at] = {
            ...old,
            ...("$value" in node ? { value: node.$value } : {}),
            ...(conditions
              ? { conditions: { ...old.conditions, ...conditions } }
              : {}),
          };
          return;
        }
        if (path.length < 3 || path.some((p) => !/^[A-Z]\w*$/.test(p)))
          wrong(at, "役割の名前は「分類.対象.属性」");
        const type = node.$type,
          expected = roleType(must(path.at(-1)));
        if (type !== expected) wrong(at, `型が属性に合わない（${expected}）`);
        const use = node.$description,
          { change, required } = design;
        if (typeof use !== "string" || !use)
          wrong(at, "用途（$description）がない");
        if (change !== undefined && typeof change !== "string")
          wrong(at, "change は文字で書く");
        if (!change)
          warn("reason", from, file, at, "一緒に変える理由（change）");
        if (
          required !== undefined &&
          required !== "theme" &&
          required !== "brand"
        )
          wrong(at, "required は theme か brand");
        if ("$value" in node === !!required)
          wrong(at, "$value と required は、どちらか一つだけを書く");
        if (
          design.incidental !== undefined &&
          (design.incidental !== true || type !== "color")
        )
          wrong(at, "incidental は色の役割に true で書く");
        const own = design.group ?? group;
        roles[at] = {
          type: expected,
          value: required ? null : node.$value,
          use: use as string,
          change: (change ?? "") as string,
          ...(typeof own === "string" ? { group: own } : {}),
          ...(conditions ? { conditions } : {}),
          ...(design.incidental ? { incidental: true as const } : {}),
        };
        owners[at] = from;
        for (const [name, of] of [
          ["canvas", "color"],
          ["backdrop", "fill"],
        ] as const) {
          if (design[name] === undefined) continue;
          if (design[name] !== true || type !== of)
            wrong(at, `${name} は${tokenTypes[of].label}の役割に true で書く`);
          mark(name, at);
        }
        return;
      }
      const design = extra(node, at, ["group", "steps"]);
      if (design.steps !== undefined) {
        if (design.steps !== true || path.length !== 1)
          wrong(at, "steps は最上位の群に true で書く");
        mark("spacing", at);
      }
      const next = typeof design.group === "string" ? design.group : group;
      for (const [k, v] of Object.entries(node)) {
        if (k === "$extensions" || k === "$description") continue;
        if (k.startsWith("$") || !isRecord(v))
          wrong([...path, k].join("."), "対応外の定義");
        walk(v as Json, [...path, k], next);
      }
    };
    const top = extra(data, "", ["groups", "contrasts"]),
      semantic = data.Semantic;
    if (
      Object.keys(data).some((k) => k !== "Semantic" && k !== "$extensions") ||
      !isRecord(semantic) ||
      Object.keys(semantic).some((k) => k !== "Base") ||
      !isRecord(semantic.Base)
    )
      wrong("", "最上位は Semantic.Base だけ");
    for (const g of (top.groups ?? []) as Group[]) {
      if (!g?.name || Object.keys(g).some((k) => k !== "name" && k !== "faces"))
        wrong("groups", JSON.stringify(g));
      groups.set(g.name, { ...groups.get(g.name), ...g });
    }
    for (const pair of (top.contrasts ?? []) as RolePair[])
      contrasts.push({ from: file, pair });
    walk((semantic as { Base: Json }).Base, []);
  }
  if (!base.canvas)
    throw Error(
      `画面の下地がない ${first || "（継承元の UI に Tokens/*.tokens.json がない）"}（色の役割の一つに canvas を書く）`,
    );
  for (const [name, r] of Object.entries(roles))
    if (r.group !== undefined && !groups.has(r.group))
      throw Error(`役割の分類がない ${owners[name]} ${name} → ${r.group}`);
  for (const { from, pair: c } of contrasts) {
    if (!c?.name || !c.front?.length || !c.back?.length)
      throw Error(`評価の組が不正 ${from} ${c?.name}`);
    if (!measures.includes(c.kind))
      throw Error(`評価の種別が不正 ${from} ${c.name} → ${c.kind}`);
    for (const v of [...c.front, ...c.back])
      if (roles[v]?.type !== "color")
        throw Error(
          `評価の組の参照先の色がない ${from} contrasts「${c.name}」 → ${v}`,
        );
  }
  if (base.spacing && !Object.keys(stepsOf(base.spacing, roles)).length)
    throw Error(`間隔の段階がない ${first} ${base.spacing}`);
  return {
    roles,
    base: {
      ...(base as { canvas: string }),
      groups: [...groups.values()],
      contrasts: contrasts.map((c) => c.pair),
    },
  };
}
/** 間隔の段階 → 値を持つ共通の役割の ID。 */
export function stepsOf(
  group: string | undefined,
  roles: Roles,
): Record<string, string> {
  if (group === undefined) return {};
  return Object.fromEntries(
    Object.keys(roles).flatMap((r) => {
      const step =
        r.startsWith(`${group}.`) && r.endsWith(".Size")
          ? r.slice(group.length + 1, -5)
          : "";
      return /^[A-Z]\w*$/.test(step) ? [[step, prefix + r]] : [];
    }),
  );
}
/** 役割の分類の名前。 */
export const groupOfRole = (roles: Roles, role: string) =>
  roles[role]?.group ?? "未分類";
