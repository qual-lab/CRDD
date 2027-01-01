/**
 * 定義の本文の、構文の木。
 *
 * @responsibility 定義のソースを一度だけ構文解析し、算出値・初期値・処理・確認の関数の場所を引けるようにする。関数の意味は読まない。
 * @trace ARCH-000003
 */
import { readFileSync } from "node:fs";
import { parseSync } from "vite";
import type { AgreementKey } from "../contracts/asking.ts";

export type Node = { type: string; start: number; end: number } & Record<
  string,
  unknown
>;
export const isNode = (x: unknown): x is Node =>
  !!x && typeof x === "object" && typeof (x as Node).type === "string";
/** 受ける形（{ a, b: [c] } など）が作る名前。 */
export function boundBy(x: unknown): string[] {
  if (Array.isArray(x)) return x.flatMap(boundBy);
  if (!isNode(x)) return [];
  if (x.type === "Identifier") return [x.name as string];
  if (x.type === "ObjectPattern") return boundBy(x.properties);
  if (x.type === "ArrayPattern") return boundBy(x.elements);
  if (x.type === "Property") return boundBy(x.value);
  if (x.type === "AssignmentPattern") return boundBy(x.left);
  if (x.type === "RestElement") return boundBy(x.argument);
  if (x.type === "VariableDeclaration") return boundBy(x.declarations);
  if (x.type === "VariableDeclarator" || x.type === "FunctionDeclaration")
    return boundBy(x.id);
  return [];
}
/** 同じ意味の別の書き方を、読み方を分けずに済む一つの形へそろえる。f`…` は、f([…],…) とする。 */
function even(x: unknown): void {
  if (Array.isArray(x)) for (const y of x) even(y);
  if (!isNode(x)) return;
  if (x.type === "TaggedTemplateExpression") {
    const { quasis, expressions } = x.quasi as Node as unknown as {
        quasis: readonly Node[];
        expressions: readonly Node[];
      },
      { start, end } = x.quasi as Node;
    x.type = "CallExpression";
    x.callee = x.tag;
    x.arguments = [
      {
        type: "ArrayExpression",
        start,
        end,
        elements: quasis.map((q) => ({
          type: "Literal",
          start: q.start,
          end: q.end,
          value: (q.value as { cooked: string }).cooked,
        })),
      },
      ...expressions,
    ];
    delete x.tag;
    delete x.quasi;
  }
  for (const y of Object.values(x)) if (y && typeof y === "object") even(y);
}
const evened = (body: unknown): readonly Node[] => {
  even(body);
  return body as readonly Node[];
};
/** as・satisfies を外した式。 */
export const bare = (x: unknown): Node | undefined => {
  let at = x;
  while (
    isNode(at) &&
    /^TS(?:Satisfies|As)Expression$|^ParenthesizedExpression$/.test(at.type)
  )
    at = at.expression;
  return isNode(at) ? at : undefined;
};
export const keyOf = (p: Node): string | undefined => {
  const k = p.key as Node;
  return p.computed ? undefined : ((k.name ?? k.value) as string | undefined);
};
const propertiesOf = (x: Node | undefined): readonly Node[] =>
  x?.type === "ObjectExpression" ? (x.properties as readonly Node[]) : [];
const itemOf = (x: Node | undefined, name: string): Node | undefined =>
  propertiesOf(x).find((p) => p.type === "Property" && keyOf(p) === name);
/** 本文の最上位で宣言した名前 → 関数か、値の式。初めの値のない名前と、分けて受けた名前は、値を読めないものとして宣言そのものを返す。 */
export function topsOf(top: readonly Node[]): ReadonlyMap<string, Node> {
  const tops = new Map<string, Node>();
  for (const s of top) {
    const d = (
      s.type === "ExportNamedDeclaration" ? s.declaration : s
    ) as Node | null;
    if (d?.type === "FunctionDeclaration")
      tops.set((d.id as Node).name as string, d);
    if (d?.type === "VariableDeclaration")
      for (const v of d.declarations as readonly Node[])
        for (const k of boundBy(v.id))
          tops.set(
            k,
            ((v.id as Node).type === "Identifier" && (v.init as Node)) || v,
          );
  }
  return tops;
}
/** 関数を外へ書いた定義（名前で渡したもの）は、同じファイルの宣言をたどる。 */
function functionIn(
  x: Node | undefined,
  tops: ReadonlyMap<string, Node>,
): Node | undefined {
  const f = bare(x);
  return f?.type === "Identifier" ? bare(tops.get(f.name as string)) : f;
}
/** 定義の本文と、その中の関数の場所。 */
export type Source = {
  text: string;
  top: readonly Node[];
  /** properties の get・initial、methods の run。書いた項目と、その中の関数。 */
  getter: (name: string) => Node | undefined;
  initial: (name: string) => Node | undefined;
  /** properties の note。 */
  noteOf: (name: string) => string | undefined;
  method: (name: string) => Node | undefined;
  /** 確認の宣言の中の関数。 */
  agreement: (message: string, key: AgreementKey) => Node | undefined;
  guard: (key: "when" | "args") => Node | undefined;
  purpose: (method: string) => Node | undefined;
  /** 名前で渡した関数の宣言。 */
  functionOf: (x: Node | undefined) => Node | undefined;
  main: Node | undefined;
};
export function sourceOf(file: string): Source {
  const text = readFileSync(file, "utf8"),
    { program } = parseSync(file, text),
    top = evened(program.body),
    tops = topsOf(top),
    main = top.find((s) => s.type === "ExportDefaultDeclaration"),
    d = functionIn(main?.declaration as Node | undefined, tops),
    values = bare(itemOf(d, "properties")?.value),
    acts = bare(itemOf(d, "methods")?.value),
    asks = bare(itemOf(d, "messages")?.value),
    [guarding] = propertiesOf(bare(itemOf(d, "guards")?.value));
  return {
    text,
    top,
    main,
    functionOf: (x) => functionIn(x, tops),
    getter: (k) => itemOf(bare(itemOf(values, k)?.value), "get"),
    initial: (k) => itemOf(bare(itemOf(values, k)?.value), "initial"),
    noteOf: (k) => {
      const x = bare(itemOf(bare(itemOf(values, k)?.value), "note")?.value);
      return typeof x?.value === "string" ? x.value : undefined;
    },
    agreement: (k, key) => itemOf(bare(itemOf(asks, k)?.value), key),
    guard: (key) => itemOf(bare(guarding?.value), key),
    purpose: (k) =>
      itemOf(
        bare(itemOf(bare(itemOf(acts, k)?.value), "through")?.value),
        "purpose",
      ),
    method: (k) => {
      const p = itemOf(acts, k),
        inside = p?.method ? undefined : bare(p?.value);
      return inside?.type === "ObjectExpression" ? itemOf(inside, "run") : p;
    },
  };
}
