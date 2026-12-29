/**
 * 組み込みの入力（@Input）。
 *
 * @responsibility 文字・日付・印の入力を、ブラウザの標準の要素で受け、値の変化と確定だけを知らせる。値の判断と見せ方は定義が持つ。
 * @trace ARCH-000003
 */
import {
  type ChangeEvent,
  createElement,
  type KeyboardEvent,
  type Ref,
  useLayoutEffect,
} from "react";
import { useChoiceName, useField } from "../field.ts";
import {
  attributesOf,
  type Common,
  type Focused,
  keyed,
  useElement,
} from "./shared.ts";

/** 役割 → 要素の種類。 */
const types = {
  Text: "text",
  Search: "search",
  Multiline: undefined,
  Date: "date",
  DateTime: "datetime-local",
  Checkbox: "checkbox",
  Radio: "radio",
} as const;
export type InputRole = keyof typeof types;
type Element = HTMLInputElement | HTMLTextAreaElement;
export type InputProps = Common &
  Focused & {
    ref?: Ref<never> | undefined;
    role?: InputRole | undefined;
    disabled?: boolean | undefined;
    required?: boolean | undefined;
    invalid?: boolean | undefined;
    readOnly?: boolean | undefined;
    value?: string | undefined;
    onEdit?: ((value: string) => void) | undefined;
    onCommit?: ((value: string) => void) | undefined;
    placeholder?: string | undefined;
    autoComplete?: string | undefined;
    rows?: number | undefined;
    min?: string | undefined;
    max?: string | undefined;
    checked?: boolean | undefined;
    mixed?: boolean | undefined;
    onCheck?: ((checked: boolean) => void) | undefined;
    group?: string | undefined;
  };
const selects = (at: () => Element) => ({
  selectAll: () => {
    at().focus({ preventScroll: true });
    at().select();
  },
});
export function Input(p: InputProps) {
  const role = p.role ?? "Text",
    { at, attach } = useElement<Element>(p.ref, p, selects),
    ticks = role === "Checkbox" || role === "Radio",
    outer = useField(),
    among = useChoiceName(),
    // 印の入力は、自分の名前を必ず持つ。
    field = ticks ? undefined : outer,
    look = attributesOf(p, "Text", "ui-input"),
    mixed = p.mixed ?? false;
  useLayoutEffect(() => {
    if (at.current instanceof HTMLInputElement && ticks)
      at.current.indeterminate = mixed;
  }, [at, mixed, ticks]);
  const attributes: Record<string, unknown> = {
    ...look,
    ref: attach,
    disabled: p.disabled,
    required: p.required,
    tabIndex: p.tabStop === undefined ? undefined : p.tabStop ? undefined : -1,
    "aria-invalid": p.invalid || undefined,
    onFocus: p.onFocus,
    onBlur: p.onBlur,
    onKeyDown: keyed(
      p.onKey,
      !!p.ownKeys,
      p.onCommit && role !== "Multiline"
        ? (e: KeyboardEvent) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing)
              p.onCommit?.((e.currentTarget as Element).value);
          }
        : undefined,
    ),
  };
  if (field) {
    attributes.id = field.id;
    attributes["aria-label"] = undefined;
    attributes["aria-labelledby"] = undefined;
    attributes["aria-describedby"] =
      [field.describedBy, p.describedBy].filter(Boolean).join(" ") || undefined;
  }
  if (ticks)
    Object.assign(attributes, {
      type: types[role],
      checked: p.checked,
      name: role === "Radio" ? (p.group ?? among) : undefined,
      value: p.value,
      onChange: (e: ChangeEvent<HTMLInputElement>) =>
        p.onCheck?.(e.currentTarget.checked),
    });
  else
    Object.assign(attributes, {
      type: types[role],
      value: p.value,
      readOnly: p.readOnly,
      placeholder: p.placeholder,
      autoComplete: p.autoComplete,
      rows: p.rows,
      min: p.min,
      max: p.max,
      onChange: (e: ChangeEvent<Element>) => p.onEdit?.(e.currentTarget.value),
    });
  return createElement(role === "Multiline" ? "textarea" : "input", attributes);
}
