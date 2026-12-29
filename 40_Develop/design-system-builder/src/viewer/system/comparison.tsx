/**
 * Variations の組立。
 *
 * @responsibility Variant・State は定義、比較の属性は見本の選択肢から取り、閲覧画面で作り直さない。
 * @trace ARCH-000003
 */

import type { ReactNode } from "react";
import { must } from "../../contracts/must.ts";
import { caseOption } from "../../contracts/sample.ts";
import type {
  Options,
  Sample,
  Settings,
  StateTable,
  Target,
} from "./sample.tsx";
import {
  type Comparison,
  defined,
  stateOrder,
  VariantsAndStates,
} from "./variants.tsx";

const variantOf = (s: Sample, c: Settings) =>
  Object.hasOwn(s.variants ?? {}, c.Variant ?? "")
    ? must(c.Variant)
    : must(Object.keys(s.variants ?? {})[0]);
/** 現在の設定で選べる項目。 */
export function options(s: Sample, c: Settings): [string, readonly string[]][] {
  const all: Options = s.variants
    ? { Variant: Object.keys(s.variants), ...s.variants[variantOf(s, c)] }
    : (s.options ?? {});
  return Object.entries(all).filter(([k]) => s.when?.[k]?.(c) ?? true);
}
const firsts = (list: Options) =>
  Object.fromEntries(
    Object.entries(list).map(([k, v]) => [k, must(v[0])]),
  ) as Settings;
