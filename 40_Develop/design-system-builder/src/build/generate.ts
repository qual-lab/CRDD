/**
 * 構成の定義から作るコードの書き出し。
 *
 * @responsibility 部品・UI・画面の描画を作業領域へ書き、構成と定義の関数の食い違いを知らせる。
 * @trace ARCH-000003
 */

import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import type { Definition } from "../contracts/attributes.ts";
import { reserved, setterOf } from "../contracts/composition.ts";
import { must, slash } from "../contracts/must.ts";
import { headOf } from "../contracts/normalize.ts";
import { warn } from "../contracts/notice.ts";
import {
  entriesOf,
  type Plan,
  plan,
  type Subject,
  subjectOf,
  unusedText,
  warnUnused,
} from "../contracts/placement.ts";
import type { Inputs } from "../contracts/shape.ts";
import type { Strings } from "../contracts/strings.ts";
import { placeable, viewsOf } from "../registry/compositions.ts";
import { type Context, put } from "../registry/context.ts";
import { checkParameters } from "../registry/string-usage.ts";
import { type Drawing, draw } from "../renderers/web/compose.ts";
import { generatedOf, rulesAt, screenModule, uiModule } from "./prepare.ts";
import { type Read, rulesOf } from "./rules.ts";
import { readingOf, writeSamples } from "./samples.ts";

