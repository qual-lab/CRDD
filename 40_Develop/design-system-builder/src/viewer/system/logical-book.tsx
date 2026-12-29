/**
 * 論理 Token の一覧。
 *
 * @responsibility 定義の構造から、すべての属性・参照の経路・公開入力を示す。生成物は読まない。
 * @trace ARCH-000003
 */

import { definitions } from "@product/definitions";
import { prefix, steps } from "@product/roles";
import { type ReactNode, useMemo, useState } from "react";
import {
  type Definition,
  idOf,
  locate,
  type Property,
} from "../../contracts/attributes.ts";
import { must } from "../../contracts/must.ts";
import { inputRule, typeOf } from "../../contracts/style-properties.ts";
import {
  movable,
  solve,
  tokenTypes,
  units,
} from "../../contracts/token-types.ts";
import { logical } from "../../registry/logical.ts";
import { Paint } from "./semantic-book.tsx";
import {
  conditions,
  differences,
  entries,
  semantic,
  written,
} from "./system.ts";

// 論理 Token（公開デザイン属性）の全件。生成物を読まず、値の解決と同じ構造を使う。
const list: readonly Definition[] = definitions;
const byKey = new Map(entries.map((e) => [e.key, e]));
const origins = {
  own: "自身",
  inherit: "継承",
  use: "利用",
  variant: "派生元の Variant",
} as const;
type Origin = keyof typeof origins;
type Row = {
  id: string;
  path: string;
  part: string[];
  property: Property;
  state: string;
  type: string;
  origin: Origin;
  changed: boolean;
};
/** 参照の経路。自身から順に、値を決める所まで進む。テーマの差がある所では、その差の参照先へ進む。 */
function route(id: string, b: string, t: string) {
  const list = [id];
  for (let key = id, at = locate(logical, id); at; at = locate(logical, key)) {
    const own = differences[b]?.[t]?.[key]?.$value;
    key =
      own === undefined
        ? must(at.slot.cells[at.state]).alias
        : typeof own === "string" && own.startsWith("{")
          ? own.slice(1, -1)
          : "";
    if (!key) break;
    list.push(key);
  }
  return list;
}
/** 物理出力を持つ、いちばん近い Token。値はここから読む。 */
const nearest = (id: string, b: string, t: string) =>
  must(route(id, b, t).find((k) => byKey.has(k)));
