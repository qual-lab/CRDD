/**
 * どの製品にもある案内のページ。
 *
 * @responsibility 場面は UI が登録した代表の見本（Stage）を使い、部品・製品の名前を持たない。
 * @trace ARCH-000003
 */

import { useLayoutEffect, useState } from "react";
import { must } from "../../contracts/must.ts";
import { useAxes } from "./axes.tsx";
import { guide } from "./guide.ts";
import { Placed, Stage } from "./placed.tsx";
import { pages, rootPath } from "./product.tsx";
import { Slot } from "./sample.tsx";
import {
  BrandScope,
  brands,
  defaultBrand,
  defaultMode,
  entries,
  iconKeys,
  type Mode,
  useBrand,
} from "./system.ts";

function useSmall() {
  const [small, resize] = useState(
    () => matchMedia("(max-width:540px)").matches,
  );
  useLayoutEffect(() => {
    const mq = matchMedia("(max-width:540px)"),
      change = () => resize(mq.matches);
    mq.addEventListener("change", change);
    return () => mq.removeEventListener("change", change);
  }, []);
  return small;
}
/** ブランドごとの素材・書体・テーマの所在。Brand & Theme と構造の両方で使う。 */
function BrandAssets() {
  return (
    <div className="matrix gl-table">
      <table>
        <thead>
          <tr>
            <th>ブランド</th>
            <th>素材</th>
            <th>書体</th>
            <th>図柄の差替え</th>
            <th>テーマと Token の所在</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(brands).map(([id, b]) => (
            <tr key={id}>
              <th scope="row">
                {b.name}
                <br />
                <small>{id}</small>
                {b.reason && (
                  <>
                    <br />
                    <small>{b.reason}</small>
                  </>
                )}
              </th>
              <td>
                <code>{b.logo}</code>
                <br />
                <code>{b.image}</code>
              </td>
              <td>{b.family[0]}</td>
              <td>
                {Object.keys(b.icons).length} 件 ／ 共通図柄 {iconKeys.length}{" "}
                件
              </td>
              <td>
                <ul className="gl-plain">
                  {Object.entries(b.themes).map(([t, x]) => (
                    <li key={t}>
                      {x.name}
                      <small>
                        {" "}
                        ·{" "}
                        <code>
                          Brands/{id}/Themes/{t}.tokens.json
                        </code>
                        {t === b.defaultTheme ? " · 既定" : ""}
                      </small>
                    </li>
                  ))}
                </ul>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Counts() {
  const owners = new Set(entries.map((e) => e.owner)),
    states = entries.filter((e) => e.state).length;
  const themes = Object.values(brands).reduce(
    (n, b) => n + Object.keys(b.themes).length,
    0,
  );
  return (
    <p className="gl-counts" role="status">
      現在の定義：部品の Token {entries.length} 件（状態つき {states}{" "}
      件）、Token を持つ部品 {owners.size} 種、ブランド{" "}
      {Object.keys(brands).length} 件、テーマ {themes} 件。
    </p>
  );
}
export function Structure() {
  return (
    <>
      <Slot name="counts">
        <Counts />
      </Slot>
      <Slot name="assets">
        <BrandAssets />
      </Slot>
    </>
  );
}
/** 案内の入口。代表の場面だけを実物で示し、読み方の表は本文が持つ。 */
export function Home() {
  const b = defaultBrand,
    t = (brands[b]?.defaultTheme ?? defaultMode) as Mode,
    { hero } = guide,
    to = pages.find((p) => p.id === hero?.link?.page);
  return hero ? (
    <figure className="gl-hero">
      <div inert>
        <BrandScope id={b} theme={t}>
          <Stage mode={t} />
        </BrandScope>
      </div>
      <figcaption>
        {hero.caption}
        {hero.link && to && (
          <>
            <a href={rootPath + to.path}>{hero.link.text}</a>
            {hero.link.after}
          </>
        )}
        （{brands[b]?.name} ／ {brands[b]?.themes[t]?.name}）
      </figcaption>
    </figure>
  ) : null;
}
/** 一つの場面に重なる、ブランド・テーマ・共通の担当範囲を示す。 */
function Layers({ mode, small }: { mode: Mode; small: boolean }) {
  const [mark, highlight] = useState(0),
    { layers: x, hero } = guide,
    notes = x ? [x.lead, x.brand, x.theme, x.common] : [],
    { brand = [], theme = [], common = [] } = hero?.marks ?? {},
    marked = [undefined, brand, theme, common][mark];
  return (
    <>
      <div className="guide-bar axis-key">
        {["ブランド", "テーマ", "共通"].map((v, i) => (
          <button
            type="button"
            key={v}
            aria-pressed={mark === i + 1}
            onClick={() => highlight(i + 1)}
          >
            {v}
          </button>
        ))}
        <button type="button" onClick={() => highlight(0)}>
          強調を解除
        </button>
      </div>
      <p aria-live="polite">
        {notes[mark] && `${notes[mark]}　`}
        輪郭は担当範囲です。値の変更箇所ではありません。
      </p>
      <div className="brand-scenes">
        <article>
          <div inert>
            <Stage narrow={small} mode={mode} marked={marked} />
          </div>
        </article>
      </div>
    </>
  );
}
function ThemeTour() {
  const brand = useBrand(),
    options = must(brands[brand]).themes;
  const [big, enlarge] = useState<Mode | null>(null);
  return (
    <div className="theme-scenes">
      {(Object.keys(options) as Mode[]).map((id) => (
        <article id={id} key={id} className={id === big ? "big" : ""}>
          <h2>{must(options[id]).name}</h2>
          <div inert>
            <BrandScope id={brand} theme={id}>
              <Stage mode={id} />
            </BrandScope>
          </div>
          <div className="guide-bar">
            <button
              type="button"
              aria-pressed={id === big}
              onClick={() => enlarge(id === big ? null : id)}
            >
              {id === big ? "縮小" : "大きく表示"}
            </button>
            <a href={`${rootPath}Tokens/semantic.html`}>割当と差分 →</a>
          </div>
        </article>
      ))}
    </div>
  );
}
/** ブランドの識別を一枚で示す札。 */
function Badge({ id }: { id: string }) {
  const b = must(brands[id]),
    { badge } = guide;
  return (
    badge && (
      <BrandScope id={id} theme={b.defaultTheme}>
        <div
          className="system brand-ex"
          data-brand={id}
          data-mode={b.defaultTheme}
        >
          <Placed use={badge.use} />
          <div>
            <i className="brand-key" /> {b.mark}
            {"　"}
            {(b.icons as Readonly<Record<string, string>>)[badge.icon]
              ? "ブランド別の図柄"
              : "共通の図柄を使用"}
            {`　${b.family[0]}`}
          </div>
        </div>
      </BrandScope>
    )
  );
}
/** ブランドとテーマ：重なり・ブランド別テーマ群・テーマ一覧・素材を一つの軸で読む。 */
export function BrandGuidePage() {
  const { bar, b, t, valid } = useAxes(),
    small = useSmall();
  return (
    <>
      {bar}
      <Slot name="layers">
        {valid && (
          <BrandScope id={b} theme={t}>
            <Layers mode={t} small={small} />
          </BrandScope>
        )}
      </Slot>
      <Slot name="brands">
        <div className="brand-scenes grid">
          {Object.entries(brands)
            .filter(([, x]) => !x.reason)
            .map(([id, x]) => (
              <article key={id}>
                <h3>{x.name}</h3>
                <Badge id={id} />
                <ul className="gl-plain">
                  {Object.entries(x.themes).map(([k, v]) => (
                    <li key={k}>
                      <a href={`#${k}`}>{v.name}</a>
                      {k === x.defaultTheme ? "（既定）" : ""}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
        </div>
      </Slot>
      <Slot name="themes">
        {valid && (
          <BrandScope id={b} theme={t}>
            <ThemeTour />
          </BrandScope>
        )}
      </Slot>
      <Slot name="assets">
        <BrandAssets />
      </Slot>
    </>
  );
}
const axisHash = {
  single: "single",
  theme: "theme",
  brand: "brand-compare",
} as const;
/** 見え方の比較：画面・データ・幅を固定し、比べる軸だけを変える。 */
export function Comparisons() {
  const start = location.hash.slice(1);
  const initialAxis =
    start === "theme"
      ? "theme"
      : start === "brand-compare"
        ? "brand"
        : "single";
  const { bar, rows, actual, valid } = useAxes({ compare: true, initialAxis });
  const small = useSmall();
  useLayoutEffect(() => {
    const id = axisHash[actual];
    if (location.hash.slice(1) !== id && (location.hash || actual !== "single"))
      history.replaceState(history.state, "", `#${id}`);
    for (const [k, v] of Object.entries(axisHash))
      document.getElementById(v)?.toggleAttribute("data-current", k === actual);
  }, [actual]);
  return (
    <>
      {bar}
      <Slot name="compare">
        {valid && (
          <div
            className={`brand-scenes${rows.length > 1 ? " grid" : ""}`}
            data-axis={actual}
          >
            {rows.map((x) => (
              <BrandScope key={x.b + x.t} id={x.b} theme={x.t}>
                <article>
                  {x.label && <h3>{x.label}</h3>}
                  <div inert>
                    <Stage narrow={small} mode={x.t} />
                  </div>
                </article>
              </BrandScope>
            ))}
          </div>
        )}
        {!rows.length && <p>利用できる設定がありません。</p>}
      </Slot>
    </>
  );
}
