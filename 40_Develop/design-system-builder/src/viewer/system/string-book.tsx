/**
 * 文言の一覧。
 *
 * @responsibility 意味 ID ごとの訳・出どころ・利用箇所と、ブランド・ロケールごとの翻訳の状況を示す。解決と集計は共通の処理に任せ、文言や件数を手で持たない。
 * @trace ARCH-000003
 */

import { index } from "@product/string-index";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { must } from "../../contracts/must.ts";
import {
  resolveString,
  sourceNames,
  stringState,
} from "../../contracts/strings.ts";
import type { StringRow } from "../../registry/string-index.ts";
import { pages, partLink, rootPath } from "./product.tsx";
import { brands } from "./system.ts";

const { strings, rows, names, review } = index,
  brandIds = Object.keys(strings.locales),
  /** 一つのロケールだけを見せる幅。 */
  narrowAt = 760,
  every = "";
const kinds = {
  composition: "構成",
  initial: "既定値",
  property: "算出値",
  method: "処理",
} as const;
const anchor = (id: string) => `string-${id.replaceAll(".", "-")}`;
/** 定義の表示。部品は見本へのリンクにする。 */
function Defined({ id }: { id: string }) {
  const key = names[id] ?? "",
    page = pages.find((p) => p.id === key);
  return page ? (
    partLink(key)
  ) : (
    <>
      {id} {key && <small>{key}</small>}
    </>
  );
}
const listed = (ids: readonly string[]): ReactNode =>
  ids.map((id, i) => (
    <span key={id}>
      {i > 0 && "・"}
      <a href={`#${anchor(id)}`}>
        <code>{id}</code>
      </a>
    </span>
  ));
