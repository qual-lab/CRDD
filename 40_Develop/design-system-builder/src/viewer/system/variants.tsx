/**
 * Variations の比較表。
 *
 * @responsibility Variant・状態・対象の組を同じ枠へ並べる。部品の中の要素や書式は変えない。
 * @trace ARCH-000003
 */

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { must } from "../../contracts/must.ts";
import type { Find } from "../../contracts/sample.ts";
import { faces } from "./system.ts";

// Variations の共通描画。閲覧用の表示であり、製品の定義・Semantic Token とは混ぜない。
export type Column = { id: string; label: string };
/** selection は選択状態、expansion は開閉状態の列（OFF・ON・—）。見出しは結合せず、行ごとに Variant を示す。 */
/** target は複数の操作対象（左右など）や項目の種類を持つ部品で、比較する対象の名前。Variant ではなく、Variant の中の見出しとして並べる。 */
export type Row = {
  id: string;
  label: string;
  note?: ReactNode;
  group?: string | undefined;
  selection?: string | undefined;
  expansion?: string | undefined;
  target?: string | undefined;
};
export type Comparison = {
  layout: "matrix" | "stacked";
  rows: Row[];
  /** 横軸（matrix）または上部の切替（stacked）。1件以下なら表示しない。 */
  columns?: { label: string; values: Column[] } | undefined;
  /** matrix の表全体に同じく適用する追加の比較条件（密度など）。 */
  selector?: { label: string; values: Column[] } | undefined;
  /** null は成立しない組み合わせ。生成しない。 */
  render: (row: Row, column: Column, option?: string) => ReactNode | null;
  standard?: ((row: Row, column: Column) => boolean) | undefined;
  /** 状態を固定する対象の所有者。定義の対象要素へ状態の属性を付ける。 */
  owner?: string | undefined;
  state?: ((row: Row, column: Column) => string) | undefined;
  /** 表示に操作が要る見本だけ true。既定は操作を受け付けない固定見本。 */
  interactive?: boolean | undefined;
  note?: string | undefined;
  /** target の列の見出し（操作対象・項目など）。 */
  targetLabel?: string | undefined;
  pick?: ((row: string) => void) | undefined;
  /** 焦点を重ねられる見本。表の近くの切替で、無効でない見本に焦点の表示を重ねる。省くと無効（Disabled）以外のすべての見本。 */
  focusable?: ((row: Row, column: Column) => boolean) | undefined;
  /** 焦点を受ける要素（行ごとの CSS セレクター）。複数の操作対象を持つ部品で、比較の基準にする一つを指定する。省くと比較対象の中で最初に焦点を受けられる要素。 */
  ring?: ((row: Row) => string | Find | undefined) | undefined;
  /** 各見本の正本の状態名（読み上げ・補足に使う）。 */
  cellState?: ((row: Row, column: Column) => string) | undefined;
  /** 状態の印を付けない要素（複合部品で、表の基準にしない側の操作領域）。無効は全体の代表として両方に付ける。 */
  skip?: string | undefined;
  /** 状態を付ける比較対象（行ごとの CSS セレクター）。複数の項目を持つ部品で、対象の項目と、それを含む要素だけに状態を付ける。 */
  scope?: ((row: Row) => string | Find | undefined) | undefined;
  /** 見本の描画が実物の属性（disabled・readOnly・aria-invalid など）で示す状態。属性の印を重ねない。 */
  native?: readonly string[] | undefined;
};
const single: Column = { id: "", label: "" };

