/**
 * 見本のブランド・テーマの選択と比較。
 *
 * @responsibility 選択と比較軸を保ち、見本を選んだ環境で並べる。値は変えない。
 * @trace ARCH-000003
 */

import { useEffect, useLayoutEffect, useState } from "react";
import { must } from "../../contracts/must.ts";
import { chooseFrom } from "../common/choice.ts";
import { type Axes, axesEvent, embedded } from "../common/index.ts";
import {
  brands,
  createPortal,
  defaultBrand,
  defaultMode,
  type Mode,
} from "./system.ts";

type Axis = "single" | "theme" | "brand";
type Choices = Record<string, string>;
const available = Object.fromEntries(
  Object.entries(brands)
    .filter(([, b]) => !b.reason)
    .map(([id, b]) => [id, b.name]),
);
const storage =
  "product-axes:" +
  new URL(
    must(document.querySelector<HTMLScriptElement>('script[src$="/system.js"]'))
      .src,
  ).pathname +
  ":" +
  (window === parent ? "direct" : "embedded");
const query = new URLSearchParams(location.search);
function initial(key: string) {
  if (query.has(key)) return must(query.get(key));
  try {
    return sessionStorage.getItem(storage + key) ?? "";
  } catch {
    return "";
  }
}
function choose(
  label: string,
  items: Choices,
  value: string,
  base: string,
  set: (k: string) => void,
  all?: string,
) {
  const a = chooseFrom(items, value, base, all);
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={a.all ? "" : a.value}
        disabled={a.disabled}
        onChange={(e) => set(e.target.value)}
      >
        {a.all || !a.value ? (
          <option value="">{a.all || a.reason || "選択してください"}</option>
        ) : null}
        {!a.all &&
          Object.entries(items).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
      </select>
    </label>
  );
}
export function useAxes({
  brand = true,
  theme = true,
  compare = false,
  allThemes = false,
  initialAxis = "single",
  initialTheme = "",
} = {}) {
  const [b, setB] = useState(
    () => chooseFrom(available, initial("brand"), defaultBrand).value,
  );
  const options = Object.fromEntries(
    Object.entries(brands[b]?.themes ?? {}).map(([key, val]) => [
      key,
      val.name,
    ]),
  );
  const initialMode = brands[b]?.defaultTheme ?? defaultMode;
  const [requested, setT] = useState(
    () =>
      chooseFrom(
        options,
        query.get("theme") ?? (initialTheme || initial("theme")),
        initialMode,
      ).value as Mode,
  );
  const t = (
    Object.hasOwn(options, requested) ? requested : initialMode
  ) as Mode;
  const [axis, switchTo] = useState<Axis>(
    allThemes
      ? "theme"
      : compare && (initialAxis === "theme" || initialAxis === "brand")
        ? initialAxis
        : "single",
  );
  const compatible = Object.entries(available).filter(([id]) =>
    Object.hasOwn(must(brands[id]).themes, t),
  );
  const enough = {
    brand: compatible.length > 1,
    theme: Object.keys(options).length > 1,
    single: true,
  };
  const actual = enough[axis] ? axis : "single";
  function save(k: string, v: string) {
    try {
      sessionStorage.setItem(storage + k, v);
    } catch {}
    window.dispatchEvent(new CustomEvent(`sample-${k}`, { detail: v }));
  }
  // 共通の入口で選んだブランドとテーマに従う。変更の知らせは、下の save が返す。
  useEffect(() => {
    const follow = (e: Event) => {
      const next = (e as CustomEvent<Axes>).detail;
      if (brand && next.brand && Object.hasOwn(available, next.brand))
        setB(next.brand);
      if (theme && next.theme) setT(next.theme as Mode);
    };
    window.addEventListener(axesEvent, follow);
    return () => window.removeEventListener(axesEvent, follow);
  }, [brand, theme]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 描き直す契機だけを依存に書く。ほかは実行時の最新値を読む
  useLayoutEffect(() => {
    if (brand && b) save("brand", b);
    if (theme && t) save("theme", t);
  }, [b, t]);
  const rows =
    actual === "theme"
      ? Object.keys(options).map((id) => ({
          b,
          t: id as Mode,
          label: must(options[id]),
        }))
      : actual === "brand"
        ? compatible.map(([id, label]) => ({ b: id, t, label }))
        : [{ b, t, label: "" }];
  // 共通の入口の中では、入口のブランドとテーマの選択が全章に効く。ページの側には重ねて出さない。
  const bar = (
    <div className="picker axes">
      {!embedded &&
        brand &&
        choose(
          "ブランド",
          available,
          b,
          defaultBrand,
          (id) => {
            setB(id);
            setT(
              (Object.hasOwn(must(brands[id]).themes, t)
                ? t
                : must(brands[id]).defaultTheme) as Mode,
            );
          },
          actual === "brand" ? "全ブランド" : "",
        )}
      {!embedded &&
        theme &&
        choose(
          "テーマ",
          options,
          t,
          initialMode,
          (v) => setT(v as Mode),
          actual === "theme" ? "全テーマ" : "",
        )}
      {compare && (
        // biome-ignore lint/a11y/useSemanticElements: 表示の指定を要素名で変えないため、役割だけを付ける
        <div className="axis-tabs" role="group" aria-label="比較">
          {(["single", "theme", "brand"] as const).map((k, i) => (
            <button
              type="button"
              key={k}
              title={
                !enough[k]
                  ? (k === "theme" ? "テーマ" : "ブランド") +
                    "の比較には2件以上必要です。"
                  : undefined
              }
              disabled={!enough[k]}
              aria-pressed={actual === k}
              onClick={() => switchTo(k)}
            >
              {["単体表示", "テーマ比較", "ブランド比較"][i]}
            </button>
          ))}
        </div>
      )}

      {Object.entries(brands).map(([id, x]) =>
        x.reason && brand ? (
          <small key={id}>
            {x.name}：{x.reason}
          </small>
        ) : null,
      )}
    </div>
  );
  const tools = document.getElementById("page-tools");
  return {
    bar:
      embedded && !compare
        ? null
        : tools && (brand || theme)
          ? createPortal(bar, tools)
          : bar,
    b,
    t,
    rows,
    actual,
    valid: (!brand || !!b) && (!theme || !!t),
  };
}
