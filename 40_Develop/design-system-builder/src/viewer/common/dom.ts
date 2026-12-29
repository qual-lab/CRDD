/**
 * 閲覧画面の部品を組み立てる小さな操作。
 *
 * @responsibility 製品の配色・部品には接続しない。
 * @trace ARCH-000003
 */
type Tags = HTMLElementTagNameMap;
export function create<K extends keyof Tags>(
  tag: K,
  parent: Element,
  attrs: Partial<Omit<Tags[K], "style">> = {},
  label = "",
): Tags[K] {
  const e = document.createElement(tag);
  Object.assign(e, attrs);
  e.textContent = label;
  parent.append(e);
  return e;
}
export type Choices = Readonly<Record<string, string>>;
/** 名前の付いた選択欄。選べる値が一つなら操作できない。 */
export function field(
  row: Element,
  key: string,
  label: string,
  values: Choices,
  start: string | undefined,
  change: (e: Event) => void,
): HTMLSelectElement {
  const s = create("select", create("label", row, {}, label), { name: key }),
    entries = Object.entries(values);
  if (key === "zoom")
    entries.sort(
      ([a], [b]) =>
        (a === "fit" ? 0 : Number(a)) - (b === "fit" ? 0 : Number(b)),
    );
  for (const [value, caption] of entries)
    s.add(new Option(caption, value, false, start === value));
  s.disabled = entries.length < 2;
  s.onchange = change;
  return s;
}
export function cluster(
  line: Element,
  kind: string,
  label: string,
): HTMLDivElement {
  return create("div", line, {
    className: `group ${kind}`,
    role: "group",
    ariaLabel: label,
  });
}
export function find<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T {
  const e = root.querySelector<T>(selector);
  if (!e) throw Error(`閲覧画面の要素がない ${selector}`);
  return e;
}