/** 定義の対象要素へ状態の属性を付け、操作なしで同じ外観を固定する。 */
const marks: Record<string, [string, string]> = {
  Hover: ["data-state", "hover"],
  Pressed: ["data-state", "press"],
  Focus: ["data-focus", "true"],
  Disabled: ["aria-disabled", "true"],
  Invalid: ["aria-invalid", "true"],
  Selected: ["data-picked", "true"],
};
function parts(state: string) {
  return state.startsWith("Selected")
    ? ["Selected", state.slice(8)].filter(Boolean)
    : [state];
}
/** 状態の印を付ける要素。操作中の見た目を描く部位が、押せる要素の中にあるときは、状態を持つ押せる要素にも付ける。 */
const carriers = (el: Element, state: string, root: Element) => {
  const at = /^(Hover|Pressed)$/.test(state)
    ? el.closest(
        "button,a,summary,:is([role=button],[role=link],[role=option],[role=tab],[role=menuitem],[role=treeitem],[role=row],[role=separator][tabindex])",
      )
    : null;
  return at && at !== el && root.contains(at) ? [el, at] : [el];
};
/** 焦点を受けられる要素。無効・Tab 順から外した要素は含めない。 */
const focusables =
  ':is(a[href],a[role=link]:not([aria-disabled=true]),button,input:not([type=hidden]),select,textarea,summary,[tabindex]):not(:disabled,[tabindex="-1"],[aria-disabled=true])';
const host = (t: string) =>
  (t.includes("&")
    ? t.slice(0, t.indexOf("&"))
    : must(t.split("::")[0])
  ).trim();
/** 焦点の枠を描く部位は、各部品の定義の FocusRing の対象。子の部品の枠は子の定義が持つ。 */
const rings = [
  ...new Set(
    faces.filter((e) => e.part === "FocusRing").map((e) => host(e.target)),
  ),
];
const isRing = (el: Element) =>
  rings.some((r) => {
    try {
      return el.matches(r);
    } catch {
      return false;
    }
  });
