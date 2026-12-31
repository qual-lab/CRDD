/**
 * 見本（Samples の JSON）の読取りと組み立て。
 *
 * @responsibility 見本の値と通知の型を、置くものの公開 Interface から決め、画面と同じ検査と生成で部品にする。見本から定義へ依存を作らず、利用関係と採用の記録にも数えない。部品・製品・操作の名前は持たない。
 * @trace ARCH-000003
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type Event,
  isMarker,
  type PartNode,
  type Placed,
  type Value,
} from "../contracts/composition.ts";
import { checkGuide, type GuideFile } from "../contracts/guide.ts";
import { must } from "../contracts/must.ts";
import type { Entry, Subject, Target } from "../contracts/placement.ts";
import {
  alike,
  caseOption,
  choicesOf,
  type Given,
  holds,
  inferred,
  type Json,
  misfit,
  nextOf,
  strayAny,
  type OptionFile,
  overlaps,
  type Patch,
  type Response,
  type Responses,
  type SampleFile,
  type SceneFile,
  type StatesFile,
  seenAs,
  type TargetFile,
} from "../contracts/sample.ts";
import {
  type InputSpec,
  isEventType,
  isSlot,
  type Look,
  ownedInput,
  ownedTypes,
  specOf,
  type Types,
} from "../contracts/shape.ts";
import { type Context, head, put } from "../registry/context.ts";
import type {
  Made,
  MadeAxis,
  MadeScene,
  MadeStates,
} from "../viewer/system/live.tsx";
import { sampleFile } from "./sample-folder.ts";

/** 見本を持てるもの。part は部品の技術名。 */
export type Shown = {
  id: string;
  dir: string;
  /** 置くときの名前（部品の技術名か、画面・UI の ID）。 */
  of: string;
  /** 参照してよい所有者。 */
  sees: ReadonlySet<string>;
};
const reader = () => {
  const files = new Map<string, unknown>();
  return (file: string): unknown => {
    if (!files.has(file)) {
      let v: unknown;
      try {
        v = JSON.parse(readFileSync(file, "utf8"));
      } catch (e) {
        throw Error(`見本を読めない ${file}：${(e as Error).message}`, {
          cause: e,
        });
      }
      files.set(file, v);
    }
    return files.get(file);
  };
};
export type Reading = {
  /** ID → 定義のフォルダー。 */
  dirs: ReadonlyMap<string, string>;
  read: (file: string) => unknown;
};
export const readingOf = (dirs: ReadonlyMap<string, string>): Reading => ({
  dirs,
  read: reader(),
});
/** ほかの見本のデータを指す参照（{"$":"sample","path":"所有者/sample.項目…"}）を、その内容に置き換える。 */
export function settle(
  v: unknown,
  o: { where: string; sees: ReadonlySet<string> },
  r: Reading,
  through: readonly string[] = [],
): unknown {
  if (Array.isArray(v)) return v.map((x) => settle(x, o, r, through));
  if (!v || typeof v !== "object") return v;
  const m = v as { $?: unknown; path?: unknown };
  if (m.$ !== "sample")
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [k, settle(x, o, r, through)]),
    );
  const path = String(m.path),
    no = (why: string) =>
      Error(`${o.where}：見本の参照が不正 ${path}（${why}）`),
    more = Object.keys(v).filter((k) => k !== "$" && k !== "path"),
    [id = "", rest = ""] = [
      path.slice(0, path.indexOf("/")),
      path.slice(path.indexOf("/") + 1),
    ],
    [name = "", ...keys] = rest.split("."),
    dir = r.dirs.get(id);
  if (more.length) throw no(`余分な項目 ${more.join("・")}`);
  if (!dir) throw no(`所有者がない ${id}`);
  if (!o.sees.has(id)) throw no("継承元ではない所有者の見本を読んでいる");
  if (through.includes(path)) throw no("参照の循環");
  if (name !== "sample") throw no(`見本の参照は sample から始める ${name}`);
  const file = join(dir, sampleFile);
  if (!existsSync(file)) throw no("所有者に見本がない");
  let at = r.read(file);
  for (const k of keys) {
    if (!at || typeof at !== "object" || !Object.hasOwn(at, k))
      throw no(`項目がない ${k}`);
    at = (at as Record<string, unknown>)[k];
  }
  return settle(at, o, r, [...through, path]);
}
const sampleKeys = [
    "page",
    "guide",
    "properties",
    "types",
    "composition",
    "events",
    "data",
    "cases",
    "options",
    "when",
    "start",
    "resets",
    "card",
    "comparison",
    "states",
    "view",
    "with",
    "starts",
  ],
  responseKeys = ["args", "from", "returns", "set", "again"];
/** 置く側が値をつないでいないため、その表示では使えない応答例の印。見本のファイルには書けない。 */
export const unfitted = Symbol("この表示では使えない応答例");
const only = (v: object, keys: readonly string[], at: string): void => {
  const off = Object.keys(v).filter((k) => !keys.includes(k));
  if (off.length) throw Error(`${at}：見本に書けない項目 ${off.join("・")}`);
};
/** 値を変えたことを伝える通知の名前。 */
export const changeOf = (value: string): string => `${value}Changed`;
const upper = (k: string) => k.charAt(0).toUpperCase() + k.slice(1);
/** 公開入力と、その変更の通知の組。通知の名前が入力の変更を表し、引数が入力と同じ型の一つだけのときに決まる。 */
export function pairOf(
  inputs: Readonly<Record<string, InputSpec>>,
  input: string,
): string | undefined {
  const kinds = (t: string) => t.replace(/\?$/, "").split("|"),
    // 通知の引数が、どれも入力へ渡せる型であること。
    fits = (k: string, e: InputSpec) =>
      isEventType(e.type) &&
      e.returns === undefined &&
      e.args?.length === 1 &&
      kinds(must(e.args[0])).every((t) =>
        kinds(must(inputs[k]).type).includes(t),
      ),
    own = inputs[`on${upper(input)}Change`];
  if (own) return fits(input, own) ? `on${upper(input)}Change` : undefined;
  const plain = inputs.onChange;
  if (!plain) return;
  const all = Object.keys(inputs).filter(
    (k) => /^(value|checked|selected)$/.test(k) && fits(k, plain),
  );
  return all.length === 1 && all[0] === input ? "onChange" : undefined;
}
/** 続けて行う操作は、答えを返さない。 */
const without = ({ returns: _, ...s }: InputSpec): InputSpec => s;
type Heard = { args?: readonly string[] | undefined; returns?: string };
type Derived = {
  subject: Subject;
  /** 値の型。 */
  types: Readonly<Record<string, InputSpec>>;
  events: Readonly<Record<string, Heard>>;
  /** 通知 → 書き戻す値。 */
  writes: Readonly<Record<string, string>>;
};
const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
/** 公開入力。型の名前には、所有者の名前を付ける。 */
const inputsOf = (t: Entry): Record<string, InputSpec> =>
  Object.fromEntries(
    Object.entries(t.inputs ?? {}).map(([k, x]) => [
      k,
      ownedInput(x, t.owner, t.types),
    ]),
  );
