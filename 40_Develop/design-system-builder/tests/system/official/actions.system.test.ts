/**
 * @packageDocumentation
 * @responsibility 正式な定義の構成に書いた操作のうち、外への要求か確認につながるものが、一つも欠けずに画面遷移の図へ出ることを、抽出の仕組みを使わずに読んだ一覧と照らして確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 画面遷移の抽出の、正式な定義との照合
 * @boundary 子プロセスとリポジトリ内の一時領域。ブラウザー・通信は使わない
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import type { FlowBook } from "../../../src/build/flow.ts";
import type { Flow } from "../../../src/flow/model.ts";
import { area, clean, run } from "../../support/area.ts";
import {
  definitionsRoot,
  entriesOf,
  type Free,
  load,
  product,
} from "../../support/official.ts";

after(clean);
const { compositionsOf } = await load("registry/compositions"),
  { logical } = await load("registry/logical");
/** 構成に書いた操作。at は配置の名前、of は置いたもの、on は受け取る通知、to は呼ぶ処理・通知の名前。 */
type Written = { at: string; of: string; on: string; to: string };
/** 値の中から、操作で呼ぶ名前を集める。値の中に置いた配置の操作は、その配置の側で数える。 */
function calledIn(v: Free): readonly string[] {
  if (!v || typeof v !== "object") return [];
  if (Array.isArray(v)) return v.flatMap(calledIn);
  if (v.$ === "event") return [String(v.path).split(".")[0] ?? ""];
  if (typeof v.part === "string") return [];
  return Object.values(v).flatMap(calledIn);
}
function writtenIn(v: Free, seen: Set<object> = new Set()): readonly Written[] {
  if (!v || typeof v !== "object" || seen.has(v)) return [];
  seen.add(v);
  return [
    ...(typeof v.part === "string" && v.props
      ? entriesOf(v.props).flatMap(([on, x]) =>
          calledIn(x).map((to) => ({ at: v.id ?? v.part, of: v.of, on, to })),
        )
      : []),
    ...Object.values(v).flatMap((x) => writtenIn(x, seen)),
  ];
}
/** 本文の文字だけから、その処理が外への要求か確認へ届き得るかを見る。 */
function reaches(subject: Free, name: string): boolean {
  const outside = new Set(
      entriesOf(subject.inputs).flatMap(([k, x]) =>
        /^event\??$/.test(x?.type) ? [k] : [],
      ),
    ),
    done = new Set<string>(),
    look = (n: string): boolean => {
      if (outside.has(n)) return true;
      const m = subject.methods?.[n];
      if (!m || done.has(n)) return false;
      done.add(n);
      const body = String(m.run ?? m),
        words = new Set(body.match(/[A-Za-z_$][\w$]*/g));
      return (
        /\bask\(/.test(body) ||
        [...outside].some((k) => words.has(k)) ||
        Object.keys(subject.methods).some((k) => words.has(k) && look(k))
      );
    };
  return look(name);
}
/** 外へ渡す要求の名前。渡す先が画面でなければ、行き先に名前だけを持つ。 */
const askOf = (m: Flow["moves"][number]): string | undefined =>
  m.kind === "ask"
    ? (m.to.split("⇢")[1] ?? m.args?.[0]?.split("(")[0])
    : undefined;
/** 一つの配置で起きる移動の、操作の仕方と、外へ渡す要求の名前。 */
type Drawn = { on: Set<string>; asks: Set<string>; lost: boolean };
function drawnIn(id: string, flow: Flow): ReadonlyMap<string, Drawn> {
  const all = new Map<string, Drawn>(),
    of = (at: string): Drawn => {
      const k = at.slice(id.length + 1).split(/[/#]/)[0] ?? "",
        x = all.get(k) ?? { on: new Set(), asks: new Set(), lost: false };
      all.set(k, x);
      return x;
    };
  for (const m of flow.moves)
    for (const x of [m.by, ...(m.also ?? [])]) {
      of(x.at).on.add(x.event);
      const name = askOf(m);
      if (name) of(x.at).asks.add(name);
    }
  for (const x of flow.unresolved) of(x.at).lost = true;
  return all;
}
/** 操作のうち、図と照らす細かさ。部品の中で起きる操作は、部品の通知の名前では図に出ないため、要求の名前か、配置で照らす。 */
const finenessOf = (subject: Free, x: Written) =>
  x.of.startsWith("@")
    ? "操作"
    : /^event\??$/.test(subject.inputs?.[x.to]?.type)
      ? "要求"
      : "配置";
/** 照らす操作。画面から受け取る要求は、枠での続きの側で確かめる。 */
const askedIn = (subject: Free): readonly Written[] =>
  writtenIn(subject.composition).filter(
    (x) => !/^SCR-/.test(x.of) && reaches(subject, x.to),
  );
/** 図に出ていない操作。部品へ渡すだけで、その画面では起きないものも、理由付きの未解決として出る。 */
function missing(subject: Free, id: string, flow: Flow): readonly string[] {
  const drawn = drawnIn(id, flow);
  return [
    ...new Set(
      askedIn(subject)
        .filter((x) => {
          const d = drawn.get(x.at);
          if (!d) return true;
          if (d.lost) return false;
          const by = finenessOf(subject, x);
          return by === "操作"
            ? !d.on.has(x.on)
            : by === "要求" && !d.asks.has(x.to);
        })
        .map((x) => `${id}/${x.at} ${x.on} → ${x.to}`),
    ),
  ];
}
test("外への要求か確認につながる操作は、どれも図に出る", async (t) => {
  const at = area("actions"),
    r = await run([
      join(import.meta.dirname, "../../support/flow-of.ts"),
      definitionsRoot,
      "UI-000021",
      at,
    ]);
  assert.equal(r.code, 0, r.error);
  const { book } = JSON.parse(readFileSync(join(at, "flow.json"), "utf8")) as {
      book: FlowBook;
    },
    views = compositionsOf(product, logical.definitions).flatMap((c: Free) => {
      const flow = book.flows.find((f) => f.id === c.id);
      return c.kind !== "part" && flow ? [{ ...c, flow }] : [];
    });
  assert.equal(views.length, book.flows.length);
  assert.deepEqual(
    views.flatMap((v: Free) => missing(v.subject, v.id, v.flow)),
    [],
  );
  // 画面からの要求には、受け取る枠での続きがある。確認の取消だけは、待っていた移動をやめて終わる。
  const shell = views.find((v: Free) => v.kind === "ui"),
    placed = writtenIn(shell.subject.composition).filter((x) =>
      /^SCR-/.test(x.of),
    ),
    loose = placed.flatMap((x) => {
      const asks = (
        views.find((v: Free) => v.id === x.of).flow as Flow
      ).moves.filter(
        (m) =>
          m.kind === "ask" &&
          (m.to === `${x.of}⇢${x.on}` || m.args?.[0]?.startsWith(`${x.on}(`)),
      );
      return !reaches(shell.subject, x.to)
        ? []
        : !asks.length
          ? [`${x.of} ${x.on} 要求がない`]
          : asks
              .filter((m) => !m.relay?.length)
              .filter((m) => x.on !== "decideLeave" || m.args?.[1] !== "false")
              .map((m) => `${m.by.at} ${x.on} 続きがない`);
    });
  assert.ok(placed.length > 0);
  assert.deepEqual([...new Set(loose)], []);
  const fine = new Map<string, number>();
  for (const { subject } of views)
    for (const x of askedIn(subject)) {
      const k = finenessOf(subject, x);
      fine.set(k, (fine.get(k) ?? 0) + 1);
    }
  t.diagnostic(
    `照らした操作 ${[...fine].map(([k, n]) => `${k}で ${n}`).join("、")}`,
  );
  // 照らし方そのものも確かめる。図から一つの操作を除けば、必ず見つかる。
  for (const { subject, id, flow } of views)
    for (const one of askedIn(subject)) {
      const by = finenessOf(subject, one),
        rest = {
          ...flow,
          unresolved: [],
          moves: flow.moves.flatMap((m: Flow["moves"][number]) => {
            const ways = [m.by, ...(m.also ?? [])].filter(
              (x) =>
                x.at.slice(id.length + 1).split(/[/#]/)[0] !== one.at ||
                (by === "操作" && x.event !== one.on) ||
                (by === "要求" && askOf(m) !== one.to),
            );
            const [first, ...also] = ways;
            return first ? [{ ...m, by: { ...m.by, ...first }, also }] : [];
          }),
        };
      assert.ok(
        missing(subject, id, rest).includes(
          `${id}/${one.at} ${one.on} → ${one.to}`,
        ),
        `${id}/${one.at} ${one.on}`,
      );
    }
});
