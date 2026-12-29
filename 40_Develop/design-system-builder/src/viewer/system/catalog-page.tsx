/**
 * 部品の一覧。
 *
 * @responsibility 目次の順と分類で、登録された見本を並べる。
 * @trace ARCH-000003
 */

import { samples } from "@product/samples";
import { useLayoutEffect, useRef, useState } from "react";
import { must } from "../../contracts/must.ts";
import { useAxes } from "./axes.tsx";
import { catalog } from "./catalog.ts";
import type { Entry } from "./detail.tsx";
import { pages } from "./product.tsx";
import { Mount, Tools } from "./sample.tsx";
import { BrandScope } from "./system.ts";

// 閲覧条件だけをページ単位で保持。見本の入力・選択は復元しない。
const viewKey =
  "gallery:" +
  location.pathname +
  ":" +
  (window === parent ? "direct" : "embedded");
function readView(): { choice?: string; query?: string; owner?: string } {
  try {
    return JSON.parse(sessionStorage.getItem(viewKey) ?? "{}") ?? {};
  } catch {
    return {};
  }
}
export function Catalog() {
  const saved = useRef(readView()).current;
  const { bar, b, t: id, valid } = useAxes();
  const [choice, filter] = useState(saved.choice ?? "");
  const [owner, from] = useState(saved.owner ?? "");
  const [query, search] = useState(saved.query ?? "");
  useLayoutEffect(() => {
    try {
      sessionStorage.setItem(viewKey, JSON.stringify({ choice, query, owner }));
    } catch {}
  }, [choice, query, owner]);
  const list = pages.flatMap((p) => catalog.filter((x) => x.key === p.id));
  const groups = [...new Set(list.map((x) => x.category as string))];
  const owners = [...new Set(list.map((x) => x.namespace as string))];
  const visible = (x: Entry) =>
    (!owner || owner === x.namespace) &&
    (!choice || choice === x.category || choice === x.key) &&
    [x.name, x.key, x.id, pages.find((p) => p.id === x.key)?.lead]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase());

  return (
    <>
      {bar}
      <Tools>
        <input
          type="search"
          placeholder="名称・用途で検索"
          aria-label="名称・用途"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {owners.length > 1 && (
          <label>
            所属
            <select value={owner} onChange={(e) => from(e.target.value)}>
              <option value="">すべて</option>
              {owners.map((o) => (
                <option key={o} value={o}>
                  {o +
                    (list.some((x) => x.namespace === o && x.custom)
                      ? "（UDC）"
                      : "（CMP）")}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          分類・対象
          <select value={choice} onChange={(e) => filter(e.target.value)}>
            <option value="">すべて</option>
            {groups.map((cat) => (
              <optgroup key={cat} label={cat}>
                <option value={cat}>{cat}すべて</option>
                {list
                  .filter((x) => x.category === cat)
                  .map((x) => (
                    <option key={x.key} value={x.key}>
                      {x.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            filter("");
            search("");
          }}
        >
          解除
        </button>
        <small role="status">
          {list.filter(visible).length} / {list.length} 件
        </small>
      </Tools>
      {!list.some(visible) && (
        <p>条件に合う項目がありません。「解除」で全件を表示できます。</p>
      )}
      {valid && (
        <BrandScope id={b} theme={id}>
          <div>
            {groups.map((cat) => {
              const items = list.filter(
                (x) => x.category === cat && visible(x),
              );
              return (
                items.length > 0 && (
                  <div key={cat}>
                    <h2 id={`category-${cat}`}>
                      {cat}
                      <small className="total">{items.length}</small>
                    </h2>
                    <div className="spec-grid">
                      {items.map((x) => {
                        const sample = must(samples[x.key]),
                          Card = sample.Card;
                        return (
                          <div
                            id={x.key}
                            key={x.key}
                            className={`spec-card${sample.wide ? " wide" : ""}`}
                          >
                            <div className="sample-name">
                              <a href={`../${x.path}`}>{x.name}</a>{" "}
                              <small>
                                {x.id} · {x.namespace}
                              </small>
                            </div>
                            <div className="sample-caption">
                              {pages.find((p) => p.id === x.key)?.lead}
                            </div>
                            <Mount
                              id={id}
                              flow={!sample.inline?.includes("card")}
                            >
                              {Card ? (
                                <Card />
                              ) : (
                                <sample.Preview c={{}} update={() => {}} />
                              )}
                            </Mount>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )
              );
            })}
          </div>
        </BrandScope>
      )}
    </>
  );
}
