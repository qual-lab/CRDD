/**
 * 共通の役割と解決値の一覧。
 *
 * @responsibility 役割・参照の経路・テーマごとの値を示し、表示位置と開閉を保つ。値は解かない。
 * @trace ARCH-000003
 */

import { base, prefix, roles } from "@product/roles";
import {
  type CSSProperties,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  type Formula,
  type Operand,
  type RGBA,
  reached,
  settle,
} from "../../contracts/color.ts";
import type { MaterialValue } from "../../contracts/materials.ts";
import { must } from "../../contracts/must.ts";
import type { Fill, TokenType } from "../../contracts/token-types.ts";
import { useAxes } from "./axes.tsx";
import { catalog } from "./catalog.ts";
import { FillValue } from "./fill.tsx";
import { LogicalBook } from "./logical-book.tsx";
import { measuredKinds, Values } from "./measures.tsx";
import { rootPath } from "./product.tsx";
import {
  BrandScope,
  brands,
  createPortal,
  entries,
  marks,
  semantic,
} from "./system.ts";
import { branchTree, idFor, nonconforming } from "./token-path.ts";

const byKey = new Map(entries.map((e) => [e.key, e]));
const variant = (k: string) => byKey.get(k)?.variant ?? "";
const slash = (key: string) => key.replaceAll(".", "/");
const modes = Object.values(semantic).flatMap((m) => Object.values(m));
const keys = [
  ...new Set([...modes.flatMap((m) => Object.keys(m.tokens)), ...byKey.keys()]),
];
const ids = new Map(keys.map((k) => [k, idFor(k)]));
const name = (key: string) => ids.get(key) ?? slash(key);
const anchor = (key: string) => key.replaceAll(".", "-");
const root = `${rootPath}Tokens/`;
function href(k: string) {
  return `${root}semantic.html#${anchor(k)}`;
}
export function Paint({ value, type }: { value: unknown; type?: TokenType }) {
  if (type === "fill")
    return (
      <FillValue value={value as Fill} color={(c) => <Paint value={c} />} />
    );
  if (value === undefined || value === null) return <>未定義</>;
  if (typeof value !== "object") return <>{String(value)}</>;
  if (Array.isArray(value)) {
    if (!value.length) return <>影なし</>;
    return (
      <>
        {value.map((layer, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: 並びが固定で、ほかに一意の値がない
          <div className="shadow-line" key={i}>
            {typeof layer === "string" ? (
              layer
            ) : (
              <>
                <strong>{layer.inset ? "内側" : "外側"}</strong>{" "}
                <Paint value={layer.color} />
                <div>
                  {["X", "Y", "ぼかし", "広がり"].map((l, j) => (
                    <span key={l}>
                      {l}{" "}
                      <Paint
                        value={
                          layer[
                            must(["offsetX", "offsetY", "blur", "spread"][j])
                          ]
                        }
                      />
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
        ))}
      </>
    );
  }
  if (type === "material") {
    const { kind, parameters = {} } = value as MaterialValue;
    return (
      <>
        {kind === "none"
          ? "質感なし"
          : [kind, ...Object.entries(parameters).map((x) => x.join(" "))].join(
              "・",
            )}
      </>
    );
  }
  if ("components" in value && "alpha" in value) {
    const hex =
      "#" +
      (value.components as number[])
        .map((c) =>
          Math.round(c * 255)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
        .toUpperCase();
    const a = Number(value.alpha);
    return (
      <span className="ink-value" title={`${hex} / α ${a}`}>
        <i
          style={{
            background:
              "linear-gradient(" +
              hex +
              Math.round(a * 255)
                .toString(16)
                .padStart(2, "0") +
              " 0 100%),repeating-conic-gradient(#c6cfd9 0 25%,#fff 0 50%) 0 0 / 8px 8px",
          }}
        />
        {hex}
        {a < 1 ? ` · 不透明度 ${Number((a * 100).toFixed(2))}%` : ""}
      </span>
    );
  }
  if ("unit" in value && "value" in value)
    return <>{String(value.value) + value.unit}</>;
  return <>形式未対応</>;
}
/** 解決済みの値。識別色は、テーマを持つブランドから引く。 */
const tokenOf = (m: (typeof modes)[number], k: string) =>
  m.tokens[k] ??
  m.usage[k] ??
  (k === "brand.mark"
    ? marks[
        must(
          Object.keys(semantic).find((b) =>
            Object.values(must(semantic[b])).includes(m),
          ),
        )
      ]
    : undefined);
function getValue(m: (typeof modes)[number], k: string) {
  const token = tokenOf(m, k);
  if (byKey.get(k)?.property === "Opacity" && typeof token?.$value === "number")
    return <>{Number((token.$value * 100).toFixed(2))}%</>;
  return token ? (
    <Paint value={token.$value} type={token.$type} />
  ) : (
    <>参照失敗</>
  );
}
/** 式の材料。役割はリンク、式の中だけの色は見本で示す。 */
const material = (x: Operand) =>
  "ref" in x ? name(x.ref) : <Paint value={x.color} />;
function Made({ f, m }: { f: Formula; m: (typeof modes)[number] }) {
  const [a, n, b] = f.mix,
    note = f.against
      ? reached(
          f,
          settle(f, (id) => must(tokenOf(m, id)).$value as RGBA),
        )
      : "";
  return (
    <div>
      式　{material(a)}
      {b ? (
        <>
          {" "}
          {n}% ＋ {material(b)} {+(100 - n).toFixed(4)}%
        </>
      ) : (
        <> の不透明度に {n}% を掛ける</>
      )}
      {f.opaque ? "・混合後に不透明化" : ""}
      {note ? `・${note}` : ""}
    </div>
  );
}
function Trace({
  m,
  k,
  seen = [],
}: {
  m: (typeof modes)[number];
  k: string;
  seen?: string[];
}) {
  if (seen.includes(k)) return <p role="alert">循環：{name(k)}</p>;
  const made = m.formulas[k],
    next = m.links[k] ?? [];
  const exists = ids.has(k);
  return (
    <div className="trace-node">
      {seen.length && exists ? (
        <a href={href(k)}>{name(k)}</a>
      ) : (
        <strong>{name(k)}</strong>
      )}
      　{getValue(m, k)}
      {made && <Made f={made} m={m} />}
      {next.map((ref, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 並びが固定で、ほかに一意の値がない
        <Trace key={i} m={m} k={ref} seen={[...seen, k]} />
      ))}
    </div>
  );
}
function Copy({ id }: { id: string }) {
  const [msg, set] = useState(""),
    timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(id);
      set("コピーしました");
      timer.current = window.setTimeout(() => set(""), 1600);
    } catch {
      set("手動コピー");
    }
  }
  return (
    <>
      <button
        type="button"
        className="copy-id"
        aria-label={`${id} をコピー`}
        title={id}
        onClick={copy}
      >
        {/** biome-ignore lint/a11y/noSvgWithoutTitle: 操作の名前は親の要素が持つ */}
        <svg
          viewBox="0 0 20 20"
          width="17"
          height="17"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden
        >
          <rect x="7" y="6" width="10" height="11" rx="2" />
          <path d="M4 13H3V2h10v1" />
        </svg>
      </button>
      {msg && (
        <span role="status" className="copy-note">
          {msg}
          {msg === "手動コピー" && (
            <input
              readOnly
              aria-label="完全なID"
              value={id}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === "Escape") set("");
              }}
            />
          )}
        </span>
      )}
    </>
  );
}
function Options({
  label,
  items,
  value,
  set,
}: {
  label: string;
  items: string[];
  value: string;
  set: (s: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        <option value="">すべて</option>
        {[...new Set(items.filter(Boolean))].sort().map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}
/** 初めに開く枝：画面の下地に使う役割と、その群。 */
const opening = base.canvas
  .split(".")
  .slice(0, -1)
  .map((_, i, path) => `branch-${path.slice(0, i + 1).join("-")}`);
/** 閲覧画面の操作の図柄。製品の図柄には頼らない。 */
const folds = [
  ["全展開", "M5 9l7-7 7 7M5 15l7 7 7-7"],
  ["全折り畳み", "M5 2l7 6 7-6M5 22l7-6 7 6"],
] as const;
type Lookup = {
  before: number;
  section: string;
  owner: string;
  variant: string;
  q: string;
  opened: string[];
  trace: string;
  width: number;
  left: number;
  y: number;
  compare: boolean;
  highlight: string;
};
const empty: Lookup = {
  before: 0,
  section: "Base",
  owner: "",
  variant: "",
  q: "",
  opened: [],
  trace: "",
  width: 316,
  left: 0,
  y: 0,
  compare: false,
  highlight: "",
};
const scope =
  "token-book:" +
  location.pathname +
  ":" +
  (window === parent ? "direct" : "embedded") +
  ":";
function target() {
  const hash = location.hash.slice(1);
  return keys.find((k) => anchor(k) === hash || name(k) === hash);
}
function Book({ b, t, owner = "" }: { b: string; t: string; owner?: string }) {
  const list = owner ? keys.filter((k) => byKey.get(k)?.owner === owner) : keys;
  const local = !!owner,
    storage = scope + (local ? "standalone-tokens:" : "") + location.hash;
  const area = useRef<HTMLDivElement>(null),
    header = useRef<HTMLDivElement>(null);
  const [s, set] = useState<Lookup>(() => {
    try {
      const cached = sessionStorage.getItem(storage);
      if (cached) return JSON.parse(cached);
    } catch {}
    const hash = location.hash.slice(1),
      k = target();
    const own = entries.find((e) => e.owner === hash);
    const desktop =
      !local &&
      !hash &&
      matchMedia("(min-width: 900px)").matches &&
      !new URLSearchParams(location.search).has("theme");
    return {
      ...empty,
      compare: desktop,
      opened: desktop ? opening : [],
      section: (k ?? own?.key)?.split(".")[1] ?? "Base",
      owner: own?.owner ?? "",
      highlight: k ?? "",
    };
  });
  const patch = (v: Partial<Lookup>) => set((prev) => ({ ...prev, ...v }));
  const themes = Object.keys(must(brands[b]).themes),
    cols = s.compare ? themes : [t];
  const subset = local
    ? list
    : list.filter((k) => k.split(".")[1] === s.section);
  const items = subset.filter(
    (k) => !s.owner || byKey.get(k)?.owner === s.owner,
  );
  const q = s.q.trim().toLowerCase();
  const shown = items.filter(
    (k) =>
      (!s.variant || variant(k) === s.variant) &&
      (!q || [name(k), slash(k)].some((v) => v.toLowerCase().includes(q))),
  );

  const path = (k: string) =>
    name(k)
      .split("/")
      .slice(local ? 3 : 2);
  const tree = branchTree(shown, path);
  const opened = new Set(s.opened);
  const active = (k: string) => s.highlight === k;
  const cache = useRef(s);
  cache.current = s;
  function save(ev?: Event) {
    if (ev?.type === "click" && !(ev.target as Element)?.closest("a[href]"))
      return;
    try {
      sessionStorage.setItem(
        storage,
        JSON.stringify({
          ...cache.current,
          y: scrollY,
          left: area.current?.scrollLeft ?? 0,
        }),
      );
    } catch {}
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: 描き直す契機だけを依存に書く。ほかは実行時の最新値を読む
  useLayoutEffect(() => {
    function reveal() {
      const k = target();
      if (k && list.includes(k)) {
        patch({ ...empty, section: must(k.split(".")[1]), highlight: k });
        requestAnimationFrame(() =>
          document
            .getElementById(anchor(k))
            ?.scrollIntoView({ block: "center" }),
        );
      }
    }
    const restored = (() => {
      try {
        return !!sessionStorage.getItem(storage);
      } catch {
        return false;
      }
    })();
    if (!restored && target()) reveal();
    if (restored)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (area.current) area.current.scrollLeft = s.left;
          window.scrollTo(0, s.y);
        }),
      );

    document.addEventListener("click", save, true);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("click", save, true);
      window.removeEventListener("pagehide", save);
    };
  }, []);
  function toggle(id: string) {
    const top = document.getElementById(id)?.getBoundingClientRect().top;
    if (opened.has(id)) opened.delete(id);
    else opened.add(id);
    patch({ opened: [...opened] });
    requestAnimationFrame(() => {
      if (top !== undefined)
        window.scrollBy(
          0,
          (document.getElementById(id)?.getBoundingClientRect().top ?? top) -
            top,
        );
    });
  }
  function trace(k: string, col: string) {
    const m = must(must(semantic[b])[col]),
      entry = byKey.get(k);
    const rev = keys.filter((key) => m.links[key]?.includes(k));
    const source = catalog.find((c) => c.key === entry?.owner);
    return (
      <div className="trace-box">
        <strong>{must(must(brands[b]).themes[col]).name}</strong>　
        <button type="button" onClick={() => patch({ trace: "" })}>
          閉じる
        </button>
        <Trace m={m} k={k} />
        {entry && source && (
          <div>
            <a href={rootPath + source.path}>{source.name}</a>
            {"　"}
            {[entry.target, entry.cssProperty].filter(Boolean).join(" → ")}
          </div>
        )}
        {rev.length > 0 && (
          <details>
            <summary>直接の利用先 {rev.length}</summary>
            {rev.map((r) => (
              <div key={r}>
                <a href={href(r)}>{name(r)}</a>
              </div>
            ))}
          </details>
        )}
      </div>
    );
  }
  function render(nodes: typeof tree.tree, depth = 0): React.ReactNode {
    return [...nodes.values()].map((n) => {
      const k = must(n.keys[0]),
        leaf = !n.children.size,
        info = byKey.get(k),
        id = anchor(k);
      const open = opened.has(n.id) || !!q || n.keys.some(active);
      const expanded = cols.find((col) => s.trace === `${k}:${col}`);
      return (
        <div
          key={n.id}
          className="branch"
          style={{ "--depth": depth } as CSSProperties}
        >
          {leaf ? (
            <>
              <div
                className={`tk-row${active(k) ? " found" : ""}`}
                data-token={name(k)}
                id={id}
              >
                <div className="tk-key" title={name(k)}>
                  <details>
                    <summary>{n.label}</summary>
                    <code>{name(k)}</code>
                    <p>
                      {roles[k.slice(prefix.length)]?.use}{" "}
                      {roles[k.slice(prefix.length)]?.change ?? info?.target}
                    </p>
                    {info && (
                      <p>
                        {[info.cssProperty, info.type]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                    {keys.some((r) =>
                      must(must(semantic[b])[t]).links[r]?.includes(k),
                    ) && (
                      <button
                        type="button"
                        onClick={() => patch({ trace: `${k}:${t}` })}
                      >
                        利用先を見る
                      </button>
                    )}
                  </details>
                  <Copy id={name(k)} />
                  {nonconforming(k, byKey.get(k)) && (
                    <span className="id-bad">命名不整合</span>
                  )}
                </div>
                {cols.map((col) => {
                  const m = must(must(semantic[b])[col]),
                    formula = m.formulas[k],
                    alias = m.links[k]?.length || formula;
                  return (
                    <div className="tk-cell" key={col}>
                      {getValue(m, k)}
                      {!!alias && (
                        <button
                          type="button"
                          aria-label={
                            name(k) +
                            " " +
                            col +
                            (formula ? " の式" : " の参照経路")
                          }
                          title={formula ? "式" : "参照経路"}
                          aria-expanded={expanded === col}
                          onClick={() =>
                            patch({
                              trace: expanded === col ? "" : `${k}:${col}`,
                            })
                          }
                        >
                          {formula ? "ƒ" : "↗"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              {expanded && trace(k, expanded)}
            </>
          ) : (
            <>
              <div className="tk-row parent" id={n.id}>
                <button
                  type="button"
                  className="tk-key"
                  aria-expanded={open}
                  onClick={() => {
                    if (q) return;
                    if (n.keys.some(active)) {
                      for (const branch of tree.parents)
                        if (
                          shown.some(
                            (key) =>
                              active(key) &&
                              `branch-${path(key).join("-")}`.startsWith(
                                `${branch}-`,
                              ),
                          )
                        )
                          opened.add(branch);
                      opened.delete(n.id);
                      patch({ opened: [...opened], highlight: "" });
                    } else toggle(n.id);
                  }}
                >
                  <span aria-hidden>{open ? "▾" : "▸"}</span>
                  {n.label}
                  <small>{n.keys.length}</small>
                </button>
              </div>
              {open && render(n.children, depth + 1)}
            </>
          )}
        </div>
      );
    });
  }
  const toolbar = (
    <div className="picker token-tools">
      {!local && (
        <div className="axis-tabs">
          {["Base", "Components"].map((tab) => (
            <button
              type="button"
              key={tab}
              aria-pressed={tab === s.section}
              onClick={() =>
                patch({
                  ...empty,
                  section: tab,
                  width: s.width,
                  compare: s.compare,
                })
              }
            >
              {tab}
            </button>
          ))}
        </div>
      )}
      {!local && s.section !== "Base" && (
        <Options
          label="対象"
          items={subset.map((k) => must(byKey.get(k)).owner)}
          value={s.owner}
          set={(owner) => patch({ owner, variant: "", highlight: "" })}
        />
      )}
      {(local || s.section !== "Base") && (
        <Options
          label="Variant"
          items={items.map(variant)}
          value={s.variant}
          set={(variant) => patch({ variant })}
        />
      )}
      <input
        type="search"
        aria-label="IDを検索"
        placeholder="ID の一部を検索"
        value={s.q}
        onChange={(e) => {
          if (!local && !s.q) {
            patch({ before: window.scrollY });
            document
              .querySelector(".tk-grid")
              ?.scrollIntoView({ block: "start" });
          }
          patch({ q: e.target.value });
          if (!local && !e.target.value)
            requestAnimationFrame(() => scrollTo(0, s.before));
        }}
      />
      <button
        type="button"
        disabled={themes.length < 2}
        aria-pressed={s.compare}
        onClick={() => patch({ compare: !s.compare })}
      >
        全テーマ比較
      </button>
      <button
        type="button"
        onClick={() =>
          patch({
            ...empty,
            section: s.section,
            width: s.width,
            compare: s.compare,
          })
        }
      >
        解除
      </button>
      <small>
        {shown.length} / {subset.length} 件
      </small>
    </div>
  );
  if (!list.length)
    return <p>独自トークンはありません。構成部品の定義を参照してください。</p>;
  const body = (
    <div className="token-book">
      {local
        ? toolbar
        : createPortal(toolbar, must(document.getElementById("page-tools")))}

      {cols.length > 1 && (
        <div className="compare-jump">
          {cols.map((c, i) => (
            <button
              type="button"
              key={c}
              onClick={() => {
                const el = area.current;
                if (el)
                  el.scrollLeft =
                    i *
                    (header.current
                      ?.querySelector("strong")
                      ?.getBoundingClientRect().width ?? 0);
              }}
            >
              {must(must(brands[b]).themes[c]).name}
            </button>
          ))}
        </div>
      )}
      <div
        className="tk-grid"
        style={
          { "--key": `${s.width}px`, "--cols": cols.length } as CSSProperties
        }
      >
        <div className="tk-fixed" ref={header}>
          <div className="tk-row">
            <div className="tk-key">
              ID{" "}
              {folds.map(([name, path], i) => (
                <button
                  type="button"
                  key={name}
                  title={name}
                  aria-label={name}
                  disabled={!!q}
                  onClick={() =>
                    patch(
                      !i
                        ? { opened: tree.parents }
                        : { opened: [], highlight: "" },
                    )
                  }
                >
                  {/** biome-ignore lint/a11y/noSvgWithoutTitle: 操作の名前は親の要素が持つ */}
                  <svg
                    aria-hidden
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    fill="none"
                    strokeWidth="2"
                  >
                    <path d={path} />
                  </svg>
                </button>
              ))}
              {/** biome-ignore lint/a11y/useSemanticElements: 表示の指定を要素名で変えないため、役割だけを付ける */}
              <span
                role="separator"
                aria-label="ID列幅"
                aria-orientation="vertical"
                tabIndex={0}
                aria-valuenow={s.width}
                aria-valuemin={150}
                aria-valuemax={680}
                onKeyDown={(e) => {
                  if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                    e.preventDefault();
                    patch({
                      width: Math.max(
                        150,
                        Math.min(
                          680,
                          s.width + (e.key === "ArrowRight" ? 16 : -16),
                        ),
                      ),
                    });
                  }
                }}
                onPointerDown={(e) =>
                  e.currentTarget.setPointerCapture(e.pointerId)
                }
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId))
                    patch({
                      width: Math.max(
                        150,
                        Math.min(
                          680,
                          e.clientX -
                            must(header.current).getBoundingClientRect().left,
                        ),
                      ),
                    });
                }}
              />
            </div>
            {cols.map((c) => (
              <strong key={c}>{must(must(brands[b]).themes[c]).name}</strong>
            ))}
          </div>
        </div>
        <div
          className="tk-scroll"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: キーボードで動かすスクロール領域のため焦点を受ける
          tabIndex={0}
          ref={area}
          onScroll={(e) => {
            must(header.current).scrollLeft = e.currentTarget.scrollLeft;
          }}
        >
          {render(tree.tree)}
          {!shown.length && <p>一致する ID がありません。</p>}
        </div>
      </div>
      {shown.some((k) => nonconforming(k, byKey.get(k))) && (
        <p className="id-note" role="note">
          命名体系に合わない ID
          があります（行に「命名不整合」と表示）。正本の定義を直してください。
        </p>
      )}
    </div>
  );
  return body;
}
export function OwnerBook({
  owner,
  b,
  t,
}: {
  owner: string;
  b: string;
  t: string;
}) {
  return (
    <>
      <LogicalBook owner={owner} b={b} t={t} />
      <Book owner={owner} b={b} t={t} />
    </>
  );
}
export function SemanticBook() {
  const { bar, b, t } = useAxes();
  const [route, go] = useState(location.hash);
  useEffect(() => {
    const onRoute = () => go(location.hash);
    window.addEventListener("hashchange", onRoute);
    return () => window.removeEventListener("hashchange", onRoute);
  }, []);
  return (
    <>
      {bar}
      <Book key={route} b={b} t={t} />
      {measuredKinds.length > 0 &&
        createPortal(
          (["Type", "Spacing", "Dimensions", "Shape"] as const).map(
            (k, i) =>
              measuredKinds.includes(k) && (
                <details
                  key={k}
                  id={["type", "spacing", "dimensions", "shape"][i]}
                  open={
                    location.hash ===
                    `#${["scale", "spacing", "dimensions", "shape"][i]}`
                  }
                >
                  <summary>
                    {
                      [
                        "文字の役割と書体",
                        "余白の使い分け",
                        "操作領域の寸法",
                        "形状と境界",
                      ][i]
                    }
                  </summary>
                  <BrandScope key={b} id={b} theme={t}>
                    <Values kind={k} focus={t} />
                  </BrandScope>
                </details>
              ),
          ),
          must(document.getElementById("scale")),
        )}
    </>
  );
}