/** 公開入力が受ける値の説明。受ける範囲は、値を受ける判定と同じ規則（inputRule）から読む。 */
function accepts(property: Property, part: string) {
  const {
    zero,
    none,
    steps: stepped,
    time,
    list: many,
    units: relative,
    choices,
    solid,
    type,
  } = inputRule(property, part);
  return [
    ...(zero ? ["0"] : []),
    ...(solid ? [`${tokenTypes.color.label}の Token の一色（solid）`] : []),
    ...(none && !stepped ? ["None"] : []),
    ...(stepped ? ["None", ...Object.keys(steps)] : []),
    ...(choices ?? []).map(String),
    ...(time ? ["時間（ms）"] : []),
    ...(many ? [`${movable.join("・")} の並び`] : []),
    type === "keyword"
      ? "同じ属性の Token"
      : `${tokenTypes[type].label}の Token`,
    ...(relative ?? []).map((u) => `${units[u]}（${u}）`),
  ].join("・");
}
type Node = { rows: Row[]; parts: Map<string, Node>; count: number };
/** 使う場所だけの差を渡す公開入力（appearance）と、テーマが差を書ける論理 ID の一覧。部位ごとに畳む。 */
export function LogicalBook({
  owner,
  b,
  t,
}: {
  owner: string;
  b: string;
  t: string;
}) {
  const definition = list.find((d) => d.owner === owner),
    variants = definition?.variants ?? [];
  const [chosen, choose] = useState(""),
    [q, search] = useState(""),
    [only, limit] = useState(false),
    [opened, open] = useState<string[]>([]),
    [traced, trace] = useState("");
  const at = variants.includes(chosen) ? chosen : (variants[0] ?? "");
  const rows = useMemo(() => {
    const node = logical.nodes.get(`${owner}.${at}`),
      list: Row[] = [];
    if (node)
      for (const slot of node.slots.values())
        for (const [state, cell] of Object.entries(slot.cells)) {
          const part = slot.path.split(".");
          part.pop();
          const id = idOf(node, slot.path, state),
            from = cell.alias ? locate(logical, cell.alias)?.node : undefined;
          const origin: Origin =
            slot.origin === "use" || slot.origin === "inherit"
              ? slot.origin
              : from && from.owner === owner && from.variant !== at
                ? "variant"
                : "own";
          list.push({
            id,
            path: slot.path + (state ? `.${state}` : ""),
            part,
            property: slot.property,
            state,
            type: slot.type,
            origin,
            changed:
              cell.source !== undefined || !!written[b]?.[t]?.includes(id),
          });
        }
    return list;
  }, [owner, at, b, t]);
  if (!rows.length) return null;
  const word = q.trim().toLowerCase(),
    shown = rows.filter(
      (r) =>
        (!only || r.changed) &&
        (!word ||
          r.path.replaceAll(".", "/").toLowerCase().includes(word) ||
          r.path.toLowerCase().includes(word)),
    );
  const tree: Node = { rows: [], parts: new Map(), count: 0 };
  for (const r of shown) {
    let n = tree;
    n.count++;
    for (const p of r.part) {
      if (!n.parts.has(p))
        n.parts.set(p, { rows: [], parts: new Map(), count: 0 });
      n = must(n.parts.get(p));
      n.count++;
    }
    n.rows.push(r);
  }
  const theme = must(must(semantic[b])[t]),
    value = (id: string) => {
      const key = nearest(id, b, t);
      return (theme.usage[key] ?? theme.tokens[key])?.$value;
    };
  /** 条件が一致したときの値。参照の経路のうち、条件の値を持つ最初の所が決める。部品の ID では、条件よりテーマの差が優先する。 */
  const under = (c: "narrow" | "coarse", id: string): unknown => {
    for (const k of route(id, b, t)) {
      if (!k.startsWith(prefix) && differences[b]?.[t]?.[k]) return undefined;
      const found = conditions[c][k];
      if (!found) continue;
      const at = ({ id }: { id: string }) => under(c, id) ?? value(id);
      return solve(found.$type, found.$value, at);
    }
    return undefined;
  };
  /** 幅・入力方式で値が変わるとき、その値。 */
  const condition = ({ id, property }: Row) => {
    const found = (["narrow", "coarse"] as const)
      .map((c) => [c, under(c, id)] as const)
      .filter(([, v]) => v !== undefined);
    return found.length
      ? found.map(([c, v]) => (
          <div key={c}>
            {c === "narrow" ? "狭い幅" : "粗い入力"}{" "}
            <Paint value={v} type={typeOf(property)} />
          </div>
        ))
      : null;
  };
  const count = (o: Origin) => rows.filter((r) => r.origin === o).length;
  const uses =
    definition?.uses?.filter(
      (u) => !u.variant || [u.variant].flat().includes(at),
    ) ?? [];
  const line = (r: Row) => (
    <tr key={r.id} data-token={r.id}>
      <td>
        <button
          type="button"
          className="origin-trace"
          aria-expanded={traced === r.id}
          onClick={() => trace(traced === r.id ? "" : r.id)}
        >
          {r.property}
          {r.state ? ` / ${r.state}` : ""}
        </button>
        {traced === r.id && (
          <ol className="origin-route" aria-label="参照の経路">
            {route(r.id, b, t).map((k, i, all) => (
              <li key={k}>
                <code>{k.replaceAll(".", "/")}</code>
                {written[b]?.[t]?.includes(k) && (
                  <strong>（このテーマの差）</strong>
                )}
                {i === all.length - 1 && !differences[b]?.[t]?.[k] && (
                  <>
                    {" "}
                    → {byKey.get(k)?.recipe.replace(/^Value\./, "値 ") ?? ""}
                  </>
                )}
              </li>
            ))}
          </ol>
        )}
      </td>
      <td>
        {origins[r.origin]}
        {r.changed && <small>・標準から変更</small>}
      </td>
      <td>
        <Paint value={value(r.id)} type={typeOf(r.property)} />
        {condition(r)}
      </td>
      <td>{accepts(r.property, r.path.slice(0, r.path.lastIndexOf(".")))}</td>
    </tr>
  );
  const table = (list: Row[]) =>
    list.length > 0 && (
      // biome-ignore lint/a11y/useSemanticElements: 表示の指定を要素名で変えないため、役割だけを付ける
      <div
        className="input-table"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: キーボードで動かすスクロール領域のため焦点を受ける
        tabIndex={0}
        role="region"
        aria-label="公開属性の一覧"
      >
        <table>
          <thead>
            <tr>
              {[
                "属性 / 状態（押すと参照の経路）",
                "由来",
                "現在のテーマの値",
                "受ける値",
              ].map((x) => (
                <th key={x} scope="col">
                  {x}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{list.map(line)}</tbody>
        </table>
      </div>
    );
  const branch = (n: Node, path: string): ReactNode =>
    [...n.parts].map(([label, child]) => {
      const id = path + label,
        use = uses.find((u) => u.part === id),
        show = !!word || opened.includes(id);
      return (
        <div key={id} className="origin-part">
          <button
            type="button"
            aria-expanded={show}
            onClick={() =>
              open(show ? opened.filter((x) => x !== id) : [...opened, id])
            }
          >
            <span aria-hidden>{show ? "▾" : "▸"}</span> {label}{" "}
            <small>
              {child.count} 件
              {use ? `・${use.of.replace(".", " / ")} を利用` : ""}
            </small>
          </button>
          {show && (
            <div className="origin-body">
              {table(child.rows)}
              {branch(child, `${id}.`)}
            </div>
          )}
        </div>
      );
    });
  const first = must(rows[0]);
  return (
    <details className="input-book">
      <summary>
        公開デザイン属性 {rows.length} 件（自身 {count("own")}・継承{" "}
        {count("inherit")}・利用 {count("use")}
        {count("variant") ? `・派生元 ${count("variant")}` : ""}）
      </summary>
      <p>
        使う場所だけの差は appearance へ、部位 → 属性（→
        状態）で渡します。渡さない属性と undefined は現在のテーマの値のまま、0
        と false は有効な値です。例：
        <code>
          {"{" +
            first.part.join(":{") +
            ":{" +
            first.property +
            ":" +
            (first.state ? `{${first.state}:…}` : "…") +
            "}".repeat(first.part.length + 1)}
        </code>
      </p>
      <p>
        同じ属性の優先順は、appearance
        の指定、テーマの差、幅・入力方式の条件、テーマ・ブランドの標準値です。
      </p>
      {variants.length > 1 && (
        // biome-ignore lint/a11y/useSemanticElements: 表示の指定を要素名で変えないため、役割だけを付ける
        <div
          className="vs-select"
          role="group"
          aria-label="公開デザイン属性の Variant"
        >
          {variants.map((v) => (
            <button
              type="button"
              key={v}
              aria-pressed={v === at}
              onClick={() => choose(v)}
            >
              {v}
            </button>
          ))}
        </div>
      )}
      <div className="origin-tools">
        <input
          type="search"
          aria-label="公開デザイン属性を検索"
          placeholder="部位・属性で絞り込む"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <label>
          <input
            type="checkbox"
            checked={only}
            onChange={(e) => limit(e.target.checked)}
          />
          標準から変えた項目だけ
        </label>
        <small>
          {shown.length} / {rows.length} 件
        </small>
      </div>
      {table(tree.rows)}
      {branch(tree, "")}
      {!shown.length && <p>一致する属性がありません。</p>}
    </details>
  );
}
