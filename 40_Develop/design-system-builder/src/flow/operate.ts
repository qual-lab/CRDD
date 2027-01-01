/**
 * 操作で起きること。
 *
 * @responsibility 操作に結んだ処理を、部品・画面の公開の処理と通知をまたいで一度だけたどり、状態の書込み・外への要求・焦点の移動へ直す。行き先の判定は持たない。
 * @trace ARCH-000003
 */
import { askingNames } from "../contracts/asking.ts";
import { must } from "../contracts/must.ts";
import {
  conditionsOf,
  type Instance,
  type Placed,
  type Tree,
} from "./place.ts";
import type { Step } from "./read.ts";
import {
  prior,
  priorIn,
  confirmed,
  referredAs,
  raisedAt,
  and,
  choose,
  fieldOf,
  Known,
  keysOf,
  lit,
  make,
  member,
  not,
  nothing,
  object,
  open,
  or,
  placedIn,
  possible,
  put,
  readsOf,
  reduce,
  same,
  type Term,
  tagOf,
  widest,
  truthOf,
  valued,
  someIn,
} from "./term.ts";

type Common = {
  when: readonly Term[];
  /** 通った、画面・UI の処理。 */
  via: readonly string[];
  /** 離れる前の確認を通ってから起きるか。 */
  guarded: boolean;
  /** 部品の公開の処理へ、一つだけ渡した名前。 */
  entry?: { inst: Instance; key: Term };
  /** 表示が替わった後に起きることの、替わった後の値で確かめる条件。 */
  later?: readonly Term[];
};
export type Effect = Common &
  (
    | { kind: "write"; state: string; value: Term }
    | { kind: "notice"; name: string; args: readonly Term[] }
    /** 置いた画面が出す確認。 */
    | { kind: "issue"; at: Placed; message: string }
    /** 領域への焦点と送り。 */
    | { kind: "focus"; at: Placed; method: string }
    /** 公開の処理に名前を渡す、本文の中の節への送り。 */
    | { kind: "section"; at: Placed; of: string; key: Term }
    /** 置いた画面の公開の処理。中で開くものは、その画面の側で求める。 */
    | { kind: "enter"; view: string; method: string; args: readonly Term[] }
    /** リンクの移る先を開く。 */
    | { kind: "link"; to: Term }
    /** 確かめるために待たせた処理を続ける。 */
    | { kind: "resume"; rule: string }
    | { kind: "lost"; reason: string }
  );
const stateOf = (inst: Instance, name: string): string =>
  inst.at ? `${inst.path}.${name}` : name;
/** 処理をまたぐ深さと、一つの操作で起きることの数の上限。循環で止まらないようにする。 */
const deepest = 30,
  most = 4_000,
  tooMany = `起きることが ${most} を超え、続きを読まない`;