export function defaults(s: Sample): Settings {
  return {
    ...firsts(
      s.variants
        ? { Variant: Object.keys(s.variants), ...Object.values(s.variants)[0] }
        : (s.options ?? {}),
    ),
    ...s.start,
  };
}
function stateMatrix(owner: string, s: StateTable): Omit<Comparison, "layout"> {
  const { states } = defined(owner);
  // 縦軸は Variant・選択状態・開閉状態の順。選択を持つ Variant は OFF・ON の行にし、ON の行の各列は Selected・SelectedHover・SelectedPressed・SelectedDisabled を示す。
  // Focus は列にせず、表の近くの切替で見本に重ねる。
  const select = (v: string) =>
    s.selectable === "native" ||
    ((Array.isArray(s.selectable)
      ? s.selectable.includes(v)
      : !!s.selectable) &&
      states(v).has("Selected"));
  const expand = (v: string) => !!s.expandable?.includes(v);
  // 比べる対象（左右・項目の種類）を持つ部品は、対象ごとに選択・開閉の行を作る。持たない部品は Variant だけで決める。
  const own = s.targets,
    targets = (v: string): readonly Target[] =>
      (typeof own === "function" ? own(v) : own) ?? [
        { id: "", label: "", select: select(v), expand: expand(v) },
      ];
  const any = s.rows.some((r) => targets(r.variant).some((t) => t.select)),
    anyOpen = s.rows.some((r) => targets(r.variant).some((t) => t.expand));
  const rows = s.rows.flatMap((r) => {
    const has = states(r.variant);
    return targets(r.variant).flatMap((t) => {
      const pair = !!t.select,
        both = !!t.expand;
      return (pair ? [false, true] : [false]).flatMap((on) =>
        (both ? [false, true] : [false]).map((open) => ({
          ...r,
          id:
            r.id +
            (t.id ? `@${t.id}` : "") +
            (on ? ":on" : "") +
            (open ? ":open" : ""),
          label: r.label || r.variant,
          target: own ? t.label || "—" : undefined,
          selection: pair ? (on ? "ON" : "OFF") : any ? "—" : undefined,
          expansion: both ? (open ? "ON" : "OFF") : anyOpen ? "—" : undefined,
          group: r.group,
          on,
          open,
          has,
          t,
        })),
      );
    });
  });
  // ON の行は、選択中に固有の値がなくても、選択と組み合わせて成り立つ状態を示す（値が同じでも省かない）。
  // 無効にすると閉じる契約のため、開閉状態 ON × Disabled は成り立たない（—）。無効でも開いたままの部品（openDisabled）は除く。
  const ok = (r: (typeof rows)[number], c: string) =>
    !(r.open && c === "Disabled" && !s.openDisabled) &&
    (!r.t.states || r.t.states.includes(c)) &&
    (c === "Default" || r.has.has(c) || (r.on && r.has.has(`Selected${c}`)));
  // 焦点は表の近くの切替、開閉は縦軸で示すため、どちらも列にしない。
  const values = stateOrder
    .filter(
      (c) =>
        c !== "Focus" &&
        c !== "Expanded" &&
        (!s.states || s.states.includes(c)) &&
        rows.some((r) => ok(r, c)),
    )
    .map((c) => ({ id: c, label: c }));
  const find = (id: string) => must(rows.find((r) => r.id === id));
  const named = (r: { id: string }, c: { id: string }) => {
    const x = find(r.id);
    return x.on ? (c.id === "Default" ? "Selected" : `Selected${c.id}`) : c.id;
  };
  return {
    rows,
    columns: { label: "State", values },
    owner,
    note: s.note,
    targetLabel: s.targetLabel,
    selector: s.selector && {
      label: s.selector.label,
      values: s.selector.values.map((v) => ({ id: v, label: v })),
    },
    state: named,
    cellState: named,
    skip: s.skip,
    native: s.native,
    focusable: s.focusDisabled ? () => true : undefined,
    scope:
      (s.scope || own) &&
      ((r) => {
        const x = find(r.id);
        return x.t.scope ?? s.scope?.(x.variant);
      }),
    ring:
      (s.ring || own) &&
      ((r) => {
        const x = find(r.id);
        return x.t.ring ?? s.ring?.(x.variant);
      }),
    render: (r, c, o) => {
      const x = find(r.id);
      return ok(x, c.id)
        ? s.draw(
            x.variant,
            x.on,
            o,
            x.id.replace(/(@\w+)?(:on)?(:open)?$/, ""),
            named(r, c),
            x.open,
            x.t.id || undefined,
          )
        : null;
    },
  };
}
/** その Variant を選んだときの Preview の既定値。 */
const variantDefaults = (s: Sample, v: string): Settings => ({
  ...firsts(Object.fromEntries(options(s, { Variant: v }))),
  Variant: v,
});
function axis(s: Sample) {
  if (s.previewOnly) return undefined;
  const first = Object.entries(s.options ?? {}).find(([k]) => k !== caseOption);
  return first && first[1].length > 1 ? first : undefined;
}
export function planOf(
  owner: string,
  s: Sample,
  pick: (row: string) => void,
  render: (c: Settings) => ReactNode,
): Comparison {
  const base = defaults(s);
  if (s.comparison) return s.comparison({ pick });
  if (s.states) return { layout: "matrix", ...stateMatrix(owner, s.states) };
  if (s.byVariant)
    return {
      layout: "stacked",
      rows: (s.variants
        ? Object.keys(s.variants)
        : must(must(s.options).Variant)
      ).map((id) => ({ id, label: id })),
      render: (r) => render({ ...base, ...variantDefaults(s, r.id) }),
    };
  // 個別の組立を持たない部品は Variant が Primary だけ。行に Primary を示し、Preview の比較属性を列（または上部の切替）にする。
  const a = axis(s);
  return {
    layout: s.stacked ? "stacked" : "matrix",
    interactive: !!s.interactive,
    rows: [{ id: "Primary", label: "Primary" }],
    columns: a && {
      label: a[0],
      values: a[1].map((v) => ({ id: v, label: v })),
    },
    render: (_, c) => render(a ? { ...base, [a[0]]: c.id } : base),
  };
}
export function Variations({
  owner,
  sample,
  stage,
  pick,
  render,
}: {
  owner: string;
  sample: Sample;
  stage: (x: ReactNode) => ReactNode;
  pick: (row: string) => void;
  render: (c: Settings) => ReactNode;
}) {
  return (
    <VariantsAndStates {...planOf(owner, sample, pick, render)} stage={stage} />
  );
}