/** 焦点を受ける要素から、枠を描く一つの部位を決める。自分か祖先の FocusRing の部位、無ければ同じ親の中の部位（隠した入力と表示の組）、無ければ自分。 */
function ringOf(el: Element, root: Element) {
  for (let x: Element | null = el; x && x !== root; x = x.parentElement)
    if (isRing(x)) return x;
  const sibling =
    el.parentElement &&
    [...el.parentElement.children].find((c) => c !== el && isRing(c));
  return sibling ?? el;
}
/** 読み上げの役割ごとの、標準の要素。 */
const natives: Record<string, string> = {
  button: "button",
  link: "a[href]",
  radio: "input[type=radio]",
  checkbox: "input[type=checkbox]",
  textbox: "input:not([type]),input[type=text],input[type=search],textarea",
  combobox: "select",
  region: "section",
  main: "main",
  navigation: "nav",
  banner: "header",
  heading: "h1,h2,h3,h4",
};
const nameOf = (el: Element): string => {
  const by = el.getAttribute("aria-labelledby"),
    labels = (el as Partial<HTMLInputElement>).labels;
  return (
    el.getAttribute("aria-label") ??
    (by
      ? by
          .split(/\s+/)
          .map((id) => el.ownerDocument.getElementById(id)?.textContent ?? "")
          .join(" ")
      : labels?.length
        ? [...labels].map((l) => l.textContent).join(" ")
        : (el.textContent ?? ""))
  ).trim();
};
/** 比べる相手。役割と名前で指したものは、部品の内部のクラス名や並びに依存しない。 */
export function found(root: Element, at: string | Find): HTMLElement | null {
  if (typeof at === "string") return root.querySelector<HTMLElement>(at);
  const own = natives[at.role],
    list = root.querySelectorAll<HTMLElement>(
      `[role=${at.role}]${own ? `,${own}` : ""}`,
    ),
    hit = [...list].find(
      (el) => at.name === undefined || nameOf(el) === at.name,
    );
  // 選択の入力は、見えている項目の全体で比べる。
  return hit?.matches("input[type=radio],input[type=checkbox]")
    ? (hit.closest<HTMLElement>("label") ?? hit)
    : (hit ?? null);
}
/** 見本の操作中・焦点の見た目を固定する。実際の操作・選択・開閉・焦点には影響しない。 */
export function Fixed({
  owner,
  state = "Default",
  focus = false,
  skip,
  scope,
  ring,
  native = [],
  children,
}: {
  owner?: string | undefined;
  state?: string;
  focus?: boolean;
  skip?: string | undefined;
  scope?: string | Find | undefined;
  ring?: string | Find | undefined;
  native?: readonly string[] | undefined;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = must(ref.current),
      own = owner ? faces.filter((e) => e.owner === owner) : [];
    // 状態を定義している対象要素だけに付ける。焦点は焦点の枠を持つ部位、無ければ状態を持つ部位。
    // 対象に & があれば、状態を判定する要素は & の位置（親）で、子の部位ではない。
    const pick = (list: typeof own) =>
      [...new Set(list.map((e) => host(e.target)))].filter(Boolean);
    // 比較対象を限ると、その項目と、それを含む要素だけに付ける（隣の項目へ状態を広げない）。
    const zone = scope ? found(root, scope) : null;
    const inZone = (el: Element) =>
      !scope ||
      (!!zone && (el === zone || zone.contains(el) || el.contains(zone)));
    for (const name of parts(state)) {
      if (name === "Default" || native.includes(name)) continue;
      const mark = marks[name];
      if (!mark) continue;
      // 比較対象が別の部品（構成部位）のときは、その要素自身が状態を受ける。
      zone?.setAttribute(mark[0], mark[1]);
      const exact = own.filter((e) => e.state === state || e.state === name);
      for (const t of pick(exact)) {
        try {
          root.querySelectorAll(t).forEach((el) => {
            if (
              inZone(el) &&
              (!skip || name === "Disabled" || !el.matches(skip))
            )
              for (const x of carriers(el, name, root))
                x.setAttribute(mark[0], mark[1]);
          });
        } catch {}
      }
    }
    // 焦点は、実際に Tab で移る要素を一つだけ決め、その枠の部位に一本だけ重ねる。実際の焦点は動かさない。
    root.querySelectorAll("[data-focus]").forEach((el) => {
      el.removeAttribute("data-focus");
    });
    if (focus) {
      // 比較対象の項目が無効などで焦点を受けられなければ、見本全体から実際に Tab で移る要素を探す。
      const first = (base: Element | null) =>
        base &&
        [base, ...base.querySelectorAll("*")].find((el) =>
          el.matches(focusables),
        );
      // 指した項目が、入力を含む見える範囲（label）のときは、その中の入力が焦点を受ける。無効な排他選択は、下で組の移り先に替える。
      const at = ring ? found(root, ring) : null;
      let target = ring
        ? first(at) || at?.querySelector("input[type=radio]")
        : (zone && first(zone)) || first(root);
      // 排他選択（同じ name のラジオ）は、ブラウザーと同じく選択中で有効な項目、無ければ最初の有効な項目が Tab の移り先になる。
      if (
        target instanceof HTMLInputElement &&
        target.type === "radio" &&
        target.name
      ) {
        const group = [
          ...root.querySelectorAll<HTMLInputElement>("input[type=radio]"),
        ].filter(
          (i) => i.name === must(target).getAttribute("name") && !i.disabled,
        );
        target = group.find((i) => i.checked) ?? group[0] ?? null;
      }
      if (target?.matches(focusables))
        ringOf(target, root).setAttribute("data-focus", "true");
    }
  });
  return (
    <div ref={ref} className="vs-fixed">
      {children}
    </div>
  );
}
/** 定義から Variant と、Variant ごとに成立する状態を取り出す。 */
export function defined(owner: string) {
  const own = faces.filter((e) => e.owner === owner);
  const variants = [...new Set(own.map((e) => e.variant))];
  const states = (variant: string) =>
    new Set(
      own
        .filter((e) => e.variant === variant)
        .map((e) => e.state)
        .filter(Boolean),
    );
  const focus = (variant: string) =>
    own.some((e) => e.part === "FocusRing" && e.variant === variant);
  return { variants, states, focus };
}
export const stateOrder = [
  "Default",
  "Hover",
  "Focus",
  "Pressed",
  "ReadOnly",
  "Disabled",
  "Invalid",
  "Expanded",
] as const;

