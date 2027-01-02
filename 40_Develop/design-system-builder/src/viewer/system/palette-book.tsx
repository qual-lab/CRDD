/**
 * テーマ別の Color Palette。
 *
 * @responsibility 解決結果の集計と評価を表示し、詳細と参照元をたどれるようにする。色の一覧を手で持たない。
 * @trace ARCH-000003
 */

import { base, prefix, roles } from "@product/roles";
import { stage } from "@product/stage";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { idOf } from "../../contracts/attributes.ts";
import { materialsOf, type Operand, type RGBA } from "../../contracts/color.ts";
import { must } from "../../contracts/must.ts";
import { groupOfRole } from "../../contracts/roles.ts";
import { logical } from "../../registry/logical.ts";
import {
  type Cell,
  contrasts,
  type Decor,
  type Definition,
  decorOf,
  definitionOf,
  followersOf,
  groupOf,
  hex,
  type Kind,
  kinship,
  limits,
  methodOf,
  type Palette,
  palette,
  percent,
  reachOf,
  type Swatch,
  show,
  similar,
  states,
  type Trail,
  trail,
} from "../../resolver/palette.ts";
import { useAxes } from "./axes.tsx";
import { catalog } from "./catalog.ts";
import { guide } from "./guide.ts";
import { Placed, Stage } from "./placed.tsx";
import {
  BrandScope,
  brands,
  conditions,
  createPortal,
  differences,
  entries,
  type Mode,
  marks,
  outside,
  semantic,
} from "./system.ts";

// テーマ別の Color Palette。すべて解決結果からの集計（resolver/palette.ts）で、この画面用の手入力の色を持たない。
const input = { semantic, differences, marks };
const cache = new Map<string, Palette>();
const load = (b: string, t: string) => {
  const k = `${b}/${t}`;
  let p = cache.get(k);
  // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
  if (!p) cache.set(k, (p = palette(input, b, t)));
  return p;
};
const kinds: Record<Kind, string> = {
  value: "直接の色",
  none: "塗りなし",
  alias: "参照",
  formula: "式",
};
const css = (c: RGBA) =>
  "rgb(" +
  c.components.map((v) => +(v * 255).toFixed(4)).join(" ") +
  " / " +
  c.alpha +
  ")";