/** 確認を出す処理の名前。処理だけが受け取る。 */
const askName = "ask";
/** 定義の関数を写し、構成と関数のどこからも使わない名前と、配置の呼び方の誤りを知らせる。 */
function rulesFor(
  where: string,
  dir: string,
  s: Subject,
  p: Pick<Plan, "idle" | "reached" | "places" | "placements" | "supporters">,
  out: string,
  exposes: readonly string[],
): Pick<Drawing, "reached" | "defers" | "gathers"> {
  const initials = Object.entries(s.states ?? {}).flatMap(([k, x]) =>
      x.initial ? [k] : [],
    ),
    { reads, code } = rulesOf(join(dir, "definition.ts"), out, {
      getters: Object.keys(s.computed ?? {}),
      initials,
      methods: Object.keys(s.methods ?? {}),
      exposes,
      asking: s.asking,
    });
  if (code !== undefined) put(out, code);
  const setters = new Map(
      Object.keys(s.states ?? {}).map((k) => [setterOf(k), k]),
    ),
    idle = new Set(p.idle),
    known = new Set([
      ...Object.keys({
        ...s.inputs,
        ...s.conditions,
        ...s.states,
        ...s.typed,
        ...s.methods,
      }),
      ...setters.keys(),
      ...(s.asking?.waits ? [askName] : []),
      ...((s.variants?.length ?? 0) > 1 ? ["variant"] : []),
      // 自身の属性の値。どの属性を読むかは、接続が確かめる。
      ...("attributes" in s ? ["styles"] : []),
    ]),
    seen = new Set<string>(),
    wrong: string[] = [];
  // 算出値は、値と、値を返す通知（置いた側への問い合わせ）だけを読む。順に求められるよう、互いを読み合わない。
  const getters = Object.keys(s.computed ?? {}),
    readBy = (k: string): readonly string[] => [...(reads.get(k)?.names ?? [])];
  for (const k of getters) {
    for (const n of readBy(k))
      if (
        setters.has(n) ||
        Object.hasOwn(s.methods ?? {}, n) ||
        (eventIn(s.inputs?.[n]) && !returnsIn(s.inputs?.[n]))
      )
        wrong.push(
          `算出値は、更新関数・処理・通知を読めない ${where} ${k} → ${n}`,
        );
    const walk = (at: string, path: readonly string[]): void => {
      if (at === k && path.length)
        wrong.push(`算出値の循環 ${where} ${[...path, at].join(" → ")}`);
      else if (!path.includes(at))
        for (const n of readBy(at))
          if (getters.includes(n)) walk(n, [...path, at]);
    };
    walk(k, []);
  }
  let whole = false;
  const follow = (at: string, r: Read | undefined): void => {
    if (!r || r.whole) whole = true;
    for (const n of r?.names ?? []) {
      // 算出値の children は、差し込む中身の並び（slot[]）を指す。
      const held =
        n === "children" &&
        Object.hasOwn(s.computed ?? {}, at) &&
        Object.hasOwn(s.inputs ?? {}, n);
      if ((reserved as readonly string[]).includes(n) && !held) {
        if (!Object.hasOwn(s.methods ?? {}, at))
          wrong.push(
            `置いた部品と表示後の処理は、処理（methods）だけが使える ${where} ${at} → ${n}`,
          );
        continue;
      }
      if (!known.has(n))
        wrong.push(
          Object.hasOwn(s.computed ?? {}, n) || Object.hasOwn(s.values ?? {}, n)
            ? `型を書いていない算出値は、関数から読めない ${where} ${at} → ${n}`
            : `関数が読む値がない ${where} ${at} → ${n}`,
        );
      visit(setters.get(n) ?? n);
    }
  };
  function visit(name: string): void {
    if (seen.has(name)) return;
    seen.add(name);
    idle.delete(name);
    if (
      Object.hasOwn(s.computed ?? {}, name) ||
      Object.hasOwn(s.methods ?? {}, name) ||
      initials.includes(name)
    )
      follow(name, reads.get(name));
    for (const k of s.states?.[name]?.resets ?? []) visit(headOf(k));
    if (s.states?.[name]?.remember) visit(s.states[name].remember);
  }
  for (const k of Object.keys({
    ...s.inputs,
    ...s.conditions,
    ...s.states,
    ...s.computed,
    ...s.methods,
  }))
    if (!p.idle.includes(k) || s.methods?.[k]?.public) visit(k);
  for (const k of idle)
    if (!Object.hasOwn(s.inputs ?? {}, k)) {
      if (!whole) warnUnused(s, where, k);
    } else if (whole)
      // 引数をまとめて受ける関数は、どの値を読むかが分からないため、未接続とは判断しない。
      warn(
        "unsettled",
        where,
        "properties・events",
        k,
        "引数をまとめて受ける関数があり、読むかどうかが分からない",
      );
    else wrong.push(`${where}：${unusedText(s, k)}`);
  // 使わない算出値・処理の中の誤りも、使うものと同じに調べる。
  for (const k of [...idle]) visit(k);
  const reached = new Set(p.reached),
    gathers = new Map<string, readonly string[]>(),
    /** 契約に対応する配置へ入口を付け、一覧にする。 */
    gather = (pact: string, k: string): void => {
      const x = p.supporters.get(pact);
      if (!x) wrong.push(`契約がない ${where} の ${k} → supporters.${pact}`);
      else if (!Object.keys(x.pact.methods ?? {}).length)
        wrong.push(
          `処理のない契約は、対応する配置を集められない ${where} の ${k} → supporters.${pact}`,
        );
      else {
        gathers.set(pact, x.places);
        for (const id of x.places) reached.add(id);
      }
    };
  let defers = false;
  for (const k of Object.keys(s.methods ?? {})) {
    const r = reads.get(k);
    if (!r) continue;
    if (r.whole || r.names.has("afterUpdate")) defers = true;
    for (const n of r.pacts.names) gather(n, k);
    if (r.pacts.whole)
      for (const [n, x] of p.supporters) if (x.pact.methods) gather(n, k);
    if (r.places.whole) for (const id of p.places.keys()) reached.add(id);
    for (const id of r.places.names) {
      const known = p.placements.some((x) => x.id === id);
      if (p.places.has(id)) reached.add(id);
      else
        wrong.push(
          `${known ? "公開の処理を持たない配置を呼んでいる" : "呼ぶ配置がない"} ${where} の ${k} → children.${id}`,
        );
    }
    for (const [id, method] of r.places.calls) {
      const to = p.places.get(id);
      if (to && !Object.hasOwn(to.methods, method))
        wrong.push(
          `${to.of} が公開していない処理を呼んでいる ${where} の ${k} → children.${id}.${method}`,
        );
    }
  }
  // 契約は、対応する配置のすべてに書く。自身の差し込み先の中身だけに求める契約は、配置とは関わらないため調べない。
  const asked = new Set(
    Object.values(s.inputs ?? {}).flatMap((x) =>
      typeof x === "string" ? [] : Object.keys(x.supports ?? {}),
    ),
  );
  for (const [n, x] of p.supporters)
    if (x.places.length || gathers.has(n) || !asked.has(n))
      wrong.push(...x.lacks);
  if (wrong.length) throw Error(`構成が不正\n${wrong.join("\n")}`);
  return { reached, defers, gathers };
}
/** 通知か。 */
const eventIn = (x: Inputs[string] | undefined): boolean =>
  /^event\b/.test(typeof x === "string" ? x : (x?.type ?? ""));
