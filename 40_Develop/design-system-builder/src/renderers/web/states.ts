/**
 * 状態を CSS の選択子へ変える規則。
 *
 * @responsibility 状態の名前ごとの選択子だけを持つ。描く要素と、種別（Added など）を示す属性は、構成から作る接続が決める。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";

const enabled =
  ":not(:disabled,[aria-disabled=true],[data-disabled=true],:has(>input:disabled),:has(>select:disabled))";
const hover = `${enabled}:is(:hover,[data-state=hover])`;
const press = `${enabled}:is(:active,[data-state=press])`;
const disabled =
  ":is(:disabled,[aria-disabled=true],[data-disabled=true],:has(>input:disabled),:has(>select:disabled))";
const selected =
  ":is([aria-current],[aria-selected=true],[aria-pressed=true],[data-on=true],[data-picked=true],:checked,[type=checkbox]:indeterminate,:has(>input:is(:checked,[type=checkbox]:indeterminate)))";
const suffix: Readonly<Record<string, string>> = {
  Default: "",
  Hover: hover,
  Pressed: press,
  Disabled: disabled,
  Selected: selected,
  SelectedHover: selected + hover,
  SelectedPressed: selected + press,
  SelectedDisabled: selected + disabled,
  ReadOnly:
    ":is([readonly],[aria-readonly=true],:has(>:is(input,textarea)[readonly]))",
  Invalid: ":is([aria-invalid=true],:has([aria-invalid=true]))",
  Focus:
    ":is(:focus-visible,[data-state=focus],[data-focus=true],:has(>input:focus-visible),:has(>select:focus-visible))",
  Expanded: ":is([open]>*,[aria-expanded=true])",
};
/** 状態を描画先の選択子へ足す。 */
export function stateful(target: string, state: string): string {
  const rule = state ? must(suffix[state]) : "";
  // 擬似要素（スクロールバーのつまみ等）は :not()・:is() を受け付けないため、Hover・Pressed は単純な擬似クラスにする。
  return target.includes("::") && (state === "Hover" || state === "Pressed")
    ? target + (state === "Hover" ? ":hover" : ":active")
    : target + rule;
}
export const hasRule = (state: string): boolean =>
  !state || Object.hasOwn(suffix, state);