const slash = (id: string) => id.replaceAll(".", "/");
const label = (id: string) =>
  id === "brand.mark"
    ? "ブランドの識別色"
    : (roles[id.slice(prefix.length)]?.use ??
      bandNames[id] ??
      slash(id).replace(/^Semantic\/Components\//, ""));
/** 共通の役割の色を上に置く部品の面。宣言は部品の定義（contrast の role）が持つ。 */
const bandNames: Readonly<Record<string, string>> = Object.fromEntries(
    [...logical.nodes.values()].flatMap((n) =>
      n.placed.map((c) => [
        idOf(n, `${c.back}.Fill`),
        (catalog.find((x) => x.key === n.owner)?.name ?? n.owner) +
          (n.variant === "Primary" ? "" : ` ${n.variant}`) +
          (c.back === "Background" ? "" : ` ${c.back}`) +
          " の面",
      ]),
    ),
  ),
  specimen = guide.palette;
const anchorOf = (s: Swatch) => `c-${s.key.replaceAll(" ", "_")}`;
const semanticHref = (id: string) => `semantic.html#${id.replaceAll(".", "-")}`;
const pageOf = (owner: string) => catalog.find((c) => c.key === owner);
const token = (id: string) => id.startsWith(prefix) || entriesByKey.has(id);
const entriesByKey = new Set(entries.map((e) => e.key));
/** 透ける色は、左を明るい面、右を暗い面に重ねて見せる。 */
function Chip({ c, wide }: { c: RGBA; wide?: boolean }) {
  return (
    <i className={`pl-chip${wide ? " wide" : ""}`} aria-hidden>
      <i style={{ background: css(c) }} />
    </i>
  );
}
function Id({ id }: { id: string }) {
  return token(id) ? (
    <a href={semanticHref(id)}>
      <code>{slash(id)}</code>
    </a>
  ) : (
    <code>{slash(id)}</code>
  );
}
const operand = (x: Operand) => ("ref" in x ? label(x.ref) : show(x.color));
const formulaText = (d: Definition) => {
  const [a, n, b] = must(d.formula).mix;
  return (
    (b
      ? operand(a) +
        " " +
        n +
        "% ＋ " +
        operand(b) +
        " " +
        +(100 - n).toFixed(4) +
        "%"
      : `${operand(a)} の不透明度 × ${n}%`) +
    (must(d.formula).opaque ? "（混ぜた後に不透明にする）" : "") +
    (d.reached ? `。${d.reached}` : "")
  );
};
const how = (d: Definition) =>
  d.kind === "alias"
    ? `参照 → ${label(d.alias)}`
    : d.kind === "formula"
      ? `式：${formulaText(d)}`
      : kinds[d.kind];
function Tree({ p, at }: { p: Palette; at: Trail }) {
  const d = must(definitionOf(p, at.id));
  return (
    <div className="trace-node">
      <Id id={at.id} /> <Chip c={at.color} /> {show(at.color)}　
      <small>{how(d)}</small>
      {at.next.map((n, i) =>
        "id" in n ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: 並びが固定で、ほかに一意の値がない
          <Tree key={i} p={p} at={n} />
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: 並びが固定で、ほかに一意の値がない
          <div key={i} className="trace-node">
            式の中の色 <Chip c={n.color} /> {show(n.color)}
          </div>
        ),
      )}
    </div>
  );
}
const place = (c: Cell) =>
  [c.variant, c.part.replaceAll(".", "/"), c.property, c.state]
    .filter(Boolean)
    .join(" / ");
/** 部品・方式ごとにまとめた使う場所。自身の属性と、構成部位として使う部品の属性を分けて数える。 */
function Uses({ cells }: { cells: Cell[] }) {
  const groups = new Map<string, Cell[]>();
  for (const c of cells)
    groups.set(c.owner, [...(groups.get(c.owner) ?? []), c]);
  return (
    <div className="pl-uses">
      {[...groups]
        .sort((a, b) => b[1].length - a[1].length)
        .map(([owner, list]) => {
          const page = pageOf(owner),
            own = list.filter((c) => c.origin === "own");
          return (
            <details key={owner}>
              <summary>
                {page?.name ?? owner}{" "}
                <small>
                  自身 {own.length}・構成部位 {list.length - own.length}
                </small>
              </summary>
              {page && (
                <a href={`../${page.path}`}>{page.name} の見本と利用記録</a>
              )}
              <ul>
                {list.map((c) => (
                  <li key={c.id}>
                    {entriesByKey.has(c.id) ? (
                      <a href={semanticHref(c.id)}>{place(c)}</a>
                    ) : (
                      place(c)
                    )}
                    {c.origin === "use" && <small>　構成部位</small>}
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
    </div>
  );
}
/** 詳細。中身を替えても枠は作り直さず、閉じると最初に開いた場所へ焦点が戻る。 */
function Dialog({
  title,
  at,
  back,
  close,
  children,
}: {
  title: ReactNode;
  at: string;
  back: (() => void) | undefined;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    head = useRef<HTMLHeadingElement>(null),
    first = useRef(true);
  useEffect(() => {
    const d = must(ref.current);
    d.showModal();
    return () => d.close();
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 描き直す契機だけを依存に書く。ほかは実行時の最新値を読む
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    must(ref.current).scrollTop = 0;
    must(head.current).focus();
  }, [at]);
  return (
    <dialog
      className="color-info"
      ref={ref}
      onClose={close}
      aria-labelledby="color-title"
    >
      <div className="guide-bar">
        <button type="button" onClick={() => ref.current?.close()}>
          閉じる
        </button>
        {back && (
          <button type="button" onClick={back}>
            前の詳細へ戻る
          </button>
        )}
      </div>
      <h2 id="color-title" tabIndex={-1} ref={head}>
        {title}
      </h2>
      {children}
    </dialog>
  );
}
/** 同じ色を決めている場所どうしの関係。 */
function Kinship({ p, s }: { p: Palette; s: Swatch }) {
  const { inside, materials } = kinship(
    p,
    s.sources.map((x) => x.id),
  );
  if (s.sources.length < 2)
    return (
      <p>同じ指定を共有しています。変えると、下のすべてが一緒に変わります。</p>
    );
  if (s.color.alpha === 0)
    return (
      <p>
        塗りなしを、それぞれの場所で決めています。一つを変えても、ほかは変わりません。
      </p>
    );
  return (
    <>
      {!inside.length && !materials.length && (
        <p>
          別々に決めた色が、同じ色になっています。互いに参照していないので、一つを変えても、ほかは変わりません。
        </p>
      )}
      {inside.length > 0 && (
        <p>
          同じ色ですが、独立していません。
          {inside
            .map(
              ([a, b]) =>
                "「" +
                label(a) +
                "」を変えると「" +
                label(b) +
                "」も変わります。",
            )
            .join("")}
        </p>
      )}
      {materials.length > 0 && (
        <p>
          同じ元の色から作っています。
          {materials.map((x) => `「${label(x)}」`).join("")}
          を変えると、これを使う場所が一緒に変わります。
        </p>
      )}
      {inside.length + materials.length > 0 && s.sources.length > 2 && (
        <p>
          ここに挙げていない場所どうしは、一つを変えても、ほかは変わりません。
        </p>
      )}
    </>
  );
}
function ColorDetail({
  p,
  s,
  open,
}: {
  p: Palette;
  s: Swatch;
  open: (k: string) => void;
}) {
  const [msg, tell] = useState(""),
    c = s.color,
    own = s.cells.filter((x) => x.origin === "own").length,
    peers = p.levels.find((l) => l.includes(s))?.filter((x) => x !== s) ?? [];
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      tell("コピーしました");
    } catch {
      tell(`コピーできません。値を選んで写してください：${text}`);
    }
  };
  return (
    <>
      <div className="pl-ground">
        <i style={{ background: css(c) }} />
        <i style={{ background: css(c) }} />
      </div>
      <p>
        <strong>{show(c)}</strong>　RGB{" "}
        {c.components.map((v) => +(v * 255).toFixed(3)).join(", ")}　不透明度{" "}
        {percent(c.alpha)}
        {c.alpha > 0 && (
          <>
            　明度 {(s.lch[0] * 100).toFixed(1)}・彩度 {s.lch[1].toFixed(3)}
            {s.lch[1] >= limits.gray && <>・色相 {s.lch[2].toFixed(0)} 度</>}
            （OKLCH、不透明にした色）
          </>
        )}
        <br />
        <small>
          HEX は 8 ビットへ丸めた表示です。集計と「CSS
          の値をコピー」は、丸める前の値を使います。
        </small>
      </p>
      <div className="guide-bar">
        <button type="button" onClick={() => copy(hex(c))}>
          HEX をコピー
        </button>
        <button type="button" onClick={() => copy(css(c))}>
          CSS の値をコピー
        </button>
      </div>
      <p role="status">{msg}</p>
      {peers.length > 0 && (
        <p>
          不透明度だけが違う色：
          {peers.map((x) => (
            <button
              type="button"
              key={x.key}
              className="pl-link"
              onClick={() => open(x.key)}
            >
              <Chip c={x.color} /> {percent(x.color.alpha)}
            </button>
          ))}
        </p>
      )}
      <h3>この色を決めている場所　{s.sources.length} か所</h3>
      <Kinship p={p} s={s} />
      {s.sources.map((x) => (
        <section key={x.id}>
          <Tree p={p} at={trail(p, x.id)} />
          <button
            type="button"
            className="pl-link"
            onClick={() => open(`d:${x.id}`)}
          >
            この指定と同じ色になる {x.cells.length} か所を見る
          </button>
        </section>
      ))}
      <h3>使っている場所　{s.cells.length} か所</h3>
      <p>
        部品・方式が自身で持つ属性 {own}、構成部位として使う部品の属性{" "}
        {s.cells.length - own}
        。同じ属性が構成部位として何度も現れるため、合計は実画面の面積や回数を表しません。
      </p>
      <Uses cells={s.cells} />
    </>
  );
}
/** 層を持つ塗りごとの構成色。 */
function Decors({ list }: { list: readonly Decor[] }) {
  return (
    <ul>
      {[...new Set(list.map((d) => d.id))].map((id) => (
        <li key={id}>
          <Id id={id} />
          <ul>
            {list
              .filter((d) => d.id === id)
              .map((d) => (
                <li key={d.at}>
                  {d.at} <Chip c={d.color} /> {show(d.color)}
                  {d.from.length > 0 &&
                    `　${d.from.map((x) => `「${label(x)}」`).join("")}に従う`}
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
function DefinitionDetail({ p, id }: { p: Palette; id: string }) {
  const d = must(definitionOf(p, id)),
    all = followersOf(p, id),
    direct = p.definitions
      .filter(
        (x) =>
          x.alias === id ||
          (x.formula &&
            materialsOf(x.formula).some((m) => "ref" in m && m.ref === id)),
      )
      .map((x) => x.id);
  const { same, made } = reachOf(p, id),
    decor = decorOf(p, id),
    other = outside[id];
  return (
    <>
      <p>
        <code>{slash(id)}</code>
      </p>
      {roles[id.slice(prefix.length)] && (
        <p>{must(roles[id.slice(prefix.length)]).change}</p>
      )}
      <h3>値の決まり方</h3>
      <Tree p={p} at={trail(p, id)} />
      <p>
        <small>
          {d.from === "theme"
            ? "ブランドかテーマの定義で決めています。"
            : "共通の定義で決めています。"}
        </small>
      </p>
      <h3>直接参照する定義　{direct.length} 件</h3>
      <ul>
        {direct.map((x) => (
          <li key={x}>
            <Id id={x} />
          </li>
        ))}
      </ul>
      {all.length > direct.length && (
        <details>
          <summary>間接に届く定義　{all.length - direct.length} 件</summary>
          <ul>
            {all
              .filter((x) => !direct.includes(x))
              .map((x) => (
                <li key={x}>
                  <Id id={x} />
                </li>
              ))}
          </ul>
        </details>
      )}
      <h3>参照で同じ色になる場所　{same.length} か所</h3>
      <Uses cells={same} />
      <h3>式を通して変わる場所　{made.length} か所</h3>
      <p>この色を材料に、別の色を作っている場所です。</p>
      <Uses cells={made} />
      {decor.length > 0 && (
        <>
          <h3>層を持つ塗りの構成色として使う場所　{decor.length} か所</h3>
          <Decors list={decor} />
        </>
      )}
      {other && (
        <>
          <h3>部品の属性を通さずに読むコード</h3>
          <ul>
            {(["product", "viewer"] as const).flatMap((k) =>
              (other[k] ?? []).map((f) => (
                <li key={f}>
                  <code>{f}</code>　
                  {
                    {
                      product: "部品と共通の描画",
                      viewer: "この資料の表示だけ",
                    }[k]
                  }
                </li>
              )),
            )}
          </ul>
        </>
      )}
    </>
  );
}
/** 概要に並べる役割。分類は共通の Token の定義が決める。分類のない役割が増えたら、最後の「未分類」に加わる。 */
const names = Object.keys(roles)
  .filter((k) => roles[k]?.type === "color")
  .map((k) => k.slice(0, -6));
const { groups } = base,
  grouped = [
    ...groups,
    ...(groups.some((g) => g.name === "未分類") ? [] : [{ name: "未分類" }]),
  ]
    .map(
      (g) =>
        [
          g,
          names.filter((n) => groupOfRole(roles, `${n}.Color`) === g.name),
        ] as const,
    )
    .filter(([g, list]) => list.length || "faces" in g);
const bands = Object.keys(bandNames);
const changing =
  Object.values(conditions)
    .flatMap((c) => Object.values(c))
    .filter((t) => t.$type === "color" || t.$type === "fill").length +
  entries.filter((e) => e.type === "fill" && "near" in e && !!e.near).length;
function Overview({ p, open }: { p: Palette; open: (k: string) => void }) {
  const n = (k: Kind) => p.definitions.filter((d) => d.kind === k).length,
    flat = new Set(
      p.colors
        .filter((s) => s.color.alpha > 0)
        .map((s) => s.color.components.map((v) => v.toFixed(7)).join()),
    ).size;
  const card = (id: string) => {
    const c = must(definitionOf(p, id)).color;
    return (
      <button
        type="button"
        key={id}
        className="pl-role"
        onClick={() => open(`d:${id}`)}
      >
        <Chip c={c} wide />
        <span>{label(id)}</span>
        <small>{show(c)}</small>
      </button>
    );
  };
  return (
    <section id="overview" className="doc-section">
      <h2>概要</h2>
      <dl className="pl-counts">
        <div className="main">
          <dt>使用色</dt>
          <dd>
            {p.colors.length}
            <small> 色</small>
          </dd>
        </div>
        <div>
          <dt>不透明度を無視</dt>
          <dd>
            {flat}
            <small> 色</small>
          </dd>
        </div>
        <div>
          <dt>色を使う属性</dt>
          <dd>
            {p.cells.length}
            <small> か所</small>
          </dd>
        </div>
        <div>
          <dt>色の定義</dt>
          <dd>
            {p.definitions.length}
            <small> 件</small>
          </dd>
        </div>
        <div>
          <dt>未参照の候補</dt>
          <dd>
            {p.unused.length}
            <small> 件</small>
          </dd>
        </div>
      </dl>
      <p className="pl-now">
        塗りなしも1色に数えます。定義の内訳：直接の色 {n("value")}・参照{" "}
        {n("alias")}・式 {n("formula")}・塗りなし {n("none")}
        。影・画像・系列色などは含めません（
        {/** biome-ignore lint/a11y/useValidAnchor: 行き先を持つリンクで、開く操作を足している */}
        <a
          href="#counting"
          onClick={() => {
            const d = document.getElementById("counting") as HTMLDetailsElement;
            d.open = true;
          }}
        >
          数え方と範囲
        </a>
        ）。
      </p>
      <div className="pl-over">
        <div>
          {grouped.map(([g, list]) => (
            <div key={g.name}>
              <h3>{g.name}</h3>
              <div className="pl-roles">
                {list.map((x) => card(`${prefix + x}.Color`))}
                {"faces" in g &&
                  bands.filter((x) => definitionOf(p, x)).map(card)}
              </div>
            </div>
          ))}
        </div>
        {Stage && (
          <figure className="gl-hero">
            <div inert>
              <BrandScope id={p.brand} theme={p.theme as Mode}>
                <Stage mode={p.theme as Mode} />
              </BrandScope>
            </div>
            <figcaption>同じ配色の画面例</figcaption>
          </figure>
        )}
      </div>
      <details id="counting">
        <summary>数え方と範囲</summary>
        <ul>
          <li>
            使用色は、部品・方式のすべての色の属性（{p.cells.length}{" "}
            か所）を、標準の幅・標準の入力で解決し、赤・緑・青・不透明度が同じものを1色とした数です。塗りなしは全体で1色に数えます。
          </li>
          <li>
            色の定義 {p.definitions.length}{" "}
            件は、共通の役割と、自身の値を持つ部品・方式の属性の数です。内訳は、直接の色{" "}
            {n("value")}、塗りなし {n("none")}、参照 {n("alias")}、式{" "}
            {n("formula")}{" "}
            です。同じ色が複数の方法で作られるときは、使用色では1色、定義ではそれぞれを1件と数えます。
          </li>
          <li>
            式の中だけに書いた材料の色が {p.materials.length}{" "}
            件あります。部品へ直接出ないため、使用色には含めません。
          </li>
          <li>
            影の色 {p.shadows.length} 色は別に数えます。
            {p.shadows.map((s) => (
              <span key={s.key}>
                <Chip c={s.color} /> {show(s.color)}{" "}
              </span>
            ))}
          </li>
          {p.decor.length > 0 && (
            <li>
              層を持つ塗り（グラデーション）の構成色 {p.decor.length}{" "}
              か所は別に数えます。場所で変わる途中の色は数えません。
              <Decors list={p.decor} />
            </li>
          )}
          {p.layered.length > 0 && (
            <li>
              部品・方式の属性のうち {p.layered.length}{" "}
              か所は層を持つ塗りで、一色で決まらないため使用色に含めません。
            </li>
          )}
          <li>
            含めないもの：画像と図柄の中の色、画面の幅やデータに応じて作る系列色と構文の色、画面が一度だけ渡す色の指定。系列色と構文の色は「主系列」の色と下地から計算します。
          </li>
          <li>幅や入力方式で変わる色は {changing} 件です。</li>
          <li>件数は定義の数で、画面に占める面積ではありません。</li>
        </ul>
      </details>
    </section>
  );
}
function Swatches({ p, open }: { p: Palette; open: (k: string) => void }) {
  const [q, search] = useState(""),
    words = q
      .toLowerCase()
      .split(/[\s·・]+/)
      .filter(Boolean),
    index = useMemo(
      () =>
        new Map(
          p.colors.map((s) => [
            s.key,
            [
              show(s.color),
              s.color.alpha === 0 ? "塗りなし" : "",
              ...new Set(
                s.cells.flatMap((c) => [
                  pageOf(c.owner)?.name ?? "",
                  ...c.route.flatMap((x) => [slash(x), label(x)]),
                ]),
              ),
            ]
              .join("\n")
              .toLowerCase(),
          ]),
        ),
      [p],
    ),
    shown = p.colors.filter((s) =>
      words.every((w) => must(index.get(s.key)).includes(w)),
    );
  const groups = new Map<string, Swatch[]>();
  for (const s of shown)
    groups.set(groupOf(s), [...(groups.get(groupOf(s)) ?? []), s]);
  return (
    <section id="colors" className="doc-section">
      <h2>パレット</h2>
      <p>
        使用色を、色相ごとに明るい順で並べています。色を選ぶと、決めている場所と使っている場所を確認できます。
      </p>
      <div className="color-tools">
        <input
          type="search"
          aria-label="色を検索"
          placeholder="HEX・役割・部品の名前で検索"
          value={q}
          onChange={(e) => search(e.target.value)}
        />{" "}
        <span aria-live="polite">
          {shown.length} / {p.colors.length} 色
        </span>
      </div>
      {[...groups].map(([name, list]) => (
        <div key={name} className="pl-group">
          <h3>
            {name}　<small>{list.length}</small>
          </h3>
          <div className="pl-swatches">
            {list.map((s) => (
              <button
                type="button"
                key={s.key}
                id={anchorOf(s)}
                className="pl-swatch"
                aria-haspopup="dialog"
                onClick={() => open(s.key)}
              >
                <Chip c={s.color} wide />
                <strong>{s.color.alpha === 0 ? "透明" : hex(s.color)}</strong>
                <small>
                  {s.color.alpha > 0 && s.color.alpha < 1
                    ? `不透明度 ${percent(s.color.alpha)}・`
                    : ""}
                  {s.cells.length} か所・指定 {s.sources.length}
                </small>
              </button>
            ))}
          </div>
        </div>
      ))}
      {!shown.length && <p className="color-empty">該当する色はありません。</p>}
      {!words.length && p.levels.length > 0 && (
        <details>
          <summary>同じ色で不透明度だけが違う組　{p.levels.length} 組</summary>
          {p.levels.map((l) => (
            <p key={must(l[0]).key}>
              <code>{hex(must(l[0]).color)}</code>{" "}
              {l.map((s) => (
                <button
                  type="button"
                  key={s.key}
                  className="pl-link"
                  onClick={() => open(s.key)}
                >
                  <Chip c={s.color} /> {percent(s.color.alpha)}
                </button>
              ))}
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
function Relations({ p, open }: { p: Palette; open: (k: string) => void }) {
  const rows = useMemo(
    () =>
      names.map((n) => {
        const id = `${prefix + n}.Color`,
          { same, made: through } = reachOf(p, id);
        return {
          id,
          d: must(definitionOf(p, id)),
          direct: p.definitions.filter((x) => x.alias === id).length,
          made: p.definitions.filter(
            (x) =>
              x.formula &&
              materialsOf(x.formula).some((m) => "ref" in m && m.ref === id),
          ).length,
          same: same.length,
          through: through.length,
        };
      }),
    [p],
  );
  const local = p.definitions.filter(
    (d) =>
      !d.id.startsWith(prefix) && (d.kind === "value" || d.kind === "formula"),
  );
  const line = (d: Definition) => (
    <>
      <Chip c={d.color} /> {show(d.color)}
    </>
  );
  return (
    <section id="relations" className="doc-section">
      <h2>利用関係</h2>
      <p>共通の役割ごとに、値の決まり方と、変えたときに届く範囲を示します。</p>
      {/** biome-ignore lint/a11y/useSemanticElements: 表示の指定を要素名で変えないため、役割だけを付ける */}
      <div
        className="matrix pl-table"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: キーボードで動かすスクロール領域のため焦点を受ける
        tabIndex={0}
        role="region"
        aria-label="役割の利用関係"
      >
        <table>
          <thead>
            <tr>
              {[
                "役割",
                "色",
                "決まり方",
                "参照する定義",
                "式で使う定義",
                "参照で届く場所",
                "式で届く場所",
              ].map((x) => (
                <th key={x} scope="col">
                  {x}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row">
                  <button
                    type="button"
                    className="pl-link"
                    onClick={() => open(`d:${r.id}`)}
                  >
                    {label(r.id)}
                  </button>
                </th>
                <td>{line(r.d)}</td>
                <td>{how(r.d)}</td>
                <td>{r.direct}</td>
                <td>{r.made}</td>
                <td>{r.same}</td>
                <td>{r.through}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details>
        <summary>部品・方式だけで決めている色と式　{local.length} 件</summary>
        {/** biome-ignore lint/a11y/useSemanticElements: 表示の指定を要素名で変えないため、役割だけを付ける */}
        <div
          className="matrix pl-table"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: キーボードで動かすスクロール領域のため焦点を受ける
          tabIndex={0}
          role="region"
          aria-label="部品だけの色"
        >
          <table>
            <thead>
              <tr>
                {["場所", "色", "決まり方"].map((x) => (
                  <th key={x} scope="col">
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {local.map((d) => (
                <tr key={d.id}>
                  <th scope="row">
                    <button
                      type="button"
                      className="pl-link"
                      onClick={() => open(`d:${d.id}`)}
                    >
                      {label(d.id)}
                    </button>
                  </th>
                  <td>{line(d)}</td>
                  <td>{how(d)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
const Def = ({
  p,
  d,
  open,
}: {
  p: Palette;
  d: Definition;
  open: (k: string) => void;
}) => (
  <button type="button" className="pl-link" onClick={() => open(`d:${d.id}`)}>
    <Chip c={must(definitionOf(p, d.id)).color} /> {label(d.id)}
  </button>
);
const ends = new WeakMap<Palette, Map<string, string>>();
/** 使う場所の色を決めた定義。 */
function endOf(p: Palette, id: string): Definition | undefined {
  let map = ends.get(p);
  if (!map)
    ends.set(
      p,
      // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
      (map = new Map(p.cells.map((c) => [c.id, must(c.route.at(-1))]))),
    );
  return definitionOf(p, map.get(id) ?? id);
}
/** 組の片方。層を持つ塗りは一つの色で示せないため、名前だけを示す。 */
function End({
  p,
  id,
  open,
}: {
  p: Palette;
  id: string;
  open: (k: string) => void;
}) {
  const d = endOf(p, id);
  return d ? <Def p={p} d={d} open={open} /> : <Id id={id} />;
}
const where = (x: { cell: string; place: string }) =>
  x.cell && entriesByKey.has(x.cell) ? (
    <a href={semanticHref(x.cell)}>{x.place}</a>
  ) : (
    x.place
  );
function Spread({ p, open }: { p: Palette; open: (k: string) => void }) {
  const list = p.colors.filter((s) => s.color.alpha === 1),
    x = (h: number) => 30 + (h / 360) * 560,
    y = (l: number) => 10 + (1 - l) * 180;
  return (
    <>
      <div className="pl-plot">
        {/** biome-ignore lint/a11y/useSemanticElements: 表示の指定を要素名で変えないため、役割だけを付ける */}
        <svg viewBox="0 0 610 220" role="group" aria-label="明度と色相の分布">
          <rect
            x="30"
            y="10"
            width="570"
            height="180"
            fill="#8a94a0"
            fillOpacity=".12"
          />
          {[0, 0.25, 0.5, 0.75, 1].map((l) => (
            <g key={l}>
              <line
                x1="30"
                x2="600"
                y1={y(l)}
                y2={y(l)}
                stroke="#8a94a0"
                strokeOpacity=".4"
              />
              <text x="4" y={y(l) + 4} fontSize="11" fill="#40566b">
                {l * 100}
              </text>
            </g>
          ))}
          <text x="30" y="210" fontSize="12" fill="#40566b">
            無彩色は左端。左から右へ、色相 0〜360 度。縦は明度、円の大きさは彩度
          </text>
          {list.map((s) => {
            const [l, c, h] = s.lch;
            return (
              // biome-ignore lint/a11y/noStaticElementInteractions: 同じ内容を下の表でも操作できる補助の図
              <circle
                key={s.key}
                cx={c < limits.gray ? 30 : x(h)}
                cy={y(l)}
                r={4 + c * 30}
                fill={css(s.color)}
                stroke="#40566b"
                onClick={() => open(s.key)}
              >
                <title>{show(s.color)}</title>
              </circle>
            );
          })}
        </svg>
      </div>
      <p>
        不透明な使用色 {list.length} 色。明度の幅は{" "}
        {Math.round(Math.min(...list.map((s) => s.lch[0])) * 100)}〜
        {Math.round(Math.max(...list.map((s) => s.lch[0])) * 100)}、彩度の最大は{" "}
        {Math.max(...list.map((s) => s.lch[1])).toFixed(3)}
        （OKLCH）。円と同じ色は、パレットの見本からも開けます。
      </p>
      <div className="pl-pairs">
        {(stage.featured ?? []).map(({ back: a, front: b }) => {
          const at = (n: string) =>
            css(must(definitionOf(p, prefix + n)).color);
          return (
            <div key={a + b} style={{ background: at(base.canvas) }}>
              <div style={{ background: at(a), color: at(b) }}>
                文字 Aa 123
                <small>
                  {label(prefix + a)} × {label(prefix + b)}
                </small>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
function Themes({ b, open }: { b: string; open: (k: string) => void }) {
  const list = Object.keys(must(brands[b]).themes),
    all = list.map((t) => load(b, t));
  return (
    <>
      <p>
        同じ役割の色と、同じ部品の見え方をテーマ間で並べます。参照先・式の割合が多数のテーマと違う役割には「別の決め方」と示します。多数が決まらないときは、全テーマの決め方を示します。
      </p>
      <div className="pl-samples">
        {list.map((t) => (
          <BrandScope key={t} id={b} theme={t as Mode}>
            <div
              className="system pl-sample"
              data-brand={b}
              data-mode={t}
              inert
            >
              <strong>{must(must(brands[b]).themes[t]).name}</strong>
              {specimen && <Placed use={specimen} />}
            </div>
          </BrandScope>
        ))}
      </div>
      {/** biome-ignore lint/a11y/useSemanticElements: 表示の指定を要素名で変えないため、役割だけを付ける */}
      <div
        className="matrix pl-table"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: キーボードで動かすスクロール領域のため焦点を受ける
        tabIndex={0}
        role="region"
        aria-label="テーマ間の役割"
      >
        <table>
          <thead>
            <tr>
              <th scope="col">役割</th>
              {list.map((t) => (
                <th key={t} scope="col">
                  {must(must(brands[b]).themes[t]).name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {names.map((n) => {
              const id = `${prefix + n}.Color`,
                ds = all.map((p) => must(definitionOf(p, id))),
                usual = methodOf;
              const ranked = [...new Set(ds.map(usual))]
                  .map(
                    (x) =>
                      [x, ds.filter((d) => usual(d) === x).length] as const,
                  )
                  .sort((x, y) => y[1] - x[1]),
                common =
                  ranked.length > 1 && must(ranked[0])[1] === must(ranked[1])[1]
                    ? ""
                    : must(ranked[0])[0];
              return (
                <tr key={n}>
                  <th scope="row">
                    <button
                      type="button"
                      className="pl-link"
                      onClick={() => open(`d:${id}`)}
                    >
                      {label(id)}
                    </button>
                  </th>
                  {ds.map((d, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: 並びが固定で、ほかに一意の値がない
                    <td key={i}>
                      <Chip c={d.color} /> {show(d.color)}
                      {usual(d) !== common && (
                        <small>
                          {common ? "別の決め方：" : ""}
                          {how(d)}
                        </small>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h3>部品・方式だけの例外</h3>
      <p>共通の役割ではなく、そのテーマが部品の ID に直接書いた色です。</p>
      {list.map((t, i) => {
        const own = Object.keys(must(must(differences[b])[t])).filter(
          (id) => !id.startsWith(prefix) && definitionOf(must(all[i]), id),
        );
        return (
          <details key={t}>
            <summary>
              {must(must(brands[b]).themes[t]).name}　{own.length} 件
            </summary>
            <ul>
              {own.map((id) => {
                const d = must(definitionOf(must(all[i]), id));
                return (
                  <li key={id}>
                    <Id id={id} />　<Chip c={d.color} /> {show(d.color)}　
                    {how(d)}
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </>
  );
}
function Review({
  p,
  b,
  open,
}: {
  p: Palette;
  b: string;
  open: (k: string) => void;
}) {
  const near = useMemo(() => similar(p), [p]),
    same = near.filter((x) => x.same),
    state = useMemo(() => states(p), [p]),
    { pairs, shared } = useMemo(() => contrasts(p), [p]),
    [every, all] = useState(false);
  const weak = state.filter((g) => g.cells.some((c) => c.weak)),
    rated = pairs.filter((x) => x.ratio !== null),
    low = rated.filter((x) => must(x.ratio) < x.need),
    skipped = new Map<string, typeof pairs>();
  for (const x of pairs)
    if (x.ratio === null)
      skipped.set(x.reason, [...(skipped.get(x.reason) ?? []), x]);
  const couple = (list: typeof near) => (
    // biome-ignore lint/a11y/useSemanticElements: 表示の指定を要素名で変えないため、役割だけを付ける
    <div
      className="matrix pl-table pl-couple"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: キーボードで動かすスクロール領域のため焦点を受ける
      tabIndex={0}
      role="region"
      aria-label="重複・類似色"
    >
      <table>
        <thead>
          <tr>
            <th scope="col">一方</th>
            <th scope="col">他方</th>
            <th scope="col">差</th>
          </tr>
        </thead>
        <tbody>
          {list.map((x) => (
            <tr key={x.a.id + x.b.id}>
              <td>
                <Def p={p} d={x.a} open={open} />
              </td>
              <td>
                <Def p={p} d={x.b} open={open} />
              </td>
              <td>{x.same ? "同じ色" : x.distance.toFixed(3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <section id="review" className="doc-section">
      <h2>配色の評価</h2>
      <p>
        見直しの候補です。合否や総合点ではなく、意図した差かどうかを確かめる起点として使います。
      </p>
      <details>
        <summary>
          重複・類似色　同じ色 {same.length} 組・近い色{" "}
          {near.length - same.length} 組
        </summary>
        <p>
          別々に直接指定した色どうしを、画面下地に重ねて比べます。差は OKLab
          の距離で、{limits.near}{" "}
          以下を近い色とします。参照でつながる色と塗りなしは含めません。自動ではまとめません。
        </p>
        {couple(near)}
      </details>
      <details>
        <summary>明度・彩度</summary>
        <Spread p={p} open={open} />
      </details>
      <details>
        <summary>操作状態　差の乏しい候補 {weak.length} 件</summary>
        <p>
          同じ場所の、実際にある状態だけを並べます。画面下地に重ねた色と、標準（選択中は選択）との
          OKLab の距離が {limits.state}{" "}
          未満のものを候補にします。参照で同じ値に決めた状態は「同じ指定」と示し、候補に含めません。枠・図柄・位置など、色以外の手がかりは見ていません。
        </p>
        <label>
          <input
            type="checkbox"
            checked={every}
            onChange={(e) => all(e.target.checked)}
          />{" "}
          候補以外も表示する（全 {state.length} 件）
        </label>
        {(every ? state : weak).map((g) => (
          <div key={g.id} className="pl-state">
            <Id id={must(g.cells[0]).cell.id} />
            <div>
              {g.cells.map((c) => (
                <button
                  type="button"
                  key={c.cell.state}
                  className="pl-link"
                  onClick={() => open(`d:${must(c.cell.route.at(-1))}`)}
                >
                  <Chip c={c.color} /> {c.cell.state}
                  <small>
                    {c.shared
                      ? " 同じ指定"
                      : c.gap === null
                        ? ""
                        : ` 差 ${c.gap.toFixed(3)}`}
                    {c.weak ? "・候補" : ""}
                  </small>
                </button>
              ))}
            </div>
          </div>
        ))}
      </details>
      <details>
        <summary>
          コントラスト　基準に届かない候補 {low.length} 件・評価 {rated.length}{" "}
          件・未評価 {pairs.length - rated.length} 件
        </summary>
        <p>
          WCAG 2.2 の比です。文字は {limits.text}、図柄と焦点の線は{" "}
          {limits.graphic}{" "}
          を基準にします（大きな文字の緩和は使いません）。透ける色は、分かっている下地へ重ねてから計算します。文字か面のどちらかにだけある状態は、もう片方の標準（選択中は選択）の色と組みます。選択していない区画の文字のように、面が塗りなしでも同じ部品の下の面が分かるものは、そこへ重ねます。画面に置いた部品どうしの重なりは評価しません。構成部位の{" "}
          {shared}{" "}
          組は、使う部品の組と同じ指定なので、そちらで一度だけ数えます。
        </p>
        {/** biome-ignore lint/a11y/useSemanticElements: 表示の指定を要素名で変えないため、役割だけを付ける */}
        <div
          className="matrix pl-table"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: キーボードで動かすスクロール領域のため焦点を受ける
          tabIndex={0}
          role="region"
          aria-label="コントラスト"
        >
          <table>
            <thead>
              <tr>
                {["比", "基準", "前景", "背景", "場所"].map((x) => (
                  <th key={x} scope="col">
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rated.map((x) => (
                <tr key={x.id}>
                  <td>
                    {must(x.ratio) < x.need ? (
                      <strong>{must(x.ratio).toFixed(2)}　候補</strong>
                    ) : (
                      must(x.ratio).toFixed(2)
                    )}
                  </td>
                  <td>
                    {x.need}（{x.kind === "text" ? "文字" : "文字以外"}）
                  </td>
                  {[x.front, x.back].map((id) => (
                    <td key={id}>
                      <End p={p} id={id} open={open} />
                    </td>
                  ))}
                  <td>{where(x)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {[...skipped].map(([reason, list]) => (
          <details key={reason}>
            <summary>
              未評価 {list.length} 件：{reason}
            </summary>
            <ul>
              {list.map((x) => (
                <li key={x.id}>
                  {where(x)}　<End p={p} id={x.front} open={open} />
                  {x.back && (
                    <>
                      ／ 面 <End p={p} id={x.back} open={open} />
                    </>
                  )}
                  {x.reference !== undefined &&
                    `　参考値 ${x.reference.toFixed(2)}（基準 ${x.need}。画面での合否ではない）`}
                </li>
              ))}
            </ul>
          </details>
        ))}
      </details>
      <details>
        <summary>テーマ間の整合</summary>
        <Themes b={b} open={open} />
      </details>
      <details>
        <summary>未使用　未参照の候補 {p.unused.length} 件</summary>
        <p>
          部品・方式の色の属性と、使っている式のどちらからも届かない共通の役割です。系列色の生成、共通の描画、画面定義から直接読む場合があるため、不要とは限りません。
        </p>
        <ul>
          {p.unused.map((d) => (
            <li key={d.id}>
              <Def p={p} d={d} open={open} />　
              {outside[d.id]?.product
                ? "部品の属性を通さずに読むコードがあります。"
                : "このリポジトリの部品・画面には、直接読むコードもありません。動的な参照と外部の利用は確認していません。"}{" "}
              <a href={semanticHref(d.id)}>定義を見る</a>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
export function PaletteBook() {
  const { bar, b, t, valid } = useAxes();
  const [picked, select] = useState(() =>
      decodeURIComponent(location.hash.slice(1)),
    ),
    [lost, lose] = useState(""),
    [past, trailTo] = useState<string[]>([]);
  // 開いている詳細を URL に残す。共有したときと、ほかのページから戻ったときに同じ詳細が開く。
  const pick = (k: string) => {
    select(k);
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search + (k ? `#${encodeURI(k)}` : ""),
    );
  };
  useEffect(() => {
    const go = () => {
      lose("");
      trailTo([]);
      select(decodeURIComponent(location.hash.slice(1)));
    };
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  const p = valid ? load(b, t) : undefined;
  const hashed = picked.startsWith("c-"),
    wanted = picked.startsWith("d:") ? picked.slice(2) : "",
    id = p && wanted && definitionOf(p, wanted) ? wanted : "",
    s = hashed ? p?.colors.find((x) => anchorOf(x) === picked) : undefined;
  // テーマを変えて、選んだ色が新しいテーマに無いときは、詳細を閉じて知らせる。
  // biome-ignore lint/correctness/useExhaustiveDependencies: 描き直す契機だけを依存に書く。ほかは実行時の最新値を読む
  useEffect(() => {
    if (p && ((hashed && !s) || (wanted && !id))) {
      trailTo([]);
      pick("");
      lose(
        hashed
          ? "指定された色は、このテーマでは使っていません。"
          : "指定された定義はありません。",
      );
    }
  }, [p, s, picked]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 描き直す契機だけを依存に書く。ほかは実行時の最新値を読む
  useEffect(() => {
    if (["overview", "colors", "relations", "review"].includes(picked))
      document.getElementById(picked)?.scrollIntoView();
  }, []);
  const theme = brands[b]?.themes[t]?.name;
  if (!p)
    return (
      <>
        {bar}
        <p role="status">表示できるブランドとテーマがありません。</p>
      </>
    );
  const open = (k: string) => {
      const to = k.startsWith("d:")
        ? k
        : anchorOf(must(p.colors.find((x) => x.key === k)));
      lose("");
      if (s || id) trailTo([...past, picked]);
      pick(to);
    },
    title = s ? show(s.color) : id ? label(id) : "";
  return (
    <>
      {bar}
      <p role="status" className="pl-now">
        {must(brands[b]).name} ／ {theme}　全部品・方式　標準の幅・標準の入力
        {lost && `　${lost}`}
      </p>
      <nav className="guide-bar" aria-label="このページの章">
        {[
          ["overview", "概要"],
          ["colors", "パレット"],
          ["relations", "利用関係"],
          ["review", "配色の評価"],
        ].map(([k, v]) => (
          <a key={k} href={`#${k}`}>
            {v}
          </a>
        ))}
        <a href="semantic.html">全テーマの値の比較</a>
        <a href="index.html#edit">色とテーマの変え方</a>
      </nav>
      <Overview p={p} open={open} />
      <Swatches key={b + t} p={p} open={open} />
      <Relations p={p} open={open} />
      <Review p={p} b={b} open={open} />
      {(s || (id && definitionOf(p, id))) &&
        createPortal(
          <Dialog
            at={picked}
            title={title}
            back={
              past.length
                ? () => {
                    pick(must(past.at(-1)));
                    trailTo(past.slice(0, -1));
                  }
                : undefined
            }
            close={() => {
              trailTo([]);
              pick("");
            }}
          >
            <p>
              <small>
                {must(brands[b]).name} ／ {theme}
              </small>
            </p>
            {s ? (
              <ColorDetail p={p} s={s} open={open} />
            ) : (
              <DefinitionDetail p={p} id={id} />
            )}
          </Dialog>,
          document.body,
        )}
    </>
  );
}