const returnsIn = (x: Inputs[string] | undefined): boolean =>
  typeof x === "object" && x.returns !== undefined;
/** 定義が default のほかに名前付きで公開するもの。 */
const exposesOf = async (dir: string): Promise<readonly string[]> =>
  Object.keys(
    (await import(pathToFileURL(join(dir, "definition.ts")).href)) as Record<
      string,
      unknown
    >,
  ).filter((k) => k !== "default");
/** 生成するコードの参照の名前。 */
function drawingOf(
  context: Context,
  definitions: readonly Definition[],
  given: Pick<
    Drawing,
    "name" | "subject" | "plan" | "component" | "reached" | "defers" | "gathers"
  >,
  file: string,
  exposes: readonly string[],
  asks: Pick<Drawing, "moves" | "clad">,
): Drawing {
  const by = new Map(context.product.parts.map((p) => [p.key, p])),
    owned = new Map(definitions.map((d) => [d.owner, d])),
    { chain, screens, beside } = context.product,
    spaceOf = (id: string) =>
      must([...chain, ...beside.owners].find((u) => u.id === id)).namespace,
    views = new Map([
      ...[...chain, ...beside.uis].flatMap((u) =>
        u.definition.view
          ? [[u.definition.view.name, uiModule(u.namespace)] as const]
          : [],
      ),
      ...[...screens, ...beside.screens].map(
        (s) => [s.definition.name, screenModule(spaceOf(s.ui), s.id)] as const,
      ),
    ]),
    typesIn = new Map(
      viewsOf(context.product).map((v) => [v.subject.name, v.subject.types]),
    ),
    from = (at: string) =>
      ((p) => (p.startsWith(".") ? p : `./${p}`))(
        slash(relative(join(file, ".."), at)),
      ),
    owner = (key: string) => {
      const view = views.get(key);
      if (view) return view;
      const p = by.get(key);
      if (!p) throw Error(`構成が不正\n${given.name}：型の所有者がない ${key}`);
      return `@ui/${p.namespace}/${p.key}`;
    };
  return {
    ...given,
    owner,
    module: (t) => owner(t.owner),
    rules: from(rulesAt(file)),
    typesOf: (key) => owned.get(key)?.types ?? typesIn.get(key),
    exposes,
    bars: (key) => {
      const c = owned.get(key)?.composition as
        | { of?: string; props?: { role?: unknown } }
        | undefined;
      return c?.of === "@Region" && c.props?.role === "ScrollBar";
    },
    selects: (key) => owned.get(key)?.selects,
    ...asks,
  };
}
/** 構成が文言へ渡す引数の型を確かめる。 */
function checkStrings(strings: Strings, made: Plan): void {
  const wrong = checkParameters(strings, made.strings);
  if (wrong.length) throw Error(`文言の引数が不正\n${wrong.join("\n")}`);
}
/** 部品の描画をすべて書く。 */
export async function generate(
  context: Context,
  definitions: readonly Definition[],
  asks: Pick<Drawing, "moves" | "clad">,
  strings: Strings,
): Promise<void> {
  const entry = entriesOf(definitions),
    by = new Map(definitions.map((d) => [d.owner, d]));
  for (const p of context.product.parts) {
    const d = must(by.get(p.key)),
      s = subjectOf(d);
    try {
      const made = plan(s, entry),
        file = generatedOf(context.work, p.key);
      checkStrings(strings, made);
      const exposes = await exposesOf(p.dir);
      const { reached, defers, gathers } = rulesFor(
        p.id,
        p.dir,
        s,
        made,
        rulesAt(file),
        exposes,
      );
      put(
        file,
        draw(
          drawingOf(
            context,
            definitions,
            {
              name: p.key,
              subject: s,
              plan: made,
              component: d,
              reached,
              defers,
              gathers,
            },
            file,
            exposes,
            asks,
          ),
        ),
      );
    } catch (e) {
      throw Error(`${p.id}/definition.ts：${(e as Error).message}`, {
        cause: e,
      });
    }
  }
}
/** UI と画面の描画を書く。どちらも一つの実体として、置いた側から同じように使える。 */
export async function lay(
  context: Context,
  definitions: readonly Definition[],
  asks: Pick<Drawing, "moves" | "clad">,
  strings: Strings,
): Promise<void> {
  const entry = placeable(context.product, definitions);
  for (const { id, dir, subject } of viewsOf(context.product)) {
    try {
      const made = plan(subject, entry),
        file = generatedOf(context.work, id);
      checkStrings(strings, made);
      // UI と画面の定義は、組み立てに使う一覧なども公開する。描画の入口からは公開しない。
      put(
        file,
        draw(
          drawingOf(
            context,
            definitions,
            {
              name: subject.name,
              subject,
              plan: made,
              ...rulesFor(id, dir, subject, made, rulesAt(file), []),
            },
            file,
            [],
            asks,
          ),
        ),
      );
    } catch (e) {
      throw Error(`${id}/definition.ts：${(e as Error).message}`, {
        cause: e,
      });
    }
  }
}
/** 構成の中で、名前のものを置くときに渡す値。 */
function placedIn(
  node: unknown,
  of: string,
): Readonly<Record<string, unknown>> | undefined {
  if (!node || typeof node !== "object") return;
  const n = node as { of?: unknown; props?: Record<string, unknown> };
  if (n.of === of) return n.props ?? {};
  for (const x of Object.values(node)) {
    const found = placedIn(x, of);
    if (found) return found;
  }
  return;
}
/** 見本の場面を、画面と同じ検査と生成で書く。定義の利用関係には数えない。 */
export async function show(
  context: Context,
  definitions: readonly Definition[],
  asks: Pick<Drawing, "moves" | "clad">,
): Promise<ReadonlySet<string>> {
  const { product } = context,
    { chain, screens, beside } = product,
    entry = placeable(product, definitions),
    uis = [...chain, ...beside.uis],
    // 自身と継承元の UI と、その部品・画面の見本だけを参照できる。
    sees = (ui: string): ReadonlySet<string> => {
      const at = uis.findIndex((u) => u.id === ui),
        ids = new Set([ui, ...uis.slice(0, at + 1).map((u) => u.id)]);
      return new Set([
        ...ids,
        ...[...product.parts, ...screens, ...beside.screens].flatMap((x) =>
          ids.has(x.ui) ? [x.id] : [],
        ),
      ]);
    },
    list = [
      ...product.parts.map((p) => ({
        id: p.id,
        dir: p.dir,
        of: p.key,
        sees: sees(p.ui),
      })),
      ...[...screens, ...beside.screens].map((s) => ({
        id: s.id,
        dir: s.dir,
        of: s.id,
        sees: sees(s.ui),
      })),
      ...chain.map((u) => ({
        id: u.id,
        dir: u.dir,
        of: u.id,
        sees: sees(u.id),
      })),
    ];
  return writeSamples(
    context,
    list,
    entry,
    (subject, file) => {
      const made = plan(subject, entry);
      put(
        file,
        draw(
          drawingOf(
            context,
            definitions,
            {
              name: subject.name,
              subject,
              plan: made,
              reached: made.reached,
              gathers: new Map(),
              defers: false,
            },
            file,
            [],
            asks,
          ),
        ),
      );
    },
    readingOf(
      new Map(
        [...uis, ...product.parts, ...screens, ...beside.screens].map(
          (x) => [x.id, x.dir] as const,
        ),
      ),
    ),
    (owner, id) => {
      const found = placedIn(
        viewsOf(product).find((v) => v.id === owner)?.subject.composition,
        id,
      );
      if (!found)
        throw Error(`見本が合わせる画面を置いていない ${owner} → ${id}`);
      return found;
    },
  );
}