export function VariantsAndStates(
  p: Comparison & { stage: (x: ReactNode) => ReactNode },
) {
  const values = p.columns?.values.length ? p.columns.values : [single];
  const [chosen, choose] = useState(must(values[0]).id);
  const [option, setOption] = useState(p.selector?.values[0]?.id);
  const [focusOn, setFocus] = useState(false);
  // 無効（Disabled・SelectedDisabled）は焦点を受けない。
  const allow = (row: Row, column: Column) =>
    p.focusable
      ? p.focusable(row, column)
      : !/Disabled$/.test(p.state?.(row, column) ?? column.id);
  // 焦点を受けられる見本が一つもなければ、切替を出さない（非操作の部品）。
  const stage = useRef<HTMLDivElement>(null),
    [targets, count] = useState(0);
  useLayoutEffect(() => {
    // 状態名で決められない見本（列が独自の名前の比較など）も、描いた実物に焦点を受ける要素がなければ焦点の対象外とする。
    // 自動で付けた印（auto）は毎回外してから判定し直す。状態名から決めた印（true）は React が持つので触らない。
    for (const cell of stage.current?.querySelectorAll("[data-nofocus=auto]") ??
      [])
      cell.removeAttribute("data-nofocus");
    for (const c of stage.current?.querySelectorAll(".vs-fixed") ?? []) {
      const cell = c.closest("td,.vs-item");
      if (
        cell &&
        !cell.hasAttribute("data-nofocus") &&
        !(c.querySelector(focusables) || c.matches(focusables))
      )
        cell.setAttribute("data-nofocus", "auto");
    }
    const cells = [
      ...(stage.current?.querySelectorAll(".vs-fixed") ?? []),
    ].filter((c) => !c.closest("[data-nofocus]"));
    count(cells.length);
    // 状態の列は同じ幅にそろえ、見本が縮んで見切れないよう、最も広い見本の自然な幅を全列の幅にする（狭い画面では表の中で横に送る）。
    const table = stage.current?.querySelector("table");
    if (table) {
      table.style.removeProperty("--vs-cell");
      const widths = [
        ...table.querySelectorAll(":scope>tbody>tr>td:not(.vs-selection)"),
      ].map((td) => {
        return Math.max(
          0,
          ...[...td.children].map((c) =>
            Math.ceil(c.getBoundingClientRect().width),
          ),
        );
      });
      const max = Math.max(0, ...widths);
      if (max) table.style.setProperty("--vs-cell", `${max}px`);
    }
  });
  const named = p.rows.length > 1 || !!p.rows[0]?.label;
  // 選択状態の列は、選択を持つ行が一つでもあるときだけ出す。
  const selection = p.rows.some((r) => r.selection && r.selection !== "—");
  // 開閉状態の列も、開閉を持つ行があるときだけ出す。縦軸は Variant・選択状態・開閉状態の順。
  const expansion = p.rows.some((r) => r.expansion && r.expansion !== "—");
  // 操作対象（左右など）や項目の種類の列も、持つ行があるときだけ出す。縦軸は Variant・操作対象・選択状態・開閉状態の順。
  const targeted = p.rows.some((r) => r.target);
  // Variant の行があれば、状態や比較の列が一つでも見出し（Variant と列名）を示す。
  const head = values.length > 1 || named;
  const cell = (row: Row, column: Column) => {
    const node = p.render(row, column, option);
    if (node === null) return null;
    const state = p.state?.(row, column);
    const focus = focusOn && allow(row, column);
    // 焦点の切替で見本を作り直さない（選択・展開・入力値を保つ）ため、常に同じ包みで描く。
    const body = (
      <Fixed
        owner={p.owner}
        state={state ?? "Default"}
        focus={focus}
        skip={p.skip}
        scope={p.scope?.(row)}
        ring={p.ring?.(row)}
        native={p.native}
      >
        {node}
      </Fixed>
    );
    return p.interactive ? body : <div inert>{body}</div>;
  };
  const label = (row: Row) => (
    <>
      {p.pick ? (
        <button
          type="button"
          className="try-kind"
          onClick={() => must(p.pick)(row.id)}
        >
          {row.label}
        </button>
      ) : (
        <span>{row.label}</span>
      )}
      {row.note && <small>{row.note}</small>}
    </>
  );
  const groups = [...new Set(p.rows.map((r) => r.group ?? ""))];
  const pickers = (
    label: string,
    list: Column[],
    current: string | undefined,
    set: (id: string) => void,
  ) => (
    // biome-ignore lint/a11y/useSemanticElements: 表示の指定を要素名で変えないため、役割だけを付ける
    <div className="vs-select" role="group" aria-label={label}>
      <span>{label}</span>
      {list.map((c) => (
        <button
          type="button"
          key={c.id}
          aria-pressed={c.id === current}
          onClick={() => set(c.id)}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
  const focusToggle = targets > 0 && (
    <label className="vs-focus">
      <input
        type="checkbox"
        checked={focusOn}
        onChange={(e) => setFocus(e.target.checked)}
      />
      焦点（Focus）を重ねる
    </label>
  );
  if (p.layout === "matrix")
    return (
      <>
        {p.note && <p>{p.note}</p>}
        {p.selector &&
          p.selector.values.length > 1 &&
          pickers(p.selector.label, p.selector.values, option, setOption)}
        {focusToggle}
        {p.stage(
          // biome-ignore lint/a11y/noNoninteractiveTabindex: キーボードで動かすスクロール領域のため焦点を受ける
          <div className="vs-matrix" tabIndex={0} ref={stage}>
            <table>
              {head && (
                <thead>
                  <tr>
                    {named && <th scope="col">Variant</th>}
                    {targeted && (
                      <th scope="col">{p.targetLabel ?? "操作対象"}</th>
                    )}
                    {selection && <th scope="col">選択状態</th>}
                    {expansion && <th scope="col">開閉状態</th>}
                    {values.map((c) => (
                      <th scope="col" key={c.id}>
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              {groups.map((g) => {
                const list = p.rows.filter((r) => (r.group ?? "") === g);
                // 見出しは結合せず、各行に Variant と比較の対象を示す（どの行からが別の Variant かを読み違えない）。
                return (
                  <tbody key={g}>
                    {list.map((r) => (
                      <tr key={r.id}>
                        {named && <th scope="row">{label(r)}</th>}
                        {targeted && (
                          <th scope="row" className="vs-target">
                            {r.target ?? "—"}
                          </th>
                        )}
                        {selection && (
                          <td className="vs-selection">{r.selection ?? "—"}</td>
                        )}
                        {expansion && (
                          <td className="vs-selection">{r.expansion ?? "—"}</td>
                        )}
                        {values.map((c) => {
                          const node = cell(r, c),
                            mark = node !== null && p.standard?.(r, c),
                            name = p.cellState?.(r, c);
                          return (
                            <td
                              key={c.id}
                              data-empty={node === null || undefined}
                              data-nofocus={
                                (node !== null && !allow(r, c)) || undefined
                              }
                              title={name && name !== c.id ? name : undefined}
                            >
                              {mark && (
                                <span
                                  className="vs-mark"
                                  role="img"
                                  aria-label="標準"
                                >
                                  ●
                                </span>
                              )}
                              {node ?? (
                                <>
                                  <span className="vs-na" aria-hidden="true">
                                    —
                                  </span>
                                  <span className="vs-hidden">
                                    この組み合わせはありません
                                  </span>
                                </>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                );
              })}
            </table>
          </div>,
        )}
      </>
    );
  const column = values.find((c) => c.id === chosen) ?? must(values[0]);
  return (
    <>
      {p.note && <p>{p.note}</p>}
      {values.length > 1 &&
        pickers(must(p.columns).label, values, column.id, choose)}
      {focusToggle}
      {p.stage(
        <div className="vs-stack" ref={stage}>
          {p.rows.map((r, i) => {
            const node = cell(r, column);
            return (
              <div
                key={r.id}
                className="vs-item"
                data-group-start={
                  (i > 0 &&
                    (r.group ?? "") !== (must(p.rows[i - 1]).group ?? "")) ||
                  undefined
                }
              >
                {named && <div className="vs-label">{label(r)}</div>}
                {node ?? (
                  <p className="vs-none">この組み合わせはありません。</p>
                )}
              </div>
            );
          })}
        </div>,
      )}
    </>
  );
}
