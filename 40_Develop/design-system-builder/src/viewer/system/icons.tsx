/**
 * 図柄の一覧。
 *
 * @responsibility 図柄の検索・分類・寸法の切替と、いまのブランドでの差替えの有無を示す。図柄の描き方と分類は、案内の JSON が持つ。
 * @trace ARCH-000003
 */

import { iconKeys, symbols } from "@crdd/design/icons";
import { useState } from "react";
import type { IconsFile } from "../../contracts/guide.ts";
import { must } from "../../contracts/must.ts";
import { useAxes } from "./axes.tsx";
import { scenes } from "./guide.ts";
import { Placed } from "./placed.tsx";
import { Mount, Tools } from "./sample.tsx";
import { BrandScope, brands } from "./system.ts";

export function Icons({ file }: { file: IconsFile }) {
  const { bar, b, t, valid } = useAxes(),
    { use, brand } = file,
    sizes = must(scenes[must(use.scene)]?.options?.[file.size]),
    [query, search] = useState(""),
    [group, pick] = useState(""),
    [size, resize] = useState(use.choices?.[file.size] ?? must(sizes[0])),
    asset = must(brands[b]),
    theme = must(asset.themes[t]),
    names = [...(brand ? [brand.name] : []), ...Object.keys(file.groups)],
    match = (label: string, g: string) =>
      (!group || group === g) &&
      label.toLowerCase().includes(query.toLowerCase()),
    groupOf = (key: string) =>
      Object.keys(file.groups).find((g) => file.groups[g]?.includes(key)) ??
      file.other;
  return (
    <>
      {bar}
      <Tools>
        <input
          type="search"
          aria-label="図柄を検索"
          placeholder="名称または用途"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <label>
          分類
          <select value={group} onChange={(e) => pick(e.target.value)}>
            <option value="">すべて</option>
            {[...new Set([...names, file.other])].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          表示寸法
          <select value={size} onChange={(e) => resize(e.target.value)}>
            {sizes.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </Tools>
      {valid && (
        <BrandScope id={b} theme={t}>
          <Mount id={t} flow>
            <div className="symbol-grid" id="brand">
              {brand &&
                (["logo", "image"] as const).map((kind) => {
                  const at = theme[kind] || asset[kind],
                    label = Object.keys(brand.choices)[kind === "logo" ? 0 : 1];
                  return (
                    label &&
                    match(label + kind + at, brand.name) && (
                      <div key={kind}>
                        <Placed
                          use={brand.use}
                          c={{ ...brand.choices[label], [file.size]: size }}
                        />
                        {label}
                        <small>
                          {brand.name} ·{" "}
                          {theme[kind] ? "テーマ別素材" : "ブランド共通"} ·{" "}
                          {size}
                          <br />
                          Brands/{b}/{at}
                        </small>
                      </div>
                    )
                  );
                })}
              {iconKeys.map((k) => {
                const { name } = symbols[k],
                  g = groupOf(k),
                  own = theme.icons?.[k] || asset.icons[k];
                return (
                  match(`${k}${name}`, g) && (
                    <div key={k}>
                      <Placed
                        use={use}
                        c={{ [file.size]: size }}
                        set={{ [file.key]: k }}
                      />
                      {name}
                      <details>
                        <summary>{k}</summary>
                        {g} · {size}
                        <br />
                        {theme.icons?.[k]
                          ? t
                          : asset.icons[k]
                            ? b
                            : "共通の図柄"}
                        <br />
                        {own ? "図柄差替" : "共通図形に着色"}
                      </details>
                    </div>
                  )
                );
              })}
            </div>
          </Mount>
        </BrandScope>
      )}
    </>
  );
}