/** 対象そのものを置く構成。Variant ごとに受ける入力が違えば、Variant ごとに置く。 */
function alone(
  of: string,
  names: readonly string[],
  entry: (of: string) => Target | undefined,
): Placed {
  const any = entry(of);
  if (!any) throw Error(`置けない見本の対象 ${of}`);
  const one = (to: string, extra: Partial<PartNode>): PartNode => {
    const inputs = must(entry(to)).inputs ?? {};
    return {
      part: "Subject",
      of: to,
      ...extra,
      props: Object.fromEntries(
        names
          .filter(
            (k) =>
              Object.hasOwn(inputs, k) &&
              !isEventType(specOf(must(inputs[k])).type),
          )
          .map((k) => [k, { $: "bind", path: k } as Value]),
      ),
    };
  };
  if (any.variants.length < 2) return one(of, {});
  return {
    group: any.variants.map((v) =>
      one(`${of}.${v}`, {
        id: `Subject${v}`,
        when: {
          $: "equals",
          of: { $: "bind", path: "variant" },
          to: v,
        },
      }),
    ),
  };
}
/** 値から決めた記録の型のうち、一つの項目の型を置き換える。 */
function typeWithin(
  made: ReturnType<typeof inferred>,
  path: readonly string[],
  to: InputSpec,
  where: string,
): void {
  let type = made.type,
    [last, ...outer] = [...path].reverse();
  for (const k of [...outer.reverse(), undefined]) {
    const at = made.types[type.replace(/[[\]?]|\|empty/g, "")],
      key = k ?? last ?? "",
      now = at?.[key];
    if (!at || typeof now !== "string")
      throw Error(`${where} に項目がない ${path.join(".")}`);
    if (k === undefined)
      at[key] = {
        ...to,
        type:
          to.type + (now.endsWith("?") && !to.type.endsWith("?") ? "?" : ""),
      };
    else type = now;
  }
}
/** 見本の場面から、画面と同じ形の構成を作る。examples は、値の名前ごとの全部の例。 */
export function derive(
  where: string,
  scene: SceneFile,
  own: Pick<Shown, "of">,
  entry: (of: string) => Target | undefined,
  examples: Readonly<Record<string, readonly unknown[]>>,
): Derived {
  const names = Object.keys(examples),
    values = new Set(names),
    types: Record<string, InputSpec> = {},
    extra: Record<string, unknown> = {},
    events: Record<string, Heard> = {},
    writes: Record<string, string> = {},
    composition = structuredClone(
      scene.composition ?? alone(own.of, names, entry),
    ) as Placed;
  // 「値.項目」は、値の中の記録の項目の型。
  const inner: [string, readonly string[], string | InputSpec][] = [];
  for (const [path, t] of Object.entries(scene.types ?? {})) {
    const [k = "", ...rest] = path.split(".");
    if (!values.has(k)) throw Error(`${where}：使わない型 ${path}`);
    if (rest.length) inner.push([k, rest, t]);
    else types[k] = specOf(t);
  }
  const optional = (k: string) =>
    must(examples[k]).some((x) => x === undefined);
  const learn = (k: string, spec: InputSpec) => {
    if (types[k]) return;
    // 要求のない中身へは、文字だけを渡す。
    // 渡し方の条件は部品の入力のもので、見本の値の型には含めない。
    const {
        default: _,
        note: _n,
        variants: _v,
        requires: _r,
        excludes: _e,
        ...s
      } = spec,
      base = s.type.replace(/\?$/, "");
    types[k] = {
      ...s,
      type: (isSlot(base) ? "text" : base) + (optional(k) ? "?" : ""),
    };
  };
  const typeName = (
    v: Value | undefined,
    to: InputSpec | undefined,
  ): string => {
    if (typeof v === "string") return "text";
    if (typeof v === "number") return "number";
    if (typeof v === "boolean") return "boolean";
    if (isMarker(v)) {
      if (v.$ === "raised") return to?.args?.[v.at] ?? "unknown";
      if (v.$ === "bind" && types[v.path]) return must(types[v.path]).type;
      if (v.$ === "concat" || v.$ === "str") return "text";
    }
    return "unknown";
  };
  const acts: (() => void)[] = [];
  // 囲む差し込み先が渡す通知。見本の通知ではない。
  let around: readonly string[] = [];
  const act = (e: Event, to: InputSpec | undefined) => {
    if (around.includes(e.path)) return;
    acts.push(() => {
      const args = e.args?.map((a) => typeName(a, to)) ?? to?.args,
        known = events[e.path];
      if (values.has(e.path))
        throw Error(`${where}：値と同じ名前の通知 ${e.path}`);
      events[e.path] = {
        args: known?.args
          ? known.args.map((t, i) => (t === args?.[i] ? t : "unknown"))
          : args,
        ...(to?.returns === undefined
          ? known?.returns === undefined
            ? {}
            : { returns: known.returns }
          : { returns: to.returns }),
      };
    });
  };
  /** 値の中の接続を読む。to は、直に渡す先の宣言。 */
  const look = (v: unknown, to: InputSpec | undefined): void => {
    if (Array.isArray(v)) for (const x of v) look(x, undefined);
    else if (isMarker(v)) {
      if (v.$ === "bind") {
        if (to && values.has(v.path) && !isEventType(to.type))
          learn(v.path, to);
        return;
      }
      if (v.$ === "event") act(v, to);
      if (v.$ === "choose") {
        look(v.when, undefined);
        look(v.to, to);
        look(v.other, to);
      } else if (v.$ === "sequence")
        for (const x of v.events) look(x, to && without(to));
      else if (v.$ === "nodes") for (const n of v.nodes) visit(n);
      else
        for (const x of Object.values(v))
          if (x && typeof x === "object") look(x, undefined);
    } else if (isObject(v))
      for (const x of Object.values(v)) look(x, undefined);
  };
  const visit = (n: Placed): void => {
    const p = n as PartNode & { group?: readonly Placed[] },
      target =
        typeof p.of === "string" && !p.of.startsWith("@")
          ? entry(p.of)
          : undefined;
    if (target) {
      const inputs = inputsOf(target),
        props: Record<string, Value> = { ...p.props };
      const placed = [p.of, p.id ?? p.part].join("・");
      for (const [k, v] of Object.entries(props)) {
        if (!isMarker(v) || v.$ !== "bind" || !values.has(v.path)) continue;
        const e = pairOf(inputs, k);
        if (!e || props[e] !== undefined) continue;
        props[e] = { $: "event", path: changeOf(v.path) } as Value;
        writes[changeOf(v.path)] = v.path;
      }
      for (const [k, s] of Object.entries(inputs))
        if (isEventType(s.type) && props[k] === undefined) {
          // 対象そのものを置く見本では、通知の名前をそのまま使う。
          if (!scene.composition) props[k] = { $: "event", path: k } as Value;
          else if (!s.type.endsWith("?") && s.returns === undefined)
            props[k] = {
              $: "event",
              path: `on${(p.id ?? p.part).replace(/[^A-Za-z0-9]/g, "")}${upper(k)}`,
            } as Value;
          else if (!s.type.endsWith("?"))
            throw Error(
              `${where}：答えを求める通知を接続していない ${placed} の ${k}`,
            );
        }
      (p as { props?: unknown }).props = props;
      for (const [k, v] of Object.entries(props)) look(v, inputs[k]);
    } else look(p.props, undefined);
    look(p.when, undefined);
    look(p.each, undefined);
    look(p.identity, undefined);
    look(p.variant, undefined);
    look(p.appearance, undefined);
    look((p as { label?: unknown }).label, undefined);
    for (const [k, list] of Object.entries({
      ...p.slots,
      children: [
        ...(p.slots?.children ?? []),
        ...(p.children ?? []),
        ...(p.group ?? []),
      ],
    })) {
      const outer = around,
        slot = target?.inputs?.[k];
      if (slot) around = [...outer, ...Object.keys(specOf(slot).events ?? {})];
      for (const x of list) visit(x);
      around = outer;
    }
  };
  visit(composition);
  for (const k of names)
    if (!types[k]) {
      if (k === "variant" && !scene.composition) {
        types[k] = { type: "text", of: must(entry(own.of)).variants };
        continue;
      }
      const made = inferred(k, must(examples[k]));
      types[k] = { type: made.type };
      for (const [, rest, t] of inner.filter(([x]) => x === k))
        typeWithin(made, rest, specOf(t), `${where}：${k}`);
      Object.assign(extra, made.types);
    }
  for (const run of acts) run();
  return {
    subject: {
      where,
      name: "Sample",
      types: extra as Types,
      inputs: {
        ...types,
        ...Object.fromEntries(
          Object.entries(events).map(([k, e]) => [
            k,
            {
              type: "event",
              ...(e.args ? { args: e.args } : {}),
              ...(e.returns === undefined ? {} : { returns: e.returns }),
            } satisfies InputSpec,
          ]),
        ),
      },
      composition,
    },
    types,
    events,
    writes,
  };
}
/** 名前付きの型を、見本の中と置くものから引く。 */
const looking =
  (types: Types, entry: (of: string) => Target | undefined): Look =>
  (name) => {
    if (Object.hasOwn(types, name)) return types[name];
    const [owner = "", own] = name.split("."),
      e = own ? entry(owner) : undefined;
    return e && ownedTypes(owner, e.types)[name];
  };
