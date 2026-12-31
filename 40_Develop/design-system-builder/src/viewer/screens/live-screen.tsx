/**
 * 画面の見本（JSON）の、閲覧画面とのやり取り。
 *
 * @responsibility 選んだ表示データと応答条件を、画面を作り直さずに渡し、始めの状態へ戻す操作と未保存の有無を閲覧画面へ伝える。画面・操作・データの名前は、見本の JSON から受け取るだけにする。
 * @trace ARCH-000003
 */

import type { Str } from "@crdd/design/web";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type Around,
  caseOption,
  type Json,
  type Patch,
} from "../../contracts/sample.ts";
import {
  type Hosted,
  Hosting,
  Live,
  type Made,
  pickedOf,
  type Scenes,
  shows,
  startOf,
  suppliedOf,
} from "../system/live.tsx";
import {
  openAgain,
  requested,
  type ScreenAxis,
  type ScreenSample,
  useNarrow,
  useSampleHost,
} from "../system/opening.ts";
import { brands } from "../system/system.ts";
import { answerOf } from "./seen.ts";

/** 全画面で開いたときの知らせの場所。画面の中身には重ねるだけで、配置を変えない。 */
const corner: CSSProperties = {
  position: "fixed",
  insetInlineEnd: 16,
  insetBlockEnd: 16,
  zIndex: 9,
  maxInlineSize: 420,
  margin: 0,
  padding: "8px 12px",
  border: "1px solid",
  background: "Canvas",
  color: "CanvasText",
  font: "13px/1.5 sans-serif",
};
const token = (s: string, i: number) =>
  /^[A-Za-z0-9_-]{1,48}$/.test(s) ? s : `v${i}`;
type Axis = ScreenAxis & {
  option: string;
  ids: Readonly<Record<string, string>>;
};
const idOf = (a: Axis, all: Readonly<Record<string, string>>): string =>
  Object.keys(a.ids).find((k) => a.ids[k] === all[a.option]) ?? "";
/** 見る画面で選べる候補。ほかの画面が持ち込んだ候補は、出しても画面が変わらないので外す。最初の値と、いまの値は残す。 */
const offered = (
  made: Made,
  a: Axis,
  of: string | undefined,
  kept: readonly Readonly<Record<string, string>>[],
): readonly string[] =>
  Object.entries(a.ids).flatMap(([k, c]) => {
    const from = made.origin?.[a.option]?.[c];
    return !of ||
      !from ||
      from.includes(of) ||
      kept.some((x) => x[a.option] === c)
      ? [k]
      : [];
  });