/** ブランドとロケールごとの翻訳の状況。 */
function Progress() {
  return (
    <div className="matrix string-progress">
      <table>
        <caption>翻訳の状況（意味ID を一度だけ数える）</caption>
        <thead>
          <tr>
            {[
              "ブランド",
              "ロケール",
              "対象",
              "翻訳済み",
              "未翻訳",
              "率",
              "一覧",
            ].map((x) => (
              <th key={x} scope="col">
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {brandIds.flatMap((brand) =>
            must(strings.locales[brand]).map((locale) => {
              const s = stringState(strings, { brand, locale });
              return (
                <tr key={`${brand} ${locale}`}>
                  <th scope="row">{brands[brand]?.name ?? brand}</th>
                  <td>
                    <code>{locale}</code>
                  </td>
                  <td>{s.total}</td>
                  <td>{s.translated}</td>
                  <td>{s.untranslated.length}</td>
                  <td>
                    {s.total
                      ? `${Math.floor((s.translated / s.total) * 1000) / 10}%`
                      : "対象なし"}
                  </td>
                  <td>
                    <a
                      href={`${rootPath}Brands/${brand}/Strings/${locale}.csv`}
                    >
                      CSV
                    </a>
                  </td>
                </tr>
              );
            }),
          )}
        </tbody>
      </table>
    </div>
  );
}
function Uses({ row }: { row: StringRow }) {
  if (!row.uses.length) return <small>使う定義がありません</small>;
  const reached = [...new Set(row.routes.map((r) => must(r.at(-1))))];
  return (
    <details>
      <summary>
        {row.uses.length} か所
        {reached.length ? `・届く先 ${reached.length}` : ""}
      </summary>
      <ul>
        {row.uses.map((u) => (
          <li key={`${u.owner} ${u.at} ${u.when ?? ""}`}>
            <Defined id={u.owner} /> {u.at}
            <small>
              {" "}
              {kinds[u.kind]}
              {u.when && `・${u.when} のとき`}
            </small>
          </li>
        ))}
      </ul>
      {row.routes.length > 0 && (
        <details>
          <summary>置く側への経路 {row.routes.length}</summary>
          <ul>
            {row.routes.map((r) => (
              <li key={r.join()}>
                {r.map((id) => `${id} ${names[id] ?? ""}`).join(" → ")}
              </li>
            ))}
          </ul>
        </details>
      )}
    </details>
  );
}
function Said({
  row,
  brand,
  locale,
}: {
  row: StringRow;
  brand: string;
  locale: string;
}) {
  const { text, source, dictionary } = resolveString(
    strings,
    { brand, locale },
    row.id,
  );
  return (
    <td lang={source === "Draft" ? strings.defaultLocale : locale}>
      <span className="string-text">{text}</span>
      <small className="string-source" data-source={source}>
        {sourceNames[source]}
      </small>
      {dictionary && (
        <small>
          {dictionary.file}
          {text !== row.draft && (
            <>
              <br />
              仮文言 {row.draft}
            </>
          )}
        </small>
      )}
    </td>
  );
}
export function StringBook() {
  const box = useRef<HTMLDivElement>(null),
    [narrow, setNarrow] = useState(false),
    [brand, setBrand] = useState(() => {
      const asked = new URLSearchParams(location.search).get("brand");
      return asked && brandIds.includes(asked) ? asked : (brandIds[0] ?? "");
    }),
    [picked, setPicked] = useState(every),
    [query, setQuery] = useState(""),
    [user, setUser] = useState(every),
    [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const at = must(box.current),
      watch = new ResizeObserver(() => {
        setNarrow(at.clientWidth < narrowAt);
      });
    watch.observe(at);
    return () => {
      watch.disconnect();
    };
  }, []);
  // 意味 ID へのリンクは、一覧を描いた後に位置を合わせる。
  useEffect(() => {
    if (location.hash)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);
  const locales = strings.locales[brand] ?? [],
    one = locales.includes(picked) ? picked : narrow ? (locales[0] ?? "") : "",
    shown = one ? [one] : locales,
    word = query.trim().toLowerCase(),
    users = [
      ...new Set(
        rows.flatMap((r) => [
          ...r.uses.map((u) => u.owner),
          ...r.routes.flat(),
        ]),
      ),
    ].sort(),
    found = rows.filter(
      (r) =>
        (!user ||
          r.uses.some((u) => u.owner === user) ||
          r.routes.some((x) => x.includes(user))) &&
        (!open ||
          shown.some(
            (locale) =>
              resolveString(strings, { brand, locale }, r.id).source ===
              "Draft",
          )) &&
        (!word ||
          [
            r.id,
            r.draft,
            r.description,
            ...shown.map(
              (locale) => resolveString(strings, { brand, locale }, r.id).text,
            ),
          ].some((x) => x.toLowerCase().includes(word))),
    );
  return (
    <div className="string-book" ref={box}>
      <Progress />
      <h2 id="strings">意味ID と訳</h2>
      <div className="picker string-tools">
        {brandIds.length > 1 && (
          <label>
            ブランド{" "}
            <select
              value={brand}
              onChange={(e) => {
                setBrand(e.target.value);
              }}
            >
              {brandIds.map((b) => (
                <option key={b} value={b}>
                  {brands[b]?.name ?? b}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          ロケール{" "}
          <select
            value={one}
            onChange={(e) => {
              setPicked(e.target.value);
            }}
          >
            {!narrow && <option value={every}>すべて</option>}
            {locales.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label>
          使う定義{" "}
          <select
            value={user}
            onChange={(e) => {
              setUser(e.target.value);
            }}
          >
            <option value={every}>すべて</option>
            {users.map((id) => (
              <option key={id} value={id}>
                {id} {names[id]}
              </option>
            ))}
          </select>
        </label>
        <label>
          検索{" "}
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={open}
            onChange={(e) => {
              setOpen(e.target.checked);
            }}
          />{" "}
          未翻訳のみ
        </label>
        <span role="status">
          {rows.length ? `${found.length} / ${rows.length} 件` : "対象なし"}
        </span>
      </div>
      <div className="matrix string-table">
        <table>
          <thead>
            <tr>
              <th scope="col">意味ID</th>
              {shown.map((l) => (
                <th key={l} scope="col">
                  {l}
                </th>
              ))}
              <th scope="col">使う場所</th>
            </tr>
          </thead>
          <tbody>
            {found.map((r) => (
              <tr key={r.id} id={anchor(r.id)}>
                <th scope="row">
                  <code>{r.id}</code>
                  <small>
                    {r.description}
                    {Object.entries(r.parameters).map(([k, p]) => (
                      <span key={k}>
                        <br />
                        {`{${k}}`} {p.type}
                        {p.example && ` 例 ${p.example}`}
                        {p.note && ` ${p.note}`}
                      </span>
                    ))}
                  </small>
                </th>
                {shown.map((l) => (
                  <Said key={l} row={r} brand={brand} locale={l} />
                ))}
                <td>
                  <Uses row={r} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!found.length && rows.length > 0 && (
        <p>条件に一致する意味ID はありません。</p>
      )}
      <h2 id="review">見直す候補</h2>
      <p>生成は止めません。統合や削除は、意味と使う場面を見て人が決めます。</p>
      <details>
        <summary>使う定義がない意味ID {review.unused.length}</summary>
        <p>{listed(review.unused)}</p>
      </details>
      <details>
        <summary>同じ仮文言の、別の意味ID {review.same.length} 組</summary>
        <ul>
          {review.same.map((g) => (
            <li key={g[0]}>
              「{strings.entries[must(g[0])]?.draft}」 {listed(g)}
            </li>
          ))}
        </ul>
      </details>
      <details>
        <summary>書き方だけが違う仮文言 {review.near.length} 組</summary>
        <ul>
          {review.near.map((g) => (
            <li key={g[0]}>{listed(g)}</li>
          ))}
        </ul>
      </details>
      <details>
        <summary>
          定義や描画に直に書いた、文言かもしれない文字 {review.literals.length}
        </summary>
        <ul>
          {review.literals.map((x) => (
            <li key={`${x.owner} ${x.at} ${x.text}`}>
              <Defined id={x.owner} /> {x.at} 「{x.text}」
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