export type Compiled = {
  made: Made;
  scenes: readonly { name: string; subject: Subject }[];
};
/** 一つの見本を、検査して閲覧画面が使う形にする。 */
export function compileSample(
  file: SampleFile,
  own: Pick<Shown, "id" | "of"> & {
    /** 定義の Variant。 */
    variants?: readonly string[];
    where: string;
    unfit?: Unfit;
    /** 選択肢 → 候補 → 持ち込んだ画面。 */
    origin?: Made["origin"];
  },
  entry: (of: string) => Target | undefined,
): Compiled {
  const { where } = own,
    variants = entry(own.of)?.variants ?? [],
    data = file.data ?? {},
    wrong: string[] = [],
    scenes: { name: string; subject: Subject }[] = [];
  only(file, sampleKeys, where);
  const patch = (g: Given | undefined, at: string): Patch => {
    if (g === undefined) return {};
    if (typeof g !== "string") return g;
    const d = Object.hasOwn(data, g) ? data[g] : undefined;
    if (!d) throw Error(`${at}：見本のデータがない ${g}`);
    return d;
  };
  type Set0 = { at: string; set: Patch };
  const responsesOf = (r: Responses | undefined, at: string) =>
    Object.entries(r ?? {}).flatMap(([event, list]) =>
      list.map((x, i) => {
        only(x, responseKeys, `${at}.${event}[${i}]`);
        return { event, x, at: `${at}.${event}[${i}]` };
      }),
    );
  // 選択肢。候補を公開 Interface から取るものは、値の型が決まってから開く。
  const written: Record<string, OptionFile> = { ...file.options };
  const single = !file.composition;
  if (single && variants.length > 1 && !written.Variant)
    Object.assign(written, {
      ...{ Variant: "variant" },
      ...Object.fromEntries(Object.entries(written)),
    });
  const ordered = Object.fromEntries(
    Object.entries(written).sort(
      ([a], [b]) => Number(b === "Variant") - Number(a === "Variant"),
    ),
  );
  const optionSets: Set0[] = Object.entries(ordered).flatMap(([label, o]) =>
      typeof o === "string"
        ? []
        : Object.entries(o).map(([c, g]) => ({
            at: `${where} options.${label}.${c}`,
            set: patch(g, `${where} options.${label}.${c}`),
          })),
    ),
    axisSets = (["rows", "columns"] as const).flatMap((k): Set0[] => {
      const a = file.comparison?.[k];
      return a && typeof a === "object"
        ? Object.entries(a.choices).map(([c, g]) => ({
            at: `${where} comparison.${k}.${c}`,
            set: patch(g, `${where} comparison.${k}.${c}`),
          }))
        : [];
    }),
    st = file.states,
    targetsOf = st?.targets
      ? Array.isArray(st.targets)
        ? (st.targets as readonly TargetFile[])
        : Object.values(st.targets).flat()
      : [],
    native =
      st && single && !st.composition ? carriedBy(must(entry(own.of))) : {},
    stateSets: Set0[] = st
      ? (
          [
            { set: native },
            st,
            { set: st.variants },
            ...targetsOf,
          ] as readonly Pick<TargetFile, "set">[]
        ).flatMap((t) =>
          Object.entries(t.set ?? {}).map(([k, g]) => ({
            at: `${where} states.${k}`,
            set: patch(g, `${where} states.${k}`),
          })),
        )
      : [],
    caseList = Object.entries(file.cases ?? {}).map(
      ([c, r]) => [c, responsesOf(r, `${where} cases.${c}`)] as const,
    );
  /** 一場面を組み立てる。sets は、この場面の値へ重ねる組。 */
  const scene = (
    name: string,
    s: SceneFile,
    sets: readonly Set0[],
    cases: typeof caseList,
  ): MadeScene & { look: Look; types: Derived["types"] } => {
    const at = `${where}${name === "preview" ? "" : ` の ${name}`}`,
      base: Record<string, Json> = { ...s.properties };
    if (!s.composition && variants.length > 1)
      base.variant ??= must(variants[0]);
    const always = responsesOf(s.events, `${at} events`),
      all = [
        ...sets,
        ...[...always, ...cases.flatMap(([, r]) => r)].map((r) => ({
          at: r.at,
          set: patch(r.x.set, r.at),
        })),
      ],
      keys = new Set([
        ...Object.keys(base),
        ...all.flatMap((x) => Object.keys(x.set)),
        ...Object.keys(s.types ?? {}).map((x) => must(x.split(".")[0])),
        ...(name === "preview"
          ? Object.values(ordered).filter((o) => typeof o === "string")
          : []),
      ]);
    const raised = (v: unknown) => isMarker(v) && v.$ === "raised",
      /** 今の値の一部だけを替える書き方か。 */
      partly = (v: unknown) =>
        (v as { $?: unknown } | null | undefined)?.$ === "change";
    const examples = Object.fromEntries(
      [...keys].map((k) => [
        k,
        [
          base[k],
          ...all.flatMap((x) =>
            Object.hasOwn(x.set, k) && !raised(x.set[k]) && !partly(x.set[k])
              ? [x.set[k]]
              : [],
          ),
        ].map((x) => seenAs(x)),
      ]),
    );
    const d = derive(at, s, own, entry, examples),
      look = looking(d.subject.types ?? {}, entry);
    const notHere = "どの値でもよい印は、応答例の引数にだけ書く",
      check = (set: Patch, where: string, event?: Heard, from?: Patch) => {
        const stray = strayAny(set);
        if (stray) wrong.push(`${where}：${notHere} ${stray}`);
        for (const [k, given] of Object.entries(set)) {
          const spec = must(d.types[k]),
            v: unknown = given;
          if (partly(v)) {
            if (!event) {
              wrong.push(
                `${where}.${k}：一部だけの変更は、応答例の set にだけ書く`,
              );
              continue;
            }
            // 前提に当てはまるすべての例へ重ね、できた値を型と照らす。違う形の例に合わない書き方も見つける。
            const fitting = (name: string) =>
                (examples[name] ?? []).filter(
                  (y) =>
                    y !== undefined &&
                    (from?.[name] === undefined ||
                      holds(seenAs(from[name]), y)),
                ),
              before = fitting(k),
              whys = new Set<string>();
            if (!before.length) {
              wrong.push(`${where}.${k}：変える前の値の例がない`);
              continue;
            }
            for (const now of before) {
              const next = nextOf(
                  now,
                  given,
                  undefined,
                  (why) =>
                    whys.add(
                      `${where}.${k}${why.startsWith("[") ? "" : " "}${why}`,
                    ),
                  (name) => fitting(name)[0],
                ),
                why = misfit(seenAs(next), spec, look, k);
              if (why) whys.add(`${where}：${why}`);
            }
            wrong.push(...whys);
            continue;
          }
          if (raised(v)) {
            const { at: i } = v as unknown as { at: number };
            if (event?.args && event.args[i] === undefined)
              wrong.push(`${where}.${k}：通知が渡さない引数 ${i}`);
            continue;
          }
          const why = misfit(seenAs(v), spec, look, k);
          if (why) wrong.push(`${where}：${why}`);
        }
      };
    for (const [k, spec] of Object.entries(d.types)) {
      const why =
        misfit(seenAs(base[k]), spec, look, k) ??
        (strayAny(base[k]) && notHere);
      if (why) wrong.push(`${at} properties：${why}`);
    }
    for (const x of sets) check(x.set, x.at);
    const settleList = (list: ReturnType<typeof responsesOf>) => {
      const out: Record<
        string,
        {
          args?: readonly Json[];
          from?: Patch;
          returns?: Json;
          set?: Patch;
          again?: readonly Json[];
          unfit?: true;
        }[]
      > = {};
      for (const { event, x, at: where } of list) {
        const e = Object.hasOwn(d.events, event) ? d.events[event] : undefined;
        if (!e) {
          wrong.push(`${where}：この見本にない通知 ${event}`);
          continue;
        }
        if (unfitted in x) {
          out[event] = [
            ...(out[event] ?? []),
            { ...(x.args ? { args: x.args } : {}), unfit: true },
          ];
          continue;
        }
        const set = patch(x.set, where),
          from = x.from === undefined ? undefined : patch(x.from, where);
        check(set, where, e, from);
        const stray = strayAny(from);
        if (stray) wrong.push(`${where}：${notHere} ${stray}`);
        for (const [k, v] of Object.entries(from ?? {}))
          if (!examples[k]?.some((y) => holds(seenAs(v), y)))
            wrong.push(`${where}：前提に当てはまる見本の値がない ${k}`);
        if (
          !from &&
          e.returns !== undefined &&
          Object.values(set).some((v) => !raised(v))
        )
          wrong.push(
            `${where}：答えと一緒に値を入れ替える例に、前提（from）がない（どの値でもよい例は {} と書く）`,
          );
        if (x.args) {
          const args = e.args ?? [];
          if (x.args.length > args.length)
            wrong.push(
              `${where}：引数の数が違う ${x.args.length} → ${args.length}`,
            );
          args.forEach((t, i) => {
            const why = misfit(x.args?.[i], { type: t }, look, `引数 ${i + 1}`);
            if (why && t !== "unknown") wrong.push(`${where}：${why}`);
          });
        }
        if (e.returns !== undefined) {
          const why =
            misfit(x.returns, { type: e.returns }, look, "戻り値") ??
            (strayAny(x.returns) && notHere);
          if (why) wrong.push(`${where}：${why}`);
        } else if (x.returns !== undefined)
          wrong.push(`${where}：答えを受け取らない通知に、戻り値を書いている`);
        for (const a of x.again ?? [])
          if (
            raised(a)
              ? e.args?.[(a as unknown as { at: number }).at] === undefined
              : !isObject(a) || typeof a.key !== "string"
          )
            wrong.push(`${where}：別に開く条件が不正 ${JSON.stringify(a)}`);
        const same = out[event] ?? [];
        out[event] = same;
        const made = {
          ...(x.args ? { args: x.args } : {}),
          ...(from ? { from } : {}),
        };
        if (same.some((y) => !y.unfit && overlaps(y, made)))
          wrong.push(`${where}：同じ通知に当てはまる応答が二つある`);
        same.push({
          ...made,
          ...(x.returns === undefined ? {} : { returns: x.returns }),
          ...(x.set === undefined ? {} : { set }),
          ...(x.again ? { again: x.again } : {}),
        });
      }
      return out;
    };
    scenes.push({ name, subject: d.subject });
    return {
      scene: name,
      start: base,
      events: Object.fromEntries(
        Object.entries(d.events).map(([k, e]) => [
          k,
          {
            ...(e.returns === undefined ? {} : { answers: true as const }),
            ...(d.writes[k] ? { writes: d.writes[k] } : {}),
          },
        ]),
      ),
      responses: settleList(always),
      cases: Object.fromEntries(cases.map(([c, r]) => [c, settleList(r)])),
      look,
      types: d.types,
    };
  };
  const plain = ({ look: _, types: _t, ...m }: ReturnType<typeof scene>) => m;
  const shares = (s: SceneFile | undefined) => !s?.composition;
  const preview = scene(
    "preview",
    file,
    [
      ...optionSets,
      ...(shares(file.comparison) ? axisSets : []),
      ...(shares(st) ? stateSets : []),
      ...[file.card, file.comparison, st].flatMap((s, i) =>
        s && shares(s) && s.properties
          ? [
              {
                at: `${where} ${["card", "comparison", "states"][i]}`,
                set: s.properties,
              },
            ]
          : [],
      ),
      ...[file.card?.set, file.comparison?.set].map((g) => ({
        at: `${where} set`,
        set: patch(g, where),
      })),
      ...Object.entries(file.starts ?? {}).map(([k, g]) => ({
        at: `${where} starts.${k}`,
        set: patch(g, where),
      })),
    ],
    caseList,
  );
  const options = Object.fromEntries(
    Object.entries(ordered).map(([label, o]) => {
      if (typeof o !== "string")
        return [
          label,
          Object.fromEntries(
            Object.entries(o).map(([c, g]) => [c, patch(g, where)]),
          ),
        ];
      const spec = preview.types[o],
        list =
          o === "variant" && single
            ? variants
            : spec && choicesOf(spec, preview.look);
      if (!list)
        throw Error(
          `${where} options.${label}：候補が公開 Interface で決まらない ${o}（候補を書く）`,
        );
      return [
        label,
        Object.fromEntries(list.map((c) => [String(c), { [o]: c } as Patch])),
      ];
    }),
  );
  const named = (
    list: Readonly<Record<string, unknown>> | undefined,
    at: string,
  ) => {
    for (const [k, v] of Object.entries(list ?? {})) {
      const o = options[k];
      if (!o) wrong.push(`${where} ${at}：選択肢がない ${k}`);
      else
        for (const c of [v].flat())
          if (!Object.hasOwn(o, String(c)))
            wrong.push(`${where} ${at}：候補がない ${k}=${String(c)}`);
    }
  };
  named(file.start, "start");
  named(file.card?.start, "card.start");
  for (const [k, w] of Object.entries(file.when ?? {})) {
    named(w, `when.${k}`);
    if (!options[k] && !(k === caseOption && file.cases))
      wrong.push(`${where} when：選択肢がない ${k}`);
  }
  for (const [k, w] of Object.entries(file.resets ?? {})) {
    named(w, `resets.${k}`);
    if (!options[k]) wrong.push(`${where} resets：選択肢がない ${k}`);
  }
  const axis = (k: "rows" | "columns"): MadeAxis | undefined => {
    const a = file.comparison?.[k];
    if (a === undefined) return;
    if (typeof a !== "string")
      return {
        label: a.label,
        choices: Object.fromEntries(
          Object.entries(a.choices).map(([c, g]) => [c, patch(g, where)]),
        ),
      };
    const o = options[a];
    if (!o) throw Error(`${where} comparison.${k}：選択肢がない ${a}`);
    return { label: a, choices: o };
  };
  const compared = file.comparison,
    states = st && statesOf(st, where, variants, native, patch),
    rows = axis("rows"),
    columns = axis("columns");
  const made: Made = {
    preview: plain(preview),
    options,
    ...(Object.keys(own.unfit ?? {}).length ? { unfit: own.unfit } : {}),
    ...(own.origin && Object.keys(own.origin).length
      ? { origin: own.origin }
      : {}),
    ...(file.when ? { when: file.when } : {}),
    ...(file.start ? { startWith: file.start } : {}),
    ...(file.resets ? { resets: file.resets } : {}),
    ...(file.card
      ? {
          card: {
            ...(file.card.composition
              ? { own: plain(scene("card", file.card, [], [])) }
              : {}),
            set: {
              ...(file.card.composition ? {} : file.card.properties),
              ...patch(file.card.set, where),
            },
            ...(file.card.start ? { start: file.card.start } : {}),
          },
        }
      : {}),
    ...(compared
      ? {
          comparison: {
            ...(compared.composition
              ? { own: plain(scene("comparison", compared, axisSets, [])) }
              : {}),
            ...(rows ? { rows } : {}),
            ...(columns ? { columns } : {}),
            layout: compared.layout ?? "matrix",
            set: {
              ...(compared.composition ? {} : compared.properties),
              ...patch(compared.set, where),
            },
            ...(compared.except ? { except: compared.except } : {}),
            ...(compared.meta ? { meta: compared.meta } : {}),
            ...(compared.standard ? { standard: compared.standard } : {}),
            ...(compared.note ? { note: compared.note } : {}),
          },
        }
      : {}),
    ...(states && st
      ? {
          states: {
            ...states,
            ...(st.composition
              ? { own: plain(scene("states", st, stateSets, [])) }
              : st.properties
                ? { base: st.properties }
                : {}),
          },
        }
      : {}),
    ...(file.starts
      ? {
          starts: Object.fromEntries(
            Object.entries(file.starts).map(([k, g]) => [k, patch(g, where)]),
          ),
        }
      : {}),
    view: file.view ?? {},
  };
  const { address, names, begin, unsaved } = made.view,
    conditions = { [caseOption]: Object.keys(file.cases ?? {}) },
    choice = (label: string): readonly string[] | undefined =>
      options[label]
        ? Object.keys(must(options[label]))
        : conditions[caseOption]?.length && label === caseOption
          ? conditions[caseOption]
          : undefined;
  for (const [at, list] of Object.entries({
    address: Object.keys(address ?? {}),
    names: Object.keys(names ?? {}),
    begin: begin ?? [],
  }))
    for (const k of list)
      if (!choice(k)) wrong.push(`${where} view.${at}：選択肢がない ${k}`);
  for (const [k, list] of Object.entries(names ?? {}))
    for (const c of Object.keys(list))
      if (!choice(k)?.includes(c))
        wrong.push(`${where} view.names：候補がない ${k}=${c}`);
  if (unsaved !== undefined) {
    const m = entry(own.of)?.methods[unsaved];
    if (!m || m.args?.length || m.returns !== "boolean")
      wrong.push(
        `${where} view.unsaved：引数がなく真偽を返す公開の処理ではない ${unsaved}`,
      );
  }
  if (options[caseOption] && file.cases)
    wrong.push(`${where} options：${caseOption} は cases から作る`);
  if (wrong.length)
    throw Error(`見本が不正\n${[...new Set(wrong)].join("\n")}`);
  return { made, scenes };
}
function statesOf(
  st: StatesFile,
  where: string,
  variants: readonly string[],
  derived: Readonly<Record<string, Patch>>,
  patch: (g: Given | undefined, at: string) => Patch,
): MadeStates {
  const sets = (list: Readonly<Record<string, Given>> | undefined) =>
      Object.fromEntries(
        Object.entries(list ?? {}).map(([k, g]) => [
          k,
          patch(g, `${where} states.${k}`),
        ]),
      ),
    list = (x: readonly TargetFile[]) =>
      x.map((t) => ({ ...t, set: sets(t.set) }));
  for (const v of Object.keys(st.variants ?? {}))
    if (!variants.includes(v))
      throw Error(`${where} states.variants：定義にない Variant ${v}`);
  const { targets } = st;
  return {
    variants: sets(st.variants),
    set: { ...derived, ...sets(st.set) },
    ...(st.only ? { only: st.only } : {}),
    ...(st.at ? { at: st.at } : {}),
    ...(targets
      ? {
          targets: isList(targets)
            ? list(targets)
            : Object.fromEntries(
                Object.entries(targets).map(([v, x]) => [v, list(x)]),
              ),
        }
      : {}),
    ...(st.targetLabel ? { targetLabel: st.targetLabel } : {}),
    ...(st.focusDisabled ? { focusDisabled: true } : {}),
    ...(st.openDisabled ? { openDisabled: true } : {}),
    ...(st.note ? { note: st.note } : {}),
  };
}
const isList = <T>(x: readonly T[] | object): x is readonly T[] =>
  Array.isArray(x);
