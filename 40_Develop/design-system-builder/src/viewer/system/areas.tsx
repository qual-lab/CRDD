/**
 * 画面の領域の案内。
 *
 * @responsibility 代表の場面を操作できる形で置き、領域の番号・説明・部品との関係を示す。領域・場面・部品の名前は、案内の JSON から受け取るだけにする。
 * @trace ARCH-000003
 */
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import type { Area, Tour as TourFile } from "../../contracts/guide.ts";
import { must } from "../../contracts/must.ts";
import type { Choices } from "../../contracts/sample.ts";
import { useAxes } from "./axes.tsx";
import { guide, scenes } from "./guide.ts";
import { type Hosted, Hosting } from "./live.tsx";
import { Fit, Marks, Placed, sizeOf } from "./placed.tsx";
import { pages, partLink, rootPath } from "./product.tsx";
import { Slot, type Watch } from "./sample.tsx";
import { BrandScope, brands, type Mode, useBrand } from "./system.ts";

const areas = guide.areas ?? [],
  query = new URLSearchParams(location.search);
/** 同じ見本を別のタブで開いたときの、始めの選択。 */
const opened: Choices = (() => {
  try {
    return JSON.parse(query.get("sample") ?? "{}") as Choices;
  } catch {
    return {};
  }
})();
/** ページごとに、選んだものを覚える。 */
function useRemember(key: string, choices: readonly string[], initial: string) {
  const name = `guide:${location.pathname}:${key}`,
    [state, set] = useState(() => {
      try {
        const v = sessionStorage.getItem(name);
        return v !== null && choices.includes(v) ? v : initial;
      } catch {
        return initial;
      }
    }),
    keep = useCallback(
      (v: string) => {
        set(v);
        try {
          sessionStorage.setItem(name, v);
        } catch {}
      },
      [name],
    );
  return [state, keep] as const;
}
const same = (a: Choices, b: Choices) =>
  Object.keys({ ...a, ...b }).every((k) => a[k] === b[k]);
/** 操作できる場面。中で選び替えたことは watch へ、別に開く操作は選んだ条件を足して伝える。 */
function Scene({
  file,
  mode,
  picks,
  watch,
  narrow,
  actual = false,
  area,
}: {
  file: TourFile;
  mode: Mode;
  picks: Choices;
  watch: (c: Choices) => void;
  narrow: boolean;
  actual?: boolean;
  area?: Area | undefined;
}) {
  const brand = useBrand(),
    themes = must(brands[brand]).themes,
    [chosen, choose] = useState<string>(mode),
    [lack, missed] = useState<string>(),
    theme = (themes[chosen] ? chosen : mode) as Mode,
    n = area ? areas.indexOf(area) + 1 : 0,
    { theme: held } = file,
    told = useCallback<Watch>(
      (values, c) => {
        if (held) choose(String(values[held]));
        watch(c);
      },
      [held, watch],
    ),
    host = useMemo(
      (): Hosted => ({
        viewing: {
          brand,
          theme,
          themes: Object.entries(themes).map(([id, t]) => ({
            id,
            name: t.name,
          })),
          locale: document.documentElement.lang,
          narrow,
        },
        missed,
        again: () => {
          const next = new URL(location.pathname, location.href);
          next.searchParams.set("brand", brand);
          next.searchParams.set("theme", theme);
          next.searchParams.set("sample", JSON.stringify(picks));
          next.hash = "example";
          window.open(next.href, "_blank", "noopener");
        },
      }),
      [brand, theme, themes, narrow, picks],
    );
  return (
    <>
      <Fit
        {...sizeOf(narrow)}
        actual={actual}
        over={(at) =>
          area && (
            <Marks root={at} list={[{ key: String(n), at: area.at ?? [] }]} />
          )
        }
      >
        <BrandScope id={brand} theme={theme}>
          <div
            className="system stage-scene"
            data-brand={brand}
            data-mode={theme}
          >
            <Hosting.Provider value={host}>
              <Placed
                use={{ scene: file.scene }}
                c={{
                  ...picks,
                  [file.narrow.option]: narrow
                    ? file.narrow.small
                    : file.narrow.wide,
                }}
                {...(held ? { set: { [held]: mode } } : {})}
                watch={told}
              />
            </Hosting.Provider>
            {area?.overlay && (
              <div className="stage-overlay" data-pin={n}>
                {area.overlay}
              </div>
            )}
          </div>
        </BrandScope>
      </Fit>
      {lack && (
        <p className="sample-told" role="status">
          {lack}
        </p>
      )}
    </>
  );
}
const areaPage = (id: string | undefined) =>
  id && pages.find((p) => p.id === id)?.path;
