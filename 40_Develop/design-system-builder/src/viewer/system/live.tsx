/**
 * 見本（JSON）の起動。
 *
 * @responsibility 置くたびに見本の値を持ち、変更の通知を次の公開入力へ書き戻し、選んだ応答条件の例を返す。部品・製品・操作の名前は知らない。登録のない要求は、成功にも拒否にもせず、見本の対象外として知らせる。
 * @trace ARCH-000003
 */
import {
  type ComponentType,
  createContext,
  type ReactNode,
  use,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { must } from "../../contracts/must.ts";
import {
  type Around,
  type Choices,
  caseOption,
  type Find,
  holds,
  type Json,
  type Meta,
  nextOf,
  type Patch,
  sameArgs,
  seenAs,
  type Usual,
  type ViewFile,
} from "../../contracts/sample.ts";
import { logical } from "../../registry/logical.ts";
import {
  type Sample,
  type Settings,
  type StateTable,
  type Target,
  ValueMeta,
  type Watch,
} from "./sample.tsx";
import {
  brands,
  EnvironmentContext,
  LocaleContext,
  useBrandAsset,
  useNarrow,
} from "./system.ts";
import { type Comparison, defined } from "./variants.tsx";

export type MadeResponse = {
  args?: readonly Json[];
  from?: Patch;
  returns?: Json;
  set?: Patch;
  again?: readonly Json[];
  /** 置く側が値をつないでいないため、この表示では使えない例。 */
  unfit?: true;
};
type Answers = Readonly<Record<string, readonly MadeResponse[]>>;
export type MadeScene = {
  scene: string;
  start: Patch;
  /** 通知の名前 → 答えを求めるか、書き戻す値の名前。 */
  events: Readonly<Record<string, { answers?: true; writes?: string }>>;
  responses: Answers;
  cases: Readonly<Record<string, Answers>>;
};
export type MadeAxis = {
  label: string;
  choices: Readonly<Record<string, Patch>>;
};
export type MadeTarget = {
  id: string;
  label: string;
  at?: Find;
  set: Readonly<Record<string, Patch>>;
  states?: readonly string[];
};
export type MadeStates = {
  own?: MadeScene;
  base?: Patch;
  variants: Readonly<Record<string, Patch>>;
  set: Readonly<Record<string, Patch>>;
  only?: readonly string[];
  at?: Find;
  targets?:
    | readonly MadeTarget[]
    | Readonly<Record<string, readonly MadeTarget[]>>;
  targetLabel?: string;
  focusDisabled?: true;
  openDisabled?: true;
  note?: string;
};
export type Made = {
  preview: MadeScene;
  options: Readonly<Record<string, Readonly<Record<string, Patch>>>>;
  when?: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  /** 選択肢 → 置く側が画面へ値をつないでいないため、この表示では試せない候補。 */
  unfit?: Readonly<Record<string, readonly string[]>>;
  /** 選択肢 → 候補 → 持ち込んだ画面。置く側の見本が自分で書いた候補は、持たない。 */
  origin?: Readonly<
    Record<string, Readonly<Record<string, readonly string[]>>>
  >;
  startWith?: Choices;
  resets?: Readonly<Record<string, Choices>>;
  card?: { own?: MadeScene; set: Patch; start?: Choices };
  comparison?: {
    own?: MadeScene;
    rows?: MadeAxis;
    columns?: MadeAxis;
    layout: "matrix" | "stacked";
    set: Patch;
    except?: readonly Choices[];
    meta?: Meta;
    standard?: Usual;
    note?: string;
  };
  states?: MadeStates;
  starts?: Readonly<Record<string, Patch>>;
  view: ViewFile;
};
export type Scenes = Readonly<
  Record<string, ComponentType<Record<string, unknown>>>
>;
/** 見本で起きたことの記録。drawn は、描いている途中の問い合わせ。 */
type Happened = {
  event: string;
  count: number;
  last: string;
  missed: Lack | false;
  drawn?: true;
};
/** 対象外の理由。none は例がない、other は今の表示データを前提にした例がない、away は置いた側が渡していない値を前提にした例しかない。 */
type Lack = "none" | "other" | "away";
/** 答えを求める操作に、使える応答例がない。成功・失敗・許可のどれも渡さずに、そこで処理を止める。 */
let halting = false;
function halt(): never {
  halting = true;
  queueMicrotask(() => {
    halting = false;
  });
  throw Error("見本の対象外");
}
if (typeof window !== "undefined")
  window.addEventListener("error", (e) => {
    // 対象外の知らせは画面で示す。実行時の失敗としては扱わない。file: で開くと例外の中身を読めないので、止めた直後かで見分ける。
    if (halting) e.preventDefault();
    halting = false;
  });
type Supplied = {
  key: string;
  all: Settings;
  given: Record<string, unknown>;
  fresh: readonly string[];
};
/** 選んだ値を、前に渡したものと比べて渡す。選び直した選択肢の値は、画面の側で変わっていても渡し直す。 */
export function suppliedOf(
  m: Made,
  all: Settings,
  was: Supplied | undefined,
  start: Patch = {},
): Supplied {
  const key = JSON.stringify([all, start]);
  if (was?.key === key) return was;
  const first = startOf(m);
  return {
    key,
    all,
    // 開始値は、置く画面を開くためのもの。利用者が最初の候補から選び直した値は、その上に重ねる。
    given: Object.assign(
      { ...valuesOf(m, all), ...start },
      ...Object.entries(m.options).map(([label, list]) =>
        shows(m, label, all) && all[label] !== first[label]
          ? list[all[label] ?? ""]
          : {},
      ),
    ),
    fresh: Object.entries(m.options).flatMap(([label, list]) =>
      was && was.all[label] !== all[label]
        ? Object.keys(list[all[label] ?? ""] ?? {})
        : [],
    ),
  };
}
/** 選んでいる応答条件。示さない条件では、どの例も使わない。 */
export const pickedOf = (m: Made, all: Settings): string | undefined =>
  shows(m, caseOption, all)
    ? (all[caseOption] ?? Object.keys(m.preview.cases)[0])
    : undefined;
/** 選んだ値から、公開入力を決める。 */
export function valuesOf(m: Made, picks: Choices): Record<string, unknown> {
  return Object.assign(
    { ...m.preview.start },
    ...Object.entries(m.options).map(([label, list]) =>
      shows(m, label, picks) ? (list[picks[label] ?? ""] ?? {}) : {},
    ),
  ) as Record<string, unknown>;
}
export const shows = (m: Made, label: string, picks: Choices): boolean =>
  Object.entries(m.when?.[label] ?? {}).every(([k, list]) =>
    list.includes(picks[k] ?? ""),
  );
/** 最初に選ばれている値。応答条件も、書いた順の先頭から始める。 */
export const startOf = (m: Made): Record<string, string> => ({
  ...Object.fromEntries(
    Object.keys(m.preview.cases)
      .slice(0, 1)
      .map((c) => [caseOption, c]),
  ),
  ...Object.fromEntries(
    Object.entries(m.options).map(([k, list]) => [
      k,
      must(Object.keys(list)[0]),
    ]),
  ),
  ...m.startWith,
});
const text = (x: unknown): string => {
  try {
    const s = typeof x === "string" ? x : (JSON.stringify(x) ?? "");
    return s.length > 80 ? `${s.slice(0, 79)}…` : s;
  } catch {
    return "";
  }
};
const Quiet = createContext(false);
/** 画面の見本を開いた側が受け持つこと。 */
export type Hosted = {
  viewing: Around;
  /** 応答例のない要求が起きた。なくなれば undefined。 */
  missed: (text: string | undefined) => void;
  /** 同じ見本を、条件を足して別に開く。 */
  again: (details: readonly { key: string; value: string }[]) => void;
};
export const Hosting = createContext<Hosted | undefined>(undefined);
const whyNot = (x: Happened): string =>
  x.missed === "away"
    ? "への応答例は、この表示では使えません。「画面だけ」の表示で試せます。表示中のデータと入力は、そのままです。"
    : x.missed === "other"
      ? "への応答例は、いまの表示データでは使えません。見本を初期化すると試せます。表示中のデータと入力は、そのままです。"
      : "への応答例はありません。表示中のデータと入力は、そのままです。";
const lackOf = (x: Happened): string =>
  `見本の対象外：${x.event}${x.last && `（${x.last}）`} ${whyNot(x)}`;
/** 描いている途中に呼ばれたか。context は、描いている間だけ読める。 */
const rendering = (): boolean => {
  try {
    use(Quiet);
    return true;
  } catch {
    return false;
  }
};
/** 起きたことの知らせ。対象外の要求は、画面のデータを変えずに、ここだけで示す。 */
function Told({ list }: { list: ReadonlyMap<string, Happened> }) {
  const [last] = [...list].reverse(),
    missed = [...list].filter(([, x]) => x.missed);
  if (!last) return null;
  return (
    <div className="sample-told" role="status">
      {missed.map(([k, x]) => (
        <p key={k} data-missed>
          <b>見本の対象外</b> {x.event}
          {x.last && `（${x.last}）`} {whyNot(x)}
        </p>
      ))}
      {!last[1].missed && (
        <p>
          <b>操作の通知</b> {last[1].event}
          {last[1].last && `（${last[1].last}）`} {last[1].count} 回
        </p>
      )}
    </div>
  );
}
/** 一つの場面。値は置くたびに別に持つ。given が変わると、変わった項目と、選び直した選択肢の値（fresh）だけを同じ場面へ渡す。 */
export function Live({
  scene: m,
  scenes,
  given,
  fresh,
  condition,
  watch,
}: {
  scene: MadeScene;
  scenes: Scenes;
  given: Readonly<Record<string, unknown>>;
  fresh?: readonly string[] | undefined;
  condition?: string | undefined;
  /** 値が変わったことを受け取る。 */
  watch?: ((values: Readonly<Record<string, unknown>>) => void) | undefined;
}) {
  const quiet = useContext(Quiet),
    host = useContext(Hosting),
    [values, set] = useState(given),
    [seen, see] = useState(given),
    [told, tell] = useState<ReadonlyMap<string, Happened>>(new Map()),
    // 描く前に続けて届いた要求も、直前の応答で変わった値に照らす。
    latest = useRef(given),
    happened = useRef(told),
    // 描いている途中の問い合わせ。通知の名前 → 対象外だったもの。描き終えてから、まとめて知らせる。
    asked = useRef<Map<string, Map<string, Happened>> | undefined>(undefined);
  if (seen !== given) {
    const changed = Object.keys({ ...seen, ...given }).filter(
      (k) => fresh?.includes(k) || !sameArgs([seen[k]], [given[k]]),
    );
    see(given);
    if (changed.length) {
      latest.current = {
        ...latest.current,
        ...Object.fromEntries(changed.map((k) => [k, given[k]])),
      };
      set(latest.current);
    }
  }
  const note = (list: ReadonlyMap<string, Happened>) => {
    happened.current = list;
    tell(list);
  };
  const said = (args: readonly unknown[]) =>
    args.map(text).filter(Boolean).join("・");
  const record = (
    event: string,
    args: readonly unknown[],
    missed: Lack | false,
  ) => {
    const next = new Map(happened.current),
      was = next.get(event);
    next.delete(event);
    next.set(event, {
      event,
      count: (was?.count ?? 0) + 1,
      last: said(args),
      missed,
    });
    note(next);
  };
  /** 例のある要求へ替わったので、前の知らせを消す。 */
  const forget = (event: string) => {
    if (!happened.current.get(event)?.missed) return;
    const next = new Map(happened.current);
    next.delete(event);
    note(next);
  };
  /** 描いている途中の問い合わせを覚える。前と違うときだけ知らせ直し、同じなら描き直さない。 */
  const ask = (event: string, args: readonly unknown[], missed?: Lack) => {
    let list = asked.current;
    if (!list) {
      list = asked.current = new Map();
      queueMicrotask(() => {
        const all = asked.current ?? new Map<string, Map<string, Happened>>();
        asked.current = undefined;
        const next = new Map(happened.current);
        let changed = false;
        for (const [name, now] of all) {
          const was = [...next].filter(([, x]) => x.drawn && x.event === name);
          if (was.length === now.size && was.every(([k]) => now.has(k)))
            continue;
          changed = true;
          for (const [k] of was) next.delete(k);
          for (const [k, x] of now) next.set(k, x);
        }
        if (changed) note(next);
      });
    }
    const now = list.get(event) ?? new Map<string, Happened>(),
      last = said(args);
    list.set(event, now);
    if (missed)
      now.set(JSON.stringify([event, last, missed]), {
        event,
        count: 1,
        last,
        missed,
        drawn: true,
      });
  };
  const Scene = must(scenes[m.scene]);
  const answer = (event: string, args: readonly unknown[]): unknown => {
    const e = must(m.events[event]),
      drawing = rendering(),
      now = drawing ? values : latest.current,
      like = (a: Answers | undefined) =>
        (a?.[event] ?? []).filter((x) => !x.args || sameArgs(x.args, args)),
      chosen = like(m.cases[condition ?? ""]),
      // 選んだ応答条件に当たる例があれば、前提が合わなくても共通の例へは移らない。
      fit = chosen.length ? chosen : like(m.responses),
      candidate = fit.find((x) => !x.unfit && (!x.from || holds(x.from, now))),
      known =
        !!m.responses[event] ||
        Object.values(m.cases).some((c) => Object.hasOwn(c, event)),
      whys: string[] = [],
      made = Object.fromEntries(
        Object.entries(candidate?.set ?? {}).map(([k, v]) => [
          k,
          nextOf(
            now[k],
            v,
            args,
            (why) => whys.push(why),
            (of) => now[of],
          ),
        ]),
      ),
      // 今の値に合わない変更を含む例は、一部だけ変えずに、使えない例とする。
      found = whys.length ? undefined : candidate,
      next: Record<string, unknown> = {
        ...(e.writes ? { [e.writes]: args[0] } : {}),
        ...(found ? made : {}),
      },
      missed: Lack | undefined =
        !found && (e.answers || (known && !e.writes))
          ? !fit.length
            ? "none"
            : fit.every((x) => x.unfit)
              ? "away"
              : "other"
          : undefined;
    if (drawing) {
      // 描いている途中に止めると画面が壊れるので、答えなしのまま返す。値も変えない。
      ask(event, args, missed);
      return found?.returns;
    }
    if (missed) {
      record(event, args, missed);
      if (e.answers) halt();
    } else if (!found && !e.writes) record(event, args, false);
    else forget(event);
    if (Object.keys(next).length) {
      latest.current = { ...latest.current, ...next };
      set(latest.current);
    }
    if (found?.again && host)
      host.again(
        found.again.flatMap((x) => {
          const told = (v: unknown): unknown => {
            const at = v as { $?: string; at: number } | null;
            return at?.$ === "raised" ? args[at.at] : v;
          };
          const { key, value } = x as { key?: string; value?: unknown };
          return (
            key === undefined ? told(x) : { key, value: told(value) }
          ) as { key: string; value: string }[];
        }),
      );
    return found?.returns;
  };
  const handlers = useRef<Record<string, (...args: unknown[]) => unknown>>({}),
    now = useRef(answer);
  now.current = answer;
  const { logo, image, name } = useBrandAsset(),
    narrow = useNarrow(),
    { brand, theme } = useContext(EnvironmentContext),
    locale = useContext(LocaleContext),
    viewing = host?.viewing,
    // 知らせの記録だけで描き直すときは、渡す値を作り直さない。作り直すと、値の変化を待つ処理がまた動く。
    shown = useMemo(
      () =>
        seenAs(values, {
          narrow,
          brand,
          theme,
          themes: Object.entries(brands[brand]?.themes ?? {}).map(
            ([id, t]) => ({
              id,
              name: t.name,
            }),
          ),
          locale,
          ...viewing,
          logo,
          image,
          brandName: name,
        }) as Readonly<Record<string, unknown>>,
      [values, narrow, brand, theme, locale, viewing, logo, image, name],
    ),
    lack = [...told].filter(([, x]) => x.missed).at(-1),
    missed = lack && lackOf(lack[1]);
  useEffect(() => host?.missed(missed), [missed, host]);
  useEffect(() => watch?.(values), [values, watch]);
  for (const k of Object.keys(m.events))
    handlers.current[k] ??= (...args) => now.current(k, args);
  return (
    <>
      <Scene {...shown} {...handlers.current} />
      {!quiet && !host && <Told list={told} />}
    </>
  );
}
const Still = ({ children }: { children: ReactNode }) => (
  <Quiet.Provider value={true}>{children}</Quiet.Provider>
);
const cases = (m: Made) => Object.keys(m.preview.cases);
/** Variant の value が、by のどの種類と同じ値を指すか。 */
const usualOf =
  (owner: string, { value, by }: Usual) =>
  (variant: string, kind: string): boolean => {
    const slots = logical.definitions.find((d) => d.owner === owner)
        ? logical.nodes.get(`${owner}.${variant}`)?.slots
        : undefined,
      own = Object.values(slots?.get(value)?.cells ?? {})[0];
    return (
      own !== undefined &&
      JSON.stringify(own) === JSON.stringify(slots?.get(by)?.cells[kind])
    );
  };
/** 比較の軸。Variant の行は名前で、ほかは比べる項目として示す。 */
function comparisonOf(m: Made, scenes: Scenes, owner: string): Comparison {
  const c = must(m.comparison),
    { rows, columns, meta, standard } = c,
    usual = standard && usualOf(owner, standard),
    variant = rows?.label === "Variant",
    ids = (a: MadeAxis | undefined) => Object.keys(a?.choices ?? {}),
    // 比べる軸が見本の選択肢なら、その組を選んだ姿を基にする。最初に選ばれている値を、ほかの列・行へ残さない。
    base = (r: string, k: string) =>
      c.own
        ? c.own.start
        : valuesOf(m, {
            ...startOf(m),
            ...(rows ? { [rows.label]: r } : {}),
            ...(columns ? { [columns.label]: k } : {}),
          }),
    out = (r: string, k: string) =>
      c.except?.some((x) =>
        Object.entries(x).every(
          ([label, v]) =>
            (label === rows?.label && v === r) ||
            (label === columns?.label && v === k),
        ),
      );
  return {
    layout: c.layout,
    interactive: !!m.view.interactive,
    note: c.note,
    ...(rows && !variant ? { targetLabel: rows.label } : {}),
    rows: rows
      ? ids(rows).map((id) =>
          c.layout === "stacked" || variant
            ? {
                id,
                label: id,
                ...(meta
                  ? {
                      note: <ValueMeta owner={owner} variant={id} {...meta} />,
                    }
                  : {}),
              }
            : { id, label: "Primary", target: id },
        )
      : [{ id: "", label: "Primary" }],
    columns: columns && {
      label: columns.label,
      values: ids(columns).map((id) => ({ id, label: id })),
    },
    ...(usual ? { standard: (r, k) => usual(r.id, k.id) } : {}),
    render: (r, k) =>
      out(r.id, k.id) ? null : (
        <Still>
          <Live
            scene={c.own ?? m.preview}
            scenes={scenes}
            given={{
              ...base(r.id, k.id),
              ...c.set,
              ...rows?.choices[r.id],
              ...columns?.choices[k.id],
            }}
          />
        </Still>
      ),
  };
}
function statesOf(m: Made, scenes: Scenes, owner: string): StateTable {
  const s = must(m.states),
    { variants, states } = defined(owner),
    list = Object.keys(s.variants).length ? Object.keys(s.variants) : variants,
    shaped = (v: string, state: string) =>
      [...states(v)].some((x) => x.startsWith(state)),
    targetsIn = (v: string): readonly MadeTarget[] | undefined =>
      Array.isArray(s.targets)
        ? (s.targets as readonly MadeTarget[])
        : (s.targets as Readonly<Record<string, readonly MadeTarget[]>>)?.[v],
    setsIn = (v: string, target: string | undefined) =>
      targetsIn(v)?.find((t) => t.id === target)?.set ?? {},
    has = (v: string, sets: Readonly<Record<string, Patch>>, state: string) =>
      // 定義に固有の見た目を持つ Variant があれば、その Variant だけを対象にする。どれにもなければ、値の違いを全 Variant で比べる。
      Object.hasOwn(sets, state) &&
      (shaped(v, state) || !variants.some((x) => shaped(x, state))),
    base = s.own ? s.own.start : { ...valuesOf(m, startOf(m)), ...s.base };
  return {
    rows: (list.length ? list : ["Primary"]).map((v) => ({
      id: v,
      label: v,
      variant: v,
    })),
    selectable: variants.some((v) => shaped(v, "Selected"))
      ? list.filter((v) => has(v, s.set, "Selected"))
      : Object.hasOwn(s.set, "Selected") && "native",
    expandable: list.filter((v) => has(v, s.set, "Expanded")),
    native: ["Disabled", "ReadOnly", "Invalid"].filter(
      (k) =>
        Object.hasOwn(s.set, k) ||
        [s.targets ?? []]
          .flatMap((t) => (Array.isArray(t) ? t : Object.values(t).flat()))
          .some((t) => Object.hasOwn((t as MadeTarget).set, k)),
    ),
    ...(s.only ? { states: s.only } : {}),
    ...(s.note ? { note: s.note } : {}),
    ...(s.targetLabel ? { targetLabel: s.targetLabel } : {}),
    ...(s.focusDisabled ? { focusDisabled: true } : {}),
    ...(s.openDisabled ? { openDisabled: true } : {}),
    ...(s.at ? { scope: () => s.at, ring: () => s.at } : {}),
    ...(s.targets
      ? {
          targets: (v: string): readonly Target[] =>
            (targetsIn(v) ?? [{ id: "", label: "—", set: {} }]).map((t) => ({
              id: t.id,
              label: t.label,
              select: Object.hasOwn(t.set, "Selected"),
              expand: Object.hasOwn(t.set, "Expanded"),
              ...(t.at ? { scope: t.at, ring: t.at } : {}),
              ...(t.states ? { states: t.states } : {}),
            })),
        }
      : {}),
    draw: (v, on, _option, _row, state, open, target) => {
      const own = setsIn(v, target),
        bare = state?.replace(/^Selected(?=.)/, "") ?? "Default",
        of = (k: string, yes: boolean | undefined) =>
          yes ? { ...s.set[k], ...own[k] } : {};
      return (
        <Still>
          <Live
            scene={s.own ?? m.preview}
            scenes={scenes}
            given={{
              ...base,
              ...(s.own || !m.options.Variant ? {} : { variant: v }),
              ...s.variants[v],
              ...own.Default,
              ...of("Selected", on),
              ...of("Expanded", open),
              ...(/^(Disabled|ReadOnly|Invalid)$/.test(bare)
                ? of(bare, true)
                : {}),
            }}
          />
        </Still>
      );
    },
  };
}
/** 登録された JSON の見本を、閲覧画面の見本にする。 */
export function sampleOf(m: Made, scenes: Scenes, owner: string): Sample {
  const conditions = cases(m),
    lists = Object.fromEntries(
      Object.entries(m.options).map(([k, x]) => [k, Object.keys(x)]),
    ),
    options = {
      ...lists,
      ...(conditions.length ? { [caseOption]: conditions } : {}),
    };
  return {
    ...(Object.keys(options).length ? { options } : {}),
    when: Object.fromEntries(
      Object.keys(m.when ?? {}).map((k) => [
        k,
        (c: Settings) => shows(m, k, c),
      ]),
    ),
    start: startOf(m),
    live: true,
    ...(m.resets ? { resets: m.resets } : {}),
    Preview: ({ c }) => <Preview made={m} scenes={scenes} picks={c} />,
    Place: ({ c, set, watch }) => (
      <Preview made={m} scenes={scenes} picks={c} set={set} watch={watch} />
    ),
    Card: () => (
      <Still>
        <Live
          scene={m.card?.own ?? m.preview}
          scenes={scenes}
          condition={conditions[0]}
          given={
            m.card?.own
              ? m.card.own.start
              : {
                  ...valuesOf(m, { ...startOf(m), ...m.card?.start }),
                  ...m.card?.set,
                }
          }
        />
      </Still>
    ),
    ...(m.comparison
      ? { comparison: () => comparisonOf(m, scenes, owner) }
      : {}),
    ...(m.states ? { states: statesOf(m, scenes, owner) } : {}),
    ...(m.view.width === undefined ? {} : { width: m.view.width }),
    ...(m.view.wide ? { wide: true } : {}),
    ...(m.view.stacked ? { stacked: true } : {}),
    ...(m.view.interactive ? { interactive: true } : {}),
    ...(m.view.previewOnly ? { previewOnly: true } : {}),
    ...(m.view.inline ? { inline: m.view.inline } : {}),
    ...(m.view.hint ? { hint: () => must(m.view.hint) } : {}),
  };
}
function Preview({
  made,
  scenes,
  picks,
  set,
  watch,
}: {
  made: Made;
  scenes: Scenes;
  picks: Settings;
  set?: Patch | undefined;
  watch?: Watch | undefined;
}) {
  const all = { ...startOf(made), ...picks },
    kept = useRef<Supplied>(undefined),
    now = suppliedOf(made, all, kept.current, set),
    // いまの値に、すべて当たる選択肢。
    told = useMemo(
      () =>
        watch &&
        ((values: Readonly<Record<string, unknown>>) =>
          watch(
            values,
            Object.fromEntries(
              Object.entries(made.options).flatMap(([label, list]) => {
                const [hit] = Object.entries(list).filter(([, x]) =>
                  Object.entries(x).every(([k, v]) =>
                    sameArgs([values[k]], [v]),
                  ),
                );
                return hit ? [[label, hit[0]]] : [];
              }),
            ),
          )),
      [watch, made],
    );
  kept.current = now;
  return (
    <Live
      scene={made.preview}
      scenes={scenes}
      given={now.given}
      fresh={now.fresh}
      condition={pickedOf(made, all)}
      watch={told}
    />
  );
}