/** 状態の名前と、その状態を示す公開入力。どの部品も同じ意味で使う名前だけを引く。開閉は、別の領域を開く操作も持つため、見本に書く。 */
const carried: Readonly<Record<string, readonly string[]>> = {
  Disabled: ["disabled"],
  ReadOnly: ["readOnly"],
  Invalid: ["invalid"],
  Selected: ["selected", "pressed", "checked"],
};
function carriedBy(of: Target): Record<string, Patch> {
  return Object.fromEntries(
    Object.entries(carried).flatMap(([state, names]) => {
      const k = names.find((n) => {
        const x = of.inputs?.[n];
        return x !== undefined && /^boolean\??$/.test(specOf(x).type);
      });
      return k ? [[state, { [k]: true }]] : [];
    }),
  );
}
/** 選択肢 → 渡せない候補。 */
type Unfit = Readonly<Record<string, readonly string[]>>;
/** 置く画面の見本を、置く側の公開入力と通知の名前へ直して合わせる。名前の対応は、構成の接続だけから決める。
 *  置く側が画面へつないでいない値を変える候補は、選択肢の並びを保ったまま unfit に挙げる。 */
export function carry(
  file: SampleFile,
  given: SampleFile,
  props: Readonly<Record<string, unknown>>,
  inputs: Readonly<Record<string, InputSpec>>,
  /** 画面の公開入力の候補。 */
  choices: (name: string) => readonly unknown[] | undefined,
): { file: SampleFile; unfit: Unfit } {
  const values: Record<string, string> = {},
    events: Record<string, string> = {};
  for (const [k, v] of Object.entries(props)) {
    if (!isMarker(v)) continue;
    const to =
        v.$ === "bind" || (v.$ === "event" && !v.args)
          ? inputs[v.path]
          : undefined,
      path = (v as { path?: string }).path ?? "";
    if (to) (isEventType(to.type) ? events : values)[k] = path;
  }
  const pick = (
      names: Readonly<Record<string, string>>,
      v: Readonly<Record<string, unknown>> | undefined,
    ) =>
      Object.fromEntries(
        Object.entries(v ?? {}).flatMap(([k, x]) =>
          names[k] ? [[names[k], x]] : [],
        ),
      ),
    patch = (g: Given | undefined, from: SampleFile): Patch => {
      if (typeof g !== "string") return g ?? {};
      const d = Object.hasOwn(from.data ?? {}, g) ? from.data?.[g] : undefined;
      if (!d)
        throw Error(
          `${from === given ? "置く画面の" : ""}見本のデータがない ${g}`,
        );
      return d;
    },
    /** つないでいない値を、開始値から変えるか。 */
    lost = (p: Patch): boolean =>
      Object.entries(p).some(
        ([k, v]) => !values[k] && !alike(v, given.properties?.[k]),
      ),
    replies = (r: Responses | undefined): Responses =>
      Object.fromEntries(
        Object.entries(pick(events, r) as Responses).map(([k, list]) => [
          k,
          list.map((x): Response => {
            const from = patch(x.from, given),
              set = patch(x.set, given);
            // 前提の値を置く側が受け取らないときは確かめられず、変える値を受け取らないときは反映できない。
            // 共通の例で代わりに答えないよう、例があったことは残す。
            if (Object.keys(from).some((n) => !values[n]) || lost(set))
              return {
                ...(x.args ? { args: x.args } : {}),
                [unfitted]: true,
              } as Response;
            return {
              ...x,
              ...(x.from === undefined
                ? {}
                : { from: pick(values, from) as Patch }),
              ...(x.set === undefined
                ? {}
                : { set: pick(values, set) as Patch }),
            };
          }),
        ]),
      ),
    options: Record<string, OptionFile> = {},
    unfit: Record<string, readonly string[]> = {};
  for (const [label, o] of Object.entries(given.options ?? {})) {
    if (typeof o === "string" && values[o]) {
      options[label] = values[o];
      continue;
    }
    const list: Readonly<Record<string, Given>> =
        typeof o === "string"
          ? Object.fromEntries(
              (choices(o) ?? []).map((c) => [String(c), { [o]: c } as Patch]),
            )
          : o,
      own = file.options?.[label],
      out = Object.keys(list).filter(
        (c) =>
          lost(patch(list[c], given)) &&
          !(typeof own === "object" && Object.hasOwn(own, c)),
      );
    if (out.length) unfit[label] = out;
    options[label] = Object.fromEntries(
      Object.entries(list).map(([c, g]) => [
        c,
        pick(values, patch(g, given)) as Patch,
      ]),
    );
  }
  for (const [label, o] of Object.entries(file.options ?? {})) {
    const base = options[label];
    options[label] =
      typeof o === "string" || !base || typeof base === "string"
        ? o
        : {
            ...base,
            ...Object.fromEntries(
              Object.entries(o).map(([c, g]) => [
                c,
                { ...patch(base[c], given), ...patch(g, file) },
              ]),
            ),
          };
  }
  const { address, names, begin } = given.view ?? {},
    { with: _, ...own } = file;
  const made: SampleFile = {
    ...own,
    properties: {
      ...(pick(values, given.properties) as Patch),
      ...file.properties,
    },
    options,
    ...(given.when || file.when
      ? { when: { ...given.when, ...file.when } }
      : {}),
    events: { ...replies(given.events), ...file.events },
    ...(given.start || file.start
      ? { start: { ...given.start, ...file.start } }
      : {}),
    ...(given.resets || file.resets
      ? { resets: { ...given.resets, ...file.resets } }
      : {}),
    ...(given.cases || file.cases
      ? {
          cases: Object.fromEntries(
            Object.keys({ ...given.cases, ...file.cases }).map((c) => [
              c,
              { ...replies(given.cases?.[c]), ...file.cases?.[c] },
            ]),
          ),
        }
      : {}),
    view: {
      ...(address ? { address } : {}),
      ...(names ? { names } : {}),
      ...(begin ? { begin } : {}),
      ...file.view,
    },
  };
  return { file: made, unfit };
}
/** 見本を、描画と閲覧画面が読むモジュールにする。戻り値は、見本を持つ ID。 */
export function writeSamples(
  context: Context,
  list: readonly Shown[],
  entry: (of: string) => Target | undefined,
  draw: (subject: Subject, file: string) => void,
  reading: Reading,
  /** 置いた画面の ID → 構成が渡す値。 */
  placing: (owner: string, id: string) => Readonly<Record<string, unknown>>,
): ReadonlySet<string> {
  const done = new Set<string>(),
    from = (at: string) => JSON.stringify(at),
    wrong: string[] = [],
    dir = join(context.work, "samples"),
    options = new Map<string, Record<string, readonly string[]>>(),
    /** 一つの見本を、場面の描画と、閲覧画面が読む値に書く。 */
    emit = (name: string, { made, scenes }: Compiled) => {
      for (const s of scenes)
        draw(s.subject, join(dir, `${name}.${s.name}.tsx`));
      put(
        join(dir, `${name}.ts`),
        `${head}import type {Made,Scenes} from "@crdd/design/live"\n` +
          scenes
            .map(
              (s) =>
                `import {Sample as ${s.name}} from ${from(`./${name}.${s.name}.tsx`)}\n`,
            )
            .join("") +
          `export const scenes={${scenes.map((s) => s.name).join(",")}} as unknown as Scenes\n` +
          `export const made=${JSON.stringify(made)} as unknown as Made\n`,
      );
      return Object.fromEntries(
        Object.entries(made.options).map(([k, x]) => [k, Object.keys(x)]),
      );
    };
  for (const o of list) {
    const at = join(o.dir, sampleFile);
    if (!existsSync(at)) continue;
    const where = `${o.id}/${sampleFile}`;
    // 描くものを定義していない所有者は、共有のデータと案内だけを持つ。
    if (!entry(o.of)) {
      const only = ["data", "guide"],
        off = Object.keys(reading.read(at) as object).filter(
          (k) => !only.includes(k),
        );
      if (off.length)
        wrong.push(
          `${where}：描く定義がないので書けない項目 ${off.join("・")}`,
        );
      continue;
    }
    try {
      const read = (id: string, dir: string) =>
          settle(
            reading.read(join(dir, sampleFile)),
            { where: `${id}/${sampleFile}`, sees: o.sees },
            reading,
          ) as SampleFile,
        unfit: Record<string, readonly string[]> = {},
        origin: Record<string, Record<string, string[]>> = {},
        base = read(o.id, o.dir),
        file = [...((reading.read(at) as SampleFile).with ?? [])].reduce(
          (f, id) => {
            const screen = must(entry(id)),
              own = inputsOf(screen),
              look = looking({}, entry),
              given = read(id, must(reading.dirs.get(id))),
              made = carry(
                f,
                given,
                placing(o.id, id),
                inputsOf(must(entry(o.of))),
                (k) => own[k] && choicesOf(own[k], look),
              );
            // 同じ名前の選択肢を、複数の画面が持つことがある。
            for (const [k, list] of Object.entries(made.unfit))
              unfit[k] = [...(unfit[k] ?? []), ...list];
            for (const [k, x] of Object.entries(given.options ?? {})) {
              const written = base.options?.[k],
                brought = origin[k] ?? {};
              if (typeof x === "string") continue;
              for (const c of Object.keys(x))
                if (!(typeof written === "object" && Object.hasOwn(written, c)))
                  brought[c] = [...(brought[c] ?? []), id];
              if (Object.keys(brought).length) origin[k] = brought;
            }
            return made.file;
          },
          base,
        );
      options.set(
        o.id,
        emit(o.id, compileSample(file, { ...o, where, unfit, origin }, entry)),
      );
      done.add(o.id);
    } catch (e) {
      const { message } = e as Error;
      wrong.push(
        message.includes(o.id)
          ? message
          : `${o.id}/Samples/sample.json：${message}`,
      );
    }
  }
  if (wrong.length) throw Error(wrong.join("\n"));
  // 案内の実物。場面は部品の見本と同じ形で、同じ検査と生成を通す。
  const names = new Map(context.product.parts.map((p) => [p.id, p.key])),
    placed = new Map<string, Record<string, readonly string[]>>();
  for (const o of list) {
    const at = join(o.dir, sampleFile);
    if (!existsSync(at)) continue;
    const where = `${o.id}/${sampleFile}`,
      { guide } = reading.read(at) as SampleFile;
    if (!guide) continue;
    const { scenes = {}, ...rest } = settle(
      guide,
      { where, sees: o.sees },
      reading,
    ) as GuideFile;
    for (const [name, file] of Object.entries(scenes))
      try {
        placed.set(
          name,
          emit(
            `${o.id}.guide.${name}`,
            compileSample(file, { ...o, where: `${where} ${name}` }, entry),
          ),
        );
      } catch (e) {
        wrong.push(`${where} ${name}：${(e as Error).message}`);
      }
    if (wrong.length) throw Error(wrong.join("\n"));
    checkGuide(rest, {
      where,
      scenes: new Set(placed.keys()),
      scene: (name) => must(placed.get(name)),
      part: (id) => (o.sees.has(id) ? options.get(id) : undefined),
    });
    // 閲覧画面は技術名で引く。JSON は、名前の変更に影響されない ID で書く。
    const keyed = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(keyed)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, keyed(x)]))
          : typeof v === "string"
            ? (names.get(v) ?? v)
            : v;
    put(
      join(dir, `${o.id}.guide.ts`),
      `${head}import type {GuideFile} from "@crdd/design/guide"\nimport {sampleOf} from "@crdd/design/live"\n` +
        Object.keys(scenes)
          .map(
            (k) =>
              `import {made as ${k}Made,scenes as ${k}Scenes} from ${from(`./${o.id}.guide.${k}.ts`)}\n`,
          )
          .join("") +
        `export const data=${JSON.stringify(keyed(rest))} as unknown as GuideFile\n` +
        `export const scenes={${Object.keys(scenes)
          .map((k) => `${k}:sampleOf(${k}Made,${k}Scenes,"")`)
          .join(",")}}\n`,
    );
  }
  return done;
}