/** 選べる条件。URL と閲覧画面とのやり取りでは、短い名前を使う。 */
function axesOf(made: Made): readonly Axis[] {
  const { address = {}, names = {}, begin = [] } = made.view,
    cases = Object.keys(made.preview.cases);
  return Object.entries({
    ...Object.fromEntries(
      Object.entries(made.options).map(([k, x]) => [k, Object.keys(x)]),
    ),
    ...(cases.length ? { [caseOption]: cases } : {}),
  }).map(([option, list], i) => ({
    option,
    key: address[option] ?? token(option, i),
    label: option,
    live: !begin.includes(option),
    ids: Object.fromEntries(list.map((c, n) => [token(c, n), c])),
    choices: Object.fromEntries(
      list.map((c, n) => [
        token(c, n),
        (names[option]?.[c] ?? c) as string | Str,
      ]),
    ),
  }));
}
/** 未保存の有無を答える、対象の画面と公開の処理の名前。 */
export type Asks = { id: string; method: string };
/** JSON の見本を、画面の見本の起動へ登録する。 */
export function screenOf(
  made: Made,
  scenes: Scenes,
  asks: Asks | undefined,
): ScreenSample {
  const axes = axesOf(made);
  return {
    axes,
    ...(made.starts ? { starts: made.starts } : {}),
    View: ({ start, of }) => (
      <Screen
        made={made}
        scenes={scenes}
        axes={axes}
        asks={asks}
        start={start as Patch}
        of={of}
      />
    ),
  };
}
function Screen({
  made,
  scenes,
  axes,
  asks,
  start,
  of,
}: {
  made: Made;
  scenes: Scenes;
  axes: readonly Axis[];
  asks: Asks | undefined;
  start: Patch;
  of: string | undefined;
}) {
  const [picks, setPicks] = useState(() => {
      const query = new URLSearchParams(location.search);
      return {
        ...startOf(made),
        ...Object.fromEntries(
          axes.flatMap((a) => {
            const c = a.ids[query.get(a.key) ?? ""];
            return c === undefined ? [] : [[a.option, c]];
          }),
        ),
      };
    }),
    first = useRef(picks),
    now = useRef(picks),
    [turn, again] = useState(0),
    [missed, setMissed] = useState<string>(),
    narrow = useNarrow(),
    told = useRef<string | undefined>(undefined);
  now.current = picks;
  const off = axes.flatMap((a) => {
      const c = picks[a.option] ?? "";
      // 最初の値は、置く側の開始値で描いている。選び直したときだけ知らせる。
      return c !== startOf(made)[a.option] &&
        made.unfit?.[a.option]?.includes(c)
        ? [
            `見本の対象外：${a.label}「${c}」は、この表示では試せません。画面を置く側が、この条件の値を渡していません。「画面だけ」では確かめられます。`,
          ]
        : [];
    })[0],
    lack = off ?? missed;
  told.current = lack;
  const unsaved = useCallback(
      () =>
        asks ? answerOf(asks.id, asks.method).some((x) => x === true) : false,
      [asks],
    ),
    say = useCallback((text: string | undefined) => {
      setMissed(text);
    }, []);
  useSampleHost({
    unsaved,
    hint: () => told.current,
    fields: () =>
      axes
        .filter((a) => a.live && shows(made, a.option, now.current))
        .map((a) => ({
          ...a,
          list: offered(made, a, of, [first.current, now.current]),
        }))
        // 選べる候補が一つなら、選ぶ意味がない。
        .filter((a) => a.list.length > 1)
        .map((a) => ({
          id: a.key,
          label: a.label,
          value: idOf(a, now.current),
          base: idOf(a, first.current),
          options: Object.fromEntries(a.list.map((k) => [k, k])),
          local: [],
        })),
    apply: (values) => {
      now.current = {
        ...now.current,
        ...Object.fromEntries(
          axes.flatMap((a) => {
            const c = a.ids[values[a.key] ?? ""];
            return c === undefined ? [] : [[a.option, c]];
          }),
        ),
      };
      setPicks(now.current);
    },
    reset: () => {
      say(undefined);
      again((n) => n + 1);
    },
  });
  const { brand, theme, locale } = requested(),
    viewing = useMemo<Around>(
      () => ({
        brand,
        theme,
        themes: Object.entries(brands[brand]?.themes ?? {}).map(([id, x]) => ({
          id,
          name: x.name,
        })) as Json,
        locale: locale ?? "",
        narrow,
      }),
      [brand, theme, locale, narrow],
    ),
    host = useMemo<Hosted>(
      () => ({
        viewing,
        missed: say,
        again: (details) =>
          openAgain([
            ...axes.map((a) => ({ key: a.key, value: idOf(a, now.current) })),
            ...details,
          ]),
      }),
      [viewing, axes, say],
    ),
    given = useRef<ReturnType<typeof suppliedOf>>(undefined);
  given.current = suppliedOf(made, picks, given.current, start);
  useEffect(() => {
    if (window === parent || !lack) return;
    // 知らせは、枠の外の閲覧画面が示す。いま変わったことだけを伝える。
    document.dispatchEvent(new Event("change"));
  }, [lack]);
  return (
    <Hosting.Provider value={host}>
      <Live
        key={turn}
        scene={made.preview}
        scenes={scenes}
        given={given.current.given}
        fresh={given.current.fresh}
        condition={pickedOf(made, picks)}
      />
      {window === parent && lack && (
        <p role="status" style={corner}>
          {lack}
        </p>
      )}
    </Hosting.Provider>
  );
}
