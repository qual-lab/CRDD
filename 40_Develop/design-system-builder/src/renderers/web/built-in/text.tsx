/**
 * 組み込みの文字（@Text）。
 *
 * @responsibility 役割に合う要素で、文字と部分装飾を文の流れのまま描く。書式と色は定義が持つ。
 * @trace ARCH-000003
 */
import {
  createElement,
  type ReactNode,
  type Ref,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
} from "react";
import type { Lines } from "../../../contracts/composition.ts";
import { Flow } from "./flow.ts";
import { attributesOf, type Common, useElement } from "./shared.ts";

/** 役割 → 要素と、読み上げの役割。 */
const roles = {
  Inline: ["span"],
  Block: ["div"],
  Paragraph: ["p"],
  Heading1: ["h1"],
  Heading2: ["h2"],
  Heading3: ["h3"],
  Heading4: ["h4"],
  Heading5: ["h5"],
  Heading6: ["h6"],
  Strong: ["strong"],
  Emphasis: ["em"],
  Mark: ["mark"],
  Picture: ["span", "img"],
  Code: ["code"],
  Status: ["span", "status"],
  Alert: ["span", "alert"],
  Label: ["label"],
} as const;
type TextRole = keyof typeof roles;
type TextProps = Common & {
  ref?: Ref<never> | undefined;
  role?: TextRole | undefined;
  lines?: Lines | undefined;
  selectable?: boolean | undefined;
  breaks?: boolean | undefined;
  spoken?: boolean | undefined;
  names?: string | undefined;
  onCopied?: ((ok: boolean) => void) | undefined;
  children?: ReactNode;
};
/** 置いた側が処理を呼ばず、通知も受けない文字は、要素だけを描く。長い原文では、この文字が数万になる。 */
export function Text(p: TextProps) {
  const flow = useContext(Flow);
  return p.ref || p.onMeasure || p.onCopied ? (
    <Acting {...p} />
  ) : (
    written(p, flow)
  );
}
function Acting(p: TextProps) {
  const flow = useContext(Flow);
  const told = useRef(p.onCopied);
  useLayoutEffect(() => {
    told.current = p.onCopied;
  });
  const copying = useCallback(
    () => ({
      copy: (text: string) =>
        // 使えない環境では、写す口そのものがない。その誤りも、写せなかったこととして知らせる。
        void (async () => navigator.clipboard.writeText(text))().then(
          () => told.current?.(true),
          () => told.current?.(false),
        ),
    }),
    [],
  );
  const { attach } = useElement<HTMLElement>(p.ref, p, copying);
  return written(p, flow, attach);
}
function written(
  p: TextProps,
  flow: boolean,
  attach?: (el: HTMLElement | null) => void,
) {
  const [tag, spoken] = roles[p.role ?? "Inline"] as readonly [string, string?],
    look = attributesOf(
      p,
      "Text",
      p.spoken ? "ui-text visually-hidden" : "ui-text",
    ),
    made = createElement(
      tag,
      {
        ...look,
        ref: attach,
        role: spoken,
        htmlFor: p.names,
        "data-lines": p.lines,
        "data-selectable": p.selectable,
      },
      p.children,
    );
  const placed = p.breaks ? (
    <>
      {made}
      <wbr />
    </>
  ) : (
    made
  );
  // まとまりの書式だけを持つ文字は、中に領域を並べられる。
  // 中が文字だけなら、流れの中であることを受け取る相手がいない。大きさを測るときは、中身が替わっても同じ要素を保つ。
  return flow ||
    p.role === "Block" ||
    (!attach &&
      (p.children === undefined ||
        typeof p.children === "string" ||
        typeof p.children === "number")) ? (
    placed
  ) : (
    <Flow.Provider value={true}>{placed}</Flow.Provider>
  );
}
