/**
 * 値の解決経路。
 *
 * @responsibility 案内の JSON が指す Token を、参照の順にたどり、実物の計算値と照合する。どの部品のどの値かは決めない。
 * @trace ARCH-000003
 */
import { useLayoutEffect, useRef, useState } from "react";
import type { Trace } from "../../contracts/guide.ts";
import { must } from "../../contracts/must.ts";
import { Placed } from "./placed.tsx";
import { Slot } from "./sample.tsx";
import {
  BrandScope,
  brands,
  conditions,
  defaultBrand,
  defaultMode,
  entries,
  type Mode,
  semantic,
} from "./system.ts";
import { found } from "./variants.tsx";

type Model = NonNullable<NonNullable<(typeof semantic)[string]>[string]>;
type Color = { components: number[]; alpha: number };
const byKey = new Map(entries.map((e) => [e.key, e])),
  semanticOf = (path: string) => `Semantic.${path}`,
  slash = (key: string) => key.replaceAll(".", "/");
const isColor = (v: unknown): v is Color =>
  !!v && typeof v === "object" && "components" in v && "alpha" in v;
const byte = (n: number) =>
  Math.round(n).toString(16).padStart(2, "0").toUpperCase();
const hex = (c: Color) =>
  `#${c.components.map((x) => byte(x * 255)).join("")}${c.alpha < 1 ? byte(c.alpha * 255) : ""}`;