export type Operator = {
  /** 操作に結んだ値を行う。said は、確認の答えの名前を受け取る。 */
  run: (
    handler: Term,
    raised: readonly Term[],
    known: readonly Term[],
    said?: (answer: string) => void,
  ) => readonly Effect[];
  /** 置いたものの公開の処理を、名前で行う。 */
  enter: (
    inst: Instance,
    name: string,
    args: readonly Term[],
    known: readonly Term[],
  ) => readonly Effect[];
};
export function operator(tree: Tree): Operator {
  let into: Effect[] = [],
    known: readonly Term[] = [],
    tell: ((answer: string) => void) | undefined,
    /** 組み立てていない、置いた画面の中の部品を呼んだか。 */
    inner = false,
    /** 本文に入った数。何も起こさない処理の鎖も数える。 */
    entered = 0,
    stopped = false;
  const lost = (reason: string, at: Common) =>
    into.push({ kind: "lost", reason, ...at });
  /** 数の上限に当たれば、続きを読まない。示すのは一度だけにする。 */
  const full = (at: Common): boolean => {
    if (into.length < most && entered < most) return false;
    if (!stopped) {
      stopped = true;
      lost(tooMany, at);
    }
    return true;
  };
  const add = (e: Effect): void => {
    if (full(e)) return;
    const k = new Known(known);
    for (const x of e.when) k.add(x);
    if (!k.dead) into.push(e);
  };
  const further = (at: Common, when: readonly Term[]): Common | undefined => {
    const more = when.filter((x) => truthOf(x) !== true);
    if (more.some((x) => truthOf(x) === false)) return undefined;
    return more.length ? { ...at, when: [...at.when, ...more] } : at;
  };
  function handle(
    handler: Term,
    raised: readonly Term[],
    at: Common,
    depth: number,
  ): void {
    const x = valued(handler);
    if (depth > deepest) {
      lost("処理のつながりが深すぎる", at);
      return;
    }
    if (full(at)) return;
    if (x.op === "choose") {
      const [test, a, b] = x.of as readonly [Term, Term, Term],
        yes = further(at, [test]),
        no = further(at, [not(test)]);
      if (yes) handle(a, raised, yes, depth);
      if (no) handle(b, raised, no, depth);
      return;
    }
    if (x.op === "act") {
      if (x.name === "sequence") {
        for (const y of x.of) handle(y, raised, at, depth);
        return;
      }
      const [f, ...args] = x.of,
        to = new Map(raised.map((v, i) => [referredAs(raisedAt(i)), v])),
        given = x.name.endsWith(" args") ? args.map((v) => put(v, to)) : raised;
      if (tell)
        for (const v of given.map(reduce)) {
          const answer = v.op === "object" && fieldOf(v, "answer");
          if (answer && answer.op === "lit") tell(String(answer.value));
        }
      handle(must(f), given, at, depth + 1);
      return;
    }
    if (x.op === "method") {
      const [path = "", name = ""] = x.name.split("\n"),
        inst = tree.instance(path);
      if (inst && name.includes(".")) {
        // 構成に「配置.処理」と書いた、置いたものの公開の処理。
        const [spot = "", method = ""] = name.split(".");
        for (const p of tree.at(inst, spot))
          if (x.of.every((k, i) => p.keys[i] === reduce(k).value)) {
            const seen = further(at, conditionsOf(p));
            if (seen) call(p, method, raised, seen, depth + 1);
          }
      } else if (inst) named(inst, name, raised, at, depth + 1);
      else lost(`処理 ${name} の持ち主`, at);
      return;
    }
    const body = x.op === "get" ? open(x) : undefined;
    if (body) handle(body, raised, at, depth + 1);
    else if (x.op !== "lit" || x.value) lost(`行うこと ${tagOf(x)}`, at);
  }
  /** 定義の中の名前（処理か通知）を行う。 */
  function named(
    inst: Instance,
    name: string,
    args: readonly Term[],
    at: Common,
    depth: number,
  ): void {
    const { subject, reading, kind } = inst.unit,
      { asking } = subject,
      spec = subject.methods?.[name],
      [key] = args,
      here: Common =
        kind !== "part"
          ? {
              ...at,
              via: [...at.via, name],
              // 操作から直に呼んでも、離れる前の確認を通る。規則そのものを読むときは、確認の後を示す。
              ...(depth && asking?.through?.method === name
                ? { guarded: true }
                : {}),
            }
          : args.length === 1 &&
              key &&
              spec &&
              "public" in spec &&
              spec.public &&
              /^text\??$/.test(String(spec.args?.[0]))
            ? { ...at, entry: { inst, key: reduce(key) } }
            : at;
    if (!Object.hasOwn(subject.methods ?? {}, name)) {
      if (inst.at) handle(inst.props[name] ?? nothing(), args, at, depth + 1);
      else add({ kind: "notice", name, args, ...at });
      return;
    }
    if (asking?.waits && name === askingNames.settle) {
      settle(inst, args[0] ?? nothing(), at, depth);
      return;
    }
    if (asking?.through && name === askingNames.decideLeave) {
      const go = further(at, [args[1] ?? nothing()]);
      if (go) add({ kind: "resume", rule: asking.through.method, ...go });
      return;
    }
    if (asking?.guard && name === askingNames.confirmLeave) {
      issue(inst, asking.guard.ask, undefined, at);
      return;
    }
    const m = reading.method(name);
    if (!m) {
      lost(`処理 ${name} の本文`, at);
      return;
    }
    steps(
      inst,
      m.steps,
      new Map(m.params.map((p, i) => [`arg ${p}`, args[i] ?? nothing()])),
      here,
      depth,
    );
  }
  function issue(
    inst: Instance,
    message: string,
    args: Term | undefined,
    at: Common,
  ): void {
    if (inst.at) {
      add({ kind: "issue", at: inst.at, message, ...at });
      return;
    }
    const { space } = must(inst.unit.subject.asking);
    add({
      kind: "write",
      state: askingNames.request,
      value: object([
        ["kind", lit(`${space}.${message}`)],
        ["args", args ?? make("arg", "確認の内容")],
      ]),
      ...at,
    });
  }
  /** 待っている確認への答え。 */
  function settle(
    inst: Instance,
    answer: Term,
    at: Common,
    depth: number,
  ): void {
    const { asking } = inst.unit.subject,
      { answers, guard, space } = must(asking),
      state = stateOf(inst, askingNames.request),
      request = make("state", state),
      said = fieldOf(reduce(answer), "answer") ?? member(answer, "answer"),
      agreed = same(said, lit("confirm"));
    for (const k of [...Object.keys(answers), ...(guard ? [guard.ask] : [])]) {
      const is = same(member(request, "kind"), lit(`${space}.${k}`)),
        found = inst.unit.reading.confirm(k),
        args = member(request, "args"),
        given = new Map([[referredAs(confirmed()), args]]),
        yes = further(at, [is, agreed]),
        /** 対象が変わった間や、今は行えない間の同意は、確認を残す。 */
        still = (found?.must ?? []).map((t) => put(tree.into(inst, t), given)),
        here = further(at, [is]);
      if (here)
        add({
          kind: "write",
          state,
          value: nothing(),
          ...here,
          when: still.length
            ? [...here.when, choose(agreed, and(still), lit(true))]
            : here.when,
        });
      if (!here) continue;
      if (k === guard?.ask)
        named(
          inst,
          askingNames.decideLeave,
          [member(args, "turn"), agreed],
          here,
          depth + 1,
        );
      else if (yes && found) {
        const go = further(yes, still);
        if (go) steps(inst, found.steps, given, go, depth + 1);
      }
    }
  }
  function steps(
    inst: Instance,
    list: readonly Step[],
    args: ReadonlyMap<string, Term>,
    at: Common,
    depth: number,
  ): void {
    entered += 1;
    if (depth > deepest) {
      lost("処理のつながりが深すぎる", at);
      return;
    }
    const { subject, kind, reading } = inst.unit,
      own = new Map(args),
      seen = new Map<Term, Term>();
    for (const s of list) {
      if (full(at)) return;
      const to = (t: Term): Term => {
          const x = tree.into(inst, t);
          for (const r of readsOf(x)) {
            const state = priorIn(r);
            if (state !== undefined) own.set(r, prior(stateOf(inst, state)));
          }
          return put(x, own, seen);
        },
        now: Term[] = [],
        later: Term[] = [];
      for (const t of s.when) {
        // 置いたものがあるかは、呼ぶ先を配置から探して決める。
        if (s.kind === "call" && handlesOf(t)) continue;
        const x = to(t),
          is = standing(inst, x);
        // 表示が替わった後に呼んだ処理の中では、置いたものも、替わった後のものになる。
        (is && (is.later || at.later) ? later : now).push(is?.when ?? x);
      }
      const before = further(at, now),
        near =
          before && (s.later || later.length)
            ? { ...before, later: [...(before.later ?? []), ...later] }
            : before;
      if (!near) continue;
      const here: Common =
          kind === "part"
            ? near
            : { ...near, via: [...near.via, ...s.through.slice(1)] },
        given = s.args.map(to);
      switch (s.kind) {
        case "write":
          add({
            kind: "write",
            state: stateOf(inst, s.name),
            value: given[0] ?? nothing(),
            ...here,
          });
          break;
        case "notice":
          named(inst, s.name, given, here, depth + 1);
          break;
        case "ask":
          issue(inst, s.name, given[0], here);
          break;
        case "guarded": {
          const m = must(reading.method(s.name));
          steps(
            inst,
            m.steps,
            new Map(m.params.map((p, i) => [`arg ${p}`, must(given[i])])),
            { ...here, guarded: true, via: [...here.via, s.name] },
            depth + 1,
          );
          break;
        }
        case "invoke": {
          const act = reduce(to(must(s.callee)));
          if (runs(act)) handle(act, given, here, depth + 1);
          else if (!(act.op === "lit" && !act.value))
            if (inst.at)
              lost(`受け取った処理 ${s.name} の中身を読めない`, here);
            else add({ kind: "notice", name: s.name, args: given, ...here });
          break;
        }
        case "call":
          if (subject.composition)
            for (const c of spots(inst, to(must(s.callee)), here)) {
              const elem = "view" in c.at ? c.at.view.at : c.at,
                of = s.when.map(handlesOf).find((x) => x),
                seen = of && elem ? conditionsOf(elem) : [],
                common =
                  of && (of.later || at.later)
                    ? {
                        ...c.common,
                        later: [...(c.common.later ?? []), ...seen],
                      }
                    : further(c.common, seen);
              if (common)
                call(c.at, s.name.replace("?", ""), given, common, depth + 1);
            }
      }
    }
  }
  /** 行える値か。 */
  const runs = (raw: Term): boolean => {
    const t = valued(raw),
      sides = t.op === "choose" ? t.of.slice(1).map(valued) : [];
    return (
      /^(?:act|method)$/.test(t.op) ||
      (sides.some(runs) &&
        sides.every((y) => runs(y) || (y.op === "lit" && !y.value)))
    );
  };
  type Spot = {
    at: Placed | { view: Instance; name: string; keyed: boolean };
    common: Common;
  };
  /** 置いたものを指すだけの式か。ない場合の代わりを並べた式を含む。 */
  const handlesOf = (t: Term): { later: boolean } | undefined => {
    if (t.op !== "fallback" && t.op !== "or") return placedIn(t);
    const all = t.of.map(handlesOf);
    return all.every((x) => !!x) ? all[0] : undefined;
  };
  /** 契約に対応する配置と、並びの先頭になる条件。同時に見えないものは、互いを除かない。 */
  const supporting = (
    inst: Instance,
    pact: string,
  ): readonly { at: Placed; when: Term }[] => {
    const before: Term[] = [];
    return tree.supporting(inst, pact).map((at) => {
      const own = and(conditionsOf(at)),
        ahead = before.filter((x) => possible([own, x]));
      before.push(own);
      return { at, when: and([own, ...ahead.map(not)]) };
    });
  };
  /** 置いたものがあるかだけで決まる条件を、見える条件へ直す。 */
  type Standing = { when: Term; later: boolean } | undefined;
  function standing(
    inst: Instance,
    t: Term,
    seen: Map<Term, Standing> = new Map(),
  ): Standing {
    if (!seen.has(t)) seen.set(t, standingOf(inst, t, seen));
    return seen.get(t);
  }
  function standingOf(
    inst: Instance,
    t: Term,
    seen: Map<Term, Standing>,
  ): Standing {
    const [a, b] = t.of;
    if (t.op === "not" || t.op === "present") {
      const x = standing(inst, must(a), seen);
      return x && { ...x, when: t.op === "not" ? not(x.when) : x.when };
    }
    if ((t.op === "and" || t.op === "or") && a && b) {
      const [x, y] = [standing(inst, a, seen), standing(inst, b, seen)];
      return x && y && x.later === y.later
        ? { ...x, when: (t.op === "and" ? and : or)([x.when, y.when]) }
        : undefined;
    }
    const of = placedIn(t),
      first = t.op === "index" && a?.op === "member";
    if (!of || (inst.at && inst.unit.kind !== "part")) return undefined;
    const list =
      of.from === "supporters"
        ? first
          ? tree.supporting(inst, of.name)
          : []
        : t.op === "member" && a?.op === "prop"
          ? tree.at(inst, of.name)
          : [];
    // 対応する配置が一つもなければ、置かれることはない。
    const none = of.from === "supporters" && first && !list.length;
    // 項目ごとに置くものは、どの一件かで変わる。
    return (list.length || none) &&
      list.every((e) => e.keys.length === (inst.at?.keys.length ?? 0))
      ? { when: or(list.map((e) => and(conditionsOf(e)))), later: of.later }
      : undefined;
  }
  /** 置いた部品を指す所を含むか。 */
  const holds = (t: Term): boolean => someIn(t, (x) => !!placedIn(x));
  /** 処理が指す、置いた部品。 */
  function spots(inst: Instance, callee: Term, at: Common): readonly Spot[] {
    let looked = 0;
    const found: Spot[] = [],
      look = (t: Term, common: Common | undefined, key?: Term): void => {
        if (!common) return;
        looked += 1;
        if (looked > widest) {
          if (looked === widest + 1)
            lost(`処理を呼ぶ相手の選び方が ${widest} 通りを超える`, at);
          return;
        }
        if (t.op === "choose") {
          const [test, a, b] = t.of as readonly [Term, Term, Term];
          look(a, further(common, [test]), key);
          look(b, further(common, [not(test)]), key);
        } else if (t.op === "and" || t.op === "or") {
          const [a, b] = t.of as readonly [Term, Term];
          if (t.op === "or") look(a, common, key);
          look(b, further(common, [t.op === "and" ? a : not(a)]), key);
        } else if (t.op === "fallback")
          for (const x of t.of) look(x, common, key);
        else if (t.op === "call") look(must(t.of[0]), common, t.of[1]);
        else if (t.op === "member" && t.of[0]?.op === "prop") {
          const name = t.name.replace("?", "");
          if (placedIn(t)?.from === "supporters") {
            if (inst.at && inst.unit.kind !== "part") {
              lost(`契約 ${name} に対応する、置いた画面の中の配置`, common);
              return;
            }
            for (const x of supporting(inst, name)) {
              const own =
                placedIn(t)?.later || common.later
                  ? { ...common, later: [...(common.later ?? []), x.when] }
                  : further(common, [x.when]);
              if (own) found.push({ at: x.at, common: own });
            }
            return;
          }
          const all = tree.at(inst, name),
            want = key && reduce(key),
            text = want?.op === "lit" ? tagOf(want) : undefined,
            own = all.filter(
              (p) =>
                text === undefined ||
                p.keys.at(-1) === text ||
                p.keys.at(-1) === "*",
            );
          // 置いた画面の中は、組み立てていない。
          if (!all.length && inst.at && inst.unit.kind !== "part")
            found.push({
              at: { view: inst, name, keyed: key !== undefined },
              common,
            });
          for (const p of own) found.push({ at: p, common });
        } else if (t.op === "index" && reduce(must(t.of[0])).op === "object") {
          // 名前の表から選ぶ。
          const table = reduce(must(t.of[0])),
            by = must(t.of[1]);
          for (const k of keysOf(table)) {
            const to = fieldOf(table, k);
            if (to) look(to, further(common, [same(by, lit(k))]), key);
          }
        } else if (/^(?:member|index|item)$/.test(t.op))
          look(must(t.of[0]), common, key);
        else if (t.op !== "prop" && holds(t))
          lost(`処理を呼ぶ相手 ${tagOf(t)}`, common);
      };
    look(must(callee.of[0]), at);
    return found;
  }
  function call(
    p: Spot["at"],
    method: string,
    args: readonly Term[],
    at: Common,
    depth: number,
  ): void {
    if (depth > deepest) {
      lost("処理のつながりが深すぎる", at);
      return;
    }
    if ("view" in p) {
      // 置いた画面の中は、組み立てていない。名前を渡す処理だけを、節への送りとする。
      const key = args[0] && reduce(args[0]),
        { view } = p;
      if (
        view.at &&
        !regional.test(method) &&
        key &&
        (key.op !== "lit" || typeof key.value === "string")
      )
        add({ kind: "section", at: view.at, of: view.unit.id, key, ...at });
      inner = true;
      return;
    }
    // 前に置いていないものは、呼んでも何も起きない。
    if (p.made && p.made.unit.kind !== "part")
      enter(p.made, method, args, at, depth);
    else if (p.made) named(p.made, method, args, at, depth + 1);
    else if (p.role === "Navigation" && method === "visit")
      add({ kind: "link", to: args[0] ?? nothing(), ...at });
    else if (method === "dismiss")
      handle(p.props.onDismiss ?? nothing(), [], at, depth + 1);
    else {
      const key = p.keys.at(-1),
        { entry } = at;
      if (entry && key !== undefined && p.inst === entry.inst) {
        // 渡した名前が条件で分かれるときは、この節になる条件を付ける。
        const own = key === "*" ? undefined : p.keyed,
          near = own ? further(at, [same(entry.key, own)]) : at;
        if (near)
          add({
            kind: "section",
            at: p,
            of: entry.inst.path,
            key: own ?? entry.key,
            ...near,
          });
      } else add({ kind: "focus", at: p, method, ...at });
    }
  }
  /** 置いた画面の公開の処理。中の状態を書くか、確認を出すか、中の部品を呼ぶときは、その画面の側でも求める。 */
  function enter(
    view: Instance,
    method: string,
    args: readonly Term[],
    at: Common,
    depth: number,
  ): void {
    const from = into.length,
      outer = inner;
    inner = false;
    named(view, method, args, at, depth + 1);
    if (
      inner ||
      into
        .slice(from)
        .some(
          (x) =>
            x.kind === "issue" ||
            (x.kind === "write" && x.state.startsWith(`${view.path}.`)),
        )
    )
      add({ kind: "enter", view: view.unit.id, method, args, ...at });
    inner = outer;
  }
  const collect = (
    given: readonly Term[],
    act: (at: Common) => void,
  ): readonly Effect[] => {
    into = [];
    entered = 0;
    stopped = false;
    known = given;
    act({ when: [], via: [], guarded: false });
    return into;
  };
  return {
    run: (handler, raised, given, said) => {
      tell = said;
      try {
        return collect(given, (at) => handle(handler, raised, at, 0));
      } finally {
        tell = undefined;
      }
    },
    enter: (inst, name, args, given) =>
      collect(given, (at) => named(inst, name, args, at, 0)),
  };
}
/** 組み込みの領域の処理。 */
const regional =
  /^(?:focus|enter|pick|showPicked|reveal|holds|selectAll|scroll\w*)$/;