function Tour({ file, mode }: { file: TourFile; mode: Mode }) {
  const { options = {} } = must(scenes[file.scene]),
    screens = must(options[file.screen]),
    [screen, jump] = useRemember(
      "layout",
      screens,
      opened[file.screen] ?? must(screens[0]),
    ),
    [active, pick] = useRemember(
      "pin",
      areas.map((a) => a.id),
      areas.find((a) => !a.when)?.id ?? "",
    ),
    [picks, setPicks] = useState<Choices>(() => ({
      ...opened,
      [file.screen]: opened[file.screen] ?? screen,
    })),
    [structure, set] = useState(location.hash === "#structure"),
    [actual, resize] = useState(false),
    [narrow, phone] = useState(false),
    now = picks[file.screen] ?? screen,
    shown = areas.filter((a) =>
      Object.entries(a.when ?? {}).every(
        ([k, list]) =>
          k !== file.screen || (list as readonly string[]).includes(now),
      ),
    ),
    at = shown.find((a) => a.id === active) ?? must(shown[0]),
    n = areas.indexOf(at) + 1,
    map = areaPage(file.map),
    change = useCallback((c: Choices) => {
      setPicks((p) => (same(p, { ...p, ...c }) ? p : { ...p, ...c }));
    }, []),
    watch = useCallback(
      (c: Choices) => {
        // 幅は閲覧側の操作だけが決める。
        const { [file.narrow.option]: _width, ...rest } = c;
        change(rest);
      },
      [change, file.narrow.option],
    ),
    point = (id: string) => {
      const a = areas.find((x) => x.id === id);
      if (!a) return;
      pick(id);
      set(true);
      const next = narrow ? a.show?.narrow : a.show?.wide;
      if (next) change(next);
    };
  useEffect(() => jump(now), [now, jump]);
  const { decisions } = file,
    points = useMemo(() => {
      const list = decisions ? document.getElementById(decisions) : null;
      return (id: string) =>
        list?.querySelector(`[data-area="${id}"] p`)?.textContent ?? "";
    }, [decisions]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 操作のたびに、そのときの幅で示す
  useLayoutEffect(() => {
    const list = decisions ? document.getElementById(decisions) : null,
      show = (e: Event) => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>(
          "button[data-area]",
        );
        if (!b) return;
        point(must(b.dataset.area));
        document.getElementById("example")?.scrollIntoView({ block: "start" });
      };
    list?.addEventListener("click", show);
    return () => list?.removeEventListener("click", show);
  }, [decisions, narrow]);
  const controls = (
    <div className="guide-bar">
      {!file.plain && (
        <label>
          {file.screen}{" "}
          <select
            value={now}
            onChange={(e) => change({ [file.screen]: e.target.value })}
          >
            {screens.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      )}
      <button
        type="button"
        aria-pressed={structure}
        onClick={() => set(!structure)}
      >
        {structure ? "完成イメージ" : "構造を表示"}
      </button>
      <button
        type="button"
        aria-pressed={actual}
        onClick={() => resize(!actual)}
      >
        {actual ? "全体を表示" : "原寸で確認"}
      </button>
      {file.toggles?.map((x) => {
        const on = picks[x.option] === x.on;
        return (
          <button
            type="button"
            key={x.option}
            aria-pressed={on}
            onClick={() => change({ [x.option]: on ? x.off : x.on })}
          >
            {x.on}
          </button>
        );
      })}
      <button
        type="button"
        aria-pressed={narrow}
        onClick={() => phone(!narrow)}
      >
        {narrow ? "PC幅" : "狭幅で操作"}
      </button>
    </div>
  );
  return (
    <div id="example">
      {!file.plain && controls}
      <Scene
        file={file}
        mode={mode}
        picks={picks}
        watch={watch}
        narrow={narrow}
        actual={actual}
        area={structure ? at : undefined}
      />
      {file.plain && controls}
      <p>{file.note}</p>
      <div className="guide-bar">
        {shown.map((a) => (
          <button
            type="button"
            key={a.id}
            aria-pressed={structure && a === at}
            onClick={() => point(a.id)}
          >
            {areas.indexOf(a) + 1}　{a.label}
          </button>
        ))}
      </div>
      <div className="pin-caption" aria-live="polite">
        <strong>
          {n} ／ {at.name}
        </strong>
        {"　"}
        {decisions ? points(at.id) : at.text}{" "}
        {structure && narrow && "非表示の領域は「PC幅」で確認できます。"}
        <div>
          {[...at.parts, ...at.examples].map(partLink)}
          {map && (
            <a href={`${rootPath}${map}#area-${at.id}`}>構成図で見る →</a>
          )}
        </div>
      </div>
    </div>
  );
}
/** 狭い幅の実物。広い幅の見本と独立に操作できる。 */
function Small({ file, mode }: { file: TourFile; mode: Mode }) {
  const [picks, set] = useState<Choices>({}),
    watch = useCallback((c: Choices) => {
      set((p) => (same(p, c) ? p : c));
    }, []);
  return (
    <div className="narrow-sample">
      <Scene
        file={file}
        mode={mode}
        picks={picks}
        watch={watch}
        narrow
        actual
      />
    </div>
  );
}
export function TourPage({ file }: { file: TourFile }) {
  const { b, t, valid } = useAxes();
  return valid ? (
    <BrandScope id={b} theme={t}>
      <Tour file={file} mode={t} />
      {file.slot && (
        <Slot name={file.slot}>
          <Small file={file} mode={t} />
        </Slot>
      )}
    </BrandScope>
  ) : (
    <p>利用できるブランドとテーマがありません。</p>
  );
}
/** 部品が使う部品。構成・継承・機能の共有を、一度ずつ並べる。 */
const uses = (id: string) => [
  ...new Set(pages.find((n) => n.id === id)?.relations?.map((r) => r.id) ?? []),
];
/** 領域から、選べる部品とその直接の利用関係をたどる図。 */
export function AreaMap() {
  const ids = areas.map((a) => a.id),
    [active, pick] = useRemember(
      "area",
      ids,
      areas.find((a) => !a.when)?.id ?? "",
    ),
    at = areas.find((a) => a.id === active);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 開いたときの位置だけを読む
  useLayoutEffect(() => {
    const id = location.hash.slice(1).replace(/^area-/, "");
    if (ids.includes(id)) pick(id);
  }, []);
  return (
    <>
      <p className="guide-legend">
        ▣ 画面の領域　→ 選べる枠・主領域・重ねる部品と選ぶ理由（併用可）　◇
        枠・主領域の部品が構成部品として直接使う部品　·
        領域に置く代表部品は、それらの構成部品とは別の候補です。
      </p>
      <div className="route-head">
        <b>画面の領域</b>
        <b>使う部品と選ぶ理由</b>
        <b>直接の利用関係（構成部品）</b>
      </div>
      <div className="route-map">
        {areas.map((a, i) => (
          <div
            key={a.id}
            id={`area-${a.id}`}
            data-active={a === at}
            style={{ "--rows": a.parts.length + 1 } as CSSProperties}
          >
            <button
              type="button"
              aria-pressed={a === at}
              onClick={() => {
                pick(a.id);
                history.replaceState(history.state, "", `#area-${a.id}`);
                window.dispatchEvent(
                  new CustomEvent("sample-anchor", {
                    detail: `area-${a.id}`,
                  }),
                );
              }}
            >
              {i + 1}　{a.label}
              <small>▣ {a.name}</small>
            </button>
            {a.parts.map((p) => {
              const inside = uses(p);
              return (
                <div className="route-pair" key={p}>
                  <div className="route-reason">
                    <span>→ {partLink(p)}</span>
                    <small>{pages.find((n) => n.id === p)?.lead}</small>
                  </div>
                  <div className="route-uses">
                    ◇{" "}
                    {inside.length ? (
                      inside.map(partLink)
                    ) : (
                      <small>構成部品の記載なし</small>
                    )}
                  </div>
                </div>
              );
            })}
            <div className="route-examples">
              <b>領域に置く代表部品</b>
              {a.examples.map(partLink)}
            </div>
          </div>
        ))}
      </div>
      {at && (
        <p aria-live="polite">
          <b>{at.name}</b>　{at.text}
        </p>
      )}
    </>
  );
}