/** 一色の塗りは、その色で示す。 */
function raw(m: Model, k: string): unknown {
  const v = (m.tokens[k] ?? m.usage[k])?.$value as unknown,
    layer =
      Array.isArray(v) && v.length === 1
        ? (v[0] as { kind?: string; color?: unknown })
        : undefined;
  return layer?.kind === "solid" ? layer.color : v;
}
function text(v: unknown): string {
  if (isColor(v)) return hex(v);
  if (v && typeof v === "object" && "value" in v && "unit" in v)
    return String(v.value) + String(v.unit);
  return v === undefined ? "未定義" : String(v);
}
/** 参照をたどり、末端まで並べる。循環・欠落は途中で止める。 */
function chain(m: Model, start: string): readonly string[] {
  const out: string[] = [];
  for (
    let k: string | undefined = start;
    k && !out.includes(k);
    k = m.formulas[k] ? undefined : m.links[k]?.[0]
  )
    out.push(k);
  return out;
}
function Swatch({ v }: { v: unknown }) {
  return (
    <span className="gl-value">
      {isColor(v) && <i style={{ background: hex(v) }} />}
      {text(v)}
    </span>
  );
}
/** 実物を置き、値が当たる要素の計算値を読む。色は rgb() と color(srgb 0〜1) のどちらでも返るので、8bit の16進へそろえる。 */
function Live({
  trace,
  brand,
  theme,
  told,
}: {
  trace: Trace;
  brand: string;
  theme: string;
  told: (v: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    css = must(byKey.get(semanticOf(trace.token))).cssProperty;
  useLayoutEffect(() => {
    const el = found(must(ref.current), trace.live);
    if (!el) return;
    const read = () => {
        const seen =
          css === "height" || css === "min-height"
            ? `${Math.round(el.getBoundingClientRect().height)}px`
            : // 面の塗りは、質感の層と一つの指定で書く。比べるのは、層の下の色だけ。
              getComputedStyle(el).getPropertyValue(
                css === "background" ? "background-color" : css,
              );
        const srgb = seen.startsWith("color(srgb"),
          c = /^(?:rgb|color\(srgb)/.test(seen)
            ? (seen.replace(/^color\(srgb/, "").match(/[\d.]+/g) ?? [])
                .slice(0, 3)
                .map((x) => Number(x) * (srgb ? 255 : 1))
            : [];
        told(c.length === 3 ? `#${c.map(byte).join("")}` : seen);
      },
      o = new ResizeObserver(read);
    o.observe(el);
    read();
    return () => o.disconnect();
  }, [css, trace, told]);
  return (
    <BrandScope id={brand} theme={theme}>
      <div
        ref={ref}
        className="system gl-live"
        data-brand={brand}
        data-mode={theme}
        inert
      >
        <Placed use={trace.use} />
      </div>
    </BrandScope>
  );
}
/** 標準の一つの組で、参照の順・適用先・同じ値を使うものを並べる。 */
function Steps({ trace }: { trace: Trace }) {
  const brand = defaultBrand,
    theme = brands[brand]?.defaultTheme ?? defaultMode,
    m = semantic[brand]?.[theme],
    key = semanticOf(trace.token),
    [seen, told] = useState("");
  if (!m) return <p role="status">定義を読み込めません。</p>;
  const steps = chain(m, key),
    entry = must(byKey.get(key)),
    aliases = entries.filter((e) => e.alias === key).map((e) => slash(e.key)),
    coarse =
      trace.coarse &&
      conditions.coarse[semanticOf(`Base.${trace.coarse}`)]?.$value;
  return (
    <>
      <ol className="gl-chain" aria-label="値の参照">
        {steps.map((k, i) => (
          <li key={k}>
            <code>{slash(k)}</code>
            {i === steps.length - 1 ? (
              <>
                {" "}
                = <Swatch v={raw(m, k)} />
              </>
            ) : (
              <span> → 参照</span>
            )}
          </li>
        ))}
      </ol>
      <dl className="gl-facts">
        <dt>適用先</dt>
        <dd>
          <code>{entry.target}</code> の <code>{entry.cssProperty}</code>
        </dd>
        {aliases.length > 0 && (
          <>
            <dt>同じ値を参照する Variant</dt>
            <dd>
              {aliases.map((a) => (
                <code key={a}>{a}</code>
              ))}
            </dd>
          </>
        )}
        {coarse !== undefined && coarse !== "" && (
          <>
            <dt>タッチ環境</dt>
            <dd>
              共通の役割 <code>{trace.coarse}</code>{" "}
              が持つ粗い入力の条件が、値を {text(coarse)} に置き換えます。
            </dd>
          </>
        )}
        <dt>この画面の実物</dt>
        <dd>
          <Live trace={trace} brand={brand} theme={theme} told={told} />{" "}
          {seen || "計測中"}（CSS）
        </dd>
      </dl>
    </>
  );
}
function Row({
  trace,
  theme,
  name,
}: {
  trace: Trace;
  theme: Mode;
  name: string;
}) {
  const m = semantic[defaultBrand]?.[theme],
    key = semanticOf(trace.token),
    [seen, told] = useState("");
  if (!m)
    return (
      <tr>
        <th>{name}</th>
        <td colSpan={4}>定義を読み込めません。</td>
      </tr>
    );
  const end = must(chain(m, key).at(-1)),
    v = raw(m, end),
    expected = isColor(v) ? hex(v).slice(0, 7) : text(v);
  return (
    <tr data-theme={theme}>
      <th scope="row">{name}</th>
      <td>
        <code>{byKey.get(key)?.recipe}</code>
      </td>
      <td>
        <code>{slash(end)}</code>
      </td>
      <td>
        <Swatch v={v} />
      </td>
      <td>
        <Live trace={trace} brand={defaultBrand} theme={theme} told={told} />
        {seen && <small>{seen === expected ? "一致" : `不一致 ${seen}`}</small>}
      </td>
    </tr>
  );
}
/** 標準のブランドの、テーマごとの値。 */
function Themes({ trace }: { trace: Trace }) {
  return (
    <div className="matrix gl-table">
      <table>
        <caption>
          <code>{slash(semanticOf(trace.token))}</code>
        </caption>
        <thead>
          <tr>
            <th>テーマ</th>
            <th>標準の指定</th>
            <th>テーマで値を決めた場所</th>
            <th>解決値</th>
            <th>実物</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(brands[defaultBrand]?.themes ?? {}).map(([t, x]) => (
            <Row key={t} trace={trace} theme={t as Mode} name={x.name} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Traces({ list }: { list: readonly Trace[] }) {
  return list.map((x) => (
    <Slot key={x.slot} name={x.slot}>
      {x.each ? <Themes trace={x} /> : <Steps trace={x} />}
    </Slot>
  ));
}
